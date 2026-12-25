// Prism (OIDC) unified login for the site owner / administrator.
//
// Authorization-code flow with PKCE (S256), state and nonce, running
// alongside the existing account + password login (which is untouched).
// The id_token is verified against the issuer JWKS (RS256) and only the
// single configured username (PRISM_ALLOWED_USERNAME, matched against
// preferred_username) is accepted; it is mapped onto the existing
// administrator account and issued the existing fd_read_session cookie.
// No account is created, and public / share / extraction-code / regular
// user access never passes through here.
//
// Configuration (Worker secrets, never in the repo):
//   PRISM_ISSUER            e.g. https://login.nesive.com
//   PRISM_CLIENT_ID
//   PRISM_CLIENT_SECRET
//   PRISM_ALLOWED_USERNAME  the one preferred_username allowed in
//   PRISM_ALLOWED_ORIGINS   optional comma-separated public origins for
//                           the redirect_uri (reverse-proxy aliases);
//                           defaults to the request origin
//   PRISM_ADMIN_USER        optional explicit existing admin to map to
// Missing configuration fails closed: the login button stays hidden
// (status reports prismEnabled=false) and the endpoints bounce back to
// the login dialog without issuing any session.

import {
  createSessionValue,
  ensurePrismRevocationsTable,
  getAccountsConfig,
  getAdminAccount,
  recordPrismRevocation,
  sessionCookieHeader,
  timingSafeEqual,
} from './read-auth';

const FLOW_COOKIE = 'fd_prism_oidc';
const FLOW_PATH = '/api/auth/prism';
const FLOW_SECONDS = 600;
const SESSION_TTL_SECONDS = 7 * 24 * 3600;
const enc = new TextEncoder();
const discoveryCache = new Map();

export function prismConfig(env) {
  const issuer = String((env && env.PRISM_ISSUER) || '').trim()
    .replace(/\/+$/, '');
  const clientId = String((env && env.PRISM_CLIENT_ID) || '').trim();
  const clientSecret = String((env && env.PRISM_CLIENT_SECRET) || '')
    .trim();
  const allowedUsername =
    String((env && env.PRISM_ALLOWED_USERNAME) || '').trim();
  if (!issuer || !clientId || !clientSecret || !allowedUsername) {
    return null;
  }
  if (!env.SESSION_SECRET) return null;
  let issuerUrl;
  try {
    issuerUrl = new URL(issuer);
  } catch {
    return null;
  }
  if (issuerUrl.protocol !== 'https:') return null;
  const allowedOrigins = String(env.PRISM_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return {
    issuer,
    clientId,
    clientSecret,
    allowedUsername,
    allowedOrigins,
    adminUser: String(env.PRISM_ADMIN_USER || '').trim(),
  };
}

export function prismEnabled(env) {
  return !!prismConfig(env);
}

function b64url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_')
    .replace(/=+$/, '');
}

