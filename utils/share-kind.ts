// Share target kind inference for display (icon + type label).
//
// Shares store only a prefix, and prefixes are normalized to always
// end with "/" (utils/read-auth normalizePrefix) — even when the
// share target is a single file. So "ends with /" cannot tell a
// folder share from a file share; the last path segment's extension
// can, for every common file type. Unknown/no extension falls back
// to folder here; callers with bucket access may refine that case
// with an R2 head check (see admin shares list).
//
// contentType feeds the frontend MimeIcon component (same icon and
// color system as the file list); typeLabel is the human-readable
// Chinese type shown in subtitles. The extension table itself is
// the single source of truth in utils/file-type.ts (mirror of
// assets/file-type.mjs).

import {
  EXT_TYPE_INFO, fileExtension, resolveFileType,
} from '@/utils/file-type';

export function shareKindForPrefix(prefix) {
  const ext = fileExtension(prefix);
  if (ext) {
    const hit = EXT_TYPE_INFO[ext];
    if (hit) {
      return { kind: 'file', contentType: hit[0], typeLabel: hit[2],
        known: true };
    }
    // Unknown extension: still a file shape, generic icon.
    if (/^[a-z0-9]{1,10}$/.test(ext)) {
      return { kind: 'file', contentType: '', typeLabel: '文件',
        known: false };
    }
  }
  return { kind: 'folder', contentType: '', typeLabel: '文件夹',
    known: false };
}

// Refines kind for rows whose extension inference was not conclusive
// (folder-shaped or unknown extension) with one R2 head per such row,
// in parallel: a real object at the prefix (minus trailing slash)
// means a file share, and its stored content type wins for the icon.
// Known-extension rows skip the head entirely, so the common case
// costs zero extra IO. Rows are mutated in place with
// kind/contentType/typeLabel. Never throws: on any failure the
// extension inference stands.
export async function enrichShareKinds(bucket, rows) {
  const jobs = [];
  for (const row of rows || []) {
    const info = shareKindForPrefix(row.prefix);
    row.kind = info.kind;
    row.contentType = info.contentType;
    row.typeLabel = info.typeLabel;
    if (info.known || !bucket) continue;
    const key = String(row.prefix || '').replace(/\/+$/, '');
    if (!key) continue;
    jobs.push((async () => {
      try {
        const head = await bucket.head(key);
        if (head) {
          row.kind = 'file';
          const ct = head.httpMetadata
            && head.httpMetadata.contentType;
          const resolved = resolveFileType(key, ct || '');
          row.contentType = resolved.contentType;
          row.typeLabel = resolved.typeLabel;
        } else {
          row.kind = 'folder';
          row.contentType = '';
          row.typeLabel = '文件夹';
        }
      } catch { /* inference stands */ }
    })());
  }
  await Promise.all(jobs);
  return rows;
}
