// Server mirror of assets/file-type.mjs (same table, same priority).
// Keep the two in sync: display type must not depend on which
// surface or side resolved it.
//
// Every surface (front list, admin files, shares, overview, stats,
// search, info card, share title, DAV/Drive mounts) resolves type
// through resolveFileType instead of trusting the stored
// Content-Type alone. Stored types are unreliable in the wild:
// historical uploads landed as application/octet-stream or with a
// wrong type, which made some .mp3 files render a document icon
// while others (stored audio/mpeg) rendered the audio icon.
//
// Priority (display only; /raw/ serving keeps its own rules):
//   1. Google-native stored types (application/vnd.google-apps.*)
//      win — those files often have no extension at all.
//   2. A known extension wins over the stored type, so the icon
//      always matches the visible filename (.MP3, .Mp3, double
//      extensions take the last segment: a.tar.gz archive,
//      a.mp3.txt text, a.txt.mp3 audio).
//   3. Ambiguous .ts: a meaningful stored type wins (TypeScript
//      source text/plain vs MPEG-TS video/mp2t); missing or
//      octet-stream falls back to video (existing behaviour).
//   4. Unknown/no extension: a meaningful stored type decides;
//      octet-stream/missing is generic.
// Extension matching is case-insensitive.
export const EXT_TYPE_INFO = {
  "3g2": ["video/3gpp2", "video", "视频"],
  "3gp": ["video/3gpp", "video", "视频"],
  "3gpp": ["video/3gpp", "video", "视频"],
  "7z": ["application/x-7z-compressed", "archive", "7z 压缩包"],
  "aac": ["audio/aac", "audio", "音频"],
  "aif": ["audio/aiff", "audio", "音频"],
  "aiff": ["audio/aiff", "audio", "音频"],
  "amr": ["audio/amr", "audio", "音频"],
  "amv": ["video/x-amv", "video", "视频"],
  "apk": ["application/vnd.android.package-archive", "apk", "Android 安装包"],
  "appimage": ["application/vnd.appimage", "installer", "安装包"],
  "asf": ["video/x-ms-asf", "video", "视频"],
  "asx": ["video/x-ms-asf", "video", "视频"],
  "avi": ["video/x-msvideo", "video", "视频"],
  "avif": ["image/avif", "image", "图片"],
  "avs": ["video/x-avs", "video", "视频"],
  "azw3": ["application/vnd.amazon.ebook", "ebook", "电子书"],
  "bash": ["text/x-sh", "code", "代码"],
  "bat": ["application/x-bat", "code", "批处理脚本"],
  "bik": ["video/x-bik", "video", "视频"],
  "bmp": ["image/bmp", "image", "图片"],
  "bz2": ["application/x-bzip2", "archive", "BZIP2 压缩包"],
  "c": ["text/x-c", "code", "代码"],
  "cc": ["text/x-c++", "code", "代码"],
  "cfg": ["text/plain", "text", "文本"],
  "cjs": ["text/javascript", "code", "代码"],
  "conf": ["text/plain", "text", "文本"],
  "cpp": ["text/x-c++", "code", "代码"],
  "cs": ["text/x-csharp", "code", "代码"],
  "css": ["text/css", "code", "代码"],
  "csv": ["text/csv", "sheet", "表格"],
  "deb": ["application/vnd.debian.binary-package", "installer", "安装包"],
  "diff": ["text/x-diff", "code", "代码"],
  "divx": ["video/divx", "video", "视频"],
  "dmg": ["application/x-apple-diskimage", "installer", "macOS 镜像"],
  "doc": ["application/msword", "doc", "Word 文档"],
  "docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "doc", "Word 文档"],
  "drc": ["video/x-drc", "video", "视频"],
  "env": ["text/plain", "text", "文本"],
  "epub": ["application/epub+zip", "ebook", "电子书"],
  "exe": ["application/x-msdownload", "installer", "Windows 程序"],
  "f4v": ["video/mp4", "video", "视频"],
  "flac": ["audio/flac", "audio", "音频"],
  "flc": ["video/x-flc", "video", "视频"],
  "fli": ["video/x-fli", "video", "视频"],
  "flv": ["video/x-flv", "video", "视频"],
  "gif": ["image/gif", "image", "图片"],
  "go": ["text/x-go", "code", "代码"],
  "gvi": ["video/x-gvi", "video", "视频"],
  "gz": ["application/gzip", "archive", "GZIP 压缩包"],
  "h": ["text/x-c", "code", "代码"],
  "heic": ["image/heic", "image", "图片"],
  "heif": ["image/heif", "image", "图片"],
  "hpp": ["text/x-c++", "code", "代码"],
  "htm": ["text/html", "code", "代码"],
  "html": ["text/html", "code", "代码"],
  "ico": ["image/x-icon", "image", "图片"],
  "ini": ["text/plain", "text", "文本"],
  "ipa": ["application/octet-stream", "installer", "iOS 安装包"],
  "java": ["text/x-java", "code", "代码"],
  "jpeg": ["image/jpeg", "image", "图片"],
  "jpg": ["image/jpeg", "image", "图片"],
  "js": ["text/javascript", "code", "代码"],
  "json": ["application/json", "code", "代码"],
  "json5": ["application/json", "code", "代码"],
  "jsx": ["text/javascript", "code", "代码"],
  "key": ["application/x-iwork-keynote-sffkey", "slides", "Keynote 演示"],
  "log": ["text/plain", "text", "文本"],
  "m2ts": ["video/mp2t", "video", "视频"],
  "m2v": ["video/mpeg", "video", "视频"],
  "m3u8": ["application/vnd.apple.mpegurl", "video", "视频"],
  "m4a": ["audio/mp4", "audio", "音频"],
  "m4v": ["video/mp4", "video", "视频"],
  "markdown": ["text/markdown", "text", "文本"],
  "md": ["text/markdown", "text", "文本"],
  "mid": ["audio/midi", "audio", "音频"],
  "midi": ["audio/midi", "audio", "音频"],
  "mjs": ["text/javascript", "code", "代码"],
  "mk3d": ["video/x-matroska", "video", "视频"],
  "mkv": ["video/x-matroska", "video", "视频"],
  "mobi": ["application/x-mobipocket-ebook", "ebook", "电子书"],
  "mov": ["video/quicktime", "video", "视频"],
  "mp2v": ["video/mpeg", "video", "视频"],
  "mp3": ["audio/mpeg", "audio", "音频"],
  "mp4": ["video/mp4", "video", "视频"],
  "mpe": ["video/mpeg", "video", "视频"],
  "mpeg": ["video/mpeg", "video", "视频"],
  "mpg": ["video/mpeg", "video", "视频"],
  "mpkg": ["application/vnd.apple.installer+xml", "installer", "安装包"],
  "mpv": ["video/mpeg", "video", "视频"],
  "msi": ["application/x-msi", "installer", "Windows 安装包"],
  "mts": ["video/mp2t", "video", "视频"],
  "nsv": ["video/x-nsv", "video", "视频"],
  "numbers": ["application/x-iwork-numbers-sffnumbers", "sheet", "Numbers 表格"],
  "odp": ["application/vnd.oasis.opendocument.presentation", "slides", "OpenDocument 演示"],
  "ods": ["application/vnd.oasis.opendocument.spreadsheet", "sheet", "OpenDocument 表格"],
  "odt": ["application/vnd.oasis.opendocument.text", "doc", "OpenDocument 文档"],
  "oga": ["audio/ogg", "audio", "音频"],
  "ogg": ["audio/ogg", "audio", "音频"],
  "ogm": ["application/ogg", "video", "视频"],
  "ogv": ["video/ogg", "video", "视频"],
  "opus": ["audio/opus", "audio", "音频"],
  "otf": ["font/otf", "font", "字体"],
  "pages": ["application/x-iwork-pages-sffpages", "doc", "Pages 文档"],
  "patch": ["text/x-diff", "code", "代码"],
  "pdf": ["application/pdf", "pdf", "PDF 文档"],
  "php": ["text/x-php", "code", "代码"],
  "pkg": ["application/vnd.apple.installer+xml", "installer", "macOS 安装包"],
  "png": ["image/png", "image", "图片"],
  "ppt": ["application/vnd.ms-powerpoint", "slides", "PowerPoint 演示"],
  "pptx": ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "slides", "PowerPoint 演示"],
  "py": ["text/x-python", "code", "代码"],
  "qt": ["video/quicktime", "video", "视频"],
  "rar": ["application/vnd.rar", "archive", "RAR 压缩包"],
  "rb": ["text/x-ruby", "code", "代码"],
  "rm": ["application/vnd.rn-realmedia", "video", "视频"],
  "rmvb": ["application/vnd.rn-realmedia-vbr", "video", "视频"],
  "roq": ["video/x-roq", "video", "视频"],
  "rpm": ["application/x-rpm", "installer", "安装包"],
  "rs": ["text/x-rust", "code", "代码"],
  "rst": ["text/x-rst", "text", "文本"],
  "rtf": ["application/rtf", "doc", "Word 文档"],
  "sh": ["text/x-sh", "code", "Shell 脚本"],
  "smk": ["video/x-smk", "video", "视频"],
  "sql": ["text/x-sql", "code", "代码"],
  "srt": ["application/x-subrip", "text", "文本"],
  "svg": ["image/svg+xml", "image", "图片"],
  "tar": ["application/x-tar", "archive", "TAR 归档"],
  "tex": ["text/x-tex", "text", "文本"],
  "text": ["text/plain", "text", "文本"],
  "tif": ["image/tiff", "image", "图片"],
  "tiff": ["image/tiff", "image", "图片"],
  "tod": ["video/mp2t", "video", "视频"],
  "toml": ["text/toml", "code", "代码"],
  "tsv": ["text/tab-separated-values", "text", "文本"],
  "tsx": ["text/typescript", "code", "代码"],
  "ttf": ["font/ttf", "font", "字体"],
  "txt": ["text/plain", "text", "文本"],
  "viv": ["video/vnd.vivo", "video", "视频"],
  "vivo": ["video/vnd.vivo", "video", "视频"],
  "vob": ["video/mpeg", "video", "视频"],
  "vtt": ["text/vtt", "text", "文本"],
  "wav": ["audio/wav", "audio", "音频"],
  "weba": ["audio/webm", "audio", "音频"],
  "webm": ["video/webm", "video", "视频"],
  "webp": ["image/webp", "image", "图片"],
  "wm": ["video/x-ms-wm", "video", "视频"],
  "wma": ["audio/x-ms-wma", "audio", "音频"],
  "wmv": ["video/x-ms-wmv", "video", "视频"],
  "wmx": ["video/x-ms-wmx", "video", "视频"],
  "woff": ["font/woff", "font", "字体"],
  "woff2": ["font/woff2", "font", "字体"],
  "wvx": ["video/x-ms-wvx", "video", "视频"],
  "xls": ["application/vnd.ms-excel", "sheet", "Excel 表格"],
  "xlsx": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "sheet", "Excel 表格"],
  "xml": ["application/xml", "code", "代码"],
  "xz": ["application/x-xz", "archive", "XZ 压缩包"],
  "yaml": ["text/yaml", "code", "代码"],
  "yml": ["text/yaml", "code", "代码"],
  "zip": ["application/zip", "archive", "ZIP 压缩包"],
  "zsh": ["text/x-sh", "code", "代码"],
  "zst": ["application/zstd", "archive", "压缩包"],
};

