import { useState } from "react";
import {
  SvgMonoText,
  TufteChip,
  TufteFigure,
  TufteScrollTable,
  TufteStatStrip,
  VAPOR_FONT_FAMILY,
} from "./TuftePrimitives";

interface LayerReceipt {
  readonly badge: string;
  readonly title: string;
  readonly detail: string;
  readonly url: string;
}

interface FunnelLayer {
  readonly id: string;
  readonly index: string;
  readonly name: string;
  readonly shortSvgLabel: string;
  readonly surfacePct: number;
  readonly surfaceLabel: string;
  readonly targetCountLabel: string;
  readonly runtimeLabel: string;
  readonly model: string;
  readonly tools: string;
  readonly bannedScope: string;
  readonly receipts: readonly LayerReceipt[];
}

const FUNNEL_LAYERS: readonly FunnelLayer[] = [
  {
    id: "types",
    index: "L1",
    name: "Strict types and zero-I/O cores",
    shortSvgLabel: "L1 · Types & pure cores",
    surfacePct: 100,
    surfaceLabel: "100% (30/30 targets)",
    targetCountLabel: "30 of 30 build targets · 8 of 8 repos",
    runtimeLabel: "<1s",
    model:
      "Parse untrusted inputs at process boundaries into distinct domain wrapper types (LeaseToken, SwapEpoch, BasisPoints) on stable Rust and strict TypeScript. Keep core state libraries free of network, filesystem, and terminal device imports.",
    tools:
      "tsc -b, clippy -D warnings, swift -warnings-as-errors, cargo-deny, verify-repo.sh",
    bannedScope:
      "Nightly-only Rust proof compilers (Verus, Flux, Creusot) that pin compiler versions and slow down everyday refactors.",
    receipts: [
      {
        badge: "vapor-diagrams · 31705f3c",
        title: "Strict tsc caught a nonexistent edges property",
        detail:
          "Enabling strict compiler gates flagged a dead field reference in diagram layout code that dynamic JS tests had missed.",
        url: "https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7",
      },
      {
        badge: "vapor · 1f734b17",
        title: "Zero-I/O import fence across pure Rust crates",
        detail:
          "Blocked tokio, axum, reqwest, and portable-pty dependencies inside vapor-proto, vapor-core, and vapor-vt.",
        url: "https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495",
      },
    ],
  },
  {
    id: "pbt",
    index: "L2",
    name: "Property tests and differential oracles",
    shortSvgLabel: "L2 · PBT & CLI oracles",
    surfacePct: 68,
    surfaceLabel: "~68% (20/30 targets)",
    targetCountLabel: "20 of 30 pure parser, reducer & domain targets",
    runtimeLabel: "2–4s",
    model:
      "Generate hundreds of randomized byte splits, control characters, SQL batch sizes, and shuffled sync envelopes, then shrink any failure to the smallest input that reproduces it. Compare TypeScript auth transitions step for step against a compiled Lean 4 reference binary.",
    tools:
      "proptest (14 blocks in 10 Rust modules), fast-check (26 suites), vaportown-oracle (Lean 4 stdin/stdout)",
    bannedScope:
      "Default floating-point bit generators on periodic clock math without uniform range mapping, and unshrunk random fuzzing in PR gates.",
    receipts: [
      {
        badge: "vapor · 45ae6cc8",
        title: "proptest caught terminal hyperlink escape injection",
        detail:
          "Generated non-printing control bytes inside account labels broke out of clickable OSC 8 hyperlinks in vapor-tui, locking in sanitize_osc8_field.",
        url: "https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17",
      },
      {
        badge: "vaportown · 197b6b2b",
        title: "Replaced polynomial regexes with linear marker scans",
        detail:
          "Adversarial string generators exposed backtracking risk in transcript parsing and verified linear-time replacement.",
        url: "https://github.com/vaportown/vaportown/commit/197b6b2be8d9be14b1de9d3d2e5e751540a96f42",
      },
    ],
  },
  {
    id: "dst",
    index: "L3",
    name: "Seeded deterministic simulation",
    shortSvgLabel: "L3 · Seeded simulation",
    surfacePct: 44,
    surfaceLabel: "~44% (13/30 targets)",
    targetCountLabel: "13 of 30 stateful protocol & sync targets",
    runtimeLabel: "<2s local · 19s CI",
    model:
      "Replace wall-clock timers, OS sockets, and system randomness with virtual clocks and seeded pseudo-random generators so 20,000 multi-machine steps with 18% dropped messages and 180-second clock jumps finish in memory in under two seconds.",
    tools:
      "vapor-sim (ChaCha8Rng + SimClock), vaportown/tests/dst (4 shards, seeded LCG & Mulberry32), Swift DST (SplitMix64)",
    bannedScope:
      "Wall-clock sleep() timers, OS thread scheduling races, and unseeded system RNG calls inside simulation loops.",
    receipts: [
      {
        badge: "vapor · 55df16db",
        title: "Simulated dropped messages and mid-swap typing across 3 hosts",
        detail:
          "Exercised 20,000 mesh ticks of live terminal account rotation paired with JSONL trace validation before shipping live swaps.",
        url: "https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131",
      },
      {
        badge: "vapor · 966e2924",
        title: "100-seed quota reset simulation with warm timing split",
        detail:
          "Separated compile overhead from simulation execution so workspace_test_ms budgets stay repeatable.",
        url: "https://github.com/vaportown/vapor/commit/966e2924c9dfae3e4cd11b05315c5eca3661d2b2",
      },
    ],
  },
  {
    id: "journeys",
    index: "L4",
    name: "Real runtimes and ra visual journeys",
    shortSvgLabel: "L4 · Runtimes & ra UI",
    surfacePct: 30,
    surfaceLabel: "30% (9/30 targets)",
    targetCountLabel: "9 of 30 storage adapter & rendered UI targets",
    runtimeLabel: "3.3s–17s",
    model:
      "Execute real Cloudflare Workers, SQLite migrations, and shared wire fixtures (cloud-contract-v1.json), then drive rendered screens from 1440px desktops down to 320px phones to verify contrast, layout geometry, and recovery flows.",
    tools:
      "workerd + node:sqlite, cloud-contract-v1.json, ra check & ra walk, vapor doctor --json",
    bannedScope:
      "Mocking SQL dialects in storage adapter tests, or treating HTTP 200 JSON responses as proof that a rendered screen is readable.",
    receipts: [
      {
        badge: "vaportown · dbeecddf",
        title: "ra check caught 320px glyph overlap and muted comment contrast",
        detail:
          "Rendered viewport audits flagged narrow-phone icon collisions and low-contrast syntax tokens after unit tests passed.",
        url: "https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad",
      },
      {
        badge: "vapor-mac · c540614f",
        title: "Paired vapor doctor --json with offscreen native UI scenarios",
        detail:
          "Verified menu bar health states and recovery actions against deterministic mock-daemon snapshots.",
        url: "https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94",
      },
    ],
  },
  {
    id: "formal",
    index: "L5",
    name: "Bounded formal models and proofs",
    shortSvgLabel: "L5 · TLA+, Lean & Kani",
    surfacePct: 5,
    surfaceLabel: "~5% LOC (5/30 kernels)",
    targetCountLabel: "5 of 30 protocol & byte-parser kernels (~5% LOC)",
    runtimeLabel: "2s TLA+ · 3s Lean",
    model:
      "Reserve exhaustive state-space search and mathematical proofs for small, high-consequence kernels: live terminal swap safety, monotonic lease fencing, passkey and session auth, and untrusted terminal byte bounds.",
    tools:
      "6 TLA+ specs (TLC), 63-state relay DFS (38 billing + 4 pairing + 21 sync in <50ms), 25 Lean 4 theorems (zero Mathlib), 3 Kani harnesses",
    bannedScope:
      "Explicitly banned on vapor-tui (f32 cubic Bezier gauges/sparklines in tiny-skia and transitive PNG DEFLATE encoders in png/flate2 stall SAT bit-blasting) and Mathlib is banned in Lean 4.",
    receipts: [
      {
        badge: "vapor · 65a41845",
        title: "TLA+ rotation invariants, Lean 4 ranking order, and Kani VT proofs",
        detail:
          "Proved NoStaleOriginalStop, KeepTypedReplacement, strict and total ranking order on RankKey, and panic-free parser bounds.",
        url: "https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31",
      },
      {
        badge: "vapor · b0be31a5",
        title: "Path-gated formal and macOS CI runners",
        detail:
          "Skipped TLC, Lean, Kani, and macOS jobs on unrelated PRs so docs and UI changes finish CI checks in 4 to 7 seconds.",
        url: "https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96",
      },
    ],
  },
];

