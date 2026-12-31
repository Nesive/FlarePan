// Best-effort per-isolate rate limiting (2026-12-31 anti-abuse
// hardening). There is no KV binding in this project, so buckets
// live in isolate memory like the share-verify limiter: a
// distributed attacker can spread across isolates, but a single
// script hammering one PoP is throttled, and the zone rate-limit
// rule on /raw/ + /dav/ is the hard outer layer for downloads.
// Buckets are fixed windows; expired entries are pruned lazily so
// the map cannot grow without bound.

const buckets = new Map();

export function clientIp(request) {
  return request.headers.get('CF-Connecting-IP')
    || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim()
    || 'unknown';
}

function prune(now) {
  if (buckets.size <= 5000) return;
  for (const [key, entry] of buckets) {
    if (now - entry.windowStart >= entry.windowMs) buckets.delete(key);
  }
}

function currentEntry(key, windowMs, now) {
  let entry = buckets.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    entry = { windowStart: now, windowMs, count: 0 };
    buckets.set(key, entry);
  }
  return entry;
}

// Counts one hit against key; limited once count exceeds limit
// inside the window. retryAfterSec is the remaining window.
export function rateHit(key, limit, windowMs) {
  const now = Date.now();
  prune(now);
  const entry = currentEntry(key, windowMs, now);
  entry.count += 1;
  return {
    limited: entry.count > limit,
    retryAfterSec: Math.max(
      1, Math.ceil((entry.windowStart + windowMs - now) / 1000)),
  };
}

// Reads the bucket without counting (failure-lock pre-check).
export function ratePeek(key, limit, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now - entry.windowStart >= windowMs) {
    return { limited: false, retryAfterSec: 0 };
  }
  return {
    limited: entry.count >= limit,
    retryAfterSec: Math.max(
      1, Math.ceil((entry.windowStart + windowMs - now) / 1000)),
  };
}

export function rateClear(key) {
  buckets.delete(key);
}

export function tooManyRequests(retryAfterSec, message) {
  return new Response(
    JSON.stringify({ error: message || '请求过于频繁，请稍后再试' }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-store',
        'Retry-After': String(retryAfterSec || 60),
      },
    });
}

// ---- D1-backed global buckets (login/search) ----
// Per-isolate buckets spread across PoPs (verified on demo:
// 35 searches / 12 login failures from one IP never tripped a
// 30/min or 10/15min isolate bucket). Login and search are
// low-frequency, so a D1 counter row per key is affordable and
// enforces globally. Once over the limit, checks are read-only
// (no further writes) until the window ends. Any D1 error falls
// back to the isolate bucket — limiting must never break login.

let tableReady = null;
async function ensureTable(db) {
  if (!tableReady) {
    tableReady = db.prepare(
      'CREATE TABLE IF NOT EXISTS rate_buckets ('
      + 'key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, '
      + 'count INTEGER NOT NULL)').run().catch((e) => {
        tableReady = null;
        throw e;
      });
  }
  return tableReady;
}

export async function ratePeekDb(db, key, limit, windowMs) {
  if (!db) return ratePeek(key, limit, windowMs);
  try {
    await ensureTable(db);
    const now = Date.now();
    const row = await db.prepare(
      'SELECT window_start, count FROM rate_buckets WHERE key = ?')
      .bind(key).first();
    if (!row || now - row.window_start >= windowMs) {
      return { limited: false, retryAfterSec: 0 };
    }
    return {
      limited: row.count >= limit,
      retryAfterSec: Math.max(
        1, Math.ceil((row.window_start + windowMs - now) / 1000)),
    };
  } catch {
    return ratePeek(key, limit, windowMs);
  }
}

export async function rateHitDb(db, key, limit, windowMs) {
  if (!db) return rateHit(key, limit, windowMs);
  try {
    await ensureTable(db);
    const now = Date.now();
    const peek = await ratePeekDb(db, key, limit + 1, windowMs);
    if (peek.limited) return peek;
    const row = await db.prepare(
      'INSERT INTO rate_buckets (key, window_start, count) '
      + 'VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET '
      + 'count = CASE WHEN window_start <= ? THEN 1 '
      + 'ELSE count + 1 END, '
      + 'window_start = CASE WHEN window_start <= ? THEN ? '
      + 'ELSE window_start END '
      + 'RETURNING window_start, count')
      .bind(key, now, now - windowMs, now - windowMs, now).first();
    return {
      limited: row.count > limit,
      retryAfterSec: Math.max(
        1, Math.ceil((row.window_start + windowMs - now) / 1000)),
    };
  } catch {
    return rateHit(key, limit, windowMs);
  }
}

export async function rateClearDb(db, key) {
  rateClear(key);
  if (!db) return;
  try {
    await ensureTable(db);
    await db.prepare('DELETE FROM rate_buckets WHERE key = ?')
      .bind(key).run();
  } catch { /* best effort */ }
}