function b64urlDecode(input) {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function randomToken() {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}

// Same-site relative path only (no scheme, no protocol-relative, no
// backslash tricks); anything else falls back to the site root.
export function safeNext(next) {
  if (typeof next !== 'string' || !next.startsWith('/')) return '/';
  if (next.startsWith('//') || next.includes('\\')) return '/';
  if (next.length > 512) return '/';
  return next;
}

async function flowKey(env) {
  return crypto.subtle.importKey(
    'raw',
    enc.encode('flarepan:prism-oidc-flow:' + env.SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signFlow(env, flow) {
  const payload = b64url(enc.encode(JSON.stringify(flow)));
  const signature = await crypto.subtle.sign(
    'HMAC', await flowKey(env), enc.encode(payload));
  return payload + '.' + b64url(new Uint8Array(signature));
}

async function verifyFlow(env, value) {
  const [payload, signature] = String(value || '').split('.');
  if (!payload || !signature) return null;
  let signatureBytes;
  try {
    signatureBytes = b64urlDecode(signature);
  } catch {
    return null;
  }
  const valid = await crypto.subtle.verify(
    'HMAC', await flowKey(env), signatureBytes, enc.encode(payload));
  if (!valid) return null;
  try {
    const flow = JSON.parse(
      new TextDecoder().decode(b64urlDecode(payload)));
    if (typeof flow.state !== 'string' ||
        typeof flow.nonce !== 'string' ||
        typeof flow.codeVerifier !== 'string' ||
        typeof flow.exp !== 'number' ||
        flow.exp <= Math.floor(Date.now() / 1000)) return null;
    flow.next = safeNext(flow.next);
    return flow;
  } catch {
    return null;
  }
}

function cookieValue(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) {
      return part.slice(i + 1).trim();
    }
  }
  return '';
}

function flowCookieHeader(value, maxAge) {
  return FLOW_COOKIE + '=' + value + '; Path=' + FLOW_PATH +
    '; HttpOnly; Secure; SameSite=Lax; Max-Age=' + maxAge;
}

// The public origin the browser is actually on. Behind the .cn reverse
// proxy the upstream only sees its own origin, so the proxy forwards
// the public origin in a header; it is honoured only when it is on the
// configured allowlist (the redirect_uri must be registered with the
// issuer anyway, so a spoofed header cannot widen the flow).
function publicOrigin(request, config) {
  const requestOrigin = new URL(request.url).origin;
  const forwarded =
    (request.headers.get('x-flarepan-public-origin') || '')
      .trim().replace(/\/+$/, '');
  if (forwarded && config.allowedOrigins.includes(forwarded)) {
    return forwarded;
  }
  if (config.allowedOrigins.length &&
      !config.allowedOrigins.includes(requestOrigin)) {
    return null;
  }
  return requestOrigin;
}

function redirectUri(origin) {
  return origin + FLOW_PATH + '/callback';
}

function loginErrorRedirect(next) {
  const target = safeNext(next);
  const headers = new Headers({
    Location: target === '/admin' || target.startsWith('/admin?')
      ? '/admin?prism_error=1'
      : '/?login=1&prism_error=1' +
        (target !== '/' ? '&next=' + encodeURIComponent(target) : ''),
    'Cache-Control': 'no-store',
  });
  headers.append('Set-Cookie', flowCookieHeader('', 0));
  return new Response(null, { status: 302, headers });
}

async function discover(issuer) {
  const cached = discoveryCache.get(issuer);
  if (cached && Date.now() - cached.at < 3600000) return cached.value;
  const response = await fetch(
    issuer + '/.well-known/openid-configuration',
    { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('prism discovery failed');
  const doc = await response.json();
  const value = {
    issuer: String(doc.issuer || ''),
    authorizationEndpoint: String(doc.authorization_endpoint || ''),
    tokenEndpoint: String(doc.token_endpoint || ''),
    jwksUri: String(doc.jwks_uri || ''),
  };
  if (value.issuer !== issuer ||
      !value.authorizationEndpoint.startsWith(issuer + '/') ||
      !value.tokenEndpoint.startsWith(issuer + '/') ||
      !value.jwksUri.startsWith(issuer + '/')) {
    throw new Error('prism discovery mismatch');
  }
  discoveryCache.set(issuer, { at: Date.now(), value });
  return value;
}

export async function handlePrismLogin(context) {
  const { request, env } = context;
  const config = prismConfig(env);
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get('next') || '/');
  if (!config) return loginErrorRedirect(next);
  const origin = publicOrigin(request, config);
  if (!origin) return loginErrorRedirect(next);
  let discovery;
  try {
    discovery = await discover(config.issuer);
  } catch {
    return loginErrorRedirect(next);
  }
  const flow = {
    state: randomToken(),
    nonce: randomToken(),
    codeVerifier: randomToken(),
    next,
    exp: Math.floor(Date.now() / 1000) + FLOW_SECONDS,
  };
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest(
    'SHA-256', enc.encode(flow.codeVerifier))));
  const authorize = new URL(discovery.authorizationEndpoint);
  authorize.searchParams.set('response_type', 'code');
  authorize.searchParams.set('client_id', config.clientId);
  authorize.searchParams.set('redirect_uri', redirectUri(origin));
  authorize.searchParams.set('scope', 'openid profile email');
  authorize.searchParams.set('state', flow.state);
  authorize.searchParams.set('nonce', flow.nonce);
  authorize.searchParams.set('code_challenge', challenge);
  authorize.searchParams.set('code_challenge_method', 'S256');
  const headers = new Headers({
    Location: authorize.toString(),
    'Cache-Control': 'no-store',
  });
  headers.append('Set-Cookie',
    flowCookieHeader(await signFlow(env, flow), FLOW_SECONDS));
  return new Response(null, { status: 302, headers });
}

async function verifyRs256(discovery, token) {
  const parts = String(token).split('.');
  if (parts.length !== 3 || String(token).length > 8192) {
    throw new Error('malformed token');
  }
  const header = JSON.parse(
    new TextDecoder().decode(b64urlDecode(parts[0])));
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new Error('unexpected token header');
  }
  const jwksResponse = await fetch(discovery.jwksUri, {
    headers: { accept: 'application/json' },
  });
  if (!jwksResponse.ok) throw new Error('jwks fetch failed');
  const jwks = await jwksResponse.json();
  const jwk = (jwks.keys || []).find((key) => key.kid === header.kid);
  if (!jwk) throw new Error('token kid not in jwks');
  const key = await crypto.subtle.importKey(
    'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false, ['verify']);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', key, b64urlDecode(parts[2]),
    enc.encode(parts[0] + '.' + parts[1]));
  if (!valid) throw new Error('token signature invalid');
  const claims = JSON.parse(
    new TextDecoder().decode(b64urlDecode(parts[1])));
  if (!claims || typeof claims !== 'object') {
    throw new Error('token claims malformed');
  }
  return { header, claims };
}

