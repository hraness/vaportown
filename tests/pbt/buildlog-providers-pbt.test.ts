import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { parseBuildlogClaudeTranscript, parseBuildlogCodexTranscript, summarizeBuildlogProviders } from "../../packages/domain/src/buildlog-providers.js";

const epoch = Date.parse("2026-12-04T16:00:00Z");
const at = (seconds: number) => new Date(epoch + seconds * 1000).toISOString();
const raw = (...rows: unknown[]) => rows.map(row => JSON.stringify(row)).join("\n");
const words = fc.array(fc.constantFrom("ship", "trace", "work", "continue", "measure"), { maxLength: 40 });

describe("native buildlog provider invariants", () => {
  it("conserves Codex words and tool calls despite mirrored source records and arbitrary tool output", () => {
    fc.assert(fc.property(words, fc.integer({ min: 0, max: 30 }), fc.string(), (tokens, calls, noise) => {
      const text = ["vapor", ...tokens].join(" ");
      const request = { type: "response_item", timestamp: at(0), payload: { type: "message", role: "user", id: "u", content: [{ type: "input_text", text }] } };
      const tools = Array.from({ length: calls }, (_, i) => ({ type: "response_item", timestamp: at(i + 2), payload: { type: "function_call", call_id: `tool-${i}`, arguments: noise } }));
      const events = parseBuildlogCodexTranscript(raw({ type: "session_meta", payload: { id: "private-session", thread_source: "user" } }, request, request,
        { type: "event_msg", timestamp: at(1), payload: { type: "user_message", message: text } }, ...tools, ...tools,
        { type: "response_item", timestamp: at(100), payload: { type: "function_call_output", output: noise } }), "same", [], [], epoch);
      assert.equal(events.length, 1);
      assert.equal(events[0]!.words, tokens.length + 1);
      assert.equal(events[0]!.chars, text.length);
      assert.equal(events[0]!.toolCalls, calls);
      assert.equal(events[0]!.observedEndMs, epoch + 100000);
      assert.equal(events[0]!.sessionKey, "codex:same");
      assert.equal("arguments" in events[0]!, false);
      assert.equal("content" in events[0]!, false);
    }), { numRuns: 100 });
  });

  it("conserves Claude words and unique tool uses while never treating tool results as humans", () => {
    fc.assert(fc.property(words, fc.integer({ min: 0, max: 30 }), fc.string(), (tokens, calls, noise) => {
      const text = ["vapor", ...tokens].join(" ");
      const request = { type: "user", timestamp: at(0), uuid: "u", message: { role: "user", content: text } };
      const tools = Array.from({ length: calls }, (_, i) => ({ type: "tool_use", id: `tool-${i}`, input: noise }));
      const events = parseBuildlogClaudeTranscript(raw(request, request,
        { type: "assistant", timestamp: at(10), uuid: "a", message: { role: "assistant", content: [...tools, ...tools] } },
        { type: "user", timestamp: at(20), uuid: "result", message: { role: "user", content: [{ type: "tool_result", content: noise }] } }), "same", [], [], epoch);
      assert.equal(events.length, 1);
      assert.equal(events[0]!.words, tokens.length + 1);
      assert.equal(events[0]!.toolCalls, calls);
      assert.equal(events[0]!.sessionKey, "claude:same");
      assert.equal("message" in events[0]!, false);
      assert.equal("input" in events[0]!, false);
    }), { numRuns: 100 });
  });

  it("never throws or invents samples from arbitrary malformed source bytes", () => {
    fc.assert(fc.property(fc.string(), input => {
      assert.deepEqual(parseBuildlogCodexTranscript(input, "same", [], [], epoch), []);
      assert.deepEqual(parseBuildlogClaudeTranscript(input, "same", [], [], epoch), []);
      assert.ok(summarizeBuildlogProviders([]).every(source => source.promptCount === 0 && source.status === "ready"));
    }), { numRuns: 150 });
  });

  it("keeps provider identity distinct even when a caller supplies the same anonymous session key", () => {
    fc.assert(fc.property(words, tokens => {
      const text = ["vapor", ...tokens].join(" ");
      const codex = parseBuildlogCodexTranscript(raw({ type: "response_item", timestamp: at(0), payload: { type: "message", role: "user", content: [{ type: "input_text", text }] } }), "same", [], [], epoch);
      const claude = parseBuildlogClaudeTranscript(raw({ type: "user", timestamp: at(0), message: { role: "user", content: text } }), "same", [], [], epoch);
      assert.notEqual(codex[0]!.id, claude[0]!.id);
      assert.notEqual(codex[0]!.sessionKey, claude[0]!.sessionKey);
      assert.equal(summarizeBuildlogProviders([...codex, ...claude]).reduce((sum, source) => sum + source.promptCount, 0), 2);
    }), { numRuns: 100 });
  });
});
