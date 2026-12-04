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

/**
 * In-memory AuthStorePort used only as a graceful dev-mode fallback
 * when Cloudflare D1 is not bound locally.
 */
export function createInMemoryAuthStore(): AuthStorePort {
  const usersByEmail = new Map<string, UserRecord>();
  const usersById = new Map<AccountId, UserRecord>();
  const magicLinks = new Map<TokenHash, MagicLinkRecord>();
  const sessions = new Map<SessionId, SessionRecord>();
  const passkeys = new Map<CredentialId, PasskeyRecord>();

  return {
    async getUserByEmail(email: string): Promise<UserRecord | null> {
      return usersByEmail.get(email) ?? null;
    },

    async getUserById(id: AccountId): Promise<UserRecord | null> {
      return usersById.get(id) ?? null;
    },

    async upsertUser(user: UserRecord): Promise<void> {
      const existing = usersByEmail.get(user.email);
      const merged: UserRecord = existing
        ? { ...existing, updatedAtMs: user.updatedAtMs }
        : user;
      usersByEmail.set(merged.email, merged);
      usersById.set(merged.id, merged);
    },

    async countRecentMagicLinks(email: string, sinceMs: number): Promise<number> {
      let count = 0;
      for (const link of magicLinks.values()) {
        if (link.email === email && link.createdAtMs >= sinceMs) {
          count += 1;
        }
      }
      return count;
    },

    async insertMagicLink(record: MagicLinkRecord): Promise<void> {
      magicLinks.set(record.tokenHash, record);
    },

    async consumeMagicLinkAtomic(
      tokenHash: TokenHash,
      nowMs: number,
    ): Promise<Result<MagicLinkRecord, AuthError>> {
      const existing = magicLinks.get(tokenHash);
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
      const consumed: MagicLinkRecord = {
        ...existing,
        consumedAtMs: nowMs,
      };
      magicLinks.set(tokenHash, consumed);
      return ok(consumed);
    },

    async insertSession(session: SessionRecord): Promise<void> {
      sessions.set(session.id, session);
    },

    async getSession(sessionId: SessionId): Promise<SessionRecord | null> {
      return sessions.get(sessionId) ?? null;
    },

    async revokeSession(sessionId: SessionId, nowMs: number): Promise<boolean> {
      const existing = sessions.get(sessionId);
      if (!existing || existing.revokedAtMs !== null) {
        return false;
      }
      sessions.set(sessionId, { ...existing, revokedAtMs: nowMs });
      return true;
    },

    async rotateSessionAtomic(
      oldSessionId: SessionId,
      newSession: SessionRecord,
      nowMs: number,
    ): Promise<Result<SessionRecord, AuthError>> {
      const existing = sessions.get(oldSessionId);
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
      sessions.set(oldSessionId, { ...existing, revokedAtMs: nowMs });
      sessions.set(newSession.id, newSession);
      return ok(newSession);
    },

    async insertPasskey(passkey: PasskeyRecord): Promise<void> {
      passkeys.set(passkey.credentialId, passkey);
    },

    async getPasskey(credentialId: CredentialId): Promise<PasskeyRecord | null> {
      return passkeys.get(credentialId) ?? null;
    },

    async listPasskeysByAccount(
      accountId: AccountId,
    ): Promise<readonly PasskeyRecord[]> {
      const result: PasskeyRecord[] = [];
      for (const pk of passkeys.values()) {
        if (pk.accountId === accountId) {
          result.push(pk);
        }
      }
      return result;
    },

    async updatePasskeyCounterAtomic(
      credentialId: CredentialId,
      expectedMinCounter: number,
      nextCounter: number,
      nowMs: number,
    ): Promise<boolean> {
      const existing = passkeys.get(credentialId);
      if (!existing) {
        return false;
      }
      if (nextCounter <= expectedMinCounter || nextCounter <= existing.counter) {
        return false;
      }
      passkeys.set(credentialId, {
        ...existing,
        counter: nextCounter,
        lastUsedAtMs: nowMs,
      });
      return true;
    },
  };
}
