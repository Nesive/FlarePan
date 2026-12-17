// POST /api/shorten — creates (or reuses) a short link for a file or
// folder on this site, via the Sink service.
//
// The browser never touches the Sink site token: this proxy resolves
// it from the admin-managed D1 settings first, falling back to the
// Pages secrets (SINK_BASE_URL / SINK_SITE_TOKEN), and only ever
// shortens same-site /raw/, /?p= or /s/ targets.
// Short links are pure redirects and grant no access: opening one still
// goes through /raw/ folder protection, or the share page's extraction code.
//
// Request: { "target": "/raw/App/Zoom/Zoom.apk" } or { "target":
// "/?p=App/Zoom/" }
//           or { "target": "/s/<share-slug>" }
//           or { "target": "/s/<share-slug>?code=<code>" }
// Optional labelling (v23): { "tag": "主日" } or { "tags": ["主日"] }
// and { "comment": "第3讲【…】-William.mp3 · FlarePan" } are passed
// through to Sink's upsert as tags/comment. A single tag is normalized
// to a one-element tags array; both tag and tags may be given and are
// merged (deduped). Absent tag/tags/comment leaves the old
// { url, slug } upsert untouched, so existing callers are unaffected.
// Response: { "shortLink": "https://short.example/<slug>", "slug", "target",
// "status", "cached" } — a repeat copy of the same target is served
// from the D1 shortlink_cache with zero Sink calls (cached: true).
// When Sink is unreachable/unconfigured/erroring, the response is
// still 200 with the long link: { "shortLink": <long target>,
// "degraded": true, "warning": "短链服务暂不可用，已复制长链",
// "reason": ... } so copying never fails because Sink is down.
//
// Slug policy (files/folders): the object's stable index code
// (utils/file-index.ts, e.g. f7k3m9xq) IS the slug, and the Sink
// target is the stable long link /f/<code>, so renames/moves never
// break the short link. Share/root targets keep the old policy:
// the first 12 characters of a 5-bit encoding of the
// SHA-256 of the absolute target URL, over Sink's nanoid alphabet
// (no confusing 0/1/l/o). The same target always yields the same slug,
// and Sink upsert returns the existing link for a taken slug — the proxy
// verifies the returned link points at the same target and errors out
// rather than silently returning a wrong chain on collision.

import { sha256Hex } from '@/utils/read-auth';
import {
  ensureIndexEntry,
  getIndexByCode,
  resolveAlias,
  setIndexShortSlug,
  INDEX_CODE_RE,
} from '@/utils/file-index';
import {
  authRequiredResponseNoChallenge,
  canReadPath,
  configCorruptResponse,
  forbiddenResponse,
  getPermissionsConfig,
  getProtectionConfig,
  getReadIdentity,
  getShareRow,
  getCachedShortlink,
  getShortenSettings,
  isProtectedPath,
  processSinkDeleteQueue,
  putCachedShortlink,
  recordShareShortlink,
  SINK_BROWSER_UA,
} from '@/utils/read-auth';

const SINK_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
const SLUG_LENGTH = 12;

