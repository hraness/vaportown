import {
  DEFAULT_AUTH_POLICY,
  err,
  ok,
  type AuthCommand,
  type AuthError,
  type AuthMachineState,
  type AuthPolicy,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type SessionId,
  type SessionRecord,
  type UserRecord,
} from "@vaportown/contracts";

export type AuthEvent =
  | {
      readonly type: "MagicLinkIssued";
      readonly magicLink: MagicLinkRecord;
    }
  | {
      readonly type: "MagicLinkVerified";
      readonly user: UserRecord;
      readonly session: SessionRecord;
      readonly createdUser: boolean;
    }
  | {
      readonly type: "PasskeyRegistered";
      readonly passkey: PasskeyRecord;
    }
  | {
      readonly type: "PasskeyVerified";
      readonly passkey: PasskeyRecord;
      readonly session: SessionRecord;
    }
  | {
      readonly type: "SessionRotated";
      readonly revokedSessionId: SessionId;
      readonly session: SessionRecord;
    }
  | {
      readonly type: "SessionRevoked";
      readonly session: SessionRecord;
    };

export interface AuthStepSuccess {
  readonly state: AuthMachineState;
  readonly event: AuthEvent;
}

export interface InvariantCheckResult {
  readonly ok: boolean;
  readonly violations: readonly string[];
}

const LOCAL_PART_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const TLD_RE = /^[a-z]{2,63}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (normalized.length === 0 || normalized.length > 254) {
    return false;
  }
  const atIndex = normalized.indexOf("@");
  if (atIndex <= 0 || atIndex !== normalized.lastIndexOf("@")) {
    return false;
  }

  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);

  if (local.length === 0 || local.length > 64) {
    return false;
  }
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return false;
  }
  if (!LOCAL_PART_RE.test(local)) {
    return false;
  }

  if (domain.length === 0 || domain.length > 253) {
    return false;
  }
  const labels = domain.split(".");
  if (labels.length < 2) {
    return false;
  }
  for (const label of labels) {
    if (!DOMAIN_LABEL_RE.test(label)) {
      return false;
    }
  }
  const tld = labels[labels.length - 1];
  if (tld === undefined || !TLD_RE.test(tld)) {
    return false;
  }
  return true;
}

export function isSessionActive(session: SessionRecord, nowMs: number): boolean {
  return session.revokedAtMs === null && nowMs < session.expiresAtMs;
}

export function createEmptyAuthState(): AuthMachineState {
  return {
    usersByEmail: {},
    tokensByHash: {},
    sessionsById: {},
    passkeysById: {},
    requestTimestampsByEmail: {},
  };
}

