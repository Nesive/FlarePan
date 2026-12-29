// Server-side aggregate statistics for shares and downloads
// (2026-12-18; dav_download added 2026-12-26; album_view added
// 2026-12-28). Five event
// kinds are counted in D1, aggregated per day: share_create (an
// admin created a share for a folder), share_open (a visitor
// loaded a live share page), download (a real file download
// through /raw/), dav_download (a real file download through
// WebDAV GET, including OpenList mounts reading over WebDAV) and
// album_view (a share-grant visitor listed an album folder; the
// owner browsing their own album never counts).
//
// InsightFlare note (2026-12-28): InsightFlare's browser /collect
// endpoint diverts Worker subrequests as bot traffic, so counted
// events are mirrored through its signed server-event channel
// instead (utils/insightflare-mirror.ts): event name + salted
// index-code hash + day + coarse device class only, never the
// extraction code, slug, link, raw IP or file name. Share pages
// still load no tracker. InsightFlare shows the trend, this table
// (admin dashboard) shows the detail; never add the two together.
//
// Privacy contract: the aggregate table stores ONLY the file/folder
// index code, the event kind, the day (Asia/Shanghai) and a count.
// It never stores the extraction code, a full link, a raw IP, a
// Referer or a file name; the admin leaderboard resolves names from
// the index code at read time. Downloads are de-duplicated per
// visitor for 10 minutes (Range slices / resumes of one download
// count once): the dedupe table stores only a salted SHA-256 hash
// of IP + User-Agent + code + event and its expiry, never the raw
// values, and expired rows are swept opportunistically.
//
// Attribution: shares belong to folders, so share_create/share_open
// land on the folder's index code. A download lands on the file's
// index code, and additionally on the share folder's code when the
// download was authorized by a share grant, so the folder row's
// conversion (downloads / opens) is meaningful. Totals in the admin
// API count each event once per kind across file rows for downloads
// (folder attribution rows are excluded from the download total to
// avoid double counting; see leaderboard()).
//
// What counts as a download (vs preview / streaming): only a GET
// that is a download action — the front end marks every download
// button/link with ?dl=1, a top-level browser navigation to /raw/
// (direct link, /f/ redirect, download-manager fetch with no
// Sec-Fetch headers) also counts. Preview/streaming never counts:
// ?preview=1 (PDF), ?play=1 (video), image/audio/video/iframe
// subresource loads, fetch/XHR reads and HEAD prechecks are all
// excluded. Known crawler/preview-bot user agents never count.

import { ensureIndexEntry, INDEX_CODE_RE } from '@/utils/file-index';
import { mirrorStatToInsightFlare } from '@/utils/insightflare-mirror';
import { albumThumbsForKeys, rawUrlForKey } from '@/utils/album-thumbs';
import { albumMediaKind } from '@/utils/file-type';

export const STAT_EVENTS = [
  'share_create', 'share_open', 'download', 'dav_download',
  'album_view'];
export const DOWNLOAD_DEDUPE_SECONDS = 10 * 60;

let statsTablesReady = false;
export async function ensureStatsTables(db) {
  if (!db || statsTablesReady) return;
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS share_stats ('
      + 'code TEXT NOT NULL, day TEXT NOT NULL, event TEXT NOT NULL, '
      + 'count INTEGER NOT NULL DEFAULT 0, '
      + 'PRIMARY KEY (code, day, event))'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS share_stats_day_idx '
      + 'ON share_stats (day)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS stats_dedupe ('
      + 'hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS stats_dedupe_expires_idx '
      + 'ON stats_dedupe (expires_at)'
    ),
  ]);
  statsTablesReady = true;
}

// Day bucket in Asia/Shanghai (UTC+8, no DST), YYYY-MM-DD.
export function statsDay(nowMs) {
  const t = (nowMs === undefined ? Date.now() : nowMs) + 8 * 3600 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}

const BOT_UA_RE = /bot|crawler|spider|slurp|preview|facebookexternalhit|twitterbot|slackbot|discordbot|telegrambot|whatsapp|bingpreview|headlesschrome|lighthouse|pingdom|uptimerobot/i;
export function isBotUserAgent(ua) {
  return BOT_UA_RE.test(ua || '');
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Index code for a file key or folder prefix, creating the entry
// when the object was never indexed (same lazy behaviour as copy
// link). Returns null when the DB is unavailable.
export async function statsCodeForKey(db, key, kind) {
  if (!db || !key) return null;
  const entry = await ensureIndexEntry(db, key, kind);
  return entry ? entry.code : null;
}

// True when this /raw/ GET is a download action, not a preview or
// stream. See the header comment for the exact rules.
export function isDownloadRequest(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.searchParams.get('dl') === '1') return true;
  if (url.searchParams.has('preview') || url.searchParams.has('play')) {
    return false;
  }
  const dest = (request.headers.get('Sec-Fetch-Dest') || '').toLowerCase();
  const mode = (request.headers.get('Sec-Fetch-Mode') || '').toLowerCase();
  if (dest && dest !== 'document' && dest !== 'empty') return false;
  if (mode === 'navigate') return true;
  if (mode) return false; // cors / no-cors / same-origin: subresource
  // No Sec-Fetch headers: curl, download managers, old browsers.
  return true;
}

