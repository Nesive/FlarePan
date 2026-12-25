// Permission-rule management (cookie-session admin only).
// GET    /api/admin/permissions -> { rules, corrupted, users,
//          protected, audit }
// GET    /api/admin/permissions?preview=<user> -> { user, isAdmin,
//          tree, truncated }  (read-only "view as this account"
//          folder tree; never touches the caller's session)
// POST   /api/admin/permissions { user, prefix, access } (upsert)
// POST   /api/admin/permissions { user, prefixes: [...], access }
//          (batch add: existing rules are skipped, every item is
//          reported back as added | skipped | invalid)
// DELETE /api/admin/permissions { user, prefix }
//
// Prefix rules match the protected-list rules (normalized, trailing
// slash, no _$flaredrive$/ prefix, no "." / ".." segments). Access is
// read | write | none. Longest-prefix matching is done by
// utils/read-auth.ts at read/write time; the preview below reuses the
// exact same canReadPath / canTraversePath / canWritePath checks as
// the real listing endpoint, so what the admin sees is what the
// account would see after logging in.
//
// Every mutation appends a row to permission_audit (who / when /
// what) for the admin UI's change history. The table is created
// lazily (same pattern as pending_deletes) and also shipped as
// migration 0012 for fresh installs.

import {
  canReadPath,
  canTraversePath,
  canWritePath,
  getAccountsConfig,
  getAdminAccount,
  getPermissionsConfig,
  getProtectionConfig,
  isProtectedPath,
  publicAccountUser,
  putPermissionsConfig,
  requireAdminCookie,
  USERNAME_RE,
  validatePrefix,
} from '@/utils/read-auth';
import { hasFolderMarkerSegment } from '@/utils/folder-marker';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function ensureAuditTable(db) {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS permission_audit (' +
        'id INTEGER PRIMARY KEY AUTOINCREMENT, ' +
        'ts INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, ' +
        'user TEXT NOT NULL, prefix TEXT NOT NULL, detail TEXT)'
    )
    .run();
}

async function writeAudit(db, actor, action, user, prefix, detail) {
  try {
    await ensureAuditTable(db);
    await db
      .prepare(
        'INSERT INTO permission_audit (ts, actor, action, user, prefix, detail) ' +
          'VALUES (?, ?, ?, ?, ?, ?)'
      )
      .bind(Date.now(), actor, action, user, prefix, detail || '')
      .run();
    await db
      .prepare(
        'DELETE FROM permission_audit WHERE id NOT IN ' +
          '(SELECT id FROM permission_audit ORDER BY id DESC LIMIT 500)'
      )
      .run();
  } catch {
    // Audit must never block the permission change itself.
  }
}

async function readAudit(db) {
  try {
    await ensureAuditTable(db);
    const res = await db
      .prepare(
        'SELECT ts, actor, action, user, prefix, detail ' +
          'FROM permission_audit ORDER BY id DESC LIMIT 50'
      )
      .all();
    return (res.results || []).map((r) => ({
      ts: r.ts,
      actor: r.actor,
      action: r.action,
      user: r.user,
      prefix: r.prefix,
      detail: r.detail || '',
    }));
  } catch {
    return [];
  }
}

async function previewIdentity(env, db, user) {
  const accounts = await getAccountsConfig(db);
  const row = accounts.users.find((u) => u.user === user);
  if (row) {
    return {
      user: row.user,
      isAdmin: row.role === 'admin',
      enabled: row.enabled,
      davEnabled: row.davEnabled,
      prefixes: [],
    };
  }
  const admin = getAdminAccount(env);
  if (admin && admin.user === user) {
    return {
      user: admin.user,
      isAdmin: true,
      enabled: true,
      davEnabled: true,
      prefixes: [],
    };
  }
  return null;
}

function folderAccessLabel(prefix, identity, protectedList, rules) {
  if (identity.isAdmin) return 'admin';
  if (canWritePath(prefix, identity, rules)) return 'write';
  if (!isProtectedPath(prefix, protectedList)) return 'public';
  if (canReadPath(prefix, identity, protectedList, rules)) return 'read';
  return 'traverse';
}

