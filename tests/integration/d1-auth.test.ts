import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { createD1AuthStore } from "@vaportown/adapters";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1ResultLike,
} from "@vaportown/db";

const MIGRATION_PATH = fileURLToPath(
  new URL("../../packages/db/migrations/0001_init_auth.sql", import.meta.url),
);
const MIGRATION_SQL = readFileSync(MIGRATION_PATH, "utf8");

function toSqlInputValue(value: unknown): SQLInputValue {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value === "boolean") {
    return value ? 1 : 0;
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "bigint" ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  throw new TypeError(`Unsupported SQLite parameter type: ${typeof value}`);
}

function createSqliteD1Shim(db: DatabaseSync): D1DatabaseLike {
  const syncExecutors = new WeakMap<
    D1PreparedStatementLike,
    () => D1ResultLike<unknown>
  >();

  function makeStatement(
    query: string,
    params: readonly SQLInputValue[] = [],
  ): D1PreparedStatementLike {
    const runSync = <T = Record<string, unknown>>(): D1ResultLike<T> => {
      const prepared = db.prepare(query);
      if (/^\s*SELECT\b/i.test(query) || /\bRETURNING\b/i.test(query)) {
        const rows = prepared.all(...params) as T[];
        return {
          results: rows,
          success: true,
          meta: { changes: rows.length },
        };
      }
      const info = prepared.run(...params);
      return {
        results: [],
        success: true,
        meta: {
          changes: Number(info.changes),
          last_row_id: Number(info.lastInsertRowid),
        },
      };
    };

    const stmt: D1PreparedStatementLike = {
      bind(...values: unknown[]): D1PreparedStatementLike {
        return makeStatement(query, values.map(toSqlInputValue));
      },

      async first<T = Record<string, unknown>>(
        colName?: string,
      ): Promise<T | null> {
        const prepared = db.prepare(query);
        const row = prepared.get(...params) as
          | Record<string, unknown>
          | undefined;
        if (!row) {
          return null;
        }
        if (colName !== undefined) {
          return (row[colName] as T) ?? null;
        }
        return row as T;
      },

      async run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
        return runSync<T>();
      },

      async all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
        const prepared = db.prepare(query);
        const rows = prepared.all(...params) as T[];
        return {
          results: rows,
          success: true,
          meta: { changes: rows.length },
        };
      },

      async raw<T = unknown[]>(options?: {
        columnNames?: boolean;
      }): Promise<T[]> {
        const prepared = db.prepare(query);
        const rows = prepared.all(...params) as Record<string, unknown>[];
        const values = rows.map((row) => Object.values(row));
        if (options?.columnNames && rows.length > 0) {
          return [Object.keys(rows[0]!), ...values] as T[];
        }
        return values as T[];
      },
    };

    syncExecutors.set(stmt, () => runSync<unknown>());
    return stmt;
  }

  return {
    prepare(query: string): D1PreparedStatementLike {
      return makeStatement(query);
    },

    async batch<T = unknown>(
      statements: readonly D1PreparedStatementLike[],
    ): Promise<D1ResultLike<T>[]> {
      db.exec("BEGIN");
      try {
        const results: D1ResultLike<T>[] = [];
        for (const stmt of statements) {
          const execSync = syncExecutors.get(stmt);
          if (!execSync) {
            throw new Error("Statement did not originate from this D1 shim.");
          }
          results.push(execSync() as D1ResultLike<T>);
        }
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },

    async exec(query: string) {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
  };
}

function createTestEnv() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(MIGRATION_SQL);
  const d1 = createSqliteD1Shim(sqlite);
  const store = createD1AuthStore(d1);
  return { sqlite, d1, store };
}

