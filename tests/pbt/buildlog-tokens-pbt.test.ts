import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogPromptEvent, BuildlogProvider } from "@vaportown/contracts";
import { isBuildlogTokenUsageLedger, projectBuildlogTokenUsage, summarizeBuildlogTokenUsage } from "../../packages/domain/src/buildlog-tokens.js";

const epoch = Date.parse("2026-12-04T16:00:00Z"), at = (second: number) => new Date(epoch + second * 1000).toISOString();
const samples = fc.array(fc.record({ fresh: fc.integer({ min: 0, max: 100000 }), cache: fc.integer({ min: 0, max: 100000 }),
  output: fc.integer({ min: 1, max: 10000 }) }), { minLength: 1, maxLength: 35 });
const event = (provider: BuildlogProvider): BuildlogPromptEvent => ({ id: "public-prompt", sessionKey: `${provider}:public`, provider,
  timestamp: at(0), timestampMs: epoch, observedEndMs: epoch + 40000, words: 3, chars: 15 });
const raw = (rows: unknown[]) => rows.map(row => JSON.stringify(row)).join("\n");

describe("token conservation and privacy properties", () => {
  it("conserves per-response AGY counters under exact transport mirrors, arbitrary private text and repeated steps", () => {
    fc.assert(fc.property(samples, fc.string(), (values, privateText) => {
      const request = event("antigravity");
      const rows = values.map((value, index) => ({ source: "MODEL", type: "PLANNER_RESPONSE", step_index: 0, created_at: at(index + 1),
        content: `private-marker-${privateText}`, input_tokens: value.fresh, cache_read_tokens: value.cache, output_tokens: value.output }));
      const observations = projectBuildlogTokenUsage(raw(rows.flatMap(row => [row, row])), "antigravity", [request]);
      assert.equal(observations[0]?.inputTokens, values.reduce((sum, value) => sum + value.fresh + value.cache, 0));
      assert.equal(observations[0]?.cachedInputTokens, values.reduce((sum, value) => sum + value.cache, 0));
      assert.equal(observations[0]?.outputTokens, values.reduce((sum, value) => sum + value.output, 0));
      assert.equal(observations[0]?.usageRecords, values.length);
      assert.doesNotMatch(JSON.stringify(observations), /private-marker/);
      assert.ok(isBuildlogTokenUsageLedger(summarizeBuildlogTokenUsage(observations, [request]), [request]));
    }), { numRuns: 200 });
  });

  it("conserves Codex cumulative increments without repeated-snapshot or future-observation inflation", () => {
    fc.assert(fc.property(samples, values => {
      const request = event("codex"), rows: unknown[] = [{ type: "session_meta", payload: { id: "private-native-id", thread_source: "user" } }];
      let input = 0, cached = 0, output = 0;
      for (const [index, value] of values.entries()) {
        input += value.fresh + value.cache; cached += value.cache; output += value.output;
        const row = { type: "event_msg", timestamp: at(index + 1), payload: { type: "token_count", info: {
          total_token_usage: { input_tokens: input, cached_input_tokens: cached, output_tokens: output, reasoning_output_tokens: output } } } };
        rows.push(row, row);
      }
      rows.push({ type: "event_msg", timestamp: at(100), payload: { type: "token_count", info: {
        total_token_usage: { input_tokens: input + 1000000, cached_input_tokens: cached, output_tokens: output + 1000000 } } } });
      const observations = projectBuildlogTokenUsage(raw(rows), "codex", [request]);
      assert.equal(observations[0]?.inputTokens, input);
      assert.equal(observations[0]?.cachedInputTokens, cached);
      assert.equal(observations[0]?.outputTokens, output);
      assert.equal(observations[0]?.usageRecords, values.length);
      assert.doesNotMatch(JSON.stringify(observations), /private-native-id/);
      assert.ok(isBuildlogTokenUsageLedger(summarizeBuildlogTokenUsage(observations, [request]), [request]));
    }), { numRuns: 200 });
  });

  it("normalizes Claude cache subsets and makes repeated assistant representations idempotent", () => {
    fc.assert(fc.property(samples, values => {
      const request = event("claude");
      const rows = values.map((value, index) => ({ type: "assistant", timestamp: at(index + 1), uuid: `private-row-${index}`,
        message: { id: `private-message-${index}`, content: "private-body-marker", usage: { input_tokens: value.fresh,
          cache_read_input_tokens: value.cache, cache_creation_input_tokens: 5, output_tokens: value.output } } }));
      const observations = projectBuildlogTokenUsage(raw(rows.flatMap(row => [row, row])), "claude", [request]);
      assert.equal(observations[0]?.inputTokens, values.reduce((sum, value) => sum + value.fresh + value.cache + 5, 0));
      assert.equal(observations[0]?.outputTokens, values.reduce((sum, value) => sum + value.output, 0));
      assert.equal(observations[0]?.usageRecords, values.length);
      assert.doesNotMatch(JSON.stringify(observations), /private-row|private-message|private-body/);
    }), { numRuns: 150 });
  });

  it("never invents usage from arbitrary malformed bytes or from an absent source", () => {
    fc.assert(fc.property(fc.string(), bytes => {
      for (const provider of ["antigravity", "codex", "claude"] as const) {
        assert.deepEqual(projectBuildlogTokenUsage(bytes, provider, [event(provider)]), []);
        assert.deepEqual(projectBuildlogTokenUsage(bytes, provider, []), []);
      }
      assert.ok(summarizeBuildlogTokenUsage([], []).every(row => row.inputTokens === null && row.outputTokens === null && row.coveredPrompts === 0));
    }), { numRuns: 150 });
  });
});

it("clips linked worker receipts to the capture endpoint and ignores arbitrary inherited counters at replayed timestamps", async () => {
  const { projectBuildlogCodexReceipts } = await import("../../packages/domain/src/buildlog-tokens.js");
  fc.assert(fc.property(samples, fc.integer({ min: 0, max: 1000000 }), (values, inherited) => {
    const id = "private-worker", launch = 2, end = event("codex").observedEndMs!;
    const counter = (input: number) => ({ input_tokens: input, cached_input_tokens: 0, output_tokens: 0 });
    const token = (ordinal: number, time: number, value: number, owner = id) => ({ type: "token_usage_record", ordinal, timestamp: at(time),
      payload: { response_id: "reply-" + ordinal, thread_id: owner, root_turn_id: "known-parent-turn", turn_id: "worker-turn", usage: counter(value) } });
    const rows: unknown[] = [
      { type: "session_meta", payload: { id, timestamp: at(launch), thread_source: "subagent", forked_from_id: "private-parent", subagent_history_start_ordinal: 3 } },
      token(1, launch, inherited), token(2, launch + 1, inherited + 200, "parent"),
      { type: "event_msg", ordinal: 3, timestamp: at(launch), payload: { type: "thread_settings_applied", thread_id: id } },
    ];
    let total = 0;
    for (const [i, value] of values.entries()) {
      total += value.output;
      rows.push(token(4 + i, launch + i + 1, value.output));
    }
    rows.push(token(rows.length, (end - epoch) / 1000 + 1, total + inherited + 5000));
    const [measured] = projectBuildlogCodexReceipts(raw(rows), id, new Map([["known-parent-turn", [{ event: event("codex"), until: Infinity }]]]), end, epoch + launch * 1000);
    assert.equal(measured?.inputTokens, total);
    assert.equal(measured?.usageRecords, values.length);
    assert.doesNotMatch(JSON.stringify(measured), /private-worker|private-parent/);
  }), { numRuns: 150 });
});
