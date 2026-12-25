-- Prism OIDC backchannel logout revocations.
-- One row per logout_token: sid set = that Prism session only,
-- sid NULL = every Prism session for sub issued at/before
-- revoked_at_ms. Rows are pruned after 8 days by the receiver.
CREATE TABLE IF NOT EXISTS prism_session_revocations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sub TEXT NOT NULL,
  sid TEXT,
  revoked_at_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_prism_revocations_sub
  ON prism_session_revocations (sub, revoked_at_ms);
