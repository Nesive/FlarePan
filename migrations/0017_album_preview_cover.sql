-- Link-preview cover opt-in per album (2026-12-28). Default off:
-- a code-required share's preview card shows title/description
-- only; turning this on also exposes the cover image to preview
-- crawlers (utils/share-og.ts).
ALTER TABLE albums ADD COLUMN preview_cover INTEGER NOT NULL DEFAULT 0;
