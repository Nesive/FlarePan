// Global search over the main R2 drive (2026-12-22 residual batch).
//
// GET /api/search?q=<text>&offset=0&limit=50
// -> { results: [{ key, name, parent, kind, size?, uploaded?,
//        httpMetadata? }], total, offset, limit, truncated,
//      scanned, scope: 'main' | 'share', tookMs }
//
// Design choice: bounded R2 list scan instead of a D1 search index.
// The existing file_index table only holds objects that were shared
// or renamed (a subset), so indexing search on it would silently
// miss files; maintaining a complete index would need backfill plus
// hooks on every write path (web, DAV, transcode, external R2
// writes) and would still drift. A list scan is always consistent
// with the bucket, and at this library's scale (hundreds of objects)
// it is a single R2 page. The scan is hard-capped (MAX_SCAN objects,
// TIME_BUDGET_MS) and reports truncated=true when capped, so a huge
// bucket degrades to "searched the first N objects" instead of an
// unbounded scan or a timeout.
//
// Permission model (fail-closed, same helpers as /api/children):
//   - protected paths are only returned when canReadPath allows the
//     caller or a share grant covers them; anonymous callers never
//     see protected names or paths;
//   - when a share grant is present the search is scoped to the
//     shared subtree only (share visitors cannot enumerate the rest
//     of the drive through search);
//   - internal prefixes (folder markers, thumbnails, transcode) and
//     pending-delete targets are never returned;
//   - a corrupt protection config answers 500, never a best-effort
//     unfiltered result.
// Mounts (WebDAV / Google Drive) are not searched here; the UI says
// so explicitly when the caller is inside a mount.

import { parseBucketPath } from '@/utils/bucket';
import { clientIp, rateHitDb, tooManyRequests } from '@/utils/rate-limit';
import { isFolderMarker } from '@/utils/folder-marker';
import { resolveFileType } from '@/utils/file-type';
import {
  canReadPath,
  configCorruptResponse,
  getPermissionsConfig,
  getProtectionConfig,
  getReadIdentity,
  isProtectedPath,
  shareGrantCovers,
  verifyShareGrant,
} from '@/utils/read-auth';
import {
  isPendingDeleteKey,
  listPendingDeletes,
  sweepPendingDeletesInBackground,
} from '@/utils/pending-delete';

const MAX_SCAN = 20000;
const TIME_BUDGET_MS = 8000;
const MAX_LIMIT = 100;
const MAX_QUERY_LENGTH = 100;

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'private, no-store',
    },
  });
}

function isInternalKey(key) {
  return key.startsWith('_$flaredrive$/')
    || key.startsWith('_$transcoded$/')
    || key.startsWith('_$transcode-jobs$/')
    || key.split('/').includes('_$folder$');
}

