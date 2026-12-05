import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "node:test";

it("binds token usage to exact frozen events, preserves captures, and keeps warm replays private and byte-identical", () => {
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const fixture = mkdtempSync(join(tmpdir(), "vapor-frozen-token-cache-"));
  const brain = join(fixture, "brain"), native = join(fixture, "native");
  const nativeId = "private-native-session-marker";
  const nativeKey = `codex:${createHash("sha256").update(`codex:${nativeId}`).digest("hex").slice(0, 24)}`;
  const epoch = Date.parse("2026-12-04T16:00:00Z"), at = (seconds: number) => new Date(epoch + seconds * 1000).toISOString();
  const json = (relative: string, value: unknown) => { const path = join(fixture, relative); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(value)); };
  const rows = (path: string, value: unknown[]) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, value.map(row => JSON.stringify(row)).join("\n")); };
  const agyPath = join(brain, "a12345-private-id", ".system_generated/logs/transcript.jsonl");
  const nativePath = join(native, "private-source-filename.jsonl");
  const agy = (second: number, input: number) => ({ source: "MODEL", type: "PLANNER_RESPONSE", step_index: 1,
    created_at: at(second), input_tokens: input, cache_read_tokens: 100, output_tokens: 4, content: "private-body-marker" });
  const token = (second: number, input: number) => ({ type: "event_msg", timestamp: at(second), payload: { type: "token_count",
    info: { total_token_usage: { input_tokens: input, cached_input_tokens: 50, output_tokens: 5 } } } });
  const sourceRows = [agy(1, 10), agy(1, 10), agy(2, 20), agy(11, 1000000), agy(31, 30), agy(41, 1000000)];
  const events = [
    { id: "a1", sessionKey: "a12345", provider: "antigravity", timestamp: at(0), timestampMs: epoch, observedEndMs: epoch + 10000, words: 2, chars: 10 },
    { id: "a2", sessionKey: "a12345", provider: "antigravity", timestamp: at(30), timestampMs: epoch + 30000, observedEndMs: epoch + 40000, words: 2, chars: 10 },
    { id: "c1", sessionKey: nativeKey, provider: "codex", timestamp: at(20), timestampMs: epoch + 20000, observedEndMs: epoch + 30000, words: 2, chars: 10 },
  ];
  const promptPath = join(fixture, "buildlog/prompts.cache.json"), tokenPath = join(fixture, "buildlog/tokens.cache.json");
  const command = (name: string) => ["--import", import.meta.resolve("tsx"), join(fixture, "scripts/buildlog.mjs"), name,
    "--brain-dir", brain, "--codex-dir", native];
  try {
    json("package.json", { type: "module" });
    for (const relative of ["scripts/buildlog.mjs", "scripts/buildlog-tokens.mjs", "packages/domain/src/buildlog.ts",
      "packages/domain/src/buildlog-transcript.ts", "packages/domain/src/buildlog-providers.ts", "packages/domain/src/buildlog-tokens.ts"]) {
      mkdirSync(dirname(join(fixture, relative)), { recursive: true }); copyFileSync(join(root, relative), join(fixture, relative));
    }
    json("buildlog/repos.json", { repos: [] }); json("buildlog/commits.cache.json", { schemaVersion: 1, commits: [], watermarks: {}, updatedAt: at(40) });
    json("buildlog/chapters.json", { schemaVersion: 1, meta: { title: "Capture", subtitle: "", thesis: "", editorialVoice: "", updatedAt: at(40) }, chapters: [] });
    json("buildlog/prompts.cache.json", { schemaVersion: 1, events, watermarks: {}, updatedAt: at(40) });
    rows(agyPath, sourceRows);
    rows(nativePath, [{ type: "session_meta", payload: { id: nativeId, thread_source: "user" } }, token(15, 100), token(25, 130), token(50, 1000000)]);
    const promptBytes = readFileSync(promptPath);
    assert.match(execFileSync(process.execPath, command("sync-tokens"), { encoding: "utf8" }), /3\/3 frozen parent turns measured/);
    const bytes = readFileSync(tokenPath), ledger = JSON.parse(bytes.toString());
    assert.equal(ledger.eventsSha256, createHash("sha256").update(JSON.stringify(events)).digest("hex"));
    assert.deepEqual(ledger.tokenUsage[0], { provider: "antigravity", inputTokens: 360, cachedInputTokens: 300, outputTokens: 12,
      coveredPrompts: 2, coveredSessions: 1, usageRecords: 3 });
    assert.equal(ledger.tokenUsage[1].inputTokens, 30); assert.equal(ledger.tokenUsage[2].outputTokens, null);
    assert.doesNotMatch(bytes.toString(), /private-native|private-source|private-body|\/Users\/|\/private\/|content|timestamp/);
    assert.deepEqual(readFileSync(promptPath), promptBytes);
    execFileSync(process.execPath, command("sync-tokens"));
    assert.deepEqual(readFileSync(tokenPath), bytes);
    rows(agyPath, [...sourceRows, agy(100, 999999)]);
    execFileSync(process.execPath, command("sync-tokens"));
    assert.deepEqual(readFileSync(tokenPath), bytes);
    assert.deepEqual(readFileSync(promptPath), promptBytes);
    execFileSync(process.execPath, command("build"));
    const compiled = JSON.parse(readFileSync(join(fixture, "apps/web/public/buildlog.json"), "utf8"));
    assert.deepEqual(compiled.operator.tokenUsage, ledger.tokenUsage);
    assert.deepEqual(compiled.operator.events.map((event: { id: string }) => event.id), ["a1", "c1", "a2"]);
    json("buildlog/prompts.cache.json", { schemaVersion: 1, events: [{ ...events[0], words: 3 }, ...events.slice(1)], watermarks: {}, updatedAt: at(40) });
    for (const name of ["build", "check"]) {
      const result = spawnSync(process.execPath, command(name), { encoding: "utf8" });
      assert.notEqual(result.status, 0); assert.match(result.stderr, /Stale frozen token ledger/);
    }
    assert.deepEqual(readFileSync(tokenPath), bytes);
    rmSync(nativePath);
    const missing = spawnSync(process.execPath, command("sync-tokens"), { encoding: "utf8" });
    assert.notEqual(missing.status, 0); assert.match(missing.stderr, /captured parent transcript is unavailable/);
    assert.deepEqual(readFileSync(tokenPath), bytes);
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});
