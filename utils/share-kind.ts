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
// Chinese type shown in subtitles.

const EXT_TYPES = {
  // Audio
  mp3: ['audio/mpeg', '音频'], m4a: ['audio/mp4', '音频'],
  aac: ['audio/aac', '音频'], wav: ['audio/wav', '音频'],
  flac: ['audio/flac', '音频'], ogg: ['audio/ogg', '音频'],
  opus: ['audio/opus', '音频'], wma: ['audio/x-ms-wma', '音频'],
  amr: ['audio/amr', '音频'], aiff: ['audio/aiff', '音频'],
  // Video
  mp4: ['video/mp4', '视频'], m4v: ['video/mp4', '视频'],
  webm: ['video/webm', '视频'], mov: ['video/quicktime', '视频'],
  mkv: ['video/x-matroska', '视频'], avi: ['video/x-msvideo', '视频'],
  wmv: ['video/x-ms-wmv', '视频'], flv: ['video/x-flv', '视频'],
  ts: ['video/mp2t', '视频'], mpg: ['video/mpeg', '视频'],
  mpeg: ['video/mpeg', '视频'], '3gp': ['video/3gpp', '视频'],
  // Images
  png: ['image/png', '图片'], jpg: ['image/jpeg', '图片'],
  jpeg: ['image/jpeg', '图片'], gif: ['image/gif', '图片'],
  webp: ['image/webp', '图片'], avif: ['image/avif', '图片'],
  bmp: ['image/bmp', '图片'], svg: ['image/svg+xml', '图片'],
  ico: ['image/x-icon', '图片'], tif: ['image/tiff', '图片'],
  tiff: ['image/tiff', '图片'], heic: ['image/heic', '图片'],
  heif: ['image/heif', '图片'],
  // Documents
  pdf: ['application/pdf', 'PDF 文档'],
  doc: ['application/msword', 'Word 文档'],
  docx: ['application/vnd.openxmlformats-officedocument'
    + '.wordprocessingml.document', 'Word 文档'],
  odt: ['application/vnd.oasis.opendocument.text', '文档'],
  rtf: ['application/rtf', '文档'],
  txt: ['text/plain', '文本'], md: ['text/markdown', '文本'],
  log: ['text/plain', '文本'],
  epub: ['application/epub+zip', '电子书'],
  mobi: ['application/x-mobipocket-ebook', '电子书'],
  // Spreadsheets / presentations
  xls: ['application/vnd.ms-excel', '表格'],
  xlsx: ['application/vnd.openxmlformats-officedocument'
    + '.spreadsheetml.sheet', '表格'],
  csv: ['text/csv', '表格'],
  ods: ['application/vnd.oasis.opendocument.spreadsheet', '表格'],
  ppt: ['application/vnd.ms-powerpoint', '演示文稿'],
  pptx: ['application/vnd.openxmlformats-officedocument'
    + '.presentationml.presentation', '演示文稿'],
  odp: ['application/vnd.oasis.opendocument.presentation', '演示文稿'],
  // Archives
  zip: ['application/zip', '压缩包'],
  rar: ['application/vnd.rar', '压缩包'],
  '7z': ['application/x-7z-compressed', '压缩包'],
  tar: ['application/x-tar', '压缩包'],
  gz: ['application/gzip', '压缩包'],
  bz2: ['application/x-bzip2', '压缩包'],
  xz: ['application/x-xz', '压缩包'],
  // Installers / packages
  apk: ['application/vnd.android.package-archive', 'Android 安装包'],
  ipa: ['application/octet-stream', 'iOS 安装包'],
  exe: ['application/octet-stream', '安装包'],
  msi: ['application/octet-stream', '安装包'],
  dmg: ['application/octet-stream', '安装包'],
  pkg: ['application/octet-stream', '安装包'],
  deb: ['application/octet-stream', '安装包'],
  // Code / data
  js: ['text/javascript', '代码'], mjs: ['text/javascript', '代码'],
  tsx: ['text/typescript', '代码'], jsx: ['text/javascript', '代码'],
  html: ['text/html', '代码'], htm: ['text/html', '代码'],
  css: ['text/css', '代码'], json: ['application/json', '代码'],
  xml: ['application/xml', '代码'], py: ['text/x-python', '代码'],
  java: ['text/x-java', '代码'], c: ['text/x-c', '代码'],
  cpp: ['text/x-c++', '代码'], h: ['text/x-c', '代码'],
  sh: ['text/x-sh', '代码'], sql: ['text/x-sql', '代码'],
  yml: ['text/yaml', '代码'], yaml: ['text/yaml', '代码'],
  toml: ['text/toml', '代码'],
};

export function shareKindForPrefix(prefix) {
  const clean = String(prefix || '').replace(/\/+$/, '');
  const name = clean.split('/').pop() || '';
  const dot = name.lastIndexOf('.');
  if (dot > 0 && dot < name.length - 1) {
    const ext = name.slice(dot + 1).toLowerCase();
    const hit = EXT_TYPES[ext];
    if (hit) {
      return { kind: 'file', contentType: hit[0], typeLabel: hit[1],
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
          if (ct && ct !== 'application/octet-stream') {
            row.contentType = ct;
          }
          if (row.typeLabel === '文件夹') row.typeLabel = '文件';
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
