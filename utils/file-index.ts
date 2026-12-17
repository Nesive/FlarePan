// File index codes (2026-12-17): every file/folder gets a short,
// stable index code so download links survive renames and moves.
//
// Code format: 8 chars, e.g. "f7k3m9xq" / "d7k3m9xq".
//   - char 1: kind prefix, f = file, d = directory (the meaningful
//     part; a date/sequence code was rejected: it leaks upload time
//     and is trivially enumerable).
//   - chars 2-8: 7 random symbols from Sink's 31-symbol alphabet
//     (no confusing 0/1/l/o), 31^7 ~= 27.5 billion combinations, so
//     codes are unguessable and collisions are retried on insert.
// The code doubles as the Sink short-link slug, and the short link
// points at the stable long link /f/<code>, never at a raw path, so
// renaming/moving the object changes nothing in Sink.
//
// Tables (migration 0008, also created lazily):
//   file_index(code PK, key UNIQUE, kind, short_slug, created_at,
//              updated_at)   -- key = R2 key, folders end with "/"
//   path_alias(old_key PK, code, created_at)
//     -- every previous key of an indexed object, so pre-index long
//        links (/raw/<old path>) and old Sink links pointing at them
//        keep working after a rename: /raw/ falls back to the alias
//        table when the object itself is gone.
// short_slug is normally the code itself; it only differs when Sink
// already holds the code for a different target (manual link), in
// which case a suffixed slug is recorded instead of failing.

const INDEX_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const INDEX_CODE_RE = /^[fd][23456789abcdefghjkmnpqrstuvwxyz]{7}$/;

let indexTablesReady = false;
export async function ensureIndexTables(db) {
  if (!db || indexTablesReady) return;
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS file_index ('
      + 'code TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, '
      + 'kind TEXT NOT NULL, short_slug TEXT, '
      + 'created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS path_alias ('
      + 'old_key TEXT PRIMARY KEY, code TEXT NOT NULL, '
      + 'created_at INTEGER NOT NULL)'
    ),
    db.prepare(
      'CREATE INDEX IF NOT EXISTS path_alias_code_idx '
      + 'ON path_alias (code)'
    ),
  ]);
  indexTablesReady = true;
}

function randomIndexCode(kind) {
  const prefix = kind === 'folder' ? 'd' : 'f';
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let code = prefix;
  for (const byte of bytes) {
    // Rejection sampling: 248 = 31*8 keeps the distribution uniform.
    if (byte >= 248) continue;
    code += INDEX_ALPHABET[byte % INDEX_ALPHABET.length];
    if (code.length >= 8) break;
  }
  return code;
}

function rowToEntry(row) {
  if (!row) return null;
  return {
    code: row.code,
    key: row.key,
    kind: row.kind,
    shortSlug: row.short_slug || null,
  };
}

