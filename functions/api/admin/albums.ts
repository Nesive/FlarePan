// Album folder management (cookie-session admin only).
// GET    /api/admin/albums -> { albums, folders }
//   albums: every marking row (incl. enabled=0 opt-outs);
//   folders: all folder prefixes (for the picker), capped scan.
// POST   /api/admin/albums { path, title, subtitle, coverKey,
//          defaultView, guestDownload, sort, enabled }  (upsert;
//          enabled=false records an inheritance opt-out)
// DELETE /api/admin/albums { path }  (remove the marking entirely;
//          the folder then inherits again / returns to plain list)
import { requireAdminCookie, validatePrefix } from '@/utils/read-auth';
import {
  ALBUM_SORTS, ALBUM_VIEWS, ensureAlbumTable, listAlbumRows,
  publicAlbum,
} from '@/utils/album';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';
import { albumMediaKind } from '@/utils/file-type';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function allFolders(bucket) {
  const folders = new Set();
  const counts = {};
  let cursor;
  let scanned = 0;
  let truncated = false;
  do {
    const page = await bucket.list({
      limit: 1000, ...(cursor ? { cursor } : {}),
    });
    for (const obj of page.objects || []) {
      scanned++;
      const parts = obj.key.split('/');
      let acc = '';
      for (let i = 0; i < parts.length - 1; i++) {
        acc += parts[i] + '/';
        if (!hasFolderMarkerSegment(acc)
            && !acc.startsWith('_$')) folders.add(acc);
      }
      // Direct-child media counts for the picker rows (same scan,
      // no extra R2 requests). Marker/placeholder objects excluded.
      const parent = parts.slice(0, -1).join('/');
      const kind = parent ? albumMediaKind(obj.key) : null;
      if (kind && !hasFolderMarkerSegment(parent + '/')
          && !parent.startsWith('_$')) {
        const c = counts[parent + '/']
          || (counts[parent + '/'] = { photos: 0, videos: 0 });
        if (kind === 'photo') c.photos++; else c.videos++;
      }
    }
    truncated = !!page.truncated && scanned >= 5000;
    cursor = page.truncated && scanned < 5000 ? page.cursor : undefined;
  } while (cursor);
  return { folders: [...folders].sort(), truncated, counts };
}

export async function onRequestGet(context) {
  const db = context.env['DB'] || null;
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  const bucket = context.env['BUCKET'];
  const [rows, scan] = await Promise.all([
    listAlbumRows(db),
    bucket ? allFolders(bucket)
      : { folders: [], truncated: false, counts: {} },
  ]);
  return json({
    albums: rows.map((r) => publicAlbum(r, r.path))
      .sort((a, b) => a.path.localeCompare(b.path)),
    folders: scan.folders,
    foldersTruncated: scan.truncated,
    folderCounts: scan.counts || {},
  });
}

export async function onRequestPost(context) {
  const db = context.env['DB'] || null;
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  let body;
  try { body = await context.request.json(); } catch (e) {
    return json({ error: 'bad_json' }, 400);
  }
  const path = validatePrefix(body && body.path);
  if (!path) return json({ error: 'invalid_path' }, 400);
  const title = String(body.title || '').slice(0, 120);
  const subtitle = String(body.subtitle || '').slice(0, 240);
  const coverKey = String(body.coverKey || '').slice(0, 1024);
  if (coverKey && !coverKey.startsWith(path)) {
    return json({ error: 'cover_outside_album' }, 400);
  }
  const view = ALBUM_VIEWS.includes(body.defaultView)
    ? body.defaultView : 'waterfall';
  const sort = ALBUM_SORTS.includes(body.sort) ? body.sort : 'date-desc';
  const guest = body.guestDownload === false ? 0 : 1;
  const enabled = body.enabled === false ? 0 : 1;
  await ensureAlbumTable(db);
  await db.prepare(
    'INSERT INTO albums (path,title,subtitle,cover_key,default_view,' +
    'guest_download,sort,enabled,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ' +
    'ON CONFLICT(path) DO UPDATE SET title=excluded.title,' +
    'subtitle=excluded.subtitle,cover_key=excluded.cover_key,' +
    'default_view=excluded.default_view,' +
    'guest_download=excluded.guest_download,sort=excluded.sort,' +
    'enabled=excluded.enabled,updated_at=excluded.updated_at'
  ).bind(path, title, subtitle, coverKey, view, guest, sort, enabled,
    Date.now()).run();
  return json({ ok: true, album: publicAlbum({
    path, title, subtitle, cover_key: coverKey, default_view: view,
    guest_download: guest, sort, enabled,
  }, path) });
}

export async function onRequestDelete(context) {
  const db = context.env['DB'] || null;
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  let body;
  try { body = await context.request.json(); } catch (e) {
    return json({ error: 'bad_json' }, 400);
  }
  const path = validatePrefix(body && body.path);
  if (!path) return json({ error: 'invalid_path' }, 400);
  await ensureAlbumTable(db);
  await db.prepare('DELETE FROM albums WHERE path = ?').bind(path).run();
  return json({ ok: true });
}
