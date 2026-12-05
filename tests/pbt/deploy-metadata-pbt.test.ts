import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { buildDeployWranglerConfig } from "../../scripts/deploy-config.mjs";
import { validateDeploymentHealth } from "../../scripts/deploy-health.mjs";

const sha = "a".repeat(40);
it("production generation restricts the configured sender without mutating local capabilities", () => {
  fc.assert(fc.property(fc.stringMatching(/^[a-z]{1,16}@example\.test$/), fc.array(fc.record({ name: fc.stringMatching(/^EMAIL_[A-Z]{1,8}$/), destination_address: fc.constant("ops@example.test") }), { maxLength: 5 }), (emailFrom, others) => {
    const plainOthers = JSON.parse(JSON.stringify(others));
    const base = { vars: { AUTH_MODE: "dev" }, send_email: [...plainOthers, { name: "SEND_EMAIL", allowed_sender_addresses: ["old@example.test"] }] };
    const before = structuredClone(base);
    const config = buildDeployWranglerConfig(base, { emailFrom, appOrigin: "https://example.test", databaseName: "fixture", databaseId: "00000000-0000-0000-0000-000000000000" }, sha);
    assert.equal(config.vars.EMAIL_FROM, emailFrom);
    assert.deepEqual(config.send_email.filter((binding: { name: string }) => binding.name === "SEND_EMAIL"), [{ name: "SEND_EMAIL", allowed_sender_addresses: [emailFrom] }]);
    assert.deepEqual(config.send_email.filter((binding: { name: string }) => binding.name !== "SEND_EMAIL"), plainOthers);
    assert.deepEqual(base, before);
    assert.deepEqual(buildDeployWranglerConfig(config, { emailFrom, appOrigin: "https://example.test", databaseName: "fixture", databaseId: "00000000-0000-0000-0000-000000000000" }, sha), config);
  }), { numRuns: 100 });
});

it("health metadata cannot approve a different revision or leak unrelated response fields", () => {
  fc.assert(fc.property(fc.stringMatching(/^[0-9a-f]{40}$/), fc.jsonValue(), (commitSha, privateValue) => {
    const payload = { status: "ok", service: "vaportown", commitSha, auth: { mode: "live", emailBindingReady: true }, unrelated: privateValue };
    const safe = validateDeploymentHealth(payload, commitSha);
    assert.deepEqual(Object.keys(safe).sort(), ["service", "commitSha", "authMode", "emailBindingReady"].sort());
    const changedSha = (commitSha[0] === "0" ? "1" : "0") + commitSha.slice(1);
    assert.throws(() => validateDeploymentHealth(payload, changedSha));
    for (const bad of [null, {}, { ...payload, status: "error" }, { ...payload, service: "other" }, { ...payload, auth: { mode: "live", emailBindingReady: "true" } }]) {
      assert.throws(() => validateDeploymentHealth(bad, commitSha));
    }
  }), { numRuns: 100 });
  for (const missingSha of [undefined, null, "dev", "", 42]) assert.throws(() => validateDeploymentHealth({ status: "ok", service: "vaportown", auth: { mode: "live", emailBindingReady: true } }, missingSha));
});