// Returns the index entry for a key, creating it (with a fresh code)
// when missing. kind: 'file' | 'folder' (folder keys end with "/").
// Returns null only when the DB is unavailable; callers degrade to
// the old path-based behaviour in that case.
export async function ensureIndexEntry(db, key, kind) {
  if (!db || !key) return null;
  try {
    await ensureIndexTables(db);
    const existing = await db
      .prepare('SELECT code, key, kind, short_slug FROM file_index '
        + 'WHERE key = ?')
      .bind(key)
      .first();
    if (existing) return rowToEntry(existing);
    const now = Math.floor(Date.now() / 1000);
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = randomIndexCode(kind);
      try {
        const res = await db
          .prepare('INSERT INTO file_index '
            + '(code, key, kind, short_slug, created_at, updated_at) '
            + 'VALUES (?, ?, ?, NULL, ?, ?)')
          .bind(code, key, kind, now, now)
          .run();
        if (res.success) {
          return { code, key, kind, shortSlug: null };
        }
      } catch {
        // Code collision (or a concurrent insert of the same key):
        // re-read by key first, then retry with a fresh code.
        const again = await db
          .prepare('SELECT code, key, kind, short_slug FROM file_index '
            + 'WHERE key = ?')
          .bind(key)
          .first();
        if (again) return rowToEntry(again);
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function getIndexByCode(db, code) {
  if (!db || !INDEX_CODE_RE.test(code || '')) return null;
  try {
    await ensureIndexTables(db);
    const row = await db
      .prepare('SELECT code, key, kind, short_slug FROM file_index '
        + 'WHERE code = ?')
      .bind(code)
      .first();
    return rowToEntry(row);
  } catch {
    return null;
  }
}

export async function getIndexByKey(db, key) {
  if (!db || !key) return null;
  try {
    await ensureIndexTables(db);
    const row = await db
      .prepare('SELECT code, key, kind, short_slug FROM file_index '
        + 'WHERE key = ?')
      .bind(key)
      .first();
    return rowToEntry(row);
  } catch {
    return null;
  }
}

// Resolves a previous key to its current index entry, or null.
export async function resolveAlias(db, oldKey) {
  if (!db || !oldKey) return null;
  try {
    await ensureIndexTables(db);
    const row = await db
      .prepare('SELECT code FROM path_alias WHERE old_key = ?')
      .bind(oldKey)
      .first();
    if (!row) return null;
    return getIndexByCode(db, row.code);
  } catch {
    return null;
  }
}

// Records that the object at oldKey now lives at newKey: the index
// entry follows the object (same code, same short link) and oldKey
// becomes an alias. When the object was never indexed, an entry is
// created for it first so even its first rename keeps old links
// alive. Best-effort: rename itself must never fail on index upkeep.
export async function moveIndexEntry(db, oldKey, newKey, kind) {
  if (!db || !oldKey || !newKey || oldKey === newKey) return null;
  try {
    const entry = await ensureIndexEntry(db, oldKey, kind);
    if (!entry) return null;
    const now = Math.floor(Date.now() / 1000);
    await db.batch([
      // A stale entry at the destination (overwritten object) gives
      // up its key; its code/aliases then resolve to nothing rather
      // than to the wrong file.
      db.prepare('DELETE FROM file_index WHERE key = ? AND code != ?')
        .bind(newKey, entry.code),
      db.prepare('UPDATE file_index SET key = ?, updated_at = ? '
        + 'WHERE code = ?')
        .bind(newKey, now, entry.code),
      db.prepare('INSERT INTO path_alias (old_key, code, created_at) '
        + 'VALUES (?, ?, ?) ON CONFLICT(old_key) DO UPDATE SET '
        + 'code = excluded.code')
        .bind(oldKey, entry.code, now),
      // The new key is a live path again, not an alias of anything.
      db.prepare('DELETE FROM path_alias WHERE old_key = ?')
        .bind(newKey),
    ]);
    return { ...entry, key: newKey };
  } catch {
    return null;
  }
}

// Folder rename/move: the folder entry follows, and every indexed
// object under the old prefix follows too, each leaving an alias so
// old per-file links keep working. Unindexed objects under the
// prefix get entries created for their OLD key first (bounded), so
// their pre-rename links survive as aliases as well.
export async function moveIndexPrefix(db, oldPrefix, newPrefix,
  oldKeys) {
  if (!db || !oldPrefix || !newPrefix || oldPrefix === newPrefix) {
    return;
  }
  try {
    await moveIndexEntry(db, oldPrefix, newPrefix, 'folder');
    const keys = (oldKeys || [])
      .filter((k) => typeof k === 'string'
        && k.startsWith(oldPrefix)
        && !k.endsWith('/_$folder$'))
      .slice(0, 500);
    for (const oldKey of keys) {
      const newKey = newPrefix + oldKey.slice(oldPrefix.length);
      await moveIndexEntry(db, oldKey, newKey, 'file');
    }
  } catch { /* best-effort, see moveIndexEntry */ }
}

// Deleting an object retires its code and aliases: links to a
// deleted file must 404, never silently land on a later file that
// reuses the path. A re-upload at the same path gets a fresh code.
export async function removeIndexEntry(db, key) {
  if (!db || !key) return;
  try {
    await ensureIndexTables(db);
    const entry = await getIndexByKey(db, key);
    if (!entry) return;
    await db.batch([
      db.prepare('DELETE FROM path_alias WHERE code = ?')
        .bind(entry.code),
      db.prepare('DELETE FROM file_index WHERE code = ?')
        .bind(entry.code),
    ]);
  } catch { /* best-effort */ }
}

export async function removeIndexPrefix(db, prefix) {
  if (!db || !prefix) return;
  try {
    await ensureIndexTables(db);
    const res = await db
      .prepare('SELECT code FROM file_index WHERE key = ? '
        + 'OR key LIKE ?')
      .bind(prefix, `${prefix}%`)
      .all();
    const stmts = [];
    for (const row of res.results || []) {
      stmts.push(
        db.prepare('DELETE FROM path_alias WHERE code = ?')
          .bind(row.code));
      stmts.push(
        db.prepare('DELETE FROM file_index WHERE code = ?')
          .bind(row.code));
    }
    if (stmts.length) await db.batch(stmts);
  } catch { /* best-effort */ }
}

export async function setIndexShortSlug(db, code, slug) {
  if (!db || !code || !slug) return;
  try {
    await ensureIndexTables(db);
    await db
      .prepare('UPDATE file_index SET short_slug = ? WHERE code = ?')
      .bind(slug, code)
      .run();
  } catch { /* best-effort */ }
}
