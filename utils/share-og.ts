// Share link-preview (Open Graph / Twitter card) metadata,
// 2026-12-28. Crawlers (WeChat, Telegram, Facebook, Twitter) fetch
// /s/<slug> without the extraction code, so the share shell now
// carries server-rendered preview meta: album title (folder name
// when the album has no title), file name for file shares, folder
// name for plain folder shares, plus a one-line description.
//
// Cover-image policy (leak assessment): the preview card is shown
// to anyone who sees the pasted link, code or not, so a
// code-required share does NOT expose its cover by default. The
// album owner may opt in per album ("链接预览显示封面",
// albums.preview_cover, default off); a no-code share may always
// show its cover. The same rule applies to single-image file
// shares (no per-file opt-in exists, so code-required image shares
// never expose the image). The extraction code itself is never
// read here and never appears in meta, og:url, or the cover URL;
// a ?code= in the pasted URL does not unlock the cover either.
//
// The cover is served from /s/<slug>/cover, which re-validates the
// share row (enabled, unexpired, cover-eligible) on every request
// and serves exactly that share's one cover image (1920w tier when
// available). Revoking/disabling/expiring the share, or turning
// the album toggle off, makes the route 404 immediately (short
// cache only). The slug is the capability; no other key is
// reachable through this route.

import {
  albumFolderSummary, listAlbumRows, resolveAlbum,
} from '@/utils/album';
import { albumThumbsForKeys } from '@/utils/album-thumbs';
import {
  ALBUM_COVER_EXT, fileExtension, resolveFileType,
} from '@/utils/file-type';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';
import { shareKindForPrefix } from '@/utils/share-kind';

export function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function leafName(prefix) {
  const parts = String(prefix || '').replace(/\/+$/, '').split('/');
  return parts[parts.length - 1] || '';
}

function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
  if (n < 1024 * 1024 * 1024) {
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }
  return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

function countsText(photos, videos) {
  const parts = [];
  if (photos) parts.push(photos + ' 张照片');
  if (videos) parts.push(videos + ' 个视频');
  return parts.join(' · ');
}

// Resolves everything the preview needs for one live share row.
// Returns null when the target cannot be described (caller keeps
// the generic shell). Never throws.
export async function resolveSharePreview(db, bucket, row) {
  try {
    const prefix = row.prefix;
    const kind = shareKindForPrefix(prefix);
    let isFile = kind.kind === 'file' && kind.known;
    let head = null;
    if (!isFile && bucket) {
      // Folder-shaped or unknown extension: one head decides
      // (same refinement as enrichShareKinds).
      head = await bucket.head(prefix.replace(/\/+$/, ''));
      if (head) isFile = true;
    }
    if (isFile) {
      const key = prefix.replace(/\/+$/, '');
      if (!head && bucket) head = await bucket.head(key);
      const ct = head && head.httpMetadata
        && head.httpMetadata.contentType;
      const resolved = resolveFileType(key, ct || '');
      const isImage = ALBUM_COVER_EXT.has(fileExtension(key));
      const descParts = [resolved.typeLabel || '文件'];
      if (head && head.size) descParts.push(formatSize(head.size));
      return {
        title: leafName(prefix) || 'FlarePan 分享',
        description: descParts.join(' · ') + ' · FlarePan 分享',
        coverKey: isImage ? key : '',
        coverEligible: isImage && !row.codeRequired,
      };
    }
    const rows = await listAlbumRows(db);
    const album = resolveAlbum(rows, prefix);
    if (album) {
      let summary = null;
      if (bucket) {
        summary = await albumFolderSummary(bucket, rows, prefix);
      }
      const counts = summary
        ? countsText(summary.photos, summary.videos) : '';
      // Only a cover the scan actually saw (a deleted coverKey
      // must not leave og:image pointing at a 404).
      const coverKey = summary
        ? (summary.covers || []).find(
            (c) => summary.coverSizes[c] !== undefined) || ''
        : '';
      return {
        title: album.title || leafName(prefix) || 'FlarePan 相册',
        description: album.subtitle
          || (counts ? counts + ' · FlarePan 相册分享'
            : 'FlarePan 相册分享'),
        coverKey,
        coverEligible: !!coverKey
          && (!row.codeRequired || !!album.previewCover),
      };
    }
    // Plain folder share: title is the folder name; description
    // counts direct contents (capped scan, marker objects excluded).
    let description = '文件夹 · FlarePan 分享';
    if (bucket) {
      const page = await bucket.list({ prefix, limit: 1000 });
      let files = 0;
      for (const obj of page.objects || []) {
        if (!hasFolderMarkerSegment(obj.key)
            && !obj.key.startsWith('_$')) files++;
      }
      if (files) {
        description = '文件夹 · 共 ' + files
          + (page.truncated ? '+' : '') + ' 个文件 · FlarePan 分享';
      }
    }
    return {
      title: leafName(prefix) || 'FlarePan 分享',
      description,
      coverKey: '',
      coverEligible: false,
    };
  } catch (e) {
    return null;
  }
}

