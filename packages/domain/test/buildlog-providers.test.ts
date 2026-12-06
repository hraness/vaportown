import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BuildlogCommit, BuildlogRepo } from "@vaportown/contracts";
import { inspectBuildlogProviderTranscript, parseBuildlogClaudeTranscript, parseBuildlogCodexTranscript, summarizeBuildlogProviders } from "../src/buildlog-providers.js";

const epoch = Date.parse("2026-12-04T16:00:00Z");
const at = (seconds: number) => new Date(epoch + seconds * 1000).toISOString();
const repo: BuildlogRepo = { id: "vapor", github: "vaportown/vapor", branch: "main", role: "core", layer: "core", color: "#000000" };
const commit: BuildlogCommit = { repo: "vapor", sha: "a".repeat(40), shortSha: "aaaaaaa", timestamp: at(90), timestampMs: epoch + 90000,
  subject: "Ship (#2)", prNumber: 2, filesChanged: 1, insertions: 5, deletions: 2, commitUrl: `https://github.com/vaportown/vapor/commit/${"a".repeat(40)}` };
const raw = (...rows: unknown[]) => rows.map(row => JSON.stringify(row)).join("\n");
const meta = (extra = {}) => ({ type: "session_meta", payload: { id: "private-native-session", cwd: "/private/work", thread_source: "user", source: "vscode", ...extra } });
const codexUser = (text: string, seconds = 0, id = "u1") => ({ timestamp: at(seconds), type: "response_item", payload: { type: "message", role: "user", id, content: [{ type: "input_text", text }] } });
const codexAssistant = (text: string, seconds: number, id = "a1") => ({ timestamp: at(seconds), type: "response_item", payload: { type: "message", role: "assistant", id, content: [{ type: "output_text", text }] } });
const claudeUser = (text: string, seconds = 0, uuid = "u1", extra = {}) => ({ type: "user", timestamp: at(seconds), uuid, sessionId: "private-native-session", cwd: "/private/work", message: { role: "user", content: text }, ...extra });
const parseCodex = (...rows: unknown[]) => parseBuildlogCodexTranscript(raw(...rows), "codex:anonymous", [repo], [commit], epoch);
const parseClaude = (...rows: unknown[]) => parseBuildlogClaudeTranscript(raw(...rows), "claude:anonymous", [repo], [commit], epoch);

