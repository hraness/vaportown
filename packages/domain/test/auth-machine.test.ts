import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import {
  DEFAULT_AUTH_POLICY,
  err,
  ok,
  type AuthError,
  type AuthMachineState,
  type AuthPolicy,
  type AuthStorePort,
  type ClockPort,
  type CryptoPort,
  type DocPage,
  type EmailMessage,
  type EmailPort,
  type MagicLinkRecord,
  type PasskeyRecord,
  type Result,
  type RngPort,
  type SessionRecord,
  type SiteMeta,
  type UserRecord,
} from "@vaportown/contracts";
import {
  checkAuthInvariants,
  createAuthService,
  createEmptyAuthState,
  isValidEmail,
  normalizeEmail,
  renderDocMarkdown,
  renderLlmsTxt,
  renderMagicLinkEmail,
  renderSitemapXml,
  stepAuthMachine,
} from "../src/index.js";

describe("email normalization & validation", () => {
  it("normalizes whitespace and casing", () => {
    assert.equal(normalizeEmail("  Alice+Tag@Example.COM \n"), "alice+tag@example.com");
  });

  it("validates standard emails and rejects malformed ones", () => {
    assert.equal(isValidEmail("alice@vaportown.dev"), true);
    assert.equal(isValidEmail("  Bob.Smith+ci@sub.example.co.uk "), true);

    for (const invalid of [
      "",
      "   ",
      "not-an-email",
      "@example.com",
      "alice@",
      "alice@localhost",
      "alice@example.c",
      "alice..bob@example.com",
      ".alice@example.com",
      "alice.@example.com",
      "alice@-example.com",
      "alice@example-.com",
      "alice bob@example.com",
      "alice@exam@ple.com",
    ]) {
      assert.equal(isValidEmail(invalid), false, `expected "${invalid}" to be invalid`);
    }
  });
});

