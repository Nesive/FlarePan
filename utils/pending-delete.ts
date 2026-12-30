// Server-side pending-delete queue (2026-12-22 residual batch).
//
// Deleting from the web UI no longer relies on a browser timer: the
// delete is recorded in D1 with an execute_after timestamp, the item
// is hidden from listings/search/raw immediately, undo cancels the
// row, and the real R2 delete runs server-side once due. Execution is
// triggered opportunistically by ordinary traffic (children, search,
// overview, the pending-delete endpoint itself) because the Pages
// Functions build has no cron handler; the first request after the
// deadline performs the delete before answering, so closing the tab
// or refreshing can no longer cancel a confirmed deletion. If nobody
// visits, the object stays hidden-pending until the next request.
//
// Table (migration 0010, also created lazily like file_index):
//   pending_deletes(id PK, key, kind 'file'|'folder', requested_by,
//     created_at, execute_after, status, attempts, object_count,
//     error, updated_at)  -- times are epoch milliseconds.

import { removeIndexEntry, removeIndexPrefix } from '@/utils/file-index';
import { removeLedgerRow, removeLedgerRows } from '@/utils/upload-limits';
import {
  deleteCachedShortlink,
  deleteShareShortlink,
  deleteSinkShortlink,
  enqueueSinkDelete,
  listShareShortlinks,
} from '@/utils/read-auth';

export const PENDING_DELETE_DELAY_MS = 10000;
const MAX_ATTEMPTS = 5;
const RETRY_AFTER_MS = 60 * 1000;

let tableReady = false;
export async function ensurePendingDeleteTable(db) {
  if (!db || tableReady) return;
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS pending_deletes ('
      + 'id TEXT PRIMARY KEY, key TEXT NOT NULL, kind TEXT NOT NULL, '
      + 'requested_by TEXT NOT NULL, created_at INTEGER NOT NULL, '
      + 'execute_after INTEGER NOT NULL, status TEXT NOT NULL, '
      + 'attempts INTEGER NOT NULL DEFAULT 0, '
      + 'object_count INTEGER NOT NULL DEFAULT 1, '
      + 'error TEXT, updated_at INTEGER NOT NULL)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS pending_deletes_due_idx '
      + 'ON pending_deletes (status, execute_after)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS pending_deletes_key_idx '
      + 'ON pending_deletes (key)'
    ),
  ]);
  tableReady = true;
}

function rowToEntry(row) {
  return {
    id: row.id,
    key: row.key,
    kind: row.kind,
    requestedBy: row.requested_by,
    createdAt: Number(row.created_at) || 0,
    executeAfter: Number(row.execute_after) || 0,
    status: row.status,
    attempts: Number(row.attempts) || 0,
    objectCount: Number(row.object_count) || 1,
    error: row.error || null,
  };
}

// All rows that currently hide their target (pending or executing).
// Fail-closed for visibility is the opposite direction here: if D1 is
// unavailable we cannot know what is pending, so callers that list
// files must decide; listings treat a read failure as "nothing
// pending" only when the table read itself fails, matching the
// pre-queue behaviour rather than blanking the whole library.
export async function listPendingDeletes(db) {
  if (!db) return [];
  try {
    // Hot read path: no DDL here. The table ships in migration
    // 0010 and is created lazily by queue/cancel/sweep; if it does
    // not exist yet the SELECT fails and we return [] below. The
    // old ensure-table batch ran on every listing/raw/search
    // request in a cold isolate and was pure added latency.
    const res = await db
      .prepare(
        "SELECT * FROM pending_deletes "
        + "WHERE status IN ('pending', 'executing') "
        + 'ORDER BY created_at'
      )
      .all();
    return (res.results || []).map(rowToEntry);
  } catch {
    return [];
  }
}

export function isPendingDeleteKey(pending, key) {
  const p = (key || '').replace(/^\/+/, '');
  return (pending || []).some((entry) => {
    if (entry.kind === 'folder') {
      const prefix = entry.key.replace(/\/+$/, '') + '/';
      return p === entry.key.replace(/\/+$/, '') || p.startsWith(prefix);
    }
    return p === entry.key;
  });
}

async function countObjects(bucket, key, kind) {
  if (kind === 'file') return 1;
  let count = 0;
  let cursor;
  const prefix = key.replace(/\/+$/, '') + '/';
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    count += (page.objects || [])
      .filter((o) => !String(o.key || '').includes('_$folder$')).length;
    if (count >= 10000) break;
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return count;
}

