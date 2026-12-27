// Share/download leaderboard (cookie-session admin only).
// GET /api/admin/stats?range=today|7d|30d|all&sort=downloads|
//   davDownloads|opens|shares|conversion ->
//   { range, sort, since,
//     totals: { shares, opens, downloads, davDownloads, albumViews },
//     rows: [{ code, kind, key, name, shares, opens, downloads,
//              davDownloads, albumViews, conversion }] }
// downloads is web (/raw/) only; davDownloads is WebDAV only;
// conversion uses web downloads only.
// Names/paths are resolved from file_index at read time; the stats
// table itself stores only code/day/event/count (see
// utils/share-stats.ts). conversion is downloads/opens, null when
// a row had no share-page opens in the range.

import { requireAdminCookie } from '@/utils/read-auth';
import { isValidStatsRange, leaderboard } from '@/utils/share-stats';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SORTS = ['downloads', 'davDownloads', 'opens', 'shares',
  'conversion', 'albumViews'];

export async function onRequestGet(context) {
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  const url = new URL(context.request.url);
  const range = url.searchParams.get('range') || '30d';
  const sort = url.searchParams.get('sort') || 'downloads';
  if (!isValidStatsRange(range)) return json({ error: 'invalid_range' }, 400);
  if (!SORTS.includes(sort)) return json({ error: 'invalid_sort' }, 400);
  try {
    const data = await leaderboard(db, range, sort);
    return json({ range, sort, ...data });
  } catch {
    return json({ error: 'stats_failed' }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return json({ error: 'method_not_allowed' }, 405);
}