describe("stepAuthMachine", () => {
  const policy: AuthPolicy = {
    magicLinkTtlMs: 60_000,
    sessionTtlMs: 3_600_000,
    maxRequestsPerWindow: 2,
    rateLimitWindowMs: 120_000,
  };

  it("handles IssueMagicLink happy path, invalid email, duplicate token, and rate limiting", () => {
    const s0 = createEmptyAuthState();

    const invalid = stepAuthMachine(
      s0,
      { type: "IssueMagicLink", email: "bad-email", tokenHash: "h1", nowMs: 1_000 },
      policy,
    );
    assert.equal(invalid.ok, false);
    if (!invalid.ok) {
      assert.equal(invalid.error.code, "INVALID_EMAIL");
    }

    const r1 = stepAuthMachine(
      s0,
      { type: "IssueMagicLink", email: "  Alice@Example.com ", tokenHash: "h1", nowMs: 1_000 },
      policy,
    );
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    assert.equal(r1.value.event.type, "MagicLinkIssued");
    assert.equal(checkAuthInvariants(r1.value.state, s0).ok, true);

    const dup = stepAuthMachine(
      r1.value.state,
      { type: "IssueMagicLink", email: "alice@example.com", tokenHash: "h1", nowMs: 2_000 },
      policy,
    );
    assert.equal(dup.ok, false);
    if (!dup.ok) {
      assert.equal(dup.error.code, "INVALID_TOKEN");
    }

    const r2 = stepAuthMachine(
      r1.value.state,
      { type: "IssueMagicLink", email: "alice@example.com", tokenHash: "h2", nowMs: 2_000 },
      policy,
    );
    assert.equal(r2.ok, true);
    if (!r2.ok) return;

    const limited = stepAuthMachine(
      r2.value.state,
      { type: "IssueMagicLink", email: "ALICE@example.com", tokenHash: "h3", nowMs: 3_000 },
      policy,
    );
    assert.equal(limited.ok, false);
    if (!limited.ok) {
      assert.equal(limited.error.code, "RATE_LIMITED");
    }

    // After rate limit window passes, issuing succeeds again.
    const r3 = stepAuthMachine(
      r2.value.state,
      {
        type: "IssueMagicLink",
        email: "alice@example.com",
        tokenHash: "h3",
        nowMs: 123_000,
      },
      policy,
    );
    assert.equal(r3.ok, true);
  });

  it("enforces single-use and expiration on VerifyMagicLink", () => {
    const s0 = createEmptyAuthState();
    const issued = stepAuthMachine(
      s0,
      { type: "IssueMagicLink", email: "alice@example.com", tokenHash: "tok1", nowMs: 10_000 },
      policy,
    );
    assert.equal(issued.ok, true);
    if (!issued.ok) return;

    const missing = stepAuthMachine(
      issued.value.state,
      {
        type: "VerifyMagicLink",
        tokenHash: "unknown",
        newAccountId: "acct_1",
        newSessionId: "sess_1",
        nowMs: 11_000,
      },
      policy,
    );
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.error.code, "INVALID_TOKEN");

    const expired = stepAuthMachine(
      issued.value.state,
      {
        type: "VerifyMagicLink",
        tokenHash: "tok1",
        newAccountId: "acct_1",
        newSessionId: "sess_1",
        nowMs: 70_000, // exact expiry: 10_000 + 60_000
      },
      policy,
    );
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.error.code, "EXPIRED_TOKEN");

    const verified = stepAuthMachine(
      issued.value.state,
      {
        type: "VerifyMagicLink",
        tokenHash: "tok1",
        newAccountId: "acct_1",
        newSessionId: "sess_1",
        nowMs: 20_000,
      },
      policy,
    );
    assert.equal(verified.ok, true);
    if (!verified.ok) return;
    assert.equal(verified.value.event.type, "MagicLinkVerified");
    if (verified.value.event.type === "MagicLinkVerified") {
      assert.equal(verified.value.event.createdUser, true);
      assert.equal(verified.value.event.user.id, "acct_1");
      assert.equal(verified.value.event.session.version, 1);
    }
    assert.equal(checkAuthInvariants(verified.value.state, issued.value.state).ok, true);

    const replay = stepAuthMachine(
      verified.value.state,
      {
        type: "VerifyMagicLink",
        tokenHash: "tok1",
        newAccountId: "acct_2",
        newSessionId: "sess_2",
        nowMs: 21_000,
      },
      policy,
    );
    assert.equal(replay.ok, false);
    if (!replay.ok) assert.equal(replay.error.code, "TOKEN_ALREADY_USED");
  });

  it("handles RegisterPasskey and VerifyPasskey with strict monotonic counter", () => {
    const s0 = createEmptyAuthState();
    const reg = stepAuthMachine(
      s0,
      {
        type: "RegisterPasskey",
        accountId: "acct_1",
        credentialId: "cred_1",
        publicKeyBase64Url: "pk_base64url",
        label: "Touch ID",
        nowMs: 1_000,
      },
      policy,
    );
    assert.equal(reg.ok, true);
    if (!reg.ok) return;

    const missing = stepAuthMachine(
      reg.value.state,
      {
        type: "VerifyPasskey",
        credentialId: "cred_missing",
        nextCounter: 1,
        newSessionId: "sess_1",
        nowMs: 2_000,
      },
      policy,
    );
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.error.code, "PASSKEY_NOT_FOUND");

    const zeroReplay = stepAuthMachine(
      reg.value.state,
      {
        type: "VerifyPasskey",
        credentialId: "cred_1",
        nextCounter: 0,
        newSessionId: "sess_1",
        nowMs: 2_000,
      },
      policy,
    );
    assert.equal(zeroReplay.ok, false);
    if (!zeroReplay.ok) assert.equal(zeroReplay.error.code, "PASSKEY_COUNTER_REPLAY");

    const v1 = stepAuthMachine(
      reg.value.state,
      {
        type: "VerifyPasskey",
        credentialId: "cred_1",
        nextCounter: 5,
        newSessionId: "sess_1",
        nowMs: 2_000,
      },
      policy,
    );
    assert.equal(v1.ok, true);
    if (!v1.ok) return;
    assert.equal(checkAuthInvariants(v1.value.state, reg.value.state).ok, true);

    const replayEqual = stepAuthMachine(
      v1.value.state,
      {
        type: "VerifyPasskey",
        credentialId: "cred_1",
        nextCounter: 5,
        newSessionId: "sess_2",
        nowMs: 3_000,
      },
      policy,
    );
    assert.equal(replayEqual.ok, false);
    if (!replayEqual.ok) assert.equal(replayEqual.error.code, "PASSKEY_COUNTER_REPLAY");

    const replayLower = stepAuthMachine(
      v1.value.state,
      {
        type: "VerifyPasskey",
        credentialId: "cred_1",
        nextCounter: 3,
        newSessionId: "sess_2",
        nowMs: 3_000,
      },
      policy,
    );
    assert.equal(replayLower.ok, false);
    if (!replayLower.ok) assert.equal(replayLower.error.code, "PASSKEY_COUNTER_REPLAY");
  });

  it("handles RotateSession and RevokeSession including missing, expired, and revoked errors", () => {
    let state = createEmptyAuthState();
    const issued = stepAuthMachine(
      state,
      { type: "IssueMagicLink", email: "alice@example.com", tokenHash: "t1", nowMs: 1_000 },
      policy,
    );
    assert.equal(issued.ok, true);
    if (!issued.ok) return;
    state = issued.value.state;

    const verified = stepAuthMachine(
      state,
      {
        type: "VerifyMagicLink",
        tokenHash: "t1",
        newAccountId: "acct_1",
        newSessionId: "sess_1",
        nowMs: 2_000,
      },
      policy,
    );
    assert.equal(verified.ok, true);
    if (!verified.ok) return;
    state = verified.value.state;

    const missingRotate = stepAuthMachine(
      state,
      {
        type: "RotateSession",
        sessionId: "sess_nope",
        replacementSessionId: "sess_2",
        nowMs: 3_000,
      },
      policy,
    );
    assert.equal(missingRotate.ok, false);
    if (!missingRotate.ok) assert.equal(missingRotate.error.code, "SESSION_NOT_FOUND");

    const expiredRotate = stepAuthMachine(
      state,
      {
        type: "RotateSession",
        sessionId: "sess_1",
        replacementSessionId: "sess_2",
        nowMs: 2_000 + policy.sessionTtlMs,
      },
      policy,
    );
    assert.equal(expiredRotate.ok, false);
    if (!expiredRotate.ok) assert.equal(expiredRotate.error.code, "SESSION_EXPIRED");

    const rotated = stepAuthMachine(
      state,
      {
        type: "RotateSession",
        sessionId: "sess_1",
        replacementSessionId: "sess_2",
        nowMs: 5_000,
      },
      policy,
    );
    assert.equal(rotated.ok, true);
    if (!rotated.ok) return;
    assert.equal(checkAuthInvariants(rotated.value.state, state).ok, true);
    if (rotated.value.event.type === "SessionRotated") {
      assert.equal(rotated.value.event.session.version, 2);
      assert.equal(rotated.value.event.revokedSessionId, "sess_1");
    }

    // Old session cannot be rotated again.
    const rotateOld = stepAuthMachine(
      rotated.value.state,
      {
        type: "RotateSession",
        sessionId: "sess_1",
        replacementSessionId: "sess_3",
        nowMs: 6_000,
      },
      policy,
    );
    assert.equal(rotateOld.ok, false);
    if (!rotateOld.ok) assert.equal(rotateOld.error.code, "SESSION_REVOKED");

    // Revoke replacement session, then attempt double-revoke.
    const revoked = stepAuthMachine(
      rotated.value.state,
      { type: "RevokeSession", sessionId: "sess_2", nowMs: 7_000 },
      policy,
    );
    assert.equal(revoked.ok, true);
    if (!revoked.ok) return;
    assert.equal(checkAuthInvariants(revoked.value.state, rotated.value.state).ok, true);

    const doubleRevoke = stepAuthMachine(
      revoked.value.state,
      { type: "RevokeSession", sessionId: "sess_2", nowMs: 8_000 },
      policy,
    );
    assert.equal(doubleRevoke.ok, false);
    if (!doubleRevoke.ok) assert.equal(doubleRevoke.error.code, "SESSION_REVOKED");
  });

  it("detects invariant violations on corrupted states", () => {
    const corrupted: AuthMachineState = {
      usersByEmail: {
        "alice@example.com": {
          id: "acct_1",
          email: "alice@example.com",
          createdAtMs: 500,
          updatedAtMs: 100,
        },
      },
      tokensByHash: {
        t1: {
          tokenHash: "t1",
          email: "alice@example.com",
          createdAtMs: 100,
          expiresAtMs: 200,
          consumedAtMs: 250,
        },
      },
      sessionsById: {
        s1: {
          id: "s1",
          accountId: "acct_1",
          version: 0,
          createdAtMs: 100,
          expiresAtMs: 100,
          revokedAtMs: null,
        },
      },
      passkeysById: {
        p1: {
          credentialId: "p1",
          accountId: "acct_1",
          publicKeyBase64Url: "pk",
          counter: -1,
          label: "Bad",
          createdAtMs: 100,
          lastUsedAtMs: 150,
        },
      },
      requestTimestampsByEmail: {},
    };

    const res = checkAuthInvariants(corrupted);
    assert.equal(res.ok, false);
    assert.ok(res.violations.length >= 4);
  });
});