export async function onRequestGet(context) {
  const t0 = Date.now();
  try {
    const [bucket] = parseBucketPath(context);
    const db = context.env['DB'] || null;
    if (!bucket) return json({ error: 'no_bucket' }, 500);
    const url = new URL(context.request.url);
    const q = (url.searchParams.get('q') || '').trim()
      .slice(0, MAX_QUERY_LENGTH);
    if (!q) return json({ error: 'empty_query' }, 400);
    const offset = Math.max(
      0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
    const limit = Math.min(
      MAX_LIMIT,
      Math.max(1, parseInt(url.searchParams.get('limit') || '50', 10) || 50)
    );

    // Due pending deletes execute before searching so a just-expired
    // undo window never resurfaces in results.
    sweepPendingDeletesInBackground(context);

    const [config, permConfig, identity, grant, pending] =
      await Promise.all([
        getProtectionConfig(db),
        getPermissionsConfig(db),
        getReadIdentity(context, db),
        verifyShareGrant(context, db),
        listPendingDeletes(db),
      ]);
    if (config.corrupted) return configCorruptResponse();
    const rules = permConfig.corrupted ? [] : permConfig.rules;
    // Anti-abuse (2026-12-31): each search scans R2 list pages,
    // so cap it per identity (share slug for visitors, IP for
    // anonymous) at 30/min — far above human typing pace.
    const searchKey = identity
      ? `search:user:${identity.user}`
      : grant
        ? `search:share:${grant.slug}`
        : `search:ip:${clientIp(context.request)}`;
    const searchLimit = await rateHitDb(db, searchKey, 30, 60000);
    if (searchLimit.limited) {
      return tooManyRequests(searchLimit.retryAfterSec);
    }

    const visible = (key) => {
      if (isInternalKey(key)) return false;
      if (isPendingDeleteKey(pending, key)) return false;
      if (grant) return shareGrantCovers(grant, key);
      if (!isProtectedPath(key, config.protected)) return true;
      return canReadPath(key, identity, config.protected, rules);
    };

    const needle = q.toLowerCase();
    const files = [];
    const folderKeys = new Set();
    let scanned = 0;
    let truncated = false;
    let cursor;
    do {
      const page = await bucket.list({
        cursor,
        limit: 1000,
        include: ['httpMetadata', 'customMetadata'],
      });
      for (const obj of page.objects || []) {
        scanned += 1;
        const key = obj.key;
        if (isInternalKey(key) && !isFolderMarker(key)) continue;
        // Folder markers materialise empty folders: the folder itself
        // is searchable even though the marker object is internal.
        const isMarker = isFolderMarker(key);
        const effectiveKey = isMarker
          ? key.slice(0, -'_$folder$'.length)
          : key;
        // Every ancestor folder of a visible object is a search
        // candidate; visibility is judged per folder below.
        const segments = effectiveKey.replace(/\/+$/, '').split('/');
        for (let i = 1; i < segments.length; i++) {
          folderKeys.add(segments.slice(0, i).join('/') + '/');
        }
        if (isMarker) {
          folderKeys.add(effectiveKey);
          continue;
        }
        if (!visible(key)) continue;
        const name = segments[segments.length - 1] || key;
        const nameLower = name.toLowerCase();
        const pathLower = key.toLowerCase();
        if (!nameLower.includes(needle) && !pathLower.includes(needle)) {
          continue;
        }
        const storedType =
          (obj.httpMetadata && obj.httpMetadata.contentType) || '';
        const normalizedType = resolveFileType(
          key, storedType).contentType;
        files.push({
          key,
          name,
          parent: segments.slice(0, -1).join('/'),
          kind: 'file',
          size: obj.size,
          uploaded: obj.uploaded,
          httpMetadata: { contentType: normalizedType || '' },
          customMetadata: obj.customMetadata,
          rank: nameLower === needle ? 0
            : nameLower.startsWith(needle) ? 1
              : nameLower.includes(needle) ? 2 : 3,
        });
      }
      if (scanned >= MAX_SCAN) {
        truncated = page.truncated === true;
        break;
      }
      if (Date.now() - t0 > TIME_BUDGET_MS) {
        truncated = page.truncated === true;
        break;
      }
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);

    const folders = [];
    for (const folderKey of folderKeys) {
      if (!visible(folderKey)) continue;
      const trimmed = folderKey.replace(/\/+$/, '');
      const segments = trimmed.split('/');
      const name = segments[segments.length - 1] || trimmed;
      const nameLower = name.toLowerCase();
      if (!nameLower.includes(needle)
        && !trimmed.toLowerCase().includes(needle)) {
        continue;
      }
      folders.push({
        key: folderKey,
        name,
        parent: segments.slice(0, -1).join('/'),
        kind: 'folder',
        rank: nameLower === needle ? 0
          : nameLower.startsWith(needle) ? 1
            : nameLower.includes(needle) ? 2 : 3,
      });
    }

    const all = [...folders, ...files].sort((a, b) =>
      a.rank - b.rank
      || a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true })
      || a.key.localeCompare(b.key));
    const total = all.length;
    const results = all.slice(offset, offset + limit)
      .map(({ rank, ...rest }) => rest);
    return json({
      results,
      total,
      offset,
      limit,
      truncated,
      scanned,
      scope: grant ? 'share' : 'main',
      tookMs: Date.now() - t0,
    });
  } catch (e) {
    return json({ error: 'search_failed' }, 500);
  }
}
