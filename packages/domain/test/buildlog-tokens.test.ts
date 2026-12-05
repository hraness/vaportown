import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BuildlogChaptersFile, BuildlogPromptEvent, BuildlogProvider } from "@vaportown/contracts";
import { compileBuildlogDataset, renderBuildlogMarkdown } from "../src/buildlog.js";
import { isBuildlogTokenUsageLedger, projectBuildlogTokenUsage, summarizeBuildlogTokenUsage } from "../src/buildlog-tokens.js";

const epoch = Date.parse("2026-12-04T16:00:00Z");
const at = (seconds: number) => new Date(epoch + seconds * 1000).toISOString();
const raw = (...rows: unknown[]) => rows.map(row => JSON.stringify(row)).join("\n");
function event(provider: BuildlogProvider, start = 0, end = 20, id = "p"): BuildlogPromptEvent {
  return { id, sessionKey: `${provider}:public`, provider, timestamp: at(start), timestampMs: epoch + start * 1000,
    observedEndMs: epoch + end * 1000, words: 3, chars: 15 };
}
const agy = (second: number, input = 10, cached = 100, output = 4, extra = {}) => ({ source: "MODEL", type: "PLANNER_RESPONSE",
  created_at: at(second), step_index: 1, input_tokens: input, cache_read_tokens: cached, output_tokens: output, ...extra });
const meta = { type: "session_meta", payload: { id: "private-native-id", thread_source: "user" } };
const codex = (second: number, input: number, cached: number, output: number) => ({ type: "event_msg", timestamp: at(second),
  payload: { type: "token_count", info: { total_token_usage: { input_tokens: input, cached_input_tokens: cached,
    output_tokens: output, reasoning_output_tokens: output, total_tokens: input + output } } } });

