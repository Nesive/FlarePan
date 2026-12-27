// Anonymous server-side mirroring of share statistics to
// InsightFlare's signed server-event channel (2026-12-28).
//
// Why: share pages load no tracker script (the slug and extraction
// code must never reach a third party), and InsightFlare's browser
// /collect endpoint diverts Worker subrequests as bot traffic. The
// signed channel is the only path that lands: this module signs
// `timestamp + "." + body` with HMAC-SHA256
// (INSIGHTFLARE_SERVER_SECRET, a Worker secret) and InsightFlare
// rejects every signature failure.
//
// Privacy contract: the payload contains ONLY the event name, an
// opaque event id, the timestamp, a daily-rotating salted hash of
// IP + User-Agent (visitor identity for trend de-duplication), a
// salted hash of the file/folder index code, the day bucket and a
// coarse device class. It never contains the extraction code, the
// share slug, a full link, a raw IP, a raw User-Agent or a file
// name. InsightFlare enforces the same allowlist server-side.
//
// Counting contract: mirroring happens inside recordStat only when
// the event was actually counted in share_stats (same bot filter,
// same 10-minute de-duplication), so InsightFlare trends and the
// admin dashboard describe the same events. The share-folder
// attribution row of a download passes mirror:false, mirroring the
// file row only, exactly like the dashboard totals. The two views
// must never be added together.
//
// Failure contract: fire-and-forget via waitUntil, 5s timeout, every
// error swallowed. Statistics must never delay or break a share
// page or a download. When the INSIGHTFLARE_* configuration is
// absent (preview/demo without a channel) this is a no-op.

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign(
    'HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Coarse device class only; the raw User-Agent never leaves.
export function deviceClass(ua) {
  const value = ua || '';
  if (/iPad|Tablet|PlayBook|Silk/i.test(value)
    || (/Android/i.test(value) && !/Mobile/i.test(value))) {
    return 'tablet';
  }
  if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(value)) {
    return 'mobile';
  }
  if (/Mozilla|Chrome|Safari|Firefox|Edg/i.test(value)) return 'desktop';
  return 'unknown';
}

export async function mirrorStatToInsightFlare(context, code, event, day) {
  try {
    const env = context.env || {};
    const url = env['INSIGHTFLARE_SERVER_EVENTS_URL'];
    const siteId = env['INSIGHTFLARE_SITE_ID'];
    const secret = env['INSIGHTFLARE_SERVER_SECRET'];
    if (!url || !siteId || !secret) return false;
    const salt = env['SESSION_SECRET'] || 'flarepan-stats';
    const ua = context.request.headers.get('User-Agent') || '';
    const ip = context.request.headers.get('CF-Connecting-IP')
      || context.request.headers.get('X-Forwarded-For') || 'unknown';
    const now = Date.now();
    const payload = {
      siteId,
      event,
      eventId: crypto.randomUUID(),
      occurredAt: now,
      // Daily-rotating anonymous visitor identity: salted hash only.
      visitorHash: await sha256Hex(`${salt}\nvisitor\n${day}\n${ip}\n${ua}`),
      properties: {
        indexCodeHash: await sha256Hex(`${salt}\ncode\n${code}`),
        day,
        device: deviceClass(ua),
      },
    };
    const body = JSON.stringify(payload);
    const signature = await hmacHex(secret, `${now}.${body}`);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-insightflare-timestamp': String(now),
        'x-insightflare-signature': signature,
      },
      body,
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