// Records one pending delete. Re-queueing the same key replaces the
// previous pending row (the newest confirmation wins) so undo bars
// never stack duplicates for one target.
export async function queuePendingDelete(db, bucket, item, requestedBy) {
  await ensurePendingDeleteTable(db);
  const now = Date.now();
  const id = crypto.randomUUID();
  const objectCount = await countObjects(bucket, item.key, item.kind);
  await db.batch([
    db.prepare(
      "DELETE FROM pending_deletes WHERE key = ? AND kind = ? "
      + "AND status IN ('pending', 'executing')"
    ).bind(item.key, item.kind),
    db.prepare(
      'INSERT INTO pending_deletes (id, key, kind, requested_by, '
      + 'created_at, execute_after, status, attempts, object_count, '
      + 'error, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?)'
    ).bind(
      id, item.key, item.kind, requestedBy || '', now,
      now + PENDING_DELETE_DELAY_MS, 'pending', objectCount, now
    ),
  ]);
  return {
    id,
    key: item.key,
    kind: item.kind,
    objectCount,
    executeAfter: now + PENDING_DELETE_DELAY_MS,
  };
}

// Undo: only a still-pending row can be cancelled. Once execution has
// claimed the row the delete is already happening and undo reports
// false so the UI can say so instead of pretending.
export async function cancelPendingDeletes(db, ids) {
  if (!db || !ids.length) return 0;
  await ensurePendingDeleteTable(db);
  let cancelled = 0;
  for (const id of ids.slice(0, 100)) {
    const res = await db
      .prepare(
        "DELETE FROM pending_deletes WHERE id = ? "
        + "AND status = 'pending' AND execute_after > ?"
      )
      .bind(id, Date.now())
      .run();
    cancelled += Number(res.meta && res.meta.changes) || 0;
  }
  return cancelled;
}

function prefixUnder(prefix, folderPrefix, folderKey) {
  return prefix === folderPrefix || prefix === folderKey
    || (typeof prefix === 'string' && prefix.startsWith(folderPrefix));
}

async function deleteFolderTree(context, db, bucket, folderKey) {
  const folderPrefix = folderKey.replace(/\/+$/, '') + '/';
  const objects = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix: folderPrefix, cursor });
    objects.push(...(page.objects || []));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  for (const obj of objects) await bucket.delete(obj.key);
  const keys = objects.map((o) => o.key);

  // D1 rows pointing at/under the folder go with it (same semantics
  // as the immediate delete-folder action): shares (with Sink short
  // links revoked or queued), permission rules, protected prefixes.
  const [shares, rules, prot] = await Promise.all([
    db.prepare('SELECT slug, prefix FROM shares').all(),
    db.prepare('SELECT user, prefix FROM permission_rules').all(),
    db.prepare('SELECT prefix FROM protected_prefixes').all(),
  ]);
  const shareSlugs = (shares.results || [])
    .filter((r) => prefixUnder(r.prefix, folderPrefix, folderKey))
    .map((r) => r.slug);
  for (const slug of shareSlugs) {
    let codes = null;
    try { codes = await listShareShortlinks(db, slug); } catch { codes = null; }
    if (codes === null) {
      await enqueueSinkDelete(db, slug, 'mapping_read_failed')
        .catch(() => {});
      continue;
    }
    for (const shortCode of codes) {
      const r = await deleteSinkShortlink(context, db, shortCode);
      if (r.ok) {
        await deleteShareShortlink(db, shortCode);
        await deleteCachedShortlink(db, shortCode);
      } else {
        await enqueueSinkDelete(db, shortCode, r.status);
      }
    }
  }
  const stmts = [];
  for (const slug of shareSlugs) {
    stmts.push(db.prepare('DELETE FROM shares WHERE slug = ?').bind(slug));
  }
  for (const row of rules.results || []) {
    if (prefixUnder(row.prefix, folderPrefix, folderKey)) {
      stmts.push(
        db.prepare(
          'DELETE FROM permission_rules WHERE user = ? AND prefix = ?'
        ).bind(row.user, row.prefix)
      );
    }
  }
  for (const row of prot.results || []) {
    if (prefixUnder(row.prefix, folderPrefix, folderKey)) {
      stmts.push(
        db.prepare('DELETE FROM protected_prefixes WHERE prefix = ?')
          .bind(row.prefix)
      );
    }
  }
  if (stmts.length) await db.batch(stmts);
  await removeLedgerRows(db, keys);
  await removeIndexPrefix(db, folderPrefix);
  return objects.length;
}

