// Read-side folder protection + multi-account auth for FlarePan.
//
// Credential sources, in resolution order for one username:
//   1. The accounts table in D1 (see below) — only `enabled` rows count.
//   2. The legacy single admin from Pages secrets (fallback):
//        READ_ADMIN_USER  (default "admin" when unset)
//        READ_ADMIN_PASS_HASH (lowercase hex SHA-256 of the password)
//      No password, plaintext or hashed, ever lives in the repo.
//
// D1 configuration tables (DB binding; R2 holds files only):
//   accounts (user TEXT PRIMARY KEY, pass_hash TEXT (lowercase hex
//     sha256), role 'admin' | 'user', enabled 0/1, dav_enabled 0/1)
//   permission_rules (user, prefix, access 'read' | 'write' | 'none';
//     PRIMARY KEY (user, prefix))
//   protected_prefixes (prefix TEXT PRIMARY KEY)
//   settings (key TEXT PRIMARY KEY, value TEXT; key 'dav_enabled'
//     holds 'true' | 'false'; keys 'sink_base_url' / 'sink_site_token'
//     hold the admin-managed short-link configuration, see
//     getShortenSettings below)
//   shares (slug TEXT PRIMARY KEY, prefix, code_hash (SHA-256 hex
//     only, never the code itself), created_by, created_at,
//     expires_at NULL=permanent, enabled, failed_attempts,
//     locked_until; see migrations/0002_add_shares.sql)
// Full schema: migrations/0001_init.sql + 0002_add_shares.sql. Env secrets
// (READ_ADMIN_*,
// SESSION_SECRET) stay in Pages secrets and are never stored in D1.
//
// Fail-closed rules:
//   - Missing DB binding, or a failed D1 query, is treated like a
//     corrupt config: protection reads fail closed (500), accounts
//     are unusable (only the legacy env admin can authenticate),
//     permissions read as empty (non-admins see no protected path,
//     admins unaffected), DAV settings treated as enabled=true.
//     (Entry-level bad rows are dropped; a dropped row can never
//     authenticate because its hash cannot match, so dropping is
//     fail-closed for that row.)
//   - A DAV settings value other than 'true' | 'false' -> treated as
//     enabled=true, and the dav-settings management endpoint reports
//     corrupted=true (same reporting shape as the protection endpoint).
//
// Sessions: the existing fd_read_session cookie (HMAC over the username
// + expiry, SESSION_SECRET, 7-day TTL) is unchanged. The cookie carries
// only the username; role / davEnabled are re-resolved from the
// accounts table (or the env admin) on every verification, so admin
// edits take effect without re-login.
//
// Management endpoints accept ONLY cookie sessions, never Basic Auth,
// so a DAV client cannot rewrite configuration. Admin endpoints
// answer 401 when unauthenticated and 403 when authenticated but not
// an admin.

const COOKIE_NAME = 'fd_read_session';
const SESSION_TTL_SECONDS = 7 * 24 * 3600;
const MAX_PROTECTED_ENTRIES = 100;
const MAX_PREFIX_LENGTH = 200;
export const USERNAME_RE = /^[A-Za-z0-9_.-]{1,64}$/;

function normalizePrefix(prefix) {
  if (typeof prefix !== 'string') return '';
  let p = prefix.replace(/^\/+/, '');
  if (!p) return '';
  if (!p.endsWith('/')) p += '/';
  return p;
}

function prefixMatches(path, prefix) {
  // path has no leading slash; prefix always ends with "/".
  if (!prefix) return false;
  return path === prefix.slice(0, -1) || path.startsWith(prefix);
}

// Validates one prefix with the same rules as the protected list:
// non-empty after normalization, no _$flaredrive$/ prefix, no "." / ".."
// segments, length cap. Returns the normalized prefix or null.
export function validatePrefix(prefix) {
  if (typeof prefix !== 'string' || prefix.length > MAX_PREFIX_LENGTH) {
    return null;
  }
  const cleaned = normalizePrefix(prefix);
  if (!cleaned) return null;
  if (cleaned.startsWith('_$flaredrive$/')) return null;
  const segments = cleaned.split('/').filter((s) => s !== '');
  if (segments.some((s) => s === '.' || s === '..')) return null;
  return cleaned;
}

// Validates a user-supplied path (folder or key, no leading slash) with
// the same segment rules. Returns the cleaned path or null. An empty
// string is allowed only when allowEmpty is set (root folder).
export function validateUserPath(path, allowEmpty) {
  if (typeof path !== 'string') return null;
  let p = path.replace(/^\/+/, '');
  if (!p) return allowEmpty ? '' : null;
  if (p.startsWith('_$flaredrive$/')) return null;
  const segments = p.split('/').filter((s) => s !== '');
  if (segments.length === 0) return allowEmpty ? '' : null;
  if (segments.some((s) => s === '.' || s === '..')) return null;
  return segments.join('/');
}

// The single legacy admin account, from Pages secrets only.
export function getAdminAccount(env) {
  const user = env['READ_ADMIN_USER'] || 'admin';
  const passHash = (env['READ_ADMIN_PASS_HASH'] || '').toLowerCase();
  if (!passHash) return null;
  return { user, passHash };
}

// Reads the protected list from D1. Empty table = no protection yet.
// A missing binding or a failed query = fail closed (callers answer
// 500 rather than leaking folders whose protection state is unknown);
// the management API can still overwrite it once the binding exists.
export async function getProtectionConfig(db) {
  if (!db) return { protected: [], corrupted: true };
  try {
    const res = await db
      .prepare('SELECT prefix FROM protected_prefixes ORDER BY prefix')
      .all();
    if (!res.success) return { protected: [], corrupted: true };
    const cleaned = [];
    for (const row of res.results || []) {
      const prefix = validatePrefix(row.prefix);
      if (prefix && !cleaned.includes(prefix)) cleaned.push(prefix);
    }
    return { protected: cleaned, corrupted: false };
  } catch {
    return { protected: [], corrupted: true };
  }
}

// Replaces the protected list in D1 (single batch = atomic). Callers
// pass a list already cleaned by validateProtectionList.
export async function putProtectionConfig(db, list) {
  if (!db) throw new Error('no_db');
  const stmts = [db.prepare('DELETE FROM protected_prefixes')];
  for (const prefix of list) {
    stmts.push(
      db
      .prepare('INSERT INTO protected_prefixes (prefix) VALUES (?)')
      .bind(prefix)
    );
  }
  await db.batch(stmts);
}

// Validates a protection list submitted by the admin UI. Returns the
// cleaned list, or null when invalid.
export function validateProtectionList(list) {
  if (!Array.isArray(list) || list.length > MAX_PROTECTED_ENTRIES) return null;
  const cleaned = [];
  for (const entry of list) {
    const prefix = validatePrefix(entry);
    if (prefix === null) return null;
    if (!cleaned.includes(prefix)) cleaned.push(prefix);
  }
  cleaned.sort();
  return cleaned;
}

export function isProtectedPath(path, protectedList) {
  const p = (path || '').replace(/^\/+/, '');
  if (!p) return false;
  return (protectedList || []).some((prefix) => prefixMatches(p, prefix));
}

function cleanAccountRow(row) {
  if (!row || typeof row.user !== 'string' || !USERNAME_RE.test(row.user)) {
    return null;
  }
  const passHash = typeof row.passHash === 'string'
    ? row.passHash.toLowerCase()
    : '';
  if (!/^[0-9a-f]{64}$/.test(passHash)) return null;
  return {
    user: row.user,
    passHash,
    role: row.role === 'admin' ? 'admin' : 'user',
    enabled: typeof row.enabled === 'boolean' ? row.enabled : true,
    davEnabled: typeof row.davEnabled === 'boolean' ? row.davEnabled : false,
  };
}

