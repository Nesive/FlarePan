// Batch existence precheck for uploads (2026-12-27 duplicate-skip).
// POST /api/admin/files/check-exists { keys: ["dir/a.jpg", ...] }
// -> { existing: { "dir/a.jpg": <size>, ... } }
// Admin cookie only; keys the caller cannot write are reported as
// absent (existence of protected files is not leaked to accounts
// without write access there). The upload endpoints themselves also
// refuse to overwrite, so this is a UX precheck, not the only gate.

import { parseBucketPath } from '@/utils/bucket';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';
import { clearPendingFileDeleteForUpload } from '@/utils/pending-delete';
import {
  canWritePath,
  getPermissionsConfig,
  requireAdminCookie,
  validateUserPath,
} from '@/utils/read-auth';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function onRequestPost(context) {
  const [bucket] = parseBucketPath(context);
  if (!bucket) return json({ error: 'no_bucket' }, 500);
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;
  let body;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const keys = Array.isArray(body && body.keys) ? body.keys : null;
  if (!keys || keys.length > 1000) {
    return json({ error: 'bad_request' }, 400);
  }
  const permConfig = await getPermissionsConfig(db);
  const rules = permConfig.corrupted ? [] : permConfig.rules;
  const wanted = [];
  for (const raw of keys) {
    if (typeof raw !== 'string') continue;
    const key = validateUserPath(raw, false);
    if (!key || key.startsWith('_$flaredrive$/')
        || hasFolderMarkerSegment(key)) continue;
    if (!canWritePath(key, gate, rules)) continue;
    wanted.push(key);
  }
  const existing = {};
  let next = 0;
  const worker = async () => {
    while (next < wanted.length) {
      const key = wanted[next++];
      try {
        await clearPendingFileDeleteForUpload(db, bucket, key);
        const head = await bucket.head(key);
        if (head) existing[key] = head.size;
      } catch { /* treat as absent; upload gate still applies */ }
    }
  };
  await Promise.all(Array.from(
    { length: Math.min(16, wanted.length || 1) }, worker));
  return json({ existing });
}

export async function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return json({ error: 'method_not_allowed' }, 405);
}
