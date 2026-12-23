// Share management (cookie-session admin only).
// GET    /api/admin/shares -> { shares: [{ slug, prefix, createdBy,
//   createdAt, expiresAt, enabled, lockedUntil, code, codeRequired,
//   shortlinkCount? }] }. code is the plaintext extraction code for
//   the admin UI (migration 0011; null for pre-0011 rows whose old
//   code cannot be recovered, and for no-code shares); the hash is
//   never returned. This endpoint is the ONLY place the plaintext
//   leaves the server. shortlinkCount is the number of
//   recorded Sink short links for the share (one GROUP BY, no N+1);
//   it is omitted when the count query fails.
// POST   /api/admin/shares { prefix, code?, expiresIn? } -> 201
//   { slug, prefix, shareUrl, code, codeRequired, expiresAt,
//   createdAt }. prefix must currently be protected, otherwise
//   the share is refused (an unprotected folder needs no share).
//   code: empty/missing = auto-generated 4 chars (no 0/O/1/l);
//   custom codes are 4-12 alphanumeric chars; noCode: true creates
//   a share that opens without a code (code: null). expiresIn:
//   "permanent" | "7d" | "30d" (default "30d").
// POST   /api/admin/shares { action: "purge_expired" } ->
//   { purged: [slug], purgedCount, sinkQueued? }: deletes every
//   expired share and its recorded Sink short links (same cleanup
//   and sinkQueued reporting as revoking one share).
// DELETE /api/admin/shares/<slug> -> { ok: true }; the link and the
//   code die together, and outstanding grant cookies stop verifying
//   because the row is gone. Revoking also deletes the share's Sink
//   short links (recorded in share_shortlinks when they were created):
//   each recorded code is removed via Sink's delete endpoint, which
//   hard-deletes the link and leaves a tombstone, so the short link
//   dies immediately and its slug cannot be revived from cache. Sink
//   has no recycle bin, so there is nothing to restore afterwards.
//   Sink cleanup never fails the revoke itself: any code that could
//   not be deleted stays mapped and is reported in sinkQueued
//   [{ shortCode, status }] for manual cleanup in the Sink dashboard.
// POST   /api/admin/shares/<slug> { action: "regenerate", code? } ->
//   { slug, shareUrl, code, codeRequired, shortlinksRemoved,
//   shortlinksQueued, unknownShortlinks }: the slug and link stay
//   the same, the old code stops working immediately, the new code
//   (custom when code is given, else random) becomes the visible /
//   editable one, and any lockout clears. Recorded with-code short
//   links point at the OLD code, so they are deleted from Sink in
//   the same request (failures join the auto-retry queue) and the
//   counts are reported — never left silently pointing at a dead
//   code. Pre-0006 unknown-kind short links cannot be classified,
//   so they are left in place and counted in unknownShortlinks for
//   the UI to flag. A fresh with-code short link can be created
//   from the link-management panel right away.
// POST   /api/admin/shares/<slug> { action: "clear_code" } -> same
//   shape with code: null, codeRequired: false: the share opens
//   without a code; with-code short links are cleaned up as above.
// POST   /api/admin/shares/<slug> { action: "disable" | "enable" } ->
//   { slug, enabled }: the share page and verify endpoints already
//   refuse enabled = 0, so disabling takes effect immediately for
//   plain links, with-code links and short links alike.
// GET    /api/admin/shares/<slug>/shortlinks ->
//   { slug, sinkConfigured, shortlinks: [{ shortCode, shortLink,
//   targetKind, createdAt }] }. targetKind is 'plain' | 'with_code'
//   (migration 0006) or null for rows recorded before 0006, shown in
//   the UI as unknown type. shortLink is null when Sink is not
//   configured; the short code itself is still listed.
// DELETE /api/admin/shares/<slug>/shortlinks/<code> -> { ok: true }:
//   deletes only that one Sink short link plus its mapping row; the
//   share, its other short links and its code are untouched. When the
//   Sink delete fails the mapping is kept and the failure is reported
//   as { ok: false, sinkQueued: [{ shortCode, status }] } with a
//   502 — never a false success.
//
// One catch-all file serves the bare path, the per-share path and the
// per-share shortlinks path: Pages routes /api/admin/shares here with
// an empty slug, so a sibling shares.ts + shares/[[slug]].ts pair
// would shadow each other (the catch-all answered the bare path with
// 405) — the same quirk the accounts endpoint already documents.

