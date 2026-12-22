// Mount providers (public): which third-party drives the admin has
// configured and enabled, so the frontend knows which "add mount" entries
// to show. No authentication; the response contains only public values
// (client_id + redirect_uri, needed to build the authorization URL).
// The Client Secret is never included, and unconfigured/disabled
// providers are omitted entirely (the frontend hides them).
//
// GET /api/mounts/providers -> { providers: [{ id, name, client_id, redirect_uri }] }

import { getPublicMountProviders } from '@/utils/read-auth';
import {
  edgeCacheMatch,
  edgeCachePut,
  jsonWithEtag,
  withClientCacheControl,
} from '@/utils/edge-cache';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestGet(context) {
  const { request } = context;
  const requestUrl = new URL(request.url);

  // Same-origin protection: a cross-site request always carries an Origin
  // header; a same-site request carries none or the site's own origin.
  const origin = request.headers.get('Origin');
  if (origin && origin !== requestUrl.origin) {
    return json({ error: 'forbidden_origin' }, 403);
  }

  // Public, identical for every visitor: edge-cache 60s + ETag so
  // repeat loads skip Worker+D1. The origin check above runs first,
  // so a cross-site caller still gets 403, never a cached 200.
  const hit = await edgeCacheMatch(request);
  if (hit) return hit;
  const db = context.env['DB'] || null;
  // No D1 binding (or a failed query) = no providers configured:
  // fail closed, the frontend simply hides every third-party entry.
  let providers = [];
  if (db) {
    try {
      providers = await getPublicMountProviders(db);
    } catch {
      providers = [];
    }
  }
  const response = await jsonWithEtag(
    request, { providers }, 'public, max-age=0, s-maxage=60');
  edgeCachePut(context, request, response);
  return withClientCacheControl(response);
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return json({ error: 'method_not_allowed' }, 405);
}
