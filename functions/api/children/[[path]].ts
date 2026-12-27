import { notFound, parseBucketPath } from '@/utils/bucket';
import { isFolderMarker, hasFolderMarkerSegment } from '@/utils/folder-marker';
import { resolveFileType } from '@/utils/file-type';
import {
  authRequiredResponseNoChallenge,
  canReadPath,
  canTraversePath,
  configCorruptResponse,
  forbiddenResponse,
  getPermissionsConfig,
  getProtectionConfig,
  getReadIdentity,
  isProtectedPath,
  shareGrantCovers,
  verifyShareGrant,
} from '@/utils/read-auth';
import { resolveAlias } from '@/utils/file-index';
import {
  albumFolderSummary, listAlbumRows, resolveAlbum,
} from '@/utils/album';
import {
  albumThumbsForKeys, albumThumbsForPrefix, publicAlbumThumb,
} from '@/utils/album-thumbs';
import {
  isPendingDeleteKey,
  listPendingDeletes,
  sweepPendingDeletesInBackground,
} from '@/utils/pending-delete';
import {
  recordStatInBackground, statsCodeForKey,
} from '@/utils/share-stats';
import {
  edgeCacheMatch,
  edgeCachePut,
  jsonWithEtag,
  withClientCacheControl,
} from '@/utils/edge-cache';