// Meta tag block injected into the share shell <head>. og:url is
// the canonical code-free share URL on the requesting origin.
export function sharePreviewMeta(preview, origin, slug) {
  const title = escapeHtml(preview.title);
  const description = escapeHtml(preview.description);
  const url = escapeHtml(origin + '/s/' + slug);
  const lines = [
    '<meta name="description" content="' + description + '" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="FlarePan" />',
    '<meta property="og:title" content="' + title + '" />',
    '<meta property="og:description" content="' + description
      + '" />',
    '<meta property="og:url" content="' + url + '" />',
  ];
  if (preview.coverEligible && preview.coverKey) {
    const image = escapeHtml(origin + '/s/' + slug + '/cover');
    lines.push(
      '<meta property="og:image" content="' + image + '" />');
    lines.push(
      '<meta name="twitter:card" content="summary_large_image" />');
    lines.push(
      '<meta name="twitter:image" content="' + image + '" />');
  } else {
    lines.push('<meta name="twitter:card" content="summary" />');
  }
  lines.push(
    '<meta name="twitter:title" content="' + title + '" />');
  lines.push(
    '<meta name="twitter:description" content="' + description
      + '" />');
  return lines.join('\n    ');
}

// Serves the one cover image for a live, cover-eligible share.
// Any other state (unknown/disabled/expired share, code-required
// without the album opt-in, missing cover) is a plain 404 so the
// route reveals nothing beyond what the preview meta already did.
export async function serveShareCover(db, bucket, row, headOnly) {
  const notFound = () => new Response('Not found', {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  });
  if (!row || !row.enabled || !bucket) return notFound();
  const now = Math.floor(Date.now() / 1000);
  if (row.expiresAt !== null && row.expiresAt <= now) {
    return notFound();
  }
  const preview = await resolveSharePreview(db, bucket, row);
  if (!preview || !preview.coverEligible || !preview.coverKey) {
    return notFound();
  }
  // Prefer the 1920w tier, then 640w; fall back to the original
  // only when it is a web-renderable image of sane preview size.
  let serveKey = '';
  const thumbs = await albumThumbsForKeys(db, [preview.coverKey]);
  const thumbRow = thumbs.get(preview.coverKey);
  if (thumbRow && (thumbRow.med_key || thumbRow.thumb_key)) {
    serveKey = thumbRow.med_key || thumbRow.thumb_key;
  } else if (ALBUM_COVER_EXT.has(fileExtension(preview.coverKey))) {
    serveKey = preview.coverKey;
  }
  if (!serveKey) return notFound();
  const obj = await bucket.get(serveKey);
  if (!obj) return notFound();
  if (serveKey === preview.coverKey && obj.size > 10 * 1024 * 1024) {
    return notFound();
  }
  const ct = (obj.httpMetadata && obj.httpMetadata.contentType)
    || resolveFileType(serveKey, '').contentType
    || 'image/jpeg';
  const headers = {
    'Content-Type': ct,
    'Content-Length': String(obj.size),
    // Short cache: revoking the share or flipping the album
    // toggle takes effect within minutes at the edge; crawlers
    // keep their own copy regardless.
    'Cache-Control': 'public, max-age=300, s-maxage=300',
    'X-Content-Type-Options': 'nosniff',
  };
  return new Response(headOnly ? null : obj.body, { headers });
}
