import type { BuildlogCommit, BuildlogDataset } from "@vaportown/contracts";
import { commitKey } from "./buildlog-attribution.js";

export type BuildlogFoundationLayerId =
  | "types"
  | "properties"
  | "simulation"
  | "journeys"
  | "formal";

export interface BuildlogFoundationPayoffSpec {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly repo: string;
  readonly sha: string;
}

export interface BuildlogResolvedPayoff {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly repo: string;
  readonly sha: string;
  readonly commit: BuildlogCommit;
  readonly chapterId: string;
  readonly chapterIndex: string;
  readonly receiptUrl: string;
  readonly receiptBadge: string;
}

export interface BuildlogFoundationLayerSpec {
  readonly id: BuildlogFoundationLayerId;
  readonly index: string;
  readonly name: string;
  readonly scope: string;
  /** Visual funnel width (0-100) showing relative surface area from universal checks to the ~5% formal core. */
  readonly surfacePct: number;
  readonly headline: string;
  readonly approach: string;
  readonly tools: string;
  readonly boundary: string;
  readonly payoffs: readonly BuildlogFoundationPayoffSpec[];
}

export interface BuildlogResolvedFoundationLayer extends Omit<BuildlogFoundationLayerSpec, "payoffs"> {
  readonly payoffs: readonly BuildlogResolvedPayoff[];
}

export interface BuildlogRatchetStep {
  readonly index: string;
  readonly label: string;
  readonly detail: string;
}

export type BuildlogRatchetDirection = "ceiling" | "floor";

export interface BuildlogBudgetRatchetSpec {
  readonly id: string;
  readonly measure: string;
  readonly direction: BuildlogRatchetDirection;
  readonly before: string;
  readonly after: string;
  readonly observed: string;
  readonly scaleMax: number;
  readonly boundValue: number;
  readonly observedValue: number;
  readonly mechanism: string;
  readonly repo: string;
  readonly sha: string;
  readonly prs: readonly number[];
}

export interface BuildlogResolvedBudgetRatchet extends BuildlogBudgetRatchetSpec {
  readonly commit: BuildlogCommit;
  readonly chapterId: string;
  readonly chapterIndex: string;
  readonly ciExampleKey: string | null;
}

export interface BuildlogFoundationsView {
  readonly layers: readonly BuildlogResolvedFoundationLayer[];
  readonly loop: readonly BuildlogRatchetStep[];
  readonly ratchets: readonly BuildlogResolvedBudgetRatchet[];
  readonly verifiedPayoffCount: number;
}

export const BUILDLOG_RATCHET_LOOP: readonly BuildlogRatchetStep[] = [
  {
    index: "01",
    label: "Expose slack or failure",
    detail: "An audit pass, adversarial seed, or journey walk turns up bundle weight, latency, or a broken screen.",
  },
  {
    index: "02",
    label: "Land the structural fix",
    detail: "Cut the dependency, isolate pure state from I/O, or add the failing seed and contrast assertion first.",
  },
  {
    index: "03",
    label: "Lock the tighter gate",
    detail: "Commit the stricter compiler rule, journey check, or budgets.json bound (>20% headroom prints a ratchet hint).",
  },
  {
    index: "04",
    label: "Calibrate to real runners",
    detail: "Set limits from measured CI clocks (including upward calibration when shared Linux runners jitter) so parallel CI stays under 60s.",
  },
];