import { recordStatInBackground, statsCodeForKey } from '@/utils/share-stats';
import { enrichShareKinds } from '@/utils/share-kind';
import {
  clearShareCode,
  countShareShortlinks,
  createShareRow,
  deleteCachedShortlink,
  deleteShareRow,
  deleteShareShortlink,
  deleteSinkShortlink,
  enqueueSinkDelete,
  generateShareCode,
  getProtectionConfig,
  getShareRow,
  isProtectedPath,
  isValidShareCode,
  listExpiredShareSlugs,
  listShareShortlinkRows,
  listShareShortlinks,
  listShares,
  regenerateShareCode,
  requireAdminCookie,
  resolveSinkConfig,
  setShareEnabled,
  sha256Hex,
  timingSafeEqual,
  validatePrefix,
} from '@/utils/read-auth';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parsePath(context) {
  const raw = context.params.slug;
  const arr = raw === undefined || raw === null
    ? []
    : (Array.isArray(raw) ? raw : [raw]);
  const out = [];
  for (const p of arr) {
    try {
      const d = decodeURIComponent(p);
      if (d) out.push(d);
    } catch {
      out.push('');
    }
  }
  return out;
}

async function handleList(context, db) {
  const shares = await listShares(db);
  if (shares === null) return json({ error: 'share_config_corrupt' }, 500);
  const counts = await countShareShortlinks(db);
  if (counts) {
    for (const s of shares) s.shortlinkCount = counts[s.slug] || 0;
  }
  // Real target kind for icons/labels: prefixes always end with "/"
  // even for file shares, so kind comes from extension inference
  // refined by R2 head only where inconclusive.
  await enrichShareKinds(context.env['BUCKET'] || null, shares);
  return json({ shares });
}

async function handleCreate(context, db, gate, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'bad_request' }, 400);
  }
  const prefix = validatePrefix(body.prefix);
  if (prefix === null) return json({ error: 'invalid_prefix' }, 400);
  const config = await getProtectionConfig(db);
  if (config.corrupted) return json({ error: 'protection_config_corrupt' },
  500);
  if (!isProtectedPath(prefix, config.protected)) {
    return json({ error: 'not_protected' }, 400);
  }
  const noCode = body.noCode === true;
  let code = null;
  if (!noCode) {
    if (body.code === undefined || body.code === '') {
      code = generateShareCode();
    } else {
      if (!isValidShareCode(body.code)) {
        return json({ error: 'invalid_code' }, 400);
      }
      code = body.code;
    }
  }
  const expiresIn = body.expiresIn === undefined ? '30d' : body.expiresIn;
  let expiresAt = null;
  if (expiresIn === 'permanent') {
    expiresAt = null;
  } else if (expiresIn === '7d' || expiresIn === '30d') {
    const days = expiresIn === '7d' ? 7 : 30;
    expiresAt = Math.floor(Date.now() / 1000) + days * 24 * 3600;
  } else {
    return json({ error: 'invalid_expires' }, 400);
  }
  // No-code shares still store a digest (of a throwaway random code)
  // so the NOT NULL hash column and later code-setting stay uniform;
  // it never verifies while code_required = 0.
  const codeHash = await sha256Hex(code || generateShareCode());
  const slug = await createShareRow(db, {
    prefix,
    codeHash,
    codePlain: code,
    codeRequired: !noCode,
    createdBy: gate.user,
    expiresAt,
  });
  if (!slug) return json({ error: 'share_create_failed' }, 500);
  // Aggregate statistics: count the creation on the folder's index
  // code (code/day/event/count only; never the extraction code).
  const folderCode = await statsCodeForKey(db, prefix, 'folder');
  if (folderCode) {
    recordStatInBackground(context, folderCode, 'share_create');
  }
  return json(
    {
      slug,
      prefix,
      shareUrl: `/s/${slug}`,
      code,
      codeRequired: !noCode,
      createdAt: Math.floor(Date.now() / 1000),
      expiresAt,
    },
    201
  );
}

