// Pending-delete queue API (cookie-session admin only, never Basic).
//   GET  /api/admin/files/pending-delete
//     -> { pending: [{ id, key, kind, executeAfter, objectCount }] }
//        (also executes anything already due first)
//   POST { action: "queue", items: [{ key, kind }] }   (batch, <=100)
//     -> { ok, queued: [{ id, key, kind, objectCount, executeAfter }] }
//   POST { action: "cancel", ids: [...] }              (undo)
//     -> { ok, cancelled }
//   POST { action: "execute-due" }
//     -> { ok, executed: [{ id, key, kind, deleted }], failed: [...] }
//
// Queueing validates exactly like the immediate delete actions:
// write access on every key, target must exist, and a folder that is
// itself a protected prefix is refused (cancel protection first).

import { parseBucketPath } from '@/utils/bucket';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';
import {
  canWritePath,
  getPermissionsConfig,
  requireAdminCookie,
  validateUserPath,
} from '@/utils/read-auth';
import {
  cancelPendingDeletes,
  listPendingDeletes,
  processDuePendingDeletes,
  queuePendingDelete,
} from '@/utils/pending-delete';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    },
  });
}

export async function onRequestGet(context) {
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  await processDuePendingDeletes(context, 20);
  const pending = await listPendingDeletes(db);
  return json({
    pending: pending.map((p) => ({
      id: p.id,
      key: p.key,
      kind: p.kind,
      executeAfter: p.executeAfter,
      objectCount: p.objectCount,
    })),
  });
}

export async function onRequestPost(context) {
  const [bucket] = parseBucketPath(context);
  if (!bucket) return json({ error: 'no_bucket' }, 500);
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const action = body && body.action;

  if (action === 'execute-due') {
    const { executed, failed } = await processDuePendingDeletes(context, 50);
    return json({
      ok: true,
      executed: executed.map((e) => ({
        id: e.id, key: e.key, kind: e.kind, deleted: e.deleted,
      })),
      failed: failed.map((e) => ({ id: e.id, key: e.key, kind: e.kind })),
    });
  }

  if (action === 'cancel') {
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id) => typeof id === 'string')
      : [];
    if (!ids.length) return json({ error: 'invalid_ids' }, 400);
    const cancelled = await cancelPendingDeletes(db, ids);
    return json({ ok: true, cancelled });
  }

  if (action !== 'queue') return json({ error: 'invalid_action' }, 400);
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
  if (!items.length) return json({ error: 'invalid_items' }, 400);

  const permConfig = await getPermissionsConfig(db);
  const rules = permConfig.corrupted ? [] : permConfig.rules;
  const protRows = await db
    .prepare('SELECT prefix FROM protected_prefixes').all()
    .catch(() => ({ results: [] }));
  const protectedPrefixes = new Set(
    (protRows.results || []).map((r) => r.prefix));

  // Validate everything before queueing anything: a batch either
  // queues completely or not at all.
  const validated = [];
  for (const item of items) {
    const kind = item && item.kind === 'folder' ? 'folder' : 'file';
    const key = validateUserPath(item && item.key, false);
    if (key === null || hasFolderMarkerSegment(key)) {
      return json({ error: 'invalid_key' }, 400);
    }
    if (!canWritePath(key, gate, rules)) {
      return json({ error: 'forbidden' }, 403);
    }
    if (kind === 'folder') {
      if (protectedPrefixes.has(`${key}/`)) {
        return json({ error: 'protected_folder' }, 403);
      }
      const page = await bucket.list({ prefix: `${key}/`, limit: 1 });
      if (!page.objects.length) {
        return json({ error: 'not_found', key }, 404);
      }
    } else if (!(await bucket.head(key))) {
      return json({ error: 'not_found', key }, 404);
    }
    validated.push({ key, kind });
  }

  const queued = [];
  for (const item of validated) {
    queued.push(await queuePendingDelete(
      db, bucket, item, gate.user || ''));
  }
  return json({ ok: true, queued });
}
