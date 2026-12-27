// Album thumbnail tiers (2026-12-27 performance pass).
//
// Originals in the real album average ~7.6 MB; serving them as grid
// tiles made first paint download tens of MB. Two derived tiers are
// pre-generated (browser at upload time, admin-browser / server
// backfill for stock) and stored in R2 under an internal prefix:
//   t = 800w  (grid / timeline / list / cover collage)
//   m = 1920w (hero / viewer / slideshow)
// Path: _$flaredrive$/album-thumbs/v1/<tier>/<size>-<uploadedMs>/<key>.<ext>
// The original key is embedded so /raw/ can authorize a thumbnail
// exactly like its original (protected albums stay protected, share
// grants work); size+uploaded in the path makes an overwritten file
// land on a fresh immutable URL. A D1 registry records which keys
// have tiers (plus dimensions and EXIF date) so listings never pay
// an R2 head per file to discover thumbnails.

export const ALBUM_THUMB_PREFIX = '_$flaredrive$/album-thumbs/v1/';

export function albumThumbKey(tier, size, uploadedMs, key, ext) {
  return ALBUM_THUMB_PREFIX + tier + '/' + size + '-' + uploadedMs
    + '/' + key + '.' + ext;
}

// Parses an album-thumb path back to { tier, originalKey } or null.
export function parseAlbumThumbPath(path) {
  if (!path || !path.startsWith(ALBUM_THUMB_PREFIX)) return null;
  const rest = path.slice(ALBUM_THUMB_PREFIX.length);
  const m = rest.match(/^(t|m)\/(\d+)-(\d+)\/(.+)\.(webp|jpg|png)$/);
  if (!m) return null;
  return { tier: m[1], size: Number(m[2]), uploadedMs: Number(m[3]),
    originalKey: m[4] };
}

export async function ensureAlbumThumbTable(db) {
  if (!db) return;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS album_thumbs (' +
    'key TEXT PRIMARY KEY, size INTEGER NOT NULL, uploaded_ms INTEGER, ' +
    'thumb_key TEXT, med_key TEXT, width INTEGER, height INTEGER, ' +
    'exif_date INTEGER, updated_at INTEGER)'
  ).run();
}

// Registry rows for direct children of prefix (one D1 query; the
// LIKE is escaped so folder names with % or _ cannot widen it).
// Returns a Map key -> row. Missing table reads as empty.
export async function albumThumbsForPrefix(db, prefix) {
  const out = new Map();
  if (!db) return out;
  const esc = String(prefix || '').replace(/[\\%_]/g, (c) => '\\' + c);
  try {
    const res = await db.prepare(
      "SELECT key,size,thumb_key,med_key,width,height,exif_date " +
      "FROM album_thumbs WHERE key LIKE ? ESCAPE '\\'"
    ).bind(esc + '%').all();
    for (const row of (res && res.results) || []) out.set(row.key, row);
  } catch (e) { /* table not created yet: no tiers */ }
  return out;
}

// Registry rows for an explicit key list (cover collages), chunked
// under D1 bind limits.
export async function albumThumbsForKeys(db, keys) {
  const out = new Map();
  if (!db || !keys || !keys.length) return out;
  const uniq = [...new Set(keys)];
  for (let i = 0; i < uniq.length; i += 90) {
    const chunk = uniq.slice(i, i + 90);
    try {
      const res = await db.prepare(
        'SELECT key,size,thumb_key,med_key,width,height,exif_date ' +
        'FROM album_thumbs WHERE key IN ('
        + chunk.map(() => '?').join(',') + ')'
      ).bind(...chunk).all();
      for (const row of (res && res.results) || []) out.set(row.key, row);
    } catch (e) { /* no table yet */ }
  }
  return out;
}

export function rawUrlForKey(key) {
  return '/raw/' + String(key).split('/').map(encodeURIComponent).join('/');
}

// Public shape attached to a listing entry when the registry row
// matches the object's current size (a same-key overwrite with a
// different size invalidates the tiers until regenerated).
export function publicAlbumThumb(row, objectSize) {
  if (!row || row.size !== objectSize) return null;
  if (!row.thumb_key && !row.med_key) return null;
  const out = {};
  if (row.thumb_key) out.t = rawUrlForKey(row.thumb_key);
  if (row.med_key) out.m = rawUrlForKey(row.med_key);
  if (row.width && row.height) { out.w = row.width; out.h = row.height; }
  if (row.exif_date) out.exif = row.exif_date;
  return out;
}
