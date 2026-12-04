import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  DEFAULT_AUTH_POLICY,
  type AuthCommand,
  type AuthPolicy,
} from "@vaportown/contracts";
import {
  checkAuthInvariants,
  createEmptyAuthState,
  isValidEmail,
  normalizeEmail,
  stepAuthMachine,
} from "@vaportown/domain";

const PBT_POLICY: AuthPolicy = {
  magicLinkTtlMs: 60_000,
  sessionTtlMs: 300_000,
  maxRequestsPerWindow: 4,
  rateLimitWindowMs: 30_000,
};

const EMAIL_POOL = [
  "alice@example.com",
  "ALICE@Example.com",
  "  bob+tag@vaportown.dev ",
  "carol@sub.domain.org",
  "invalid-email",
  "",
];

const TOKEN_POOL = ["tok_1", "tok_2", "tok_3", "tok_4", "tok_5", "tok_6"];
const ACCOUNT_POOL = ["acct_1", "acct_2", "acct_3"];
const SESSION_POOL = ["sess_1", "sess_2", "sess_3", "sess_4", "sess_5", "sess_6", "sess_7"];
const CRED_POOL = ["cred_1", "cred_2", "cred_3"];

interface CommandStep {
  readonly deltaMs: number;
  readonly command: (nowMs: number) => AuthCommand;
}

const commandStepArb: fc.Arbitrary<CommandStep> = fc.oneof(
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 40_000 }),
    email: fc.constantFrom(...EMAIL_POOL),
    tokenHash: fc.constantFrom(...TOKEN_POOL),
  }).map(({ deltaMs, email, tokenHash }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "IssueMagicLink",
      email,
      tokenHash,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 80_000 }),
    tokenHash: fc.constantFrom(...TOKEN_POOL),
    newAccountId: fc.constantFrom(...ACCOUNT_POOL),
    newSessionId: fc.constantFrom(...SESSION_POOL),
  }).map(({ deltaMs, tokenHash, newAccountId, newSessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "VerifyMagicLink",
      tokenHash,
      newAccountId,
      newSessionId,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 10_000 }),
    accountId: fc.constantFrom(...ACCOUNT_POOL),
    credentialId: fc.constantFrom(...CRED_POOL),
    label: fc.constantFrom("Touch ID", "YubiKey", "  "),
  }).map(({ deltaMs, accountId, credentialId, label }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "RegisterPasskey",
      accountId,
      credentialId,
      publicKeyBase64Url: `pk_${credentialId}`,
      label,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 10_000 }),
    credentialId: fc.constantFrom(...CRED_POOL),
    nextCounter: fc.integer({ min: -1, max: 12 }),
    newSessionId: fc.constantFrom(...SESSION_POOL),
  }).map(({ deltaMs, credentialId, nextCounter, newSessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "VerifyPasskey",
      credentialId,
      nextCounter,
      newSessionId,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 120_000 }),
    sessionId: fc.constantFrom(...SESSION_POOL),
    replacementSessionId: fc.constantFrom(...SESSION_POOL),
  }).map(({ deltaMs, sessionId, replacementSessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "RotateSession",
      sessionId,
      replacementSessionId,
      nowMs,
    }),
  })),
  fc.record({
    deltaMs: fc.integer({ min: 0, max: 50_000 }),
    sessionId: fc.constantFrom(...SESSION_POOL),
  }).map(({ deltaMs, sessionId }) => ({
    deltaMs,
    command: (nowMs) => ({
      type: "RevokeSession",
      sessionId,
      nowMs,
    }),
  })),
);

