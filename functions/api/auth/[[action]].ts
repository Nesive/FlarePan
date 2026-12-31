// Login / logout / status for read-side folder protection.
// POST /api/auth/login   { username, password } -> sets HttpOnly session cookie
// POST /api/auth/logout  -> clears the session cookie
// GET  /api/auth/status  -> { loggedIn, user, isAdmin }
//
// Accounts resolve from the R2 accounts library first (enabled rows
// only), falling back to the legacy env admin (READ_ADMIN_USER /
// READ_ADMIN_PASS_HASH). Login failure is uniform — 401 with a single
// message — and never distinguishes "no such user" from "wrong
// password". The status shape is unchanged from the single-admin phase.

import {
  authenticateLogin,
  clearSessionCookieHeader,
  createSessionValue,
  getReadIdentity,
  sessionCookieHeader,
} from '@/utils/read-auth';
import {
  clientIp,
  rateClearDb,
  rateHitDb,
  ratePeekDb,
  tooManyRequests,
} from '@/utils/rate-limit';
import {
  handlePrismBackchannelLogout,
  handlePrismCallback,
  handlePrismLogin,
  prismEnabled,
} from '@/utils/prism-auth';

function json(body, status, extraHeaders) {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, v);
  }
  return new Response(JSON.stringify(body), { status: status || 200, headers });
}

export async function onRequestPost(context) {
  const action = (context.params.action || [])[0];
  // Prism backchannel logout (server-to-server, signed token).
  if (action === 'prism' &&
      (context.params.action || [])[1] === 'backchannel-logout') {
    return handlePrismBackchannelLogout(context);
  }
  if (action === 'login') {
    let body;
    try {
      body = await context.request.json();
    } catch {
      return json({ error: 'bad_request' }, 400);
    }
    const username = body && body.username;
    const password = body && body.password;
    if (typeof username !== 'string' || typeof password !== 'string') {
      return json({ error: 'bad_request' }, 400);
    }
    // Anti-brute-force (2026-12-31): 30 attempts/min/IP, and 10
    // failures per IP+account inside 15 minutes locks further
    // attempts from that IP until the window ends. The lock is
    // per IP, so the owner on another network is never locked
    // out, and a successful login clears the failure bucket.
    const ip = clientIp(context.request);
    const db = context.env['DB'] || null;
    const attempt = await rateHitDb(db, `login:${ip}`, 30, 60000);
    if (attempt.limited) return tooManyRequests(attempt.retryAfterSec);
    const failKey = `loginfail:${ip}:${username.toLowerCase()}`;
    const locked = await ratePeekDb(db, failKey, 10, 15 * 60000);
    if (locked.limited) return tooManyRequests(locked.retryAfterSec);
    const identity = await authenticateLogin(
      context.env,
      db,
      username,
      password
    );
    if (!identity) {
      await rateHitDb(db, failKey, 10, 15 * 60000);
      return json({ error: '账号或密码错误' }, 401);
    }
    await rateClearDb(db, failKey);
    const value = await createSessionValue(context.env, identity.user);
    return json(
      { ok: true, user: identity.user, isAdmin: identity.isAdmin },
      200,
      { 'Set-Cookie': sessionCookieHeader(value, 7 * 24 * 3600) }
    );
  }
  if (action === 'logout') {
    return json(
      { ok: true },
      200,
      { 'Set-Cookie': clearSessionCookieHeader() }
    );
  }
  return json({ error: 'not_found' }, 404);
}

export async function onRequestGet(context) {
  const action = (context.params.action || [])[0];
  // Prism unified login (owner/administrator only; see utils/prism-auth).
  if (action === 'prism') {
    const sub = (context.params.action || [])[1];
    if (sub === 'login') return handlePrismLogin(context);
    if (sub === 'callback') return handlePrismCallback(context);
    return json({ error: 'not_found' }, 404);
  }
  if (action !== 'status') {
    return json({ error: 'not_found' }, 404);
  }
  const db = context.env['DB'] || null;
  const identity = await getReadIdentity(context, db);
  return json({
    loggedIn: !!identity,
    user: identity ? identity.user : null,
    isAdmin: identity ? !!identity.isAdmin : false,
    prismEnabled: prismEnabled(context.env),
  });
}
