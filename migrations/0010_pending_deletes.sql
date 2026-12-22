-- Server-side pending-delete queue (2026-12-22). Applied after
-- 0009_share_stats.sql. Code also creates this lazily
-- (ensurePendingDeleteTable) so deploy/migration order cannot break
-- deletes; this file is the canonical schema.
-- A confirmed web-UI delete is recorded here with execute_after =
-- created_at + 10s (undo window). The target is hidden from
-- listings/search/raw while pending; undo deletes the row; the real
-- R2 delete runs server-side once due (opportunistic sweep on
-- ordinary traffic, no cron in the Pages Functions build).
-- Times are epoch milliseconds. status: pending|executing|failed.
CREATE TABLE IF NOT EXISTS pending_deletes (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  kind TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  execute_after INTEGER NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  object_count INTEGER NOT NULL DEFAULT 1,
  error TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pending_deletes_due_idx
  ON pending_deletes (status, execute_after);
CREATE INDEX IF NOT EXISTS pending_deletes_key_idx
  ON pending_deletes (key);