async function increment(db, code, event, day) {
  await db.prepare(
    'INSERT INTO share_stats (code, day, event, count) VALUES (?, ?, ?, 1) '
    + 'ON CONFLICT (code, day, event) DO UPDATE SET count = count + 1'
  ).bind(code, day, event).run();
}

// Records one event. Never throws: statistics must not break the
// share/download path. options.dedupe (downloads, album views)
// applies the 10-minute per-visitor window. Returns true when
// counted.
export async function recordStat(context, code, event, options) {
  try {
    const db = context.env['DB'] || null;
    if (!db || !code || !INDEX_CODE_RE.test(code)) return false;
    if (!STAT_EVENTS.includes(event)) return false;
    const ua = context.request.headers.get('User-Agent') || '';
    if (isBotUserAgent(ua)) return false;
    await ensureStatsTables(db);
    const day = statsDay();
    if (options && options.dedupe) {
      const ip = context.request.headers.get('CF-Connecting-IP')
        || context.request.headers.get('X-Forwarded-For') || 'unknown';
      const salt = context.env['SESSION_SECRET'] || 'flarepan-stats';
      // options.dedupeKey is an authenticated account name (WebDAV):
      // the account alone is the dedupe identity, so Range slices
      // from a client whose IP rotates (or an OpenList mount) still
      // count once. Anonymous callers dedupe on IP + User-Agent.
      // Only the salted hash is stored, never the raw values.
      const account = (options && options.dedupeKey) || '';
      const hash = await sha256Hex(account
        ? `${salt}\nacct:${account}\n${code}\n${event}`
        : `${salt}\n${ip}\n${ua}\n${code}\n${event}`);
      const now = Math.floor(Date.now() / 1000);
      const existing = await db.prepare(
        'SELECT expires_at FROM stats_dedupe WHERE hash = ?'
      ).bind(hash).first();
      if (existing && Number(existing.expires_at) > now) return false;
      await db.batch([
        db.prepare(
          'INSERT INTO stats_dedupe (hash, expires_at) VALUES (?, ?) '
          + 'ON CONFLICT (hash) DO UPDATE SET expires_at = excluded.expires_at'
        ).bind(hash, now + DOWNLOAD_DEDUPE_SECONDS),
        db.prepare('DELETE FROM stats_dedupe WHERE expires_at <= ?')
          .bind(now),
      ]);
    }
    await increment(db, code, event, day);
    // Mirror only counted events (same bot filter and de-duplication
    // as above). The share-folder attribution row of a download
    // passes mirror:false so one download mirrors once, like the
    // dashboard totals. Failure is silent and never blocks callers:
    // recordStat itself runs under waitUntil on hot paths.
    if (!options || options.mirror !== false) {
      await mirrorStatToInsightFlare(context, code, event, day);
    }
    return true;
  } catch {
    return false;
  }
}

// Fire-and-forget wrapper for hot paths (share page, download):
// the response never waits on the statistics write.
export function recordStatInBackground(context, code, event, options) {
  const job = recordStat(context, code, event, options);
  if (context && typeof context.waitUntil === 'function') {
    context.waitUntil(job);
  }
  return job;
}

const RANGES = { today: 0, '7d': 6, '30d': 29, all: null };
export function isValidStatsRange(range) {
  return Object.prototype.hasOwnProperty.call(RANGES, range);
}

