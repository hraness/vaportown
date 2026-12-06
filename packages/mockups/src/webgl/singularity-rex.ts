/**
 * Pure, deterministic Singularity Rex workstation scene generator.
 *
 * Transforms `(view: SingularityView, elapsedSec: number)` into an authentic
 * `EvaluatedScene` showing the protagonist's MacBook running Rex with 4 live
 * coding-agent panes (`grid-2x2`), the Vapor macOS Menu Bar Popover during
 * prompt dispatch, and live-draining subscription usage bars in the menu bar.
 *
 * ZERO DOM imports, ZERO Three.js imports, ZERO Date.now() or Math.random().
 */

import type {
  AgyStep,
  ClaudeMessage,
  CodexDiffLine,
  EvaluatedScene,
  MenubarUsageBar,
  Osc7501State,
  RexPane,
  RexTab,
  VaporMenubarAccount,
  VaporMenubarState,
  VaporMenubarTask,
  VaporPoolRow,
} from "../types.js";
import type { EraId, NarrativeBeat, SingularityView } from "./singularity-sim.js";

type ProviderId = "claude" | "codex" | "agy";

interface EraRexConfig {
  readonly repo: string;
  readonly branch: string;
  readonly claudeModel: string;
  readonly codexModel: string;
  readonly agyModel: string;
  readonly baseCostUsd: number;
  readonly beatCostStepUsd: number;
  readonly claudeTool: string;
  readonly claudeToolDetail: string;
  readonly verifyCommand: string;
  readonly verifySummary: string;
  readonly codexFilePath: string;
  readonly codexDiff: readonly CodexDiffLine[];
  readonly agyTool: string;
  readonly agySteps: readonly [string, string, string, string];
  readonly activeSessions: number;
  readonly totalAccounts: number;
  readonly readyCount: number;
  readonly barCount: number;
  readonly drainRatePerSec: number;
  readonly poolBadge: string | undefined;
  readonly accountTier: string;
  readonly tabs: readonly [string, string, string, string];
}

