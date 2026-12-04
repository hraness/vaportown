import {
  DEFAULT_AUTH_POLICY,
  err,
  ok,
  type AccountId,
  type AuthError,
  type AuthPolicy,
  type AuthStorePort,
  type ClockPort,
  type CredentialId,
  type CryptoPort,
  type EmailPort,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type RngPort,
  type RuntimeConfig,
  type SessionId,
  type SessionRecord,
  type UserRecord,
} from "@vaportown/contracts";
import { isValidEmail, normalizeEmail } from "./auth-machine.js";
import { renderMagicLinkEmail } from "./email-templates.js";

export interface AuthServiceDeps {
  readonly store: AuthStorePort;
  readonly email: EmailPort;
  readonly clock: ClockPort;
  readonly rng: RngPort;
  readonly crypto: CryptoPort;
  readonly config: RuntimeConfig;
  readonly policy?: AuthPolicy;
}

export interface RequestMagicLinkOutput {
  readonly email: string;
  readonly expiresAtMs: number;
  readonly messageId: string;
  readonly devMagicLinkUrl?: string;
  readonly devToken?: string;
}

export interface AuthenticatedSessionOutput {
  readonly user: UserRecord;
  readonly session: SessionRecord;
}

export interface VerifyMagicLinkOutput extends AuthenticatedSessionOutput {
  readonly createdUser: boolean;
}

export interface VerifyPasskeyOutput extends AuthenticatedSessionOutput {
  readonly passkey: PasskeyRecord;
}

export interface RevokeSessionOutput {
  readonly sessionId: SessionId;
  readonly revokedAtMs: number;
}

export interface AuthService {
  requestMagicLink(email: string): Promise<Result<RequestMagicLinkOutput, AuthError>>;
  verifyMagicLink(rawToken: string): Promise<Result<VerifyMagicLinkOutput, AuthError>>;
  registerPasskey(
    accountId: AccountId,
    credId: CredentialId,
    pubKey: string,
    label: string,
  ): Promise<Result<PasskeyRecord, AuthError>>;
  verifyPasskeyAssertion(
    credId: CredentialId,
    nextCounter: number,
  ): Promise<Result<VerifyPasskeyOutput, AuthError>>;
  rotateSession(sessionId: SessionId): Promise<Result<SessionRecord, AuthError>>;
  revokeSession(sessionId: SessionId): Promise<Result<RevokeSessionOutput, AuthError>>;
  getSessionUser(sessionId: SessionId): Promise<Result<AuthenticatedSessionOutput, AuthError>>;
}

