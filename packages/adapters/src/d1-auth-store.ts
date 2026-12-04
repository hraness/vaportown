import { and, eq, gte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import {
  err,
  ok,
  type AccountId,
  type AuthError,
  type AuthStorePort,
  type CredentialId,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type SessionId,
  type SessionRecord,
  type TokenHash,
  type UserRecord,
} from "@vaportown/contracts";
import {
  authSchema,
  magicLinks,
  passkeys,
  sessions,
  users,
  type D1DatabaseLike,
} from "@vaportown/db";

interface MagicLinkSqlRow {
  readonly token_hash: string;
  readonly email: string;
  readonly created_at_ms: number;
  readonly expires_at_ms: number;
  readonly consumed_at_ms: number | null;
}

function mapMagicLinkSqlRow(row: MagicLinkSqlRow): MagicLinkRecord {
  return {
    tokenHash: row.token_hash,
    email: row.email,
    createdAtMs: Number(row.created_at_ms),
    expiresAtMs: Number(row.expires_at_ms),
    consumedAtMs:
      row.consumed_at_ms === null ? null : Number(row.consumed_at_ms),
  };
}

export function createD1AuthStore(d1: D1DatabaseLike): AuthStorePort {
  const db = drizzle(d1 as Parameters<typeof drizzle>[0], {
    schema: authSchema,
  });

  async function getSession(
    sessionId: SessionId,
  ): Promise<SessionRecord | null> {
    const rows = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, sessionId))
      .limit(1);
    return rows[0] ?? null;
  }

  return {
    async getUserByEmail(email: string): Promise<UserRecord | null> {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      return rows[0] ?? null;
    },

    async getUserById(id: AccountId): Promise<UserRecord | null> {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.id, id))
        .limit(1);
      return rows[0] ?? null;
    },

    async upsertUser(user: UserRecord): Promise<void> {
      await db
        .insert(users)
        .values(user)
        .onConflictDoUpdate({
          target: users.email,
          set: {
            updatedAtMs: user.updatedAtMs,
          },
        });
    },

    async countRecentMagicLinks(
      email: string,
      sinceMs: number,
    ): Promise<number> {
      const rows = await db
        .select({ count: sql<number>`count(*)` })
        .from(magicLinks)
        .where(
          and(
            eq(magicLinks.email, email),
            gte(magicLinks.createdAtMs, sinceMs),
          ),
        );
      return Number(rows[0]?.count ?? 0);
    },

    async insertMagicLink(record: MagicLinkRecord): Promise<void> {
      await db.insert(magicLinks).values(record);
    },

    async consumeMagicLinkAtomic(
      tokenHash: TokenHash,
      nowMs: number,
    ): Promise<Result<MagicLinkRecord, AuthError>> {
      const updated = await d1
        .prepare(
          `UPDATE magic_links
           SET consumed_at_ms = ?
           WHERE token_hash = ?
             AND consumed_at_ms IS NULL
             AND expires_at_ms >= ?
           RETURNING token_hash, email, created_at_ms, expires_at_ms, consumed_at_ms`,
        )
        .bind(nowMs, tokenHash, nowMs)
        .first<MagicLinkSqlRow>();

      if (updated) {
        return ok(mapMagicLinkSqlRow(updated));
      }

      const existingRows = await db
        .select()
        .from(magicLinks)
        .where(eq(magicLinks.tokenHash, tokenHash))
        .limit(1);
      const existing = existingRows[0];

      if (!existing) {
        return err({
          code: "INVALID_TOKEN",
          message: "Magic link token was not found.",
        });
      }

      if (existing.consumedAtMs !== null) {
        return err({
          code: "TOKEN_ALREADY_USED",
          message: "Magic link token has already been used.",
        });
      }

      if (existing.expiresAtMs < nowMs) {
        return err({
          code: "EXPIRED_TOKEN",
          message: "Magic link token has expired.",
        });
      }

      return err({
        code: "TOKEN_ALREADY_USED",
        message: "Magic link token could not be consumed.",
      });
    },

    async insertSession(session: SessionRecord): Promise<void> {
      await db.insert(sessions).values(session);
    },

    getSession,

    async revokeSession(
      sessionId: SessionId,
      nowMs: number,
    ): Promise<boolean> {
      const result = await d1
        .prepare(
          `UPDATE sessions
           SET revoked_at_ms = ?
           WHERE id = ?
             AND revoked_at_ms IS NULL`,
        )
        .bind(nowMs, sessionId)
        .run();

      return (result.meta.changes ?? 0) > 0;
    },

    async rotateSessionAtomic(
      oldSessionId: SessionId,
      newSession: SessionRecord,
      nowMs: number,
    ): Promise<Result<SessionRecord, AuthError>> {
      const revokeStmt = d1
        .prepare(
          `UPDATE sessions
           SET revoked_at_ms = ?
           WHERE id = ?
             AND account_id = ?
             AND revoked_at_ms IS NULL
             AND expires_at_ms >= ?`,
        )
        .bind(nowMs, oldSessionId, newSession.accountId, nowMs);

      const insertStmt = d1
        .prepare(
          `INSERT INTO sessions (id, account_id, version, created_at_ms, expires_at_ms, revoked_at_ms)
           SELECT ?, ?, ?, ?, ?, ?
           WHERE changes() = 1`,
        )
        .bind(
          newSession.id,
          newSession.accountId,
          newSession.version,
          newSession.createdAtMs,
          newSession.expiresAtMs,
          newSession.revokedAtMs,
        );

      const [revokeRes, insertRes] = await d1.batch([revokeStmt, insertStmt]);

      if (
        (revokeRes?.meta.changes ?? 0) === 1 &&
        (insertRes?.meta.changes ?? 0) === 1
      ) {
        return ok(newSession);
      }

      const existing = await getSession(oldSessionId);
      if (!existing) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session was not found.",
        });
      }

      if (existing.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session has already been revoked.",
        });
      }

      if (existing.expiresAtMs < nowMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Session has expired.",
        });
      }

      return err({
        code: "SESSION_REVOKED",
        message: "Session could not be rotated.",
      });
    },

    async insertPasskey(passkey: PasskeyRecord): Promise<void> {
      await db.insert(passkeys).values(passkey);
    },

    async getPasskey(
      credentialId: CredentialId,
    ): Promise<PasskeyRecord | null> {
      const rows = await db
        .select()
        .from(passkeys)
        .where(eq(passkeys.credentialId, credentialId))
        .limit(1);
      return rows[0] ?? null;
    },

    async listPasskeysByAccount(
      accountId: AccountId,
    ): Promise<readonly PasskeyRecord[]> {
      return db
        .select()
        .from(passkeys)
        .where(eq(passkeys.accountId, accountId));
    },

    async updatePasskeyCounterAtomic(
      credentialId: CredentialId,
      expectedMinCounter: number,
      nextCounter: number,
      nowMs: number,
    ): Promise<boolean> {
      if (nextCounter <= expectedMinCounter) {
        return false;
      }

      const result = await d1
        .prepare(
          `UPDATE passkeys
           SET counter = ?, last_used_at_ms = ?
           WHERE credential_id = ?
             AND counter >= ?
             AND counter < ?`,
        )
        .bind(nextCounter, nowMs, credentialId, expectedMinCounter, nextCounter)
        .run();

      return (result.meta.changes ?? 0) > 0;
    },
  };
}