export function stepAuthMachine(
  state: AuthMachineState,
  command: AuthCommand,
  policy: AuthPolicy = DEFAULT_AUTH_POLICY,
): Result<AuthStepSuccess, AuthError> {
  switch (command.type) {
    case "IssueMagicLink": {
      const normalizedEmail = normalizeEmail(command.email);
      if (!isValidEmail(normalizedEmail)) {
        return err({
          code: "INVALID_EMAIL",
          message: "Please provide a valid email address.",
        });
      }

      if (command.tokenHash.length === 0 || state.tokensByHash[command.tokenHash] !== undefined) {
        return err({
          code: "INVALID_TOKEN",
          message: "Magic link token hash is empty or already exists.",
        });
      }

      const windowStart = command.nowMs - policy.rateLimitWindowMs;
      const existingTimestamps = state.requestTimestampsByEmail[normalizedEmail] ?? [];
      const recentTimestamps = existingTimestamps.filter(
        (ts) => ts >= windowStart && ts <= command.nowMs,
      );

      if (recentTimestamps.length >= policy.maxRequestsPerWindow) {
        return err({
          code: "RATE_LIMITED",
          message: "Too many magic link requests. Please wait before trying again.",
        });
      }

      const magicLink: MagicLinkRecord = {
        tokenHash: command.tokenHash,
        email: normalizedEmail,
        createdAtMs: command.nowMs,
        expiresAtMs: command.nowMs + policy.magicLinkTtlMs,
        consumedAtMs: null,
      };

      const nextState: AuthMachineState = {
        ...state,
        tokensByHash: {
          ...state.tokensByHash,
          [command.tokenHash]: magicLink,
        },
        requestTimestampsByEmail: {
          ...state.requestTimestampsByEmail,
          [normalizedEmail]: [...recentTimestamps, command.nowMs],
        },
      };

      return ok({
        state: nextState,
        event: { type: "MagicLinkIssued", magicLink },
      });
    }

    case "VerifyMagicLink": {
      const record = state.tokensByHash[command.tokenHash];
      if (record === undefined) {
        return err({
          code: "INVALID_TOKEN",
          message: "Magic link token is invalid.",
        });
      }

      if (record.consumedAtMs !== null) {
        return err({
          code: "TOKEN_ALREADY_USED",
          message: "Magic link token has already been used.",
        });
      }

      if (command.nowMs >= record.expiresAtMs) {
        return err({
          code: "EXPIRED_TOKEN",
          message: "Magic link token has expired.",
        });
      }

      if (
        command.newSessionId.length === 0 ||
        state.sessionsById[command.newSessionId] !== undefined
      ) {
        return err({
          code: "INVALID_TOKEN",
          message: "Session identifier is empty or already allocated.",
        });
      }

      const existingUser = state.usersByEmail[record.email];
      const createdUser = existingUser === undefined;
      const user: UserRecord =
        existingUser !== undefined
          ? {
              ...existingUser,
              updatedAtMs: Math.max(existingUser.updatedAtMs, command.nowMs),
            }
          : {
              id: command.newAccountId,
              email: record.email,
              createdAtMs: command.nowMs,
              updatedAtMs: command.nowMs,
            };

      const consumedRecord: MagicLinkRecord = {
        ...record,
        consumedAtMs: command.nowMs,
      };

      const session: SessionRecord = {
        id: command.newSessionId,
        accountId: user.id,
        version: 1,
        createdAtMs: command.nowMs,
        expiresAtMs: command.nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };

      const nextState: AuthMachineState = {
        ...state,
        usersByEmail: {
          ...state.usersByEmail,
          [record.email]: user,
        },
        tokensByHash: {
          ...state.tokensByHash,
          [command.tokenHash]: consumedRecord,
        },
        sessionsById: {
          ...state.sessionsById,
          [session.id]: session,
        },
      };

      return ok({
        state: nextState,
        event: {
          type: "MagicLinkVerified",
          user,
          session,
          createdUser,
        },
      });
    }

    case "RegisterPasskey": {
      if (state.passkeysById[command.credentialId] !== undefined) {
        return err({
          code: "PASSKEY_COUNTER_REPLAY",
          message: "Passkey credential is already registered.",
        });
      }

      const passkey: PasskeyRecord = {
        credentialId: command.credentialId,
        accountId: command.accountId,
        publicKeyBase64Url: command.publicKeyBase64Url,
        counter: 0,
        label: command.label.trim() || "Passkey",
        createdAtMs: command.nowMs,
        lastUsedAtMs: null,
      };

      const nextState: AuthMachineState = {
        ...state,
        passkeysById: {
          ...state.passkeysById,
          [command.credentialId]: passkey,
        },
      };

      return ok({
        state: nextState,
        event: { type: "PasskeyRegistered", passkey },
      });
    }

    case "VerifyPasskey": {
      const passkey = state.passkeysById[command.credentialId];
      if (passkey === undefined) {
        return err({
          code: "PASSKEY_NOT_FOUND",
          message: "Passkey credential not found.",
        });
      }

      if (!Number.isInteger(command.nextCounter) || command.nextCounter <= passkey.counter) {
        return err({
          code: "PASSKEY_COUNTER_REPLAY",
          message: "Passkey signature counter did not strictly increase.",
        });
      }

      if (
        command.newSessionId.length === 0 ||
        state.sessionsById[command.newSessionId] !== undefined
      ) {
        return err({
          code: "SESSION_REVOKED",
          message: "Session identifier is empty or already allocated.",
        });
      }

      const updatedPasskey: PasskeyRecord = {
        ...passkey,
        counter: command.nextCounter,
        lastUsedAtMs: command.nowMs,
      };

      const session: SessionRecord = {
        id: command.newSessionId,
        accountId: passkey.accountId,
        version: 1,
        createdAtMs: command.nowMs,
        expiresAtMs: command.nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };

      const nextState: AuthMachineState = {
        ...state,
        passkeysById: {
          ...state.passkeysById,
          [command.credentialId]: updatedPasskey,
        },
        sessionsById: {
          ...state.sessionsById,
          [session.id]: session,
        },
      };

      return ok({
        state: nextState,
        event: {
          type: "PasskeyVerified",
          passkey: updatedPasskey,
          session,
        },
      });
    }

    case "RotateSession": {
      const session = state.sessionsById[command.sessionId];
      if (session === undefined) {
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

      if (command.nowMs >= session.expiresAtMs) {
        return err({
          code: "SESSION_EXPIRED",
          message: "Expired session cannot be rotated.",
        });
      }

      if (
        command.replacementSessionId.length === 0 ||
        command.replacementSessionId === command.sessionId ||
        state.sessionsById[command.replacementSessionId] !== undefined
      ) {
        return err({
          code: "SESSION_REVOKED",
          message: "Replacement session identifier is invalid or already allocated.",
        });
      }

      const revokedSession: SessionRecord = {
        ...session,
        revokedAtMs: command.nowMs,
      };

      const replacementSession: SessionRecord = {
        id: command.replacementSessionId,
        accountId: session.accountId,
        version: session.version + 1,
        createdAtMs: command.nowMs,
        expiresAtMs: command.nowMs + policy.sessionTtlMs,
        revokedAtMs: null,
      };

      const nextState: AuthMachineState = {
        ...state,
        sessionsById: {
          ...state.sessionsById,
          [command.sessionId]: revokedSession,
          [replacementSession.id]: replacementSession,
        },
      };

      return ok({
        state: nextState,
        event: {
          type: "SessionRotated",
          revokedSessionId: command.sessionId,
          session: replacementSession,
        },
      });
    }

    case "RevokeSession": {
      const session = state.sessionsById[command.sessionId];
      if (session === undefined) {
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

      const revokedSession: SessionRecord = {
        ...session,
        revokedAtMs: command.nowMs,
      };

      const nextState: AuthMachineState = {
        ...state,
        sessionsById: {
          ...state.sessionsById,
          [command.sessionId]: revokedSession,
        },
      };

      return ok({
        state: nextState,
        event: {
          type: "SessionRevoked",
          session: revokedSession,
        },
      });
    }
  }
}

export function checkAuthInvariants(
  state: AuthMachineState,
  previousState?: AuthMachineState,
): InvariantCheckResult {
  const violations: string[] = [];

  for (const [emailKey, user] of Object.entries(state.usersByEmail)) {
    if (emailKey !== user.email) {
      violations.push(`User key "${emailKey}" does not match user.email "${user.email}".`);
    }
    if (!isValidEmail(user.email) || user.email !== normalizeEmail(user.email)) {
      violations.push(`User "${user.id}" has non-normalized or invalid email "${user.email}".`);
    }
    if (!Number.isFinite(user.createdAtMs) || !Number.isFinite(user.updatedAtMs)) {
      violations.push(`User "${user.id}" has non-finite timestamps.`);
    } else if (user.updatedAtMs < user.createdAtMs) {
      violations.push(`User "${user.id}" updatedAtMs (${user.updatedAtMs}) < createdAtMs (${user.createdAtMs}).`);
    }
  }

  for (const [tokenKey, token] of Object.entries(state.tokensByHash)) {
    if (tokenKey !== token.tokenHash) {
      violations.push(`Token key "${tokenKey}" does not match tokenHash "${token.tokenHash}".`);
    }
    if (!isValidEmail(token.email) || token.email !== normalizeEmail(token.email)) {
      violations.push(`Token "${tokenKey}" has invalid or non-normalized email "${token.email}".`);
    }
    if (!Number.isFinite(token.createdAtMs) || !Number.isFinite(token.expiresAtMs)) {
      violations.push(`Token "${tokenKey}" has non-finite timestamps.`);
    } else if (token.expiresAtMs <= token.createdAtMs) {
      violations.push(`Token "${tokenKey}" expiresAtMs (${token.expiresAtMs}) <= createdAtMs (${token.createdAtMs}).`);
    }
    if (token.consumedAtMs !== null) {
      if (!Number.isFinite(token.consumedAtMs)) {
        violations.push(`Token "${tokenKey}" has non-finite consumedAtMs.`);
      } else if (token.consumedAtMs >= token.expiresAtMs) {
        violations.push(`Token "${tokenKey}" was consumed at or after expiration (${token.consumedAtMs} >= ${token.expiresAtMs}).`);
      }
    }
  }

  for (const [sessionKey, session] of Object.entries(state.sessionsById)) {
    if (sessionKey !== session.id) {
      violations.push(`Session key "${sessionKey}" does not match session.id "${session.id}".`);
    }
    if (!Number.isInteger(session.version) || session.version < 1) {
      violations.push(`Session "${sessionKey}" has invalid version ${session.version}.`);
    }
    if (!Number.isFinite(session.createdAtMs) || !Number.isFinite(session.expiresAtMs)) {
      violations.push(`Session "${sessionKey}" has non-finite timestamps.`);
    } else if (session.expiresAtMs <= session.createdAtMs) {
      violations.push(`Session "${sessionKey}" expiresAtMs (${session.expiresAtMs}) <= createdAtMs (${session.createdAtMs}).`);
    }
    if (session.revokedAtMs !== null) {
      if (!Number.isFinite(session.revokedAtMs)) {
        violations.push(`Session "${sessionKey}" has non-finite revokedAtMs.`);
      } else if (isSessionActive(session, session.revokedAtMs)) {
        violations.push(`Session "${sessionKey}" is revoked yet reported active.`);
      }
    }
  }

  for (const [credKey, passkey] of Object.entries(state.passkeysById)) {
    if (credKey !== passkey.credentialId) {
      violations.push(`Passkey key "${credKey}" does not match credentialId "${passkey.credentialId}".`);
    }
    if (!Number.isInteger(passkey.counter) || passkey.counter < 0) {
      violations.push(`Passkey "${credKey}" has invalid counter ${passkey.counter}.`);
    }
    if (!Number.isFinite(passkey.createdAtMs)) {
      violations.push(`Passkey "${credKey}" has non-finite createdAtMs.`);
    }
    if (passkey.lastUsedAtMs !== null) {
      if (!Number.isFinite(passkey.lastUsedAtMs)) {
        violations.push(`Passkey "${credKey}" has non-finite lastUsedAtMs.`);
      }
      if (passkey.counter <= 0) {
        violations.push(`Passkey "${credKey}" was used but counter is ${passkey.counter}.`);
      }
    }
  }

  if (previousState !== undefined) {
    // Single-use tokens: once consumed, a token must remain consumed with the same timestamp.
    for (const [tokenKey, prevToken] of Object.entries(previousState.tokensByHash)) {
      const nextToken = state.tokensByHash[tokenKey];
      if (nextToken === undefined) {
        violations.push(`Token "${tokenKey}" disappeared from state.`);
      } else if (prevToken.consumedAtMs !== null && nextToken.consumedAtMs !== prevToken.consumedAtMs) {
        violations.push(
          `Single-use violation: token "${tokenKey}" consumedAtMs changed from ${prevToken.consumedAtMs} to ${String(nextToken.consumedAtMs)}.`,
        );
      }
    }

    // Monotonic passkey counters: passkey counter must never decrease.
    for (const [credKey, prevPasskey] of Object.entries(previousState.passkeysById)) {
      const nextPasskey = state.passkeysById[credKey];
      if (nextPasskey === undefined) {
        violations.push(`Passkey "${credKey}" disappeared from state.`);
      } else if (nextPasskey.counter < prevPasskey.counter) {
        violations.push(
          `Passkey "${credKey}" counter regressed from ${prevPasskey.counter} to ${nextPasskey.counter}.`,
        );
      }
    }

    // No active revoked sessions: once revoked, a session must stay revoked.
    for (const [sessionKey, prevSession] of Object.entries(previousState.sessionsById)) {
      const nextSession = state.sessionsById[sessionKey];
      if (nextSession === undefined) {
        violations.push(`Session "${sessionKey}" disappeared from state.`);
      } else if (prevSession.revokedAtMs !== null && nextSession.revokedAtMs !== prevSession.revokedAtMs) {
        violations.push(
          `Revoked session "${sessionKey}" changed revokedAtMs from ${prevSession.revokedAtMs} to ${String(nextSession.revokedAtMs)}.`,
        );
      }
    }

    // User identity immutability.
    for (const [emailKey, prevUser] of Object.entries(previousState.usersByEmail)) {
      const nextUser = state.usersByEmail[emailKey];
      if (nextUser === undefined) {
        violations.push(`User "${emailKey}" disappeared from state.`);
      } else if (nextUser.id !== prevUser.id || nextUser.createdAtMs !== prevUser.createdAtMs) {
        violations.push(`User "${emailKey}" immutable fields changed.`);
      }
    }
  }

  return {
    ok: violations.length === 0,
    violations,
  };
}
