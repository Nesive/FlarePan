-- Short-link risk reduction (2026-12-17). Applied after
-- 0006_share_shortlink_kind.sql. Code also creates these lazily
-- (ensureShortlinkTables) so deploy/migration order cannot break
-- shorten; this file is the canonical schema.
-- shortlink_cache: deterministic slug -> Sink-confirmed target and
-- short link. Repeat copies of the same target are served from
-- here with zero Sink calls; hits counts those zero-call repeats.
CREATE TABLE IF NOT EXISTS shortlink_cache (
  slug TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  short_link TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0
);
-- sink_delete_queue: Sink deletions that failed at share-revoke /
-- purge / single-delete / folder-delete time. Retried
-- opportunistically (shorten, health probe) with exponential
-- backoff capped at 1h; replaces manual sinkFailures cleanup.
CREATE TABLE IF NOT EXISTS sink_delete_queue (
  short_code TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at INTEGER NOT NULL,
  last_error TEXT,
  created_at INTEGER NOT NULL
);
-- shortlink_probe: throttle state for GET /api/shorten-health
-- (one real Sink upsert probe per 240s per site).
CREATE TABLE IF NOT EXISTS shortlink_probe (
  id INTEGER PRIMARY KEY,
  last_at INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  detail TEXT
);