export const BUILDLOG_FOUNDATION_LAYERS: readonly BuildlogFoundationLayerSpec[] = [
  {
    id: "types",
    index: "01",
    name: "Types & zero-I/O boundaries",
    scope: "Every file · <1s incremental",
    surfacePct: 100,
    headline: "Parse at the edge and keep domain packages free of I/O",
    approach:
      "Frozen contracts and pure cores (Rust newtypes LeaseToken, SwapEpoch, and BasisPoints; @vaportown/domain; and Linux-tested VaporMacCore) sit behind injectable Clock, Rng, and Crypto ports. Freezing contracts first lets parallel agents work across adapters and UI simultaneously without merge conflicts or hidden side effects.",
    tools: "tsc -b · clippy -D warnings · -warnings-as-errors · verify-repo · cargo-deny",
    boundary: "100% of code; pure packages forbid fetch, filesystem, database, and UI imports",
    payoffs: [
      {
        id: "strict-tsc-edges",
        label: "Strict tsc caught a dead edges field",
        detail: "Enabling strict TypeScript compiler gates in CI flagged a nonexistent edges property in vapor-diagrams that runtime JS tests had missed.",
        repo: "vapor-diagrams",
        sha: "31705f3c40b5afdc0879e1111d16865f5ab628b7",
      },
      {
        id: "zero-io-sweep",
        label: "Fleet-wide zero-I/O & SHA-pinned CI gates",
        detail: "Blocked impure imports inside core crates and packages, pinned 40-char Action SHAs, and denied yanked crates across the suite.",
        repo: "vapor",
        sha: "1f734b17880010cb84b2e0562cd03eb54c219495",
      },
    ],
  },
  {
    id: "properties",
    index: "02",
    name: "Property tests & differential oracles",
    scope: "Pure parsers, reducers & boundaries",
    surfacePct: 68,
    headline: "Generate adversarial inputs instead of hand-picking examples",
    approach:
      "proptest (Rust) and fast-check (TypeScript) feed arbitrary byte chunking, control characters, SQL parameter counts, and command traces into pure parsers and reducers. Where a Lean 4 kernel exists, PBT compares the production TypeScript state machine directly against the compiled Lean CLI oracle so proof and runtime cannot drift.",
    tools: "proptest · fast-check · Lean 4 stdin/stdout differential oracle",
    boundary: "Every parser, serializer, SQL chunker, HTML/SVG escaper, and pure state reducer",
    payoffs: [
      {
        id: "osc8-escape-injection",
        label: "proptest caught OSC 8 terminal escape injection",
        detail: "Generated C0/C1 control characters inside hyperlink URLs and labels broke out of OSC 8 sequences in vapor-tui, prompting control-byte sanitization.",
        repo: "vapor",
        sha: "45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17",
      },
      {
        id: "linear-transcript-scan",
        label: "Replaced backtracking regexes with bounded scans",
        detail: "Swapped polynomial regex matching in the buildlog transcript reader for linear marker scans backed by adversarial and fast-check regressions.",
        repo: "vaportown",
        sha: "197b6b2be8d9be14b1de9d3d2e5e751540a96f42",
      },
      {
        id: "svg-xss-escaping",
        label: "Locked SVG label escaping against XSS",
        detail: "Added untrusted-input escaping invariants across inline diagram rendering while ratcheting vapor-diagrams checks.",
        repo: "vapor-diagrams",
        sha: "a55537ce21492fe2a5f834de18377f311bedb004",
      },
    ],
  },
  {
    id: "simulation",
    index: "03",
    name: "Seeded deterministic simulation",
    scope: "Concurrent swaps, relays & faults",
    surfacePct: 44,
    headline: "Collapse async races and dropped frames into one integer seed",
    approach:
      "Multi-step stateful flows (in-place PTY account swaps, WebKit quota-reset claims, passkey races, and Durable Object Cloud Relay queues) run on virtual clocks under aggressive fault injection. Invariants execute on every tick; any failure replays from DST_SEED=<n>, and 100 seeds × 200 ticks finish in under 2 seconds in release.",
    tools: "vapor-sim FaultConfig · tests/dst · validate_trace.py (TLA+ trace check)",
    boundary: "Concurrent state machines, retries, webhooks, and PTY lifecycles; zero wall-clock sleeps",
    payoffs: [
      {
        id: "pty-swap-simulation",
        label: "Simulated lost connections & mid-swap typing before live use",
        detail: "vapor-sim paired deterministic chaos faults with TLA+ trace checking to exercise live terminal account rotation safely.",
        repo: "vapor",
        sha: "55df16dbf27df521f2bb5e7ec7708a40b474f131",
      },
      {
        id: "dst-100-seeds-calibration",
        label: "100-seed reset-claim DST & warm-test timing separation",
        detail: "Pre-compiled Rust tests before timing workspace_test_ms and separated debug from release bounds on 100-seed simulation runs.",
        repo: "vapor",
        sha: "966e2924c9dfae3e4cd11b05315c5eca3661d2b2",
      },
    ],
  },
  {
    id: "journeys",
    index: "04",
    name: "Real runtimes & ra journeys",
    scope: "SQLite, sockets & rendered screens",
    surfacePct: 30,
    headline: "Replay the rendered screen and recovery path, not just HTTP 200",
    approach:
      "Integration suites hit real workerd/SQLite migrations, loopback sockets, and a byte-identical cloud-contract-v1.json shared across TypeScript, Rust, and Swift. On top of passing APIs, ra check and ra walk drive real web views (1440px down to 320px touch phones) and offscreen macOS views to check computed WCAG contrast, overflow, focus, and recovery.",
    tools: "workerd + D1 SQLite · cloud-contract-v1.json · ra check & ra walk · vapor doctor",
    boundary: "Runtime boundaries, open menus/modals, 320px layouts, and deterministic scenario harnesses",
    payoffs: [
      {
        id: "ra-mobile-contrast",
        label: "ra check caught mobile glyph overlap & comment contrast",
        detail: "Visual checks flagged narrow-screen icon overlap and low-contrast code comments on vapor.town after unit and type checks had passed.",
        repo: "vaportown",
        sha: "dbeecddf8869b6dff5c255c53eada06a60041cad",
      },
      {
        id: "doctor-and-scenario-driver",
        label: "Paired vapor doctor --json with native scenario replay",
        detail: "Added a single JSON health check across daemon, pool, and plugins alongside a mock-daemon UI dogfood harness for Vapor.app.",
        repo: "vapor-mac",
        sha: "c540614f5ed7d567da78522bf82fb76533d0dd94",
      },
    ],
  },
  {
    id: "formal",
    index: "05",
    name: "Bounded formal models & proofs",
    scope: "Critical ~5% protocol & byte core",
    surfacePct: 10,
    headline: "Prove the small state core and keep formal ceremony off UI glue",
    approach:
      "Heavy tools are reserved for tiny, load-bearing protocols and untrusted byte parsers, and explicitly banned from UI chrome and CRUD. TLA+ (TLC) and finite state explorers check rotation, lease fencing, browser handoffs, and relay convergence; zero-Mathlib Lean 4 proves auth and lease conservation laws; Kani checks bounded panic freedom in vapor-vt.",
    tools: "TLA+ (TLC) · finite state explorer · Lean 4 (zero Mathlib) · Kani",
    boundary: "Opt-in ~5% protocol/security kernels (<15s in CI); path-gated so unrelated PRs skip toolchains in 4–5s",
    payoffs: [
      {
        id: "rotation-and-lease-invariants",
        label: "Proved live terminal work survives rotation & lease fencing",
        detail: "TLA+ (NoStaleOriginalStop, KeepTypedReplacement, NoDoubleLease), Lean 4 proofs, and Kani VT harnesses anchored Wave 1.",
        repo: "vapor",
        sha: "65a41845e04e227029c91999a4b7b5d0b4922e31",
      },
      {
        id: "scope-gated-formal-ci",
        label: "Path-gated Kani, Lean 4, TLA+, and macOS CI jobs",
        detail: "Skipped heavyweight proof and macOS runners when PRs only touched unrelated paths while adding hot-path runtime budgets.",
        repo: "vapor",
        sha: "b0be31a5b94c6c5af4f860c9d2db4f1956910b96",
      },
    ],
  },
];