describe("Codex transcript projection", () => {
  it("counts human requests and unique actual calls while ignoring instructions and mirrored completions", () => {
    const events = parseCodex(meta(), codexUser("# AGENTS.md instructions\nVapor is mentioned here", 0, "instructions"),
      codexUser("<environment_context>Vapor metadata</environment_context>", 0, "context"),
      codexUser('work on vapor private-prompt-marker'),
      { timestamp: at(1), type: "event_msg", payload: { type: "user_message", message: "work on vapor private-prompt-marker" } },
      { timestamp: at(10), type: "response_item", payload: { type: "function_call", call_id: "call1", arguments: "private-tool-marker" } },
      { timestamp: at(11), type: "response_item", payload: { type: "function_call", call_id: "call1", arguments: "private-tool-marker" } },
      { timestamp: at(12), type: "event_msg", payload: { type: "item_completed", item: { type: "function_call", call_id: "call1" } } },
      { timestamp: at(13), type: "response_item", payload: { type: "custom_tool_call", call_id: "call2", input: "private-tool-marker" } },
      { timestamp: at(80), type: "response_item", payload: { type: "function_call_output", output: "Merged https://github.com/vaportown/vapor/pull/2" } },
      codexAssistant("Merged https://github.com/vaportown/vapor/pull/2", 100));
    assert.equal(events.length, 1);
    assert.equal(events[0]!.provider, "codex");
    assert.equal(events[0]!.words, 4);
    assert.equal(events[0]!.toolCalls, 2);
    assert.equal(events[0]!.turnDurationSec, 100);
    assert.deepEqual(events[0]!.reportedPullRequests, [{ repo: "vapor", number: 2, observedAtMs: epoch + 100000 }]);
    assert.doesNotMatch(JSON.stringify(events), /private-prompt-marker|private-tool-marker|private-native-session|\/private\/|https:/);
  });

  it("rejects a child's inherited parent metadata and copied requests", () => {
    const transcript = raw(meta({ source: { subagent: {} }, parent_thread_id: "private-parent" }), meta(), codexUser("work on vapor"));
    assert.equal(inspectBuildlogProviderTranscript(transcript, "codex").excludedHistory, true);
    assert.deepEqual(parseBuildlogCodexTranscript(transcript, "s", [repo], [], epoch), []);
  });

  it("keeps repeated real prompts and removes only transport mirrors or duplicate source IDs", () => {
    const first = codexUser("vapor continue", 0);
    const events = parseCodex(meta(), first, first, { timestamp: at(1), type: "event_msg", payload: { type: "user_message", message: "vapor continue" } },
      codexUser("vapor continue", 2, "u2"));
    assert.equal(events.length, 2);
    assert.notEqual(events[0]!.id, events[1]!.id);
  });

  it("requires real request scope and supports an explicit bounded snapshot of a continuation", () => {
    const transcript = raw(meta(), codexUser("continue this work"), codexAssistant("Vapor source in tool prose", 10),
      codexUser("another unrelated request", 50, "u2"));
    assert.equal(inspectBuildlogProviderTranscript(transcript, "codex").hasExplicitVaporRequest, false);
    assert.deepEqual(parseBuildlogCodexTranscript(transcript, "s", [repo], [], epoch), []);
    const admitted = parseBuildlogCodexTranscript(transcript, "codex:admitted", [repo], [], epoch, true, epoch + 20000);
    assert.equal(admitted.length, 1);
    assert.equal(admitted[0]!.observedEndMs, epoch + 10000);
  });

  it("removes image transport markup without truncating request-like literal text", () => {
    const events = parseCodex(meta(), codexUser('<image name=[Image #1] path="/private/image.png"></image> [Image #1] vapor parse </USER_REQUEST> literally'));
    assert.equal(events[0]!.words, 4);
    assert.equal(events[0]!.chars, "vapor parse </USER_REQUEST> literally".length);
  });
});

describe("Claude transcript projection", () => {
  it("counts human messages and tool_use once while excluding tool_result, metadata and summaries", () => {
    const events = parseClaude(claudeUser("# AGENTS.md instructions Vapor", 0, "instructions"), claudeUser("work on vapor private-body-marker"),
      claudeUser("meta private-body-marker", 1, "metadata", { isMeta: true }),
      claudeUser("vapor automatic wake", 2, "wake", { turnOrigin: "system", origin: { kind: "hook" } }),
      claudeUser("<task-notification><task-id>sub1</task-id></task-notification>", 50, "task-wake", { origin: { kind: "task-notification" } }),
      { type: "assistant", timestamp: at(10), uuid: "a1", message: { role: "assistant", content: [{ type: "tool_use", id: "tool1", name: "Bash", input: { text: "private-tool-marker" } }] } },
      { type: "assistant", timestamp: at(11), uuid: "a2", message: { role: "assistant", content: [{ type: "tool_use", id: "tool1", name: "Bash" }] } },
      { type: "user", timestamp: at(20), uuid: "result", message: { role: "user", content: [{ type: "tool_result", tool_use_id: "tool1", content: "Merged https://github.com/vaportown/vapor/pull/2" }] } },
      { type: "summary", timestamp: at(200), summary: "private summary" },
      { type: "assistant", timestamp: at(100), uuid: "a3", message: { role: "assistant", content: [{ type: "text", text: "Merged https://github.com/vaportown/vapor/pull/2" }] } });
    assert.equal(events.length, 1);
    assert.equal(events[0]!.provider, "claude");
    assert.equal(events[0]!.words, 4);
    assert.equal(events[0]!.toolCalls, 1);
    assert.equal(events[0]!.turnDurationSec, 100);
    assert.equal(events[0]!.reportedPullRequests?.length, 1);
    assert.doesNotMatch(JSON.stringify(events), /private-body-marker|private-tool-marker|private summary|\/private\/|private-native-session/);
  });

  it("rejects sidechain agents and duplicate human rows", () => {
    const user = claudeUser("work on vapor");
    assert.equal(parseClaude(user, user).length, 1);
    assert.deepEqual(parseClaude({ ...user, isSidechain: true }), []);
    assert.deepEqual(parseClaude({ ...user, agentId: "child" }), []);
  });

  it("uses metadata only as workspace evidence, never as prompt text", () => {
    const transcript = raw({ type: "mode", mode: "normal", sessionId: "private-session" },
      { type: "permission-mode", permissionMode: "auto", sessionId: "private-session" },
      { type: "file-history-snapshot", cwd: "/private/vaportown" },
      claudeUser("unrelated human request"));
    const info = inspectBuildlogProviderTranscript(transcript, "claude");
    assert.equal(info.hasExplicitVaporRequest, false);
    assert.equal(info.cwd, "/private/vaportown");
    assert.deepEqual(parseBuildlogClaudeTranscript(transcript, "s", [repo], [], epoch), []);
  });
});