// Leaderboard rows for a range, joined with file_index so the admin
// UI can show the current name/path (names are never stored in the
// stats table; a retired code shows name=null). Sorted server-side
// by the requested key; conversion = downloads / opens (null when
// there were no opens).
export async function leaderboard(db, range, sort) {
  await ensureStatsTables(db);
  const daysBack = RANGES[range];
  const since = daysBack === null
    ? '0000-01-01'
    : statsDay(Date.now() - daysBack * 24 * 3600 * 1000);
  const res = await db.prepare(
    'SELECT s.code AS code, s.event AS event, SUM(s.count) AS total, '
    + 'i.key AS key, i.kind AS kind '
    + 'FROM share_stats s LEFT JOIN file_index i ON i.code = s.code '
    + 'WHERE s.day >= ? GROUP BY s.code, s.event'
  ).bind(since).all();
  const byCode = new Map();
  for (const row of (res && res.results) || []) {
    let entry = byCode.get(row.code);
    if (!entry) {
      entry = {
        code: row.code,
        kind: row.kind || (row.code.startsWith('d') ? 'folder' : 'file'),
        key: row.key || null,
        name: row.key
          ? (row.key.replace(/\/$/, '').split('/').pop() || row.key)
          : null,
        shares: 0,
        opens: 0,
        downloads: 0,
        davDownloads: 0,
        albumViews: 0,
      };
      byCode.set(row.code, entry);
    }
    const n = Number(row.total) || 0;
    if (row.event === 'share_create') entry.shares += n;
    else if (row.event === 'share_open') entry.opens += n;
    else if (row.event === 'download') entry.downloads += n;
    else if (row.event === 'dav_download') entry.davDownloads += n;
    else if (row.event === 'album_view') entry.albumViews += n;
  }
  const rows = [...byCode.values()].map((r) => ({
    ...r,
    // Downloads include direct-link downloads that never opened
    // the share page; when downloads exceed opens the ratio is
    // not a conversion rate, so report null (UI shows —) instead
    // of a misleading >100% figure.
    // WebDAV downloads never enter conversion: they did not come
    // through the share page, so the ratio stays web-only.
    conversion: r.opens > 0 && r.downloads <= r.opens
      ? r.downloads / r.opens : null,
  }));
  const keyOf = {
    downloads: (r) => r.downloads,
    davDownloads: (r) => r.davDownloads,
    opens: (r) => r.opens,
    shares: (r) => r.shares,
    conversion: (r) => (r.conversion === null ? -1 : r.conversion),
    albumViews: (r) => r.albumViews,
  }[sort] || ((r) => r.downloads);
  rows.sort((a, b) => keyOf(b) - keyOf(a)
    || b.downloads - a.downloads || b.davDownloads - a.davDownloads
    || b.opens - a.opens
    || a.code.localeCompare(b.code));
  // Hover preview (2026-12-29): photo/video rows carry their 640w
  // album thumbnail (video = poster frame) so the admin ranking
  // can preview without downloading originals. Registry lookup is
  // one chunked query; missing thumb -> no previewThumb, the UI
  // falls back to the original for photos only.
  try {
    const mediaKeys = rows
      .filter((r) => r.kind !== 'folder' && r.key
        && albumMediaKind(r.name || r.key))
      .map((r) => r.key);
    const thumbs = await albumThumbsForKeys(db, mediaKeys);
    for (const r of rows) {
      const t = r.key ? thumbs.get(r.key) : null;
      if (t && t.thumb_key) r.previewThumb = rawUrlForKey(t.thumb_key);
    }
  } catch (e) { /* preview is best-effort */ }
  // Totals: downloads counted on file rows only (folder rows carry
  // share-attributed downloads of the same events).
  const totals = {
    shares: 0, opens: 0, downloads: 0, davDownloads: 0, albumViews: 0,
  };
  for (const r of rows) {
    totals.shares += r.shares;
    totals.opens += r.opens;
    totals.albumViews += r.albumViews;
    if (r.kind !== 'folder') {
      totals.downloads += r.downloads;
      totals.davDownloads += r.davDownloads;
    }
  }
  // Daily trend series for the admin dashboard (the share-access
  // trend view; see the InsightFlare note at the top). 'all' is
  // capped at the last 90 days so the chart stays readable; the
  // leaderboard totals above still cover the full range.
  const seriesDays = daysBack === null ? 89 : daysBack;
  const seriesSince = statsDay(Date.now() - seriesDays * 24 * 3600 * 1000);
  // Downloads in the series count file rows only, like the totals
  // above: share-attributed folder rows are the same events again.
  const seriesRes = await db.prepare(
    'SELECT s.day AS day, s.event AS event, SUM(s.count) AS total '
    + 'FROM share_stats s LEFT JOIN file_index i ON i.code = s.code '
    + 'WHERE s.day >= ? AND (s.event NOT IN (?, ?) '
    + "OR COALESCE(i.kind, CASE WHEN s.code LIKE 'd%' "
    + "THEN 'folder' ELSE 'file' END) != 'folder') "
    + 'GROUP BY s.day, s.event'
  ).bind(seriesSince, 'download', 'dav_download').all();
  const byDay = new Map();
  for (let i = seriesDays; i >= 0; i--) {
    const day = statsDay(Date.now() - i * 24 * 3600 * 1000);
    byDay.set(day, {
      day, shares: 0, opens: 0, downloads: 0, davDownloads: 0,
      albumViews: 0,
    });
  }
  for (const row of (seriesRes && seriesRes.results) || []) {
    const entry = byDay.get(row.day);
    if (!entry) continue;
    const n = Number(row.total) || 0;
    if (row.event === 'share_create') entry.shares += n;
    else if (row.event === 'share_open') entry.opens += n;
    else if (row.event === 'download') entry.downloads += n;
    else if (row.event === 'dav_download') entry.davDownloads += n;
    else if (row.event === 'album_view') entry.albumViews += n;
  }
  return {
    rows, totals, since: daysBack === null ? null : since,
    series: [...byDay.values()],
  };
}
