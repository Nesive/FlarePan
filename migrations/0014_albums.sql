-- Album folders (2026-12-27). Code also creates this lazily
-- (ensureAlbumTable) so deploy/migration order cannot break listing;
-- this file is the canonical schema. path = folder prefix with
-- trailing slash. enabled=0 = explicit opt-out of an inherited
-- album marking for that subtree.
CREATE TABLE IF NOT EXISTS albums (
  path TEXT PRIMARY KEY,
  title TEXT,
  subtitle TEXT,
  cover_key TEXT,
  default_view TEXT,
  guest_download INTEGER NOT NULL DEFAULT 1,
  sort TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER
);
