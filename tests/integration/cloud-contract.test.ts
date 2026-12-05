import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO } from "../../apps/web/src/server/user-pool-do.ts";
import { createSqliteD1Shim, createMockWebSocketPair, type MockWebSocket } from "../support/relay-runtime.ts";

it("serves the cross-runtime cloud contract through actual HTTP handlers and Rust host events", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    const now = 1765000120000, pending: Promise<unknown>[] = [], sockets: MockWebSocket[] = [];
    const relay = new UserPoolDO({ waitUntil(p) { pending.push(p); } }, { DB: d1, __nowMs: () => now,
      __createWebSocketPair() { const pair = createMockWebSocketPair(); sockets.push(pair[0]); return pair; },
      __createUpgradeResponse() { return new Response(null, { status: 200 }); },
    });
    const env: WorkerEnv = { DB: d1, AUTH_MODE: "dev", APP_ORIGIN: "https://vapor.town", STRIPE_SECRET_KEY: "test-fixture", STRIPE_PRICE_ID: "price-fixture",
      __clock: { nowMs: () => now }, __rng: { randomId: (prefix) => `${prefix}_fixture`, randomTokenHex: (bytes = 32) => "ab".repeat(bytes) },
      USER_POOL_DO: { idFromName(name) { return name; }, get() { return relay; } },
    };
    const request = async (path: string, init?: RequestInit) => worker.fetch(new Request(`https://vapor.town${path}`, init), env);
    const magic = await (await request("/api/auth/magic-link", { method: "POST", body: JSON.stringify({ email: "fixture@example.test" }) })).json() as { devPreview: { token: string } };
    const signed = await request("/api/auth/verify", { method: "POST", body: JSON.stringify({ token: magic.devPreview.token }) });
    const cookie = signed.headers.get("set-cookie")!.split(";")[0]!;
    const signedBody = await signed.json() as { user: { id: string } };
    const store = createD1BillingStore(d1);
    await store.upsertSubscription({ accountId: signedBody.user.id, plan: "pro", status: "active", updatedAtMs: now });
    const startRequest = { deviceName: "Fixture iPhone", kind: "ios" };
    const deviceStart = await (await request("/api/device/start", { method: "POST", body: JSON.stringify(startRequest) })).json() as { userCode: string; deviceCode: string };
    const deviceApprove = await (await request("/api/device/approve", { method: "POST", headers: { cookie }, body: JSON.stringify({ userCode: deviceStart.userCode }) })).json();
    const devicePoll = await (await request("/api/device/poll", { method: "POST", body: JSON.stringify({ deviceCode: deviceStart.deviceCode }) })).json() as { token: string; device: { id: string } };
    const bearer = { authorization: `Bearer ${devicePoll.token}` };
    const pushRequest = { apnsToken: "a".repeat(64), environment: "sandbox" };
    const pushResponse = await (await request("/api/devices/push-token", { method: "POST", headers: bearer, body: JSON.stringify(pushRequest) })).json();
    const deviceCurrent = await (await request("/api/device/current", { headers: bearer })).json();
    const billingStatus = await (await request("/api/billing/status", { headers: bearer })).json();
    const hostToken = "fixture-host-token";
    const tokenHash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(hostToken))).toString("hex");
    await store.insertDevice({ id: "host-fixture", accountId: signedBody.user.id, name: "Mac Studio", kind: "mac", hostId: "mac-studio", tokenHash, apnsToken: null, apnsEnvironment: null, lastSeenAtMs: now, createdAtMs: now, revokedAtMs: null });
    const hostResponse = await request("/api/relay/agent/ws?hostId=mac-studio&hostName=Mac%20Studio", { headers: { upgrade: "websocket", authorization: `Bearer ${hostToken}` } });
    assert.equal(hostResponse.status, 200);
    const rust = JSON.parse(readFileSync("tests/fixtures/relay-v1.json", "utf8"));
    sockets[0]!.send(JSON.stringify(rust.host_hello)); await Promise.all(pending);
    const relayHealth = await (await request("/api/relay/v1/health", { headers: bearer })).json();
    const hosts = await (await request("/api/relay/v1/hosts", { headers: bearer })).json();
    const tasks = await (await request("/api/relay/v1/tasks", { headers: bearer })).json();
    const projects = await (await request("/api/relay/v1/projects", { headers: bearer })).json();
    const snapshot = await (await request("/api/relay/v1/snapshot", { headers: bearer })).json();
    await request("/api/relay/v1/events", { headers: { ...bearer, upgrade: "websocket" } });
    const snapshotEvent = JSON.parse(sockets[1]!.peer!.sent[0]!);
    const actual = { deviceStartRequest: startRequest, deviceStart, deviceApprove, devicePoll, pushRequest, pushResponse, deviceCurrent, billingStatus, relayHealth, hosts, tasks, projects, snapshot, snapshotEvent };
    const file = "tests/fixtures/cloud-contract-v1.json";
    if (process.env.UPDATE_CLOUD_CONTRACT === "1") writeFileSync(file, JSON.stringify(actual, null, 2) + "\n");
    assert.deepEqual(actual, JSON.parse(readFileSync(file, "utf8")));
    assert.equal((await request("/api/device/current", { method: "DELETE", headers: bearer })).status, 200);
    assert.equal(sockets[1]!.closed, true);
    assert.equal((await request("/api/device/current", { headers: bearer })).status, 401);
    // Browser cookies cannot query self credentials or impersonate a host agent.
    assert.equal((await request("/api/device/current", { headers: { cookie } })).status, 401);
    assert.equal((await request("/api/relay/agent/ws?hostId=mac-studio", { headers: { ...bearer, upgrade: "websocket" } })).status, 401);
  } finally { db.close(); }
});
