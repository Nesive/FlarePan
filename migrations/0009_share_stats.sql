-- Share/download aggregate statistics (2026-12-18). Applied after
-- 0008_file_index.sql. Code also creates these lazily
-- (ensureStatsTables) so deploy/migration order cannot break
-- shares/downloads; this file is the canonical schema.
-- share_stats: one row per index code + day (Asia/Shanghai) +
-- event (share_create | share_open | download), count accumulated
-- in place. Privacy: ONLY code/day/event/count are stored — never
-- the extraction code, a full link, a raw IP, a Referer or a file
-- name (the admin leaderboard resolves names from file_index).
CREATE TABLE IF NOT EXISTS share_stats (
  code TEXT NOT NULL,
  day TEXT NOT NULL,
  event TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (code, day, event)
);
CREATE INDEX IF NOT EXISTS share_stats_day_idx ON share_stats (day);
-- stats_dedupe: download de-duplication window (10 minutes per
-- visitor per file, so Range slices/resumes count once). Stores
-- ONLY a salted SHA-256 hash of IP + User-Agent + code + event and
-- its expiry (Unix seconds); expired rows are swept on write.
CREATE TABLE IF NOT EXISTS stats_dedupe (
  hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS stats_dedupe_expires_idx
  ON stats_dedupe (expires_at);
