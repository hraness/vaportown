-- Tenant state and quota reservations commit together in the per-user database.
CREATE TABLE IF NOT EXISTS user_sync_databases (
  account_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  database_id TEXT UNIQUE NOT NULL
);
