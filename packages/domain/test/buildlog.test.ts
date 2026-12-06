import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type {
  BuildlogChaptersFile,
  BuildlogCommit,
  BuildlogRepo,
} from "@vaportown/contracts";
import {
  compileBuildlogDataset,
  computeVelocityBuckets,
  extractPrNumber,
  filterBuildlogChapters,
  findUnsummarizedCommits,
  mergeCommitCache,
  renderBuildlogMarkdown,
} from "../src/index.js";

const SAMPLE_REPOS: readonly BuildlogRepo[] = [
  {
    id: "vapor",
    github: "vaportown/vapor",
    branch: "main",
    role: "Core Rust router",
    layer: "core",
    color: "#e85d2a",
  },
  {
    id: "vaportown",
    github: "vaportown/vaportown",
    branch: "main",
    role: "Web surface",
    layer: "web",
    color: "#2d6a9f",
  },
];

function makeCommit(
  repo: string,
  sha: string,
  timestamp: string,
  subject: string,
  insertions = 10,
  deletions = 2,
): BuildlogCommit {
  const prNumber = extractPrNumber(subject);
  return {
    repo,
    sha,
    shortSha: sha.slice(0, 7),
    timestamp,
    timestampMs: Date.parse(timestamp),
    subject,
    ...(prNumber !== undefined ? { prNumber } : {}),
    filesChanged: 2,
    insertions,
    deletions,
    commitUrl: `https://github.com/vaportown/${repo}/commit/${sha}`,
    ...(prNumber !== undefined
      ? { prUrl: `https://github.com/vaportown/${repo}/pull/${prNumber}` }
      : {}),
  };
}

describe("buildlog domain helpers", () => {
  it("extracts PR numbers from squash-merge subjects", () => {
    assert.equal(extractPrNumber("feat(cli): add doctor (#28)"), 28);
    assert.equal(extractPrNumber("fix: spacing (#4)  "), 4);
    assert.equal(extractPrNumber("Wave 0: initial scaffold"), undefined);
    assert.equal(extractPrNumber("mention #12 in the middle"), undefined);
  });

  it("merges commit caches idempotently without overwriting known SHAs", () => {
    const c1 = makeCommit("vapor", "a".repeat(40), "2026-12-04T12:00:00Z", "first");
    const c1Dup = makeCommit("vapor", "a".repeat(40), "2026-12-04T12:00:00Z", "mutated");
    const c2 = makeCommit("vaportown", "b".repeat(40), "2026-12-04T12:15:00Z", "second (#1)");

    const merged = mergeCommitCache([c1], [c2, c1Dup]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0]!.subject, "first");
    assert.equal(merged[1]!.subject, "second (#1)");
  });

  it("compiles a valid dataset, detects unsummarized commits, and renders Markdown", () => {
    const c1 = makeCommit("vapor", "1".repeat(40), "2026-12-04T12:00:00Z", "Wave 0 (#1)", 100, 5);
    const c2 = makeCommit("vaportown", "2".repeat(40), "2026-12-04T12:45:00Z", "Web scaffold (#2)", 50, 10);
    const c3 = makeCommit("vapor", "3".repeat(40), "2026-12-04T13:10:00Z", "Unassigned commit", 20, 1);

    const chaptersFile: BuildlogChaptersFile = {
      schemaVersion: 1,
      meta: {
        title: "Vapor Buildlog",
        subtitle: "Test subtitle",
        thesis: "Test thesis",
        editorialVoice: "Clear",
        updatedAt: "2026-12-04T14:00:00Z",
      },
      chapters: [
        {
          id: "01-foundation",
          index: "01",
          title: "Foundation",
          strategy: "Lay the rails first.",
          narrative: ["Paragraph one."],
          highlights: [
            {
              label: "Wave 0",
              detail: "Initial workspace.",
              repo: "vapor",
              sha: c1.sha,
              prNumber: 1,
            },
          ],
          tags: ["rust"],
          commits: [
            { repo: "vapor", sha: c1.sha },
            { repo: "vaportown", sha: c2.sha },
          ],
          editor: "Test",
          editedAt: "2026-12-04T14:00:00Z",
        },
      ],
    };

    const result = compileBuildlogDataset(SAMPLE_REPOS, [c1, c2, c3], chaptersFile);
    assert.deepEqual(result.errors, []);
    assert.equal(result.unsummarized.length, 1);
    assert.equal(result.unsummarized[0]!.sha, c3.sha);
    assert.equal(result.dataset.stats.totalCommits, 3);
    assert.equal(result.dataset.stats.coveredCommits, 2);
    assert.equal(result.dataset.stats.unsummarizedCommits, 1);
    assert.equal(result.dataset.chapters[0]!.insertions, 150);

    const buckets = computeVelocityBuckets([c1, c2, c3], 30);
    assert.equal(
      buckets.reduce((s, b) => s + b.total, 0),
      3,
    );

    const filteredRepo = filterBuildlogChapters(result.dataset.chapters, {
      repo: "vaportown",
      query: "",
    });
    assert.equal(filteredRepo.length, 1);
    assert.equal(filteredRepo[0]!.matchingCommits.length, 1);
    assert.equal(filteredRepo[0]!.matchingCommits[0]!.repo, "vaportown");

    const md = renderBuildlogMarkdown(result.dataset, "https://vapor.town");
    assert.match(md, /# Vapor Buildlog/);
    assert.match(md, /## 01\. Foundation/);
    assert.match(md, /https:\/\/github\.com\/vaportown\/vapor\/commit\//);
  });

  it("reports duplicate assignments and missing SHAs", () => {
    const c1 = makeCommit("vapor", "a".repeat(40), "2026-12-04T12:00:00Z", "one");
    const chaptersFile: BuildlogChaptersFile = {
      schemaVersion: 1,
      meta: {
        title: "T",
        subtitle: "S",
        thesis: "Th",
        editorialVoice: "V",
        updatedAt: "2026-12-04T14:00:00Z",
      },
      chapters: [
        {
          id: "01-a",
          index: "01",
          title: "A",
          strategy: "S",
          narrative: ["N"],
          highlights: [],
          tags: [],
          commits: [{ repo: "vapor", sha: c1.sha }],
          editor: "E",
          editedAt: "2026-12-04T14:00:00Z",
        },
        {
          id: "02-b",
          index: "02",
          title: "B",
          strategy: "S",
          narrative: ["N"],
          highlights: [],
          tags: [],
          commits: [
            { repo: "vapor", sha: c1.sha },
            { repo: "vapor", sha: "f".repeat(40) },
          ],
          editor: "E",
          editedAt: "2026-12-04T14:00:00Z",
        },
      ],
    };

    const res = compileBuildlogDataset(SAMPLE_REPOS, [c1], chaptersFile);
    assert.equal(res.errors.length, 2);
    assert.equal(findUnsummarizedCommits([c1], chaptersFile.chapters).length, 0);
  });
});
