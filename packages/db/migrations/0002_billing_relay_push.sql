-- 0002_billing_relay_push.sql
-- Additive SQLite DDL for Vapor Pro billing, device auth, and APNs push tokens (Cloudflare D1 compatible).

CREATE TABLE IF NOT EXISTS subscriptions (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  plan TEXT NOT NULL DEFAULT 'free',
  status TEXT NOT NULL DEFAULT 'inactive',
  current_period_end_ms INTEGER,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS device_auth_codes (
  device_code_hash TEXT PRIMARY KEY NOT NULL,
  user_code TEXT NOT NULL UNIQUE,
  device_name TEXT NOT NULL,
  device_kind TEXT NOT NULL,
  host_id TEXT,
  account_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at_ms INTEGER NOT NULL,
  expires_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_device_auth_codes_user_code
  ON device_auth_codes (user_code);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  host_id TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  apns_token TEXT,
  apns_environment TEXT,
  last_seen_at_ms INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL,
  revoked_at_ms INTEGER
);

CREATE INDEX IF NOT EXISTS idx_devices_account
  ON devices (account_id);
