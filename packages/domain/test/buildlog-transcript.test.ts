import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runInNewContext } from "node:vm";
import type { BuildlogCommit, BuildlogPullRequest, BuildlogRepo } from "@vaportown/contracts";
import {
  hasVaporBuildlogFirstRequest,
  mergeBuildlogPullRequests,
  parseBuildlogTranscript,
} from "../src/buildlog-transcript.js";

const START = Date.parse("2026-12-04T16:00:00Z");
const repo: BuildlogRepo = { id: "vapor", github: "vaportown/vapor", branch: "main", role: "Core", layer: "core", color: "#000000" };
const commit: BuildlogCommit = {
  repo: "vapor", sha: "a".repeat(40), shortSha: "a".repeat(7),
  timestamp: "2026-12-04T16:04:00Z", timestampMs: START + 240000,
  subject: "Ship (#2)", prNumber: 2, filesChanged: 2, insertions: 30, deletions: 4,
  commitUrl: `https://github.com/vaportown/vapor/commit/${"a".repeat(40)}`,
};
const receipt: BuildlogPullRequest = {
  repo: "vapor", number: 2, url: "https://github.com/vaportown/vapor/pull/2",
  createdAt: "2026-12-04T16:01:00Z", mergedAt: "2026-12-04T16:05:00Z",
  mergeCommitSha: commit.sha, insertions: 30, deletions: 4, filesChanged: 2,
};
const at = (seconds: number) => new Date(START + seconds * 1000).toISOString();
const user = (content: string, seconds = 0, step = 0) => ({ source: "USER_EXPLICIT", type: "USER_INPUT", created_at: at(seconds), step_index: step, content: `<USER_REQUEST>${content}</USER_REQUEST>` });
const model = (content: string, seconds: number, type = "PLANNER_RESPONSE", tool_calls: unknown[] = []) => ({ source: "MODEL", type, created_at: at(seconds), content, tool_calls });
const raw = (...rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join("\n");
const parse = (...rows: unknown[]) => parseBuildlogTranscript(raw(...rows), "sample", [repo], [commit], START);

describe("private transcript projection", () => {
  it("rejects an unclosed request with a long whitespace run within a bounded scan", () => {
    const request = { ...user(""), content: "<USER_REQUEST>" + " ".repeat(200_000) + "vapor" };
    const verify = () => {
      assert.equal(hasVaporBuildlogFirstRequest(raw(request)), false);
      assert.deepEqual(parse(request), []);
    };
    runInNewContext("verify()", { verify }, { timeout: 2000 });
  });

  it("trims request padding while excluding adjacent metadata", () => {
    const request = { ...user(""), content: "before<USER_REQUEST>\n  work on vapor\t\n</USER_REQUEST><ADDITIONAL_METADATA>private metadata</ADDITIONAL_METADATA>" };
    const events = parse(request);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.words, 3);
    assert.equal(events[0]!.chars, "work on vapor".length);
  });

  it("admits a new session only from its first explicit Vapor user request", () => {
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("work on vapor.town"))), true);
    assert.equal(hasVaporBuildlogFirstRequest(raw(user("work on unrelated project"), model("vapor.town", 1))), false);
    assert.equal(hasVaporBuildlogFirstRequest(raw(model("vapor.town", 1))), false);
  });

  it("starts at Vapor scope, counts real calls, and never retains prompt bodies or tool output", () => {
    const events = parse(
      user("research unrelated libraries"), model("not project work", 10),
      user("work on vapor secret-marker", 60, 2),
      model("", 65, "PLANNER_RESPONSE", [{ name: "run_command" }, { name: "edit_file" }]),
      model("merged https://github.com/vaportown/vapor/pull/2", 300, "GENERIC"),
      model("Merged https://github.com/vaportown/vapor/pull/2", 310),
      user("keep going", 400, 6), model("done", 420),
    );
    assert.equal(events.length, 2);
    assert.equal(events[0]!.words, 4);
    assert.equal(events[0]!.toolCalls, 2);
    assert.equal(events[0]!.turnDurationSec, 250);
    assert.deepEqual(events[0]!.reportedPullRequests, [{ repo: "vapor", number: 2, observedAtMs: START + 310000 }]);
    assert.equal(events[1]!.turnDurationSec, 20);
    assert.doesNotMatch(JSON.stringify(events), /secret-marker|run_command|edit_file|https:/);
  });

  it("keeps system wakeups out of prompt and tool counts, and stops unrelated work", () => {
    const events = parse(user("work on vapor"),
      user("PR watch: merged #2", 30, 2),
      { source: "SYSTEM", type: "SYSTEM_MESSAGE", created_at: at(50), content: "wake up" },
      model("progress", 60),
      user("dawn website", 70, 5), model("unrelated", 80), user("continue", 90, 7),
    );
    assert.equal(events.length, 1);
    assert.equal(events[0]!.turnDurationSec, 60);
    assert.equal(events[0]!.toolCalls, 0);
  });

  it("rejects subagent sessions even when they contain user-shaped nested data", () => {
    assert.deepEqual(parse(user("You are a subagent working on vapor"), model("Merged vapor#2", 300)), []);
  });

  it("ignores unqualified PR numbers, planned merges, and unknown URLs", () => {
    const events = parse(user("work on vapor"), model("PR #2; https://github.com/other/vapor/pull/2", 300), model("Opened https://github.com/vaportown/vapor/pull/2", 310));
    assert.equal(events[0]!.reportedPullRequests, undefined);
  });

  it("links known repository-qualified PRs and unambiguous SHA tokens", () => {
    assert.equal(parse(user("work on vapor"), model("Merged vaportown/vapor#2", 310))[0]!.reportedPullRequests?.[0]?.number, 2);
    assert.equal(parse(user("work on vapor"), model("Merged https://github.com/hraness/vapor/pull/2", 310))[0]!.reportedPullRequests?.[0]?.number, 2);
    assert.equal(parse(user("work on vapor"), model("Shipped aaaaaaa", 310))[0]!.reportedPullRequests?.[0]?.number, 2);
    const ambiguous = parseBuildlogTranscript(raw(user("work on vapor"), model("Shipped aaaaaaa", 310)), "s", [repo], [commit, { ...commit, repo: "vaportown", sha: "a".repeat(39) + "b" }], START);
    assert.equal(ambiguous[0]!.reportedPullRequests, undefined);
  });

  it("handles incomplete JSON and unknown activity without inventing a duration", () => {
    const events = parseBuildlogTranscript(raw(user("work on vapor")) + '\n{"source":', "s", [repo], [commit], START);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.observedEndMs, undefined);
    assert.equal(events[0]!.turnDurationSec, undefined);
  });

  it("parses real local-time metadata without consuming sentence punctuation", () => {
    const request = user("work on vapor");
    request.content += "\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-04T12:00:00-04:00.\n</ADDITIONAL_METADATA>";
    const events = parse(request, model("done", 30));
    assert.equal(events.length, 1);
    assert.equal(events[0]!.timestamp, "2026-12-04T12:00:00-04:00");
    assert.equal(events[0]!.timestampMs, START);
    assert.equal(events[0]!.turnDurationSec, 30);
  });

  it("ignores quoted clocks inside AGY prompts and verifies transport metadata against created_at", () => {
    const request = user("work on vapor; quoted: The current local time is: 2020-01-01T00:00:00Z");
    request.content += "\n<ADDITIONAL_METADATA>\nThe current local time is: 2026-12-04T12:00:00-04:00.\n</ADDITIONAL_METADATA>";
    const events = parse(request);
    assert.equal(events.length, 1);
    assert.equal(events[0]!.timestamp, "2026-12-04T12:00:00-04:00");
    assert.equal(events[0]!.timestampMs, START);
    const mismatched = { ...request, content: request.content.replace("2026-12-04T12:00:00-04:00", "2020-01-01T00:00:00Z") };
    assert.equal(parse(mismatched)[0]!.timestamp, at(0));
    assert.equal(parse(mismatched)[0]!.timestampMs, START);
  });

  it("uses step identity to distinguish two prompts with the same timestamp", () => {
    const events = parse(user("work on vapor", 0, 0), user("keep going", 0, 1));
    assert.equal(new Set(events.map((e) => e.id)).size, 2);
  });
});

describe("immutable public merge receipts", () => {
  it("requires the exact known merge commit and preserves verified metadata", () => {
    assert.deepEqual(mergeBuildlogPullRequests([], [receipt], [commit]), [receipt]);
    assert.deepEqual(mergeBuildlogPullRequests([], [{ ...receipt, url: "https://github.com/hraness/vapor/pull/2" }], [commit]), [receipt]);
    assert.deepEqual(mergeBuildlogPullRequests([receipt], [{ ...receipt, insertions: 999 }], [commit]), [receipt]);
    for (const changed of [
      { ...receipt, mergeCommitSha: "b".repeat(40) },
      { ...receipt, repo: "different" },
      { ...receipt, mergedAt: "2026-12-04T15:59:00Z" },
      { ...receipt, insertions: -1 },
      { ...receipt, deletions: Number.NaN },
    ]) assert.deepEqual(mergeBuildlogPullRequests([], [changed], [commit]), []);
  });
});