async function handleDelete(context, db, slug) {
  const row = await getShareRow(db, slug);
  if (!row) return json({ error: 'share_not_found' }, 404);
  await deleteShareRow(db, slug);
  const sinkQueued = await deleteShareShortlinks(context, db, slug);
  return json(sinkQueued.length ? { ok: true, sinkQueued } : { ok: true });
}

// Deletes every Sink short link recorded for this share. Success
// removes mapping + cache; failure is queued in sink_delete_queue
// for automatic retry (backoff, triggered by shorten/health/admin
// traffic) instead of manual cleanup, and the cache row is dropped
// at once so the revoked link is never handed out again. Returns
// the codes queued for retry. Never throws: the share is already
// gone, so every failure mode is queued/reported, never raised.
async function deleteShareShortlinks(context, db, slug) {
  const codes = await listShareShortlinks(db, slug);
  if (codes === null) return [{ shortCode: '', status: 'mapping_read_failed' }];
  const queued = [];
  for (const shortCode of codes) {
    const r = await deleteSinkShortlink(context, db, shortCode);
    if (r.ok) {
      await deleteShareShortlink(db, shortCode);
      await deleteCachedShortlink(db, shortCode);
    } else {
      await enqueueSinkDelete(db, shortCode, r.status);
      queued.push({ shortCode, status: r.status, queued: true });
    }
  }
  return queued;
}

// After a code change/cancel, recorded with-code short links still
// point at the old code. Delete them from Sink now (failures join
// the auto-retry queue, cache dropped at once) so no short link is
// left silently landing on a dead code. Unknown-kind rows (pre-0006)
// cannot be classified and are only counted for the UI to flag.
async function syncWithCodeShortlinks(context, db, slug) {
  const out = { shortlinksRemoved: 0, shortlinksQueued: 0,
    unknownShortlinks: 0 };
  const rows = await listShareShortlinkRows(db, slug);
  if (rows === null) {
    out.unknownShortlinks = -1;
    return out;
  }
  for (const r of rows) {
    if (r.targetKind === null) {
      out.unknownShortlinks += 1;
      continue;
    }
    if (r.targetKind !== 'with_code') continue;
    const del = await deleteSinkShortlink(context, db, r.shortCode);
    if (del.ok) {
      await deleteShareShortlink(db, r.shortCode);
      await deleteCachedShortlink(db, r.shortCode);
      out.shortlinksRemoved += 1;
    } else {
      await enqueueSinkDelete(db, r.shortCode, del.status);
      out.shortlinksQueued += 1;
    }
  }
  return out;
}

async function handlePostShare(context, db, slug) {
  const row = await getShareRow(db, slug);
  if (!row) return json({ error: 'share_not_found' }, 404);
  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'bad_request' }, 400);
  }
  if (body.action === 'disable' || body.action === 'enable') {
    const enabled = body.action === 'enable';
    await setShareEnabled(db, slug, enabled);
    return json({ slug, enabled });
  }
  if (body.action === 'clear_code') {
    await clearShareCode(db, slug);
    const sync = await syncWithCodeShortlinks(context, db, slug);
    return json({ slug, shareUrl: `/s/${slug}`, code: null,
      codeRequired: false, ...sync });
  }
  if (body.action !== 'regenerate' && body.action !== 'set_code') {
    return json({ error: 'bad_request' }, 400);
  }
  let code;
  if (body.code === undefined || body.code === '') {
    if (body.action === 'set_code') {
      return json({ error: 'invalid_code' }, 400);
    }
    code = generateShareCode();
  } else {
    if (!isValidShareCode(body.code)) {
      return json({ error: 'invalid_code' }, 400);
    }
    code = body.code;
  }
  await regenerateShareCode(db, slug, await sha256Hex(code), code);
  const sync = await syncWithCodeShortlinks(context, db, slug);
  return json({ slug, shareUrl: `/s/${slug}`, code,
    codeRequired: true, ...sync });
}

