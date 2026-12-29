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

// Coarse OS/browser (name + major version) from UA; raw UA never leaves.
export function coarseClient(ua) {
  const v = ua || '';
  let os = '', osVersion = '';
  const pick = (re) => { const m = v.match(re); return m ? m[1] : ''; };
  if (/iPhone|iPad|iPod/.test(v)) { os = 'iOS'; osVersion = pick(/OS (\d+)[_.]/); }
  else if (/Android/.test(v)) { os = 'Android'; osVersion = pick(/Android (\d+)/); }
  else if (/Mac OS X/.test(v)) { os = 'macOS'; osVersion = pick(/Mac OS X (\d+)[_.]/); }
  else if (/Windows NT/.test(v)) { os = 'Windows'; osVersion = pick(/Windows NT (\d+)/); }
  else if (/Linux/.test(v)) { os = 'Linux'; }
  let browser = '', browserVersion = '';
  if (/MicroMessenger/.test(v)) { browser = 'WeChat'; browserVersion = pick(/MicroMessenger\/(\d+)/); }
  else if (/Edg\//.test(v)) { browser = 'Edge'; browserVersion = pick(/Edg\/(\d+)/); }
  else if (/OPR\//.test(v)) { browser = 'Opera'; browserVersion = pick(/OPR\/(\d+)/); }
  else if (/Firefox\//.test(v)) { browser = 'Firefox'; browserVersion = pick(/Firefox\/(\d+)/); }
  else if (/CriOS\//.test(v)) { browser = 'Chrome'; browserVersion = pick(/CriOS\/(\d+)/); }
  else if (/Chrome\//.test(v)) { browser = 'Chrome'; browserVersion = pick(/Chrome\/(\d+)/); }
  else if (/Safari\//.test(v)) { browser = 'Safari'; browserVersion = pick(/Version\/(\d+)/); }
  const out = {};
  if (os) out.os = os;
  if (osVersion) out.osVersion = osVersion;
  if (browser) out.browser = browser;
  if (browserVersion) out.browserVersion = browserVersion;
  return out;
}

const PAGE_TEMPLATES = {
  share_open: '/s/share', album_view: '/s/album',
  download: '/download', dav_download: '/dav/download',
  share_create: '/share/create',
};

// Coarse visitor dimensions from request.cf + headers (2026-12-29).
// Region to province/state + city, timezone, language, referrer host
// only, UTM values, page template. Never raw IP/UA/URL/code/file name.
export function coarseDimensions(context, event) {
  const req = context.request;
  const cf = req.cf || {};
  const out = { pageTemplate: PAGE_TEMPLATES[event] || '/s/share' };
  const put = (k, val, re) => {
    const t = String(val || '').trim();
    if (t && re.test(t)) out[k] = t;
  };
  put('country', cf.country, /^[A-Z]{2}$/);
  put('region', cf.region, /^[\p{L}\p{N} .'-]{1,64}$/u);
  put('regionCode', cf.regionCode, /^[A-Za-z0-9-]{1,16}$/);
  put('city', cf.city, /^[\p{L}\p{N} .'-]{1,64}$/u);
  put('continent', cf.continent, /^[A-Z]{2}$/);
  put('timezone', cf.timezone, /^[A-Za-z]+(?:\/[A-Za-z_+-]+){0,2}$/);
  const lang = (req.headers.get('Accept-Language') || '').split(',')[0];
  put('language', lang, /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})?$/);
  Object.assign(out, coarseClient(req.headers.get('User-Agent') || ''));
  try {
    const url = new URL(req.url);
    put('hostname', url.hostname, /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/);
    put('utmSource', url.searchParams.get('utm_source'), /^[A-Za-z0-9._-]{1,64}$/);
    put('utmMedium', url.searchParams.get('utm_medium'), /^[A-Za-z0-9._-]{1,64}$/);
    put('utmCampaign', url.searchParams.get('utm_campaign'), /^[A-Za-z0-9._-]{1,64}$/);
    const ref = req.headers.get('Referer') || '';
    if (ref) {
      const host = new URL(ref).hostname.toLowerCase();
      if (host && host !== url.hostname) {
        put('referrerHost', host, /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/);
      }
    }
  } catch { /* dimensions are best-effort */ }
  const vw = Number(req.headers.get('sec-ch-viewport-width'));
  if (vw > 0) {
    out.screenBucket = vw < 768 ? 'small' : vw < 1280 ? 'medium'
      : vw < 1920 ? 'large' : 'xlarge';
  }
  return out;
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
        ...coarseDimensions(context, event),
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