async function buildPreviewTree(bucket, identity, protectedList, rules) {
  const MAX_NODES = 400;
  const MAX_DEPTH = 8;
  let nodeCount = 0;
  let truncated = false;

  async function listChildren(prefix) {
    const folders = [];
    let cursor;
    do {
      const page = await bucket.list({
        prefix,
        delimiter: '/',
        limit: 1000,
        ...(cursor ? { cursor } : {}),
      });
      for (const f of page.delimitedPrefixes || []) folders.push(f);
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    return folders.filter(
      (f) =>
        f !== '_$flaredrive$/' &&
        !hasFolderMarkerSegment(f) &&
        !f.startsWith('_$transcoded$/') &&
        !f.startsWith('_$transcode-jobs$/') &&
        (!isProtectedPath(f, protectedList) ||
          canReadPath(f, identity, protectedList, rules) ||
          canTraversePath(f, identity, protectedList, rules))
    );
  }

  async function walk(prefix, depth) {
    if (depth > MAX_DEPTH) {
      truncated = true;
      return [];
    }
    const children = await listChildren(prefix);
    const nodes = [];
    for (const child of children) {
      if (nodeCount >= MAX_NODES) {
        truncated = true;
        break;
      }
      nodeCount++;
      nodes.push({
        prefix: child,
        access: folderAccessLabel(child, identity, protectedList, rules),
        children: [],
      });
    }
    for (let i = 0; i < nodes.length; i += 8) {
      const batch = nodes.slice(i, i + 8);
      await Promise.all(
        batch.map(async (node) => {
          node.children = await walk(node.prefix, depth + 1);
        })
      );
    }
    return nodes;
  }

  const tree = await walk('', 0);
  return { tree, truncated };
}

export async function onRequestGet(context) {
  const db = context.env['DB'] || null;
  if (!db) return json({ error: 'no_db' }, 500);
  const gate = await requireAdminCookie(context, db);
  if (gate instanceof Response) return gate;

  const url = new URL(context.request.url);
  const previewUser = url.searchParams.get('preview');
  if (previewUser) {
    if (!USERNAME_RE.test(previewUser)) {
      return json({ error: 'invalid_user' }, 400);
    }
    const bucket = context.env['BUCKET'] || null;
    if (!bucket) return json({ error: 'no_bucket' }, 500);
    const [identity, protection, permConfig] = await Promise.all([
      previewIdentity(context.env, db, previewUser),
      getProtectionConfig(db),
      getPermissionsConfig(db),
    ]);
    if (!identity) return json({ error: 'user_not_found' }, 404);
    if (protection.corrupted) {
      return json({ error: 'protection_config_corrupt' }, 500);
    }
    const rules = permConfig.corrupted ? [] : permConfig.rules;
    const { tree, truncated } = await buildPreviewTree(
      bucket,
      identity,
      protection.protected,
      rules
    );
    return json({
      user: identity.user,
      isAdmin: identity.isAdmin,
      enabled: identity.enabled,
      tree,
      truncated,
    });
  }

  const [config, accounts, protection, audit] = await Promise.all([
    getPermissionsConfig(db),
    getAccountsConfig(db),
    getProtectionConfig(db),
    readAudit(db),
  ]);
  return json({
    rules: config.rules,
    corrupted: config.corrupted,
    users: accounts.users.map(publicAccountUser),
    protected: protection.corrupted ? [] : protection.protected,
    audit,
  });
}

export async function onRequestPost(context) {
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
  if (typeof body.user !== 'string' || !USERNAME_RE.test(body.user)) {
    return json({ error: 'invalid_user' }, 400);
  }
  if (
    body.access !== 'read' &&
    body.access !== 'write' &&
    body.access !== 'none'
  ) {
    return json({ error: 'invalid_access' }, 400);
  }
  const config = await getPermissionsConfig(db);
  const rules = config.corrupted ? [] : config.rules;

  if (Array.isArray(body.prefixes)) {
    if (!body.prefixes.length || body.prefixes.length > 200) {
      return json({ error: 'invalid_prefixes' }, 400);
    }
    const results = [];
    const seen = new Set();
    for (const raw of body.prefixes) {
      const prefix = validatePrefix(raw);
      if (prefix === null) {
        results.push({ prefix: String(raw), status: 'invalid' });
        continue;
      }
      if (seen.has(prefix)) {
        results.push({ prefix, status: 'skipped', reason: 'duplicate' });
        continue;
      }
      seen.add(prefix);
      const existing = rules.find(
        (r) => r.user === body.user && r.prefix === prefix
      );
      if (existing) {
        results.push({
          prefix,
          status: 'skipped',
          reason: 'exists',
          access: existing.access,
        });
        continue;
      }
      rules.push({ user: body.user, prefix, access: body.access });
      results.push({ prefix, status: 'added', access: body.access });
    }
    const added = results.filter((r) => r.status === 'added');
    if (added.length) {
      await putPermissionsConfig(db, rules);
      for (const r of added) {
        await writeAudit(db, gate.user, 'add', body.user, r.prefix, body.access);
      }
    }
    return json({ ok: true, results });
  }

  const prefix = validatePrefix(body.prefix);
  if (prefix === null) {
    return json({ error: 'invalid_prefix' }, 400);
  }
  const rule = { user: body.user, prefix, access: body.access };
  const idx = rules.findIndex(
    (r) => r.user === rule.user && r.prefix === rule.prefix
  );
  const before = idx >= 0 ? rules[idx].access : null;
  if (idx >= 0) rules[idx] = rule;
  else rules.push(rule);
  await putPermissionsConfig(db, rules);
  await writeAudit(
    db,
    gate.user,
    before === null ? 'add' : 'change',
    rule.user,
    rule.prefix,
    before === null ? rule.access : before + '->' + rule.access
  );
  return json({ ok: true, rule });
}

export async function onRequestDelete(context) {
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
  if (typeof body.user !== 'string' || !USERNAME_RE.test(body.user)) {
    return json({ error: 'invalid_user' }, 400);
  }
  const prefix = validatePrefix(body.prefix);
  if (prefix === null) {
    return json({ error: 'invalid_prefix' }, 400);
  }
  const config = await getPermissionsConfig(db);
  if (config.corrupted) {
    return json({ error: 'permissions_config_corrupt' }, 500);
  }
  const idx = config.rules.findIndex(
    (r) => r.user === body.user && r.prefix === prefix
  );
  if (idx < 0) return json({ error: 'rule_not_found' }, 404);
  const removed = config.rules[idx];
  config.rules.splice(idx, 1);
  await putPermissionsConfig(db, config.rules);
  await writeAudit(db, gate.user, 'delete', body.user, prefix, removed.access);
  return json({ ok: true, user: body.user, prefix });
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  if (context.request.method === 'POST') return onRequestPost(context);
  if (context.request.method === 'DELETE') return onRequestDelete(context);
  return json({ error: 'method_not_allowed' }, 405);
}