describe("createAuthService", () => {
  function createInMemoryHarness(opts: { failEmail?: boolean } = {}) {
    let now = 1_000_000;
    let idSeq = 0;
    const usersByEmail = new Map<string, UserRecord>();
    const usersById = new Map<string, UserRecord>();
    const tokens = new Map<string, MagicLinkRecord>();
    const sessions = new Map<string, SessionRecord>();
    const passkeys = new Map<string, PasskeyRecord>();
    const sentEmails: EmailMessage[] = [];

    const clock: ClockPort = { nowMs: () => now };
    const rng: RngPort = {
      randomId: (prefix) => `${prefix}_${++idSeq}`,
      randomTokenHex: (bytes = 32) => `tok_${++idSeq}_${"a".repeat(Math.max(1, bytes))}`,
    };
    const crypto: CryptoPort = {
      sha256Hex: async (input) => createHash("sha256").update(input).digest("hex"),
    };
    const email: EmailPort = {
      send: async (message) => {
        if (opts.failEmail) {
          return err({
            code: "EMAIL_DELIVERY_FAILED",
            message: "SMTP unavailable",
          });
        }
        sentEmails.push(message);
        return ok({ messageId: `msg_${sentEmails.length}` });
      },
    };
    const store: AuthStorePort = {
      getUserByEmail: async (e) => usersByEmail.get(e) ?? null,
      getUserById: async (id) => usersById.get(id) ?? null,
      upsertUser: async (u) => {
        usersByEmail.set(u.email, u);
        usersById.set(u.id, u);
      },
      countRecentMagicLinks: async (e, sinceMs) => {
        let count = 0;
        for (const t of tokens.values()) {
          if (t.email === e && t.createdAtMs >= sinceMs) count++;
        }
        return count;
      },
      insertMagicLink: async (r) => {
        tokens.set(r.tokenHash, r);
      },
      consumeMagicLinkAtomic: async (tokenHash, nowMs): Promise<Result<MagicLinkRecord, AuthError>> => {
        const rec = tokens.get(tokenHash);
        if (!rec) return err({ code: "INVALID_TOKEN", message: "Not found" });
        if (rec.consumedAtMs !== null) {
          return err({ code: "TOKEN_ALREADY_USED", message: "Already used" });
        }
        if (nowMs >= rec.expiresAtMs) {
          return err({ code: "EXPIRED_TOKEN", message: "Expired" });
        }
        const updated: MagicLinkRecord = { ...rec, consumedAtMs: nowMs };
        tokens.set(tokenHash, updated);
        return ok(updated);
      },
      insertSession: async (s) => {
        sessions.set(s.id, s);
      },
      getSession: async (id) => sessions.get(id) ?? null,
      revokeSession: async (id, nowMs) => {
        const s = sessions.get(id);
        if (!s || s.revokedAtMs !== null) return false;
        sessions.set(id, { ...s, revokedAtMs: nowMs });
        return true;
      },
      rotateSessionAtomic: async (oldId, newSession, nowMs) => {
        const s = sessions.get(oldId);
        if (!s) return err({ code: "SESSION_NOT_FOUND", message: "Not found" });
        if (s.revokedAtMs !== null) return err({ code: "SESSION_REVOKED", message: "Revoked" });
        if (nowMs >= s.expiresAtMs) return err({ code: "SESSION_EXPIRED", message: "Expired" });
        sessions.set(oldId, { ...s, revokedAtMs: nowMs });
        sessions.set(newSession.id, newSession);
        return ok(newSession);
      },
      insertPasskey: async (p) => {
        passkeys.set(p.credentialId, p);
      },
      getPasskey: async (credId) => passkeys.get(credId) ?? null,
      listPasskeysByAccount: async (accountId) =>
        [...passkeys.values()].filter((p) => p.accountId === accountId),
      updatePasskeyCounterAtomic: async (credId, expectedMinCounter, nextCounter, nowMs) => {
        const p = passkeys.get(credId);
        if (!p || p.counter !== expectedMinCounter || nextCounter <= p.counter) return false;
        passkeys.set(credId, { ...p, counter: nextCounter, lastUsedAtMs: nowMs });
        return true;
      },
    };

    const service = createAuthService({
      store,
      email,
      clock,
      rng,
      crypto,
      config: {
        appOrigin: "https://vaportown.dev",
        emailFrom: "auth@vaportown.dev",
        authMode: "dev",
      },
      policy: DEFAULT_AUTH_POLICY,
    });

    return {
      service,
      sentEmails,
      advanceMs: (delta: number) => {
        now += delta;
      },
    };
  }

  it("runs full magic-link, passkey, session rotation, and revocation flow", async () => {
    const h = createInMemoryHarness();

    const req = await h.service.requestMagicLink("  User@VaporTown.dev ");
    assert.equal(req.ok, true);
    if (!req.ok) return;
    assert.equal(req.value.email, "user@vaportown.dev");
    assert.ok(req.value.devToken);
    assert.equal(h.sentEmails.length, 1);

    const ver = await h.service.verifyMagicLink(req.value.devToken);
    assert.equal(ver.ok, true);
    if (!ver.ok) return;
    assert.equal(ver.value.createdUser, true);

    const me = await h.service.getSessionUser(ver.value.session.id);
    assert.equal(me.ok, true);
    if (me.ok) assert.equal(me.value.user.email, "user@vaportown.dev");

    const pk = await h.service.registerPasskey(
      ver.value.user.id,
      "cred_abc",
      "pub_xyz",
      "MacBook",
    );
    assert.equal(pk.ok, true);

    const pkVer = await h.service.verifyPasskeyAssertion("cred_abc", 1);
    assert.equal(pkVer.ok, true);
    if (!pkVer.ok) return;
    assert.equal(pkVer.value.passkey.counter, 1);

    const replay = await h.service.verifyPasskeyAssertion("cred_abc", 1);
    assert.equal(replay.ok, false);
    if (!replay.ok) assert.equal(replay.error.code, "PASSKEY_COUNTER_REPLAY");

    const rot = await h.service.rotateSession(pkVer.value.session.id);
    assert.equal(rot.ok, true);
    if (!rot.ok) return;
    assert.equal(rot.value.version, 2);

    const oldLookup = await h.service.getSessionUser(pkVer.value.session.id);
    assert.equal(oldLookup.ok, false);
    if (!oldLookup.ok) assert.equal(oldLookup.error.code, "SESSION_REVOKED");

    const rev = await h.service.revokeSession(rot.value.id);
    assert.equal(rev.ok, true);

    const afterRev = await h.service.getSessionUser(rot.value.id);
    assert.equal(afterRev.ok, false);
    if (!afterRev.ok) assert.equal(afterRev.error.code, "SESSION_REVOKED");
  });

  it("propagates EMAIL_DELIVERY_FAILED when email port fails", async () => {
    const h = createInMemoryHarness({ failEmail: true });
    const req = await h.service.requestMagicLink("alice@example.com");
    assert.equal(req.ok, false);
    if (!req.ok) assert.equal(req.error.code, "EMAIL_DELIVERY_FAILED");
  });
});