// Best-effort per-isolate rate limit (no KV binding in this project):
// 60 shorten calls per IP per minute. A hard, cross-isolate limit would
// need a KV binding and is noted as follow-up work.
const rateBuckets = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now - entry.windowStart >= 60000) {
    rateBuckets.set(ip, { windowStart: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > 60;
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function encodeKey(key) {
  return key.split('/').map((s) => encodeURIComponent(s)).join('/');
}

// Validates the optional v23 labelling fields against Sink's
// CreateLinkSchema (tags: ≤10, each 1–32 chars after trim/lowercase;
// comment: ≤2048 chars). Returns { tags, comment } with absent fields
// left undefined, or { error } for a 400. Validating here fails fast
// instead of surfacing a bad value as a Sink 502; Sink itself also
// trims, lowercases and dedupes tags on receipt.
function parseTagComment(body) {
  const rawTags = [];
  if (body.tag !== undefined) {
    if (typeof body.tag !== 'string') return { error: 'invalid_tags' };
    rawTags.push(body.tag);
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags)
        || body.tags.some((t) => typeof t !== 'string')) {
      return { error: 'invalid_tags' };
    }
    rawTags.push(...body.tags);
  }
  let tags;
  if (rawTags.length) {
    const seen = new Set();
    tags = [];
    for (const t of rawTags) {
      const norm = t.trim().toLowerCase();
      if (!norm || norm.length > 32) return { error: 'invalid_tags' };
      if (!seen.has(norm)) {
        seen.add(norm);
        tags.push(norm);
      }
    }
    if (tags.length > 10) return { error: 'invalid_tags' };
  }
  let comment;
  if (body.comment !== undefined) {
    if (typeof body.comment !== 'string') {
      return { error: 'invalid_comment' };
    }
    comment = body.comment.trim();
    if (comment.length > 2048) return { error: 'invalid_comment' };
    if (!comment) comment = undefined;
  }
  return { tags, comment };
}

// Normalizes a client-supplied target into an absolute same-site URL and
// the R2 path it protects (file key or folder prefix). Returns null when
// the target is not an allowed same-site shape.
function normalizeTarget(target, origin) {
  if (typeof target !== 'string'
  || !target.startsWith('/')
  || target.startsWith('//')) {
    return null;
  }
  if (target.includes('://')) return null;
  try {
    if (target === '/') {
      return { url: `${origin}/`, protectedPath: '' };
    }
    if (target.startsWith('/raw/')) {
      const rawKey = target.slice('/raw/'.length);
      if (!rawKey) return null;
      const decoded = rawKey.split('/').map((s) => decodeURIComponent(s));
      if (decoded.some((s) => s === '')) return null;
      const key = decoded.join('/');
      if (key.startsWith('_$flaredrive$/')) return null;
      return {
        url: `${origin}/raw/${encodeKey(key)}`,
        protectedPath: key,
        indexKind: 'file',
        indexKey: key,
      };
    }
    if (target.startsWith('/f/')) {
      const code = target.slice('/f/'.length);
      if (!INDEX_CODE_RE.test(code)) return null;
      return {
        url: `${origin}/f/${code}`,
        protectedPath: '',
        indexCode: code,
      };
    }
    if (target.startsWith('/s/')) {
      const rest = target.slice('/s/'.length);
      const qIndex = rest.indexOf('?');
      const slug = qIndex === -1 ? rest : rest.slice(0, qIndex);
      if (!slug || !/^[A-Za-z0-9_-]{1,64}$/.test(slug)) return null;
      // 带提取码的短链：目标可带 ?code= 参数（分享结果框里一键复制用）；
      // 除 code 外的其他查询参数一律拒绝，避免短链指向未预期的地址。
      let code = null;
      if (qIndex !== -1) {
        const params = new URLSearchParams(rest.slice(qIndex + 1));
        const keys = [...params.keys()];
        if (keys.length !== 1 || keys[0] !== 'code') return null;
        code = params.get('code');
        if (!code || !/^[A-Za-z0-9]{1,64}$/.test(code)) return null;
      }
      // 分享页本身凭提取码鉴权；短链只是重定向，不授予任何访问，
      // 因此不设 protectedPath（与文件目标不同）。
      return {
        url: code
          ? `${origin}/s/${slug}?code=${encodeURIComponent(code)}`
          : `${origin}/s/${slug}`,
        protectedPath: '',
        shareSlug: slug,
      };
    }
    if (target.startsWith('/?p=')) {
      const rawPrefix = target.slice('/?p='.length);
      const decoded = rawPrefix
        ? rawPrefix.split('/').map((s) => decodeURIComponent(s))
        : [];
      if (decoded.some((s) => s === '')) return null;
      // 归一为恰好一个尾斜杠：客户端发的是整段 encodeURIComponent 的文件夹
      // （尾斜杠已编成 %2F），旧代码又补一个 "/"，存下的目标成了 "?p=…%2F/"，
      // 访客解码后 cwd 带双斜杠，列表地址以 "//" 结尾而路由不到函数。
      let prefix = decoded.length
        ? `${decoded.join('/').replace(/\/+$/, '')}/`
        : '';
      if (prefix === '/') prefix = '';
      if (prefix.startsWith('_$flaredrive$/')) return null;
      const encoded = decoded.map((s) => encodeURIComponent(s)).join('/');
      return {
        url: prefix
          ? `${origin}/?p=${encoded}${encoded.endsWith('%2F') ? '' : '/'}`
          : `${origin}/`,
        protectedPath: prefix,
        indexKind: prefix ? 'folder' : null,
        indexKey: prefix || null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function deterministicSlug(absoluteUrl) {
  const hex = await sha256Hex(absoluteUrl);
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(parseInt(hex.slice(i, i + 2), 16));
  }
  // Sink's nanoid alphabet has 31 symbols, not 32, so a 5-bit group can
  // land on index 31, which has no symbol. Discard such groups and
  // keep consuming bits (deterministic: same target, same slug).
  let buffer = 0;
  let bits = 0;
  let slug = '';
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5 && slug.length < SLUG_LENGTH) {
      bits -= 5;
      const idx = (buffer >> bits) & 31;
      if (idx < SINK_ALPHABET.length) slug += SINK_ALPHABET[idx];
    }
    if (slug.length >= SLUG_LENGTH) break;
  }
  return slug;
}

export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const ip =
    context.request.headers.get('CF-Connecting-IP') ||
    context.request.headers.get('X-Forwarded-For') ||
    'unknown';
  if (rateLimited(ip)) {
    return json({ error: 'rate_limited' }, 429);
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const origin = new URL(context.request.url).origin;
  const normalized = normalizeTarget(body && body.target, origin);
  if (!normalized) {
    return json({ error: 'invalid_target' }, 400);
  }
  // Optional v23 labelling: validated now, passed through to Sink's
  // upsert below. Absent tag/tags/comment keeps old behaviour exactly.
  const meta = parseTagComment(body || {});
  if (meta.error) {
    return json({ error: meta.error }, 400);
  }

  // Protected targets need an authenticated caller with access first,
  // otherwise the short link itself becomes a bypass.
  const db = context.env['DB'] || null;
  if (!db) return configCorruptResponse();
  const config = await getProtectionConfig(db);
  if (config.corrupted) return configCorruptResponse();

  // Index-code resolution: file/folder targets are shortened by
  // their stable index code, with /f/<code> as the Sink target, so
  // the short link survives renames/moves. A target naming a
  // previous path resolves through the alias table to the same code.
  let indexEntry = null;
  if (normalized.indexCode) {
    indexEntry = await getIndexByCode(db, normalized.indexCode);
    if (!indexEntry) return json({ error: 'not_found' }, 404);
    normalized.protectedPath = indexEntry.key;
  } else if (normalized.indexKind && normalized.indexKey) {
    const bucket = context.env['BUCKET'] || null;
    let exists = true;
    if (bucket) {
      if (normalized.indexKind === 'file') {
        exists = !!(await bucket.head(normalized.indexKey));
      } else {
        const page = await bucket.list({
          prefix: normalized.indexKey, limit: 1 });
        exists = page.objects.length > 0;
      }
    }
    if (exists) {
      indexEntry = await ensureIndexEntry(
        db, normalized.indexKey, normalized.indexKind);
    } else {
      indexEntry = await resolveAlias(db, normalized.indexKey);
      if (!indexEntry) return json({ error: 'not_found' }, 404);
      normalized.protectedPath = indexEntry.key;
    }
  }
  if (indexEntry) {
    normalized.url = `${origin}/f/${indexEntry.code}`;
  }
  if (isProtectedPath(normalized.protectedPath, config.protected)) {
    const permConfig = await getPermissionsConfig(db);
    const rules = permConfig.corrupted ? [] : permConfig.rules;
    const identity = await getReadIdentity(context, db);
    if (!identity) return authRequiredResponseNoChallenge();
    if (!canReadPath(normalized.protectedPath,
    identity,
    config.protected,
    rules)) {
      return forbiddenResponse();
    }
  }

  const adminShorten = await getShortenSettings(db);
  if (!adminShorten.enabled) {
    return json({ error: 'shortlink_disabled' }, 403);
  }
  let slug = indexEntry
    ? (indexEntry.shortSlug || indexEntry.code)
    : await deterministicSlug(normalized.url);

  // Opportunistic delete-queue retry (bounded, after the response):
  // failed Sink deletions from share revokes heal themselves without
  // a cron, triggered by ordinary copy traffic.
  if (context.waitUntil) {
    context.waitUntil(processSinkDeleteQueue(context, db, 5));
  }

  const recordShare = async () => {
    if (!normalized.shareSlug) return;
    const shareRow = await getShareRow(db, normalized.shareSlug);
    if (shareRow) {
      await recordShareShortlink(db, normalized.shareSlug, slug,
        normalized.url.includes('?code=') ? 'with_code' : 'plain');
    }
  };
  // Degraded success: hand back the long link with an explicit
  // warning instead of a 502, so copying always works.
  const degraded = (reason) => json({
    shortLink: normalized.url,
    longLink: normalized.url,
    indexCode: indexEntry ? indexEntry.code : null,
    slug,
    target: normalized.url,
    status: 'degraded',
    degraded: true,
    cached: false,
    reason,
    warning: '短链服务暂不可用，已复制长链',
  });

  // Local cache first: a repeat copy of the same target returns the
  // Sink-confirmed short link with ZERO Sink calls, even while Sink
  // is unreachable or its config was removed.
  const cached = await getCachedShortlink(db, slug, normalized.url);
  if (cached) {
    await recordShare();
    return json({
      shortLink: cached.shortLink,
      longLink: normalized.url,
      indexCode: indexEntry ? indexEntry.code : null,
      slug,
      target: normalized.url,
      status: 'cached',
      cached: true,
      hits: cached.hits,
    });
  }

  // Short-link configuration: the admin-managed D1 settings win when
  // fully configured; otherwise fall back to the deployment's Pages
  // secrets. Neither set -> degraded long link below.
  let base;
  let token;
  if (adminShorten.configured) {
    base = adminShorten.baseUrl.replace(/\/+$/, '');
    token = adminShorten.token;
  } else {
    base = (context.env['SINK_BASE_URL'] || '').replace(/\/+$/, '');
    token = context.env['SINK_SITE_TOKEN'] || '';
  }
  // Production must be https: the site token must never travel in
  // plaintext to a non-local host. Plain http is accepted ONLY for
  // loopback hosts, which exist solely so the proxy can be verified
  // against a local mock Sink without a real token; a loopback base
  // can never exfiltrate the token anywhere.
  const isLoopback =
    base.startsWith('http://127.0.0.1') || base.startsWith('http://localhost');
  if ((!base.startsWith('https://') && !isLoopback) || !token) {
    return degraded('shorten_not_configured');
  }

  // Tag/comment passthrough (v23): only sent when the caller supplied
  // them, so existing callers get the exact old { url, slug } upsert.
  // Note: when the slug already exists Sink returns the stored link
  // unchanged, so tags/comment only land on freshly created links.
  const sameTarget = (url) => {
    if (url === normalized.url) return true;
    // Index-code target copied via the sibling origin (.com/.cn)
    // is the same link; Sink may hold either origin.
    if (!indexEntry) return false;
    try {
      return new URL(url).pathname === `/f/${indexEntry.code}`;
    } catch {
      return false;
    }
  };
  const attemptUpsert = async (candidate) => {
    const upsertBody = { url: normalized.url, slug: candidate };
    if (meta.tags) upsertBody.tags = meta.tags;
    if (meta.comment !== undefined) upsertBody.comment = meta.comment;
    let sinkRes;
    try {
      sinkRes = await fetch(`${base}/api/link/upsert`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          // The Sink zone's bot mitigation drops non-browser clients
          // (default script UAs get 403 on public paths and dropped
          // connections on API paths); a browser UA keeps this
          // server-to-server call passing as a normal client.
          'User-Agent': SINK_BROWSER_UA,
        },
        body: JSON.stringify(upsertBody),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      return { reason: 'sink_unreachable' };
    }
    if (!sinkRes.ok) return { reason: `sink_error_${sinkRes.status}` };
    let data;
    try {
      data = await sinkRes.json();
    } catch {
      return { reason: 'sink_bad_response' };
    }
    if (!data || !data.link || !data.shortLink) {
      return { reason: 'sink_bad_response' };
    }
    if (!sameTarget(data.link.url)) return { mismatch: true };
    return { data };
  };
  let attempt = await attemptUpsert(slug);
  if (attempt.mismatch && indexEntry && slug === indexEntry.code) {
    // The index code is already taken in Sink by a different target
    // (e.g. a manually created link). Never return a wrong chain:
    // fall back to code + one extra symbol and record it as this
    // object's short_slug, so future copies reuse it directly.
    for (const extra of SINK_ALPHABET) {
      const candidate = indexEntry.code + extra;
      attempt = await attemptUpsert(candidate);
      if (attempt.data) {
        slug = candidate;
        await setIndexShortSlug(db, indexEntry.code, candidate);
        break;
      }
      if (!attempt.mismatch) break;
    }
  }
  if (!attempt.data) {
    return degraded(attempt.mismatch
      ? 'slug_target_mismatch' : attempt.reason);
  }
  const data = attempt.data;
  // First success lands in the local cache; repeats are zero-call.
  await putCachedShortlink(db, slug, normalized.url, data.shortLink);
  // Share targets only: remember which Sink short code belongs to
  // this share, so revoking the share can delete it from Sink.
  // Best-effort (see recordShareShortlink); only existing shares.
  await recordShare();
  return json({
    shortLink: data.shortLink,
    longLink: normalized.url,
    indexCode: indexEntry ? indexEntry.code : null,
    slug,
    target: normalized.url,
    status: data.status || 'ok',
    cached: false,
  });
}
