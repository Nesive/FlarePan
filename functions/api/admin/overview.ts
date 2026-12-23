// Admin overview (cookie-session admin only): one call for the landing
// page — storage usage, shares, accounts, mount providers, recent shares.
// GET /api/admin/overview ->
//   { storage: { totalBytes, fileCount, totalMb, truncated },
//     shares: { count, recent: [{ slug, prefix, createdAt, enabled,
//       expiresAt, lockedUntil }] },
//     accounts: { count, adminCount },
//     mounts: { enabled: [{ id, name }] } }
// Storage is computed by listing R2 objects (paginated, capped) and
// cached in the settings table under `storage_stats`, because a full
// R2 scan takes seconds and the overview is opened on every admin visit.
// The cached value is served instantly when fresh (15 min TTL); when
// stale, the stale value is returned immediately and a background
// recompute (context.waitUntil) refreshes the cache, so the page never
// waits on the scan. First ever load (no cache) scans synchronously.
// Folder markers (`_$folder$`) are excluded from both the byte total
// and the file count. totalMb is the admin upload cap (0 = no cap).
// If the R2 listing hits the cap, truncated=true and the totals are
// lower bounds.

import {
  MOUNT_PROVIDERS,
  mountSettingsKey,
  parseMountConfigValue,
  requireAdminCookie,
} from '@/utils/read-auth';
import {
  listPendingDeletes,
  sweepPendingDeletesInBackground,
} from '@/utils/pending-delete';
import { shareKindForPrefix } from '@/utils/share-kind';

function json(body, status, extraHeaders) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
  });
}

// R2 list page size and the maximum objects scanned per overview call.
const LIST_LIMIT = 1000;
const MAX_OBJECTS = 10000;

// Storage-stats cache (settings key `storage_stats`): fresh for 15 min;
// a background recompute is triggered at most once per 5 min when the
// cache is stale, so concurrent loads don't pile up duplicate scans.
const STORAGE_STATS_KEY = 'storage_stats';
const STATS_TTL_MS = 15 * 60 * 1000;
const RECOMPUTE_GUARD_MS = 5 * 60 * 1000;