async function verifyIdToken(discovery, config, idToken, expectedNonce) {
  const { claims } = await verifyRs256(discovery, idToken);
  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.iss !== config.issuer) throw new Error('iss mismatch');
  if (!audiences.includes(config.clientId)) {
    throw new Error('aud mismatch');
  }
  if (claims.azp !== undefined && claims.azp !== config.clientId) {
    throw new Error('azp mismatch');
  }
  if (typeof claims.exp !== 'number' || claims.exp <= now) {
    throw new Error('id_token expired');
  }
  if (typeof claims.iat !== 'number' || claims.iat > now + 300 ||
      claims.iat < now - 3600) {
    throw new Error('iat out of range');
  }
  if (typeof claims.nonce !== 'string' ||
      !timingSafeEqual(claims.nonce, expectedNonce)) {
    throw new Error('nonce mismatch');
  }
  return claims;
}

// Resolves the existing administrator account the unified login maps
// onto. An explicit PRISM_ADMIN_USER wins (and must be an enabled admin
// or the env admin); otherwise a single enabled table admin, else the
// env admin when it is among the admins / no table admin exists.
// Ambiguity fails closed (null) instead of guessing.
export async function resolvePrismAdminUser(env, db, config) {
  const envAdmin = getAdminAccount(env);
  const accounts = await getAccountsConfig(db);
  const tableAdmins = (accounts.present && !accounts.corrupted)
    ? accounts.users.filter((u) => u.enabled && u.role === 'admin')
    : [];
  if (config.adminUser) {
    if (tableAdmins.some((u) => u.user === config.adminUser)) {
      return config.adminUser;
    }
    if (envAdmin && envAdmin.user === config.adminUser &&
        !accounts.users.some((u) => u.user === config.adminUser)) {
      return config.adminUser;
    }
    return null;
  }
  if (tableAdmins.length === 1) return tableAdmins[0].user;
  if (tableAdmins.length > 1) {
    if (envAdmin &&
        tableAdmins.some((u) => u.user === envAdmin.user)) {
      return envAdmin.user;
    }
    if (tableAdmins.some((u) => u.user === 'admin')) return 'admin';
    return null;
  }
  return envAdmin ? envAdmin.user : null;
}

