import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { validAuthReturn } from "../../apps/web/src/lib/auth-return.ts";
import { redactRelayValue } from "../../apps/web/src/server/user-pool-do.ts";
import { isSubscriptionActive, toPublicDeviceView } from "../../apps/web/src/server/billing-store.ts";
import { computeStripeSignatureHmac, verifyStripeWebhookSignature } from "../../apps/web/src/server/stripe.ts";

it("recursively strips private auth fields without changing public JSON and is idempotent", () => {
  fc.assert(fc.property(fc.jsonValue(), (value) => {
    const input = { config_dir: "/private/auth", payload: value, nested: [{ access_token: "private", refresh_token: "private", authorization: "private", token_hash: "private", status: "ready" }] };
    const before = JSON.stringify(input);
    const clean = redactRelayValue(input);
    const walk = (item: unknown): void => {
      if (!item || typeof item !== "object") return;
      for (const [key, val] of Object.entries(item)) {
        assert.equal(["config_dir", "access_token", "refresh_token", "authorization", "token_hash"].includes(key.toLowerCase()), false);
        walk(val);
      }
    };
    walk(clean); assert.deepEqual(redactRelayValue(clean), clean); assert.equal(JSON.stringify(input), before);
  }), { numRuns: 150 });
});

it("subscription status admits only the explicitly supported active states", () => {
  fc.assert(fc.property(fc.string(), (status) => {
    assert.equal(isSubscriptionActive(status), status === "active" || status === "trialing");
  }), { numRuns: 200 });
});

it("public device views never expose bearer or APNs credential material", () => {
  fc.assert(fc.property(fc.string(), fc.string(), (tokenHash, apnsToken) => {
    const view = toPublicDeviceView({ id: "id", accountId: "owner", name: "Phone", kind: "ios", hostId: null, tokenHash, apnsToken, apnsEnvironment: "sandbox", lastSeenAtMs: 1, createdAtMs: 1, revokedAtMs: null });
    assert.deepEqual(Object.keys(view).sort(), ["id", "name", "kind", "hostId", "hasPushToken", "apnsEnvironment", "lastSeenAtMs", "createdAtMs"].sort());
    assert.equal(view.hasPushToken, Boolean(apnsToken));
  }), { numRuns: 150 });
});

it("signed webhook bytes cannot be replaced by arbitrary alternate payloads", async () => {
  await fc.assert(fc.asyncProperty(fc.string(), fc.string(), async (body, suffix) => {
    const secret = "fixture-signing-key", now = 1750000000;
    const sig = await computeStripeSignatureHmac(`${now}.${body}`, secret);
    assert.equal(await verifyStripeWebhookSignature(body, `t=${now},v1=${sig}`, secret, now), true);
    assert.equal(await verifyStripeWebhookSignature(body + suffix + "!", `t=${now},v1=${sig}`, secret, now), false);
    assert.equal(await verifyStripeWebhookSignature(body, `t=${now},v1=${sig}`, secret, now + 301), false);
  }), { numRuns: 75 });
});

it("auth return destinations cannot become external or arbitrary routes", () => {
  fc.assert(fc.property(fc.string(), (path) => {
    const safe = validAuthReturn(path);
    if (safe) assert.ok(safe === "/account" || safe === "/pricing?checkout=resume" || /^\/device\?code=[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(safe));
  }), { numRuns: 200 });
  for (const bad of ["//evil.test", "https://evil.test", "/admin", "/device?code=ABCD-EFGH&next=//evil.test"]) assert.equal(validAuthReturn(bad), null);
});
