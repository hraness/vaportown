import assert from "node:assert/strict";
import { it } from "node:test";
import { createD1BillingStore, createInMemoryBillingStore, type BillingDeviceStore, type DeviceRecord } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO, type UserPoolEnv } from "../../apps/web/src/server/user-pool-do.ts";
import { createStripeCheckoutSession, ensureStripeCustomer, getOrCreateCheckout, handleStripeWebhookEvent } from "../../apps/web/src/server/stripe.ts";
import { createSqliteD1Shim, createMockWebSocketPair, generateTestApnsKeyPair, type MockWebSocket } from "../support/relay-runtime.ts";

const device = (id: string, accountId = "user", hostId: string | null = null): DeviceRecord => ({
  id, accountId, name: id, kind: hostId ? "mac" : "ios", hostId, tokenHash: `hash_${id}`,
  apnsToken: null, apnsEnvironment: null, lastSeenAtMs: 100, createdAtMs: 100, revokedAtMs: null,
});
async function relayHarness(extra: Partial<UserPoolEnv> = {}) {
  const store = createInMemoryBillingStore();
  await store.upsertSubscription({ accountId: "user", plan: "pro", status: "active", updatedAtMs: 100 });
  for (const d of [device("host1", "user", "mac1"), device("host2", "user", "mac2"), device("phone")]) await store.insertDevice(d);
  const sockets: MockWebSocket[] = [], pending: Promise<unknown>[] = [];
  const relay = new UserPoolDO({ waitUntil(p) { pending.push(p); } }, {
    __billingStore: store, __nowMs: () => 100,
    __createWebSocketPair() { const pair = createMockWebSocketPair(); sockets.push(pair[0]); return pair; },
    __createUpgradeResponse() { return new Response(null, { status: 200 }); }, __rpcTimeoutMs: 500,
    ...extra,
  });
  const request = (path: string, id = "phone", init?: RequestInit) => relay.fetch(new Request(`https://vapor.town${path}`, {
    ...init, headers: { "x-vapor-account-id": "user", "x-vapor-device-id": id, ...(init?.headers ?? {}) },
  }));
  for (const [id, host] of [["host1", "mac1"], ["host2", "mac2"]]) await request(`/api/relay/agent/ws?hostId=${host}`, id!, { headers: { upgrade: "websocket" } });
  const flush = async () => { let n = 0; while (n < pending.length) { const batch = pending.slice(n); n = pending.length; await Promise.all(batch); } };
  return { store, sockets, relay, request, flush };
}

it("atomically redeems approved device codes under duplicate polls and rolls back failed inserts", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('user', 'person@example.test', 1, 1)");
    const store = createD1BillingStore(d1);
    const code = { deviceCodeHash: "code", userCode: "ABCD-EFGH", deviceName: "Phone", deviceKind: "ios", hostId: null, accountId: "user", status: "approved" as const, createdAtMs: 1, expiresAtMs: 1000 };
    await store.insertDeviceAuthCode(code);
    db.exec("CREATE TRIGGER reject_device BEFORE INSERT ON devices BEGIN SELECT RAISE(ABORT, 'injected storage fault'); END");
    await assert.rejects(store.redeemDeviceAuthCode("code", "dev-fail", "tok-fail", 100));
    assert.equal((await store.getDeviceAuthCodeByHash("code"))?.status, "approved");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM devices").get()!.n, 0);
    db.exec("DROP TRIGGER reject_device");
    const outcomes = await Promise.all([store.redeemDeviceAuthCode("code", "dev-a", "tok-a", 100), store.redeemDeviceAuthCode("code", "dev-b", "tok-b", 100)]);
    assert.equal(outcomes.filter((x) => x.ok).length, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM devices").get()!.n, 1);
    await store.insertDeviceAuthCode({ ...code, deviceCodeHash: "expiry", userCode: "JKLM-NPQR" });
    assert.deepEqual(await store.redeemDeviceAuthCode("expiry", "expired", "tok-expired", 1000), { ok: false, reason: "EXPIRED" });
  } finally { db.close(); }
});

