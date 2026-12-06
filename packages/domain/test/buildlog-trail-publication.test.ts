import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { copyBuildlogCli } from "./buildlog-cli-fixture.js";

const run = promisify(execFile);
it("serializes concurrent admissions, rejects stale exports, and pins corrective refreshes to the previous file", async () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const box = mkdtempSync(join(tmpdir(), "buildlog-trail-race-")), dir = join(box, "buildlog");
  const trail = join(box, "trail.cjs"), ready = join(box, "ready"), resume = join(box, "resume");
  try {
    mkdirSync(dir);
    writeFileSync(join(box, "package.json"), JSON.stringify({ type: "module" }));
    copyBuildlogCli(root, box);
    writeFileSync(join(dir, "repos.json"), JSON.stringify({ repos: [{ id: "vapor" }] }));
    writeFileSync(join(dir, "prompts.cache.json"), JSON.stringify({ events: [], sources: [] }));
    writeFileSync(trail, `#!/usr/bin/env node
const fs=require('node:fs'), a=process.argv;
if (a[2]==='sync') { fs.writeFileSync(process.env.INDEXED,'yes'); process.exit(0); }
if (process.env.INDEXED && !fs.existsSync(process.env.INDEXED)) process.exit(9);
const scope=JSON.parse(fs.readFileSync(a[a.indexOf('--scope')+1]));
let result;
if (scope.schema.endsWith('admission.v1')) {
  const events=scope.exchangeIds.map(id=>{
    const startMs=parseInt(id.slice(-4),16)+1000;
    return {id:'a1b2c3:'+startMs,provider:'antigravity',sessionKey:'a1b2c3',startMs,endMs:startMs+1000,words:1,chars:2,toolCalls:0};
  });
  result={schema:'vapor-trail.buildlog.admitted.v1',events};
} else {
  if(process.env.SIGNAL) {
    fs.writeFileSync(process.env.SIGNAL,'');
    let deadline=Date.now()+10000;
    while(!fs.existsSync(process.env.RESUME) && Date.now()<deadline) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10);
  }
  const calls=process.env.REDUCE ? 0 : 1;
  result={schema:'vapor-trail.buildlog.scoped.v1',eventsSha256:scope.eventsSha256,basis:'models.dev/2026-12-06/standard-text-v1',
    receipts:scope.events.map(e=>({promptId:e.id,calls,workerCalls:0,pricedCalls:calls,microfuel:calls?5:null,timedTools:0,toolCalls:0,toolMs:0,tokenRecords:calls,inputTokens:calls,outputTokens:0,cachedInputTokens:0}))};
}
fs.writeFileSync(a[a.indexOf('--output')+1],JSON.stringify(result));`);
    chmodSync(trail, 0o700);
    const cli = (args: string[], variables = {}) => run(process.execPath, [
      "--import", import.meta.resolve("tsx"), join(box, "scripts/buildlog.mjs"), ...args, "--trail-bin", trail,
    ], { env: { ...process.env, ...variables } });
    const admit = (n: number) => cli(["admit-trail", "--repo", "vapor", "--exchange", "e_" + n.toString(16).padStart(24, "0")]);
    await Promise.all([admit(1), admit(2), admit(3)]);
    assert.equal(JSON.parse(readFileSync(join(dir, "trail-admissions.json"), "utf8")).events.length, 3);
    const during = cli(["sync-trail"], { SIGNAL: ready, RESUME: resume });
    const stale = assert.rejects(during, /reviewed scope changed/);
    for (let i = 0; !existsSync(ready) && i < 400; i++) await wait(20);
    assert.ok(existsSync(ready));
    await admit(4);
    writeFileSync(resume, "");
    await stale;
    const indexed = join(box, "indexed");
    await cli(["sync", "--src-root", join(box, "empty-repos")], { INDEXED: indexed });
    assert.equal(readFileSync(indexed, "utf8"), "yes");
    const read = () => readFileSync(join(dir, "trail.cache.json"), "utf8");
    const original = read(), sha = createHash("sha256").update(original).digest("hex");
    assert.equal(JSON.parse(original).receipts.length, 4);
    await assert.rejects(cli(["sync-trail"], { REDUCE: "1" }), /incomplete coverage/);
    await assert.rejects(cli(["sync-trail", "--replace-sha256", "0".repeat(64)], { REDUCE: "1" }), /reviewed --replace/);
    assert.equal(read(), original);
    await cli(["sync-trail", "--replace-sha256", sha], { REDUCE: "1" });
    assert.ok(JSON.parse(read()).receipts.every((row: { microfuel: number | null }) => row.microfuel === null));
  } finally { rmSync(box, { recursive: true, force: true }); }
});
