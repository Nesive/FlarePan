import { notFound, parseBucketPath } from '@/utils/bucket';
import { resolveAlias } from '@/utils/file-index';
import { isFolderMarker } from '@/utils/folder-marker';
import {
  findAlbumMusic, listAlbumRows, resolveAlbumForFile,
} from '@/utils/album';
import { parseAlbumThumbPath } from '@/utils/album-thumbs';
import { resolveFileType } from '@/utils/file-type';
import {
  isPendingDeleteKey,
  listPendingDeletes,
  sweepPendingDeletesInBackground,
} from '@/utils/pending-delete';
import { serveR2Object } from '@/utils/r2serve';
import {
  edgeCacheMatchObject,
  edgeCachePutObject,
} from '@/utils/edge-cache';
import {
  isDownloadRequest,
  recordStatInBackground,
  statsCodeForKey,
} from '@/utils/share-stats';
import {
  authRequiredResponseNoChallenge,
  canReadPath,
  configCorruptResponse,
  forbiddenResponse,
  getPermissionsConfig,
  getProtectionConfig,
  getReadIdentity,
  isBrowserNavigation,
  isProtectedPath,
  shareGrantCovers,
  verifyShareGrant,
} from '@/utils/read-auth';

// Serves files straight from the R2 binding (not via the public r2.dev
// URL as before), so downloads keep working after public access on the
// bucket is closed. Folder protection applies here too: a protected key
// needs an authenticated caller with access to its prefix. Thumbnails
// under _$flaredrive$/ stay public, matching the existing write-side
// exception for that internal prefix.