async function handleShortlinksList(context, db, slug) {
  const row = await getShareRow(db, slug);
  if (!row) return json({ error: 'share_not_found' }, 404);
  const rows = await listShareShortlinkRows(db, slug);
  if (rows === null) return json({ error: 'share_shortlinks_corrupt' }, 500);
  const sink = await resolveSinkConfig(context, db);
  return json({
    slug,
    sinkConfigured: sink.usable,
    shortlinks: rows.map((r) => ({
      shortCode: r.shortCode,
      shortLink: sink.usable ? `${sink.base}/${r.shortCode}` : null,
      targetKind: r.targetKind,
      createdAt: r.createdAt,
    })),
  });
}

async function handleShortlinkDelete(context, db, slug, shortCode) {
  const row = await getShareRow(db, slug);
  if (!row) return json({ error: 'share_not_found' }, 404);
  const rows = await listShareShortlinkRows(db, slug);
  if (rows === null) return json({ error: 'share_shortlinks_corrupt' }, 500);
  if (!rows.some((r) => r.shortCode === shortCode)) {
    return json({ error: 'share_shortlink_not_found' }, 404);
  }
  const r = await deleteSinkShortlink(context, db, shortCode);
  if (!r.ok) {
    // Queued for automatic retry; the cache row is dropped now so
    // the link stops being handed out while Sink still holds it.
    await enqueueSinkDelete(db, shortCode, r.status);
    return json({
      ok: true,
      sinkQueued: [{ shortCode, status: r.status, queued: true }],
    });
  }
  await deleteShareShortlink(db, shortCode);
  await deleteCachedShortlink(db, shortCode);
  return json({ ok: true });
}


// Recover pre-0011 plaintext codes from recorded with-code short
// links: the Sink redirect target is /s/<slug>?code=<code>. We only
// read the redirect Location (HEAD first, GET with redirect:manual
// as fallback; never follow into the share page, so no share_open
// or download statistic is recorded). A candidate code is written
// to code_plain ONLY after its SHA-256 matches the stored digest
// in constant time. Codes are never logged or returned here; the
// admin list endpoint remains the only place plaintext is served.
async function fetchShortlinkTarget(base, shortCode) {
  for (const method of ['HEAD', 'GET']) {
    try {
      const res = await fetch(`${base}/${encodeURIComponent(shortCode)}`, {
        method,
        redirect: 'manual',
        headers: { 'User-Agent': 'FlarePan-admin-code-recovery' },
      });
      const loc = res.headers.get('location');
      if (loc) return loc;
      if (method === 'HEAD' && res.status !== 405 && res.status !== 501) {
        // Some shorteners answer HEAD without Location; fall through
        // to one manual-redirect GET.
        continue;
      }
    } catch { /* try next method */ }
  }
  return null;
}

