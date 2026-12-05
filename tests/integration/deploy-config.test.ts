import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { it } from "node:test";
import { unstable_readConfig } from "wrangler";
import { buildDeployWranglerConfig } from "../../scripts/deploy-config.mjs";
import { verifyHealth } from "../../scripts/deploy-health.mjs";
import worker from "../../apps/web/src/worker.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

const sha = "a".repeat(40);
const env = { accountId: "0".repeat(32), databaseId: "00000000-0000-0000-0000-000000000000", databaseName: "fixture-db", appOrigin: "https://example.test", emailFrom: "signin@example.test" };
const base = JSON.parse(readFileSync("apps/web/wrangler.jsonc", "utf8"));

it("production config binds live email to its configured sender", () => {
  const before = structuredClone(base);
  const deployed = buildDeployWranglerConfig(base, env, sha);
  assert.equal(deployed.vars.AUTH_MODE, "live");
  assert.equal(deployed.vars.COMMIT_SHA, sha);
  assert.deepEqual(deployed.send_email, [{ name: "SEND_EMAIL", allowed_sender_addresses: [env.emailFrom] }]);
  assert.deepEqual(base, before);
  assert.equal(base.send_email, undefined, "local development must not gain a remote email capability");
});

it("production email binding is accepted by the pinned Wrangler parser", () => {
  const deployed = buildDeployWranglerConfig(base, env, sha);
  const directory = mkdtempSync(join(tmpdir(), "vaportown-mail-config-"));
  try {
    const configPath = join(directory, "wrangler.json");
    writeFileSync(configPath, JSON.stringify({ name: "email-binding-fixture", compatibility_date: base.compatibility_date, send_email: deployed.send_email }));
    const parsed = unstable_readConfig({ config: configPath }, { hideWarnings: true });
    assert.deepEqual(parsed.send_email, deployed.send_email);
    assert.equal(parsed.send_email[0]?.allowed_sender_addresses?.[0], env.emailFrom);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

it("live health fails closed without an email binding and never sends a probe message", async () => {
  const missing = await worker.fetch(new Request("https://example.test/api/health"), { AUTH_MODE: "live", COMMIT_SHA: sha });
  assert.equal(missing.status, 503);
  const missingBody = await missing.json() as { auth: { mode: string; emailBindingReady: boolean } };
  assert.deepEqual(missingBody.auth, { mode: "live", emailBindingReady: false });
  let sends = 0;
  const ready = await worker.fetch(new Request("https://example.test/api/health"), { AUTH_MODE: "live", COMMIT_SHA: sha, SEND_EMAIL: { async send() { sends++; } } });
  assert.equal(ready.status, 200);
  const data = await ready.json() as { status: string; service: string; commitSha: string; auth: { mode: string; emailBindingReady: boolean } };
  assert.equal(data.commitSha, sha); assert.deepEqual(data.auth, { mode: "live", emailBindingReady: true }); assert.equal(sends, 0);
  const dev = await worker.fetch(new Request("https://example.test/api/health"), { AUTH_MODE: "dev" });
  assert.equal(dev.status, 200);
});

it("live auth uses the native structured payload and configured sender without exposing the sign-in token", async () => {
  const { db, d1 } = createSqliteD1Shim();
  try {
    const sent: unknown[] = [];
    const response = await worker.fetch(new Request("https://example.test/api/auth/magic-link", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "customer@example.test" }),
    }), { DB: d1, AUTH_MODE: "live", APP_ORIGIN: env.appOrigin, EMAIL_FROM: env.emailFrom,
      SEND_EMAIL: { async send(message) { sent.push(message); } },
    });
    assert.equal(response.status, 200);
    const result = await response.json() as Record<string, unknown>;
    assert.equal(result.ok, true); assert.equal(result.devPreview, undefined);
    assert.equal(sent.length, 1);
    const message = sent[0] as Record<string, unknown>;
    assert.deepEqual(Object.keys(message).sort(), ["from", "to", "subject", "html", "text"].sort());
    assert.equal(message.from, env.emailFrom); assert.equal(message.to, "customer@example.test");
    assert.equal(typeof message.html, "string"); assert.equal(typeof message.text, "string");
    assert.equal(JSON.stringify(result).includes("?token="), false);
  } finally { db.close(); }
});

it("deployment verification rejects arbitrary 200s, wrong revisions and missing live email readiness", async () => {
  const good = { status: "ok", service: "vaportown", commitSha: sha, auth: { mode: "live", emailBindingReady: true } };
  for (const payload of ["<html>OK</html>", {}, { ...good, service: "other" }, { ...good, status: "degraded" }, { ...good, commitSha: "b".repeat(40) }, { ...good, auth: { mode: "dev", emailBindingReady: true } }, { ...good, auth: { mode: "live", emailBindingReady: false } }]) {
    await assert.rejects(verifyHealth(env.appOrigin, sha, { maxAttempts: 1, fetchImpl: async () => new Response(typeof payload === "string" ? payload : JSON.stringify(payload), { headers: { "content-type": typeof payload === "string" ? "text/html" : "application/json" } }) }));
  }
  const accepted = await verifyHealth(env.appOrigin, sha, { maxAttempts: 1, fetchImpl: async (_input: unknown, init: RequestInit) => {
    assert.equal(init.redirect, "error"); assert.equal(init.cache, "no-store");
    return Response.json(good);
  } });
  assert.equal(accepted.commitSha, sha); assert.equal(accepted.emailBindingReady, true);
});

it("deployment verification retries a stale revision until the exact candidate is served", async () => {
  let requests = 0, delays = 0;
  const verified = await verifyHealth(env.appOrigin, sha, { maxAttempts: 2, delay: async () => { delays++; }, fetchImpl: async () => Response.json({ status: "ok", service: "vaportown", commitSha: ++requests === 1 ? "b".repeat(40) : sha, auth: { mode: "live", emailBindingReady: true } }) });
  assert.equal(verified.attempt, 2); assert.equal(requests, 2); assert.equal(delays, 1);
});