describe("frozen parent-token accounting", () => {
  it("counts AGY response usage once, keeps distinct calls sharing a step, and clips exact frozen windows", () => {
    const request = event("antigravity", 0, 10), first = agy(1), other = agy(2, 20, 200, 8);
    const observation = projectBuildlogTokenUsage(raw(agy(-1), first, first, other,
      agy(3, 1, 1, 1, { source: "SYSTEM", type: "CHECKPOINT" }), agy(11),
      agy(4, -1), agy(5, 1, 1, Number.MAX_SAFE_INTEGER)), "antigravity", [request]);
    assert.deepEqual(observation, [{ promptId: "p", sessionKey: request.sessionKey, provider: "antigravity",
      inputTokens: 330, cachedInputTokens: 300, outputTokens: 12, usageRecords: 2 }]);
    assert.equal(JSON.stringify(observation).includes("content"), false);
  });

  it("differences Codex cumulative usage across repeated snapshots, reset baselines and out-of-window work", () => {
    const request = event("codex", 5, 20);
    const observation = projectBuildlogTokenUsage(raw(meta, codex(1, 100, 70, 10), codex(6, 130, 90, 15),
      codex(7, 130, 90, 15), codex(8, 5, 0, 1), codex(10, 20, 10, 3), codex(21, 1000, 900, 100)), "codex", [request]);
    assert.deepEqual(observation, [{ promptId: "p", sessionKey: request.sessionKey, provider: "codex",
      inputTokens: 45, cachedInputTokens: 30, outputTokens: 7, usageRecords: 2 }]);
  });

  it("leaves a missing Codex origin unknown and never adds reasoning to output a second time", () => {
    const request = event("codex");
    assert.deepEqual(projectBuildlogTokenUsage(raw(codex(1, 100, 50, 10)), "codex", [request]), []);
    const observation = projectBuildlogTokenUsage(raw(codex(1, 100, 50, 10), codex(2, 130, 70, 15)), "codex", [request]);
    assert.equal(observation[0]?.outputTokens, 5);
    assert.equal(observation[0]?.inputTokens, 30);
    assert.deepEqual(projectBuildlogTokenUsage(raw(meta, codex(21, 100, 50, 10)), "codex", [request]), []);
    assert.deepEqual(projectBuildlogTokenUsage(raw({ type: "session_meta", payload: {} }, codex(1, 100, 50, 10)), "codex", [request]), []);
    const invalid = codex(2, 110, 500, 12);
    const guarded = projectBuildlogTokenUsage(raw(meta, codex(1, 100, 50, 10), invalid, codex(3, 130, 70, 15), codex(4, 140, 75, 17)), "codex", [request]);
    assert.equal(guarded[0]?.inputTokens, 110);
    assert.equal(guarded[0]?.outputTokens, 12);
  });

  it("rejects fork and delegated histories even when a caller supplied captured events", () => {
    assert.deepEqual(projectBuildlogTokenUsage(raw({ ...meta, payload: { ...meta.payload, parent_thread_id: "private-parent" } },
      meta, codex(1, 100, 50, 10)), "codex", [event("codex")]), []);
    assert.deepEqual(projectBuildlogTokenUsage(raw(agy(1), { source: "subagent" }), "antigravity", [event("antigravity")]), []);
    assert.deepEqual(projectBuildlogTokenUsage(raw({ type: "assistant", isSidechain: true }), "claude", [event("claude")]), []);
  });

  it("normalizes future Claude cache reads/writes and deduplicates streamed representations of a message", () => {
    const message = (second: number, output: number) => ({ type: "assistant", uuid: `row-${second}`, timestamp: at(second),
      message: { id: "private-message", usage: { input_tokens: 10, cache_read_input_tokens: 100,
        cache_creation_input_tokens: 20, output_tokens: output }, content: "private-text" } });
    const observation = projectBuildlogTokenUsage(raw(message(1, 2), message(2, 4), message(2, 4), message(21, 1000)), "claude", [event("claude")]);
    assert.deepEqual(observation, [{ promptId: "p", sessionKey: "claude:public", provider: "claude",
      inputTokens: 130, cachedInputTokens: 100, outputTokens: 4, usageRecords: 1 }]);
    assert.doesNotMatch(JSON.stringify(observation), /private-message|private-text/);
  });

  it("keeps unknown providers null and validates coverage, exact fields and cached subsets", () => {
    const request = event("antigravity"), observation = projectBuildlogTokenUsage(raw(agy(1)), "antigravity", [request]);
    const ledger = summarizeBuildlogTokenUsage([...observation, ...observation], [request, event("codex", 0, 20, "other")]);
    assert.equal(ledger[0]?.coveredPrompts, 1);
    assert.equal(ledger[0]?.inputTokens, 110);
    assert.equal(ledger[1]?.outputTokens, null);
    assert.equal(ledger[2]?.coveredSessions, 0);
    assert.ok(isBuildlogTokenUsageLedger(ledger, [request]));
    assert.equal(isBuildlogTokenUsageLedger([{ ...ledger[0], privatePath: "never-public" }, ...ledger.slice(1)], [request]), false);
    assert.equal(isBuildlogTokenUsageLedger([{ ...ledger[0], coveredPrompts: 2 }, ...ledger.slice(1)], [request]), false);
    assert.equal(isBuildlogTokenUsageLedger([{ ...ledger[0], cachedInputTokens: 1000 }, ...ledger.slice(1)], [request]), false);
  });

  it("preserves existing event bytes while optionally rendering the ledger in the Markdown edition", () => {
    const request = event("antigravity"), before = JSON.stringify([request]);
    const ledger = summarizeBuildlogTokenUsage(projectBuildlogTokenUsage(raw(agy(1)), "antigravity", [request]), [request]);
    const chapters: BuildlogChaptersFile = { schemaVersion: 1, meta: { title: "Capture", subtitle: "", thesis: "", editorialVoice: "", updatedAt: at(20) }, chapters: [] };
    const { dataset } = compileBuildlogDataset([], [], chapters, 30, [request], [], [], ledger);
    assert.equal(JSON.stringify(dataset.operator?.events), before);
    assert.deepEqual(dataset.operator?.tokenUsage, ledger);
    assert.match(renderBuildlogMarkdown(dataset, "https://vapor.town"), /Reported Agent Token Usage/);
    assert.equal(compileBuildlogDataset([], [], chapters, 30, [request]).dataset.operator?.tokenUsage, undefined);
  });
});
