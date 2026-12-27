-- Album thumbnail tier registry (2026-12-27). Derived cache only:
-- thumb_key/med_key point at R2 objects under
-- _$flaredrive$/album-thumbs/v1/; deleting rows/objects only costs
-- regeneration. Code also creates this lazily.
CREATE TABLE IF NOT EXISTS album_thumbs (
  key TEXT PRIMARY KEY,
  size INTEGER NOT NULL,
  uploaded_ms INTEGER,
  thumb_key TEXT,
  med_key TEXT,
  width INTEGER,
  height INTEGER,
  exif_date INTEGER,
  updated_at INTEGER
);