export function createAuthService(deps: AuthServiceDeps): AuthService {
  const { store, email, clock, rng, crypto, config } = deps;
  const policy = deps.policy ?? DEFAULT_AUTH_POLICY;

  return {
    async requestMagicLink(rawEmail: string): Promise<Result<RequestMagicLinkOutput, AuthError>> {
      const normalized = normalizeEmail(rawEmail);
      if (!isValidEmail(normalized)) {
        return err({
          code: "INVALID_EMAIL",
          message: "Please provide a valid email address.",
        });
      }

      const nowMs = clock.nowMs();
      const recentCount = await store.countRecentMagicLinks(
        normalized,
        nowMs - policy.rateLimitWindowMs,
      );
      if (recentCount >= policy.maxRequestsPerWindow) {
        return err({
          code: "RATE_LIMITED",
          message: "Too many magic link requests. Please wait before trying again.",
        });
      }

      const rawToken = rng.randomTokenHex(32);
      const tokenHash = await crypto.sha256Hex(rawToken);
      const record: MagicLinkRecord = {
        tokenHash,
        email: normalized,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.magicLinkTtlMs,
        consumedAtMs: null,
      };

      await store.insertMagicLink(record);

      const baseOrigin = config.appOrigin.replace(/\/+$/, "");
      const verifyUrl = `${baseOrigin}/auth/verify?token=${encodeURIComponent(rawToken)}`;
      const message = renderMagicLinkEmail({
        to: normalized,
        from: config.emailFrom,
        verifyUrl,
        expiresInMinutes: Math.max(1, Math.round(policy.magicLinkTtlMs / 60_000)),
        appOrigin: config.appOrigin,
      });

      const delivery = await email.send(message);
      if (!delivery.ok) {
        return err(delivery.error);
      }

      const output: RequestMagicLinkOutput =
        config.authMode === "dev"
          ? {
              email: normalized,
              expiresAtMs: record.expiresAtMs,
              messageId: delivery.value.messageId,
              devMagicLinkUrl: verifyUrl,
              devToken: rawToken,
            }
          : {
              email: normalized,
              expiresAtMs: record.expiresAtMs,
              messageId: delivery.value.messageId,
            };

      return ok(output);
    },

    async verifyMagicLink(rawToken: string): Promise<Result<VerifyMagicLinkOutput, AuthError>> {
      const trimmed = rawToken.trim();
      if (trimmed.length === 0) {
        return err({
          code: "INVALID_TOKEN",
          message: "Magic link token is required.",
        });
      }

      const tokenHash = await crypto.sha256Hex(trimmed);
      const nowMs = clock.nowMs();
      const consumed = await store.consumeMagicLinkAtomic(tokenHash, nowMs);
      if (!consumed.ok) {
        return consumed;
      }

      const existingUser = await store.getUserByEmail(consumed.value.email);
      const createdUser = existingUser === null;
      const user: UserRecord =
        existingUser !== null
          ? {
              ...existingUser,
              updatedAtMs: Math.max(existingUser.updatedAtMs, nowMs),
            }
          : {
              id: rng.randomId("acct"),
              email: consumed.value.email,
              createdAtMs: nowMs,
              updatedAtMs: nowMs,
            };

      await store.upsertUser(user);

      const session: SessionRecord = {
        id: rng.randomId("sess"),
        accountId: user.id,
        version: 1,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };
      await store.insertSession(session);

      return ok({ user, session, createdUser });
    },

    async registerPasskey(
      accountId: AccountId,
      credId: CredentialId,
      pubKey: string,
      label: string,
    ): Promise<Result<PasskeyRecord, AuthError>> {
      const user = await store.getUserById(accountId);
      if (user === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Account not found.",
        });
      }

      const existing = await store.getPasskey(credId);
      if (existing !== null) {
        return err({
          code: "PASSKEY_COUNTER_REPLAY",
          message: "Passkey credential is already registered.",
        });
      }

      const nowMs = clock.nowMs();
      const passkey: PasskeyRecord = {
        credentialId: credId,
        accountId,
        publicKeyBase64Url: pubKey,
        counter: 0,
        label: label.trim() || "Passkey",
        createdAtMs: nowMs,
        lastUsedAtMs: null,
      };
      await store.insertPasskey(passkey);
      return ok(passkey);
    },

    async verifyPasskeyAssertion(
      credId: CredentialId,
      nextCounter: number,
    ): Promise<Result<VerifyPasskeyOutput, AuthError>> {
      const passkey = await store.getPasskey(credId);
      if (passkey === null) {
        return err({
          code: "PASSKEY_NOT_FOUND",
          message: "Passkey credential not found.",
        });
      }

      if (!Number.isInteger(nextCounter) || nextCounter <= passkey.counter) {
        return err({
          code: "PASSKEY_COUNTER_REPLAY",
          message: "Passkey signature counter did not strictly increase.",
        });
      }

      const nowMs = clock.nowMs();
      const updated = await store.updatePasskeyCounterAtomic(
        credId,
        passkey.counter,
        nextCounter,
        nowMs,
      );
      if (!updated) {
        return err({
          code: "PASSKEY_COUNTER_REPLAY",
          message: "Concurrent passkey counter replay detected.",
        });
      }

      const user = await store.getUserById(passkey.accountId);
      if (user === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Account not found.",
        });
      }

      const session: SessionRecord = {
        id: rng.randomId("sess"),
        accountId: user.id,
        version: 1,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };
      await store.insertSession(session);

      const updatedPasskey: PasskeyRecord = {
        ...passkey,
        counter: nextCounter,
        lastUsedAtMs: nowMs,
      };

      return ok({ user, session, passkey: updatedPasskey });
    },

    async rotateSession(sessionId: SessionId): Promise<Result<SessionRecord, AuthError>> {
      const session = await store.getSession(sessionId);
      if (session === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session not found.",
        });
      }

      if (session.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Revoked session cannot be rotated.",
        });
      }

      const nowMs = clock.nowMs();
      if (nowMs >= session.expiresAtMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Expired session cannot be rotated.",
        });
      }

      const replacement: SessionRecord = {
        id: rng.randomId("sess"),
        accountId: session.accountId,
        version: session.version + 1,
        createdAtMs: nowMs,
        expiresAtMs: nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };

      return store.rotateSessionAtomic(sessionId, replacement, nowMs);
    },

    async revokeSession(sessionId: SessionId): Promise<Result<RevokeSessionOutput, AuthError>> {
      const session = await store.getSession(sessionId);
      if (session === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session not found.",
        });
      }

      if (session.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session is already revoked.",
        });
      }

      const nowMs = clock.nowMs();
      const revoked = await store.revokeSession(sessionId, nowMs);
      if (!revoked) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session is already revoked.",
        });
      }

      return ok({ sessionId, revokedAtMs: nowMs });
    },

    async getSessionUser(
      sessionId: SessionId,
    ): Promise<Result<AuthenticatedSessionOutput, AuthError>> {
      const session = await store.getSession(sessionId);
      if (session === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Session not found.",
        });
      }

      if (session.revokedAtMs !== null) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session has been revoked.",
        });
      }

      const nowMs = clock.nowMs();
      if (nowMs >= session.expiresAtMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Session has expired.",
        });
      }

      const user = await store.getUserById(session.accountId);
      if (user === null) {
        return err({
          code: "SESSION_NOT_FOUND",
          message: "Account not found.",
        });
      }

      return ok({ user, session });
    },
  };
}