it("rebinds a push token atomically across users and cannot steal it with a foreign device id", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('user', 'one@example.test', 1, 1), ('other', 'two@example.test', 1, 1)");
    const store = createD1BillingStore(d1);
    await store.insertDevice(device("old")); await store.insertDevice(device("new", "other"));
    const token = "a".repeat(64);
    assert.equal(await store.updateDevicePushToken("old", "user", token, "production", 100), true);
    assert.equal(await store.updateDevicePushToken("new", "other", token, "production", 101), true);
    assert.equal((await store.listPushDevicesByAccount("user")).length, 0);
    assert.equal((await store.listPushDevicesByAccount("other")).length, 1);
    assert.equal(await store.updateDevicePushToken("old", "other", token, "production", 102), false);
    assert.equal((await store.listPushDevicesByAccount("other")).length, 1);
    await store.updateDevicePushToken("new", "other", "b".repeat(64), "production", 103);
    await store.clearDevicePushTokenIfMatch("new", token, "production");
    assert.equal((await store.getDeviceById("new"))!.apnsToken, "b".repeat(64), "late rejection of an old APNs token cannot erase a newly registered token");
    await store.revokeDevice("new", "other", 104);
    assert.equal((await store.listPushDevicesByAccount("other")).length, 0);
  } finally { db.close(); }
});

it("pins canonical flat events, bare arrays, RPC sender ownership and status handling", async () => {
  const h = await relayHarness(); const [host1, host2] = h.sockets;
  host1!.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "a", config_dir: "/private/auth", access_token: "secret" }], tasks: [{ id: "t", state: "working" }], projects: [{ id: "p", path: "/work/p" }] }));
  host2!.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "b" }], tasks: [] }));
  await h.flush();
  await h.request("/api/relay/v1/events", "phone", { headers: { upgrade: "websocket" } });
  const event = JSON.parse(h.sockets[2]!.peer!.sent[0]!);
  assert.equal(event.type, "snapshot"); assert.equal(event.snapshot, undefined); assert.equal(event.accounts.length, 2);
  assert.equal(JSON.stringify(event).includes("/private/auth"), false); assert.equal(JSON.stringify(event).includes("secret"), false);
  const hosts = await (await h.request("/api/relay/v1/hosts")).json() as Array<Record<string, unknown>>;
  assert.equal(hosts[0]!.name, "mac1"); assert.equal(hosts[0]!.active_tasks, 1);
  for (const path of ["tasks", "projects"]) assert.equal(Array.isArray(await (await h.request(`/api/relay/v1/${path}`)).json()), true);
  const health = await (await h.request("/api/relay/v1/health")).json() as Record<string, unknown>;
  assert.equal(health.status, "ok"); assert.equal(typeof health.version, "string");
  host1!.send(JSON.stringify({ type: "pool_event", event: { type: "task_updated", id: "t", state: "waiting", host_id: "spoof" } }));
  await h.flush();
  assert.equal((await (await h.request("/api/relay/v1/tasks")).json() as Array<Record<string, unknown>>)[0]!.state, "waiting");
  let rpc!: Record<string, unknown>, signal!: () => void;
  const seen = new Promise<void>((resolve) => { signal = resolve; });
  host1!.addEventListener("message", (ev) => { rpc = JSON.parse(String(ev.data)); signal(); });
  let resolved = false;
  const request = h.request("/api/relay/v1/tasks/t/focus", "phone", { method: "POST" }).then((r) => { resolved = true; return r; });
  await seen;
  host2!.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { forged: true } }));
  await h.flush(); assert.equal(resolved, false);
  host1!.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 204, body: { ignored: true } }));
  await h.flush(); assert.equal((await request).status, 204); assert.equal(await (await request).text(), "");
  assert.equal((await h.request("/api/relay/v1/tasks/missing/focus", "phone", { method: "POST" })).status, 503);
  assert.equal((await h.request("/api/relay/v1/health", "phone", { headers: { "x-vapor-account-id": "other" } })).status, 403);
});

it("revokes existing agent/client sockets and checks plan as well as subscription status", async () => {
  const h = await relayHarness();
  await h.request("/api/relay/v1/events", "phone", { headers: { upgrade: "websocket" } });
  await h.store.revokeDevice("phone", "user", 101);
  await h.relay.fetch(new Request("https://relay.internal/internal/revalidate", { method: "POST", headers: { "x-vapor-account-id": "user" } }));
  assert.equal(h.sockets[2]!.closed, true); assert.equal(h.sockets[0]!.closed, false);
  await h.store.upsertSubscription({ accountId: "user", plan: "free", status: "active", updatedAtMs: 102 });
  await h.relay.fetch(new Request("https://relay.internal/internal/revalidate", { method: "POST", headers: { "x-vapor-account-id": "user" } }));
  assert.equal(h.sockets[0]!.closed, true); assert.equal(h.sockets[1]!.closed, true);
});