describe("email templates & docs renderers", () => {
  it("renders magic-link email in Swiss editorial palette with HTML escaping", () => {
    const msg = renderMagicLinkEmail({
      to: "alice@example.com",
      from: "auth@vaportown.dev",
      verifyUrl: 'https://vaportown.dev/auth/verify?token=abc&x="1"<script>',
      expiresInMinutes: 15,
      appOrigin: "https://vaportown.dev",
    });

    assert.equal(msg.to, "alice@example.com");
    assert.ok(msg.html.includes("#232323"));
    assert.ok(msg.html.includes("#ededeb"));
    assert.ok(msg.html.includes("<pre "));
    assert.equal(msg.html.includes("<script>"), false);
    assert.ok(msg.html.includes("&lt;script&gt;"));
    assert.ok(msg.text.includes("https://vaportown.dev/auth/verify?token=abc"));
  });

  it("renders doc markdown, llms.txt, and sitemap.xml", () => {
    const site: SiteMeta = {
      name: "VaporTown",
      domain: "vaportown.dev",
      url: "https://vaportown.dev",
      repoUrl: "https://github.com/vaportown/vaportown",
      tagline: "Verified passwordless auth.",
      description: "Clean-room magic link and passkey authentication.",
      licenseLabel: "MIT",
    };

    const page: DocPage = {
      slug: "auth-protocol",
      path: "/docs/auth-protocol",
      mdPath: "/docs/auth-protocol.md",
      navLabel: "Auth Protocol",
      group: "Architecture",
      title: "Authentication Protocol",
      description: "Pure state machine for magic links and passkeys.",
      eyebrow: "Architecture",
      sections: [
        {
          id: "overview",
          heading: "State Machine",
          paragraphs: ["All transitions are pure and deterministic."],
          bullets: ["Single-use magic links", "Monotonic passkey counters"],
          table: {
            headers: ["Command", "Effect"],
            rows: [["IssueMagicLink", "Creates hashed token"]],
          },
          terminal: {
            title: "Run tests",
            commands: ["npm run test:all"],
          },
          callout: "Verified via PBT, DST, TLA+, and Lean 4.",
        },
      ],
    };

    const md = renderDocMarkdown(page, site);
    assert.ok(md.startsWith("# Authentication Protocol\n"));
    assert.ok(md.includes("## State Machine"));
    assert.ok(md.includes("| Command | Effect |"));
    assert.ok(md.includes("```sh\n# Run tests\nnpm run test:all\n```"));
    assert.ok(md.includes("> **Note:** Verified via PBT, DST, TLA+, and Lean 4."));

    const llms = renderLlmsTxt([page], site);
    assert.ok(llms.includes("# VaporTown"));
    assert.ok(llms.includes("## Architecture"));
    assert.ok(llms.includes("https://vaportown.dev/docs/auth-protocol.md"));

    const sitemap = renderSitemapXml([page], site, ["/", "/login", "/docs/auth-protocol"]);
    assert.ok(sitemap.includes('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(sitemap.includes("<loc>https://vaportown.dev/</loc>"));
    assert.ok(sitemap.includes("<loc>https://vaportown.dev/docs/auth-protocol</loc>"));
    assert.ok(sitemap.includes("<loc>https://vaportown.dev/docs/auth-protocol.md</loc>"));
    // Deduplicated
    assert.equal(
      sitemap.match(/<loc>https:\/\/vaportown\.dev\/docs\/auth-protocol<\/loc>/g)?.length,
      1,
    );
  });
});