// Reads the accounts table. Empty table = no library yet (the env
// admin fallback applies). A missing binding or a failed query =
// corrupted:true with an empty user list, so no table account can
// authenticate (the env admin fallback still applies).
export async function getAccountsConfig(db) {
  if (!db) return { users: [], corrupted: true, present: false };
  try {
    const res = await db
      .prepare(
        'SELECT user, pass_hash, role, enabled, dav_enabled FROM accounts ORDER BY user'
      )
      .all();
    if (!res.success) return { users: [], corrupted: true, present: true };
    const users = [];
    for (const row of res.results || []) {
      const cleaned = cleanAccountRow({
        user: row.user,
        passHash: row.pass_hash,
        role: row.role,
        enabled: !!row.enabled,
        davEnabled: !!row.dav_enabled,
      });
      if (cleaned && !users.some((u) => u.user === cleaned.user)) {
        users.push(cleaned);
      }
    }
    return { users, corrupted: false, present: true };
  } catch {
    return { users: [], corrupted: true, present: true };
  }
}

// Replaces the accounts table in D1 (single batch = atomic). Callers
// pass rows already cleaned (see cleanAccountRow) or freshly hashed.
export async function putAccountsConfig(db, users) {
  if (!db) throw new Error('no_db');
  const stmts = [db.prepare('DELETE FROM accounts')];
  for (const u of users) {
    stmts.push(
      db.prepare(
        'INSERT INTO accounts (user, pass_hash, role, enabled, dav_enabled) VALUES (?, ?, ?, ?, ?)'
      ).bind(u.user,
      u.passHash,
      u.role,
      u.enabled ? 1 : 0,
      u.davEnabled ? 1 : 0)
    );
  }
  await db.batch(stmts);
}

// Public view of an account row: never includes the password hash.
export function publicAccountUser(row) {
  return {
    user: row.user,
    role: row.role,
    enabled: row.enabled,
    davEnabled: row.davEnabled,
  };
}

export function countEnabledAdmins(users) {
  return users.filter((u) => u.role === 'admin' && u.enabled).length;
}

function cleanPermissionRule(row) {
  if (!row || typeof row.user !== 'string' || !USERNAME_RE.test(row.user)) {
    return null;
  }
  const prefix = validatePrefix(row.prefix);
  if (prefix === null) return null;
  if (row.access !== 'read'
  && row.access !== 'write'
  && row.access !== 'none') {
    return null;
  }
  return { user: row.user, prefix, access: row.access };
}

// Reads the permission rules. Empty table = no rules. A missing
// binding or a failed query = corrupted:true with empty rules (fail
// closed for non-admins on protected paths; admins unaffected).
export async function getPermissionsConfig(db) {
  if (!db) return { rules: [], corrupted: true };
  try {
    const res = await db
      .prepare('SELECT user, prefix, access FROM permission_rules ORDER BY user, prefix')
      .all();
    if (!res.success) return { rules: [], corrupted: true };
    const rules = [];
    for (const row of res.results || []) {
      const cleaned = cleanPermissionRule(row);
      if (
        cleaned &&
        !rules
        .some((r) => r.user === cleaned.user && r.prefix === cleaned.prefix)
      ) {
        rules.push(cleaned);
      }
    }
    return { rules, corrupted: false };
  } catch {
    return { rules: [], corrupted: true };
  }
}

// Replaces the permission rules in D1 (single batch = atomic). Callers
// pass rules already cleaned (see cleanPermissionRule).
export async function putPermissionsConfig(db, rules) {
  if (!db) throw new Error('no_db');
  const stmts = [db.prepare('DELETE FROM permission_rules')];
  for (const r of rules) {
    stmts.push(
      db.prepare(
        'INSERT INTO permission_rules (user, prefix, access) VALUES (?, ?, ?)'
      ).bind(r.user, r.prefix, r.access)
    );
  }
  await db.batch(stmts);
}

// Reads the DAV on/off switch. No row = enabled. A value other than
// 'true' | 'false' = treated as enabled, with corrupted:true reported
// so the management endpoint can surface (and repair) it. A missing
// binding or a failed query = enabled:true with corrupted:true.
export async function getDavSettings(db) {
  if (!db) return { enabled: true, corrupted: true };
  try {
    const row = await db
      .prepare('SELECT value FROM settings WHERE key = \'dav_enabled\'')
      .first();
    if (!row) return { enabled: true, corrupted: false };
    if (row.value === 'true') return { enabled: true, corrupted: false };
    if (row.value === 'false') return { enabled: false, corrupted: false };
    return { enabled: true, corrupted: true };
  } catch {
    return { enabled: true, corrupted: true };
  }
}

