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

// ---- Binary object edge cache (album thumbnail tiers, 2026-12-27) ----
//
// Worker responses bypass the zone CDN cache entirely (no
// cf-cache-status; every request runs the Worker and reads R2), and
// the album tiers' "private, immutable" header additionally forbids
// shared caching -- so each tile paid Worker + 5 D1 auth queries +
// R2 head + R2 get on every cold browser, which is what made the
// album feel slow despite pre-generated thumbnails. The Cache API
// is the CDN layer available to a Worker: per-PoP storage in front
// of R2. Safety contract (fail-closed): the caller MUST complete
// authorization for THIS request before matching, and must only
// match after it passes. The stored copy is keyed by object path
// alone because the bytes are identical for every authorized
// caller; anonymous, wrong-code and revoked-share requests never
// reach the match (they 401/403 first, with the share row re-read
// from D1 on every request), so a cached protected photo can never
// be served to them. The client copy keeps its private/public
// immutable header; only the edge copy carries s-maxage (1 day,
// bounding how long a deleted object's tier can linger at a PoP --
// the same order as the browser immutable copy already allows).

function objectCacheKey(keyUrl) {
  return new Request(keyUrl, { method: 'GET' });
}

// Returns the edge-cached object response with the client-facing
// Cache-Control restored, or null on miss. HEAD is answered from
// the cached headers without a body.
export async function edgeCacheMatchObject(request, keyUrl, clientCC) {
  const cache = defaultCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(objectCacheKey(keyUrl));
    if (!hit) return null;
    const headers = new Headers(hit.headers);
    headers.set('Cache-Control', clientCC);
    headers.set('X-Pan-Cache', 'HIT');
    if (request.method === 'HEAD') {
      return new Response(null, { status: 200, headers });
    }
    const etag = headers.get('ETag');
    if (etag && ifNoneMatchHits(request, etag)) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(hit.body, { status: 200, headers });
  } catch {
    return null;
  }
}

// Stores a clone of a 200 object response at the edge via waitUntil.
// Range (206) and error responses are never stored.
export function edgeCachePutObject(context, keyUrl, response, sMaxAge) {
  const cache = defaultCache();
  if (!cache || !response || response.status !== 200) return;
  try {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control',
      `public, s-maxage=${sMaxAge || 86400}`);
    headers.delete('X-Pan-Cache');
    const stored = new Response(response.clone().body, {
      status: 200, headers });
    const job = cache.put(objectCacheKey(keyUrl), stored)
      .catch(() => {});
    if (context && typeof context.waitUntil === 'function') {
      context.waitUntil(job);
    }
  } catch { /* optimization only */ }
}
