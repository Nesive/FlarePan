// Public site feature flags. No secrets here: only values the frontend
// or API users need before acting (short-link master switch, per-file
// upload cap, theme skin). When D1 is unbound, defaults preserve the
// historical behavior so an old deployment keeps working.
//
// Performance (2026-12-19): the three D1 reads run concurrently, and
// the (public, identical-for-everyone) response is edge-cached for
// 60s with an ETag, so repeat page loads revalidate against the edge
// (304 / cache HIT) instead of paying Worker+D1 every time. Browsers
// keep max-age=0, so an admin change is visible within a minute at
// worst and never stuck in a browser cache.
import { getShortenSettings } from '@/utils/read-auth';
import { getUploadLimits } from '@/utils/upload-limits';
import {
  edgeCacheMatch,
  edgeCachePut,
  jsonWithEtag,
  withClientCacheControl,
} from '@/utils/edge-cache';

const VALID_SKINS = ['original', 'starship'];

async function getSkin(db) {
  if (!db) return 'original';
  try {
    const row = await db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .bind('skin')
      .first();
    const value = row ? row.value : null;
    return VALID_SKINS.includes(value) ? value : 'original';
  } catch {
    return 'original';
  }
}

export async function onRequestGet(context) {
  const hit = await edgeCacheMatch(context.request);
  if (hit) return hit;
  const db = context.env['DB'] || null;
  let shortlinkEnabled = true;
  let maxFileMb = 500;
  let skin = 'original';
  if (db) {
    const [settings, limits, skinValue] = await Promise.all([
      getShortenSettings(db).catch(() => null),
      getUploadLimits(db).catch(() => null),
      getSkin(db),
    ]);
    if (settings) shortlinkEnabled = settings.enabled;
    if (limits) maxFileMb = limits.maxFileMb;
    skin = skinValue;
  }
  const response = await jsonWithEtag(context.request, {
    shortlink_enabled: shortlinkEnabled,
    upload_max_file_mb: maxFileMb,
    skin,
  }, 'public, max-age=0, s-maxage=60');
  edgeCachePut(context, context.request, response);
  return withClientCacheControl(response);
}
