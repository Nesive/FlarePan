-- File index codes (2026-12-17). Applied after
-- 0007_shortlink_cache_queue.sql. Code also creates these lazily
-- (ensureIndexTables) so deploy/migration order cannot break
-- shorten/raw; this file is the canonical schema.
-- file_index: one stable 8-char code per file/folder
-- (f = file, d = directory, + 7 random symbols). The code is the
-- Sink short-link slug and the /f/<code> long-link path, so links
-- survive renames/moves. key = R2 key; folder keys end with "/".
-- short_slug differs from code only when Sink already held the code
-- for a different target.
CREATE TABLE IF NOT EXISTS file_index (
  code TEXT PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  short_slug TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
-- path_alias: every previous key of an indexed object. /raw/ falls
-- back here when the object moved, so pre-index long links and old
-- Sink links pointing at them keep working after a rename.
CREATE TABLE IF NOT EXISTS path_alias (
  old_key TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS path_alias_code_idx ON path_alias (code);
