// Edge-cache + conditional-request helpers for hot read paths
// (2026-12-19 performance pass).
//
// Why: /api/children, /api/site-config and /api/mounts/providers hit
// D1 (and R2 list) on every request and returned no Cache-Control /
// ETag at all, so repeat loads paid the full Worker+D1+R2 round trip
// and re-downloaded identical JSON. These helpers add:
//   - a strong ETag over the exact body, so a revalidating client
//     gets a bodyless 304 when nothing changed;
//   - Cache API (caches.default) storage for responses that are safe
//     to share (public config, anonymous listings), keyed by a
//     normalized URL, with s-maxage bounding edge staleness. The
//     copy returned to clients always carries
//     "private, no-cache": the zone's Browser Cache TTL was
//     observed rewriting a public max-age=0 to max-age=14400 on
//     CDN-cached API responses, which would let browsers hold an
//     anonymous listing for 4 hours and mask a login or an upload.
//     Clients revalidate with the ETag; the edge answers 304/HIT.
//
// Safety contract: callers decide shareability. Anything derived
// from a cookie, Basic Auth or a share grant must NOT go through
// edgeCachePut; the anonymous-listing caller checks for credentials
// before both lookup and store.

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

// True when the request's If-None-Match matches etag (weak compare,
// "*" matches any current representation).
export function ifNoneMatchHits(request, etag) {
  const header = request.headers.get('If-None-Match');
  if (!header || !etag) return false;
  const bare = etag.replace(/^W\//, '');
  return header.split(',').some((part) => {
    const candidate = part.trim().replace(/^W\//, '');
    return candidate === '*' || candidate === bare;
  });
}

// JSON response with ETag + the given Cache-Control; answers 304
// (no body) when the client already holds this exact body.
export async function jsonWithEtag(request, body, cacheControl) {
  const text = JSON.stringify(body);
  const etag = `"${(await sha256Hex(text)).slice(0, 32)}"`;
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': cacheControl,
    ETag: etag,
  };
  if (ifNoneMatchHits(request, etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(text, { headers });
}

function cacheKey(request) {
  const url = new URL(request.url);
  url.search = '';
  return new Request(url.toString(), { method: 'GET' });
}

function defaultCache() {
  try {
    return typeof caches !== 'undefined' ? caches.default : null;
  } catch {
    return null;
  }
}

// Returns the cached response (honouring If-None-Match against its
// ETag), or null on miss / when the Cache API is unavailable
// (local tests). Never throws: caching is an optimization only.
export async function edgeCacheMatch(request) {
  const cache = defaultCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(cacheKey(request));
    if (!hit) return null;
    const etag = hit.headers.get('ETag');
    if (etag && ifNoneMatchHits(request, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'private, no-cache',
          ETag: etag,
          'X-Pan-Cache': 'HIT',
        },
      });
    }
    const headers = new Headers(hit.headers);
    headers.set('Cache-Control', 'private, no-cache');
    headers.set('X-Pan-Cache', 'HIT');
    return new Response(hit.body, { status: hit.status, headers });
  } catch {
    return null;
  }
}

// Stores a clone in the edge cache via waitUntil so the response is
// never delayed by the put. Only 200 JSON responses are stored.
export function edgeCachePut(context, request, response) {
  const cache = defaultCache();
  if (!cache || !response || response.status !== 200) return;
  try {
    const job = cache.put(cacheKey(request), response.clone())
      .catch(() => {});
    if (context && typeof context.waitUntil === 'function') {
      context.waitUntil(job);
    }
  } catch { /* optimization only */ }
}

// The client-facing copy of a response that was stored at the edge
// with a public s-maxage: same body/ETag, but private + no-cache so
// neither browsers nor the zone CDN hold it (see header note).
export function withClientCacheControl(response) {
  const headers = new Headers(response.headers);
  headers.set('Cache-Control', 'private, no-cache');
  return new Response(response.body, {
    status: response.status, headers });
}
