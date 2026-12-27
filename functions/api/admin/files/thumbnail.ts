// Album thumbnail tier upload (2026-12-27).
// POST /api/admin/files/thumbnail, multipart form:
//   key: original object key; size: original size (must match head)
//   width/height/exifDate: optional original metadata
//   thumb: 800w image blob; med: 1920w image blob (either optional)
// -> { thumb, med } raw URLs (null when not supplied)
// Admin cookie + write access to the original key. Tiers are derived
// cache: caps keep a bad client from storing originals as "thumbs".

import { parseBucketPath } from '@/utils/bucket';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';
import {
  canWritePath,
  getPermissionsConfig,
  requireAdminCookie,
  validateUserPath,
} from '@/utils/read-auth';
import {
  albumThumbKey,
  ensureAlbumThumbTable,
  rawUrlForKey,
} from '@/utils/album-thumbs';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const TIER_CAPS = { thumb: 1024 * 1024, med: 3 * 1024 * 1024 };
const TYPE_EXT = {
  'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png',
};

export async function onRequestPost(context) {
  const [bucket] = parseBucketPath(context);
  if (!bucket) return json({ error: 'no_bucket' }, 500);
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  let form;
  try {
    form = await context.request.formData();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const key = validateUserPath(String(form.get('key') || ''), false);
  const size = parseInt(String(form.get('size') || ''), 10);
  if (!key || key.startsWith('_$flaredrive$/')
      || hasFolderMarkerSegment(key) || !Number.isFinite(size)) {
    return json({ error: 'invalid_path' }, 400);
  }
  const permConfig = await getPermissionsConfig(db);
  const rules = permConfig.corrupted ? [] : permConfig.rules;
  if (!canWritePath(key, gate, rules)) {
    return json({ error: 'forbidden' }, 403);
  }
  const head = await bucket.head(key);
  if (!head) return json({ error: 'not_found' }, 404);
  if (head.size !== size) return json({ error: 'size_mismatch' }, 409);
  const uploadedMs = head.uploaded ? head.uploaded.getTime() : 0;
  const stored = {};
  for (const [field, tier] of [['thumb', 't'], ['med', 'm']]) {
    const blob = form.get(field);
    if (!blob || typeof blob.arrayBuffer !== 'function') continue;
    const ext = TYPE_EXT[(blob.type || '').toLowerCase()];
    if (!ext || blob.size === 0 || blob.size > TIER_CAPS[field]) {
      return json({ error: 'invalid_thumbnail' }, 400);
    }
    const thumbKey = albumThumbKey(tier, size, uploadedMs, key, ext);
    await bucket.put(thumbKey, await blob.arrayBuffer(), {
      httpMetadata: { contentType: blob.type },
    });
    stored[field] = thumbKey;
  }
  if (!stored.thumb && !stored.med) {
    return json({ error: 'missing_thumbnail' }, 400);
  }
  const num = (name) => {
    const v = parseInt(String(form.get(name) || ''), 10);
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  await ensureAlbumThumbTable(db);
  await db.prepare(
    'INSERT INTO album_thumbs (key,size,uploaded_ms,thumb_key,med_key,' +
    'width,height,exif_date,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ' +
    'ON CONFLICT(key) DO UPDATE SET size=excluded.size,' +
    'uploaded_ms=excluded.uploaded_ms,' +
    'thumb_key=COALESCE(excluded.thumb_key,album_thumbs.thumb_key),' +
    'med_key=COALESCE(excluded.med_key,album_thumbs.med_key),' +
    'width=COALESCE(excluded.width,album_thumbs.width),' +
    'height=COALESCE(excluded.height,album_thumbs.height),' +
    'exif_date=COALESCE(excluded.exif_date,album_thumbs.exif_date),' +
    'updated_at=excluded.updated_at'
  ).bind(key, size, uploadedMs, stored.thumb || null,
    stored.med || null, num('width'), num('height'), num('exifDate'),
    Date.now()).run();
  return json({
    thumb: stored.thumb ? rawUrlForKey(stored.thumb) : null,
    med: stored.med ? rawUrlForKey(stored.med) : null,
  });
}

export async function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return json({ error: 'method_not_allowed' }, 405);
}