describe("auth state-machine PBT", () => {
  it("preserves all invariants across arbitrary command sequences", () => {
    fc.assert(
      fc.property(fc.array(commandStepArb, { minLength: 1, maxLength: 60 }), (steps) => {
        let state = createEmptyAuthState();
        let nowMs = 100_000;

        for (const step of steps) {
          nowMs += step.deltaMs;
          const cmd = step.command(nowMs);
          const prevState = state;
          const res = stepAuthMachine(state, cmd, PBT_POLICY);

          if (res.ok) {
            state = res.value.state;
          }

          const inv = checkAuthInvariants(state, prevState);
          assert.equal(inv.ok, true, `Invariant violated: ${inv.violations.join("; ")}`);

          // Property: Every consumed magic link must reject re-verification with TOKEN_ALREADY_USED.
          for (const token of Object.values(state.tokensByHash)) {
            if (token.consumedAtMs !== null) {
              const replay = stepAuthMachine(
                state,
                {
                  type: "VerifyMagicLink",
                  tokenHash: token.tokenHash,
                  newAccountId: "acct_replay",
                  newSessionId: "sess_replay_unique",
                  nowMs: nowMs + 1,
                },
                PBT_POLICY,
              );
              assert.equal(replay.ok, false);
              if (!replay.ok) {
                assert.equal(replay.error.code, "TOKEN_ALREADY_USED");
              }
            }
          }

          // Property: Every revoked session must reject rotation with SESSION_REVOKED.
          for (const session of Object.values(state.sessionsById)) {
            if (session.revokedAtMs !== null) {
              const rot = stepAuthMachine(
                state,
                {
                  type: "RotateSession",
                  sessionId: session.id,
                  replacementSessionId: "sess_rot_unique",
                  nowMs: nowMs + 1,
                },
                PBT_POLICY,
              );
              assert.equal(rot.ok, false);
              if (!rot.ok) {
                assert.equal(rot.error.code, "SESSION_REVOKED");
              }
            }
          }

          // Property: Every passkey must reject counter <= current counter.
          for (const passkey of Object.values(state.passkeysById)) {
            const replay = stepAuthMachine(
              state,
              {
                type: "VerifyPasskey",
                credentialId: passkey.credentialId,
                nextCounter: passkey.counter,
                newSessionId: "sess_pk_unique",
                nowMs: nowMs + 1,
              },
              PBT_POLICY,
            );
            assert.equal(replay.ok, false);
            if (!replay.ok) {
              assert.equal(replay.error.code, "PASSKEY_COUNTER_REPLAY");
            }
          }
        }
      }),
      { numRuns: 200 },
    );
  });

  it("fuzzes email normalization idempotence and validation safety", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (raw) => {
        const once = normalizeEmail(raw);
        const twice = normalizeEmail(once);
        assert.equal(once, twice);
        assert.equal(isValidEmail(raw), isValidEmail(once));

        if (isValidEmail(raw)) {
          assert.ok(once.includes("@"));
          assert.equal(once.length <= 254, true);
          assert.equal(/\s/.test(once), false);
        }
      }),
      { numRuns: 500 },
    );

    const localArb = fc.stringMatching(/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,20}[a-zA-Z0-9]$/)
      .filter((s) => !s.includes(".."));
    const labelArb = fc.stringMatching(/^[a-zA-Z0-9]{1,12}$/);
    const tldArb = fc.stringMatching(/^[a-zA-Z]{2,8}$/);

    fc.assert(
      fc.property(localArb, labelArb, tldArb, (local, domain, tld) => {
        const email = `  ${local}@${domain}.${tld}  `;
        assert.equal(isValidEmail(email), true);
        assert.equal(normalizeEmail(email), `${local}@${domain}.${tld}`.toLowerCase());
      }),
      { numRuns: 300 },
    );
  });

  it("optionally runs differential check against Lean 4 oracle when built", () => {
    const oraclePath = resolve(
      process.cwd(),
      "specs/lean/.lake/build/bin/vaportown-oracle",
    );
    if (!existsSync(oraclePath)) {
      return;
    }

    const formatLeanCommand = (cmd: AuthCommand): string => {
      switch (cmd.type) {
        case "IssueMagicLink":
          return `ISSUE\t${cmd.email}\t${cmd.tokenHash}\t${cmd.nowMs}`;
        case "VerifyMagicLink":
          return `VERIFY_ML\t${cmd.tokenHash}\t${cmd.newAccountId}\t${cmd.newSessionId}\t${cmd.nowMs}`;
        case "RegisterPasskey":
          return `REG_PK\t${cmd.accountId}\t${cmd.credentialId}\t${cmd.nowMs}`;
        case "VerifyPasskey":
          return `VERIFY_PK\t${cmd.credentialId}\t${cmd.nextCounter}\t${cmd.newSessionId}\t${cmd.nowMs}`;
        case "RotateSession":
          return `ROTATE\t${cmd.sessionId}\t${cmd.replacementSessionId}\t${cmd.nowMs}`;
        case "RevokeSession":
          return `REVOKE\t${cmd.sessionId}\t${cmd.nowMs}`;
      }
    };

    const cleanEmailPool = ["alice@example.com", "bob@vaportown.dev"];
    const cleanStepArb: fc.Arbitrary<CommandStep> = fc.oneof(
      fc
        .record({
          deltaMs: fc.integer({ min: 1, max: 30_000 }),
          email: fc.constantFrom(...cleanEmailPool),
          tokenHash: fc.constantFrom(...TOKEN_POOL),
        })
        .map(({ deltaMs, email, tokenHash }) => ({
          deltaMs,
          command: (nowMs) => ({ type: "IssueMagicLink", email, tokenHash, nowMs }),
        })),
      fc
        .record({
          deltaMs: fc.integer({ min: 1, max: 30_000 }),
          tokenHash: fc.constantFrom(...TOKEN_POOL),
          newAccountId: fc.constantFrom(...ACCOUNT_POOL),
          newSessionId: fc.constantFrom(...SESSION_POOL),
        })
        .map(({ deltaMs, tokenHash, newAccountId, newSessionId }) => ({
          deltaMs,
          command: (nowMs) => ({
            type: "VerifyMagicLink",
            tokenHash,
            newAccountId,
            newSessionId,
            nowMs,
          }),
        })),
      fc
        .record({
          deltaMs: fc.integer({ min: 1, max: 10_000 }),
          accountId: fc.constantFrom(...ACCOUNT_POOL),
          credentialId: fc.constantFrom(...CRED_POOL),
        })
        .map(({ deltaMs, accountId, credentialId }) => ({
          deltaMs,
          command: (nowMs) => ({
            type: "RegisterPasskey",
            accountId,
            credentialId,
            publicKeyBase64Url: "pk",
            label: "Key",
            nowMs,
          }),
        })),
      fc
        .record({
          deltaMs: fc.integer({ min: 1, max: 10_000 }),
          credentialId: fc.constantFrom(...CRED_POOL),
          nextCounter: fc.integer({ min: 0, max: 8 }),
          newSessionId: fc.constantFrom(...SESSION_POOL),
        })
        .map(({ deltaMs, credentialId, nextCounter, newSessionId }) => ({
          deltaMs,
          command: (nowMs) => ({
            type: "VerifyPasskey",
            credentialId,
            nextCounter,
            newSessionId,
            nowMs,
          }),
        })),
      fc
        .record({
          deltaMs: fc.integer({ min: 1, max: 50_000 }),
          sessionId: fc.constantFrom(...SESSION_POOL),
          replacementSessionId: fc.constantFrom(...SESSION_POOL),
        })
        .map(({ deltaMs, sessionId, replacementSessionId }) => ({
          deltaMs,
          command: (nowMs) => ({
            type: "RotateSession",
            sessionId,
            replacementSessionId,
            nowMs,
          }),
        })),
      fc
        .record({
          deltaMs: fc.integer({ min: 1, max: 20_000 }),
          sessionId: fc.constantFrom(...SESSION_POOL),
        })
        .map(({ deltaMs, sessionId }) => ({
          deltaMs,
          command: (nowMs) => ({ type: "RevokeSession", sessionId, nowMs }),
        })),
    );

    fc.assert(
      fc.property(fc.array(cleanStepArb, { minLength: 1, maxLength: 30 }), (steps) => {
        let state = createEmptyAuthState();
        let nowMs = 1_000;
        const tsOutcomes: ("OK" | "ERR")[] = [];
        const lines: string[] = [];

        for (const step of steps) {
          nowMs += step.deltaMs;
          const cmd = step.command(nowMs);
          lines.push(formatLeanCommand(cmd));
          const res = stepAuthMachine(state, cmd, DEFAULT_AUTH_POLICY);
          if (res.ok) {
            state = res.value.state;
            tsOutcomes.push("OK");
          } else {
            tsOutcomes.push("ERR");
          }
        }

        const proc = spawnSync(oraclePath, {
          input: `${lines.join("\n")}\n`,
          encoding: "utf8",
          timeout: 5_000,
        });
        assert.equal(proc.status, 0, `Lean oracle failed: ${proc.stderr}`);
        const oracleOutcomes = proc.stdout
          .trim()
          .split("\n")
          .filter((l) => l.length > 0)
          .map((l) => (l.startsWith("OK") ? "OK" : "ERR"));

        assert.deepEqual(oracleOutcomes, tsOutcomes);
      }),
      { numRuns: 40 },
    );
  });
});
