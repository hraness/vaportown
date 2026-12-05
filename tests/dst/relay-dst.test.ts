import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { it } from "node:test";
import { createInMemoryBillingStore, type BillingDeviceStore } from "../../apps/web/src/server/billing-store.ts";

async function replay(seed: number): Promise<string> {
  let state = seed >>> 0, now = 100, serial = 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  const base = createInMemoryBillingStore();
  const store = new Proxy(base, { get(target, property) {
    const value = Reflect.get(target, property);
    if (typeof value !== "function") return value;
    return async (...args: unknown[]) => {
      const fault = random() % 29;
      if (fault % 3 === 0) await Promise.resolve();
      if (fault === 0 && ["redeemDeviceAuthCode", "updateDevicePushToken"].includes(String(property))) throw new Error("seeded storage unavailable before commit");
      return value.apply(target, args);
    };
  } }) as BillingDeviceStore;
  const codes: string[] = [], trace: unknown[] = [];
  const run = async (operation: Promise<unknown>) => { try { return await operation; } catch { return "injected-fault"; } };
  for (let tick = 0; tick < 80; tick++) {
    const action = random() % 7, code = codes[random() % Math.max(1, codes.length)];
    if (action === 0 || !code) {
      const id = `code_${++serial}`; codes.push(id);
      await store.insertDeviceAuthCode({ deviceCodeHash: id, userCode: id, deviceName: id, deviceKind: "ios", hostId: null, accountId: null, status: "pending", createdAtMs: now, expiresAtMs: now + 20 });
    } else if (action === 1) {
      await run(store.approveDeviceAuthCode(code, random() % 2 ? "one" : "two", now));
    } else if (action === 2) {
      await Promise.all([1, 2].map(() => { const id = `device_${++serial}`; return run(store.redeemDeviceAuthCode(code, id, `token_${id}`, now)); }));
    } else if (action === 3) now += random() % 5;
    else {
      const owner = random() % 2 ? "one" : "two", devices = await base.listActiveDevicesByAccount(owner);
      const device = devices[random() % Math.max(1, devices.length)];
      if (device && action === 4) await store.revokeDevice(device.id, owner, now);
      if (device && action >= 5) await run(store.updateDevicePushToken(device.id, owner, `push_${random() % 2}`, "production", now));
    }
    // Invariants are checked after every fault, duplicate poll and state transition.
    const all = [...await base.listActiveDevicesByAccount("one"), ...await base.listActiveDevicesByAccount("two")];
    const names = all.map((d) => d.name);
    assert.equal(new Set(names).size, names.length, `seed=${seed} tick=${tick}: a pairing code issued multiple credentials`);
    const pushes = all.filter((d) => d.apnsToken).map((d) => d.apnsToken);
    assert.equal(new Set(pushes).size, pushes.length, `seed=${seed} tick=${tick}: push ownership duplicated`);
    for (const codeId of codes) {
      const record = await base.getDeviceAuthCodeByHash(codeId);
      if (record?.status === "consumed") assert.equal(record.accountId === "one" || record.accountId === "two", true);
    }
    trace.push({ now, all, codes: await Promise.all(codes.map((id) => base.getDeviceAuthCodeByHash(id))) });
  }
  return createHash("sha256").update(JSON.stringify(trace)).digest("hex");
}

it("replays seeded pairing/revocation/push races with invariants at every tick", async () => {
  const pinned = process.env.DST_SEED ? [Number(process.env.DST_SEED)] : Array.from({ length: 40 }, (_, i) => 1701 + i);
  for (const seed of pinned) assert.equal(await replay(seed), await replay(seed), `non-deterministic seed ${seed}`);
});