describe("D1 auth store integration (node:sqlite shim)", () => {
  it("applies 0001_init_auth.sql idempotently and works with Drizzle queries", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      // Idempotent re-application
      sqlite.exec(MIGRATION_SQL);

      const indexes = sqlite
        .prepare(
          `SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name`,
        )
        .all() as { name: string }[];
      assert.deepEqual(
        indexes.map((row) => row.name),
        [
          "idx_magic_links_email_created",
          "idx_passkeys_account",
          "idx_sessions_account",
        ],
      );

      await store.upsertUser({
        id: "usr_1",
        email: "alice@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
      });

      // Upsert on existing email updates updatedAtMs without replacing id/createdAtMs
      await store.upsertUser({
        id: "usr_ignored",
        email: "alice@example.com",
        createdAtMs: 2_000,
        updatedAtMs: 2_500,
      });

      const byEmail = await store.getUserByEmail("alice@example.com");
      assert.deepEqual(byEmail, {
        id: "usr_1",
        email: "alice@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 2_500,
      });

      const byId = await store.getUserById("usr_1");
      assert.deepEqual(byId, byEmail);
      assert.equal(await store.getUserById("usr_missing"), null);

      await store.insertMagicLink({
        tokenHash: "hash_1",
        email: "alice@example.com",
        createdAtMs: 1_000,
        expiresAtMs: 2_000,
        consumedAtMs: null,
      });
      await store.insertMagicLink({
        tokenHash: "hash_2",
        email: "alice@example.com",
        createdAtMs: 1_500,
        expiresAtMs: 2_500,
        consumedAtMs: null,
      });

      assert.equal(
        await store.countRecentMagicLinks("alice@example.com", 1_000),
        2,
      );
      assert.equal(
        await store.countRecentMagicLinks("alice@example.com", 1_200),
        1,
      );
      assert.equal(
        await store.countRecentMagicLinks("alice@example.com", 2_000),
        0,
      );
    } finally {
      sqlite.close();
    }
  });

  it("consumes magic links atomically under concurrent race and rejects double-use / expiry", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.insertMagicLink({
        tokenHash: "tok_race",
        email: "race@example.com",
        createdAtMs: 10_000,
        expiresAtMs: 20_000,
        consumedAtMs: null,
      });

      const results = await Promise.all([
        store.consumeMagicLinkAtomic("tok_race", 15_000),
        store.consumeMagicLinkAtomic("tok_race", 15_000),
        store.consumeMagicLinkAtomic("tok_race", 15_000),
      ]);

      const successes = results.filter((r) => r.ok);
      const failures = results.filter((r) => !r.ok);

      assert.equal(successes.length, 1);
      assert.equal(failures.length, 2);
      assert.equal(successes[0]?.value.consumedAtMs, 15_000);
      for (const failure of failures) {
        assert.equal(failure.error.code, "TOKEN_ALREADY_USED");
      }

      // Subsequent replay is also rejected
      const replay = await store.consumeMagicLinkAtomic("tok_race", 16_000);
      assert.equal(replay.ok, false);
      if (!replay.ok) {
        assert.equal(replay.error.code, "TOKEN_ALREADY_USED");
      }

      // Expired token
      await store.insertMagicLink({
        tokenHash: "tok_expired",
        email: "race@example.com",
        createdAtMs: 10_000,
        expiresAtMs: 12_000,
        consumedAtMs: null,
      });
      const expired = await store.consumeMagicLinkAtomic("tok_expired", 12_001);
      assert.equal(expired.ok, false);
      if (!expired.ok) {
        assert.equal(expired.error.code, "EXPIRED_TOKEN");
      }

      // Unknown token
      const unknown = await store.consumeMagicLinkAtomic("tok_missing", 15_000);
      assert.equal(unknown.ok, false);
      if (!unknown.ok) {
        assert.equal(unknown.error.code, "INVALID_TOKEN");
      }
    } finally {
      sqlite.close();
    }
  });

  it("rotates sessions atomically via d1.batch and rolls back on failure", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({
        id: "usr_rot",
        email: "rot@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
      });

      await store.insertSession({
        id: "ses_1",
        accountId: "usr_rot",
        version: 1,
        createdAtMs: 1_000,
        expiresAtMs: 10_000,
        revokedAtMs: null,
      });

      // Successful rotation
      const rotated = await store.rotateSessionAtomic(
        "ses_1",
        {
          id: "ses_2",
          accountId: "usr_rot",
          version: 2,
          createdAtMs: 5_000,
          expiresAtMs: 15_000,
          revokedAtMs: null,
        },
        5_000,
      );
      assert.equal(rotated.ok, true);
      assert.equal((await store.getSession("ses_1"))?.revokedAtMs, 5_000);
      assert.equal((await store.getSession("ses_2"))?.revokedAtMs, null);

      // Re-rotating already-revoked ses_1 fails and does not insert ses_3
      const secondRotate = await store.rotateSessionAtomic(
        "ses_1",
        {
          id: "ses_3",
          accountId: "usr_rot",
          version: 3,
          createdAtMs: 6_000,
          expiresAtMs: 16_000,
          revokedAtMs: null,
        },
        6_000,
      );
      assert.equal(secondRotate.ok, false);
      if (!secondRotate.ok) {
        assert.equal(secondRotate.error.code, "SESSION_REVOKED");
      }
      assert.equal(await store.getSession("ses_3"), null);

      // Expired session rotation fails and does not insert replacement
      const expiredRotate = await store.rotateSessionAtomic(
        "ses_2",
        {
          id: "ses_4",
          accountId: "usr_rot",
          version: 3,
          createdAtMs: 20_000,
          expiresAtMs: 30_000,
          revokedAtMs: null,
        },
        20_000,
      );
      assert.equal(expiredRotate.ok, false);
      if (!expiredRotate.ok) {
        assert.equal(expiredRotate.error.code, "SESSION_EXPIRED");
      }
      assert.equal(await store.getSession("ses_4"), null);

      // Missing session rotation fails with SESSION_NOT_FOUND
      const missingRotate = await store.rotateSessionAtomic(
        "ses_nope",
        {
          id: "ses_5",
          accountId: "usr_rot",
          version: 2,
          createdAtMs: 6_000,
          expiresAtMs: 16_000,
          revokedAtMs: null,
        },
        6_000,
      );
      assert.equal(missingRotate.ok, false);
      if (!missingRotate.ok) {
        assert.equal(missingRotate.error.code, "SESSION_NOT_FOUND");
      }
      assert.equal(await store.getSession("ses_5"), null);

      // Batch rollback: colliding newSession.id must leave active old session unrevoked
      await store.insertSession({
        id: "ses_active",
        accountId: "usr_rot",
        version: 1,
        createdAtMs: 5_000,
        expiresAtMs: 25_000,
        revokedAtMs: null,
      });
      await assert.rejects(() =>
        store.rotateSessionAtomic(
          "ses_active",
          {
            id: "ses_1", // duplicate PK triggers batch rollback
            accountId: "usr_rot",
            version: 2,
            createdAtMs: 6_000,
            expiresAtMs: 26_000,
            revokedAtMs: null,
          },
          6_000,
        ),
      );
      assert.equal((await store.getSession("ses_active"))?.revokedAtMs, null);

      // Direct revocation is idempotent
      assert.equal(await store.revokeSession("ses_active", 7_000), true);
      assert.equal(await store.revokeSession("ses_active", 8_000), false);
    } finally {
      sqlite.close();
    }
  });

  it("enforces strictly monotonic passkey counter updates and rejects replays", async () => {
    const { sqlite, store } = createTestEnv();
    try {
      await store.upsertUser({
        id: "usr_pk",
        email: "pk@example.com",
        createdAtMs: 1_000,
        updatedAtMs: 1_000,
      });

      await store.insertPasskey({
        credentialId: "cred_1",
        accountId: "usr_pk",
        publicKeyBase64Url: "dGVzdC1wdWJsaWMta2V5",
        counter: 0,
        label: "Touch ID",
        createdAtMs: 1_000,
        lastUsedAtMs: null,
      });

      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 0, 1, 2_000),
        true,
      );
      assert.deepEqual(await store.getPasskey("cred_1"), {
        credentialId: "cred_1",
        accountId: "usr_pk",
        publicKeyBase64Url: "dGVzdC1wdWJsaWMta2V5",
        counter: 1,
        label: "Touch ID",
        createdAtMs: 1_000,
        lastUsedAtMs: 2_000,
      });

      // Equal counter replay rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 0, 1, 3_000),
        false,
      );
      // Lower counter replay rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 0, 0, 3_500),
        false,
      );
      // Non-monotonic nextCounter <= expectedMinCounter rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 5, 5, 3_600),
        false,
      );

      // Valid monotonic advance succeeds
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_1", 1, 7, 4_000),
        true,
      );
      const updated = await store.getPasskey("cred_1");
      assert.equal(updated?.counter, 7);
      assert.equal(updated?.lastUsedAtMs, 4_000);

      // Unknown credential rejected
      assert.equal(
        await store.updatePasskeyCounterAtomic("cred_missing", 0, 1, 5_000),
        false,
      );

      const listed = await store.listPasskeysByAccount("usr_pk");
      assert.equal(listed.length, 1);
      assert.equal(listed[0]?.credentialId, "cred_1");
    } finally {
      sqlite.close();
    }
  });
});
