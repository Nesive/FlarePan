// GET /api/shorten-health — Sink create-link health probe.
//
// The dashboard health collector (server metrics-collect.py, every
// 5 min) calls this with browser navigation headers; it performs a
// real Sink upsert of ONE deterministic probe link per site
// (slug "pan-health-probe-<host>" -> this site's root),
// which is idempotent and side-effect free: the same link is reused
// forever, no user link is touched. This catches Sink-zone bot
// mitigation / token / reachability changes that a plain homepage
// GET would miss. Results are throttled in D1 (shortlink_probe):
// at most one real Sink call per 240s per site, repeats inside the
// window return the last result, so the public endpoint cannot be
// used to hammer Sink. It also opportunistically retries the Sink
// delete queue. Response carries no config or token detail:
// { ok, detail, checkedAt, throttled?, queuePending } with 200 when
// healthy and 503 when the probe failed.

import {
  ensureShortlinkTables,
  getShortenSettings,
  processSinkDeleteQueue,
  resolveSinkConfig,
  SINK_BROWSER_UA,
} from '@/utils/read-auth';

function probeSlug(origin) {
  const host = new URL(origin).hostname.replace(/[^a-z0-9]+/gi, '-');
  return `pan-health-probe-${host}`.slice(0, 64);
}
const THROTTLE_SECONDS = 240;

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequest(context) {
  if (context.request.method !== 'GET') {
    return json({ ok: false, detail: 'method_not_allowed' }, 405);
  }
  const db = context.env['DB'] || null;
  if (!db) return json({ ok: false, detail: 'no_db' }, 503);
  const now = Math.floor(Date.now() / 1000);
  try {
    await ensureShortlinkTables(db);
    const last = await db
      .prepare('SELECT last_at, ok, detail FROM shortlink_probe WHERE id = 1')
      .first();
    if (last && now - Number(last.last_at) < THROTTLE_SECONDS) {
      const ok = Number(last.ok) === 1;
      return json({
        ok,
        detail: last.detail || '',
        checkedAt: Number(last.last_at),
        throttled: true,
      }, ok ? 200 : 503);
    }
  } catch {
    // Throttle read failure must not block a real probe.
  }

  const settings = await getShortenSettings(db);
  let ok = false;
  let detail = '';
  if (!settings.enabled) {
    detail = 'shortlink_disabled';
  } else {
    const { base, token, usable } = await resolveSinkConfig(context, db);
    if (!usable) {
      detail = 'shorten_not_configured';
    } else {
      const origin = new URL(context.request.url).origin;
      const target = `${origin}/`;
      try {
        const res = await fetch(`${base}/api/link/upsert`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            'User-Agent': SINK_BROWSER_UA,
          },
          body: JSON.stringify({
            url: target,
            slug: probeSlug(origin),
            comment: 'FlarePan 健康探针（确定性测试链，勿删）',
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) {
          detail = `sink_error_${res.status}`;
        } else {
          const data = await res.json().catch(() => null);
          if (data && data.link && data.link.url === target
              && data.shortLink) {
            ok = true;
            detail = 'upsert_ok';
          } else {
            detail = 'slug_target_mismatch';
          }
        }
      } catch {
        detail = 'sink_unreachable';
      }
    }
  }

  const queue = await processSinkDeleteQueue(context, db, 5);
  try {
    await db
      .prepare(
        'INSERT INTO shortlink_probe (id, last_at, ok, detail) '
        + 'VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET '
        + 'last_at = excluded.last_at, ok = excluded.ok, '
        + 'detail = excluded.detail'
      )
      .bind(now, ok ? 1 : 0, detail)
      .run();
  } catch { /* probe result still returned */ }
  return json({
    ok,
    detail,
    checkedAt: now,
    throttled: false,
    queuePending: queue.pending,
  }, ok ? 200 : 503);
}
