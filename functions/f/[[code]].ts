// Stable index-code link: GET /f/<code> 302-redirects to the
// object's CURRENT location (/raw/<key> for files, /?p=<prefix> for
// folders), so a copied long link or Sink short link (whose target
// is this URL) keeps working after the file is renamed or moved.
// 302 (never 301) plus no-store: the destination changes on rename
// and must not be cached by browsers or intermediaries. Protection
// is enforced at the destination (/raw/ folder protection), exactly
// like a direct link; the code itself grants no access.

import { getIndexByCode, INDEX_CODE_RE } from '@/utils/file-index';

function encodeKey(key) {
  return key.split('/').map((s) => encodeURIComponent(s)).join('/');
}

async function handle(context) {
  const segments = context.params.code || [];
  const code = segments.length === 1 ? String(segments[0]) : '';
  const db = context.env['DB'] || null;
  const entry = INDEX_CODE_RE.test(code)
    ? await getIndexByCode(db, code)
    : null;
  if (!entry) {
    // Unknown/retired code: the themed 404 page, with a real 404.
    try {
      const url = new URL(context.request.url);
      url.pathname = '/404';
      url.search = '';
      const res = await context.env.ASSETS.fetch(
        new Request(url, context.request));
      const body = await res.text();
      if (body.includes('<html')) {
        return new Response(body, {
          status: 404,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }
    } catch { /* fall through to plain 404 */ }
    return new Response('Not found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  const origin = new URL(context.request.url).origin;
  const dest = entry.kind === 'folder'
    ? `${origin}/?p=${encodeKey(entry.key)}`
    : `${origin}/raw/${encodeKey(entry.key)}`;
  return new Response(null, {
    status: 302,
    headers: { Location: dest, 'Cache-Control': 'no-store' },
  });
}

export async function onRequestGet(context) {
  return handle(context);
}

export async function onRequestHead(context) {
  return handle(context);
}
