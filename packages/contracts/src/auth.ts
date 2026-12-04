export type AccountId = string;
export type SessionId = string;
export type TokenHash = string;
export type CredentialId = string;

export interface UserRecord {
  readonly id: AccountId;
  readonly email: string;
  readonly createdAtMs: number;
  readonly updatedAtMs: number;
}

export interface MagicLinkRecord {
  readonly tokenHash: TokenHash;
  readonly email: string;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly consumedAtMs: number | null;
}

export interface SessionRecord {
  readonly id: SessionId;
  readonly accountId: AccountId;
  readonly version: number;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
  readonly revokedAtMs: number | null;
}

export interface PasskeyRecord {
  readonly credentialId: CredentialId;
  readonly accountId: AccountId;
  readonly publicKeyBase64Url: string;
  readonly counter: number;
  readonly label: string;
  readonly createdAtMs: number;
  readonly lastUsedAtMs: number | null;
}

export type AuthErrorCode =
  | "INVALID_EMAIL"
  | "RATE_LIMITED"
  | "INVALID_TOKEN"
  | "EXPIRED_TOKEN"
  | "TOKEN_ALREADY_USED"
  | "SESSION_NOT_FOUND"
  | "SESSION_EXPIRED"
  | "SESSION_REVOKED"
  | "PASSKEY_NOT_FOUND"
  | "PASSKEY_COUNTER_REPLAY"
  | "EMAIL_DELIVERY_FAILED";

export interface AuthError {
  readonly code: AuthErrorCode;
  readonly message: string;
}

export type Result<T, E = AuthError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

export interface AuthPolicy {
  readonly magicLinkTtlMs: number;
  readonly sessionTtlMs: number;
  readonly maxRequestsPerWindow: number;
  readonly rateLimitWindowMs: number;
}

export const DEFAULT_AUTH_POLICY: AuthPolicy = {
  magicLinkTtlMs: 15 * 60 * 1000,
  sessionTtlMs: 30 * 24 * 60 * 60 * 1000,
  maxRequestsPerWindow: 5,
  rateLimitWindowMs: 10 * 60 * 1000,
};

/**
 * Pure state-machine representation mirrored 1:1 in specs/tla/AuthProtocol.tla
 * and specs/lean/VaporTown/Auth.lean for differential PBT & DST verification.
 */
export interface AuthMachineState {
  readonly usersByEmail: Readonly<Record<string, UserRecord>>;
  readonly tokensByHash: Readonly<Record<TokenHash, MagicLinkRecord>>;
  readonly sessionsById: Readonly<Record<SessionId, SessionRecord>>;
  readonly passkeysById: Readonly<Record<CredentialId, PasskeyRecord>>;
  readonly requestTimestampsByEmail: Readonly<Record<string, readonly number[]>>;
}

export type AuthCommand =
  | {
      readonly type: "IssueMagicLink";
      readonly email: string;
      readonly tokenHash: TokenHash;
      readonly nowMs: number;
    }
  | {
      readonly type: "VerifyMagicLink";
      readonly tokenHash: TokenHash;
      readonly newAccountId: AccountId;
      readonly newSessionId: SessionId;
      readonly nowMs: number;
    }
  | {
      readonly type: "RegisterPasskey";
      readonly accountId: AccountId;
      readonly credentialId: CredentialId;
      readonly publicKeyBase64Url: string;
      readonly label: string;
      readonly nowMs: number;
    }
  | {
      readonly type: "VerifyPasskey";
      readonly credentialId: CredentialId;
      readonly nextCounter: number;
      readonly newSessionId: SessionId;
      readonly nowMs: number;
    }
  | {
      readonly type: "RotateSession";
      readonly sessionId: SessionId;
      readonly replacementSessionId: SessionId;
      readonly nowMs: number;
    }
  | {
      readonly type: "RevokeSession";
      readonly sessionId: SessionId;
      readonly nowMs: number;
    };

export interface EmailMessage {
  readonly to: string;
  readonly from: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

export interface ClockPort {
  nowMs(): number;
}

export interface RngPort {
  randomId(prefix: string): string;
  randomTokenHex(bytes?: number): string;
}

export interface CryptoPort {
  sha256Hex(input: string): Promise<string>;
}

export interface EmailPort {
  send(message: EmailMessage): Promise<Result<{ readonly messageId: string }, AuthError>>;
}

export interface AuthStorePort {
  getUserByEmail(email: string): Promise<UserRecord | null>;
  getUserById(id: AccountId): Promise<UserRecord | null>;
  upsertUser(user: UserRecord): Promise<void>;
  countRecentMagicLinks(email: string, sinceMs: number): Promise<number>;
  insertMagicLink(record: MagicLinkRecord): Promise<void>;
  consumeMagicLinkAtomic(
    tokenHash: TokenHash,
    nowMs: number,
  ): Promise<Result<MagicLinkRecord, AuthError>>;
  insertSession(session: SessionRecord): Promise<void>;
  getSession(sessionId: SessionId): Promise<SessionRecord | null>;
  revokeSession(sessionId: SessionId, nowMs: number): Promise<boolean>;
  rotateSessionAtomic(
    oldSessionId: SessionId,
    newSession: SessionRecord,
    nowMs: number,
  ): Promise<Result<SessionRecord, AuthError>>;
  insertPasskey(passkey: PasskeyRecord): Promise<void>;
  getPasskey(credentialId: CredentialId): Promise<PasskeyRecord | null>;
  listPasskeysByAccount(accountId: AccountId): Promise<readonly PasskeyRecord[]>;
  updatePasskeyCounterAtomic(
    credentialId: CredentialId,
    expectedMinCounter: number,
    nextCounter: number,
    nowMs: number,
  ): Promise<boolean>;
}
