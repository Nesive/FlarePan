-- Share extraction code visibility (admin-only) + optional no-code shares.
-- Applied after 0010_pending_deletes.sql.
-- code_plain: the extraction code in plaintext, stored ONLY so the
-- authenticated admin UI can display/edit it (owner's explicit product
-- requirement). It is returned solely by the admin shares endpoint
-- (cookie-session admin, fail-closed); public/share/stats endpoints
-- never select or return it, and it is never logged. Verification
-- still compares the SHA-256 digest (code_hash) in constant time.
-- Rows created before this migration keep code_plain NULL: their old
-- code cannot be recovered from the digest, the UI says so and the
-- admin sets a new code to make it visible/editable.
-- code_required = 0 means the share opens without a code (the old
-- hash is kept so re-enabling a code overwrites it cleanly).
ALTER TABLE shares ADD COLUMN code_plain TEXT;
ALTER TABLE shares ADD COLUMN code_required INTEGER NOT NULL DEFAULT 1;
