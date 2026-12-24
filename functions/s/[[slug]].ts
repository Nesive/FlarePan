// Share landing route. GET /s/<slug> serves the public SPA shell
// (the precompiled index page) so the client-side share view can
// read the slug from the path. The slug itself is never validated
// here: the SPA asks /api/share/<slug> for validity and
// /api/share/verify for the code, and the folder contents are only
// ever served through the authenticated children/raw endpoints.
// Without this route, the static 404 page would redirect
// /s/<slug> back to / and drop the slug. No-store: a share page
// must never be cached across revocation.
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

export async function onRequestGet(context) {
  // Aggregate statistics: a live share page load counts as one
  // share_open on the folder's index code. Unknown/disabled/expired
  // slugs and crawler user agents never count; the extraction code
  // (query or otherwise) is never read or stored here.
  // Statistics run entirely in the background: the two D1 reads used
  // to be awaited serially before the shell fetch, adding their full
  // latency to share-page TTFB (2026-12-24 performance batch).
  const statsJob = (async () => {
    const db = context.env['DB'] || null;
    const segs = context.params.slug || [];
    const slug = Array.isArray(segs) ? segs[0] || '' : segs || '';
    const row = db ? await getShareRow(db, slug) : null;
    const now = Math.floor(Date.now() / 1000);
    if (row && row.enabled
      && (row.expiresAt === null || row.expiresAt > now)) {
      const folderCode = await statsCodeForKey(db, row.prefix, 'folder');
      if (folderCode) {
        recordStatInBackground(context, folderCode, 'share_open');
      }
    }
  })().catch(() => { /* statistics never block the share page */ });
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(statsJob);
  }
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
      },
    });
  }
  return new Response(body, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return new Response('Method Not Allowed', { status: 405 });
}
