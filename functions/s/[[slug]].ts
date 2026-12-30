// Share landing route. GET /s/<slug> serves the public SPA shell
// (the precompiled index page) so the client-side share view can
// read the slug from the path, with server-rendered link-preview
// meta (utils/share-og.ts): og:title is the album title / folder
// name / file name, so a pasted share or short link previews as
// the album instead of the generic drive title. The slug itself
// is validated only for the preview lookup; the SPA still asks
// /api/share/<slug> for validity and /api/share/verify for the
// code, and folder contents are only ever served through the
// authenticated children/raw endpoints. An unknown, disabled, or
// expired share gets one unified Chinese 404 page (same response for
// every invalid state, no title or cover leak).
// Without this route, the static 404 page would redirect
// /s/<slug> back to / and drop the slug. No-store: a share page
// must never be cached across revocation.
//
// GET /s/<slug>/cover serves the single preview cover image when
// the share is live and cover-eligible (no-code share, or the
// album's 链接预览显示封面 opt-in); see serveShareCover.
//
// The shell comes from the ASSETS binding at '/' — NOT
// '/index.html': Workers Assets answers /index.html with a 307
// redirect to /, so res.ok was false and every share page silently
// fell back to the old runtime-compile shell (CDN loader +
// axios, ~682 KB of synchronous scripts) until
// 2026-12-22. If ASSETS cannot serve the shell we now return a
// plain error page instead of a degraded shell, so the failure is
// visible rather than silently slow. The index shell itself skips
// the InsightFlare stats script on /s/ paths (see index.html), so
// share pages still load no tracker.
import { getShareRow } from '@/utils/read-auth';
import { recordStatInBackground, statsCodeForKey } from '@/utils/share-stats';
import {
  escapeHtml, resolveSharePreview, serveShareCover, sharePreviewMeta,
} from '@/utils/share-og';

const ERROR_SHELL = `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>分享 - FlarePan</title>
  </head>
  <body>
    <p>分享页面暂时无法打开，请稍后刷新重试。</p>
  </body>
</html>
`;

const SHARE_SECURITY_HEADERS = {
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const NOT_FOUND_SHELL = `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex" />
    <title>分享不存在或已失效 - FlarePan</title>
    <style>
      *{margin:0;padding:0;box-sizing:border-box}
      body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f6f8;color:#1c2430;padding:1rem}
      main{background:#ffffff;border:1px solid #dde4ea;border-radius:14px;padding:2rem;width:100%;max-width:380px;text-align:center}
      h1{font-size:1.125rem;font-weight:600;margin-bottom:.625rem}
      p{font-size:.875rem;color:#5b6b7a;line-height:1.7;margin-bottom:1.25rem}
      a{display:inline-block;padding:.55rem 1.4rem;background:#1c2430;color:#ffffff;border-radius:9px;font-size:.875rem;font-weight:500;text-decoration:none}
      @media (prefers-color-scheme:dark){
        body{background:#0d1117;color:#e6edf3}
        main{background:#161b22;border-color:#2a3441}
        p{color:#9aa7b4}
        a{background:#e6edf3;color:#0d1117}
      }
    </style>
  </head>
  <body>
    <main>
      <h1>分享不存在或已失效</h1>
      <p>请确认链接是否完整，或向分享者重新索取。</p>
      <a href="/">回到首页</a>
    </main>
  </body>
</html>
`;

function parseSlug(context) {
  const segs = context.params.slug || [];
  const parts = Array.isArray(segs) ? segs : [segs];
  return {
    slug: parts[0] || '',
    cover: parts.length === 2 && parts[1] === 'cover',
    validShape: parts.length === 1
      || (parts.length === 2 && parts[1] === 'cover'),
  };
}

async function liveShareRow(db, slug) {
  const row = db ? await getShareRow(db, slug) : null;
  if (!row || !row.enabled) return null;
  const now = Math.floor(Date.now() / 1000);
  if (row.expiresAt !== null && row.expiresAt <= now) return null;
  return row;
}

export async function onRequestGet(context) {
  const { slug, cover, validShape } = parseSlug(context);
  const db = context.env['DB'] || null;
  const bucket = context.env['BUCKET'] || null;
  if (cover) {
    const row = await liveShareRow(db, slug);
    return serveShareCover(db, bucket, row, false);
  }
  // Aggregate statistics: a live share page load counts as one
  // share_open on the folder's index code. Unknown/disabled/expired
  // slugs and crawler user agents never count; the extraction code
  // (query or otherwise) is never read or stored here.
  // Statistics run entirely in the background: the two D1 reads used
  // to be awaited serially before the shell fetch, adding their full
  // latency to share-page TTFB (2026-12-24 performance batch).
  const row = validShape ? await liveShareRow(db, slug) : null;
  if (!row) {
    return new Response(NOT_FOUND_SHELL, {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        ...SHARE_SECURITY_HEADERS,
      },
    });
  }
  const statsJob = (async () => {
    if (row) {
      const folderCode = await statsCodeForKey(db, row.prefix, 'folder');
      if (folderCode) {
        recordStatInBackground(context, folderCode, 'share_open');
      }
    }
  })().catch(() => { /* statistics never block the share page */ });
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(statsJob);
  }
  // Preview meta resolves in parallel with the shell fetch; any
  // failure just leaves the generic shell untouched.
  const previewJob = (async () => {
    return resolveSharePreview(db, bucket, row);
  })().catch(() => null);
  let body = null;
  try {
    const url = new URL(context.request.url);
    url.pathname = '/';
    url.search = '';
    const res = await context.env.ASSETS.fetch(new Request(url,
    context.request));
    if (res.ok) body = await res.text();
  } catch {
    body = null;
  }
  if (!body) {
    return new Response(ERROR_SHELL, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        ...SHARE_SECURITY_HEADERS,
      },
    });
  }
  const preview = await previewJob;
  if (preview && preview.title) {
    const origin = new URL(context.request.url).origin;
    const head = '<title>' + escapeHtml(preview.title) + '</title>\n    '
      + sharePreviewMeta(preview, origin, slug);
    if (/<title>[^<]*<\/title>/.test(body)) {
      body = body.replace(/<title>[^<]*<\/title>/, () => head);
    } else {
      body = body.replace('</head>', () => '    ' + head + '\n  </head>');
    }
  }
  return new Response(body, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SHARE_SECURITY_HEADERS,
    },
  });
}

export async function onRequestHead(context) {
  const { slug, cover } = parseSlug(context);
  if (cover) {
    const db = context.env['DB'] || null;
    const bucket = context.env['BUCKET'] || null;
    const row = await liveShareRow(db, slug);
    return serveShareCover(db, bucket, row, true);
  }
  const res = await onRequestGet(context);
  return new Response(null, { status: res.status,
    headers: res.headers });
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  if (context.request.method === 'HEAD') return onRequestHead(context);
  return new Response('Method Not Allowed', { status: 405 });
}