async function computeStorageStats(bucket) {
  let totalBytes = 0;
  let fileCount = 0;
  let truncated = false;
  try {
    let cursor;
    let scanned = 0;
    do {
      const page = await bucket.list({ limit: LIST_LIMIT, cursor });
      for (const obj of page.objects || []) {
        if (String(obj.key || '').includes('_$folder$')) continue;
        totalBytes += Number(obj.size) || 0;
        fileCount += 1;
      }
      scanned += (page.objects || []).length;
      if (scanned >= MAX_OBJECTS) {
        truncated = page.truncated === true;
        break;
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
  } catch {
    // R2 unavailable: report zero usage rather than failing the page.
    totalBytes = 0;
    fileCount = 0;
    truncated = false;
  }
  return { totalBytes, fileCount, truncated };
}

async function writeStorageStats(db, stats) {
  try {
    await db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) '
        + 'ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .bind(STORAGE_STATS_KEY, JSON.stringify(stats))
      .run();
  } catch {
    // Cache write failure is non-fatal; the next load recomputes.
  }
}

export async function onRequestGet(context) {
  const t0 = Date.now();
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const bucket = context.env['BUCKET'] || null;
  const mountKeys = MOUNT_PROVIDERS.map((p) => mountSettingsKey(p.id));
  const settingsKeys = [STORAGE_STATS_KEY, 'upload_total_mb', ...mountKeys];
  const placeholders = settingsKeys.map(() => '?').join(', ');
  // Auth and data run concurrently: the data is only serialized after
  // the admin gate passes, so a rejected request still gets the gate
  // response and nothing else. All overview queries ride one D1 batch
  // (one round trip) instead of ~10 serial awaits.
  const dataPromise = db.batch([
    db.prepare(
      `SELECT key, value FROM settings WHERE key IN (${placeholders})`
    ).bind(...settingsKeys),
    // 「分享中」只数启用且未过期的（expires_at NULL = 永久）。
    db.prepare(
      'SELECT COUNT(*) AS n FROM shares WHERE enabled = 1 '
      + 'AND (expires_at IS NULL OR expires_at > ?)'
    ).bind(Math.floor(Date.now() / 1000)),
    db.prepare(
      "SELECT COUNT(*) AS n, "
      + "SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) AS admins "
      + 'FROM accounts'
    ),
    db.prepare(
      'SELECT slug, prefix, created_at AS createdAt, enabled, '
      + 'expires_at AS expiresAt, locked_until AS lockedUntil '
      + 'FROM shares ORDER BY created_at DESC LIMIT 3'
    ),
  ]).catch(() => null);
  const [gate, batch] = await Promise.all([
    requireAdminCookie(context, db),
    dataPromise,
  ]);
  const tAuthDb = Date.now();
  if (gate instanceof Response) return gate;
  if (!batch) return json({ error: 'db_error' }, 500);
  const [settingsRes, sharesCountRes, accountsRes, recentRes] = batch;
  const settings = {};
  for (const row of settingsRes.results || []) settings[row.key] = row.value;

  let stats = null;
  try {
    const parsed = settings[STORAGE_STATS_KEY]
      ? JSON.parse(settings[STORAGE_STATS_KEY]) : null;
    if (parsed && typeof parsed === 'object') stats = parsed;
  } catch { stats = null; }
  const now = Date.now();
  // Pending deletes are already gone from the user's point of view:
  // execute anything due first, and when anything is still pending
  // bypass the stats cache with a fresh scan so the subtraction
  // below is against current totals (cached totals may predate the
  // queued files entirely, which made counts jump the wrong way).
  sweepPendingDeletesInBackground(context);
  const pending = await listPendingDeletes(db);
  const pendingObjects = pending
    .reduce((sum, p) => sum + (p.objectCount || 1), 0);
  if (bucket && pendingObjects > 0) {
    const freshStats = await computeStorageStats(bucket);
    stats = { ...freshStats, updatedAt: Date.now(), recomputeStartedAt: 0 };
    const write = writeStorageStats(db, stats);
    if (typeof context.waitUntil === 'function') context.waitUntil(write);
    else await write;
  }
  const fresh = stats
    && typeof stats.totalBytes === 'number'
    && typeof stats.fileCount === 'number'
    && now - (stats.updatedAt || 0) < STATS_TTL_MS;
  let cacheState = bucket ? (fresh ? 'fresh' : (stats ? 'stale' : 'miss')) : 'none';
  if (bucket && !fresh) {
    const recomputing = stats
      && now - (stats.recomputeStartedAt || 0) < RECOMPUTE_GUARD_MS;
    if (!recomputing) {
      if (stats) {
        // Stale cache: return the stale value now; marker write and
        // recompute both run in waitUntil, never blocking the response.
        const stale = stats;
        const refresh = (async () => {
          await writeStorageStats(db, {
            totalBytes: stale.totalBytes || 0,
            fileCount: stale.fileCount || 0,
            truncated: !!stale.truncated,
            updatedAt: stale.updatedAt || 0,
            recomputeStartedAt: now,
          });
          const freshStats = await computeStorageStats(bucket);
          await writeStorageStats(db, {
            ...freshStats,
            updatedAt: Date.now(),
            recomputeStartedAt: 0,
          });
        })();
        if (typeof context.waitUntil === 'function') {
          context.waitUntil(refresh);
        } else {
          refresh.catch(() => {});
        }
        stats = stale;
      } else {
        // No cache at all (first load): scan synchronously once.
        const freshStats = await computeStorageStats(bucket);
        stats = {
          ...freshStats,
          updatedAt: Date.now(),
          recomputeStartedAt: 0,
        };
        const write = writeStorageStats(db, stats);
        if (typeof context.waitUntil === 'function') {
          context.waitUntil(write);
        } else {
          await write;
        }
      }
    } else {
      cacheState = 'stale-recomputing';
    }
  }
  const totalMbRaw = parseInt(settings['upload_total_mb'], 10);
  const totalMb = Number.isFinite(totalMbRaw) && totalMbRaw >= 0
    ? totalMbRaw : 0;
  const sharesCountRow = (sharesCountRes.results || [])[0];
  const accountsRow = (accountsRes.results || [])[0];
  const providers = MOUNT_PROVIDERS.map((p, i) => {
    const cfg = parseMountConfigValue(settings[mountKeys[i]] ?? null);
    return { id: p.id, name: p.name, enabled: cfg.enabled,
      configured: cfg.configured };
  });
  const totalMs = Date.now() - t0;
  return json({
    storage: {
      totalBytes: stats ? (stats.totalBytes || 0) : 0,
      fileCount: Math.max(0,
        (stats ? (stats.fileCount || 0) : 0) - pendingObjects),
      totalMb,
      truncated: stats ? !!stats.truncated : false,
      cache: cacheState,
    },
    shares: {
      count: Number(sharesCountRow ? sharesCountRow.n : 0) || 0,
      // Extension inference only (no R2 head): overview stays fast;
      // the shares page refines inconclusive rows with a head check.
      recent: (recentRes.results || []).map((r) => ({
        slug: r.slug,
        prefix: r.prefix,
        kind: shareKindForPrefix(r.prefix).kind,
        contentType: shareKindForPrefix(r.prefix).contentType,
        typeLabel: shareKindForPrefix(r.prefix).typeLabel,
        createdAt: r.createdAt,
        enabled: r.enabled === 1,
        expiresAt: r.expiresAt == null ? null : r.expiresAt,
        lockedUntil: r.lockedUntil || 0,
      })),
    },
    accounts: {
      count: Number(accountsRow ? accountsRow.n : 0) || 0,
      adminCount: Number(accountsRow ? accountsRow.admins : 0) || 0,
    },
    mounts: {
      enabled: providers
        .filter((p) => p.enabled && p.configured)
        .map((p) => ({ id: p.id, name: p.name })),
    },
  }, 200, {
    'Server-Timing':
      `authdb;dur=${tAuthDb - t0}, total;dur=${totalMs}`,
    'Cache-Control': 'no-store',
  });
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return json({ error: 'method_not_allowed' }, 405);
}