export async function onRequestGet(context) {
  try {
    const [bucket, path] = parseBucketPath(context);
    const db = context.env['DB'] || null;
    const prefix = path && `${path}/`;
    if (!bucket || prefix.startsWith('_$flaredrive$/')) return notFound();

    // Folder protection (caliber B): a protected prefix is hidden from
    // listings unless the caller is authenticated for it. Listing the
    // protected prefix itself directly challenges for login instead of
    // pretending it is empty, so the UI can pop the login dialog.
    // Anonymous listings (no cookie, no Basic Auth) are identical
    // for every visitor, so they may be served from the edge cache
    // for a few seconds instead of paying D1+R2 on every load.
    // Any credential at all bypasses the cache in both directions:
    // an authenticated listing can reveal protected entries and must
    // never be shared, and a just-logged-in user must never be
    // served the anonymous view. Browsers still revalidate
    // (max-age=0); only the edge holds the copy (s-maxage).
    const anonymous = !context.request.headers.get('Cookie')
      && !context.request.headers.get('Authorization');
    if (anonymous) {
      const hit = await edgeCacheMatch(context.request);
      if (hit) return hit;
    }
    // The four credential/config reads are independent D1 queries;
    // run them concurrently instead of serially (they were the bulk
    // of this endpoint's latency). A corrupt permissions library
    // reads as no rules: non-admins see no protected path, admins
    // are unaffected. Share grants are a second, independent read
    // credential: they cover exactly one shared subtree and never
    // widen account access. DAV does not consult grants at all (it
    // never calls this helper), so shares are web-only by
    // construction.
    // Due pending deletes execute before listing (closing the tab
    // during the undo window no longer cancels a confirmed delete);
    // still-pending targets are filtered out below. Anonymous edge
    // cache hits above may lag this by at most the 30s s-maxage.
    sweepPendingDeletesInBackground(context);
    const [config, permConfig, identity, grant, pending, albumRows] =
      await Promise.all([
        getProtectionConfig(db),
        getPermissionsConfig(db),
        getReadIdentity(context, db),
        verifyShareGrant(context, db),
        listPendingDeletes(db),
        listAlbumRows(db),
      ]);
    if (config.corrupted) return configCorruptResponse();
    const rules = permConfig.corrupted ? [] : permConfig.rules;
    const listPath = path || '';
    // Single-file share (v23 Sunday: share prefix is a full file key,
    // e.g. "Sermons/.../第4讲-William.pdf"). cleanShareRow normalizes
    // every prefix with a trailing "/", so the grant prefix reads as
    // "<file>/"; the normal listing below (prefix = path + "/") would
    // then list under "<file>/" and come back empty. When the
    // requested path IS the share root and that key exists as an
    // object, return it as the only file so the share page shows
    // exactly that file (click opens the viewer/player). Folder
    // shares are unaffected: head() of a folder path returns null
    // and execution falls through to the normal listing.
    if (grant && listPath) {
      const grantRoot = grant.prefix.replace(/\/+$/, '');
      if (listPath === grantRoot) {
        const head = await bucket.head(listPath);
        if (head) {
          const storedType =
            (head.httpMetadata && head.httpMetadata.contentType) || '';
          const normalizedType = resolveFileType(
            listPath, storedType).contentType;
          return new Response(
            JSON.stringify({
              value: [
                {
                  key: listPath,
                  size: head.size,
                  uploaded: head.uploaded,
                  httpMetadata: { contentType: normalizedType || '' },
                  customMetadata: head.customMetadata,
                },
              ],
              folders: [],
            }),
            { headers: { 'Content-Type': 'application/json' } }
          );
        }
      }
    }
    if (isProtectedPath(listPath, config.protected)) {
      if (!identity && !grant) return authRequiredResponseNoChallenge();
      // A protected folder may also be listed when the caller can
      // traverse it (a rule on a descendant): the listing itself only
      // shows readable or traversable children.
      if (
        !canReadPath(listPath, identity, config.protected, rules) &&
        !canTraversePath(listPath, identity, config.protected, rules) &&
        !shareGrantCovers(grant, listPath)
      ) {
        return forbiddenResponse();
      }
    }

    // R2 list returns at most 1000 keys per call; follow the cursor
    // so a folder with more entries is listed completely instead of
    // silently truncating at the first page.
    // Thumbnail-tier registry for this folder in parallel with the
    // R2 listing (one D1 query, no per-file heads).
    const thumbsPromise = albumThumbsForPrefix(db, prefix || '');
    const allObjects = [];
    const allPrefixes = [];
    let cursor;
    do {
      const page = await bucket.list({
        prefix,
        delimiter: '/',
        include: ['httpMetadata', 'customMetadata'],
        limit: 1000,
        ...(cursor ? { cursor } : {}),
      });
      allObjects.push(...(page.objects || []));
      allPrefixes.push(...(page.delimitedPrefixes || []));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    const objList = { objects: allObjects, delimitedPrefixes: allPrefixes };
    const thumbRows = await thumbsPromise;
    const objKeys = objList.objects
      // Folder markers are storage internals, never user files: hide
      // them here (and in every other listing) via the shared helper
      // so a future rename of the convention cannot leak again.
      .filter((obj) => !isFolderMarker(obj.key))
      // Transcode internals never appear in listings (same as the
      // _$flaredrive$/ system prefix below); they are only served
      // via /transcode/ under the source's protection.
      .filter(
        (obj) =>
          !obj.key.startsWith('_$transcoded$/') &&
          !obj.key.startsWith('_$transcode-jobs$/')
      )
      .filter((obj) => !isPendingDeleteKey(pending, obj.key))
      .filter(
        (obj) =>
          !isProtectedPath(obj.key, config.protected) ||
          canReadPath(obj.key, identity, config.protected, rules) ||
          shareGrantCovers(grant, obj.key)
      )
      .map((obj) => {
        const { key, size, uploaded, httpMetadata, customMetadata } = obj;
        // 列表统一按单一真相源判定显示类型（utils/file-type）：
        // 已知扩展名优先于存错/缺失的 contentType，.mp3 存成
        // octet-stream 也认音频；旧版前端同样受益。
        const storedType =
          (httpMetadata && httpMetadata.contentType) || '';
        const normalizedType = resolveFileType(
          key, storedType).contentType;
        // Field slimming (2026-12-24): the UI only reads
        // httpMetadata.contentType and customMetadata.thumbnail /
        // webViewLink; shipping full R2 metadata per file bloated
        // large-folder listings for nothing.
        const slimCustom = {};
        if (customMetadata && customMetadata.thumbnail) {
          slimCustom.thumbnail = customMetadata.thumbnail;
        }
        if (customMetadata && customMetadata.webViewLink) {
          slimCustom.webViewLink = customMetadata.webViewLink;
        }
        const entry = {
          key,
          size,
          uploaded,
          httpMetadata: {
            contentType: normalizedType || '',
          },
          customMetadata: slimCustom,
        };
        const albumThumb = publicAlbumThumb(thumbRows.get(key), size);
        if (albumThumb) entry.albumThumb = albumThumb;
        return entry;
      });

    let folders = objList.delimitedPrefixes.filter(
      (folder) => !isPendingDeleteKey(pending, folder)
    ).filter(
      (folder) =>
        // A folder named "_$folder$" can only come from an object
        // stored under a marker path; never show it as a folder.
        !hasFolderMarkerSegment(folder) &&
        !folder.startsWith('_$transcoded$/') &&
        !folder.startsWith('_$transcode-jobs$/') &&
        (!isProtectedPath(folder, config.protected) ||
          canReadPath(folder, identity, config.protected, rules) ||
          canTraversePath(folder, identity, config.protected, rules) ||
          shareGrantCovers(grant, folder))
    );
    if (!path)
      folders = folders.filter((folder) => folder !== '_$flaredrive$/');

    // Renamed-folder alias: an old /?p=<old prefix> link lists
    // nothing; tell the UI where the folder lives now so it can
    // jump there instead of showing an empty folder.
    let aliasPrefix = null;
    if (prefix && !objKeys.length && !folders.length) {
      const entry = await resolveAlias(db, prefix);
      if (entry && entry.kind === 'folder') aliasPrefix = entry.key;
    }
    // Album folders: the current folder's resolved marking (own or
    // inherited) drives the album page; visible subfolders that are
    // albums carry a cover collage + photo/video counts for the
    // folder-list card. Permission filtering above already decided
    // visibility, so summaries never leak a protected album.
    const album = resolveAlbum(albumRows, prefix || '');
    // Album view statistics: a share-grant visitor (code verified,
    // no account) listing an album folder counts one album_view on
    // the album folder's index code, deduped per visitor for 10
    // minutes so subfolder navigation does not inflate it. The
    // owner browsing their own album and anonymous/wrong-code
    // requests (no grant) never count. Runs in the background.
    if (album && grant && !identity
      && shareGrantCovers(grant, prefix || listPath)) {
      const albumPath = album.path;
      const statsJob = (async () => {
        const albumCode = await statsCodeForKey(db, albumPath, 'folder');
        if (albumCode) {
          await recordStatInBackground(context, albumCode, 'album_view',
            { dedupe: true });
        }
      })().catch(() => {});
      if (typeof context.waitUntil === 'function') {
        context.waitUntil(statsJob);
      }
    }
    const albumFolders = {};
    if (albumRows.length && folders.length) {
      // Bounded concurrency: each album summary scans R2, so a folder
      // full of sub-albums must not fan out unbounded list calls.
      const summaries = new Array(folders.length).fill(null);
      let next = 0;
      const worker = async () => {
        while (next < folders.length) {
          const i = next++;
          summaries[i] = await albumFolderSummary(
            bucket, albumRows, folders[i]).catch(() => null);
        }
      };
      await Promise.all([worker(), worker(), worker(), worker()]);
      folders.forEach((f, i) => {
        if (summaries[i]) albumFolders[f] = summaries[i];
      });
      // Cover collages use the 800w tier when generated (parallel
      // array; covers stay keys for compatibility).
      const coverKeys = Object.values(albumFolders)
        .flatMap((a) => a.covers || []);
      if (coverKeys.length) {
        const coverRows = await albumThumbsForKeys(db, coverKeys);
        for (const a of Object.values(albumFolders)) {
          a.coverThumbs = (a.covers || []).map((k) => {
            const row = coverRows.get(k);
            const pub = row ? publicAlbumThumb(row,
              (a.coverSizes || {})[k]) : null;
            return pub && pub.t ? pub.t : null;
          });
        }
      }
    }
    const response = await jsonWithEtag(
      context.request,
      { value: objKeys, folders, aliasPrefix, album, albumFolders },
      anonymous
        ? 'public, max-age=0, s-maxage=30'
        : 'private, no-cache'
    );
    if (!anonymous) return response;
    edgeCachePut(context, context.request, response);
    return withClientCacheControl(response);
  } catch (e) {
    return new Response(e.toString(), { status: 500 });
  }
}
