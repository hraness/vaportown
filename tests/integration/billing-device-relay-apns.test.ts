import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1ResultLike,
} from "@vaportown/db";
import worker, { UserPoolDO, type WorkerEnv } from "../../apps/web/src/worker.ts";
import {
  buildPushForPoolEvent,
  getApnsJwt,
  sendApnsPush,
  type ApnsConfig,
  type ApnsJwtCacheEntry,
} from "../../apps/web/src/server/apns.ts";
import {
  computeStripeSignatureHmac,
  verifyStripeWebhookSignature,
} from "../../apps/web/src/server/stripe.ts";
import type {
  DurableObjectNamespaceLike,
  WebSocketLike,
  WebSocketPairLike,
} from "../../apps/web/src/server/user-pool-do.ts";

function createSqliteD1Shim(): { db: DatabaseSync; d1: D1DatabaseLike } {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_init_auth.sql", "0002_billing_relay_push.sql"]) {
    const sql = readFileSync(
      resolve(process.cwd(), "packages/db/migrations", file),
      "utf8",
    );
    db.exec(sql);
  }

  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = db
        .prepare(sql)
        .get(...(bound as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName !== undefined) return (row[colName] ?? null) as T | null;
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
      const rows = db.prepare(sql).all(...(bound as never[])) as T[];
      return { success: true, results: rows, meta: { changes: 0 } };
    },
    async run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
      const res = db.prepare(sql).run(...(bound as never[]));
      return {
        success: true,
        results: [],
        meta: {
          changes: Number(res.changes),
          last_row_id: Number(res.lastInsertRowid),
        },
      };
    },
    async raw<T = unknown[]>(): Promise<T[]> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...(bound as never[])) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r)) as T[];
    },
  });

  const d1: D1DatabaseLike = {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: readonly D1PreparedStatementLike[]) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const out: D1ResultLike<T>[] = [];
        for (const s of statements) {
          out.push(await s.run<T>());
        }
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
    async exec(query: string) {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
  };

  return { db, d1 };
}

class MockWebSocket implements WebSocketLike {
  peer: MockWebSocket | null = null;
  closed = false;
  readonly sent: string[] = [];
  private readonly messageListeners: Array<(ev: { data: unknown }) => void> = [];
  private readonly closeListeners: Array<() => void> = [];

  accept(): void {
    // no-op
  }

  send(data: string): void {
    if (this.closed) throw new Error("WebSocket is closed");
    this.sent.push(data);
    if (this.peer && !this.peer.closed) {
      for (const listener of this.peer.messageListeners) {
        listener({ data });
      }
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.closeListeners) {
      listener();
    }
    if (this.peer && !this.peer.closed) {
      this.peer.close();
    }
  }