export async function putDavSettings(db, enabled) {
  if (!db) throw new Error('no_db');
  await db
    .prepare(
      'INSERT INTO settings (key, value) VALUES (\'dav_enabled\', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .bind(enabled ? 'true' : 'false')
    .run();
}

// Short-link service configuration (admin-managed, D1 settings table).
// No migration needed: the settings table already holds arbitrary
// key/value rows. Validation mirrors the shorten proxy's own rules: a
// base URL must be https, except loopback http (127.0.0.1/localhost)
// which exists only so the proxy can be verified against a local mock
// Sink; a token must be non-empty and whitespace-free after trimming
// (Sink itself only hash-compares the token and enforces no length,
// so this helper must not be stricter than Sink). A stored value that
// fails validation is reported as corrupted and treated as
// unconfigured, never used.
export function isValidShortenBaseUrl(value) {
  if (typeof value !== 'string'
  || value === ''
  || /\s/.test(value)) return false;
  try {
    const u = new URL(value);
    if (u.protocol === 'https:' && u.hostname) return true;
    if (
      u.protocol === 'http:' &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isValidShortenToken(value) {
  // Sink's own rule is the authority: its auth middleware only
  // SHA-256-compares the token and enforces no length at all (the
  // "at least 8 characters" figure is docs advice for choosing a
  // secret, not a server-side rule). So this helper only requires
  // a non-empty, whitespace-free value after trimming; pasted
  // leading/trailing whitespace is stripped by callers before
  // storing, never rejected.
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return trimmed !== '' && /^\S+$/.test(trimmed);
}

// Reads the admin short-link settings. No rows = unconfigured (not
// corrupted). A missing binding or a failed query = corrupted:true
// with empty values, so callers fall back to env config or report
// unconfigured rather than using unknown values. The returned token
// is for server-side use only; management endpoints must never
// serialize it (they return hasToken instead).
export async function getShortenSettings(db) {
  if (!db) {
    return { baseUrl: '',
    token: '',
    hasToken: false,
    configured: false,
    corrupted: true, enabled: true };
  }
  try {
    const res = await db
      .prepare(
        'SELECT key, value FROM settings WHERE key IN (\'sink_base_url\', \'sink_site_token\', \'shortlink_enabled\')'
      )
      .all();
    if (!res.success) {
      return { baseUrl: '',
      token: '',
      hasToken: false,
      configured: false,
      corrupted: true, enabled: true };
    }
    let baseUrl = '';
    let token = '';
    // The master switch defaults to enabled: only an exact '0' turns
    // short links off (older deployments have no such row at all).
    let enabled = true;
    for (const row of res.results || []) {
      if (row.key === 'sink_base_url'
        && typeof row.value === 'string') baseUrl = row
      .value;
      if (row.key === 'sink_site_token'
        && typeof row.value === 'string') token = row
      .value;
      if (row.key === 'shortlink_enabled'
        && typeof row.value === 'string') enabled = row.value !== '0';
    }
    const baseOk = baseUrl === '' || isValidShortenBaseUrl(baseUrl);
    const tokenOk = token === '' || isValidShortenToken(token);
    const corrupted = !baseOk || !tokenOk;
    const configured = !corrupted && baseUrl !== '' && token !== '';
    return { baseUrl,
    token,
    hasToken: tokenOk && token !== '',
    configured,
    corrupted,
    enabled };
  } catch {
    return { baseUrl: '',
    token: '',
    hasToken: false,
    configured: false,
    corrupted: true, enabled: true };
  }
}

export async function getMountConfig(db, providerId) {
  if (!db) return { ...parseMountConfigValue(null), corrupted: true };
  try {
    const row = await db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .bind(mountSettingsKey(providerId))
      .first();
    return parseMountConfigValue(row ? row.value : null);
  } catch {
    return { ...parseMountConfigValue(null), corrupted: true };
  }
}

// Partial update: undefined = preserve; "" for baseUrl = clear that
// row; a non-empty token overwrites. Callers validate before calling
// (the management endpoint validates baseUrl/token and never passes
// an empty token, which per spec preserves the stored token).
export async function putShortenSettings(db, patch) {
  if (!db) throw new Error('no_db');
  const stmts = [];
  if (patch.baseUrl !== undefined) {
    if (patch.baseUrl === '') {
      stmts
      .push(db.prepare('DELETE FROM settings WHERE key = \'sink_base_url\''));
    } else {
      stmts.push(
        db.prepare(
          'INSERT INTO settings (key, value) VALUES (\'sink_base_url\', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
        ).bind(patch.baseUrl)
      );
    }
  }
  if (patch.token !== undefined && patch.token !== '') {
    stmts.push(
      db.prepare(
        'INSERT INTO settings (key, value) VALUES (\'sink_site_token\', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      ).bind(patch.token)
    );
  }
  if (patch.enabled !== undefined) {
    stmts.push(
      db.prepare(
        'INSERT INTO settings (key, value) VALUES (\'shortlink_enabled\', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      ).bind(patch.enabled ? '1' : '0')
    );
  }
  if (stmts.length) await db.batch(stmts);
}

// Mount providers (third-party drives mounted read-only, e.g. Google Drive).
// Config lives in the D1 settings table (key `mount:<provider-id>`, JSON value).
// No migration needed: the settings table already holds arbitrary key/value rows.
// The Client Secret is server-side only; management endpoints must never serialize
// it (they return hasSecret instead). The public providers endpoint only returns
// the client_id + redirect_uri (public values the frontend needs to build the
// authorization URL).

export const MOUNT_PROVIDERS = [
  {
    id: 'google-drive',
    name: 'Google Drive',
    description: 'Google API (OAuth 2.0) 只读挂载。',
    comingSoon: false,
  },
  {
    id: 'onedrive',
    name: 'OneDrive',
    description: 'Microsoft Graph API (OAuth 2.0) 只读挂载。',
    comingSoon: true,
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    description: 'Dropbox API (OAuth 2.0) 只读挂载。',
    comingSoon: true,
  },
];

export const MOUNT_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

export function mountSettingsKey(providerId) {
  return 'mount:' + providerId;
}

export function isValidMountClientId(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  return v !== '' && /^\S+\.apps\.googleusercontent\.com$/.test(v);
}

export function isValidMountRedirectUri(value) {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (v === '' || /\s/.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !!u.hostname && v.endsWith('/');
  } catch {
    return false;
  }
}

// Reads one provider's config. No row = unconfigured (not corrupted).
// A stored value that fails validation is reported as corrupted and treated
// as unconfigured, never used. The returned secret is for server-side use
// only; management endpoints must never serialize it (they return hasSecret).
// Parses a stored mount-config settings value (null/undefined = no row).
// Exported so batch readers (admin overview) share the exact validation
// instead of duplicating it.
export function parseMountConfigValue(rawValue) {
  const empty = {
    enabled: false,
    clientId: '',
    clientSecret: '',
    redirectUri: '',
    scopes: [],
    hasSecret: false,
    configured: false,
    corrupted: false,
  };
  if (rawValue === null || rawValue === undefined) return empty;
  try {
    let cfg;
    try {
      cfg = JSON.parse(rawValue);
    } catch {
      return { ...empty, corrupted: true };
    }
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
      return { ...empty, corrupted: true };
    }
    const clientId = typeof cfg.client_id === 'string' ? cfg.client_id.trim() : '';
    const rawSecret = typeof cfg.client_secret === 'string' ? cfg.client_secret : '';
    const redirectUri = typeof cfg.redirect_uri === 'string' ? cfg.redirect_uri.trim() : '';
    const scopes = Array.isArray(cfg.scopes)
      ? cfg.scopes.filter((s) => typeof s === 'string')
      : [];
    const enabled = cfg.enabled === true;
    const idOk = clientId === '' || isValidMountClientId(clientId);
    const uriOk = redirectUri === '' || isValidMountRedirectUri(redirectUri);
    const corrupted = !idOk || !uriOk;
    const configured = !corrupted && clientId !== '' && rawSecret !== '';
    return {
      enabled,
      clientId: corrupted ? '' : clientId,
      clientSecret: corrupted ? '' : rawSecret,
      redirectUri: corrupted ? '' : redirectUri,
      scopes,
      hasSecret: rawSecret !== '',
      configured,
      corrupted,
    };
  } catch {
    return { ...empty, corrupted: true };
  }
}

// Partial update: undefined = preserve; '' for clientSecret = keep the stored
// secret (never clear it to empty). Reads the raw stored row directly (not via
// getMountConfig) so a kept secret survives even when the stored config is
// corrupted. Callers validate before calling.
export async function putMountConfig(db, providerId, patch) {
  if (!db) throw new Error('no_db');
  let stored = null;
  try {
    const row = await db
      .prepare('SELECT value FROM settings WHERE key = ?')
      .bind(mountSettingsKey(providerId))
      .first();
    if (row) {
      try {
        stored = JSON.parse(row.value);
      } catch {
        stored = null;
      }
    }
  } catch {
    stored = null;
  }
  const storedSecret =
    stored && typeof stored.client_secret === 'string' ? stored.client_secret : '';
  const storedClientId =
    stored && typeof stored.client_id === 'string' ? stored.client_id.trim() : '';
  const storedRedirectUri =
    stored && typeof stored.redirect_uri === 'string' ? stored.redirect_uri.trim() : '';
  const storedEnabled = stored ? stored.enabled === true : false;
  const next = {
    enabled: patch.enabled !== undefined ? !!patch.enabled : storedEnabled,
    client_id: patch.clientId !== undefined ? patch.clientId : storedClientId,
    client_secret:
      patch.clientSecret !== undefined && patch.clientSecret !== ''
        ? patch.clientSecret
        : storedSecret,
    redirect_uri: patch.redirectUri !== undefined ? patch.redirectUri : storedRedirectUri,
    scopes: [MOUNT_DRIVE_SCOPE],
  };
  await db
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    .bind(mountSettingsKey(providerId), JSON.stringify(next))
    .run();
  return next;
}

// All providers with their config status (admin view; never includes the secret).
export async function listMountProviders(db) {
  const cfgs = await Promise.all(
    MOUNT_PROVIDERS.map((p) => getMountConfig(db, p.id)));
  const out = [];
  MOUNT_PROVIDERS.forEach((p, i) => {
    const cfg = cfgs[i];
    out.push({
      id: p.id,
      name: p.name,
      description: p.description,
      comingSoon: p.comingSoon,
      enabled: cfg.enabled,
      configured: cfg.configured,
      corrupted: cfg.corrupted,
      hasSecret: cfg.hasSecret,
      clientId: cfg.clientId,
      redirectUri: cfg.redirectUri,
      scopes: cfg.scopes,
    });
  });
  return out;
}

// Public providers: only enabled + configured ones, with the public values
// the frontend needs to build the authorization URL (client_id + redirect_uri).
// The secret is never included.
export async function getPublicMountProviders(db) {
  const cfgs = await Promise.all(
    MOUNT_PROVIDERS.map((p) => getMountConfig(db, p.id)));
  const out = [];
  MOUNT_PROVIDERS.forEach((p, i) => {
    if (p.comingSoon) return;
    const cfg = cfgs[i];
    if (!cfg.enabled || !cfg.configured) return;
    out.push({
      id: p.id,
      name: p.name,
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
    });
  });
  return out;
}

// Share links for protected folders (extraction-code shares).
// Table: shares (slug, prefix, code_hash, created_by, created_at,
// expires_at NULL=permanent, enabled, failed_attempts, locked_until,
// code_plain, code_required; schema: migrations/0002 + 0011).
// Verification compares the SHA-256 digest (code_hash) in constant
// time. Since 0011 the plaintext code is ALSO stored (code_plain)
// purely so the authenticated admin UI can display/edit it — the
// owner's explicit product requirement for their own backend. It is
// returned only by the admin shares endpoint (cookie-session admin,
// fail-closed); public, share and stats endpoints never return it
// and it is never logged. Pre-0011 rows have code_plain NULL (the
// old code cannot be recovered from the digest). code_required = 0
// means the share opens without a code. The grant cookie is an HMAC
// over slug + expiry
// with SESSION_SECRET (same signing helper as the read session); the
// prefix itself is always re-resolved from the shares row, so
// revoking or expiring a share kills outstanding grant cookies
// immediately. When SESSION_SECRET is unset, no grant is ever issued
// or accepted (an empty-secret HMAC would be forgeable by anyone).
export const SHARE_COOKIE_NAME = 'fd_share_grant';
export const SHARE_GRANT_TTL_SECONDS = 24 * 3600;
export const SHARE_MAX_FAILED = 5;
export const SHARE_LOCK_SECONDS = 15 * 60;
const SHARE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';

export function randomShareSlug() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let slug = '';
  for (const b of bytes) slug += SHARE_ALPHABET[b % SHARE_ALPHABET.length];
  return slug;
}

export function generateShareCode() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const b of bytes) code += SHARE_ALPHABET[b % SHARE_ALPHABET.length];
  return code;
}

export function isValidShareCode(code) {
  return typeof code === 'string' && /^[A-Za-z0-9]{4,12}$/.test(code);
}

export function isValidShareSlug(slug) {
  return typeof slug === 'string'
  && /^[23456789abcdefghjkmnpqrstuvwxyz]{8}$/.test(slug);
}

function cleanShareRow(row) {
  if (!row || typeof row.slug !== 'string') return null;
  const prefix = validatePrefix(row.prefix);
  if (!prefix) return null;
  if (typeof row.code_hash !== 'string'
  || !/^[0-9a-f]{64}$/.test(row.code_hash)) {
    return null;
  }
  return {
    slug: row.slug,
    prefix,
    codeHash: row.code_hash,
    createdBy: typeof row.created_by === 'string' ? row.created_by : '',
    createdAt: Number(row.created_at) || 0,
    expiresAt: row.expires_at === null || row.expires_at === undefined
      ? null
      : Number(row.expires_at),
    enabled: !!row.enabled,
    codePlain: isValidShareCode(row.code_plain) ? row.code_plain : null,
    codeRequired: Number(row.code_required) !== 0,
    failedAttempts: Number(row.failed_attempts) || 0,
    lockedUntil: Number(row.locked_until) || 0,
  };
}

export async function getShareRow(db, slug) {
  if (!db || !isValidShareSlug(slug)) return null;
  try {
    const row = await db
      .prepare('SELECT * FROM shares WHERE slug = ?')
      .bind(slug)
      .first();
    return cleanShareRow(row);
  } catch {
    return null;
  }
}

// Admin view of a share row: includes the plaintext code for the
// admin UI (see the 0011 note above) but never the code hash. This
// shape must only ever be served behind requireAdminCookie.
export function publicShareRow(row) {
  return {
    slug: row.slug,
    prefix: row.prefix,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    enabled: row.enabled,
    lockedUntil: row.lockedUntil,
    code: row.codePlain,
    codeRequired: row.codeRequired,
  };
}

// Lazily adds the 0011 columns so a deploy landing before the
// migration still works (same pattern as ensureShortlinkTables).
let shareCodeColumnsReady = false;
export async function ensureShareCodeColumns(db) {
  if (!db || shareCodeColumnsReady) return;
  for (const sql of [
    'ALTER TABLE shares ADD COLUMN code_plain TEXT',
    'ALTER TABLE shares ADD COLUMN code_required INTEGER NOT NULL DEFAULT 1',
  ]) {
    try {
      await db.prepare(sql).run();
    } catch { /* column already exists */ }
  }
  shareCodeColumnsReady = true;
}

export async function listShares(db) {
  if (!db) return null;
  try {
    const res = await db
      .prepare('SELECT * FROM shares ORDER BY created_at DESC, slug ASC')
      .all();
    if (!res.success) return null;
    const shares = [];
    for (const row of res.results || []) {
      const cleaned = cleanShareRow(row);
      if (cleaned) shares.push(publicShareRow(cleaned));
    }
    return shares;
  } catch {
    return null;
  }
}

// Inserts a share row, retrying on slug collision. Returns the slug,
// or null when no free slug was found.
export async function createShareRow(db,
{ prefix, codeHash, codePlain, codeRequired, createdBy, expiresAt }) {
  if (!db) throw new Error('no_db');
  await ensureShareCodeColumns(db);
  const now = Math.floor(Date.now() / 1000);
  for (let attempt = 0; attempt < 10; attempt++) {
    const slug = randomShareSlug();
    try {
      const res = await db
        .prepare(
          'INSERT INTO shares (slug, prefix, code_hash, created_by, created_at, expires_at, enabled, failed_attempts, locked_until, code_plain, code_required) VALUES (?, ?, ?, ?, ?, ?, 1, 0, 0, ?, ?)'
        )
        .bind(slug, prefix, codeHash, createdBy || '', now, expiresAt,
          codeRequired === false ? null : (codePlain || null),
          codeRequired === false ? 0 : 1)
        .run();
      if (res.success) return slug;
    } catch {
      // Slug collision (or transient error): retry with a fresh slug.
    }
  }
  return null;
}

export async function deleteShareRow(db, slug) {
  if (!db) throw new Error('no_db');
  await db.prepare('DELETE FROM shares WHERE slug = ?').bind(slug).run();
}

// Share -> Sink short-code mappings (migration 0003). The mapping is
// best-effort by design: recording happens after a successful shorten
// and must never fail the shorten itself, and revoking a share must
// never fail because Sink cleanup failed. A missing table means a
// pre-0003 database, which by definition holds no mappings.
// target_kind (migration 0006) records whether the short link points
// at the plain share URL ('plain') or a with-code URL ('with_code');
// rows recorded before 0006 have NULL and are shown as unknown type.
export async function recordShareShortlink(db, slug, shortCode, targetKind) {
  if (!db) return false;
  const kind = typeof targetKind === 'string' ? targetKind : null;
  try {
    const res = await db
      .prepare(
        'INSERT OR IGNORE INTO share_shortlinks (short_code, slug, created_at, target_kind) VALUES (?, ?, ?, ?)'
      )
      .bind(shortCode, slug, Math.floor(Date.now() / 1000), kind)
      .run();
    return !!res.success;
  } catch (e) {
    // Pre-0006 database: no target_kind column yet. Retry without it
    // rather than dropping the mapping entirely.
    if (e && /no such column/i.test(e.message || '')) {
      try {
        const res = await db
          .prepare(
            'INSERT OR IGNORE INTO share_shortlinks (short_code, slug, created_at) VALUES (?, ?, ?)'
          )
          .bind(shortCode, slug, Math.floor(Date.now() / 1000))
          .run();
        return !!res.success;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export async function listShareShortlinks(db, slug) {
  if (!db) throw new Error('no_db');
  try {
    const res = await db
      .prepare(
        'SELECT short_code FROM share_shortlinks WHERE slug = ? ORDER BY created_at'
      )
      .bind(slug)
      .all();
    if (!res.success) return null;
    return (res.results || [])
      .map((r) => r.short_code)
      .filter((c) => typeof c === 'string');
  } catch (e) {
    if (e && /no such table/i.test(e.message || '')) return [];
    return null;
  }
}

export async function deleteShareShortlink(db, shortCode) {
  if (!db) return;
  try {
    await db
      .prepare('DELETE FROM share_shortlinks WHERE short_code = ?')
      .bind(shortCode)
      .run();
  } catch {
    // Best-effort: a stale mapping row is harmless (the share is gone,
    // and a later revoke of the same slug re-reads the same row).
  }
}

// Full short-link rows for one share, for the admin shares management
// view: short code, creation time and target kind (null = recorded
// before migration 0006, shown as unknown type). Returns null when the
// mapping cannot be read at all; an empty array when the share simply
// has no recorded short links (or the table predates 0003).
export async function listShareShortlinkRows(db, slug) {
  if (!db) throw new Error('no_db');
  try {
    const res = await db
      .prepare(
        'SELECT short_code, created_at, target_kind FROM share_shortlinks WHERE slug = ? ORDER BY created_at'
      )
      .bind(slug)
      .all();
    if (!res.success) return null;
    return (res.results || []).map((r) => ({
      shortCode: r.short_code,
      createdAt: Number(r.created_at) || 0,
      targetKind: typeof r.target_kind === 'string' ? r.target_kind : null,
    }));
  } catch (e) {
    if (e && /no such column/i.test(e.message || '')) {
      // Pre-0006 database: fall back to the kind-less shape.
      try {
        const res = await db
          .prepare(
            'SELECT short_code, created_at FROM share_shortlinks WHERE slug = ? ORDER BY created_at'
          )
          .bind(slug)
          .all();
        if (!res.success) return null;
        return (res.results || []).map((r) => ({
          shortCode: r.short_code,
          createdAt: Number(r.created_at) || 0,
          targetKind: null,
        }));
      } catch {
        return null;
      }
    }
    if (e && /no such table/i.test(e.message || '')) return [];
    return null;
  }
}

// One GROUP BY for the shares list enrich: slug -> recorded short-link
// count. Returns null on any failure, so the list omits counts rather
// than failing (a per-row query here would be an N+1).
export async function countShareShortlinks(db) {
  if (!db) return null;
  try {
    const res = await db
      .prepare(
        'SELECT slug, COUNT(*) AS c FROM share_shortlinks GROUP BY slug'
      )
      .all();
    if (!res.success) return null;
    const counts = {};
    for (const r of res.results || []) {
      if (typeof r.slug === 'string') counts[r.slug] = Number(r.c) || 0;
    }
    return counts;
  } catch {
    return null;
  }
}

export async function setShareEnabled(db, slug, enabled) {
  if (!db) throw new Error('no_db');
  await db
    .prepare('UPDATE shares SET enabled = ? WHERE slug = ?')
    .bind(enabled ? 1 : 0, slug)
    .run();
}

// Slugs of shares whose expiry has passed (expires_at NULL = permanent
// and never expires). Used by the purge-expired bulk action.
export async function listExpiredShareSlugs(db, now) {
  if (!db) throw new Error('no_db');
  try {
    const res = await db
      .prepare(
        'SELECT slug FROM shares WHERE expires_at IS NOT NULL AND expires_at <= ? ORDER BY expires_at'
      )
      .bind(now)
      .all();
    if (!res.success) return null;
    return (res.results || [])
      .map((r) => r.slug)
      .filter((s) => typeof s === 'string');
  } catch {
    return null;
  }
}

// Sink configuration shared by shorten and share-revoke cleanup: the
// admin-managed D1 settings win when fully configured, otherwise the
// deployment's Pages secrets. The token must never travel in plaintext
// to a non-local host, so plain http is accepted ONLY for loopback
// hosts (local mock Sink verification).
export async function resolveSinkConfig(context, db) {
  const adminShorten = await getShortenSettings(db);
  let base = '';
  let token = '';
  if (adminShorten.configured) {
    base = adminShorten.baseUrl.replace(/\/+$/, '');
    token = adminShorten.token;
  } else {
    base = (context.env['SINK_BASE_URL'] || '').replace(/\/+$/, '');
    token = context.env['SINK_SITE_TOKEN'] || '';
  }
  const isLoopback =
    base.startsWith('http://127.0.0.1') || base.startsWith('http://localhost');
  const usable = (base.startsWith('https://') || isLoopback) && token !== '';
  return { base, token, usable };
}


// --- Short-link risk reduction (migration 0007) ---------------------
// shortlink_cache: slug -> target/short_link for links Sink already
// confirmed. The slug is deterministic per target, so a repeat copy
// of the same target is served from D1 with ZERO Sink calls; only a
// first-time target calls Sink, and its success is written here.
// sink_delete_queue: Sink deletions that failed (share revoke, purge,
// single short-link delete, folder delete) are queued and retried
// opportunistically (shorten / health probe / admin shares) with
// exponential backoff capped at 1h, replacing manual sinkFailures
// cleanup. shortlink_probe: throttle state for the health probe.
// Tables are also created lazily (once per isolate) so a deploy that
// lands before the migration still works; migration 0007 is the
// canonical schema.
let shortlinkTablesReady = false;
export async function ensureShortlinkTables(db) {
  if (!db || shortlinkTablesReady) return;
  await db.batch([
    db.prepare(
      'CREATE TABLE IF NOT EXISTS shortlink_cache ('
      + 'slug TEXT PRIMARY KEY, target TEXT NOT NULL, '
      + 'short_link TEXT NOT NULL, created_at INTEGER NOT NULL, '
      + 'hits INTEGER NOT NULL DEFAULT 0)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS sink_delete_queue ('
      + 'short_code TEXT PRIMARY KEY, attempts INTEGER NOT NULL DEFAULT 0, '
      + 'next_retry_at INTEGER NOT NULL, last_error TEXT, '
      + 'created_at INTEGER NOT NULL)'
    ),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS shortlink_probe ('
      + 'id INTEGER PRIMARY KEY, last_at INTEGER NOT NULL, '
      + 'ok INTEGER NOT NULL, detail TEXT)'
    ),
  ]);
  shortlinkTablesReady = true;
}

export async function getCachedShortlink(db, slug, target) {
  if (!db) return null;
  try {
    await ensureShortlinkTables(db);
    const row = await db
      .prepare(
        'SELECT slug, target, short_link, hits FROM shortlink_cache '
        + 'WHERE slug = ?'
      )
      .bind(slug)
      .first();
    if (!row) return null;
    if (row.target !== target) {
      // Index-code links are origin-agnostic: the same /f/<code>
      // target copied via pan.nesive.com or pan.nesive.cn is the
      // same link, so a cache row from the sibling origin still hits.
      let sameIndexPath = false;
      try {
        const a = new URL(row.target);
        const b = new URL(target);
        sameIndexPath = a.pathname === b.pathname
          && /^\/f\/[fd][a-z0-9]{7}$/.test(a.pathname);
      } catch { /* not URLs: mismatch stands */ }
      if (!sameIndexPath) return null;
    }
    if (typeof row.short_link !== 'string'
        || !row.short_link.startsWith('https://')) return null;
    // Hit counter is the local evidence that repeats were served
    // without Sink; best-effort, never fails the copy.
    try {
      await db
        .prepare(
          'UPDATE shortlink_cache SET hits = hits + 1 WHERE slug = ?'
        )
        .bind(slug)
        .run();
    } catch { /* counter only */ }
    return { slug: row.slug, target: row.target,
      shortLink: row.short_link, hits: (Number(row.hits) || 0) + 1 };
  } catch {
    return null;
  }
}

export async function putCachedShortlink(db, slug, target, shortLink) {
  if (!db) return;
  try {
    await ensureShortlinkTables(db);
    await db
      .prepare(
        'INSERT INTO shortlink_cache '
        + '(slug, target, short_link, created_at, hits) '
        + 'VALUES (?, ?, ?, ?, 0) '
        + 'ON CONFLICT(slug) DO UPDATE SET target = excluded.target, '
        + 'short_link = excluded.short_link'
      )
      .bind(slug, target, shortLink, Math.floor(Date.now() / 1000))
      .run();
  } catch { /* cache is an optimization; Sink already confirmed */ }
}

export async function deleteCachedShortlink(db, slug) {
  if (!db) return;
  try {
    await ensureShortlinkTables(db);
    await db
      .prepare('DELETE FROM shortlink_cache WHERE slug = ?')
      .bind(slug)
      .run();
  } catch { /* best-effort */ }
}

export const SINK_BROWSER_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
  + 'AppleWebKit/537.36 (KHTML, like Gecko) '
  + 'Chrome/131.0.0.0 Safari/537.36';

// Deletes one Sink short link. { ok: true } when Sink confirms (or
// 404s: already gone, same end state), else { ok: false, status }.
export async function deleteSinkShortlink(context, db, shortCode) {
  const { base, token, usable } = await resolveSinkConfig(context, db);
  if (!usable) return { ok: false, status: 'sink_not_configured' };
  let res = null;
  try {
    res = await fetch(`${base}/api/link/delete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        // The Sink zone drops non-browser clients on API paths.
        'User-Agent': SINK_BROWSER_UA,
      },
      body: JSON.stringify({ slug: shortCode }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: 'sink_unreachable' };
  }
  if (res.ok || res.status === 404) return { ok: true, status: '' };
  return { ok: false, status: `sink_error_${res.status}` };
}

// Queues a failed Sink deletion for automatic retry and drops the
// local cache row immediately, so a revoked link is never handed out
// again from cache while Sink still holds it.
export async function enqueueSinkDelete(db, shortCode, lastError) {
  if (!db || !shortCode) return false;
  try {
    await ensureShortlinkTables(db);
    const now = Math.floor(Date.now() / 1000);
    await db.batch([
      db.prepare(
        'INSERT INTO sink_delete_queue '
        + '(short_code, attempts, next_retry_at, last_error, created_at) '
        + 'VALUES (?, 0, ?, ?, ?) '
        + 'ON CONFLICT(short_code) DO UPDATE SET '
        + 'last_error = excluded.last_error'
      ).bind(shortCode, now + 60, String(lastError || ''), now),
      db.prepare('DELETE FROM shortlink_cache WHERE slug = ?')
        .bind(shortCode),
      db.prepare('DELETE FROM share_shortlinks WHERE short_code = ?')
        .bind(shortCode),
    ]);
    return true;
  } catch {
    return false;
  }
}

// Retries due queue entries (bounded per call). Success removes the
// queue row, cache row and share mapping; failure backs off
// 60s * 2^attempts capped at 1h and stays queued (never dropped,
// never needs manual cleanup). Never throws.
export async function processSinkDeleteQueue(context, db, limit) {
  const out = { tried: 0, deleted: 0, pending: 0 };
  if (!db) return out;
  try {
    await ensureShortlinkTables(db);
    const now = Math.floor(Date.now() / 1000);
    const res = await db
      .prepare(
        'SELECT short_code, attempts FROM sink_delete_queue '
        + 'WHERE next_retry_at <= ? ORDER BY next_retry_at LIMIT ?'
      )
      .bind(now, Math.min(Math.max(limit || 5, 1), 20))
      .all();
    for (const row of res.results || []) {
      out.tried += 1;
      const r = await deleteSinkShortlink(context, db, row.short_code);
      if (r.ok) {
        out.deleted += 1;
        try {
          await db.batch([
            db.prepare(
              'DELETE FROM sink_delete_queue WHERE short_code = ?'
            ).bind(row.short_code),
            db.prepare('DELETE FROM shortlink_cache WHERE slug = ?')
              .bind(row.short_code),
            db.prepare(
              'DELETE FROM share_shortlinks WHERE short_code = ?'
            ).bind(row.short_code),
          ]);
        } catch { /* next retry sees Sink 404 and cleans up */ }
      } else {
        const attempts = (Number(row.attempts) || 0) + 1;
        const delay = Math.min(3600, 60 * (2 ** Math.min(attempts, 6)));
        try {
          await db
            .prepare(
              'UPDATE sink_delete_queue SET attempts = ?, '
              + 'next_retry_at = ?, last_error = ? '
              + 'WHERE short_code = ?'
            )
            .bind(attempts, now + delay, r.status, row.short_code)
            .run();
        } catch { /* stays due; retried next trigger */ }
      }
    }
    const cnt = await db
      .prepare('SELECT COUNT(*) AS c FROM sink_delete_queue')
      .first();
    out.pending = cnt ? Number(cnt.c) || 0 : 0;
  } catch { /* queue processing must never fail the caller */ }
  return out;
}

// Sets a new extraction code (custom or regenerated): digest for
// verification, plaintext for the admin UI, code required again,
// lockout cleared. The old code stops working immediately.
export async function regenerateShareCode(db, slug, codeHash, codePlain) {
  if (!db) throw new Error('no_db');
  await ensureShareCodeColumns(db);
  await db
    .prepare(
      'UPDATE shares SET code_hash = ?, code_plain = ?, code_required = 1, failed_attempts = 0, locked_until = 0 WHERE slug = ?'
    )
    .bind(codeHash, codePlain || null, slug)
    .run();
}

// Cancels the extraction code: the share opens without one. The old
// digest stays in place (never verifies while code_required = 0)
// and the plaintext is wiped.
export async function clearShareCode(db, slug) {
  if (!db) throw new Error('no_db');
  await ensureShareCodeColumns(db);
  await db
    .prepare(
      'UPDATE shares SET code_plain = NULL, code_required = 0, failed_attempts = 0, locked_until = 0 WHERE slug = ?'
    )
    .bind(slug)
    .run();
}

export async function recordShareFailure(db, row) {
  if (!db) throw new Error('no_db');
  const now = Math.floor(Date.now() / 1000);
  const failed = (row.failedAttempts || 0) + 1;
  if (failed >= SHARE_MAX_FAILED) {
    await db
      .prepare('UPDATE shares SET failed_attempts = ?, locked_until = ? WHERE slug = ?')
      .bind(failed, now + SHARE_LOCK_SECONDS, row.slug)
      .run();
  } else {
    await db
      .prepare('UPDATE shares SET failed_attempts = ? WHERE slug = ?')
      .bind(failed, row.slug)
      .run();
  }
}

export async function clearShareFailures(db, slug) {
  if (!db) throw new Error('no_db');
  await db
    .prepare('UPDATE shares SET failed_attempts = 0, locked_until = 0 WHERE slug = ?')
    .bind(slug)
    .run();
}

export async function createShareGrantValue(env, slug) {
  const secret = env['SESSION_SECRET'] || '';
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + SHARE_GRANT_TTL_SECONDS;
  const payload = `${slug}.${exp}`;
  const sig = await hmacHex(secret, payload);
  return `${payload}.${sig}`;
}

export function shareGrantCookieHeader(value) {
  return `${SHARE_COOKIE_NAME}=${value}; Path=/; Max-Age=${SHARE_GRANT_TTL_SECONDS}; HttpOnly; SameSite=Lax; Secure`;
}

function parseShareGrantCookie(request) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${SHARE_COOKIE_NAME}=`)) {
      return trimmed.slice(SHARE_COOKIE_NAME.length + 1);
    }
  }
  return null;
}

// Resolves the request's share-grant cookie to { slug, prefix }, or
// null. The cookie alone grants nothing: the shares row must exist,
// be enabled, and be unexpired, so revocation/expiry take effect
// immediately. A missing/empty SESSION_SECRET never verifies.
export async function verifyShareGrant(context, db) {
  try {
    const secret = context.env['SESSION_SECRET'] || '';
    if (!secret || !db) return null;
    const value = parseShareGrantCookie(context.request);
    if (!value) return null;
    const parts = value.split('.');
    if (parts.length !== 3) return null;
    const [slug, expStr, sig] = parts;
    const exp = parseInt(expStr, 10);
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
    const expected = await hmacHex(secret, `${slug}.${expStr}`);
    if (!timingSafeEqual(expected, sig)) return null;
    const row = await getShareRow(db, slug);
    if (!row || !row.enabled) return null;
    const now = Math.floor(Date.now() / 1000);
    if (row.expiresAt !== null && row.expiresAt <= now) return null;
    return { slug: row.slug, prefix: row.prefix,
      codeRequired: row.codeRequired };
  } catch {
    return null;
  }
}

// Whether a share grant covers a path (the grant prefix itself, or
// any path under it). Nested protection inside a shared subtree is
// covered: an explicit share wins over inner protected prefixes.
export function shareGrantCovers(grant, path) {
  if (!grant) return false;
  return prefixMatches((path || '').replace(/^\/+/, ''), grant.prefix);
}

// Longest-prefix rule for one user on one path, or null when no rule
// covers the path. Longest prefix wins; ties keep the first rule.
function longestRuleForUser(rules, user, path) {
  let best = null;
  for (const rule of rules || []) {
    if (rule.user !== user) continue;
    if (!prefixMatches(path, rule.prefix)) continue;
    if (!best || rule.prefix.length > best.prefix.length) best = rule;
  }
  return best;
}

// Read check. Unprotected paths are open to everyone. Admins read
// everything. Otherwise the longest matching rule for the caller
// decides: read/write allow, none or no rule denies. The legacy
// `prefixes` identity field is kept as a fallback only when no rule
// covers the path (old single-account callers pass no rules).
export function canReadPath(path, identity, protectedList, rules) {
  const p = (path || '').replace(/^\/+/, '');
  if (!isProtectedPath(p, protectedList)) return true;
  if (!identity) return false;
  if (identity.isAdmin) return true;
  const rule = longestRuleForUser(rules || [], identity.user, p);
  if (rule) return rule.access === 'read' || rule.access === 'write';
  return (identity.prefixes || []).some((prefix) => prefixMatches(p, prefix));
}

// Write check. Admins write everything. Otherwise only the longest
// matching rule with access "write" allows; read/none/no rule deny.
// (Unlike reads, there is no unprotected-path allowance here: DAV
// writes and admin file operations always need an identity with
// write access, matching the old "no anonymous writes" rule.)
export function canWritePath(path, identity, rules) {
  const p = (path || '').replace(/^\/+/, '');
  if (!identity) return false;
  if (identity.isAdmin) return true;
  const rule = longestRuleForUser(rules || [], identity.user, p);
  return !!rule && rule.access === 'write';
}

// Traverse check (listing / navigation only, never file content). A
// protected folder is traversable when the caller can read it
// directly, or holds a read/write rule covering any path under it.
// Without this, a user whose rule sits on a deep folder can never
// reach it: every ancestor is protected, canReadPath on the ancestor
// finds no rule, so the ancestor is hidden from listings and answers
// 403 on a direct PROPFIND/children call, and the user is stuck at
// the root. Traverse grants no content access: a file under a
// traversable folder still needs canReadPath (its own rule), and a
// 'none' rule never makes a folder traversable. The listing itself
// only ever shows readable or traversable children, so sibling
// protected folders stay hidden.
export function canTraversePath(path, identity, protectedList, rules) {
  const p = (path || '').replace(/^\/+/, '');
  if (!isProtectedPath(p, protectedList)) return true;
  if (!identity) return false;
  if (identity.isAdmin) return true;
  if (canReadPath(p, identity, protectedList, rules)) return true;
  const prefix = p.endsWith('/') ? p : p + '/';
  return (rules || []).some((rule) => {
    if (rule.user !== identity.user) return false;
    if (rule.access !== 'read' && rule.access !== 'write') return false;
    return rule.prefix.startsWith(prefix);
  });
}

// Whether listing `path` would hide protected entries from an
// unauthenticated caller. A direct-child folder of `path` is hidden
// when it equals a protected prefix: anonymous callers can neither
// read nor traverse it, so the listing silently drops it. When that
// happens the DAV handler answers 401 instead of a filtered 207, so
// challenge-response clients (iOS file managers, which send the first
// request without credentials and only retry after a 401) learn they
// must authenticate instead of silently showing only public folders.
// This only fires for unauthenticated callers; an authenticated user
// who simply lacks access to a sibling still gets the filtered 207.
// It also only fires when a protected prefix is a direct child of
// `path` — a purely public folder (no protected children) still lists
// anonymously. (A path that is itself protected already 401s via the
// access check, so it never reaches here.)
export function listingHidesProtected(path, protectedList) {
  const p = (path || '').replace(/^\/+/, '');
  const prefix = p ? p + '/' : '';
  return (protectedList || []).some((prot) => {
    if (!prot.startsWith(prefix)) return false;
    const rest = prot.slice(prefix.length);
    if (!rest.endsWith('/')) return false;
    const seg = rest.slice(0, -1);
    return seg.length > 0 && !seg.includes('/');
  });
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(message)
  );
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function base64urlEncode(text) {
  let binary = '';
  const bytes = new TextEncoder().encode(text);
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g,
  '-').replace(/\//g,
  '_').replace(/=+$/,
  '');
}

function base64urlDecode(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

// Password sessions keep the legacy 3-part value
// (user.exp.sig) and are never touched by Prism revocation.
// Prism-issued sessions carry a signed 4th meta segment
// ({a:'prism', sub, sid, iat}) so a backchannel logout_token can
// revoke exactly those sessions via prism_session_revocations:
// a sid row kills that Prism session, a NULL-sid row kills every
// Prism session for the sub issued at or before revoked_at_ms
// (a later re-login issues a fresh iat and works again).
export async function createSessionValue(env, user, meta) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  let payload = `${base64urlEncode(user)}.${exp}`;
  if (meta && meta.auth === 'prism') {
    payload += '.' + base64urlEncode(JSON.stringify({
      a: 'prism',
      sub: String(meta.sub || ''),
      sid: typeof meta.sid === 'string' ? meta.sid : '',
      iat: Date.now(),
    }));
  }
  const sig = await hmacHex(env['SESSION_SECRET'] || '', payload);
  return `${payload}.${sig}`;
}

const PRISM_REVOCATIONS_DDL =
  'CREATE TABLE IF NOT EXISTS prism_session_revocations (' +
  'id INTEGER PRIMARY KEY AUTOINCREMENT, sub TEXT NOT NULL, ' +
  'sid TEXT, revoked_at_ms INTEGER NOT NULL)';
const PRISM_REVOCATION_KEEP_MS = 8 * 24 * 3600 * 1000;

export async function ensurePrismRevocationsTable(db) {
  if (!db) return;
  await db.prepare(PRISM_REVOCATIONS_DDL).run();
}

// Records one backchannel revocation and prunes rows older than
// the session TTL (+1 day), which can no longer match anything.
export async function recordPrismRevocation(db, sub, sid) {
  await ensurePrismRevocationsTable(db);
  const now = Date.now();
  await db.prepare(
    'INSERT INTO prism_session_revocations (sub, sid, revoked_at_ms) ' +
    'VALUES (?, ?, ?)'
  ).bind(sub, sid || null, now).run();
  await db.prepare(
    'DELETE FROM prism_session_revocations WHERE revoked_at_ms < ?'
  ).bind(now - PRISM_REVOCATION_KEEP_MS).run();
}

async function prismSessionRevoked(db, meta) {
  if (!db || !meta.sub) return true; // fail closed, Prism sessions only
  const query = () => db.prepare(
    'SELECT 1 AS hit FROM prism_session_revocations WHERE sub = ? ' +
    'AND ((sid IS NOT NULL AND sid = ?) ' +
    'OR (sid IS NULL AND revoked_at_ms >= ?)) LIMIT 1'
  ).bind(meta.sub, meta.sid || '', meta.iat || 0).first();
  try {
    return !!(await query());
  } catch {
    // Table not created yet (first revocation has not happened and
    // the migration was missed): create it and ask once more.
    try {
      await ensurePrismRevocationsTable(db);
      return !!(await query());
    } catch {
      return true;
    }
  }
}

function identityFromAccountRow(row) {
  return {
    user: row.user,
    isAdmin: row.role === 'admin',
    davEnabled: !!row.davEnabled,
    prefixes: [],
  };
}

function identityFromEnvAdmin(admin) {
  return { user: admin.user, isAdmin: true, davEnabled: true, prefixes: [] };
}

// Resolves a username to an identity. Accounts table first (only
// enabled rows); when the table is missing (no DB binding), the query
// fails, or the table has no such user, falls back to the legacy env
// admin. A disabled table row is authoritative for its name: it does
// NOT fall back to the env admin.
async function resolveUser(env, db, user) {
  const admin = getAdminAccount(env);
  const accounts = await getAccountsConfig(db);
  if (accounts && accounts.present && !accounts.corrupted) {
    const row = accounts.users.find((u) => u.user === user);
    if (row) {
      return row.enabled ? identityFromAccountRow(row) : null;
    }
    // User not in the library: fall through to the env admin.
  }
  // Missing/corrupt library, or user not in it: env admin only.
  if (admin && user === admin.user) return identityFromEnvAdmin(admin);
  return null;
}

// Resolves username + password to an identity (login path). Same
// precedence as resolveUser, except a table row that exists but
// fails the password check is authoritative: no env fallback for
// that name, so a wrong table password never falls through.
async function authenticateUser(env, db, username, password) {
  const hash = await sha256Hex(password);
  const admin = getAdminAccount(env);
  const accounts = await getAccountsConfig(db);
  if (accounts && accounts.present && !accounts.corrupted) {
    const row = accounts.users.find((u) => u.user === username);
    if (row) {
      if (!row.enabled) return null;
      return timingSafeEqual(hash, row.passHash)
        ? identityFromAccountRow(row)
        : null;
    }
    // Not in the library: fall through to the env admin.
  }
  if (admin && username === admin.user && timingSafeEqual(hash,
  admin.passHash)) {
    return identityFromEnvAdmin(admin);
  }
  return null;
}

async function verifySessionValue(env, value, db) {
  try {
    const parts = (value || '').split('.');
    if (parts.length !== 3 && parts.length !== 4) return null;
    const sig = parts[parts.length - 1];
    const payload = parts.slice(0, -1).join('.');
    const [userB64, expStr] = parts;
    const exp = parseInt(expStr, 10);
    if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return null;
    const expected = await hmacHex(env['SESSION_SECRET'] || '', payload);
    if (!timingSafeEqual(expected, sig)) return null;
    if (parts.length === 4) {
      const meta = JSON.parse(base64urlDecode(parts[2]));
      if (!meta || meta.a !== 'prism' ||
          typeof meta.sub !== 'string' || !meta.sub ||
          typeof meta.iat !== 'number') return null;
      if (await prismSessionRevoked(db, meta)) return null;
    }
    const user = base64urlDecode(userB64);
    return resolveUser(env, db, user);
  } catch {
    return null;
  }
}

function parseBasicAuth(request) {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Basic ')) return null;
  try {
    const decoded = atob(header.slice('Basic '.length).trim());
    const colon = decoded.indexOf(':');
    if (colon < 0) return null;
    return { user: decoded.slice(0, colon),
    password: decoded.slice(colon + 1) };
  } catch {
    return null;
  }
}

function parseSessionCookie(request) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${COOKIE_NAME}=`)) {
      return trimmed.slice(COOKIE_NAME.length + 1);
    }
  }
  return null;
}

// Cookie-session identity only. Used by management endpoints, which
// must never accept Basic Auth. Second argument is the D1 binding
// (or null when unbound; env-admin sessions still verify).
export async function getSessionIdentity(context, db) {
  const cookieValue = parseSessionCookie(context.request);
  if (!cookieValue) return null;
  return verifySessionValue(context.env, cookieValue, db);
}

// Cookie session first, then Basic Auth. Used by web reads (children,
// raw, search, transcode) and by the shorten proxy's protected-target
// check: on the web the ambient session cookie is the identity the
// user sees in the UI. Second argument is the D1 binding (or null
// when unbound).
export async function getReadIdentity(context, db) {
  const fromCookie = await getSessionIdentity(context, db);
  if (fromCookie) return fromCookie;
  const basic = parseBasicAuth(context.request);
  if (!basic) return null;
  // Basic Auth against the same resolution as login: accounts table
  // first (enabled rows only, exact hash), env admin as fallback.
  return authenticateUser(context.env, db, basic.user, basic.password);
}

// DAV identity: an explicit Authorization header is the credential
// the DAV client was configured with, so it wins outright and the
// ambient web session cookie is ignored. Without this, a browser or
// file-manager environment that also carries an fd_read_session
// cookie (e.g. the admin or a reader logged into the web UI on the
// same origin) silently overrides the Basic account the user typed
// into the DAV client: a no-rule account then sees the cookie
// account's protected folders, and a wrong Basic password is never
// reported. A presented-but-invalid Authorization header resolves
// to null (the DAV handler answers 401) and never falls back to the
// cookie. Only when no Authorization header is sent at all does the
// session cookie apply, preserving browser-based DAV access.
export async function getDavIdentity(context, db) {
  const authHeader = context.request.headers.get('Authorization') || '';
  if (authHeader) {
    const basic = parseBasicAuth(context.request);
    if (!basic) return null;
    return authenticateUser(context.env, db, basic.user, basic.password);
  }
  return getSessionIdentity(context, db);
}

// Login helper shared by /api/auth/login: accounts table or legacy
// env admin, uniform failure (callers must not distinguish "no such
// user" from "wrong password").
export async function authenticateLogin(env, db, username, password) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    return null;
  }
  // Always hash once so timing does not reveal which branch ran.
  return authenticateUser(env, db, username, password);
}

// Whether the request presented credentials (cookie or Basic) that
// resolve to a valid, enabled account which is NOT DAV-enabled.
// DAV rejects such callers with 401 even on public paths: the account
// itself is valid, but it is not allowed to use DAV at all.
export async function isDavDisabledIdentity(context, db) {
  const identity = await getDavIdentity(context, db);
  if (!identity || identity.isAdmin || identity.davEnabled) return false;
  return true;
}

// Management-endpoint gate: cookie session only, admin only.
// Returns the identity, or a Response to return directly (401 when
// unauthenticated — including Basic Auth, which is never accepted
// here — 403 when authenticated but not an admin). The 401 carries no
// Basic challenge: management endpoints are web UI calls, and a
// challenge would make the browser pop its native login dialog.
export async function requireAdminCookie(context, db) {
  const identity = await getSessionIdentity(context, db);
  if (!identity) return authRequiredResponseNoChallenge();
  if (!identity.isAdmin) return forbiddenResponse();
  return identity;
}

export function sessionCookieHeader(value, maxAge) {
  return `${COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax; Secure`;
}

export function clearSessionCookieHeader() {
  return `${COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure`;
}

export function authRequiredResponse() {
  const headers = new Headers();
  headers.set('WWW-Authenticate', 'Basic realm="FlarePan"');
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify({ error: 'login_required' }), {
    status: 401,
    headers,
  });
}

// Web-facing 401 without a Basic challenge: same JSON body, no
// WWW-Authenticate header, so the browser never pops its native login
// dialog. Web routes (raw, transcode, children, shorten, management
// endpoints, write/items) use this; DAV keeps the challenge variant
// above because DAV clients (rclone, Finder, …) rely on it to prompt
// for credentials.
export function authRequiredResponseNoChallenge() {
  return new Response(JSON.stringify({ error: 'login_required' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Whether the request is a top-level browser navigation (a user
// opening a link in a tab). Such a request cannot show the in-app
// login dialog, so web routes 302 it back to the site, which pops the
// themed dialog and returns to the original URL after login. fetch /
// XHR / img / video requests are not navigations and get the JSON 401
// instead.
export function isBrowserNavigation(request) {
  if (request.headers.get('Sec-Fetch-Mode') === 'navigate') return true;
  const accept = request.headers.get('Accept') || '';
  return accept.includes('text/html');
}

export function forbiddenResponse() {
  return new Response(JSON.stringify({ error: 'forbidden' }), {
    status: 403,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function configCorruptResponse() {
  return new Response(JSON.stringify({ error: 'protection_config_corrupt' }), {
    status: 500,
    headers: { 'Content-Type': 'application/json' },
  });
}
