import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import type { BuildlogDataset } from "@vaportown/contracts";
import {
  BUILDLOG_BUDGET_RATCHETS,
  BUILDLOG_FOUNDATION_LAYERS,
  computeRatchetTrackGeometry,
  renderBuildlogMarkdown,
  resolveBuildlogFoundations,
} from "../src/index.js";

const ROOT = resolve(fileURLToPath(new URL("../../..", import.meta.url)));

describe("buildlog verification foundations and ratchets", () => {
  it("resolves all five layers, verified payoffs, and six ratchets on the canonical capture", () => {
    const dataset = JSON.parse(
      readFileSync(resolve(ROOT, "apps/web/public/buildlog.json"), "utf8"),
    ) as BuildlogDataset;
    const view = resolveBuildlogFoundations(dataset);

    assert.equal(view.layers.length, 5);
    const totalSpecs = BUILDLOG_FOUNDATION_LAYERS.reduce((sum, l) => sum + l.payoffs.length, 0);
    assert.equal(view.verifiedPayoffCount, totalSpecs);
    for (const layer of view.layers) {
      assert.ok(layer.payoffs.length >= 2, `${layer.id} has verified payoffs in the canonical capture`);
      for (const payoff of layer.payoffs) {
        assert.ok(payoff.receiptUrl.startsWith("https://github.com/vaportown/"));
        assert.match(payoff.chapterIndex, /^\d\d$/);
      }
    }

    assert.equal(view.ratchets.length, BUILDLOG_BUDGET_RATCHETS.length);
    assert.equal(view.ratchets.find((r) => r.id === "client-js")?.ciExampleKey, "vaportown#45");
    assert.equal(view.ratchets.find((r) => r.id === "browser-tests")?.ciExampleKey, "vapor-browser#20");
    assert.equal(view.ratchets.find((r) => r.id === "reducer-latency")?.ciExampleKey, "vapor-mac#12");
    assert.equal(view.ratchets.find((r) => r.id === "vt-throughput")?.direction, "floor");

    const md = renderBuildlogMarkdown(dataset);
    assert.match(md, /## Foundations & Ratchets/);
    assert.match(md, /### Five-layer verification stack/);
    assert.match(md, /proptest caught OSC 8 terminal escape injection/);
    assert.match(md, /Terminal · VT parse floor/);
  });

  it("omits historical payoffs and budget rows when commits are absent from a synthetic dataset", () => {
    const emptyDataset: BuildlogDataset = {
      schemaVersion: 1,
      meta: {
        title: "Synthetic",
        subtitle: "Synthetic",
        thesis: "Synthetic",
        editorialVoice: "Synthetic",
        updatedAt: "2026-12-05T00:00:00Z",
      },
      stats: {
        totalCommits: 0,
        totalRepos: 0,
        totalChapters: 0,
        coveredCommits: 0,
        unsummarizedCommits: 0,
        spanStart: "2026-12-05T00:00:00Z",
        spanEnd: "2026-12-05T00:00:00Z",
        spanStartMs: 0,
        spanEndMs: 0,
        spanMinutes: 0,
        commitsPerHour: 0,
        totalInsertions: 0,
        totalDeletions: 0,
        totalFilesChanged: 0,
      },
      repos: [],
      velocityBuckets: [],
      chapters: [],
    };

    const view = resolveBuildlogFoundations(emptyDataset);
    assert.equal(view.layers.length, 5);
    assert.equal(view.verifiedPayoffCount, 0);
    assert.ok(view.layers.every((l) => l.payoffs.length === 0));
    assert.equal(view.ratchets.length, 0);

    const md = renderBuildlogMarkdown(emptyDataset);
    assert.match(md, /## Foundations & Ratchets/);
    assert.doesNotMatch(md, /### Recorded CI budget ratchets/);
  });

  it("computes passing-zone track geometry for both ceilings and floors", () => {
    const ceiling = computeRatchetTrackGeometry({
      direction: "ceiling",
      scaleMax: 200,
      boundValue: 100,
      observedValue: 60,
    });
    assert.deepEqual(ceiling, { leftPct: 0, widthPct: 50, tickPct: 30 });

    const floor = computeRatchetTrackGeometry({
      direction: "floor",
      scaleMax: 200,
      boundValue: 130,
      observedValue: 170,
    });
    assert.deepEqual(floor, { leftPct: 65, widthPct: 35, tickPct: 85 });
  });
});
