import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "node:test";
import { BUILDLOG_TRANSCRIPT_PARSER_VERSION, parseBuildlogTranscript } from "../src/buildlog-transcript.js";

it("keeps rejected-session fingerprints private through migration, cache hits and scope changes", () => {
  const fixture = mkdtempSync(join(tmpdir(), "vapor-buildlog-cache-"));
  const root = fileURLToPath(new URL("../../../", import.meta.url));
  const brain = join(fixture, "brain");
  const writeJson = (path: string, value: unknown) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(value));
  };
  const row = (text: string) => JSON.stringify({
    source: "USER_EXPLICIT", type: "USER_INPUT", step_index: 0,
    created_at: "2026-12-04T16:00:00Z", content: `<USER_REQUEST>${text}</USER_REQUEST>`,
  });
  const admittedKey = "a11111", rejectedKey = "b22222";
  const admittedPath = join(brain, admittedKey, ".system_generated/logs/transcript.jsonl");
  const rejectedPath = join(brain, rejectedKey, ".system_generated/logs/transcript.jsonl");
  const publicPath = join(fixture, "buildlog/prompts.cache.json");
  const privatePath = join(fixture, "buildlog/.transcripts.local.json");
  const initialRequest = row("work on vapor private-body-marker");
  try {
    writeJson(join(fixture, "package.json"), { type: "module" });
    for (const relative of ["scripts/buildlog.mjs", "packages/domain/src/buildlog.ts", "packages/domain/src/buildlog-transcript.ts", "packages/domain/src/buildlog-providers.ts"]) {
      mkdirSync(dirname(join(fixture, relative)), { recursive: true });
      copyFileSync(join(root, relative), join(fixture, relative));
    }
    for (const [path, text] of [[admittedPath, initialRequest], [rejectedPath, row("unrelated private-body-marker")]]) {
      mkdirSync(dirname(path!), { recursive: true });
      writeFileSync(path!, text!);
    }
    writeJson(join(fixture, "buildlog/repos.json"), { repos: [] });
    const commitUpdated = "2026-12-04T18:00:00Z";
    writeJson(join(fixture, "buildlog/commits.cache.json"), { commits: [], updatedAt: commitUpdated });
    writeJson(publicPath, {
      schemaVersion: 1, updatedAt: commitUpdated, commitCacheUpdatedAt: commitUpdated,
      minimumTimestampMs: Date.parse("2026-12-04T11:50:00-04:00"),
      events: parseBuildlogTranscript(initialRequest, admittedKey, [], [], 0),
      watermarks: Object.fromEntries([[admittedKey, admittedPath], [rejectedKey, rejectedPath]].map(([key, path]) => [key, {
        mtimeMs: statSync(path!).mtimeMs, parserVersion: BUILDLOG_TRANSCRIPT_PARSER_VERSION,
        lastTimestampMs: 0, promptCount: key === admittedKey ? 1 : 0,
      }])),
    });
    const sync = () => execFileSync(process.execPath, [
      "--import", import.meta.resolve("tsx"), join(fixture, "scripts/buildlog.mjs"), "sync-prompts", "--brain-dir", brain,
    ], { encoding: "utf8" });

    assert.match(sync(), /0 transcripts scanned, 2 unchanged cache hits/);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(publicPath, "utf8")).watermarks), [admittedKey]);
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(privatePath, "utf8")).watermarks), [rejectedKey]);
    assert.equal(statSync(privatePath).mode & 0o777, 0o600);
    const publicBytes = readFileSync(publicPath);
    const privateBytes = readFileSync(privatePath);
    assert.doesNotMatch(publicBytes.toString(), /b22222|private-body-marker/);

    assert.match(sync(), /0 transcripts scanned, 2 unchanged cache hits/);
    assert.deepEqual(readFileSync(publicPath), publicBytes);
    assert.deepEqual(readFileSync(privatePath), privateBytes);

    writeFileSync(rejectedPath, row("unrelated changed private-body-marker"));
    utimesSync(rejectedPath, 2000000000, 2000000000);
    assert.match(sync(), /1 transcripts scanned, 1 unchanged cache hits/);
    assert.deepEqual(readFileSync(publicPath), publicBytes);

    writeFileSync(admittedPath, row("You are a subagent working on vapor"));
    utimesSync(admittedPath, 2000000001, 2000000001);
    assert.match(sync(), /1 transcripts scanned, 1 unchanged cache hits/);
    const removed = JSON.parse(readFileSync(publicPath, "utf8"));
    assert.deepEqual(removed.events, []);
    assert.deepEqual(removed.watermarks, {});
    assert.deepEqual(new Set(Object.keys(JSON.parse(readFileSync(privatePath, "utf8")).watermarks)), new Set([admittedKey, rejectedKey]));
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