export function VerificationFunnelExplorer() {
  const [selectedId, setSelectedId] = useState<string>("types");
  const active =
    FUNNEL_LAYERS.find((layer) => layer.id === selectedId) ??
    FUNNEL_LAYERS[0]!;

  const barX = 224;
  const barMaxW = 316;

  return (
    <TufteFigure
      id="fig-verification-funnel"
      kicker="Figure 1 · Interactive 5-layer funnel"
      title="Codebase surface area vs. verification cost across 30 build targets"
      subtitle="Select any layer to inspect its mechanism, target denominator across Vapor's eight repositories, explicit scope ban, and commit receipts."
      readingValue={active.surfaceLabel}
      readingLabel={`Warm run: ${active.runtimeLabel}`}
      caption={
        <>
          <strong>Reading the funnel:</strong> Bar width shows approximate
          source-surface share across the 30 crates, packages, and Swift targets
          in Vapor's eight repositories, tapering from universal static gates (
          <code>100%</code>, <code>30/30</code> targets) to bounded formal
          proofs (<code>~5%</code> of lines across <code>5/30</code> state and
          parser kernels). Keeping TLA+, zero-Mathlib Lean 4, and Kani inside
          those small kernels keeps every formal CI job between{" "}
          <code>2s</code> and <code>4s</code>.
        </>
      }
    >
      <div className="vb-scroll" style={{ marginBottom: 16 }}>
        <svg
          viewBox="0 0 680 176"
          aria-hidden="true"
        >
          <SvgMonoText x={8} y={16} fontSize={10} fontWeight={700} fill="#4b4b48">
            Layer
          </SvgMonoText>
          <SvgMonoText
            x={barX}
            y={16}
            fontSize={10}
            fontWeight={700}
            fill="#4b4b48"
          >
            Approximate surface share (30 total targets)
          </SvgMonoText>
          <SvgMonoText
            x={672}
            y={16}
            fontSize={10}
            fontWeight={700}
            fill="#4b4b48"
            textAnchor="end"
          >
            Warm clock
          </SvgMonoText>
          <line
            x1={0}
            y1={24}
            x2={680}
            y2={24}
            stroke="rgba(20,20,20,0.18)"
            strokeWidth={1}
          />

          {FUNNEL_LAYERS.map((layer, idx) => {
            const y = 34 + idx * 28;
            const isSelected = layer.id === active.id;
            const barW = Math.max(16, (layer.surfacePct / 100) * barMaxW);
            return (
              <g
                key={layer.id}
                onClick={() => setSelectedId(layer.id)}
                style={{ cursor: "pointer" }}
              >
                <rect
                  x={0}
                  y={y - 4}
                  width={680}
                  height={25}
                  rx={4}
                  fill={
                    isSelected ? "rgba(232, 93, 42, 0.12)" : "transparent"
                  }
                />
                {isSelected && (
                  <rect
                    x={0}
                    y={y - 4}
                    width={3}
                    height={25}
                    fill="#e85d2a"
                  />
                )}
                <text
                  x={10}
                  y={y + 12}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize={11}
                  fontWeight={isSelected ? 700 : 400}
                  fill="#141414"
                >
                  {layer.shortSvgLabel}
                </text>
                <rect
                  x={barX}
                  y={y + 2}
                  width={barMaxW}
                  height={12}
                  rx={2}
                  fill="rgba(20,20,20,0.08)"
                />
                <rect
                  x={barX}
                  y={y + 2}
                  width={barW}
                  height={12}
                  rx={2}
                  fill={isSelected ? "#e85d2a" : "#141414"}
                />
                <text
                  x={barX + barW + 8}
                  y={y + 12}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize={10.5}
                  fontWeight={700}
                  fill={isSelected ? "#963612" : "#4b4b48"}
                >
                  {layer.surfacePct === 5 ? "~5%" : `${layer.surfacePct}%`}
                </text>
                <text
                  x={672}
                  y={y + 12}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize={10.5}
                  fontWeight={isSelected ? 700 : 400}
                  fill="#141414"
                  textAnchor="end"
                >
                  {layer.runtimeLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="vb-funnel-grid">
        <div className="vb-funnel-list" role="group" aria-label="Select verification layer">
          {FUNNEL_LAYERS.map((layer) => {
            const isSelected = layer.id === active.id;
            return (
              <button
                key={layer.id}
                type="button"
                className="vb-funnel-btn"
                aria-pressed={isSelected}
                onClick={() => setSelectedId(layer.id)}
              >
                <span className="vb-funnel-btn-top">
                  <strong>
                    {layer.index} · {layer.name}
                  </strong>
                  <span className="vb-funnel-pct">
                    {layer.surfacePct === 5 ? "~5%" : `${layer.surfacePct}%`}
                  </span>
                </span>
                <span className="vb-funnel-sub">
                  {layer.targetCountLabel} · {layer.runtimeLabel}
                </span>
                <span className="vb-funnel-track" aria-hidden="true">
                  <span
                    className="vb-funnel-fill"
                    style={{ width: `${Math.max(5, layer.surfacePct)}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>

        <div className="vb-detail-card">
          <div className="vb-fig-kicker">
            {active.index} · {active.targetCountLabel} · {active.runtimeLabel}
          </div>
          <h4>{active.name}</h4>
          <p>{active.model}</p>

          <dl className="vb-kv-grid">
            <div>
              <dt>Active toolchains</dt>
              <dd>{active.tools}</dd>
            </div>
            <div>
              <dt>Explicitly out of scope (anti-theater rule)</dt>
              <dd>{active.bannedScope}</dd>
            </div>
          </dl>

          <div className="vb-fig-kicker" style={{ marginTop: 8 }}>
            Verified repository receipts
          </div>
          <ul className="vb-receipt-list">
            {active.receipts.map((receipt) => (
              <li key={receipt.badge}>
                <div className="vb-receipt-head">
                  <strong>{receipt.title}</strong>
                  <a href={receipt.url} target="_blank" rel="noreferrer">
                    {receipt.badge} ↗
                  </a>
                </div>
                <div style={{ color: "var(--vb-muted)", marginTop: 3 }}>
                  {receipt.detail}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </TufteFigure>
  );
}

interface TraceStepSpec {
  readonly stepLabel: string;
  readonly actionName: string;
  readonly phase: string;
  readonly childAState: string;
  readonly childBState: string;
  readonly swapEpoch: number;
  readonly activeLease: number;
  readonly pendingLease: string;
  readonly invariantChecked: string;
  readonly naiveBug: string;
  readonly vaporOutcome: string;
  readonly jsonlEvent: string;
}

interface RotationScenario {
  readonly id: string;
  readonly label: string;
  readonly invariant: string;
  readonly summary: string;
  readonly steps: readonly TraceStepSpec[];
}

const ROTATION_SCENARIOS: readonly RotationScenario[] = [
  {
    id: "stale-stop",
    label: "Quota renews mid-boot",
    invariant: "NoStaleOriginalStop",
    summary:
      "Child A hits a 5-hour quota ceiling, so vapord stages Shadow Child B. Milliseconds before swap commit, Child A's window resets or emits new transcript tokens.",
    steps: [
      {
        stepLabel: "1. Limit detected",
        actionName: "limit_detected",
        phase: "looking_for_account",
        childAState: "lease=1 · rate-limited",
        childBState: "none",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "null",
        invariantChecked: "TypeOK / MonotonicSwapEpoch",
        naiveBug:
          "Immediate kill destroys Child A before a backup account is even leased.",
        vaporOutcome:
          "Child A stays attached to the PTY while vapord searches ranked accounts.",
        jsonlEvent:
          '{"step":0,"phase_before":"running","phase_after":"looking_for_account","swap_epoch":0,"active_lease":1,"pending_lease":null,"queued_count":0,"effects":[{"effect":"request_replacement_lease","exclude":["acct_a"]}],"input":{"action":"limit_detected","now_secs":100,"watermark":null,"reason":"5h_quota"}}',
      },
      {
        stepLabel: "2. Backup leased",
        actionName: "replacement_leased",
        phase: "awaiting_admission",
        childAState: "lease=1 · held open",
        childBState: "lease=2 · booting hidden PTY",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "NoDoubleLease (tokens 1 != 2)",
        naiveBug:
          "Swapping before admission strands you at a trust dialog or login failure.",
        vaporOutcome:
          "Shadow Child B boots offscreen under fencing token 2 until its composer settles.",
        jsonlEvent:
          '{"step":1,"phase_before":"looking_for_account","phase_after":"awaiting_admission","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":0,"effects":[{"effect":"stage_and_spawn_replacement"}],"input":{"action":"replacement_leased","now_secs":101,"lease":{"token":2}}}',
      },
      {
        stepLabel: "3. Re-check Child A",
        actionName: "replacement_admitted",
        phase: "confirming_original",
        childAState: "lease=1 · quota renewed",
        childBState: "lease=2 · admitted & idle",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "NoStaleOriginalStop gate armed",
        naiveBug:
          "Naive swapper assumes Child A remains stuck and sends SIGTERM to a recovered session.",
        vaporOutcome:
          "Admission moves to confirming_original rather than swapping_in_place, forcing a fresh probe of Child A.",
        jsonlEvent:
          '{"step":2,"phase_before":"awaiting_admission","phase_after":"confirming_original","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":0,"effects":[{"effect":"check_original_before_stop"}],"input":{"action":"replacement_admitted","now_secs":102}}',
      },
      {
        stepLabel: "4. Withdraw safely",
        actionName: "original_check_result (quota_renewed=true)",
        phase: "running",
        childAState: "lease=1 · active (unstopped)",
        childBState: "retired (untyped)",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "null",
        invariantChecked: "original_stopped = FALSE",
        naiveBug:
          "Lost warm context window in Child A and wasted handoff tokens.",
        vaporOutcome:
          "quota_renewed = true aborts the swap back to running: untyped Child B retires, swap_epoch stays 0, and Child A continues.",
        jsonlEvent:
          '{"step":3,"phase_before":"confirming_original","phase_after":"running","swap_epoch":0,"active_lease":1,"pending_lease":null,"queued_count":0,"replacement_disposition":"retired","effects":[{"effect":"retire_untyped_replacement","lease_token":2}],"input":{"action":"original_check_result","now_secs":103,"still_limited":true,"transcript_advanced":false,"quota_renewed":true}}',
      },
    ],
  },
  {
    id: "typed-replacement",
    label: "You type during handoff",
    invariant: "KeepTypedReplacement",
    summary:
      "While Shadow Child B is staged and awaiting confirmation, you type keystrokes into the replacement session before Child A's transcript advances and aborts the swap.",
    steps: [
      {
        stepLabel: "1. Limit & lease",
        actionName: "replacement_leased",
        phase: "awaiting_admission",
        childAState: "lease=1 · rate-limited",
        childBState: "lease=2 · composer ready",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "replacement_typed = FALSE",
        naiveBug:
          "Input buffer ownership between original and shadow PTYs is unrecorded.",
        vaporOutcome:
          "Both leases are tracked explicitly; replacement_typed starts false.",
        jsonlEvent:
          '{"step":0,"phase_before":"looking_for_account","phase_after":"awaiting_admission","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":0,"effects":[{"effect":"stage_and_spawn_replacement"}],"input":{"action":"replacement_leased","now_secs":200,"lease":{"token":2}}}',
      },
      {
        stepLabel: "2. You type in B",
        actionName: "replacement_user_typed",
        phase: "awaiting_admission",
        childAState: "lease=1 · rate-limited",
        childBState: "lease=2 · replacement_typed=true",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "KeepTypedReplacement latched",
        naiveBug:
          "Subsequent rollback treats Child B as disposable scratch state.",
        vaporOutcome:
          "First keystroke latches replacement_typed = true in both Rust state and the trace validator.",
        jsonlEvent:
          '{"step":1,"phase_before":"awaiting_admission","phase_after":"awaiting_admission","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":0,"effects":[],"input":{"action":"replacement_user_typed","now_secs":201}}',
      },
      {
        stepLabel: "3. Probe Child A",
        actionName: "replacement_admitted",
        phase: "confirming_original",
        childAState: "lease=1 · transcript advanced",
        childBState: "lease=2 · protected from kill",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "confirming_original gate",
        naiveBug:
          "Abort handler prepares to kill Child B without checking whether you typed into it.",
        vaporOutcome:
          "Child B admits and transitions to confirming_original while preserving the typed latch.",
        jsonlEvent:
          '{"step":2,"phase_before":"awaiting_admission","phase_after":"confirming_original","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":0,"effects":[{"effect":"check_original_before_stop"}],"input":{"action":"replacement_admitted","now_secs":202}}',
      },
      {
        stepLabel: "4. Release independent",
        actionName: "original_check_result (transcript_advanced=true)",
        phase: "running",
        childAState: "lease=1 · active primary",
        childBState: "lease=2 · released_independent",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "null",
        invariantChecked: 'disposition != "retired"',
        naiveBug: "Permanent loss of your typed prompt.",
        vaporOutcome:
          "transcript_advanced = true withdraws the swap and emits release_typed_replacement so zero keystrokes are lost.",
        jsonlEvent:
          '{"step":3,"phase_before":"confirming_original","phase_after":"running","swap_epoch":0,"active_lease":1,"pending_lease":null,"queued_count":0,"replacement_disposition":"released_independent","effects":[{"effect":"release_typed_replacement","lease_token":2}],"input":{"action":"original_check_result","now_secs":203,"still_limited":true,"transcript_advanced":true,"quota_renewed":false}}',
      },
    ],
  },
  {
    id: "queued-prompts",
    label: "Prompt queued mid-swap",
    invariant: "NoLostQueuedPrompts",
    summary:
      "You submit a follow-up prompt while an account swap is mid-flight, requiring atomic conservation across epoch promotion.",
    steps: [
      {
        stepLabel: "1. Stage backup",
        actionName: "replacement_leased",
        phase: "staging_replacement",
        childAState: "lease=1 · rate-limited",
        childBState: "lease=2 · spawning",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "queued_count = 0",
        naiveBug: "Prompts arriving during staging have no owner.",
        vaporOutcome:
          "vapor-core enters staging_replacement under pending_lease = 2.",
        jsonlEvent:
          '{"step":0,"phase_before":"looking_for_account","phase_after":"staging_replacement","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":0,"effects":[{"effect":"stage_and_spawn_replacement"}],"input":{"action":"replacement_leased","now_secs":300,"lease":{"token":2}}}',
      },
      {
        stepLabel: "2. Queue prompt p1",
        actionName: "user_queued_prompt",
        phase: "staging_replacement",
        childAState: "lease=1 · rate-limited",
        childBState: "lease=2 · spawning",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "queued_count = 1",
        naiveBug:
          "Writing p1 to Child A's PTY drops it into a dead rate-limit banner.",
        vaporOutcome:
          "user_queued_prompt increments queued_count to 1 without mutating phase or leases.",
        jsonlEvent:
          '{"step":1,"phase_before":"staging_replacement","phase_after":"staging_replacement","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":1,"effects":[],"input":{"action":"user_queued_prompt","prompt":{"id":"p1"}}}',
      },
      {
        stepLabel: "3. Admit & probe",
        actionName: "replacement_admitted",
        phase: "confirming_original",
        childAState: "lease=1 · probed before stop",
        childBState: "lease=2 · admitted",
        swapEpoch: 0,
        activeLease: 1,
        pendingLease: "2",
        invariantChecked: "queued_count preserved (1)",
        naiveBug: "Transition clears pending queue before replacement commits.",
        vaporOutcome:
          "State enters confirming_original with queued_count = 1 intact.",
        jsonlEvent:
          '{"step":2,"phase_before":"staging_replacement","phase_after":"confirming_original","swap_epoch":0,"active_lease":1,"pending_lease":2,"queued_count":1,"effects":[{"effect":"check_original_before_stop"}],"input":{"action":"replacement_admitted","now_secs":302}}',
      },
      {
        stepLabel: "4. Atomic commit",
        actionName: "original_check_result (safe_to_stop=true)",
        phase: "running",
        childAState: "stopped (epoch promoted)",
        childBState: "lease=2 · promoted + received p1",
        swapEpoch: 1,
        activeLease: 2,
        pendingLease: "null",
        invariantChecked: "swap_epoch = 1 & p1 delivered",
        naiveBug: "Prompt delivered twice or dropped when swap_epoch increments.",
        vaporOutcome:
          "original_check_result confirms Child A remains rate-limited, increments swap_epoch 0 -> 1, promotes lease 2, and drains queued_count 1 -> 0 into deliver_prompts.",
        jsonlEvent:
          '{"step":3,"phase_before":"confirming_original","phase_after":"running","swap_epoch":1,"active_lease":2,"pending_lease":null,"queued_count":0,"effects":[{"effect":"commit_in_place_swap","new_epoch":1,"deliver_prompts":["p1"]}],"input":{"action":"original_check_result","now_secs":303,"still_limited":true,"transcript_advanced":false,"quota_renewed":false}}',
      },
    ],
  },
];

export function RotationStateBridgeFigure() {
  const [scenarioId, setScenarioId] = useState<string>("stale-stop");
  const [stepIdx, setStepIdx] = useState<number>(2);

  const scenario =
    ROTATION_SCENARIOS.find((item) => item.id === scenarioId) ??
    ROTATION_SCENARIOS[0]!;
  const clampedIdx = Math.min(stepIdx, scenario.steps.length - 1);
  const current = scenario.steps[clampedIdx]!;

  function selectScenario(nextId: string) {
    setScenarioId(nextId);
    const target = ROTATION_SCENARIOS.find((item) => item.id === nextId);
    setStepIdx(target ? target.steps.length - 1 : 0);
  }

  return (
    <TufteFigure
      id="fig-state-space-bridge"
      kicker="Figure 2 · State-space race stepper & trace bridge"
      title="How InPlaceRotation.tla prevents destructive PTY swaps and spec drift"
      subtitle="Choose a race scenario and step through the state machine to see the TLA+ guard, naive bug, and authentic TraceEvent JSONL checked in CI."
      readingValue={scenario.invariant}
      readingLabel={`Step ${clampedIdx + 1} of ${scenario.steps.length}`}
      controls={
        <>
          {ROTATION_SCENARIOS.map((item) => (
            <TufteChip
              key={item.id}
              active={item.id === scenario.id}
              onClick={() => selectScenario(item.id)}
            >
              {item.label} ({item.invariant})
            </TufteChip>
          ))}
        </>
      }
      caption={
        <>
          <strong>Eliminating disconnected specs:</strong> A standalone{" "}
          <code>.tla</code> file only proves its own math. In Vapor, production
          Rust (<code>InPlaceRotation::step</code>) and Swift (
          <code>BrowserSessionLedger</code>) emit JSONL{" "}
          <code>TraceEvent</code> lines during deterministic simulations, and{" "}
          <code>specs/validate_trace.py</code> verifies every transition against
          the TLA+ next-state relation inside <code>cargo test</code> and{" "}
          <code>swift test</code>.
        </>
      }
    >
      <p style={{ margin: "0 0 12px", fontSize: "12.5px", color: "var(--vb-muted)" }}>
        {scenario.summary}
      </p>

      <div className="vb-step-bar">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {scenario.steps.map((step, idx) => (
            <TufteChip
              key={step.stepLabel}
              active={idx === clampedIdx}
              onClick={() => setStepIdx(idx)}
            >
              {step.stepLabel}
            </TufteChip>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <TufteChip
            active={false}
            disabled={clampedIdx <= 0}
            ariaLabel="Previous transition"
            onClick={() => setStepIdx(Math.max(0, clampedIdx - 1))}
          >
            ← Prev
          </TufteChip>
          <TufteChip
            active={false}
            disabled={clampedIdx >= scenario.steps.length - 1}
            ariaLabel="Next transition"
            onClick={() =>
              setStepIdx(Math.min(scenario.steps.length - 1, clampedIdx + 1))
            }
          >
            Next →
          </TufteChip>
        </div>
      </div>

      <div className="vb-scroll">
        <svg
          viewBox="0 0 680 198"
          role="img"
          aria-label="Swimlane state machine and trace validation bridge from Rust and Swift into TLA+ and Lean 4"
        >
          <rect
            x={0}
            y={6}
            width={680}
            height={118}
            rx={6}
            fill="rgba(20,20,20,0.035)"
            stroke="rgba(20,20,20,0.14)"
          />
          <SvgMonoText x={12} y={28} fontSize={10.5} fontWeight={700} fill="#4b4b48">
            Child A (orig)
          </SvgMonoText>
          <SvgMonoText x={148} y={28} fontSize={11} fontWeight={700} fill="#141414">
            {current.childAState}
          </SvgMonoText>

          <line
            x1={12}
            y1={42}
            x2={668}
            y2={42}
            stroke="rgba(20,20,20,0.1)"
          />
          <SvgMonoText x={12} y={62} fontSize={10.5} fontWeight={700} fill="#4b4b48">
            Child B (shadow)
          </SvgMonoText>
          <SvgMonoText x={148} y={62} fontSize={11} fontWeight={700} fill="#963612">
            {current.childBState}
          </SvgMonoText>

          <line
            x1={12}
            y1={76}
            x2={668}
            y2={76}
            stroke="rgba(20,20,20,0.1)"
          />
          <SvgMonoText x={12} y={98} fontSize={10.5} fontWeight={700} fill="#4b4b48">
            RotationPhase
          </SvgMonoText>
          <rect x={146} y={84} width={212} height={22} rx={4} fill="#141414" />
          <SvgMonoText x={156} y={99} fontSize={11} fontWeight={700} fill="#f2f2f0">
            {current.phase}
          </SvgMonoText>
          <SvgMonoText x={374} y={99} fontSize={10.5} fontWeight={700} fill="#1d574b">
            epoch={current.swapEpoch} · active={current.activeLease} · pending={current.pendingLease}
          </SvgMonoText>

          <SvgMonoText x={4} y={144} fontSize={10} fontWeight={700} fill="#4b4b48">
            Spec-to-code parity bridge (runs on every CI pull request):
          </SvgMonoText>

          <rect
            x={0}
            y={154}
            width={196}
            height={36}
            rx={5}
            fill="#ffffff"
            stroke="rgba(20,20,20,0.28)"
          />
          <SvgMonoText x={10} y={170} fontSize={10} fontWeight={700} fill="#141414">
            1. Production step()
          </SvgMonoText>
          <SvgMonoText x={10} y={183} fontSize={9.5} fill="#4b4b48">
            vapor-core / VaporTown.Auth
          </SvgMonoText>

          <line
            x1={196}
            y1={172}
            x2={228}
            y2={172}
            stroke="#e85d2a"
            strokeWidth={2}
          />
          <polygon points="228,168 236,172 228,176" fill="#e85d2a" />

          <rect
            x={238}
            y={154}
            width={198}
            height={36}
            rx={5}
            fill="#ffffff"
            stroke="rgba(20,20,20,0.28)"
          />
          <SvgMonoText x={248} y={170} fontSize={10} fontWeight={700} fill="#141414">
            2. Wire trace / stdin
          </SvgMonoText>
          <SvgMonoText x={248} y={183} fontSize={9.5} fill="#4b4b48">
            JSONL TraceEvent &amp; TSV cmds
          </SvgMonoText>

          <line
            x1={436}
            y1={172}
            x2={468}
            y2={172}
            stroke="#e85d2a"
            strokeWidth={2}
          />
          <polygon points="468,168 476,172 468,176" fill="#e85d2a" />

          <rect
            x={478}
            y={154}
            width={202}
            height={36}
            rx={5}
            fill="#141414"
          />
          <SvgMonoText x={488} y={170} fontSize={10} fontWeight={700} fill="#f2f2f0">
            3. Formal oracle gate
          </SvgMonoText>
          <SvgMonoText x={488} y={183} fontSize={9.5} fill="#ff9d76">
            validate_trace.py + Lean bin
          </SvgMonoText>
        </svg>
      </div>

      <div className="vb-state-readout">
        <div className="vb-detail-card">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 6, marginBottom: 8 }}>
            <span className="vb-status-pill" data-tone="err">
              Without TLA+ guard
            </span>
            <span style={{ fontSize: "11px", color: "var(--vb-muted)" }}>
              Input: {current.actionName}
            </span>
          </div>
          <p style={{ marginBottom: 12 }}>{current.naiveBug}</p>
          <div style={{ marginBottom: 6 }}>
            <span className="vb-status-pill" data-tone="ok">
              Verified transition ({current.invariantChecked})
            </span>
          </div>
          <p style={{ marginBottom: 0 }}>{current.vaporOutcome}</p>
        </div>

        <div className="vb-trace-box" aria-label="Emitted JSONL trace event">
          <div style={{ marginBottom: 6, color: "rgba(242,242,240,0.68)", fontSize: "10.5px" }}>
            Emitted Rust TraceEvent -&gt; accepted by specs/validate_trace.py:
          </div>
          <code>{current.jsonlEvent}</code>
          <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid rgba(242,242,240,0.14)", fontSize: "10.5px" }}>
            <strong>TLC &amp; trace status:</strong> Invariant{" "}
            {scenario.invariant} holds across all reachable TLC states (2s CI
            run) and all 4 trace steps above.
          </div>
        </div>
      </div>
    </TufteFigure>
  );
}

interface CiJobBar {
  readonly name: string;
  readonly queueStartSec: number;
  readonly execStartSec: number;
  readonly execEndSec: number;
  readonly isFormal?: boolean;
}

interface CiRunSpec {
  readonly id: string;
  readonly label: string;
  readonly prLabel: string;
  readonly wallSec: number;
  readonly runUrl: string;
  readonly note: string;
  readonly jobs: readonly CiJobBar[];
}

const CI_RUNS: readonly CiRunSpec[] = [
  {
    id: "vt-45",
    label: "vaportown #45 (40s full gate)",
    prLabel: "vaportown #45",
    wallSec: 40,
    runUrl: "https://github.com/vaportown/vaportown/actions/runs/47447096335",
    note:
      "All 10 Linux x86_64 jobs ran in parallel before merge. TLA+ (2s) and zero-Mathlib Lean 4 (3s) finished 26 seconds before TypeScript static & build completed.",
    jobs: [
      { name: "Detect changed scopes", queueStartSec: 1, execStartSec: 3, execEndSec: 8 },
      { name: "TLA+ model checking", queueStartSec: 8, execStartSec: 11, execEndSec: 13, isFormal: true },
      { name: "Lean 4 proofs & oracle", queueStartSec: 8, execStartSec: 11, execEndSec: 14, isFormal: true },
      { name: "DST shard (1/4)", queueStartSec: 1, execStartSec: 4, execEndSec: 21 },
      { name: "DST shard (2/4)", queueStartSec: 1, execStartSec: 4, execEndSec: 22 },
      { name: "DST shard (3/4)", queueStartSec: 1, execStartSec: 4, execEndSec: 25 },
      { name: "DST shard (4/4)", queueStartSec: 1, execStartSec: 4, execEndSec: 21 },
      { name: "Integration tests (D1)", queueStartSec: 1, execStartSec: 4, execEndSec: 21 },
      { name: "Property-based tests", queueStartSec: 1, execStartSec: 4, execEndSec: 27 },
      { name: "Static, unit & build", queueStartSec: 1, execStartSec: 4, execEndSec: 40 },
    ],
  },
  {
    id: "vt-40",
    label: "vaportown #40 (28s full gate)",
    prLabel: "vaportown #40",
    wallSec: 28,
    runUrl: "https://github.com/vaportown/vaportown/actions/runs/47438293082",
    note:
      "Warm Linux x86_64 runner caches brought all 4 deterministic simulation shards, 26 PBT suites, TLA+, and Lean 4 under a 28-second wall clock.",
    jobs: [
      { name: "Detect changed scopes", queueStartSec: 0, execStartSec: 3, execEndSec: 8 },
      { name: "TLA+ model checking", queueStartSec: 8, execStartSec: 11, execEndSec: 15, isFormal: true },
      { name: "Lean 4 proofs & oracle", queueStartSec: 8, execStartSec: 11, execEndSec: 15, isFormal: true },
      { name: "DST shard (3/4)", queueStartSec: 0, execStartSec: 3, execEndSec: 17 },
      { name: "DST shard (2/4)", queueStartSec: 0, execStartSec: 3, execEndSec: 26 },
      { name: "Integration tests (D1)", queueStartSec: 0, execStartSec: 3, execEndSec: 26 },
      { name: "Property-based tests", queueStartSec: 0, execStartSec: 3, execEndSec: 26 },
      { name: "DST shard (1/4)", queueStartSec: 0, execStartSec: 3, execEndSec: 27 },
      { name: "DST shard (4/4)", queueStartSec: 0, execStartSec: 3, execEndSec: 28 },
      { name: "Static, unit & build", queueStartSec: 0, execStartSec: 3, execEndSec: 28 },
    ],
  },
  {
    id: "vb-20",
    label: "vapor-browser #20 (4s path-gated)",
    prLabel: "vapor-browser #20",
    wallSec: 7,
    runUrl: "https://github.com/vaportown/vapor-browser/actions/runs/47450894611",
    note:
      "Path-scope detection saw no Swift runtime or specs/*.tla edits, skipping macOS XCTest and TLC runners so job execution took 4 seconds (7s elapsed from run creation).",
    jobs: [
      { name: "Detect changed scopes", queueStartSec: 1, execStartSec: 3, execEndSec: 7 },
    ],
  },
];

interface RatchetRow {
  readonly metric: string;
  readonly environment: string;
  readonly kind: "ceiling" | "floor";
  readonly initialBound: string;
  readonly enforcedBound: string;
  readonly measured: string;
  readonly scaleMax: number;
  readonly boundNum: number;
  readonly measuredNum: number;
  readonly repoSha: string;
  readonly commitUrl: string;
}

const RATCHET_ROWS: readonly RatchetRow[] = [
  {
    metric: "Web client gzip bundle",
    environment: "Vite prod build · Linux x86_64 CI",
    kind: "ceiling",
    initialBound: "350 kB",
    enforcedBound: "<= 130 kB",
    measured: "112.74 kB",
    scaleMax: 350,
    boundNum: 130,
    measuredNum: 112.74,
    repoSha: "vaportown · 9e02c838",
    commitUrl:
      "https://github.com/vaportown/vaportown/commit/9e02c8386fc65c572bc89906fae38d82db955fff",
  },
  {
    metric: "Router route_dispatch p99",
    environment: "Linux x86_64 release · n = 100 Rex sessions",
    kind: "ceiling",
    initialBound: "50 µs",
    enforcedBound: "<= 6 µs",
    measured: "2.6–3.6 µs",
    scaleMax: 50,
    boundNum: 6,
    measuredNum: 3.1,
    repoSha: "vapor · b6d2dabc",
    commitUrl:
      "https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57",
  },
  {
    metric: "vapor-vt ANSI parser throughput",
    environment: "Linux x86_64 release · mixed UTF-8/CSI stream",
    kind: "floor",
    initialBound: "50 MB/s",
    enforcedBound: ">= 130 MB/s",
    measured: "170 MB/s",
    scaleMax: 200,
    boundNum: 130,
    measuredNum: 170,
    repoSha: "vapor · b6d2dabc",
    commitUrl:
      "https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57",
  },
  {
    metric: "Stripped vapor CLI binary size",
    environment: "Linux x86_64 thin-LTO (2.31 MB macOS arm64)",
    kind: "ceiling",
    initialBound: "5.0 MB",
    enforcedBound: "<= 3.5 MB",
    measured: "2.64 MB",
    scaleMax: 5.0,
    boundNum: 3.5,
    measuredNum: 2.64,
    repoSha: "vapor · b6d2dabc",
    commitUrl:
      "https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57",
  },
  {
    metric: "VaporMacCore PoolReducer step p99",
    environment: "Linux x86_64 Swift · n = 1,000 mixed events",
    kind: "ceiling",
    initialBound: "250 µs",
    enforcedBound: "<= 35 µs",
    measured: "7.29 µs",
    scaleMax: 250,
    boundNum: 35,
    measuredNum: 7.29,
    repoSha: "vapor-mac · 2fc84676",
    commitUrl:
      "https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa",
  },
  {
    metric: "vapor-browser warm XCTest suite",
    environment: "macOS arm64 CI · Foundation core suite",
    kind: "ceiling",
    initialBound: "15.0 s",
    enforcedBound: "<= 6.0 s",
    measured: "3.34 s",
    scaleMax: 15,
    boundNum: 6,
    measuredNum: 3.34,
    repoSha: "vapor-browser · 8283ba14",
    commitUrl:
      "https://github.com/vaportown/vapor-browser/commit/8283ba141cfe80db5538fa92c42b488200029de8",
  },
];

export function CiClockAndRatchetLedger() {
  const [runId, setRunId] = useState<string>("vt-45");
  const activeRun =
    CI_RUNS.find((item) => item.id === runId) ?? CI_RUNS[0]!;
  const summedSec = activeRun.jobs.reduce(
    (acc, job) => acc + (job.execEndSec - job.execStartSec),
    0,
  );
  const maxAxisSec = 42;

  return (
    <TufteFigure
      id="fig-ci-ratchet-ledger"
      kicker="Figure 3 · Parallel CI clocks & budget ratchets"
      title="Keeping formal verification under 40 seconds while ratcheting binary and latency bounds"
      subtitle="Recorded GitHub Actions job timelines paired with enforced ceiling and floor gates in budgets.json."
      readingValue={`${activeRun.wallSec}s`}
      readingLabel={`${summedSec}s summed job runtime`}
      controls={
        <>
          {CI_RUNS.map((run) => (
            <TufteChip
              key={run.id}
              active={run.id === activeRun.id}
              onClick={() => setRunId(run.id)}
            >
              {run.label}
            </TufteChip>
          ))}
        </>
      }
      caption={
        <>
          <strong>Enforced bounds vs. single-run measurements:</strong> Shaded
          green zones in the ledger mark the permitted operating region (below a
          ceiling or above a throughput floor); vertical black ticks mark
          observed values. When an optimization leaves more than{" "}
          <code>20%</code> headroom, the budget runner prints a ratchet hint so
          the gate tightens; raising a ceiling for a new subsystem requires an
          explicit reviewed edit to <code>budgets.json</code>.
        </>
      }
    >
      <TufteStatStrip
        ariaLabel="Recorded CI timing summary"
        items={[
          {
            label: "Selected CI run",
            value: activeRun.prLabel,
            detail: `${activeRun.wallSec}s wall clock · ${summedSec}s summed jobs`,
          },
          {
            label: "TLA+ TLC check",
            value: "2–4s",
            detail: "Cached tla2tools.jar on Linux x86_64",
          },
          {
            label: "Lean 4 lake build",
            value: "3–4s",
            detail: "25 theorems · zero Mathlib",
          },
          {
            label: "4-shard DST matrix",
            value: "17–21s",
            detail: "250 seeds + SQLite D1 state",
          },
        ]}
      />

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8, marginBottom: 6, fontSize: "11.5px" }}>
        <span style={{ color: "var(--vb-muted)" }}>{activeRun.note}</span>
        <a
          href={activeRun.runUrl}
          target="_blank"
          rel="noreferrer"
          style={{ fontWeight: 700, color: "var(--vb-rust-ink)", textDecoration: "underline", textUnderlineOffset: "3px", whiteSpace: "nowrap" }}
        >
          Inspect GitHub run ↗
        </a>
      </div>

      <div className="vb-ci-list" role="list" aria-label={`Parallel jobs for ${activeRun.prLabel}`}>
        {activeRun.jobs.map((job) => {
          const qLeft = (job.queueStartSec / maxAxisSec) * 100;
          const qWidth = ((job.execStartSec - job.queueStartSec) / maxAxisSec) * 100;
          const eLeft = (job.execStartSec / maxAxisSec) * 100;
          const eWidth = Math.max(2, ((job.execEndSec - job.execStartSec) / maxAxisSec) * 100);
          const dur = job.execEndSec - job.execStartSec;
          return (
            <div className="vb-ci-row" role="listitem" key={job.name}>
              <span className="vb-ci-name">{job.name}</span>
              <div
                className="vb-ci-bar-wrap"
                title={`Queued +${job.queueStartSec}s, started +${job.execStartSec}s, finished +${job.execEndSec}s`}
              >
                <span
                  className="vb-ci-queue"
                  style={{ left: `${qLeft}%`, width: `${qWidth}%` }}
                />
                <span
                  className="vb-ci-exec"
                  data-formal={job.isFormal ? "true" : "false"}
                  style={{ left: `${eLeft}%`, width: `${eWidth}%` }}
                />
              </div>
              <span className="vb-ci-dur">{dur}s</span>
            </div>
          );
        })}
      </div>

      <TufteScrollTable>
        <table className="vb-table">
          <caption>
            Enforced ceiling and floor ratchets across Vapor CI pipelines (orange bars above mark formal jobs; ticks below mark measured headroom).
          </caption>
          <thead>
            <tr>
              <th scope="col">Metric, runner &amp; sample size</th>
              <th scope="col" className="vb-num">Initial bound</th>
              <th scope="col" className="vb-num">Enforced bound</th>
              <th scope="col" className="vb-num">Measured</th>
              <th scope="col">Permitted zone &amp; tick</th>
              <th scope="col">Receipt</th>
            </tr>
          </thead>
          <tbody>
            {RATCHET_ROWS.map((row) => {
              const boundPct = Math.min(100, Math.max(0, (row.boundNum / row.scaleMax) * 100));
              const obsPct = Math.min(98, Math.max(1, (row.measuredNum / row.scaleMax) * 100));
              const zoneLeft = row.kind === "floor" ? boundPct : 0;
              const zoneWidth = row.kind === "floor" ? 100 - boundPct : boundPct;
              return (
                <tr key={row.metric}>
                  <td>
                    <strong>{row.metric}</strong>{" "}
                    <span style={{ color: "var(--vb-muted)", fontSize: "10.5px" }}>
                      ({row.kind})
                    </span>
                    <div style={{ color: "var(--vb-muted)", fontSize: "10.5px", marginTop: 2 }}>
                      {row.environment}
                    </div>
                  </td>
                  <td className="vb-num" style={{ color: "var(--vb-muted)" }}>
                    {row.initialBound}
                  </td>
                  <td className="vb-num">
                    <strong>{row.enforcedBound}</strong>
                  </td>
                  <td className="vb-num" style={{ color: "var(--vb-teal-ink)", fontWeight: 700 }}>
                    {row.measured}
                  </td>
                  <td>
                    <span
                      className="vb-ratchet-meter"
                      role="img"
                      aria-label={`${row.kind} ${row.enforcedBound}, measured ${row.measured}`}
                    >
                      <span
                        className="vb-ratchet-zone"
                        style={{ left: `${zoneLeft}%`, width: `${zoneWidth}%` }}
                      />
                      <span
                        className="vb-ratchet-obs"
                        style={{ left: `${obsPct}%` }}
                      />
                    </span>
                  </td>
                  <td>
                    <a
                      href={row.commitUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {row.repoSha} ↗
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TufteScrollTable>
    </TufteFigure>
  );
}