async function handleRecoverCodes(context, db) {
  const shares = await listShares(db);
  if (shares === null) return json({ error: 'share_config_corrupt' }, 500);
  const sink = await resolveSinkConfig(context, db);
  const targets = shares.filter((s) => s.codeRequired && !s.code);
  let recovered = 0;
  const unrecovered = [];
  for (const share of targets) {
    const row = await getShareRow(db, share.slug);
    if (!row || row.codePlain) continue;
    const rows = await listShareShortlinkRows(db, share.slug);
    if (rows === null) {
      unrecovered.push({ slug: share.slug, prefix: share.prefix,
        reason: 'shortlink_mapping_unreadable' });
      continue;
    }
    const candidates = rows.filter(
      (r) => r.targetKind === 'with_code' || r.targetKind === null);
    if (!candidates.length) {
      unrecovered.push({ slug: share.slug, prefix: share.prefix,
        reason: rows.length ? 'only_plain_shortlinks' : 'no_shortlink' });
      continue;
    }
    if (!sink.usable) {
      unrecovered.push({ slug: share.slug, prefix: share.prefix,
        reason: 'sink_not_configured' });
      continue;
    }
    let done = false;
    let sawTarget = false;
    for (const cand of candidates) {
      const target = await fetchShortlinkTarget(sink.base, cand.shortCode);
      if (!target) continue;
      sawTarget = true;
      let url;
      try { url = new URL(target, sink.base); } catch { continue; }
      if (url.pathname !== `/s/${share.slug}`) continue;
      const code = url.searchParams.get('code') || '';
      if (!isValidShareCode(code)) continue;
      const digest = await sha256Hex(code);
      if (!timingSafeEqual(digest, row.codeHash)) continue;
      const res = await db.prepare(
        'UPDATE shares SET code_plain = ? WHERE slug = ? '
        + 'AND code_plain IS NULL AND code_required != 0'
      ).bind(code, share.slug).run();
      if (Number(res.meta && res.meta.changes) > 0) {
        recovered += 1;
        done = true;
      }
      break;
    }
    if (!done) {
      unrecovered.push({ slug: share.slug, prefix: share.prefix,
        reason: sawTarget ? 'no_matching_code_in_shortlink'
          : 'shortlink_unreachable' });
    }
  }
  return json({ total: targets.length, recovered, unrecovered });
}

async function handlePurge(context, db) {
  const now = Math.floor(Date.now() / 1000);
  const slugs = await listExpiredShareSlugs(db, now);
  if (slugs === null) return json({ error: 'share_config_corrupt' }, 500);
  const purged = [];
  const sinkQueued = [];
  for (const slug of slugs) {
    await deleteShareRow(db, slug);
    const queued = await deleteShareShortlinks(context, db, slug);
    for (const f of queued) sinkQueued.push(f);
    purged.push(slug);
  }
  const body = { purged, purgedCount: purged.length };
  if (sinkQueued.length) body.sinkQueued = sinkQueued;
  return json(body);
}

export async function onRequest(context) {
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  const parts = parsePath(context);
  const method = context.request.method;
  if (parts.length === 0) {
    if (method === 'GET') return handleList(context, db);
    if (method === 'POST') {
      let body;
      try {
        body = await context.request.json();
      } catch {
        return json({ error: 'bad_request' }, 400);
      }
      if (body && typeof body === 'object' && !Array.isArray(body)
        && body.action === 'purge_expired') {
        return handlePurge(context, db);
      }
      if (body && typeof body === 'object' && !Array.isArray(body)
        && body.action === 'recover_codes') {
        return handleRecoverCodes(context, db);
      }
      return handleCreate(context, db, gate, body);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  const slug = parts[0];
  if (parts.length === 2 && parts[1] === 'shortlinks') {
    if (method === 'GET') return handleShortlinksList(context, db, slug);
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (parts.length === 3 && parts[1] === 'shortlinks') {
    if (method === 'DELETE') {
      return handleShortlinkDelete(context, db, slug, parts[2]);
    }
    return json({ error: 'method_not_allowed' }, 405);
  }
  if (parts.length !== 1) {
    return method === 'GET'
      ? json({ error: 'method_not_allowed' }, 405)
      : json({ error: 'share_not_found' }, 404);
  }
  if (method === 'DELETE') return handleDelete(context, db, slug);
  if (method === 'POST') return handlePostShare(context, db, slug);
  return json({ error: 'method_not_allowed' }, 405);
}