const ERA_CONFIGS: Readonly<Record<EraId, EraRexConfig>> = {
  1: {
    repo: "vapor-town/harbor",
    branch: "feat/harbor-pier",
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.3-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 1.42,
    beatCostStepUsd: 0.65,
    claudeTool: "Write src/harbor/pier.rs",
    claudeToolDetail: "+68 -4 · tide-table pilings & cedar deck truss",
    verifyCommand: "cargo test -p harbor-core",
    verifySummary: "ok · 18 passed; 0 failed; 0 warnings",
    codexFilePath: "src/harbor/pier.rs",
    codexDiff: [
      { kind: "hunk", text: "@@ -14,6 +14,11 @@ pub fn layout_pier(tide_m: f32) -> PierMesh {" },
      { kind: "ctx", text: "  let pilings = bedrock_grid(tide_m + 1.4);" },
      { kind: "del", text: "- let plank = Timber::Pine(2.0);" },
      { kind: "add", text: "+ let plank = Timber::WeatheredCedar(2.4);" },
      { kind: "add", text: "+ let cleats = MooringCleats::bronze_pair(6);" },
      { kind: "add", text: "+ PierMesh::assemble(pilings, plank, cleats)" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "verify_mesh",
    agySteps: [
      "Survey coastal tide & bedrock",
      "Generate timber framing spec",
      "Run wave-load stress checks",
      "Publish harbor scene bundle",
    ],
    activeSessions: 4,
    totalAccounts: 6,
    readyCount: 4,
    barCount: 4,
    drainRatePerSec: 4.5,
    poolBadge: undefined,
    accountTier: "pro",
    tabs: ["1: cove-infra", "2: harbor-fleet", "3: solar-grid", "4: vapor-pool"],
  },
  2: {
    repo: "vapor-town/shipyard",
    branch: "feat/breakwater-guild",
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.3-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 8.6,
    beatCostStepUsd: 2.15,
    claudeTool: "Edit src/shipyard/hull.rs",
    claudeToolDetail: "+94 -18 · granite breakwater & slipway crane",
    verifyCommand: "cargo test -p shipyard-sim",
    verifySummary: "ok · 34 passed; 0 failed · hull buoyancy verified",
    codexFilePath: "src/shipyard/hull.rs",
    codexDiff: [
      { kind: "hunk", text: "@@ -42,7 +42,11 @@ impl Slipway {" },
      { kind: "ctx", text: "  pub fn launch_sloop(&mut self, wind_kt: f32) {" },
      { kind: "del", text: "-   self.ballast_kg = 420.0;" },
      { kind: "add", text: "+   self.ballast_kg = optimal_keel_mass(wind_kt);" },
      { kind: "add", text: "+   self.rigging.trim_main_sail(12.5);" },
      { kind: "add", text: "+   self.harbor_bus.emit(LaunchReady);" },
      { kind: "ctx", text: "  }" },
    ],
    agyTool: "run_workflow",
    agySteps: [
      "Quarrying basalt breakwater blocks",
      "Route coastal citrus irrigation",
      "Calibrate autonomous sail trim",
      "Verify harbor craft throughput",
    ],
    activeSessions: 12,
    totalAccounts: 14,
    readyCount: 8,
    barCount: 4,
    drainRatePerSec: 7.0,
    poolBadge: "×4",
    accountTier: "pro",
    tabs: ["1: cove-infra", "2: harbor-fleet", "3: solar-grid", "4: vapor-pool"],
  },
  3: {
    repo: "vapor-town/solar-grid",
    branch: "feat/solar-aqueduct",
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.3-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 28.4,
    beatCostStepUsd: 7.5,
    claudeTool: "Write src/solar/aqueduct.ts",
    claudeToolDetail: "+142 -21 · hillside gravity channel & wind harps",
    verifyCommand: "pnpm --filter solar-grid test",
    verifySummary: "ok · 62 passed · 1.4 MW net coastal surplus",
    codexFilePath: "src/solar/aqueduct.ts",
    codexDiff: [
      { kind: "hunk", text: "@@ -28,6 +28,11 @@ export function balanceGrid(bus: MicroGrid) {" },
      { kind: "ctx", text: "  const windKw = bus.ridgeHarps.sampleKw();" },
      { kind: "del", text: "- const surplus = windKw - bus.villageLoadKw;" },
      { kind: "add", text: "+ const solarKw = bus.terraceArray.peakKw();" },
      { kind: "add", text: "+ const surplus = windKw + solarKw - bus.loadKw;" },
      { kind: "add", text: "+ bus.pumpedHydro.store(Math.max(0, surplus));" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "simulate_load",
    agySteps: [
      "Tune ridge wind-harp acoustics",
      "Route gravity-fed aqueduct arches",
      "Balance hydrofoil charging docks",
      "Verify 24h solar-storage curve",
    ],
    activeSessions: 28,
    totalAccounts: 24,
    readyCount: 12,
    barCount: 6,
    drainRatePerSec: 9.5,
    poolBadge: "×8",
    accountTier: "max",
    tabs: ["1: cove-infra", "2: harbor-fleet", "3: solar-grid", "4: vapor-pool"],
  },
  4: {
    repo: "vapor-town/geodesic",
    branch: "feat/tensegrity-skybridges",
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 84.2,
    beatCostStepUsd: 19.4,
    claudeTool: "Edit src/geodesic/skybridge.cad",
    claudeToolDetail: "+218 -34 · icosahedral struts & tension cables",
    verifyCommand: "cargo test -p tensegrity-fea --release",
    verifySummary: "ok · 118 passed · safety factor 4.2x",
    codexFilePath: "src/geodesic/skybridge.cad",
    codexDiff: [
      { kind: "hunk", text: "@@ -71,6 +71,11 @@ solver tensegrity_span(span_m: 184.0) {" },
      { kind: "ctx", text: "  strut_material = CarbonTimberComposite;" },
      { kind: "del", text: "- cable_prestress_kn = 140.0;" },
      { kind: "add", text: "+ cable_prestress_kn = 265.0;" },
      { kind: "add", text: "+ harmonic_damper = TunedMass::bay_wind(0.82);" },
      { kind: "add", text: "+ assert!(deflection_mm() < 4.0);" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "verify_mesh",
    agySteps: [
      "Solve geodesic biodome shell",
      "Tension skybridge cable matrix",
      "Optimize vertical farm PAR lux",
      "Deploy funicular rail telemetry",
    ],
    activeSessions: 64,
    totalAccounts: 48,
    readyCount: 24,
    barCount: 6,
    drainRatePerSec: 12.5,
    poolBadge: "×16",
    accountTier: "max",
    tabs: ["1: arcology", "2: skyways", "3: biodome", "4: vapor-pool"],
  },
  5: {
    repo: "vapor-town/foundry",
    branch: "feat/self-hosting-foundry",
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 214.5,
    beatCostStepUsd: 48.0,
    claudeTool: "Swarm foundry-bootstrap --shards=16",
    claudeToolDetail: "+640 -112 · self-compiling fab scheduler & drone fleet",
    verifyCommand: "vapor-ci verify --recursive --all",
    verifySummary: "ok · 412 passed · stage-3 bootstrap bit-identical",
    codexFilePath: "src/foundry/compiler.rs",
    codexDiff: [
      { kind: "hunk", text: "@@ -108,6 +108,11 @@ pub fn optimize_pass(ir: &mut FabIR) {" },
      { kind: "ctx", text: "  ir.inline_micro_lathes(Depth::Auto);" },
      { kind: "del", text: "- ir.schedule_drones(MaxParallel(64));" },
      { kind: "add", text: "+ ir.schedule_drones(MaxParallel(2048));" },
      { kind: "add", text: "+ ir.fuse_pollinator_mesh_routes();" },
      { kind: "add", text: "+ ir.emit_self_hosted_stage(3);" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "deploy_swarm",
    agySteps: [
      "Bootstrap stage-3 fab compiler",
      "Spin up tidal turbine rings",
      "Dispatch autonomous ferry fleet",
      "Verify recursive throughput gain",
    ],
    activeSessions: 128,
    totalAccounts: 96,
    readyCount: 48,
    barCount: 8,
    drainRatePerSec: 16.0,
    poolBadge: "×24",
    accountTier: "max",
    tabs: ["1: arcology", "2: skyways", "3: biodome", "4: vapor-pool"],
  },
  6: {
    repo: "vapor-town/arcology",
    branch: "feat/arcology-spires",
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 540.0,
    beatCostStepUsd: 92.5,
    claudeTool: "Write src/arcology/spires.cad",
    claudeToolDetail: "+1,120 -88 · living thermal-chimney spires & mist cooling",
    verifyCommand: "arcology-sim check --acoustic-c-major",
    verifySummary: "ok · 890 passed · bay temp -2.4°C · 0 resonances",
    codexFilePath: "src/arcology/spires.cad",
    codexDiff: [
      { kind: "hunk", text: "@@ -204,6 +204,11 @@ module ArcologySpire(height_m: 620) {" },
      { kind: "ctx", text: "  facade = PhotoBioreactorGlass::emerald();" },
      { kind: "del", text: "- atrium_airflow_m3s = 1200.0;" },
      { kind: "add", text: "+ atrium_airflow_m3s = 4850.0;" },
      { kind: "add", text: "+ mist_curtain = DewHarvester::coastal();" },
      { kind: "add", text: "+ chime_tuning = Harmonic::CMajor(432.0);" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "run_workflow",
    agySteps: [
      "Synthesize atmospheric scrubbers",
      "Grow luminous midrise terraces",
      "Raise 620m arcology core spires",
      "Certify zero-carbon microclimate",
    ],
    activeSessions: 384,
    totalAccounts: 160,
    readyCount: 96,
    barCount: 8,
    drainRatePerSec: 21.0,
    poolBadge: "×42",
    accountTier: "max",
    tabs: ["1: arcology", "2: skyways", "3: biodome", "4: vapor-pool"],
  },
  7: {
    repo: "vapor-town/skyways",
    branch: "feat/aerodyne-atc",
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 1180.0,
    beatCostStepUsd: 165.0,
    claudeTool: "Edit src/skyways/aerodyne.ts",
    claudeToolDetail: "+1,840 -210 · zero-collision 4D corridor solver",
    verifyCommand: "pnpm --filter skyways-atc bench --100k",
    verifySummary: "ok · 100k craft routed · p99 latency 0.14ms",
    codexFilePath: "src/skyways/aerodyne.ts",
    codexDiff: [
      { kind: "hunk", text: "@@ -88,6 +88,11 @@ export function routeCorridor(fleet: Swarm) {" },
      { kind: "ctx", text: "  const lanes = skyMesh.altitudeBands(120, 900);" },
      { kind: "del", text: "- return greedyAssign(fleet, lanes);" },
      { kind: "add", text: "+ const halo = reefFusion.fieldVectors();" },
      { kind: "add", text: "+ return solve4DCorridors(fleet, lanes, halo);" },
      { kind: "add", text: "+ // zero wake turbulence over sky-park" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "deploy_swarm",
    agySteps: [
      "Open 4D aerodyne skyway lanes",
      "Anchor suspended botanical park",
      "Ignite reef tabletop fusion halo",
      "Verify 0.14ms swarm ATC handoff",
    ],
    activeSessions: 1024,
    totalAccounts: 320,
    readyCount: 160,
    barCount: 10,
    drainRatePerSec: 27.0,
    poolBadge: "×88",
    accountTier: "ultra",
    tabs: ["1: arcology", "2: skyways", "3: biodome", "4: vapor-pool"],
  },
  8: {
    repo: "vapor-town/orbital-tether",
    branch: "feat/orbital-tether",
    claudeModel: "Claude 4.7",
    codexModel: "Codex-o5",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 2150.0,
    beatCostStepUsd: 240.0,
    claudeTool: "Write src/orbit/tether.lean",
    claudeToolDetail: "+940 -12 · formal tensile proof for 35,786 km CNT ribbon",
    verifyCommand: "lake build Orbit.TetherProof",
    verifySummary: "ok · 0 sorrys · GEO counterweight tension verified",
    codexFilePath: "src/orbit/tether.lean",
    codexDiff: [
      { kind: "hunk", text: "@@ -52,6 +52,11 @@ theorem cnt_ribbon_stable (h : Height) :" },
      { kind: "ctx", text: "    h ≤ GEO_ALTITUDE_KM → stress h < CNT_YIELD := by" },
      { kind: "del", text: "-   sorry" },
      { kind: "add", text: "+   intro h_le" },
      { kind: "add", text: "+   have h_taper := exponential_taper_bound h_le" },
      { kind: "add", text: "+   linarith [geo_counterweight_eq, h_taper]" },
      { kind: "ctx", text: "end Orbit" },
    ],
    agyTool: "prove_tether",
    agySteps: [
      "Float maglev sanctuary islands",
      "Synchronize harmonic spire auras",
      "Braid CNT ribbon to GEO anchor",
      "Verify formal Lean4 load proof",
    ],
    activeSessions: 2048,
    totalAccounts: 512,
    readyCount: 256,
    barCount: 10,
    drainRatePerSec: 34.0,
    poolBadge: "×128",
    accountTier: "ultra",
    tabs: ["1: orbital-ring", "2: star-sails", "3: dyson-bloom", "4: mind-cluster"],
  },
  9: {
    repo: "vapor-town/culture-minds",
    branch: "feat/star-sails",
    claudeModel: "Claude 5.0",
    codexModel: "Codex-o5",
    agyModel: "Gemini 4 Mind",
    baseCostUsd: 3320.0,
    beatCostStepUsd: 260.0,
    claudeTool: "Swarm star-sails --nodes=4096",
    claudeToolDetail: "+3,420 -410 · photonic sail trajectories & Mind consensus",
    verifyCommand: "mind-cluster verify --post-scarcity",
    verifySummary: "ok · 4,096 Minds in consensus · matcha temp 74.0°C",
    codexFilePath: "src/minds/star_sails.rs",
    codexDiff: [
      { kind: "hunk", text: "@@ -134,6 +134,11 @@ pub fn unfurl_sail(beam: PhotonicArray) {" },
      { kind: "ctx", text: "  let thrust = beam.radiation_pressure_pa();" },
      { kind: "del", text: "- let accel_g = thrust * 0.12;" },
      { kind: "add", text: "+ let accel_g = beam.coherent_phase_lock(thrust);" },
      { kind: "add", text: "+ observatory.brew_matcha(TempC(74.0));" },
      { kind: "add", text: "+ fleet.broadcast(Trajectory::Interstellar);" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "deploy_swarm",
    agySteps: [
      "Lock stratosphere collector ring",
      "Launch ascending star-sail fleet",
      "Tune photonic skyline waveguides",
      "Calibrate matcha observatory dome",
    ],
    activeSessions: 4096,
    totalAccounts: 768,
    readyCount: 340,
    barCount: 12,
    drainRatePerSec: 40.0,
    poolBadge: "×512",
    accountTier: "mind",
    tabs: ["1: orbital-ring", "2: star-sails", "3: dyson-bloom", "4: mind-cluster"],
  },
  10: {
    repo: "vapor-town/dyson-bloom",
    branch: "feat/dyson-bloom",
    claudeModel: "Claude 5.0-∞",
    codexModel: "Codex-o5",
    agyModel: "Gemini 4 Mind",
    baseCostUsd: 4280.0,
    beatCostStepUsd: 177.33,
    claudeTool: "Swarm dyson-bloom --petals=65536",
    claudeToolDetail: "+12,840 -0 · Von Neumann lotus mirrors & stellar beacon",
    verifyCommand: "stellar-ci prove --kardashev=2.0",
    verifySummary: "ok · 65,536 petals locked · K=2.00 · vibes immaculate",
    codexFilePath: "src/dyson/petals.wgsl",
    codexDiff: [
      { kind: "hunk", text: "@@ -19,6 +19,11 @@ fn orient_petal(id: u32, star: vec3<f32>) {" },
      { kind: "ctx", text: "  let normal = normalize(star - petal_pos(id));" },
      { kind: "del", text: "- let flux = dot(normal, SUN_DIR) * 0.42;" },
      { kind: "add", text: "+ let flux = harvest_stellar_flux(normal, id);" },
      { kind: "add", text: "+ emit_beacon_chord(id, HARMONIC_BLOOM);" },
      { kind: "add", text: "+ route_compute_to_cove(flux * 0.999);" },
      { kind: "ctx", text: "}" },
    ],
    agyTool: "align_petals",
    agySteps: [
      "Replicate Von Neumann seed probes",
      "Close orbital halo power ring",
      "Unfurl Dyson lotus collector petals",
      "Broadcast interstellar hello chord",
    ],
    activeSessions: 9999,
    totalAccounts: 999,
    readyCount: 420,
    barCount: 12,
    drainRatePerSec: 48.0,
    poolBadge: "×999",
    accountTier: "mind",
    tabs: ["1: orbital-ring", "2: star-sails", "3: dyson-bloom", "4: mind-cluster"],
  },
};

const PROVIDERS: readonly ProviderId[] = ["claude", "codex", "agy"];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function formatUsd(amount: number): string {
  const fixed = amount.toFixed(2);
  const [whole, cents] = fixed.split(".");
  const withCommas = (whole ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${withCommas}.${cents ?? "00"}`;
}

function slugifyUnlock(unlockId: string): string {
  return unlockId.replace(/_/g, "-");
}

function sliceProgressive(text: string, progress: number): string {
  const p = clamp(progress, 0, 1);
  if (p >= 1) return text;
  const count = Math.max(1, Math.floor(text.length * p));
  return text.slice(0, count);
}

/**
 * Compute deterministic live-draining subscription usage bars for the macOS
 * menu bar. Higher eras add more bars and accelerate the drain rate so the
 * intelligence explosion visibly chews through pooled subscriptions and snaps
 * back to 98% as Vapor rotates accounts.
 */
function buildUsageBars(
  cfg: EraRexConfig,
  eraId: EraId,
  elapsedSec: number,
): readonly MenubarUsageBar[] {
  const bars: MenubarUsageBar[] = [];
  for (let i = 0; i < cfg.barCount; i += 1) {
    const provider: ProviderId =
      i % 3 === 0 ? "claude" : i % 3 === 1 ? "codex" : "agy";
    // Spread phase offsets and slight speed variance across bars deterministically
    const phaseOffset = (i * 37 + eraId * 13) % 100;
    const speedFactor = 0.78 + ((i * 19 + 7) % 11) * 0.045;
    const cyclePos =
      ((elapsedSec * cfg.drainRatePerSec * speedFactor + phaseOffset) % 100 +
        100) %
      100;

    let remainingPct: number;
    let rotating = false;

    if (cyclePos < 90) {
      // Smoothly drain from 98% down to 6%
      remainingPct = Math.round(98 - (cyclePos / 90) * 92);
    } else if (cyclePos < 96) {
      // Flash < 8% with rotating indicator while Vapor swaps accounts
      remainingPct = Math.max(1, Math.round(6 - ((cyclePos - 90) / 6) * 5));
      rotating = true;
    } else {
      // Snapped back to fresh account
      remainingPct = 98;
    }

    bars.push(
      rotating
        ? { provider, remainingPct, rotating: true }
        : { provider, remainingPct },
    );
  }
  return bars;
}

function buildTabs(
  cfg: EraRexConfig,
  beatIndex: number,
  beatProgress: number,
): readonly RexTab[] {
  const activeTabIdx = beatIndex % 4;
  return cfg.tabs.map((label, idx) => {
    const isActive = idx === activeTabIdx;
    const osc7501: Osc7501State = isActive
      ? beatProgress >= 0.88
        ? "done"
        : "working"
      : idx === 3
        ? "working"
        : (beatIndex + idx) % 2 === 0
          ? "done"
          : "idle";
    return {
      id: `tab-${idx}`,
      label,
      osc7501,
      active: isActive,
    };
  });
}

function buildClaudePrimaryPane(
  view: SingularityView,
  cfg: EraRexConfig,
  elapsedSec: number,
  swapEpoch: number,
  cursorVisible: boolean,
): RexPane {
  const beat = view.beat;
  const p = view.beatProgress;
  const beatInEra = beat.index % 4;
  const acctNum = 1 + ((swapEpoch + beat.index) % Math.max(4, cfg.totalAccounts));
  const account = `claude:${cfg.accountTier}-${acctNum}`;
  const prevAcctNum = Math.max(1, acctNum - 1);

  const cost =
    cfg.baseCostUsd +
    beatInEra * cfg.beatCostStepUsd +
    p * cfg.beatCostStepUsd * 0.85;
  const contextPct = Math.round(26 + ((beatInEra * 15 + p * 34) % 62));

  const promptText = p < 0.28 ? view.typedPrompt || beat.humanPrompt : beat.humanPrompt;
  const replyText =
    p < 0.3
      ? `Planning ${slugifyUnlock(beat.unlockId)} with ${beat.agentName}...`
      : sliceProgressive(beat.agentResponse, (p - 0.3) / 0.38);

  const messages: ClaudeMessage[] = [
    {
      role: "user",
      label: "you",
      text: promptText,
    },
    {
      role: "tool",
      label: cfg.claudeTool,
      text: cfg.claudeToolDetail,
      tone: "accent",
    },
    {
      role: "assistant",
      label: account,
      text: replyText,
    },
  ];

  if (p >= 0.62) {
    messages.push({
      role: "tool",
      label: `Bash ${cfg.verifyCommand}`,
      text: p >= 0.84 ? cfg.verifySummary : `running ${slugifyUnlock(beat.unlockId)} checks...`,
      tone: p >= 0.84 ? "ok" : "accent",
    });
  } else if (Math.floor(elapsedSec * 0.4) % 5 === 4 && view.eraIndex >= 3) {
    messages.push({
      role: "system",
      label: "vapor-pty",
      text: `Rotated claude:${cfg.accountTier}-${prevAcctNum} → ${account} · 0ms stall`,
      tone: "ok",
    });
  }

  const osc7501: Osc7501State = p >= 0.88 ? "done" : "working";
  const statusBanner =
    p >= 0.86
      ? ({
          tone: "ok",
          text: `${slugifyUnlock(beat.unlockId)} deployed · ${beat.telemetry.agents} agents`,
        } as const)
      : p >= 0.34 && p < 0.44 && view.eraIndex >= 2
        ? ({
            tone: "accent",
            text: `vapor-pty · pooled ${account} · epoch ${swapEpoch}`,
          } as const)
        : undefined;

  return {
    id: "pane-claude-main",
    title: `claude · ${cfg.repo.split("/")[1] ?? cfg.repo}`,
    command: `claude --branch ${cfg.branch}`,
    osc7501,
    oscDetail: p >= 0.88 ? "verified" : beat.agentName,
    focused: p >= 0.34,
    tui: {
      kind: "claude",
      account,
      model: cfg.claudeModel,
      branch: cfg.branch,
      costUsd: formatUsd(cost),
      contextPct,
      statusBanner,
      messages,
      inputDraft: p >= 0.9 ? "git status -sb" : "",
      cursorVisible: p >= 0.9 && cursorVisible,
    },
  };
}

function buildCodexPane(
  view: SingularityView,
  cfg: EraRexConfig,
  elapsedSec: number,
  swapEpoch: number,
): RexPane {
  const p = view.beatProgress;
  const acctIdx = 1 + ((swapEpoch + 2) % Math.max(3, Math.floor(cfg.totalAccounts / 2)));
  const account = `codex:team-${acctIdx}`;
  const quota5hPct = Math.round(
    18 + (((elapsedSec * cfg.drainRatePerSec * 0.55 + view.beatIndex * 17) % 78) + 78) % 78,
  );
  const nearLimit = quota5hPct >= 86;

  // Reveal diff lines progressively through the beat so code visibly streams
  const visibleLines = Math.max(
    3,
    Math.min(cfg.codexDiff.length, 3 + Math.floor(p * (cfg.codexDiff.length - 2))),
  );
  const diff = cfg.codexDiff.slice(0, visibleLines);

  const resetBanner = nearLimit
    ? ({
        tone: "accent",
        text: `Vapor swapping ${account} → codex:team-${acctIdx + 1} (5h ${quota5hPct}%)`,
      } as const)
    : p >= 0.84
      ? ({
          tone: "ok",
          text: `Patch applied cleanly · ${cfg.codexFilePath}`,
        } as const)
      : undefined;

  return {
    id: "pane-codex",
    title: `codex · ${cfg.codexFilePath.split("/").pop() ?? cfg.codexFilePath}`,
    command: `codex edit ${cfg.codexFilePath}`,
    osc7501: p >= 0.86 ? "done" : "working",
    oscDetail: p >= 0.86 ? "patch applied" : "streaming diff",
    tui: {
      kind: "codex",
      account,
      model: cfg.codexModel,
      turnLabel: slugifyUnlock(view.beat.unlockId),
      quota5hPct,
      resetCreditAvailable: nearLimit,
      resetBanner,
      filePath: cfg.codexFilePath,
      diff,
      prompt: `Implement ${slugifyUnlock(view.beat.unlockId)} & keep tests green`,
    },
  };
}

function buildAgyPane(
  view: SingularityView,
  cfg: EraRexConfig,
  elapsedSec: number,
): RexPane {
  const p = view.beatProgress;
  const completedCount =
    p >= 0.9 ? 4 : p >= 0.66 ? 3 : p >= 0.38 ? 2 : p >= 0.16 ? 1 : 0;

  const steps: readonly AgyStep[] = cfg.agySteps.map((title, idx) => ({
    title,
    status:
      idx < completedCount
        ? "done"
        : idx === completedCount
          ? "active"
          : "pending",
  }));

  const quotaPct = Math.round(
    14 + (((elapsedSec * cfg.drainRatePerSec * 0.42 + view.beatIndex * 23) % 74) + 74) % 74,
  );
  const unlockSlug = slugifyUnlock(view.beat.unlockId);

  const logLines: readonly string[] = [
    `[swarm] ${view.beat.agentName} → ${unlockSlug} (${view.beat.telemetry.agents} agents)`,
    `[compute] ${view.beat.telemetry.flops} · K=${view.beat.telemetry.kardashev.toFixed(2)}`,
    p >= 0.72
      ? `[verify] ${cfg.agyTool} passed · syncing ${cfg.repo}`
      : `[exec] ${cfg.agyTool} --target=${unlockSlug} --parallel`,
  ];

  return {
    id: "pane-agy",
    title: `antigravity · ${cfg.agyTool}`,
    command: `agy run ${cfg.agyTool}`,
    osc7501: p >= 0.9 ? "done" : "working",
    oscDetail: `${completedCount}/4 steps`,
    tui: {
      kind: "agy",
      account: `agy:cluster-${1 + (view.eraIndex % 6)}`,
      model: cfg.agyModel,
      quotaPct,
      steps,
      activeTool: cfg.agyTool,
      logLines,
    },
  };
}

function buildVaporPoolPane(
  view: SingularityView,
  cfg: EraRexConfig,
  elapsedSec: number,
  swapEpoch: number,
  usageBars: readonly MenubarUsageBar[],
): RexPane {
  const tier = cfg.accountTier;
  const activeIdx = 1 + (swapEpoch % Math.max(4, cfg.totalAccounts));
  const nextIdx = activeIdx + 1;

  const bar0Used = 100 - (usageBars[0]?.remainingPct ?? 40);
  const bar1Used = 100 - (usageBars[1]?.remainingPct ?? 62);
  const bar2Used = 100 - (usageBars[2]?.remainingPct ?? 31);
  const bar3Used = 100 - (usageBars[3]?.remainingPct ?? 88);

  const rows: readonly VaporPoolRow[] = [
    {
      accountId: `claude:${tier}-${activeIdx}`,
      provider: "claude",
      readiness: bar0Used >= 92 ? "LIMITED" : "ACTIVE",
      used5hPct: bar0Used,
      used7dPct: Math.min(99, Math.round(24 + view.eraIndex * 6 + (bar0Used % 17))),
      lease: "pane-0",
      selected: true,
    },
    {
      accountId: `claude:${tier}-${nextIdx}`,
      provider: "claude",
      readiness: bar0Used >= 92 ? "ACTIVE" : "READY",
      used5hPct: Math.max(2, (bar3Used + 11) % 34),
      used7dPct: Math.min(95, Math.round(18 + view.eraIndex * 5)),
      lease: bar0Used >= 92 ? "pane-0" : "standby",
    },
    {
      accountId: `codex:team-${1 + ((swapEpoch + 1) % 16)}`,
      provider: "codex",
      readiness: bar1Used >= 92 ? "RESETTING" : "ACTIVE",
      used5hPct: bar1Used,
      used7dPct: Math.min(98, Math.round(30 + view.eraIndex * 5)),
      lease: "pane-1",
    },
    {
      accountId: `agy:cluster-${1 + (view.eraIndex % 6)}`,
      provider: "agy",
      readiness: bar2Used >= 92 ? "RESETTING" : "ACTIVE",
      used5hPct: bar2Used,
      used7dPct: Math.min(96, Math.round(22 + view.eraIndex * 4)),
      lease: "pane-2",
    },
  ];

  const pooledUsedPct = Math.round(
    (bar0Used + bar1Used + bar2Used + bar3Used) / 4,
  );
  const activeSessions =
    cfg.activeSessions + Math.floor((elapsedSec * view.eraIndex) % Math.max(2, view.eraIndex * 3));
  const lastEvent = `rotated claude:${tier}-${Math.max(1, activeIdx - 1)} → ${tier}-${activeIdx} · ${slugifyUnlock(view.beat.unlockId)}`;

  return {
    id: "pane-vapor-pool",
    title: "vapor pool · live rotations",
    command: "vapor top --pool",
    osc7501: "working",
    oscDetail: `${activeSessions.toLocaleString("en-US")} sessions`,
    tui: {
      kind: "vapor",
      daemonAddr: "127.0.0.1:7840",
      pooledUsedPct,
      activeSessions,
      readyAccounts: cfg.readyCount,
      totalAccounts: cfg.totalAccounts,
      swapEpoch,
      lastEvent,
      rows,
    },
  };
}

function buildClaudeWorkerPane(
  view: SingularityView,
  cfg: EraRexConfig,
  swapEpoch: number,
  cursorVisible: boolean,
): RexPane {
  const p = view.beatProgress;
  const unlockSlug = slugifyUnlock(view.beat.unlockId);
  const acctNum = 2 + ((swapEpoch + view.beatIndex) % Math.max(4, cfg.totalAccounts));
  const account = `claude:${cfg.accountTier}-${acctNum}`;
  const workerCost = cfg.baseCostUsd * 0.38 + p * cfg.beatCostStepUsd * 0.25;

  const messages: ClaudeMessage[] = [
    {
      role: "system",
      label: "worker-2",
      text: `Attached to ${cfg.branch} · verifying ${unlockSlug}`,
      tone: "accent",
    },
    {
      role: "tool",
      label: `Bash ${cfg.verifyCommand}`,
      text: p >= 0.55 ? cfg.verifySummary : "compiling test harness & running suite...",
      tone: p >= 0.55 ? "ok" : "accent",
    },
    {
      role: "assistant",
      label: account,
      text:
        p >= 0.7
          ? `All checks green for ${unlockSlug}. Ready to merge into ${cfg.repo}.`
          : `Watching telemetry for ${view.beat.agentName} · ${view.beat.telemetry.vibes}.`,
    },
  ];

  return {
    id: "pane-claude-worker-2",
    title: "claude-worker-2 · verify",
    command: "claude --worker verify",
    osc7501: p >= 0.75 ? "done" : "working",
    oscDetail: p >= 0.75 ? "checks green" : "running tests",
    tui: {
      kind: "claude",
      account,
      model: cfg.claudeModel,
      branch: cfg.branch,
      costUsd: formatUsd(workerCost),
      contextPct: Math.round(18 + p * 24),
      statusBanner:
        p >= 0.75
          ? { tone: "ok", text: `CI green · ${cfg.verifySummary}` }
          : undefined,
      messages,
      inputDraft: "",
      cursorVisible: false && cursorVisible,
    },
  };
}

function buildMenubarPopover(
  view: SingularityView,
  cfg: EraRexConfig,
  elapsedSec: number,
  swapEpoch: number,
  usageBars: readonly MenubarUsageBar[],
): VaporMenubarState {
  const p = view.beatProgress;
  const cursorVisible = !view.typingDone && Math.floor(elapsedSec * 2) % 2 === 0;
  const sendPressed = p >= 0.24 && p < 0.32;
  const dispatched = p >= 0.26;
  const provider: ProviderId = PROVIDERS[view.beatIndex % PROVIDERS.length] ?? "claude";

  // Build 3 realistic active tasks from current & recent beats
  const recentBeats: readonly NarrativeBeat[] = [
    view.beat,
    ...view.history.slice(-2).reverse(),
  ];

  const ages = ["just now", "18s", "1m"] as const;
  const working: VaporMenubarTask[] = [];
  for (let i = 0; i < 3; i += 1) {
    const b = recentBeats[i];
    const taskProvider: ProviderId = PROVIDERS[(view.beatIndex + i) % PROVIDERS.length] ?? "claude";
    const taskModel =
      taskProvider === "claude"
        ? cfg.claudeModel
        : taskProvider === "codex"
          ? cfg.codexModel
          : cfg.agyModel;
    const slug = b
      ? slugifyUnlock(b.unlockId)
      : i === 1
        ? "sync-vapor-pool"
        : "verify-coastal-grid";
    const repoShort = cfg.repo.split("/")[1] ?? cfg.repo;
    working.push({
      slug,
      repo: repoShort,
      provider: taskProvider,
      model: taskModel,
      age: ages[i] ?? "2m",
      justArrived: i === 0 && dispatched,
    });
  }

  const tier = cfg.accountTier;
  const acctIdx = 1 + (swapEpoch % Math.max(4, cfg.totalAccounts));
  const used0 = 100 - (usageBars[0]?.remainingPct ?? 50);
  const used1 = 100 - (usageBars[1]?.remainingPct ?? 35);
  const used2 = 100 - (usageBars[2]?.remainingPct ?? 60);
  const used3 = 100 - (usageBars[3]?.remainingPct ?? 25);

  const accounts: readonly VaporMenubarAccount[] = [
    {
      name: `${tier}-${acctIdx}`,
      provider: "claude",
      statusTone: used0 >= 85 ? "warn" : "ok",
      activeLabel: `${Math.max(1, Math.floor(cfg.activeSessions / 3))} active`,
      used5hPct: used0,
      used5hWarn: used0 >= 88 ? "rotating" : undefined,
      used7dPct: Math.min(98, 28 + view.eraIndex * 6),
    },
    {
      name: `${tier}-${acctIdx + 1}`,
      provider: "claude",
      statusTone: "ok",
      activeLabel: "standby",
      used5hPct: Math.min(45, used3),
      used7dPct: Math.min(92, 19 + view.eraIndex * 5),
    },
    {
      name: `team-${1 + (swapEpoch % 12)}`,
      provider: "codex",
      statusTone: used1 >= 88 ? "warn" : "ok",
      activeLabel: `${Math.max(1, Math.floor(cfg.activeSessions / 4))} active`,
      used5hPct: used1,
      claimReset: used1 >= 88,
    },
    {
      name: "Antigravity",
      provider: "agy",
      statusTone: "ok",
      used5hPct: used2,
    },
  ];

  return {
    promptDraft: view.typedPrompt,
    promptPlaceholder: "Dispatch a task to Rex...",
    cursorVisible,
    repo: cfg.repo,
    provider,
    sendPressed,
    working,
    accounts,
    readyCount: cfg.readyCount,
    syncedAgo: `${2 + (Math.floor(elapsedSec) % 5)}s ago`,
    homeBadgeCount: Math.min(99, cfg.activeSessions),
  };
}

/**
 * Pure, deterministic builder for the protagonist's Rex + Vapor MacBook scene
 * during the Singularity narrative.
 */
export function buildSingularityRexScene(
  view: SingularityView,
  elapsedSec: number,
): EvaluatedScene {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const cfg = ERA_CONFIGS[view.eraIndex];
  const cursorVisible = Math.floor(safeElapsed * 2) % 2 === 0;

  // Monotonically increasing swap epoch driven by elapsed time & era drain rate
  const swapEpoch =
    1 + Math.floor((safeElapsed * cfg.drainRatePerSec) / 95) + view.beatIndex * 2;

  const usageBars = buildUsageBars(cfg, view.eraIndex, safeElapsed);
  const tabs = buildTabs(cfg, view.beatIndex, view.beatProgress);

  const pane0 = buildClaudePrimaryPane(
    view,
    cfg,
    safeElapsed,
    swapEpoch,
    cursorVisible,
  );
  const pane1 = buildCodexPane(view, cfg, safeElapsed, swapEpoch);
  const pane2 = buildAgyPane(view, cfg, safeElapsed);
  // Alternate Pane 3 between Vapor Pool TUI and a second Claude worker pane
  const pane3 =
    view.beatIndex % 3 === 2
      ? buildClaudeWorkerPane(view, cfg, swapEpoch, cursorVisible)
      : buildVaporPoolPane(view, cfg, safeElapsed, swapEpoch, usageBars);

  const menubarOpen = view.beatProgress < 0.34;
  const menubar = menubarOpen
    ? buildMenubarPopover(view, cfg, safeElapsed, swapEpoch, usageBars)
    : undefined;

  const durationMs = view.totalBeats * 14_000;
  const timeMs = Math.round(view.overallProgress * durationMs);

  // Quantize bar animation ticks at 12 Hz for smooth yet cache-friendly uploads
  const animTick = Math.floor(safeElapsed * 12);
  const revisionKey = [
    "singularity-rex",
    view.beatIndex,
    view.typedPrompt.length,
    menubarOpen ? 1 : 0,
    menubar?.sendPressed ? 1 : 0,
    cursorVisible ? 1 : 0,
    Math.floor(view.beatProgress * 20),
    animTick,
  ].join(":");

  return {
    scenarioId: "singularity-rex",
    timeMs,
    durationMs,
    progress: view.overallProgress,
    phaseLabel: `${cfg.branch} · ${view.beat.telemetry.agents} agents`,
    hostLabel: `rex · ${cfg.repo}`,
    layout: "grid-2x2",
    tabs,
    panes: [pane0, pane1, pane2, pane3],
    menubar,
    menubarUsageBars: usageBars,
    menubarPoolBadge: cfg.poolBadge,
    revisionKey,
  };
}
