import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogCommit, BuildlogPullRequest, BuildlogRepo } from "@vaportown/contracts";
import { mergeBuildlogPullRequests, parseBuildlogTranscript } from "../../packages/domain/src/buildlog-transcript.js";

const repo: BuildlogRepo = { id: "vapor", github: "vaportown/vapor", branch: "main", role: "Core", layer: "core", color: "#000000" };
const epoch = Date.parse("2026-12-04T16:00:00Z");
const word = fc.stringMatching(/^[a-z]{1,12}$/);
const parse = (rows: unknown[]) => parseBuildlogTranscript(rows.map((r) => JSON.stringify(r)).join("\n"), "s", [repo], [], epoch);

describe("buildlog transcript privacy and conservation properties", () => {
  it("extracts the same prompt with arbitrary surrounding request whitespace", () => {
    const padding = fc.array(fc.constantFrom(" ", "\t", "\r", "\n"), { maxLength: 1000 }).map(parts => parts.join(""));
    fc.assert(fc.property(padding, padding, fc.array(word, { maxLength: 30 }), (before, after, words) => {
      const prompt = ["vapor", ...words].join(" ");
      const events = parse([{ source: "USER_EXPLICIT", type: "USER_INPUT", created_at: new Date(epoch).toISOString(),
        content: `<USER_REQUEST>${before}${prompt}${after}</USER_REQUEST><ADDITIONAL_METADATA>outside request</ADDITIONAL_METADATA>` }]);
      assert.equal(events.length, 1);
      assert.equal(events[0]!.words, words.length + 1);
      assert.equal(events[0]!.chars, prompt.length);
    }), { numRuns: 100 });
  });

  it("conserves human words and actual calls while excluding arbitrary system noise", () => {
    fc.assert(fc.property(
      fc.array(word, { minLength: 1, maxLength: 30 }),
      fc.integer({ min: 0, max: 25 }),
      fc.array(fc.string(), { maxLength: 20 }),
      (words, calls, noise) => {
        const prompt = "vapor " + words.join(" ");
        const user = { source: "USER_EXPLICIT", type: "USER_INPUT", created_at: new Date(epoch).toISOString(), content: `<USER_REQUEST>${prompt}</USER_REQUEST>` };
        const activity = { source: "MODEL", type: "PLANNER_RESPONSE", created_at: new Date(epoch + 60000).toISOString(), tool_calls: Array.from({ length: calls }, () => ({ name: "tool" })) };
        const baseline = parse([user, activity]);
        const noisy = parse([user, ...noise.map((content) => ({ source: "SYSTEM", type: "SYSTEM_MESSAGE", content, tool_calls: [{ name: "fake" }] })), activity]);
        assert.deepEqual(noisy, baseline);
        assert.equal(noisy[0]!.words, words.length + 1);
        assert.equal(noisy[0]!.toolCalls, calls);
        assert.equal(noisy[0]!.turnDurationSec, 60);
        assert.equal("content" in noisy[0]!, false);
        assert.equal("tool_calls" in noisy[0]!, false);
      },
    ), { numRuns: 150 });
  });

  it("never throws on arbitrary or partially written transcript bytes", () => {
    fc.assert(fc.property(fc.string(), (raw) => {
      const events = parseBuildlogTranscript(raw, "s", [repo], [], epoch);
      assert.deepEqual(events, []);
    }), { numRuns: 150 });
  });

  it("keeps merge receipts immutable, unique and idempotent", () => {
    fc.assert(fc.property(fc.uniqueArray(fc.record({
      number: fc.integer({ min: 1, max: 1000 }),
      lines: fc.integer({ min: 0, max: 100000 }),
    }), { selector: (pr) => pr.number, maxLength: 20 }), (rows) => {
      const commits: BuildlogCommit[] = rows.map(({ number, lines }) => ({
        repo: "vapor", sha: number.toString(16).padStart(40, "0"), shortSha: "0000000",
        timestamp: new Date(epoch).toISOString(), timestampMs: epoch,
        subject: `Ship (#${number})`, prNumber: number, filesChanged: 1,
        insertions: lines, deletions: 0,
        commitUrl: `https://github.com/vaportown/vapor/commit/${number.toString(16).padStart(40, "0")}`,
      }));
      const receipts: BuildlogPullRequest[] = rows.map(({ number, lines }) => ({
        repo: "vapor", number, url: `https://github.com/vaportown/vapor/pull/${number}`,
        createdAt: new Date(epoch).toISOString(), mergedAt: new Date(epoch + 60000).toISOString(),
        mergeCommitSha: number.toString(16).padStart(40, "0"), insertions: lines, deletions: 0, filesChanged: 1,
      }));
      const first = mergeBuildlogPullRequests([], receipts, commits);
      const second = mergeBuildlogPullRequests(first, receipts.map((pr) => ({ ...pr, insertions: pr.insertions + 1 })), commits);
      assert.deepEqual(first, second);
      assert.equal(new Set(second.map((pr) => `${pr.repo}#${pr.number}`)).size, rows.length);
      assert.deepEqual(mergeBuildlogPullRequests(second, second, commits), second);
    }), { numRuns: 100 });
  });
});