async function handle(context) {
  const [bucket, path] = parseBucketPath(context);
  const db = context.env['DB'] || null;
  if (!bucket) return notFound();

  // A folder marker is a storage internal, never content: it is not
  // downloadable or previewable even when the URL is guessed.
  if (isFolderMarker(path)) return notFound();

  // Transcode internals are never web-servable via /raw/: the cache
  // inherits the source's protection and is only served via /transcode/.
  if (
    path.startsWith('_$transcoded$/') ||
    path.startsWith('_$transcode-jobs$/')
  ) {
    return notFound();
  }

  const isThumbnail = path.startsWith('_$flaredrive$/thumbnails/');
  // Album thumbnail tiers embed their original key: they authorize
  // exactly like the original (protected album thumbs are NOT
  // public, unlike the legacy 144px thumbnails above), and count as
  // preview, never as a download.
  const albumThumb = parseAlbumThumbPath(path);
  const authPath = albumThumb ? albumThumb.originalKey : path;
  // Pending-delete targets are already gone from the user's point of
  // view: direct links 404 during the undo window too.
  if (!isThumbnail && db) {
    // Sweep off the response path; the pending row itself hides
    // the target below, so a due-but-not-yet-executed delete
    // still 404s exactly as before.
    sweepPendingDeletesInBackground(context);
  }
  // Existence check and the four credential/config reads are
  // independent; run them concurrently instead of serially. The
  // head result is reused by serveR2Object (no duplicate R2 head).
  const [head, config, permConfig, identity, grant0, pending] =
    isThumbnail
      ? [null, null, null, null, null, []]
      : await Promise.all([
        albumThumb ? null : bucket.head(path),
        getProtectionConfig(db),
        getPermissionsConfig(db),
        getReadIdentity(context, db),
        verifyShareGrant(context, db),
        db ? listPendingDeletes(db) : [],
      ]);
  if (!isThumbnail && isPendingDeleteKey(pending, authPath)) {
    return notFound();
  }
  let grant = null;
  if (!isThumbnail) {
    if (config.corrupted) return configCorruptResponse();
    const rules = permConfig.corrupted ? [] : permConfig.rules;
    // Share grants are a second, independent read credential (see
    // children); DAV never consults them, so shares are web-only.
    grant = grant0;
    // Slideshow music exception: a share visitor authorized for an
    // album may stream that album's configured music even when the
    // audio file lives outside the shared folder. Playback only in
    // effect: the guest-download switch and download statistics
    // below both exempt album music.
    let albumMusic = false;
    if (grant && db && !identity
        && resolveFileType(authPath, '').category === 'audio') {
      const musicRow = findAlbumMusic(await listAlbumRows(db), authPath);
      albumMusic = !!(musicRow && shareGrantCovers(grant, musicRow.path));
    }
    context.data = context.data || {};
    context.data.albumMusic = albumMusic;
    if (
      !albumMusic &&
      !canReadPath(authPath, identity, config.protected, rules) &&
      !shareGrantCovers(grant, authPath)
    ) {
      if (!identity && !grant) {
        // Top-level navigation (user opening the file link in a tab):
        // send the browser back to the site, which pops the themed
        // login dialog and returns here after login. Any other
        // request gets the plain JSON 401 — never a native dialog.
        if (isBrowserNavigation(context.request)) {
          const u = new URL(context.request.url);
          const next = encodeURIComponent(u.pathname + u.search);
          return Response.redirect(
            new URL(`/?login=1&next=${next}`, u.origin).toString(),
            302
          );
        }
        return authRequiredResponseNoChallenge();
      }
      return forbiddenResponse();
    }
  }

  // Index-code alias fallback (after the auth check above, so a
  // protected path answers 401/403 whether or not the object
  // exists — existence of protected names is not public either): a pre-index long link (or an old Sink
  // short link pointing at one) names the object's previous path.
  // When the object itself is gone but an alias exists, redirect to
  // the stable /f/<code> link, which resolves the current path.
  // Protection is enforced at the destination, as for any link.
  if (!isThumbnail && !albumThumb && !head) {
    const entry = await resolveAlias(db, path);
    if (entry) {
      const u = new URL(context.request.url);
      return new Response(null, {
        status: 302,
        headers: {
          Location: `${u.origin}/f/${entry.code}`,
          'Cache-Control': 'no-store',
        },
      });
    }
    return notFound();
  }
  // Album guest-download switch: a share visitor (authorized by the
  // grant alone, no account) may preview an album whose owner turned
  // guest download off, but the download itself is refused here, not
  // just hidden in the UI. Logged-in accounts are unaffected.
  if (!isThumbnail && !albumThumb && isDownloadRequest(context.request)
      && grant && shareGrantCovers(grant, path) && !identity
      && !(context.data && context.data.albumMusic)) {
    const album = resolveAlbumForFile(await listAlbumRows(db), path);
    if (album && !album.guestDownload) return forbiddenResponse();
  }

  // Aggregate statistics: a real download (never preview/streaming,
  // HEAD precheck or thumbnail) counts once per visitor per file
  // per 10 minutes, so Range slices/resumes do not multiply. The
  // event lands on the file's index code, plus the share folder's
  // code when a share grant authorized this download.
  if (!isThumbnail && !albumThumb && isDownloadRequest(context.request)
      && !(context.data && context.data.albumMusic)) {
    // Statistics never delay the download: even the index-code
    // lookups run in the background now (they used to be awaited
    // before the first byte).
    const viaShare = !!(grant && shareGrantCovers(grant, path));
    const statsJob = (async () => {
      const fileCode = await statsCodeForKey(db, path, 'file');
      if (fileCode) {
        await recordStatInBackground(context, fileCode, 'download',
          { dedupe: true });
      }
      if (viaShare) {
        const folderCode = await statsCodeForKey(db, grant.prefix, 'folder');
        if (folderCode) {
          await recordStatInBackground(context, folderCode, 'download',
            { dedupe: true, mirror: false });
        }
      }
    })().catch(() => {});
    if (typeof context.waitUntil === 'function') {
      context.waitUntil(statsJob);
    }
  }

  const extraHeaders = {};
  if (isThumbnail) {
    extraHeaders['Cache-Control'] =
      'public, max-age=31536000, immutable';
  }
  if (albumThumb) {
    // Immutable per size+uploaded path; private because the album
    // may be protected (shared caches must not hold it). The edge
    // copy below is only ever matched AFTER this request passed
    // authorization above (see edge-cache.ts safety contract).
    extraHeaders['Cache-Control'] =
      'private, max-age=31536000, immutable';
  }
  if (isThumbnail || albumThumb) {
    // CDN layer: Cache API in front of R2 (Worker responses bypass
    // the zone cache, so without this every tile re-read R2).
    const keyUrl = new URL(context.request.url);
    keyUrl.search = '';
    const hit = await edgeCacheMatchObject(
      context.request, keyUrl.toString(),
      extraHeaders['Cache-Control']);
    if (hit) return hit;
    if (context.request.method === 'GET'
        && !context.request.headers.get('Range')) {
      // Single R2 get, no preceding head: the tier path embeds
      // size+uploaded, and get() returns size/etag/type itself.
      const obj = await bucket.get(path);
      if (!obj) return notFound();
      const headers = new Headers(extraHeaders);
      headers.set('Content-Type',
        (obj.httpMetadata && obj.httpMetadata.contentType)
        || (path.endsWith('.webp') ? 'image/webp'
          : path.endsWith('.png') ? 'image/png' : 'image/jpeg'));
      headers.set('Content-Length', String(obj.size));
      headers.set('Accept-Ranges', 'bytes');
      if (obj.httpEtag) headers.set('ETag', obj.httpEtag);
      if (obj.uploaded) {
        headers.set('Last-Modified', obj.uploaded.toUTCString());
      }
      headers.set('X-Pan-Cache', 'MISS');
      const response = new Response(obj.body, { status: 200, headers });
      edgeCachePutObject(context, keyUrl.toString(), response);
      return response;
    }
  }
  // Public-file edge cache (2026-12-31 anti-abuse): repeat full
  // downloads of public files (or files under a no-code share
  // that allows guest download, already enforced above) are
  // served from the Cache API instead of re-reading R2. Safety:
  // authorization for THIS request already passed above, so a
  // revoked share, a changed extraction code or a newly
  // protected folder answers 401/403 before any cache match;
  // the key embeds the object ETag, so an overwrite misses and
  // fetches fresh bytes; a deleted object 404s on the head check
  // above before matching. Range requests bypass (media seeking
  // and resumable downloads always read R2). Protected files
  // reached by account or coded share are never cached here.
  const publicCacheable = !isThumbnail && !albumThumb && head
    && head.size <= 256 * 1024 * 1024
    && !context.request.headers.get('Range')
    && (!isProtectedPath(path, config.protected)
      || (grant && grant.codeRequired === false
        && shareGrantCovers(grant, path)));
  if (publicCacheable) {
    const etag = (head.httpEtag || '').replace(/"/g, '');
    const keyUrl = new URL(context.request.url);
    keyUrl.search = `?v=${encodeURIComponent(etag)}`;
    const hit = await edgeCacheMatchObject(
      context.request, keyUrl.toString(), 'private, no-cache');
    if (hit) return hit;
    const response = await serveR2Object(
      context, bucket, path, extraHeaders, head);
    if (context.request.method === 'GET' && response.status === 200) {
      edgeCachePutObject(context, keyUrl.toString(), response, 3600);
      const headers = new Headers(response.headers);
      headers.set('X-Pan-Cache', 'MISS');
      return new Response(response.body, { status: 200, headers });
    }
    return response;
  }
  return serveR2Object(context, bucket, path, extraHeaders, head);
}

export async function onRequestGet(context) {
  return handle(context);
}

export async function onRequestHead(context) {
  return handle(context);
}