export async function handlePrismCallback(context) {
  const { request, env } = context;
  const config = prismConfig(env);
  if (!config) return loginErrorRedirect('/');
  const url = new URL(request.url);
  const flow = await verifyFlow(env, cookieValue(request, FLOW_COOKIE));
  const next = flow ? flow.next : '/';
  const code = url.searchParams.get('code') || '';
  // Prism may send code together with error=server_error on duplicate
  // consent submits; a present code wins (state is still verified).
  if (!code && url.searchParams.get('error')) return loginErrorRedirect(next);
  const state = url.searchParams.get('state') || '';
  if (!code || !flow || !timingSafeEqual(state, flow.state)) {
    return loginErrorRedirect(next);
  }
  const origin = publicOrigin(request, config);
  if (!origin) return loginErrorRedirect(next);
  try {
    const discovery = await discover(config.issuer);
    const tokenResponse = await fetch(discovery.tokenEndpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: 'Basic ' + btoa(
          encodeURIComponent(config.clientId) + ':' +
          encodeURIComponent(config.clientSecret)),
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri(origin),
        code_verifier: flow.codeVerifier,
      }).toString(),
    });
    if (!tokenResponse.ok) throw new Error('token exchange failed');
    const tokens = await tokenResponse.json();
    if (typeof tokens.id_token !== 'string') {
      throw new Error('token response missing id_token');
    }
    const claims = await verifyIdToken(
      discovery, config, tokens.id_token, flow.nonce);
    if (claims.preferred_username !== config.allowedUsername) {
      return loginErrorRedirect(next);
    }
    if (typeof claims.sub !== 'string' || !claims.sub) {
      return loginErrorRedirect(next);
    }
    const db = env.DB || null;
    const adminUser = await resolvePrismAdminUser(env, db, config);
    if (!adminUser) return loginErrorRedirect(next);
    // Revocation table must exist before a Prism session is issued,
    // so its per-request revocation check never fails closed on a
    // missing table. Best effort: the check self-heals too.
    try { await ensurePrismRevocationsTable(db); } catch { /* noop */ }
    const value = await createSessionValue(env, adminUser, {
      auth: 'prism',
      sub: claims.sub,
      sid: typeof claims.sid === 'string' ? claims.sid : '',
    });
    const headers = new Headers({
      Location: next,
      'Cache-Control': 'no-store',
    });
    headers.append('Set-Cookie',
      sessionCookieHeader(value, SESSION_TTL_SECONDS));
    headers.append('Set-Cookie', flowCookieHeader('', 0));
    return new Response(null, { status: 302, headers });
  } catch {
    return loginErrorRedirect(next);
  }
}

const BACKCHANNEL_LOGOUT_EVENT =
  'http://schemas.openid.net/event/backchannel-logout';

// OIDC Back-Channel Logout receiver: Prism POSTs a signed
// logout_token (form field) when the owner's Prism session ends
// or the password changes. Verification is strict (RS256 via
// JWKS, typ logout+jwt, iss, aud = this client, exp, events,
// no nonce, sub present); any failure is a 400 and revokes
// nothing. A valid token only ever revokes Prism-issued admin
// sessions carrying the same sub (and sid, when present) —
// password sessions, regular/share accounts and extraction-code
// access are untouched. A token for some other Prism user is
// recorded harmlessly: no local session carries that sub, since
// only the configured owner can obtain a Prism session here.
export async function handlePrismBackchannelLogout(context) {
  const { request, env } = context;
  const json = (body, status) => new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
  const config = prismConfig(env);
  if (!config || !env.DB) return json({ ok: false }, 400);
  let token = '';
  try {
    const form = await request.formData();
    token = String(form.get('logout_token') || '');
  } catch {
    return json({ ok: false }, 400);
  }
  if (!token) return json({ ok: false }, 400);
  let claims;
  try {
    const discovery = await discover(config.issuer);
    const verified = await verifyRs256(discovery, token);
    if (verified.header.typ !== 'logout+jwt') {
      throw new Error('logout_token typ mismatch');
    }
    claims = verified.claims;
    const now = Math.floor(Date.now() / 1000);
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== config.issuer) throw new Error('iss mismatch');
    if (!audiences.includes(config.clientId)) {
      throw new Error('aud mismatch');
    }
    if (typeof claims.exp !== 'number' || claims.exp <= now) {
      throw new Error('logout_token expired');
    }
    if (typeof claims.iat !== 'number' || claims.iat > now + 300 ||
        claims.iat < now - 600) {
      throw new Error('iat out of range');
    }
    if (!claims.events || typeof claims.events !== 'object' ||
        !(BACKCHANNEL_LOGOUT_EVENT in claims.events)) {
      throw new Error('events mismatch');
    }
    if ('nonce' in claims) throw new Error('nonce present');
    if (typeof claims.sub !== 'string' || !claims.sub) {
      throw new Error('sub missing');
    }
    if ('sid' in claims &&
        (typeof claims.sid !== 'string' || !claims.sid)) {
      throw new Error('sid malformed');
    }
  } catch {
    return json({ ok: false }, 400);
  }
  try {
    await recordPrismRevocation(
      env.DB, claims.sub,
      typeof claims.sid === 'string' ? claims.sid : null);
  } catch {
    return json({ ok: false }, 500);
  }
  return json({ ok: true }, 200);
}
