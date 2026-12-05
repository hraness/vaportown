import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "node:test";
import { BUILDLOG_TRANSCRIPT_PARSER_VERSION, parseBuildlogTranscript } from "../src/buildlog-transcript.js";

it("keeps native source identities private and bounds explicit global-chat admissions", () => {
  const fixture = mkdtempSync(join(tmpdir(), "vapor-buildlog-native-"));
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const codex = join(fixture, "codex"), claude = join(fixture, "claude");
  const owner = join(codex, "owner.jsonl"), child = join(codex, "child.jsonl"), unrelated = join(claude, "unrelated.jsonl");
  const publicPath = join(fixture, "buildlog/prompts.cache.json"), privatePath = join(fixture, "buildlog/.transcripts.local.json");
  const nativeId = "private-owner-native-id";
  const epoch = Date.parse("2026-12-04T16:00:00Z");
  const row = (text: string, timestamp = epoch, id = "user1") => ({ type: "response_item", timestamp: new Date(timestamp).toISOString(),
    payload: { type: "message", role: "user", id, content: [{ type: "input_text", text }] } });
  const metadata = { type: "session_meta", payload: { id: nativeId, cwd: fixture, source: "vscode", thread_source: "user" } };
  const writeRows = (path: string, rows: unknown[]) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, rows.map(row => JSON.stringify(row)).join("\n")); };
  const writeJson = (path: string, value: unknown) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(value)); };
  try {
    writeJson(join(fixture, "package.json"), { type: "module" });
    for (const relative of ["scripts/buildlog.mjs", "packages/domain/src/buildlog.ts", "packages/domain/src/buildlog-transcript.ts", "packages/domain/src/buildlog-providers.ts"]) {
      mkdirSync(dirname(join(fixture, relative)), { recursive: true }); copyFileSync(join(root, relative), join(fixture, relative));
    }
    writeJson(join(fixture, "buildlog/repos.json"), { repos: [{ id: "vapor", github: "hraness/vapor", branch: "main" }] });
    writeJson(join(fixture, "buildlog/commits.cache.json"), { updatedAt: "2026-12-04T18:00:00Z", commits: [] });
    writeRows(owner, [metadata, row("continue the approved private-prompt-marker"),
      { type: "response_item", timestamp: new Date(epoch + 10000).toISOString(), payload: { type: "custom_tool_call", call_id: "one", input: "private-tool-marker" } }]);
    writeRows(child, [{ type: "session_meta", payload: { id: "private-child-id", thread_source: "subagent", source: { subagent: {} }, parent_thread_id: nativeId } },
      metadata, row("vapor copied private-prompt-marker")]);
    writeRows(unrelated, [{ type: "user", uuid: "u", timestamp: new Date(epoch).toISOString(), sessionId: "private-claude-id", cwd: fixture,
      message: { role: "user", content: "unrelated private-prompt-marker" } }]);
    const sync = (extra: string[] = []) => execFileSync(process.execPath, ["--import", import.meta.resolve("tsx"), join(fixture, "scripts/buildlog.mjs"),
      "sync-prompts", "--codex-dir", codex, "--claude-dir", claude, ...extra], { encoding: "utf8" });
    sync();
    let projection = JSON.parse(readFileSync(publicPath, "utf8"));
    assert.equal(projection.events.length, 0);
    assert.deepEqual(projection.watermarks, {});
    assert.ok(projection.sources.every((source: { status: string }) => source.status === "ready"));

    sync(["--admit-codex", nativeId]);
    projection = JSON.parse(readFileSync(publicPath, "utf8"));
    assert.equal(projection.events.length, 1);
    assert.equal(projection.events[0].provider, "codex");
    assert.equal(projection.events[0].toolCalls, 1);
    assert.match(projection.events[0].sessionKey, /^codex:[a-f0-9]{24}$/);
    assert.deepEqual(projection.sources.find((source: { provider: string }) => source.provider === "claude"),
      { provider: "claude", status: "ready", promptCount: 0, sessionCount: 0 });
    const publicBytes = readFileSync(publicPath), privateBytes = readFileSync(privatePath);
    assert.doesNotMatch(publicBytes.toString(), /private-owner|private-child|private-claude|private-prompt|private-tool|\/private\/|\/Users\//);
    assert.doesNotMatch(privateBytes.toString(), /private-owner|private-child|private-claude|private-prompt|private-tool/);
    assert.equal(statSync(privatePath).mode & 0o777, 0o600);
    assert.match(sync(), /0 transcripts scanned, 3 unchanged cache hits/);
    assert.deepEqual(readFileSync(publicPath), publicBytes);
    assert.deepEqual(readFileSync(privatePath), privateBytes);

    // Future unrelated activity cannot change public samples or modification times.
    writeRows(owner, [metadata, row("continue the approved private-prompt-marker"), row("future unrelated private-prompt-marker", Date.now() + 3600000, "later")]);
    utimesSync(owner, Date.now() / 1000 + 3600, Date.now() / 1000 + 3600);
    assert.match(sync(), /0 transcripts scanned, 3 unchanged cache hits/);
    assert.deepEqual(readFileSync(publicPath), publicBytes);
    assert.deepEqual(readFileSync(privatePath), privateBytes);

    // A real repository origin can admit a future source whose first task is brief.
    const workspace = join(fixture, "repo"); mkdirSync(workspace);
    execFileSync("git", ["init", "--quiet", "--initial-branch=main", workspace]);
    execFileSync("git", ["-C", workspace, "remote", "add", "origin", "https://github.com/hraness/vapor.git"]);
    writeRows(unrelated, [{ type: "user", uuid: "new", timestamp: new Date(epoch).toISOString(), sessionId: "private-claude-id", cwd: workspace,
      message: { role: "user", content: "fix the ledger private-prompt-marker" } }]);
    utimesSync(unrelated, Date.now() / 1000 + 7200, Date.now() / 1000 + 7200);
    sync();
    projection = JSON.parse(readFileSync(publicPath, "utf8"));
    assert.equal(projection.sources.find((source: { provider: string }) => source.provider === "claude").promptCount, 1);
    assert.ok(projection.events.some((event: { provider: string }) => event.provider === "claude"));
    assert.doesNotMatch(JSON.stringify(projection), /private-prompt-marker|private-owner|private-claude|\/private\//);
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});

it("reprojects changed cutoffs and restores previously admitted legacy and global parents", () => {
  const fixture = mkdtempSync(join(tmpdir(), "vapor-buildlog-cutoff-"));
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const brain = join(fixture, "brain"), codex = join(fixture, "codex");
  const legacyKey = "a12345", nativeId = "private-cutoff-owner";
  const legacyPath = join(brain, legacyKey, ".system_generated/logs/transcript.jsonl");
  const nativePath = join(codex, "owner.jsonl");
  const publicPath = join(fixture, "buildlog/prompts.cache.json"), privatePath = join(fixture, "buildlog/.transcripts.local.json");
  const normal = "2026-12-04T11:50:00-04:00", later = "2026-12-04T16:30:00Z";
  const commitUpdated = "2026-12-04T18:00:00Z";
  const writeJson = (path: string, value: unknown) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, JSON.stringify(value)); };
  const writeRows = (path: string, rows: unknown[]) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, rows.map(row => JSON.stringify(row)).join("\n")); };
  const legacyRows = [
    { source: "USER_EXPLICIT", type: "USER_INPUT", step_index: 0, created_at: "2026-12-04T15:00:00Z", content: "<USER_REQUEST>unrelated initial private-body-marker</USER_REQUEST>" },
    { source: "USER_EXPLICIT", type: "USER_INPUT", step_index: 1, created_at: "2026-12-04T16:00:00Z", content: "<USER_REQUEST>work on vapor private-body-marker</USER_REQUEST>" },
    { source: "USER_EXPLICIT", type: "USER_INPUT", step_index: 2, created_at: "2026-12-04T17:00:00Z", content: "<USER_REQUEST>continue this work</USER_REQUEST>" },
  ];
  try {
    writeJson(join(fixture, "package.json"), { type: "module" });
    for (const relative of ["scripts/buildlog.mjs", "packages/domain/src/buildlog.ts", "packages/domain/src/buildlog-transcript.ts", "packages/domain/src/buildlog-providers.ts"]) {
      mkdirSync(dirname(join(fixture, relative)), { recursive: true }); copyFileSync(join(root, relative), join(fixture, relative));
    }
    writeJson(join(fixture, "buildlog/repos.json"), { repos: [] });
    writeJson(join(fixture, "buildlog/commits.cache.json"), { updatedAt: commitUpdated, commits: [] });
    writeRows(legacyPath, legacyRows);
    writeRows(nativePath, [{ type: "session_meta", payload: { id: nativeId, cwd: fixture, source: "vscode", thread_source: "user" } },
      { type: "response_item", timestamp: "2026-12-04T16:00:00Z", payload: { type: "message", role: "user", id: "native-user", content: [{ type: "input_text", text: "continue approved private-body-marker" }] } }]);
    const legacyEvents = parseBuildlogTranscript(legacyRows.map(row => JSON.stringify(row)).join("\n"), legacyKey, [], [], Date.parse(normal));
    writeJson(publicPath, { schemaVersion: 1, updatedAt: commitUpdated, commitCacheUpdatedAt: commitUpdated,
      minimumTimestampMs: Date.parse(normal), events: legacyEvents,
      watermarks: { [legacyKey]: { mtimeMs: statSync(legacyPath).mtimeMs, parserVersion: BUILDLOG_TRANSCRIPT_PARSER_VERSION, lastTimestampMs: Date.parse("2026-12-04T17:00:00Z"), promptCount: 2 } } });
    const sync = (extra: string[] = []) => execFileSync(process.execPath, ["--import", import.meta.resolve("tsx"), join(fixture, "scripts/buildlog.mjs"), "sync-prompts",
      "--brain-dir", brain, "--codex-dir", codex, ...extra], { encoding: "utf8" });
    const projection = () => JSON.parse(readFileSync(publicPath, "utf8"));
    const warm = (extra: string[]) => {
      const publicBytes = readFileSync(publicPath), privateBytes = readFileSync(privatePath);
      sync(extra);
      assert.deepEqual(readFileSync(publicPath), publicBytes);
      assert.deepEqual(readFileSync(privatePath), privateBytes);
    };
    sync(["--admit-codex", nativeId]);
    const initial = projection().events;
    assert.equal(initial.length, 3);
    const privateAdmissions = JSON.parse(readFileSync(privatePath, "utf8")).admissions;
    warm([]);

    sync(["--since", later]);
    assert.equal(projection().minimumTimestampMs, Date.parse(later));
    assert.equal(projection().events.length, 1);
    assert.equal(projection().events[0].timestamp, "2026-12-04T17:00:00Z");
    assert.equal(projection().watermarks[legacyKey].promptCount, 1);
    warm(["--since", later]);

    // This cutoff is beyond each source's unchanged filesystem mtime.
    const outside = new Date(Math.max(statSync(nativePath).mtimeMs, statSync(legacyPath).mtimeMs) + 86400000).toISOString();
    sync(["--since", outside]);
    assert.deepEqual(projection().events, []);
    assert.deepEqual(projection().watermarks, {});
    const local = JSON.parse(readFileSync(privatePath, "utf8"));
    assert.deepEqual(local.admissions, privateAdmissions);
    assert.ok(local.admittedSessions.includes(legacyKey));
    warm(["--since", outside]);

    // Filtering also applies when a cached native source is absent from discovery.
    sync([]);
    assert.deepEqual(projection().events, initial);
    const parked = join(fixture, "parked-native.jsonl");
    renameSync(nativePath, parked);
    sync(["--since", outside]);
    assert.deepEqual(projection().events, []);
    assert.deepEqual(projection().watermarks, {});
    renameSync(parked, nativePath);

    // The first legacy request is unrelated and the native first request is brief;
    // both need their preserved private admission to recover after a zero capture.
    sync([]);
    assert.deepEqual(projection().events, initial);
    assert.equal(projection().minimumTimestampMs, Date.parse(normal));
    assert.equal(Object.keys(projection().watermarks).length, 2);
    warm([]);
    assert.doesNotMatch(readFileSync(publicPath, "utf8"), /private-body-marker|private-cutoff-owner|\/private\/|\/Users\//);
    assert.equal(statSync(privatePath).mode & 0o777, 0o600);
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});
