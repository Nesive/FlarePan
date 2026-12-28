// Album folders (2026-12-27, test-env first): a folder can be marked
// as an album in D1 without touching the files themselves. Settings:
// title, subtitle, cover key, default view, guest-download switch,
// sort order and an optional slideshow background-music key (any
// audio file in the drive; share visitors authorized for the album
// may stream it even when it lives outside the shared folder, and
// the guest-download switch never blocks playback). Subfolders inherit the nearest marked ancestor; a row
// with enabled=0 is an explicit opt-out that stops inheritance for
// that subtree (the folder falls back to the plain list).
// The table is created lazily (same pattern as permission_audit) and
// also shipped as migration 0014 for fresh installs.

import { albumMediaKind } from '@/utils/file-type';

export const ALBUM_VIEWS = ['waterfall', 'timeline', 'slideshow'];
export const ALBUM_SORTS = ['date-desc', 'date-asc', 'name'];

export const mediaKind = albumMediaKind;

export async function ensureAlbumTable(db) {
  if (!db) return;
  await db.prepare(
    'CREATE TABLE IF NOT EXISTS albums (' +
    'path TEXT PRIMARY KEY, title TEXT, subtitle TEXT, cover_key TEXT, ' +
    'default_view TEXT, guest_download INTEGER NOT NULL DEFAULT 1, ' +
    'sort TEXT, enabled INTEGER NOT NULL DEFAULT 1, updated_at INTEGER, ' +
    'music_key TEXT, preview_cover INTEGER NOT NULL DEFAULT 0)'
  ).run();
  // Pre-0016 installs: add the column once (duplicate-column error
  // on steady state is expected and ignored).
  try {
    await db.prepare(
      'ALTER TABLE albums ADD COLUMN music_key TEXT').run();
  } catch (e) { /* already present */ }
  // Pre-0017 installs: link-preview cover opt-in (default off;
  // see utils/share-og.ts for the leak policy).
  try {
    await db.prepare(
      'ALTER TABLE albums ADD COLUMN preview_cover ' +
      'INTEGER NOT NULL DEFAULT 0').run();
  } catch (e) { /* already present */ }
}

let albumColumnsReady = false;
export async function listAlbumRows(db) {
  if (!db) return [];
  // Self-heal missing columns on the READ path too (2026-12-28:
  // production albums lacked music_key because migration 0016 was
  // never applied and only the admin write path ensured columns,
  // so a saved music choice could never take effect). Once per
  // isolate; duplicate-column errors are ignored inside.
  if (!albumColumnsReady) {
    albumColumnsReady = true;
    await ensureAlbumTable(db).catch(() => {});
  }
  try {
    const res = await db.prepare('SELECT * FROM albums').all();
    return (res && res.results) || [];
  } catch (e) {
    // Fresh install without migration 0014: create once, retry once.
    // Steady state pays one D1 query here, not CREATE + SELECT.
    try {
      await ensureAlbumTable(db);
      const res = await db.prepare('SELECT * FROM albums').all();
      return (res && res.results) || [];
    } catch (e2) {
      return [];
    }
  }
}

export function publicAlbum(row, forPath) {
  if (!row) return null;
  return {
    path: row.path,
    title: row.title || '',
    subtitle: row.subtitle || '',
    coverKey: row.cover_key || '',
    musicKey: row.music_key || '',
    defaultView: ALBUM_VIEWS.includes(row.default_view)
      ? row.default_view : 'waterfall',
    guestDownload: row.guest_download !== 0,
    previewCover: row.preview_cover === 1,
    sort: ALBUM_SORTS.includes(row.sort) ? row.sort : 'date-desc',
    enabled: row.enabled !== 0,
    inherited: !!forPath && row.path !== forPath,
  };
}

// Nearest marked ancestor (including the folder itself) wins; an
// enabled=0 row stops inheritance and resolves to no album.
export function resolveAlbum(rows, folderPath) {
  const p = folderPath
    ? (folderPath.endsWith('/') ? folderPath : folderPath + '/')
    : '';
  if (!p) return null;
  let best = null;
  for (const row of rows || []) {
    if (row.path && p.startsWith(row.path)) {
      if (!best || row.path.length > best.path.length) best = row;
    }
  }
  if (!best || best.enabled === 0) return null;
  return publicAlbum(best, p);
}

// Album for a file key: resolve on its parent folder chain.
export function resolveAlbumForFile(rows, key) {
  const idx = String(key || '').lastIndexOf('/');
  if (idx < 0) return null;
  return resolveAlbum(rows, key.slice(0, idx + 1));
}

// Cover collage + photo/video counts for a folder-list album card.
// Scans at most 2000 keys under the folder (demo-scale albums are far
// below that); counts are exact up to the cap.
export async function albumFolderSummary(bucket, rows, folder) {
  const album = resolveAlbum(rows, folder);
  if (!album) return null;
  let photos = 0;
  let videos = 0;
  const covers = [];
  const coverSizes = {};
  if (album.coverKey) covers.push(album.coverKey);
  let cursor;
  let scanned = 0;
  let truncated = false;
  do {
    const page = await bucket.list({
      prefix: folder, limit: 1000,
      ...(cursor ? { cursor } : {}),
    });
    for (const obj of page.objects || []) {
      scanned++;
      const kind = mediaKind(obj.key);
      if (covers.includes(obj.key)) coverSizes[obj.key] = obj.size;
      if (kind === 'photo') {
        photos++;
        if (covers.length < 4 && !covers.includes(obj.key)
            && !/\.(heic|heif)$/i.test(obj.key)) {
          covers.push(obj.key);
          coverSizes[obj.key] = obj.size;
        }
      } else if (kind === 'video') videos++;
    }
    truncated = !!page.truncated && scanned >= 2000;
    cursor = page.truncated && scanned < 2000 ? page.cursor : undefined;
  } while (cursor);
  return { ...album, photos, videos, covers: covers.slice(0, 4),
    coverSizes, truncated };
}

// The enabled album row that configured `key` as slideshow music,
// or null. Raw serving uses this to authorize share-visitor
// playback of music stored outside the shared folder.
export function findAlbumMusic(rows, key) {
  if (!key) return null;
  for (const row of rows || []) {
    if (row.enabled !== 0 && row.music_key && row.music_key === key) {
      return row;
    }
  }
  return null;
}
