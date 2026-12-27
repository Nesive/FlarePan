// Admin file upload (cookie-session only, never Basic).
// POST /api/admin/files/upload, multipart form:
//   file: the file to store
//   path: target folder ("" = bucket root)
//   overwrite: "1" only for explicit overwrite callers; by default an
//     existing same-path file is refused with 409 already_exists
//     (duplicate uploads are skipped, never silently overwritten).
// -> { key, size }
//
// The caller needs write access to the destination key (admins always
// have it). Folder markers follow the existing convention: an empty
// object at "<folder>/_$folder$".

import { parseBucketPath } from '@/utils/bucket';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';
import { resolveUploadContentType } from '@/utils/media-types';
import {
  checkUpload,
  recordUpload,
  removeLedgerRow,
  sweepExpired,
} from '@/utils/upload-limits';
import {
  canWritePath,
  getPermissionsConfig,
  requireAdminCookie,
  validateUserPath,
} from '@/utils/read-auth';
import { ensureIndexEntry } from '@/utils/file-index';
import { clearPendingFileDeleteForUpload } from '@/utils/pending-delete';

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
  let form;
  try {
    form = await context.request.formData();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const file = form.get('file');
  const rawPath = form.get('path');
  if (!file || typeof file.arrayBuffer !== 'function' || !file.name) {
    return json({ error: 'missing_file' }, 400);
  }
  const folder =
    rawPath === null || rawPath === undefined
      ? ''
      : validateUserPath(String(rawPath), true);
  if (folder === null) {
    return json({ error: 'invalid_path' }, 400);
  }
  const name = file.name;
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    name.includes('/') ||
    name.includes('\\')
  ) {
    return json({ error: 'invalid_filename' }, 400);
  }
  const key = folder ? `${folder}/${name}` : name;
  if (key.startsWith('_$flaredrive$/')) {
    return json({ error: 'invalid_path' }, 400);
  }
  // "_$folder$" is a reserved segment: no file may be named that,
  // and nothing may be stored under a marker path.
  if (hasFolderMarkerSegment(key)) {
    return json({ error: 'invalid_path' }, 400);
  }
  const permConfig = await getPermissionsConfig(db);
  const rules = permConfig.corrupted ? [] : permConfig.rules;
  if (!canWritePath(key, gate, rules)) {
    return json({ error: 'forbidden' }, 403);
  }
  // Record whether an object already exists at this key before the PUT:
  // rollback and cleanup must never delete a pre-existing file, only
  // residue left by this upload attempt.
  await clearPendingFileDeleteForUpload(db, bucket, key);
  let existedBefore;
  let existingSize = null;
  try {
    const head = await bucket.head(key);
    existedBefore = head !== null;
    existingSize = head ? head.size : null;
  } catch {
    return json({ error: 'upload_failed' }, 500);
  }
  if (existedBefore && String(form.get('overwrite') || '') !== '1') {
    return json(
      { error: 'already_exists', key, existingSize }, 409);
  }
  const data = await file.arrayBuffer();
  const identity = 'admin:' + (gate.user || 'unknown');
  const denied = await checkUpload(
    db, key, data.byteLength, identity, Date.now());
  if (denied) {
    return json({ error: denied.code, key, existedBefore }, denied.status);
  }
  try {
    await bucket.put(key, data, {
      // file.type is empty when the browser could not guess it; fall
      // back to the extension so the object is not stored as
      // application/octet-stream (same rule as the other write paths).
      httpMetadata: {
        contentType: resolveUploadContentType(file.type, key),
      },
    });
    await recordUpload(db, key, data.byteLength, identity, Date.now());
    // Index code assigned at upload; an overwrite keeps its code.
    await ensureIndexEntry(db, key, 'file');
    await sweepExpired(db, bucket, Date.now(), 50);
  } catch {
    // PUT, record, or sweep failed: roll back only residue from this
    // attempt. A pre-existing file is left untouched (its object and
    // ledger row stay as they were).
    if (!existedBefore) {
      try {
        await bucket.delete(key);
      } catch {
        // Best effort: the error below is reported regardless.
      }
      try {
        await removeLedgerRow(db, key);
      } catch {
        // Best effort.
      }
    }
    return json({ error: 'upload_failed', key, existedBefore }, 500);
  }
  return json({ key, size: data.byteLength, existedBefore });
}

export async function onRequest(context) {
  if (context.request.method === 'POST') return onRequestPost(context);
  return json({ error: 'method_not_allowed' }, 405);
}