async function executeOne(context, db, bucket, entry) {
  if (entry.kind === 'folder') {
    return deleteFolderTree(context, db, bucket, entry.key);
  }
  await bucket.delete(entry.key);
  await removeLedgerRow(db, entry.key);
  await removeIndexEntry(db, entry.key);
  return 1;
}

// Executes every due row (bounded). Each row is claimed with a
// status flip first so concurrent sweeps cannot double-execute.
// Failures keep the row as 'failed' (target visible again, so the UI
// can surface the failure and the user can retry) and are retried
// after a minute up to MAX_ATTEMPTS.
export async function processDuePendingDeletes(context, limit) {
  const db = context.env['DB'] || null;
  const bucket = context.env['BUCKET'] || null;
  const out = { executed: [], failed: [] };
  if (!db || !bucket) return out;
  try {
    await ensurePendingDeleteTable(db);
    const now = Date.now();
    const res = await db
      .prepare(
        'SELECT * FROM pending_deletes WHERE '
        + "(status = 'pending' AND execute_after <= ?) "
        + "OR (status = 'failed' AND attempts < ? AND updated_at <= ?) "
        + 'ORDER BY execute_after LIMIT ?'
      )
      .bind(now, MAX_ATTEMPTS, now - RETRY_AFTER_MS, limit || 20)
      .all();
    for (const row of res.results || []) {
      const entry = rowToEntry(row);
      const claim = await db
        .prepare(
          "UPDATE pending_deletes SET status = 'executing', "
          + 'attempts = attempts + 1, updated_at = ? '
          + "WHERE id = ? AND status IN ('pending', 'failed')"
        )
        .bind(Date.now(), entry.id)
        .run();
      if (!(Number(claim.meta && claim.meta.changes) > 0)) continue;
      try {
        const deleted = await executeOne(context, db, bucket, entry);
        await db
          .prepare('DELETE FROM pending_deletes WHERE id = ?')
          .bind(entry.id)
          .run();
        out.executed.push({ ...entry, deleted });
      } catch (e) {
        await db
          .prepare(
            "UPDATE pending_deletes SET status = 'failed', "
            + 'error = ?, updated_at = ? WHERE id = ?'
          )
          .bind(String((e && e.message) || e).slice(0, 200),
            Date.now(), entry.id)
          .run()
          .catch(() => {});
        out.failed.push(entry);
      }
    }
  } catch {
    // Sweep failures must never break the request that triggered it.
  }
  return out;
}

// Opportunistic sweep off the response path (2026-12-23 slow-load
// root cause): every children/search/overview/raw request used to
// await processDuePendingDeletes (ensure-table DDL batch + due
// SELECT) before answering, adding serial D1 round trips to the
// hottest paths. Pending rows hide their target whether or not
// execution has run, so listings/raw stay correct while the sweep
// runs in waitUntil. Throttled per isolate so a burst of traffic
// does not stampede D1 with identical due-scans.
let lastSweepAt = 0;
export function sweepPendingDeletesInBackground(context) {
  const now = Date.now();
  if (now - lastSweepAt < 30000) return;
  lastSweepAt = now;
  const job = processDuePendingDeletes(context, 20).catch(() => {});
  if (context && typeof context.waitUntil === 'function') {
    context.waitUntil(job);
  }
}

// Upload-to-a-just-deleted-key (2026-12-27 duplicate-skip): the old
// object is hidden pending deletion, so existence checks must not
// report it as a duplicate to skip. The user's delete intent stands:
// execute that one file's deletion now (object + pending row) so the
// upload lands as a fresh file and the queue cannot delete it later.
// Folder-pending targets are left alone (cancelling would resurrect
// siblings); callers keep treating those as existing.
export async function clearPendingFileDeleteForUpload(db, bucket, key) {
  if (!db || !bucket) return false;
  const pending = await listPendingDeletes(db);
  const entry = pending.find(
    (e) => e.kind === 'file' && e.key === key);
  if (!entry) return false;
  await cancelPendingDeletes(db, [entry.id]);
  try { await bucket.delete(key); } catch { /* upload gate rechecks */ }
  try { await removeLedgerRow(db, key); } catch { /* best effort */ }
  try { await removeIndexEntry(db, key); } catch { /* best effort */ }
  return true;
}