export const BUILDLOG_BUDGET_RATCHETS: readonly BuildlogBudgetRatchetSpec[] = [
  {
    id: "client-js",
    measure: "Web client · gzip",
    direction: "ceiling",
    before: "350 kB",
    after: "130 kB",
    observed: "112.74 kB",
    scaleMax: 350,
    boundValue: 130,
    observedValue: 112.74,
    mechanism: "Lazy-split routes & Shiki grammars, then replaced react-aria-components with zero-dep WAI-ARIA (−82% modules)",
    repo: "vaportown",
    sha: "9e02c8386fc65c572bc89906fae38d82db955fff",
    prs: [40, 43, 45],
  },
  {
    id: "browser-tests",
    measure: "Browser · warm tests",
    direction: "ceiling",
    before: "15 s",
    after: "6 s",
    observed: "3.34 s",
    scaleMax: 15,
    boundValue: 6,
    observedValue: 3.34,
    mechanism: "Separated SwiftPM package planning from warm XCTest execution and path-gated unchanged PRs",
    repo: "vapor-browser",
    sha: "8283ba141cfe80db5538fa92c42b488200029de8",
    prs: [20],
  },
  {
    id: "reducer-latency",
    measure: "Mac app · reducer p99",
    direction: "ceiling",
    before: "250 µs",
    after: "50 µs",
    observed: "≈10 µs",
    scaleMax: 250,
    boundValue: 50,
    observedValue: 10,
    mechanism: "Kept PoolReducer pure in Linux-compatible VaporMacCore and deduplicated CI test runs",
    repo: "vapor-mac",
    sha: "1b10790ceb0bdf63e191780f8d6431e2d6561bfe",
    prs: [12],
  },
  {
    id: "dispatch-latency",
    measure: "Router · dispatch p99",
    direction: "ceiling",
    before: "50 µs",
    after: "6 µs",
    observed: "2.6–3.6 µs",
    scaleMax: 50,
    boundValue: 6,
    observedValue: 3.1,
    mechanism: "Four ceiling steps (50 → 25 → 10 → 6 µs) across 100 active Rex sessions with proptest invariants",
    repo: "vapor",
    sha: "b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57",
    prs: [22, 24, 27, 34],
  },
  {
    id: "cli-binary",
    measure: "Router · stripped CLI",
    direction: "ceiling",
    before: "5.0 MB",
    after: "3.5 MB",
    observed: "2.64 MB",
    scaleMax: 5.0,
    boundValue: 3.5,
    observedValue: 2.64,
    mechanism: "Enabled thin LTO, symbol stripping, dependency pruning, and cargo-deny gates",
    repo: "vapor",
    sha: "b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57",
    prs: [31, 33, 34],
  },
  {
    id: "vt-throughput",
    measure: "Terminal · VT parse floor",
    direction: "floor",
    before: "50 MB/s",
    after: "130 MB/s",
    observed: "≈170 MB/s",
    scaleMax: 200,
    boundValue: 130,
    observedValue: 170,
    mechanism: "Raised minimum ANSI byte-stream throughput (50 → 80 → 110 → 130 MB/s) alongside Kani proofs",
    repo: "vapor",
    sha: "b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57",
    prs: [22, 24, 27, 34],
  },
];

