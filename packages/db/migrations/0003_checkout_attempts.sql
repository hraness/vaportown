-- A per-account intent survives uncertain Stripe responses and DO restarts.
-- Old rows are retained for safe idempotent retry; no existing user data changes.
CREATE TABLE checkout_attempts (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  generation INTEGER NOT NULL,
  session_id TEXT,
  url TEXT
);