  addEventListener(type: "message", listener: (ev: { data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
  addEventListener(type: string, listener: unknown): void {
    if (type === "message") {
      this.messageListeners.push(listener as (ev: { data: unknown }) => void);
    } else if (type === "close") {
      this.closeListeners.push(listener as () => void);
    }
  }
}

function createMockWebSocketPair(): WebSocketPairLike & {
  0: MockWebSocket;
  1: MockWebSocket;
} {
  const client = new MockWebSocket();
  const server = new MockWebSocket();
  client.peer = server;
  server.peer = client;
  return { 0: client, 1: server };
}

async function generateTestApnsKeyPair(): Promise<{
  pem: string;
  publicKey: CryptoKey;
}> {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  const b64 = Buffer.from(pkcs8).toString("base64");
  const lines = b64.match(/.{1,64}/g)?.join("\n") ?? b64;
  // Construct PEM dynamically without embedding a literal private-key header string.
  const tag = ["PRIVATE", "KEY"].join(" ");
  const pem = `-----BEGIN ${tag}-----\n${lines}\n-----END ${tag}-----`;
  return { pem, publicKey: pair.publicKey };
}

async function signInTestUser(
  env: WorkerEnv,
  email: string,
): Promise<{ cookie: string; userId: string }> {
  const reqRes = await worker.fetch(
    new Request("https://vapor.town/api/auth/magic-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    }),
    env,
  );
  assert.equal(reqRes.status, 200);
  const reqBody = (await reqRes.json()) as {
    devPreview?: { token: string };
  };
  assert.ok(reqBody.devPreview?.token);

  const verifyRes = await worker.fetch(
    new Request("https://vapor.town/api/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: reqBody.devPreview.token }),
    }),
    env,
  );
  assert.equal(verifyRes.status, 200);
  const setCookie = verifyRes.headers.get("set-cookie");
  assert.ok(setCookie);
  const verifyBody = (await verifyRes.json()) as { user: { id: string } };
  return { cookie: setCookie.split(";")[0]!, userId: verifyBody.user.id };
}

describe("AUTH_MODE fix + Stripe billing + Device Auth + Cloud Relay + APNs", () => {
  it("treats both AUTH_MODE=live and AUTH_MODE=production as live", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      for (const mode of ["live", "production"]) {
        const res = await worker.fetch(
          new Request("https://vapor.town/api/auth/session"),
          {
            DB: d1,
            APP_ORIGIN: "https://vapor.town",
            EMAIL_FROM: "auth@vapor.town",
            AUTH_MODE: mode,
          },
        );
        assert.equal(res.status, 200);
        const body = (await res.json()) as { authMode: string };
        assert.equal(body.authMode, "live");
      }
    } finally {
      db.close();
    }
  });

  it("verifies Stripe webhook HMAC-SHA256 signatures with tolerance and key rotation", async () => {
    const secret = "test_stripe_webhook_signing_secret_001";
    const payload = JSON.stringify({ id: "evt_1", type: "invoice.paid" });
    const nowSecs = 1_750_000_000;

    const validHmac = await computeStripeSignatureHmac(`${nowSecs}.${payload}`, secret);
    const header = `t=${nowSecs},v1=deadbeef,v1=${validHmac}`;

    assert.equal(
      await verifyStripeWebhookSignature(payload, header, secret, nowSecs + 120),
      true,
    );
    // Tampered payload rejected
    assert.equal(
      await verifyStripeWebhookSignature(payload + " ", header, secret, nowSecs),
      false,
    );
    // Expired (> 5 min tolerance) rejected
    assert.equal(
      await verifyStripeWebhookSignature(payload, header, secret, nowSecs + 301),
      false,
    );
    // Wrong secret rejected
    assert.equal(
      await verifyStripeWebhookSignature(payload, header, "wrong_secret", nowSecs),
      false,
    );
  });

  it("runs Stripe checkout, portal, and webhook state transitions end-to-end", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const stripeCalls: Array<{ url: string; body: string }> = [];
      const mockFetch: typeof fetch = async (input, init) => {
        const url = String(input);
        const body = typeof init?.body === "string" ? init.body : "";
        stripeCalls.push({ url, body });

        if (url.endsWith("/v1/customers")) {
          return new Response(JSON.stringify({ id: "cus_test_123" }), { status: 200 });
        }
        if (url.endsWith("/v1/checkout/sessions")) {
          return new Response(
            JSON.stringify({
              id: "cs_test_123",
              url: "https://checkout.stripe.com/c/pay/cs_test_123",
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/v1/billing_portal/sessions")) {
          return new Response(
            JSON.stringify({
              id: "bps_test_123",
              url: "https://billing.stripe.com/p/session/bps_test_123",
            }),
            { status: 200 },
          );
        }
        return new Response("Not Found", { status: 404 });
      };

      const webhookSecret = "test_webhook_secret_for_integration";
      const env: WorkerEnv = {
        DB: d1,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
        STRIPE_SECRET_KEY: "sk_test_mock_key_value",
        STRIPE_WEBHOOK_SECRET: webhookSecret,
        STRIPE_PRICE_ID: "price_vapor_pro_monthly",
        STRIPE_PORTAL_CONFIG_ID: "bpc_test_config",
        __fetchImpl: mockFetch,
      };

      const { cookie, userId } = await signInTestUser(env, "pro@vapor.town");

      // Initial billing status is free/inactive
      const status1 = await worker.fetch(
        new Request("https://vapor.town/api/billing/status", {
          headers: { cookie },
        }),
        env,
      );
      assert.equal(status1.status, 200);
      assert.deepEqual(await status1.json(), {
        plan: "free",
        status: "inactive",
        active: false,
        currentPeriodEndMs: null,
        cancelAtPeriodEnd: false,
        priceMonthlyUsd: 10,
        configured: true,
      });

      // Create checkout session -> creates customer + checkout session
      const checkout1 = await worker.fetch(
        new Request("https://vapor.town/api/billing/checkout", {
          method: "POST",
          headers: { cookie },
        }),
        env,
      );
      assert.equal(checkout1.status, 200);
      const checkoutBody = (await checkout1.json()) as { ok: boolean; url: string };
      assert.equal(checkoutBody.ok, true);
      assert.equal(checkoutBody.url, "https://checkout.stripe.com/c/pay/cs_test_123");
      assert.equal(stripeCalls.length, 2);
      assert.ok(stripeCalls[1]!.body.includes("mode=subscription"));
      assert.ok(stripeCalls[1]!.body.includes("price_vapor_pro_monthly"));
      assert.ok(stripeCalls[1]!.body.includes("allow_promotion_codes=true"));

      // Second checkout reuses existing customer
      const checkout2 = await worker.fetch(
        new Request("https://vapor.town/api/billing/checkout", {
          method: "POST",
          headers: { cookie },
        }),
        env,
      );
      assert.equal(checkout2.status, 200);
      assert.equal(stripeCalls.length, 3); // no second /v1/customers call

      // Portal session works once customer exists
      const portalRes = await worker.fetch(
        new Request("https://vapor.town/api/billing/portal", {
          method: "POST",
          headers: { cookie },
        }),
        env,
      );
      assert.equal(portalRes.status, 200);
      const portalBody = (await portalRes.json()) as { ok: boolean; url: string };
      assert.equal(portalBody.url, "https://billing.stripe.com/p/session/bps_test_123");
      assert.ok(stripeCalls[3]!.body.includes("configuration=bpc_test_config"));

      // Helper to send signed webhook
      const sendWebhook = async (event: Record<string, unknown>) => {
        const raw = JSON.stringify(event);
        const ts = Math.floor(Date.now() / 1000);
        const sig = await computeStripeSignatureHmac(`${ts}.${raw}`, webhookSecret);
        return worker.fetch(
          new Request("https://vapor.town/api/billing/webhook", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "stripe-signature": `t=${ts},v1=${sig}`,
            },
            body: raw,
          }),
          env,
        );
      };

      // Bad signature -> 400
      const badWh = await worker.fetch(
        new Request("https://vapor.town/api/billing/webhook", {
          method: "POST",
          headers: { "stripe-signature": "t=123,v1=bad" },
          body: "{}",
        }),
        env,
      );
      assert.equal(badWh.status, 400);

      // checkout.session.completed -> active pro
      const wh1 = await sendWebhook({
        type: "checkout.session.completed",
        data: {
          object: {
            customer: "cus_test_123",
            subscription: "sub_test_123",
            client_reference_id: userId,
            payment_status: "paid",
          },
        },
      });
      assert.equal(wh1.status, 200);

      const status2 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; plan: string; status: string };
      assert.equal(status2.active, true);
      assert.equal(status2.plan, "pro");
      assert.equal(status2.status, "active");

      // customer.subscription.updated with cancel_at_period_end
      const periodEndSecs = 1_800_000_000;
      await sendWebhook({
        type: "customer.subscription.updated",
        data: {
          object: {
            id: "sub_test_123",
            customer: "cus_test_123",
            status: "active",
            current_period_end: periodEndSecs,
            cancel_at_period_end: true,
          },
        },
      });
      const status3 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as {
        active: boolean;
        currentPeriodEndMs: number;
        cancelAtPeriodEnd: boolean;
      };
      assert.equal(status3.active, true);
      assert.equal(status3.currentPeriodEndMs, periodEndSecs * 1000);
      assert.equal(status3.cancelAtPeriodEnd, true);

      // invoice.payment_failed -> past_due (inactive)
      await sendWebhook({
        type: "invoice.payment_failed",
        data: {
          object: { customer: "cus_test_123", subscription: "sub_test_123" },
        },
      });
      const status4 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; status: string };
      assert.equal(status4.active, false);
      assert.equal(status4.status, "past_due");

      // invoice.paid -> active again
      await sendWebhook({
        type: "invoice.paid",
        data: {
          object: {
            customer: "cus_test_123",
            subscription: "sub_test_123",
            lines: { data: [{ period: { end: periodEndSecs + 2_592_000 } }] },
          },
        },
      });
      const status5 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; status: string };
      assert.equal(status5.active, true);
      assert.equal(status5.status, "active");

      // customer.subscription.deleted -> canceled (inactive)
      await sendWebhook({
        type: "customer.subscription.deleted",
        data: {
          object: { id: "sub_test_123", customer: "cus_test_123", status: "canceled" },
        },
      });
      const status6 = (await (
        await worker.fetch(
          new Request("https://vapor.town/api/billing/status", { headers: { cookie } }),
          env,
        )
      ).json()) as { active: boolean; status: string; plan: string };
      assert.equal(status6.active, false);
      assert.equal(status6.status, "canceled");
      assert.equal(status6.plan, "free");
    } finally {
      db.close();
    }
  });

  it("runs device auth flow (start -> approve -> poll -> push-token -> revoke) and enforces subscription gating", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const doInstances = new Map<string, UserPoolDO>();
      const userPoolNamespace: DurableObjectNamespaceLike = {
        idFromName(name: string) {
          return name;
        },
        get(id: unknown) {
          const key = String(id);
          let instance = doInstances.get(key);
          if (!instance) {
            instance = new UserPoolDO({}, { DB: d1 });
            doInstances.set(key, instance);
          }
          return instance;
        },
      };

      const env: WorkerEnv = {
        DB: d1,
        USER_POOL_DO: userPoolNamespace,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
        RELAY_REQUIRE_SUBSCRIPTION: "true",
      };

      const { cookie, userId } = await signInTestUser(env, "relay@vapor.town");

      // 1. Start device auth
      const startRes = await worker.fetch(
        new Request("https://vapor.town/api/device/start", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            deviceName: "Ben's iPhone",
            kind: "ios",
          }),
        }),
        env,
      );
      assert.equal(startRes.status, 200);
      const started = (await startRes.json()) as {
        ok: boolean;
        deviceCode: string;
        userCode: string;
        verificationUrl: string;
        expiresAtMs: number;
        intervalSecs: number;
      };
      assert.equal(started.ok, true);
      assert.match(started.userCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      assert.equal(
        started.verificationUrl,
        `https://vapor.town/device?code=${started.userCode}`,
      );
      assert.equal(started.intervalSecs, 3);

      // 2. Poll before approval -> pending
      const pollPending = await worker.fetch(
        new Request("https://vapor.town/api/device/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceCode: started.deviceCode }),
        }),
        env,
      );
      assert.equal(pollPending.status, 200);
      assert.deepEqual(await pollPending.json(), { ok: true, status: "pending" });

      // 3. Approve requires browser session
      const approveUnauth = await worker.fetch(
        new Request("https://vapor.town/api/device/approve", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ userCode: started.userCode }),
        }),
        env,
      );
      assert.equal(approveUnauth.status, 401);

      const approveOk = await worker.fetch(
        new Request("https://vapor.town/api/device/approve", {
          method: "POST",
          headers: { "content-type": "application/json", cookie },
          body: JSON.stringify({ userCode: started.userCode }),
        }),
        env,
      );
      assert.equal(approveOk.status, 200);

      // 4. Poll after approval -> mints vpt_ token atomically
      const pollApproved = await worker.fetch(
        new Request("https://vapor.town/api/device/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceCode: started.deviceCode }),
        }),
        env,
      );
      assert.equal(pollApproved.status, 200);
      const approvedBody = (await pollApproved.json()) as {
        ok: boolean;
        status: string;
        token: string;
        device: { id: string; name: string; kind: string };
        user: { id: string; email: string };
        subscription: { active: boolean; plan: string; status: string };
      };
      assert.equal(approvedBody.status, "approved");
      assert.ok(approvedBody.token.startsWith("vpt_"));
      assert.equal(approvedBody.user.id, userId);
      assert.equal(approvedBody.subscription.active, false);

      // Re-polling same deviceCode must fail (atomic single consume)
      const pollAgain = await worker.fetch(
        new Request("https://vapor.town/api/device/poll", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceCode: started.deviceCode }),
        }),
        env,
      );
      assert.equal(pollAgain.status, 410);

      const bearer = `Bearer ${approvedBody.token}`;

      // 5. Register APNs push token
      const badPush = await worker.fetch(
        new Request("https://vapor.town/api/devices/push-token", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: bearer },
          body: JSON.stringify({ apnsToken: "not-hex!" }),
        }),
        env,
      );
      assert.equal(badPush.status, 400);

      const okPush = await worker.fetch(
        new Request("https://vapor.town/api/devices/push-token", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: bearer },
          body: JSON.stringify({
            apnsToken: "a".repeat(64),
            environment: "sandbox",
          }),
        }),
        env,
      );
      assert.equal(okPush.status, 200);

      // 6. List devices never exposes token_hash or raw token
      const listRes = await worker.fetch(
        new Request("https://vapor.town/api/devices", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(listRes.status, 200);
      const listText = await listRes.text();
      assert.ok(!listText.includes("tokenHash"));
      assert.ok(!listText.includes("token_hash"));
      const listBody = JSON.parse(listText) as {
        devices: Array<{ id: string; hasPushToken: boolean; apnsEnvironment: string }>;
      };
      assert.equal(listBody.devices.length, 1);
      assert.equal(listBody.devices[0]!.hasPushToken, true);
      assert.equal(listBody.devices[0]!.apnsEnvironment, "sandbox");

      // 7. Relay gated with 402 SUBSCRIPTION_REQUIRED when inactive
      const relayBlocked = await worker.fetch(
        new Request("https://vapor.town/api/relay/v1/health", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(relayBlocked.status, 402);
      const blockedBody = (await relayBlocked.json()) as {
        ok: boolean;
        error: { code: string; upgradeUrl: string };
      };
      assert.equal(blockedBody.error.code, "SUBSCRIPTION_REQUIRED");
      assert.equal(blockedBody.error.upgradeUrl, "https://vapor.town/pricing");

      // Activate subscription directly in D1 -> relay succeeds!
      db.prepare(
        `INSERT INTO subscriptions (account_id, plan, status, cancel_at_period_end, updated_at_ms)
         VALUES (?, 'pro', 'active', 0, ?)`,
      ).run(userId, Date.now());

      const relayOk = await worker.fetch(
        new Request("https://vapor.town/api/relay/v1/health", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(relayOk.status, 200);
      const relayHealth = (await relayOk.json()) as { ok: boolean; relay: boolean };
      assert.equal(relayHealth.ok, true);
      assert.equal(relayHealth.relay, true);

      // 8. Revoke device -> Bearer token immediately returns 401
      const revokeRes = await worker.fetch(
        new Request(`https://vapor.town/api/devices/${approvedBody.device.id}`, {
          method: "DELETE",
          headers: { cookie },
        }),
        env,
      );
      assert.equal(revokeRes.status, 200);

      const afterRevoke = await worker.fetch(
        new Request("https://vapor.town/api/relay/v1/health", {
          headers: { authorization: bearer },
        }),
        env,
      );
      assert.equal(afterRevoke.status, 401);
    } finally {
      db.close();
    }
  });

  it("relays multi-host snapshots, PoolEvents, RPC mutations, and cooldown-deduped APNs pushes in UserPoolDO", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const { pem, publicKey } = await generateTestApnsKeyPair();
      const nowMsRef = { value: 1_750_000_000_000 };

      // Seed a user + iOS device with APNs token
      const accountId = "acc_relay_test";
      db.prepare(
        "INSERT INTO users (id, email, created_at_ms, updated_at_ms) VALUES (?, ?, ?, ?)",
      ).run(accountId, "ios@vapor.town", nowMsRef.value, nowMsRef.value);
      db.prepare(
        `INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, apns_token, apns_environment, last_seen_at_ms, created_at_ms, revoked_at_ms)
         VALUES (?, ?, ?, 'ios', NULL, ?, ?, 'production', ?, ?, NULL)`,
      ).run(
        "dev_ios_1",
        accountId,
        "Ben iPhone",
        "hash_ios_1",
        "b".repeat(64),
        nowMsRef.value,
        nowMsRef.value,
      );

      const apnsCalls: Array<{
        url: string;
        headers: Record<string, string>;
        body: Record<string, unknown>;
      }> = [];
      const mockApnsFetch: typeof fetch = async (input, init) => {
        const headersObj: Record<string, string> = {};
        if (init?.headers) {
          new Headers(init.headers).forEach((v, k) => {
            headersObj[k] = v;
          });
        }
        apnsCalls.push({
          url: String(input),
          headers: headersObj,
          body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
        });
        return new Response("", { status: 200, headers: { "apns-id": "apns-uuid-1" } });
      };

      const pendingWaitUntils: Promise<unknown>[] = [];
      const capturedClients: MockWebSocket[] = [];
      const poolDo = new UserPoolDO(
        {
          waitUntil(p) {
            pendingWaitUntils.push(p);
          },
        },
        {
          DB: d1,
          APNS_KEY_P8: pem,
          APNS_KEY_ID: "KEY1234567",
          APNS_TEAM_ID: "TEAM123456",
          APNS_BUNDLE_ID: "town.vapor.ios",
          __fetchImpl: mockApnsFetch,
          __createWebSocketPair: () => {
            const pair = createMockWebSocketPair();
            capturedClients.push(pair[0]);
            return pair;
          },
          __createUpgradeResponse: () => new Response(null, { status: 200 }),
          __nowMs: () => nowMsRef.value,
          __pushCooldownMs: 60_000,
        },
      );

      // Connect two host agents
      await poolDo.fetch(
        new Request(
          "https://vapor.town/api/relay/agent/ws?hostId=mac-studio&hostName=Mac%20Studio",
          {
            headers: {
              upgrade: "websocket",
              "x-vapor-account-id": accountId,
            },
          },
        ),
      );
      const host1Ws = capturedClients[0]!;

      await poolDo.fetch(
        new Request(
          "https://vapor.town/api/relay/agent/ws?hostId=macbook&hostName=MacBook%20Air",
          {
            headers: {
              upgrade: "websocket",
              "x-vapor-account-id": accountId,
            },
          },
        ),
      );
      const host2Ws = capturedClients[1]!;

      // Agents send host_hello
      host1Ws.send(
        JSON.stringify({
          type: "host_hello",
          version: "0.2.5",
          accounts: [{ id: "claude-a", provider: "claude", status: "ready" }],
          leases: [{ id: "lease-1", account_id: "claude-a" }],
          tasks: [{ id: "task-1", title: "Build iOS", status: "running" }],
          projects: [{ id: "proj-1", name: "vaportown", path: "/Users/bg/src/vaportown" }],
        }),
      );
      host2Ws.send(
        JSON.stringify({
          type: "host_hello",
          version: "0.2.5",
          accounts: [{ id: "codex-b", provider: "codex", status: "ready" }],
          leases: [],
          tasks: [{ id: "task-2", title: "Fix relay", status: "running" }],
          projects: [{ id: "proj-2", name: "vapor", path: "/Users/bg/src/vapor" }],
        }),
      );

      // Connect client WS -> immediately receives merged snapshot PoolEvent
      const clientMessages: Record<string, unknown>[] = [];
      await poolDo.fetch(
        new Request("https://vapor.town/api/relay/v1/events", {
          headers: { upgrade: "websocket", "x-vapor-account-id": accountId },
        }),
      );
      const clientWs = capturedClients[2]!;
      // Capture initial snapshot sent to clientWs (via peer server -> clientWs)
      // Since clientWs received message synchronously during fetch before listener was attached,
      // check server's sent array directly:
      assert.ok(clientWs.peer!.sent.length >= 1);
      const initialEvent = JSON.parse(clientWs.peer!.sent[0]!) as {
        type: string;
        snapshot: { accounts: unknown[]; leases: unknown[]; generated_at_secs: number };
      };
      assert.equal(initialEvent.type, "snapshot");
      assert.equal(initialEvent.snapshot.accounts.length, 2);
      assert.equal(initialEvent.snapshot.leases.length, 1);

      clientWs.addEventListener("message", (ev) => {
        clientMessages.push(JSON.parse(String(ev.data)) as Record<string, unknown>);
      });

      // Verify merged REST endpoints
      const hostsBody = (await (
        await poolDo.fetch(new Request("https://vapor.town/api/relay/v1/hosts"))
      ).json()) as { hosts: Array<{ host_id: string }> };
      assert.equal(hostsBody.hosts.length, 2);

      const tasksBody = (await (
        await poolDo.fetch(new Request("https://vapor.town/api/relay/v1/tasks"))
      ).json()) as { tasks: Array<{ id: string; host_id: string }> };
      assert.equal(tasksBody.tasks.length, 2);
      assert.equal(
        tasksBody.tasks.find((t) => t.id === "task-2")?.host_id,
        "macbook",
      );

      const projectsBody = (await (
        await poolDo.fetch(new Request("https://vapor.town/api/relay/v1/projects"))
      ).json()) as { projects: Array<{ id: string; host_id: string }> };
      assert.equal(projectsBody.projects.length, 2);

      // Verify RPC routing to owning host (task-2 lives on macbook -> host2Ws)
      const host2RpcReceived: Record<string, unknown>[] = [];
      host2Ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
        if (msg["type"] === "rpc_request") {
          host2RpcReceived.push(msg);
          host2Ws.send(
            JSON.stringify({
              type: "rpc_response",
              request_id: msg["request_id"],
              status: 200,
              body: { ok: true, focused: "task-2" },
            }),
          );
        }
      });

      const focusRes = await poolDo.fetch(
        new Request("https://vapor.town/api/relay/v1/tasks/task-2/focus", {
          method: "POST",
        }),
      );
      assert.equal(focusRes.status, 200);
      assert.deepEqual(await focusRes.json(), { ok: true, focused: "task-2" });
      assert.equal(host2RpcReceived.length, 1);
      assert.equal(host2RpcReceived[0]!["path"], "/v1/tasks/task-2/focus");

      // Send pool_event limit_hit -> fans out to client WS & dispatches APNs push
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "limit_hit",
            account_id: "claude-a",
            provider: "claude",
          },
        }),
      );
      await Promise.all(pendingWaitUntils);

      assert.equal(clientMessages.length, 1);
      assert.equal(clientMessages[0]!["type"], "limit_hit");
      assert.equal(apnsCalls.length, 1);
      assert.equal(
        apnsCalls[0]!.url,
        `https://api.push.apple.com/3/device/${"b".repeat(64)}`,
      );
      assert.equal(apnsCalls[0]!.headers["apns-topic"], "town.vapor.ios");
      assert.equal(apnsCalls[0]!.headers["apns-push-type"], "alert");
      assert.equal(apnsCalls[0]!.headers["apns-priority"], "10");

      // Verify the ES256 JWT signature cryptographically using our generated P-256 public key
      const authHeader = apnsCalls[0]!.headers["authorization"]!;
      assert.ok(authHeader.startsWith("bearer "));
      const jwt = authHeader.slice("bearer ".length);
      const [hPart, pPart, sPart] = jwt.split(".");
      assert.ok(hPart && pPart && sPart);
      const sigBytes = Buffer.from(sPart, "base64url");
      const verified = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        publicKey,
        sigBytes,
        new TextEncoder().encode(`${hPart}.${pPart}`),
      );
      assert.equal(verified, true);

      // Duplicate limit_hit within 60s cooldown must NOT trigger a second APNs push
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "limit_hit",
            account_id: "claude-a",
            provider: "claude",
          },
        }),
      );
      await Promise.all(pendingWaitUntils);
      assert.equal(apnsCalls.length, 1);

      // task_updated (waiting) triggers APNs push, while running does not
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "task_updated",
            task: { id: "task-1", title: "Build iOS", status: "running" },
          },
        }),
      );
      host1Ws.send(
        JSON.stringify({
          type: "pool_event",
          event: {
            type: "task_updated",
            task: { id: "task-1", title: "Build iOS", status: "waiting" },
          },
        }),
      );
      await Promise.all(pendingWaitUntils);
      assert.equal(apnsCalls.length, 2);
    } finally {
      db.close();
    }
  });

  it("caches APNs ES256 JWT for 50 minutes and selects sandbox vs production endpoint", async () => {
    const { pem } = await generateTestApnsKeyPair();
    const config: ApnsConfig = {
      keyP8: pem,
      keyId: "ABC1234567",
      teamId: "XYZ9876543",
      bundleId: "town.vapor.ios",
    };
    const cacheHolder: { current: ApnsJwtCacheEntry | null } = { current: null };

    const jwt1 = await getApnsJwt(config, 1_750_000_000, cacheHolder);
    const jwt2 = await getApnsJwt(config, 1_750_000_000 + 2900, cacheHolder);
    assert.equal(jwt1, jwt2, "JWT should be cached within 50 minutes");

    const jwt3 = await getApnsJwt(config, 1_750_000_000 + 3001, cacheHolder);
    assert.notEqual(jwt1, jwt3, "JWT should refresh after 50 minutes");

    let calledUrl = "";
    const res = await sendApnsPush(
      config,
      { apnsToken: "c".repeat(64), environment: "sandbox" },
      { title: "Test", body: "Sandbox alert" },
      {
        fetchImpl: async (input) => {
          calledUrl = String(input);
          return new Response("", { status: 200 });
        },
        nowSecs: 1_750_000_000,
        cacheHolder,
      },
    );
    assert.equal(res.ok, true);
    assert.equal(
      calledUrl,
      `https://api.sandbox.push.apple.com/3/device/${"c".repeat(64)}`,
    );

    assert.ok(buildPushForPoolEvent({ type: "reset_eligible", account_id: "a1" }, "h1", "Mac"));
    assert.ok(buildPushForPoolEvent({ type: "handoff_committed", from: "a1", to: "a2" }, "h1", "Mac"));
    assert.equal(buildPushForPoolEvent({ type: "snapshot" }, "h1", "Mac"), null);
  });
});