it("serializes same-second Stripe reconciliation and retries old events against current truth", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    db.exec("INSERT INTO users VALUES ('user', 'one@example.test', 1, 1)");
    const store = createD1BillingStore(d1);
    await store.upsertSubscription({ accountId: "user", stripeCustomerId: "cus", updatedAtMs: 1 });
    let status = "active", calls = 0, release!: () => void, signal!: () => void;
    const started = new Promise<void>((r) => { signal = r; });
    const blocked = new Promise<void>((r) => { release = r; });
    const canonicalFetch: typeof fetch = async () => {
      const snapshot = { id: "sub", customer: "cus", status, items: { data: [{ price: { id: "price_pro" } }] } };
      if (++calls === 1) { signal(); await blocked; }
      return new Response(JSON.stringify(snapshot));
    };
    const relay = new UserPoolDO({}, { DB: d1, STRIPE_SECRET_KEY: "test", STRIPE_PRICE_ID: "price_pro", __fetchImpl: canonicalFetch });
    const reconcile = (id: string, type = "customer.subscription.updated") => relay.fetch(new Request("https://relay.internal/internal/reconcile", { method: "POST", headers: { "x-vapor-account-id": "user" }, body: JSON.stringify({ id, created: 1000, type, data: { object: { id: "sub", customer: "cus" } } }) }));
    const first = reconcile("evt_zzz"); await started;
    status = "canceled"; const second = reconcile("evt_aaa", "customer.subscription.deleted");
    release(); await Promise.all([first, second]);
    assert.equal((await store.getSubscriptionByAccountId("user"))!.status, "canceled");
    await reconcile("evt_zzz");
    assert.equal((await store.getSubscriptionByAccountId("user"))!.plan, "free");
    assert.equal(calls, 3);
    // Unrelated products and mismatched customer metadata do not admit entitlement.
    const unrelated: typeof fetch = async (input) => new Response(JSON.stringify(String(input).endsWith("/sub") ? { id: "sub", customer: "cus", status: "canceled", items: { data: [{ price: { id: "price_pro" } }] } } : { id: "other-sub", customer: "cus", status: "active", items: { data: [{ price: { id: "other-price" } }] } }));
    await handleStripeWebhookEvent({ id: "evt", created: 1000, type: "customer.subscription.updated", data: { object: { id: "other-sub", customer: "cus" } } }, store, 1000, { secretKey: "test", priceId: "price_pro", fetchImpl: unrelated });
    assert.equal((await store.getSubscriptionByAccountId("user"))!.plan, "free");
  } finally { db.close(); }
});

it("uses stable customer and checkout idempotency keys for duplicate requests", async () => {
  const keys: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => { keys.push(new Headers(init?.headers).get("idempotency-key") ?? ""); return new Response(JSON.stringify(String(input).endsWith("/customers") ? { id: "cus" } : { id: "cs", url: "https://checkout.stripe.com/session" })); };
  const store = createInMemoryBillingStore();
  await Promise.all([1, 2].map(() => ensureStripeCustomer({ secretKey: "test", store, accountId: "user", email: "one@example.test", nowMs: 1, fetchImpl })));
  assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  keys.length = 0;
  await Promise.all([1, 2].map(() => createStripeCheckoutSession({ secretKey: "test", priceId: "price", customerId: "cus", accountId: "user", appOrigin: "https://vapor.town", fetchImpl })));
  assert.ok(keys[0]); assert.equal(keys[0], keys[1]);
});

it("keeps a replacement paid subscription active after delayed cancellation of its predecessor", async () => {
  const store = createInMemoryBillingStore();
  await store.upsertSubscription({ accountId: "user", stripeCustomerId: "cus", stripeSubscriptionId: "sub-new", status: "active", plan: "pro", updatedAtMs: 1 });
  const fetchImpl: typeof fetch = async (input) => new Response(JSON.stringify({ id: String(input).endsWith("sub-old") ? "sub-old" : "sub-new", customer: "cus", status: String(input).endsWith("sub-old") ? "canceled" : "active", items: { data: [{ price: { id: "price" } }] } }));
  await handleStripeWebhookEvent({ id: "evt-old", created: 100, type: "customer.subscription.deleted", data: { object: { id: "sub-old", customer: "cus" } } }, store, 100, { secretKey: "test", priceId: "price", fetchImpl });
  assert.equal((await store.getSubscriptionByAccountId("user"))?.stripeSubscriptionId, "sub-new");
  assert.equal((await store.getSubscriptionByAccountId("user"))?.plan, "pro");
});