export function fileExtension(name) {
  const base = String(name || '').replace(/\/+$/, '').split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

function cleanStored(stored) {
  const ct = String(stored || '').split(';')[0].trim().toLowerCase();
  return ct === 'application/octet-stream' ? '' : ct;
}

export function categoryForContentType(ct) {
  if (!ct) return 'other';
  if (ct.startsWith('audio/')) return 'audio';
  if (ct.startsWith('video/')) return 'video';
  if (ct.startsWith('image/')) return 'image';
  if (ct === 'application/pdf') return 'pdf';
  if (ct === 'application/vnd.android.package-archive') return 'apk';
  if (ct.includes('zip') || ct.includes('rar') || ct.includes('gzip')
      || ct.includes('7z') || ct.includes('tar')
      || ct.includes('compressed')) return 'archive';
  if (ct.includes('spreadsheet') || ct.includes('excel')
      || ct === 'text/csv') return 'sheet';
  if (ct.includes('presentation') || ct.includes('powerpoint')) return 'slides';
  if (ct.includes('word') || ct.includes('msword')
      || ct.includes('opendocument.text')) return 'doc';
  if (ct.startsWith('font/')) return 'font';
  if (ct.startsWith('text/') || ct.includes('json') || ct.includes('xml')
      || ct.includes('javascript') || ct.includes('typescript')
      || ct.includes('x-python') || ct.includes('x-java')
      || ct.includes('x-c')) return 'code';
  return 'other';
}

const CATEGORY_LABELS = {
  audio: '音频', video: '视频', image: '图片', pdf: 'PDF 文档',
  doc: '文档', sheet: '表格', slides: '演示文稿', text: '文本',
  ebook: '电子书', archive: '压缩包', apk: 'Android 安装包',
  installer: '安装包', code: '代码', font: '字体', other: '文件',
};

export function resolveFileType(name, storedContentType) {
  const ext = fileExtension(name);
  const stored = cleanStored(storedContentType);
  if (stored.startsWith('application/vnd.google-apps.')) {
    const category = stored.includes('spreadsheet') ? 'sheet'
      : stored.includes('presentation') ? 'slides' : 'doc';
    return { ext, contentType: stored, category,
      typeLabel: 'Google 原生文件', known: true };
  }
  if (ext === 'ts') {
    if (stored) {
      const category = categoryForContentType(stored);
      return { ext, contentType: stored, category,
        typeLabel: CATEGORY_LABELS[category] || '文件', known: true };
    }
    return { ext, contentType: 'video/mp2t', category: 'video',
      typeLabel: '视频', known: true };
  }
  const hit = EXT_TYPE_INFO[ext];
  if (hit) {
    return { ext, contentType: hit[0], category: hit[1],
      typeLabel: hit[2], known: true };
  }
  if (stored) {
    const category = categoryForContentType(stored);
    return { ext, contentType: stored, category,
      typeLabel: CATEGORY_LABELS[category] || '文件', known: false };
  }
  return { ext, contentType: '', category: 'other',
    typeLabel: '文件', known: false };
}

// Album media kinds: the album feature's photo/video extension sets
// live here (single source, mirrored in utils/file-type.ts) instead
// of being re-declared in AlbumView/AlbumAdmin/utils/album. This is
// deliberately narrower than the image/video categories above
// (no ico/flv/...): album behaviour is unchanged.
export const ALBUM_PHOTO_EXT = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'heic', 'heif',
  'tif', 'tiff', 'svg',
]);
export const ALBUM_VIDEO_EXT = new Set([
  'mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', '3gp',
]);
export const ALBUM_COVER_EXT = new Set([
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif',
]);

export function albumMediaKind(name) {
  const ext = fileExtension(name);
  if (ALBUM_PHOTO_EXT.has(ext)) return 'photo';
  if (ALBUM_VIDEO_EXT.has(ext)) return 'video';
  return null;
}