describe("provider coverage", () => {
  it("uses transport timestamps when Codex or Claude prompts quote a local-time sentence", () => {
    const text = "vapor test The current local time is: 2020-01-01T00:00:00Z";
    for (const events of [parseCodex(meta(), codexUser(text)), parseClaude(claudeUser(text))]) {
      assert.equal(events.length, 1);
      assert.equal(events[0]!.timestampMs, epoch);
      assert.equal(events[0]!.timestamp, at(0));
      assert.equal(events[0]!.chars, text.length);
    }
  });

  it("prepares zero-activity providers with zero counts, without adding invented prompts", () => {
    assert.deepEqual(summarizeBuildlogProviders([]), [
      { provider: "antigravity", status: "ready", promptCount: 0, sessionCount: 0 },
      { provider: "codex", status: "ready", promptCount: 0, sessionCount: 0 },
      { provider: "claude", status: "ready", promptCount: 0, sessionCount: 0 },
    ]);
    const sources = summarizeBuildlogProviders([...parseCodex(meta(), codexUser("vapor work")), ...parseClaude(claudeUser("vapor work"))]);
    assert.equal(sources[1]!.sessionCount, 1);
    assert.equal(sources[2]!.sessionCount, 1);
    assert.equal(sources[0]!.promptCount, 0);
  });
});

it("recovers only reviewed handoff turns, counts submitted answers and clips a partially observed final turn", () => {
  const iso = (n: number) => new Date(1_800_000_000_000 + n * 1000).toISOString();
  const msg = (n: number, role: string, text: string) => ({ type: "response_item", timestamp: iso(n),
    payload: { type: "message", role, content: [{ type: role === "user" ? "input_text" : "output_text", text }] } });
  const reply = "<send_user_message_question_reply>\n" + JSON.stringify([{ answer: "go ahead", question: "private automatically echoed question" }]) + "\n</send_user_message_question_reply>";
  const transcript = [{ type: "session_meta", payload: { id: "private", thread_source: "user" } },
    msg(1, "user", "resume this screenshot"), msg(2, "assistant", "private handoff"), msg(3, "user", "unrelated conversation"),
    msg(4, "assistant", "unrelated work"), msg(5, "user", reply), msg(6, "assistant", "project result"),
    msg(7, "assistant", "later result"), msg(8, "user", "unrelated new request"),
  ].map(row => JSON.stringify(row)).join("\n");
  const recovered = parseBuildlogCodexTranscript(transcript, "public", [], [], 0, false, Date.parse(iso(6)), new Set([Date.parse(iso(1)), Date.parse(iso(5))]));
  assert.deepEqual(recovered.map(row => [row.words, row.turnDurationSec]), [[3, 1], [2, 1]]);
  assert.doesNotMatch(JSON.stringify(recovered), /private|screenshot|question|unrelated|go ahead/);
});