it("persists checkout intent across uncertain responses, reuses open sessions, and recovers expired sessions", async () => {
  const store = createInMemoryBillingStore();
  await store.upsertSubscription({ accountId: "user", stripeCustomerId: "cus", updatedAtMs: 1 });
  const keys: string[] = []; let mode = "uncertain";
  const fetchImpl: typeof fetch = async (input, init) => {
    if (String(input).endsWith("/checkout/sessions")) {
      keys.push(new Headers(init?.headers).get("idempotency-key")!);
      if (mode === "uncertain") { mode = "open"; throw new Error("response lost after Stripe accepted create"); }
      return new Response(JSON.stringify({ id: `cs-${keys.at(-1)}`, url: `https://checkout.stripe.com/${keys.at(-1)}` }));
    }
    return new Response(JSON.stringify({ customer: "cus", status: mode, url: "https://checkout.stripe.com/reused" }));
  };
  const opts = { secretKey: "test", priceId: "price", accountId: "user", email: "one@example.test", appOrigin: "https://vapor.town", store, nowMs: 1000, fetchImpl };
  await assert.rejects(getOrCreateCheckout(opts));
  assert.equal((await store.getCheckoutAttempt("user"))?.sessionId, null);
  assert.equal((await getOrCreateCheckout(opts)).status, 200);
  assert.equal(keys[0], keys[1], "uncertain create must retry exactly the same key");
  assert.equal((await (await getOrCreateCheckout(opts)).json() as {url: string}).url, "https://checkout.stripe.com/reused");
  assert.equal(keys.length, 2, "open session must be reused");
  mode = "expired"; await getOrCreateCheckout(opts);
  assert.notEqual(keys[1], keys[2], "expired checkout must advance its persisted generation");
});

it("rejects ambiguous task/account/project ownership without sending a mutation to the first host", async () => {
  const h = await relayHarness();
  for (const socket of h.sockets) socket.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "same" }], tasks: [{ id: "same-task" }], projects: [{ name: "same-project" }] }));
  await h.flush();
  const before = h.sockets.map((socket) => socket.peer!.sent.length);
  for (const [path, method, body] of [["/api/relay/v1/accounts/same", "DELETE", null], ["/api/relay/v1/tasks/same-task/focus", "POST", null], ["/api/relay/v1/dispatch", "POST", JSON.stringify({ project: "same-project" })]]) {
    const response = await h.request(path!, "phone", { method: method!, ...(body ? { body } : {}) });
    assert.ok([409, 503].includes(response.status));
  }
  assert.deepEqual(h.sockets.map((socket) => socket.peer!.sent.length), before);
});

it("keeps RPC responses flowing while an APNs delivery remains pending", async () => {
  const { pem } = await generateTestApnsKeyPair();
  let started!: () => void, release!: () => void;
  const pushStarted = new Promise<void>((resolve) => { started = resolve; });
  const pushPending = new Promise<void>((resolve) => { release = resolve; });
  const h = await relayHarness({ APNS_KEY_P8: pem, APNS_KEY_ID: "KEY1234567", APNS_TEAM_ID: "TEAM123456", APNS_BUNDLE_ID: "town.vapor.ios",
    __fetchImpl: async () => { started(); await pushPending; return new Response(null, { status: 200 }); },
  });
  const host = h.sockets[0]!;
  await h.store.updateDevicePushToken("phone", "user", "a".repeat(64), "production", 100);
  host.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "a" }], tasks: [{ id: "task" }] }));
  await h.flush();
  host.addEventListener("message", (event) => {
    const rpc = JSON.parse(String(event.data));
    if (rpc.type === "rpc_request") host.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { focused: true } }));
  });
  try {
    host.send(JSON.stringify({ type: "pool_event", event: { type: "limit_hit", account_id: "a", provider: "claude" } }));
    await pushStarted;
    const response = await h.request("/api/relay/v1/tasks/task/focus", "phone", { method: "POST" });
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), { focused: true });
  } finally { release(); await h.flush(); }
});