/**
 * Resolves the five-layer verification framework and budget ratchets against a
 * concrete BuildlogDataset. Historical receipts and budget rows appear only when
 * their exact `(repo, sha)` is indexed in `dataset.chapters`, preventing synthetic
 * or partial captures from borrowing claims they do not contain.
 */
export function resolveBuildlogFoundations(dataset: BuildlogDataset): BuildlogFoundationsView {
  const indexed = new Map<string, { commit: BuildlogCommit; chapterId: string; chapterIndex: string }>();
  for (const chapter of dataset.chapters) {
    for (const commit of chapter.commits) {
      indexed.set(commitKey(commit.repo, commit.sha), {
        commit,
        chapterId: chapter.id,
        chapterIndex: chapter.index,
      });
    }
  }

  const ciByMerge = new Map<string, string>();
  for (const sample of dataset.ciExamples ?? []) {
    ciByMerge.set(commitKey(sample.repo, sample.mergeCommitSha), `${sample.repo}#${sample.number}`);
  }

  let verifiedPayoffCount = 0;
  const layers: BuildlogResolvedFoundationLayer[] = BUILDLOG_FOUNDATION_LAYERS.map((layer) => {
    const payoffs: BuildlogResolvedPayoff[] = [];
    for (const spec of layer.payoffs) {
      const found = indexed.get(commitKey(spec.repo, spec.sha));
      if (!found) continue;
      verifiedPayoffCount += 1;
      const { commit, chapterId, chapterIndex } = found;
      payoffs.push({
        id: spec.id,
        label: spec.label,
        detail: spec.detail,
        repo: spec.repo,
        sha: spec.sha,
        commit,
        chapterId,
        chapterIndex,
        receiptUrl: commit.prUrl ?? commit.commitUrl,
        receiptBadge: commit.prNumber !== undefined ? `${commit.repo} #${commit.prNumber}` : `${commit.repo} ${commit.shortSha}`,
      });
    }
    return {
      id: layer.id,
      index: layer.index,
      name: layer.name,
      scope: layer.scope,
      surfacePct: layer.surfacePct,
      headline: layer.headline,
      approach: layer.approach,
      tools: layer.tools,
      boundary: layer.boundary,
      payoffs,
    };
  });

  const ratchets: BuildlogResolvedBudgetRatchet[] = [];
  for (const spec of BUILDLOG_BUDGET_RATCHETS) {
    const found = indexed.get(commitKey(spec.repo, spec.sha));
    if (!found) continue;
    ratchets.push({
      ...spec,
      commit: found.commit,
      chapterId: found.chapterId,
      chapterIndex: found.chapterIndex,
      ciExampleKey: ciByMerge.get(commitKey(spec.repo, spec.sha)) ?? null,
    });
  }

  return {
    layers,
    loop: BUILDLOG_RATCHET_LOOP,
    ratchets,
    verifiedPayoffCount,
  };
}

/** Computes CSS percentage geometry `{ leftPct, widthPct, tickPct }` for a ceiling or floor ratchet track. */
export function computeRatchetTrackGeometry(
  spec: Pick<BuildlogBudgetRatchetSpec, "direction" | "scaleMax" | "boundValue" | "observedValue">,
): { readonly leftPct: number; readonly widthPct: number; readonly tickPct: number } {
  const denom = Math.max(1e-9, spec.scaleMax);
  const clampPct = (value: number) => Math.min(100, Math.max(0, (value / denom) * 100));
  const boundPct = clampPct(spec.boundValue);
  const tickPct = clampPct(spec.observedValue);
  if (spec.direction === "floor") {
    return {
      leftPct: boundPct,
      widthPct: Math.max(0, 100 - boundPct),
      tickPct,
    };
  }
  return {
    leftPct: 0,
    widthPct: boundPct,
    tickPct,
  };
}
