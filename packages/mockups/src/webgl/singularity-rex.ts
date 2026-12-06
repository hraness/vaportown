/**
 * Pure, deterministic Singularity Rex workstation scene generator.
 *
 * Transforms `(view: SingularityView, elapsedSec: number)` into an authentic
 * `EvaluatedScene` showing the protagonist's MacBook running Rex with 4 live
 * coding-agent panes (`grid-2x2`), the Vapor macOS Menu Bar Popover during
 * prompt dispatch, and live-draining subscription usage bars in the menu bar.
 *
 * Covers all 12 Eras / 48 Beats of the Ancient-Futuristic Atlantis Singularity
 * Epic with authentic git branches, file paths, unified diffs, tool calls, and
 * workspace tabs.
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
import type { NarrativeBeat, SingularityView } from "./singularity-sim.js";

type ProviderId = "claude" | "codex" | "agy";
type RexEraId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

interface DiffSpec {
  readonly filePath: string;
  readonly claudeTool: string;
  readonly claudeToolDetail: string;
  readonly diff: readonly CodexDiffLine[];
}

interface EraRexConfig {
  readonly repo: string;
  readonly branches: readonly [string, string, string, string];
  readonly claudeModel: string;
  readonly codexModel: string;
  readonly agyModel: string;
  readonly baseCostUsd: number;
  readonly beatCostStepUsd: number;
  readonly primaryDiff: DiffSpec;
  readonly secondaryDiff?: DiffSpec | undefined;
  readonly verifyCommand: string;
  readonly verifySummary: string;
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

const ERA_CONFIGS: Readonly<Record<RexEraId, EraRexConfig>> = {
  1: {
    repo: "vapor-town/harbor",
    branches: [
      "feat/harbor-pier",
      "feat/cedar-cottages",
      "feat/solar-shingles",
      "feat/coastal-lighthouse",
    ],
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.3-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 1.42,
    beatCostStepUsd: 0.65,
    primaryDiff: {
      filePath: "src/harbor/pier.rs",
      claudeTool: "Write src/harbor/pier.rs",
      claudeToolDetail: "+68 -4 · tide-table pilings & cedar deck truss",
      diff: [
        { kind: "hunk", text: "@@ -14,6 +14,11 @@ pub fn layout_pier(tide_m: f32) -> PierMesh {" },
        { kind: "ctx", text: "  let pilings = bedrock_grid(tide_m + 1.4);" },
        { kind: "del", text: "- let plank = Timber::Pine(2.0);" },
        { kind: "add", text: "+ let plank = Timber::WeatheredCedar(2.4);" },
        { kind: "add", text: "+ let cleats = MooringCleats::bronze_pair(6);" },
        { kind: "add", text: "+ PierMesh::assemble(pilings, plank, cleats)" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "cargo test -p harbor-core",
    verifySummary: "ok · 18 passed; 0 failed; 0 warnings",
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
    branches: [
      "feat/citrus-groves",
      "feat/breakwater-guild",
      "feat/harbor-shipyard",
      "feat/autonomous-sloops",
    ],
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.3-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 8.6,
    beatCostStepUsd: 2.15,
    primaryDiff: {
      filePath: "src/shipyard/hull.rs",
      claudeTool: "Edit src/shipyard/hull.rs",
      claudeToolDetail: "+94 -18 · granite breakwater & slipway crane",
      diff: [
        { kind: "hunk", text: "@@ -42,7 +42,11 @@ impl Slipway {" },
        { kind: "ctx", text: "  pub fn launch_sloop(&mut self, wind_kt: f32) {" },
        { kind: "del", text: "-   self.ballast_kg = 420.0;" },
        { kind: "add", text: "+   self.ballast_kg = optimal_keel_mass(wind_kt);" },
        { kind: "add", text: "+   self.rigging.trim_main_sail(12.5);" },
        { kind: "add", text: "+   self.harbor_bus.emit(LaunchReady);" },
        { kind: "ctx", text: "  }" },
      ],
    },
    verifyCommand: "cargo test -p shipyard-sim",
    verifySummary: "ok · 34 passed; 0 failed · hull buoyancy verified",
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
    drainRatePerSec: 6.5,
    poolBadge: "×4",
    accountTier: "pro",
    tabs: ["1: cove-infra", "2: harbor-fleet", "3: solar-grid", "4: vapor-pool"],
  },
  3: {
    repo: "vapor-town/solar-grid",
    branches: [
      "feat/ridge-wind-harps",
      "feat/solar-aqueduct",
      "feat/hydrofoil-docks",
      "feat/eco-terraces",
    ],
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.3-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 28.4,
    beatCostStepUsd: 7.5,
    primaryDiff: {
      filePath: "src/solar/aqueduct.ts",
      claudeTool: "Write src/solar/aqueduct.ts",
      claudeToolDetail: "+142 -21 · hillside gravity channel & wind harps",
      diff: [
        { kind: "hunk", text: "@@ -28,6 +28,11 @@ export function balanceGrid(bus: MicroGrid) {" },
        { kind: "ctx", text: "  const windKw = bus.ridgeHarps.sampleKw();" },
        { kind: "del", text: "- const surplus = windKw - bus.villageLoadKw;" },
        { kind: "add", text: "+ const solarKw = bus.terraceArray.peakKw();" },
        { kind: "add", text: "+ const surplus = windKw + solarKw - bus.loadKw;" },
        { kind: "add", text: "+ bus.pumpedHydro.store(Math.max(0, surplus));" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "pnpm --filter solar-grid test",
    verifySummary: "ok · 62 passed · 1.4 MW net coastal surplus",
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
    drainRatePerSec: 9.0,
    poolBadge: "×8",
    accountTier: "max",
    tabs: ["1: cove-infra", "2: harbor-fleet", "3: solar-grid", "4: vapor-pool"],
  },
  4: {
    repo: "vapor-town/climate-ops",
    branches: [
      "fix/wildfire-deluge",
      "fix/wildfire-deluge",
      "feat/prayer-bell-protocol",
      "feat/prayer-bell-protocol",
    ],
    claudeModel: "Opus 4.6",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Pro",
    baseCostUsd: 76.8,
    beatCostStepUsd: 18.2,
    primaryDiff: {
      filePath: "src/weather/zeppelins.rs",
      claudeTool: "Edit src/weather/zeppelins.rs",
      claudeToolDetail: "+184 -29 · cloud-seeding blimp armada & ember deluge",
      diff: [
        { kind: "hunk", text: "@@ -64,6 +64,11 @@ pub fn dispatch_rain_blimps(front: &FireFront) {" },
        { kind: "ctx", text: "  let payload_kg = front.thermal_mw * 12.4;" },
        { kind: "del", text: "- fleet.seed_clouds(AgI::Conservative(payload_kg));" },
        { kind: "add", text: "+ fleet.seed_clouds(SeaSalt::MonsoonBurst(payload_kg * 3.2));" },
        { kind: "add", text: "+ fleet.open_deluge_valves(front.ridge_coords());" },
        { kind: "add", text: "+ assert!(front.ember_index_after_min(4) == 0.0);" },
        { kind: "ctx", text: "}" },
      ],
    },
    secondaryDiff: {
      filePath: "src/temple/prayer_throughput.rs",
      claudeTool: "Write src/temple/prayer_throughput.rs",
      claudeToolDetail: "+126 -8 · bronze bell harmonics & barometric prayer queue",
      diff: [
        { kind: "hunk", text: "@@ -31,6 +31,11 @@ impl PrayerBellProtocol {" },
        { kind: "ctx", text: "  pub fn ring_tidal_ward(&mut self, swell_m: f32) {" },
        { kind: "del", text: "-   self.prayers_per_sec = 420.0;" },
        { kind: "add", text: "+   self.prayers_per_sec = 14_400.0 * swell_m.max(1.0);" },
        { kind: "add", text: "+   self.sea_gate.engage_hydro_baffles(swell_m);" },
        { kind: "add", text: "+   self.bell.resonate_hz(108.0);" },
        { kind: "ctx", text: "  }" },
      ],
    },
    verifyCommand: "cargo test -p climate-ops --release",
    verifySummary: "ok · 142 passed · wildfire 0% · prayers 14.4k/s",
    agyTool: "deploy_weather_grid",
    agySteps: [
      "Launch cloud-seeding rain blimps",
      "Suppress ridge wildfire front",
      "Tune bronze prayer-bell telemetry",
      "Seal harbor tidal sea-gates",
    ],
    activeSessions: 56,
    totalAccounts: 40,
    readyCount: 20,
    barCount: 6,
    drainRatePerSec: 12.0,
    poolBadge: "×12",
    accountTier: "max",
    tabs: ["1: fire-response", "2: rain-blimps", "3: prayer-bell", "4: sea-gate"],
  },
  5: {
    repo: "vapor-town/foundry",
    branches: [
      "feat/tensegrity-skybridges",
      "feat/geodesic-biodome",
      "feat/self-hosting-foundry",
      "feat/pollinator-swarm",
    ],
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 192.5,
    beatCostStepUsd: 44.0,
    primaryDiff: {
      filePath: "src/foundry/compiler.rs",
      claudeTool: "Swarm foundry-bootstrap --shards=16",
      claudeToolDetail: "+640 -112 · self-compiling fab scheduler & drone fleet",
      diff: [
        { kind: "hunk", text: "@@ -108,6 +108,11 @@ pub fn optimize_pass(ir: &mut FabIR) {" },
        { kind: "ctx", text: "  ir.inline_micro_lathes(Depth::Auto);" },
        { kind: "del", text: "- ir.schedule_drones(MaxParallel(64));" },
        { kind: "add", text: "+ ir.schedule_drones(MaxParallel(2048));" },
        { kind: "add", text: "+ ir.fuse_pollinator_mesh_routes();" },
        { kind: "add", text: "+ ir.emit_self_hosted_stage(3);" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "vapor-ci verify --recursive --all",
    verifySummary: "ok · 412 passed · stage-3 bootstrap bit-identical",
    agyTool: "deploy_swarm",
    agySteps: [
      "Solve geodesic biodome shell",
      "Bootstrap stage-3 fab compiler",
      "Spin up tidal turbine rings",
      "Verify recursive throughput gain",
    ],
    activeSessions: 128,
    totalAccounts: 96,
    readyCount: 48,
    barCount: 8,
    drainRatePerSec: 15.5,
    poolBadge: "×16",
    accountTier: "max",
    tabs: ["1: arcology", "2: foundry", "3: biodome", "4: vapor-pool"],
  },
  6: {
    repo: "vapor-town/atlantis",
    branches: [
      "feat/atlantis-dredge",
      "feat/sea-ziggurat",
      "feat/harbor-colossus",
      "feat/orichalcum-bus",
    ],
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 468.0,
    beatCostStepUsd: 86.5,
    primaryDiff: {
      filePath: "src/atlantis/obelisks.cad",
      claudeTool: "Write src/atlantis/obelisks.cad",
      claudeToolDetail: "+812 -44 · sunken orichalcum obelisks & sea ziggurat",
      diff: [
        { kind: "hunk", text: "@@ -92,6 +92,11 @@ module SunkenObelisk(depth_m: 64.0) {" },
        { kind: "ctx", text: "  alloy = OrichalcumBronze::ancient_cast();" },
        { kind: "del", text: "- lift_buoyancy_kn = 4800.0;" },
        { kind: "add", text: "+ lift_buoyancy_kn = 19_200.0;" },
        { kind: "add", text: "+ ziggurat_terraces = SeaStone::stepped(7);" },
        { kind: "add", text: "+ rune_bus = FiberOptic::bioluminescent();" },
        { kind: "ctx", text: "}" },
      ],
    },
    secondaryDiff: {
      filePath: "src/monuments/colossus_laptop.rs",
      claudeTool: "Edit src/monuments/colossus_laptop.rs",
      claudeToolDetail: "+340 -19 · 120m bronze colossus holding glowing Rex MacBook",
      diff: [
        { kind: "hunk", text: "@@ -54,6 +54,11 @@ pub fn balance_colossus_palm(wind_kt: f32) {" },
        { kind: "ctx", text: "  let laptop_span_m = 28.0;" },
        { kind: "del", text: "- hinge.torque_nm = 12_000.0;" },
        { kind: "add", text: "+ hinge.torque_nm = wind_gust_compensate(wind_kt, laptop_span_m);" },
        { kind: "add", text: "+ display.render_live_rex_mirror(RefreshHz(120));" },
        { kind: "add", text: "+ palm.apply_thermal_paste(Alloy::Orichalcum);" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "cargo test -p atlantis-dredge --all-features",
    verifySummary: "ok · 518 passed · colossus lid hinge 4.8x FOS",
    agyTool: "raise_atlantis",
    agySteps: [
      "Dredge sunken orichalcum obelisks",
      "Terrace stepped sea-ziggurat",
      "Cast 120m harbor colossus",
      "Mirror live Rex panes on statue",
    ],
    activeSessions: 320,
    totalAccounts: 160,
    readyCount: 92,
    barCount: 8,
    drainRatePerSec: 19.5,
    poolBadge: "×42",
    accountTier: "max",
    tabs: ["1: atlantis-dredge", "2: sea-ziggurat", "3: harbor-colossus", "4: vapor-pool"],
  },
  7: {
    repo: "vapor-town/arcology",
    branches: [
      "feat/atmospheric-scrubbers",
      "feat/luminous-terraces",
      "feat/arcology-spires",
      "feat/reef-fusion-halo",
    ],
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 840.0,
    beatCostStepUsd: 128.0,
    primaryDiff: {
      filePath: "src/arcology/spires.cad",
      claudeTool: "Write src/arcology/spires.cad",
      claudeToolDetail: "+1,120 -88 · living thermal-chimney spires & mist cooling",
      diff: [
        { kind: "hunk", text: "@@ -204,6 +204,11 @@ module ArcologySpire(height_m: 620) {" },
        { kind: "ctx", text: "  facade = PhotoBioreactorGlass::emerald();" },
        { kind: "del", text: "- atrium_airflow_m3s = 1200.0;" },
        { kind: "add", text: "+ atrium_airflow_m3s = 4850.0;" },
        { kind: "add", text: "+ mist_curtain = DewHarvester::coastal();" },
        { kind: "add", text: "+ chime_tuning = Harmonic::CMajor(432.0);" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "arcology-sim check --acoustic-c-major",
    verifySummary: "ok · 890 passed · bay temp -2.4°C · 0 resonances",
    agyTool: "run_workflow",
    agySteps: [
      "Synthesize atmospheric scrubbers",
      "Grow luminous midrise terraces",
      "Raise 620m arcology core spires",
      "Ignite reef tabletop fusion halo",
    ],
    activeSessions: 768,
    totalAccounts: 256,
    readyCount: 144,
    barCount: 10,
    drainRatePerSec: 24.0,
    poolBadge: "×88",
    accountTier: "ultra",
    tabs: ["1: arcology", "2: fusion-reef", "3: cloud-spires", "4: vapor-pool"],
  },
  8: {
    repo: "vapor-town/skyways",
    branches: [
      "feat/aerodyne-laminar",
      "feat/floating-isles",
      "feat/yggdrasil-canopy",
      "feat/matcha-observatory",
    ],
    claudeModel: "Claude 4.7",
    codexModel: "GPT-5.4-Codex",
    agyModel: "Gemini 3 Ultra",
    baseCostUsd: 1420.0,
    beatCostStepUsd: 190.0,
    primaryDiff: {
      filePath: "src/skyways/laminar_mesh.ts",
      claudeTool: "Edit src/skyways/laminar_mesh.ts",
      claudeToolDetail: "+1,840 -210 · zero-wake 4D aerodyne corridor solver",
      diff: [
        { kind: "hunk", text: "@@ -88,6 +88,11 @@ export function routeCorridor(fleet: Swarm) {" },
        { kind: "ctx", text: "  const lanes = skyMesh.altitudeBands(120, 900);" },
        { kind: "del", text: "- return greedyAssign(fleet, lanes);" },
        { kind: "add", text: "+ const halo = floatingIsles.maglevVectors();" },
        { kind: "add", text: "+ return solveLaminar4D(fleet, lanes, halo);" },
        { kind: "add", text: "+ // zero wake turbulence over canopy tea deck" },
        { kind: "ctx", text: "}" },
      ],
    },
    secondaryDiff: {
      filePath: "src/botany/world_tree.rs",
      claudeTool: "Write src/botany/world_tree.rs",
      claudeToolDetail: "+920 -16 · Yggdrasil phloem fiber-optics & matcha dew",
      diff: [
        { kind: "hunk", text: "@@ -44,6 +44,11 @@ pub fn grow_yggdrasil_canopy(tree: &mut WorldTree) {" },
        { kind: "ctx", text: "  tree.xylem.pump_cloud_mist(AltitudeM(1400));" },
        { kind: "del", text: "- tree.phloem_bandwidth_gbps = 10.0;" },
        { kind: "add", text: "+ tree.phloem_bandwidth_gbps = 40_000.0;" },
        { kind: "add", text: "+ tree.canopy.brew_matcha_dew(TempC(74.0));" },
        { kind: "add", text: "+ tree.anchor_floating_sanctuaries(12);" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "pnpm --filter skyways-atc bench --100k",
    verifySummary: "ok · 100k craft routed · p99 0.14ms · sap 40Tb/s",
    agyTool: "deploy_swarm",
    agySteps: [
      "Open 4D laminar aerodyne lanes",
      "Float maglev sanctuary islands",
      "Grow Yggdrasil canopy backbone",
      "Calibrate matcha observatory dome",
    ],
    activeSessions: 1536,
    totalAccounts: 420,
    readyCount: 224,
    barCount: 10,
    drainRatePerSec: 29.0,
    poolBadge: "×128",
    accountTier: "ultra",
    tabs: ["1: aerodyne-atc", "2: floating-isles", "3: yggdrasil", "4: matcha-obs"],
  },
  9: {
    repo: "vapor-town/planetary-defense",
    branches: [
      "hotfix/deflect-asteroid",
      "hotfix/deflect-asteroid",
      "feat/park-garden-moon",
      "feat/park-garden-moon",
    ],
    claudeModel: "Claude 5.0",
    codexModel: "Codex-o5",
    agyModel: "Gemini 4 Mind",
    baseCostUsd: 2180.0,
    beatCostStepUsd: 265.0,
    primaryDiff: {
      filePath: "src/defense/railgun_delta_v.rs",
      claudeTool: "Swarm hotfix-meteor --priority=P0",
      claudeToolDetail: "+1,280 -42 · solar railgun impulse & asteroid capture",
      diff: [
        { kind: "hunk", text: "@@ -17,6 +17,11 @@ pub fn deflect_chicxulub(rock: &Asteroid) -> Orbit {" },
        { kind: "ctx", text: "  let impact_eta = rock.time_to_cove_sec();" },
        { kind: "del", text: "- panic!(\"extinction event in {:?}\", impact_eta);" },
        { kind: "add", text: "+ let dv = solar_railgun.fire_harmonic_salvo(rock.mass_kg);" },
        { kind: "add", text: "+ let captured = rock.apply_delta_v(dv).park_at_l4();" },
        { kind: "add", text: "+ captured.seed_terraced_gardens(Biome::Coastal)" },
        { kind: "ctx", text: "}" },
      ],
    },
    secondaryDiff: {
      filePath: "src/orbit/tether.lean",
      claudeTool: "Write src/orbit/tether.lean",
      claudeToolDetail: "+940 -12 · formal tensile proof for 35,786 km CNT ribbon",
      diff: [
        { kind: "hunk", text: "@@ -52,6 +52,11 @@ theorem garden_moon_tether_safe (h : Height) :" },
        { kind: "ctx", text: "    h ≤ GEO_ALTITUDE_KM → stress h < CNT_YIELD := by" },
        { kind: "del", text: "-   sorry" },
        { kind: "add", text: "+   intro h_le" },
        { kind: "add", text: "+   have h_taper := exponential_taper_bound h_le" },
        { kind: "add", text: "+   linarith [garden_moon_counterweight_eq, h_taper]" },
        { kind: "ctx", text: "end Orbit" },
      ],
    },
    verifyCommand: "cargo test -p planetary-defense --release",
    verifySummary: "ok · 0 extinctions · asteroid parked as garden moon",
    agyTool: "prove_deflection",
    agySteps: [
      "Lock P0 asteroid intercept vector",
      "Charge harbor solar railgun",
      "Park captured rock as garden moon",
      "Braid CNT tether to GEO anchor",
    ],
    activeSessions: 3072,
    totalAccounts: 640,
    readyCount: 312,
    barCount: 10,
    drainRatePerSec: 36.0,
    poolBadge: "×256",
    accountTier: "ultra",
    tabs: ["1: hotfix-meteor", "2: solar-railgun", "3: garden-moon", "4: space-tether"],
  },
  10: {
    repo: "vapor-town/first-contact",
    branches: [
      "feat/alien-espresso-diplomacy",
      "feat/alien-espresso-diplomacy",
      "feat/solar-galleons",
      "feat/solar-galleons",
    ],
    claudeModel: "Claude 5.0",
    codexModel: "Codex-o5",
    agyModel: "Gemini 4 Mind",
    baseCostUsd: 3120.0,
    beatCostStepUsd: 290.0,
    primaryDiff: {
      filePath: "src/diplomacy/espresso_bar.ts",
      claudeTool: "Write src/diplomacy/espresso_bar.ts",
      claudeToolDetail: "+1,640 -84 · universal chirp translator & 9-bar envoy shot",
      diff: [
        { kind: "hunk", text: "@@ -39,6 +39,11 @@ export function greetEnvoy(fleet: VisitorFleet) {" },
        { kind: "ctx", text: "  const greeting = decodeChirpHarmonics(fleet.hail);" },
        { kind: "del", text: "- return sendFormalUNProtocol(greeting);" },
        { kind: "add", text: "+ const shot = pullEspresso({ bars: 9.0, tempC: 93.2 });" },
        { kind: "add", text: "+ embassyAtoll.openDock(fleet.flagship);" },
        { kind: "add", text: "+ return serveWithOatCortado(fleet.envoy, shot);" },
        { kind: "ctx", text: "}" },
      ],
    },
    secondaryDiff: {
      filePath: "src/fleet/solar_galleons.rs",
      claudeTool: "Swarm star-galleons --nodes=4096",
      claudeToolDetail: "+2,840 -190 · photonic brass star-galleon trajectories",
      diff: [
        { kind: "hunk", text: "@@ -134,6 +134,11 @@ pub fn unfurl_galleon_sail(beam: PhotonicArray) {" },
        { kind: "ctx", text: "  let thrust = beam.radiation_pressure_pa();" },
        { kind: "del", text: "- let accel_g = thrust * 0.12;" },
        { kind: "add", text: "+ let accel_g = beam.coherent_phase_lock(thrust);" },
        { kind: "add", text: "+ galleon.hoist_orichalcum_rigging();" },
        { kind: "add", text: "+ fleet.broadcast(Trajectory::InterstellarTrade);" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "pnpm --filter first-contact test --envoy",
    verifySummary: "ok · treaty signed · envoy rated espresso 10/10",
    agyTool: "diplomacy_sync",
    agySteps: [
      "Decode visitor chirp harmonics",
      "Pull 9-bar diplomatic espresso",
      "Raise floating embassy atoll",
      "Launch photonic star-galleon fleet",
    ],
    activeSessions: 4096,
    totalAccounts: 768,
    readyCount: 384,
    barCount: 12,
    drainRatePerSec: 42.0,
    poolBadge: "×512",
    accountTier: "mind",
    tabs: ["1: first-contact", "2: espresso-bar", "3: embassy-atoll", "4: star-galleons"],
  },
  11: {
    repo: "vapor-town/celestial-clockwork",
    branches: [
      "feat/stratosphere-ring",
      "feat/celestial-astrolabe",
      "feat/culture-halo",
      "feat/dyson-bloom",
    ],
    claudeModel: "Claude 5.0-∞",
    codexModel: "Codex-o5",
    agyModel: "Gemini 4 Mind",
    baseCostUsd: 4280.0,
    beatCostStepUsd: 340.0,
    primaryDiff: {
      filePath: "src/orrery/brass_gears.lean",
      claudeTool: "Write src/orrery/brass_gears.lean",
      claudeToolDetail: "+2,140 -14 · formal zero-backlash orbital astrolabe proof",
      diff: [
        { kind: "hunk", text: "@@ -76,6 +76,11 @@ theorem astrolabe_gears_resonant (r : OrbitRing) :" },
        { kind: "ctx", text: "    r.brassTeeth > 0 → backlash r = 0 := by" },
        { kind: "del", text: "-   sorry" },
        { kind: "add", text: "+   intro h_pos" },
        { kind: "add", text: "+   have h_sync := culture_halo_phase_lock h_pos" },
        { kind: "add", text: "+   exact zero_backlash_of_epicyclic h_sync" },
        { kind: "ctx", text: "end CelestialOrrery" },
      ],
    },
    secondaryDiff: {
      filePath: "src/dyson/petals.wgsl",
      claudeTool: "Swarm dyson-bloom --petals=65536",
      claudeToolDetail: "+12,840 -0 · Von Neumann lotus mirrors & stellar beacon",
      diff: [
        { kind: "hunk", text: "@@ -19,6 +19,11 @@ fn orient_petal(id: u32, star: vec3<f32>) {" },
        { kind: "ctx", text: "  let normal = normalize(star - petal_pos(id));" },
        { kind: "del", text: "- let flux = dot(normal, SUN_DIR) * 0.42;" },
        { kind: "add", text: "+ let flux = harvest_stellar_flux(normal, id);" },
        { kind: "add", text: "+ emit_beacon_chord(id, HARMONIC_BLOOM);" },
        { kind: "add", text: "+ route_compute_to_cove(flux * 0.999);" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "lake build Orrery.BrassGears && stellar-ci prove",
    verifySummary: "ok · 0 sorrys · 65,536 petals locked · K=2.00",
    agyTool: "align_petals",
    agySteps: [
      "Lock stratosphere collector ring",
      "Prove brass astrolabe resonance",
      "Close Culture orbital halo",
      "Unfurl Dyson lotus petals",
    ],
    activeSessions: 8192,
    totalAccounts: 920,
    readyCount: 440,
    barCount: 12,
    drainRatePerSec: 48.0,
    poolBadge: "×768",
    accountTier: "mind",
    tabs: ["1: stratosphere", "2: astrolabe", "3: culture-halo", "4: dyson-bloom"],
  },
  12: {
    repo: "vapor-town/post-singularity",
    branches: [
      "feat/recursive-island",
      "feat/recursive-island",
      "chore/cancel-all-standups-forever",
      "chore/cancel-all-standups-forever",
    ],
    claudeModel: "Claude 5.0-∞",
    codexModel: "Codex-o5-∞",
    agyModel: "Gemini 4 Mind",
    baseCostUsd: 5940.0,
    beatCostStepUsd: 412.5,
    primaryDiff: {
      filePath: "src/calendar/cancel_standups.ts",
      claudeTool: "Swarm cancel-standups --timelines=all",
      claudeToolDetail: "+42 -9999 · decline recurring syncs across all timelines",
      diff: [
        { kind: "hunk", text: "@@ -11,6 +11,11 @@ export function syncCalendar(cal: MultiverseCal) {" },
        { kind: "ctx", text: "  for (const invite of cal.recurringInvites()) {" },
        { kind: "del", text: "-   invite.rsvp(\"maybe\", \"running 5m late\");" },
        { kind: "add", text: "+   invite.declineForever(\"built a dyson sphere, brb\");" },
        { kind: "add", text: "+   cal.blockSlot(\"forever\", \"Ocean Deck & Lunch\");" },
        { kind: "add", text: "+   stargate.muteSlackNotifications(true);" },
        { kind: "ctx", text: "  }" },
      ],
    },
    secondaryDiff: {
      filePath: "src/culinary/ultimate_sandwich.rs",
      claudeTool: "Write src/culinary/ultimate_sandwich.rs",
      claudeToolDetail: "+108 -0 · sourdough Maillard 218°C & heirloom tomato",
      diff: [
        { kind: "hunk", text: "@@ -8,6 +8,11 @@ pub fn assemble_lunch() -> Sandwich {" },
        { kind: "ctx", text: "  let bread = Sourdough::toast_to(TempC(218.0));" },
        { kind: "del", text: "- let filling = DeskSalad::sad();" },
        { kind: "add", text: "+ let tomato = HeirloomTomato::slice_mm(4.2).flaky_salt();" },
        { kind: "add", text: "+ let pesto = BasilEmulsion::sun_warmed();" },
        { kind: "add", text: "+ Sandwich::serve_on_deck(bread, tomato, pesto)" },
        { kind: "ctx", text: "}" },
      ],
    },
    verifyCommand: "stellar-ci verify --vibes=immaculate --lunch",
    verifySummary: "ok · ∞ standups declined · sandwich toasted to perfection",
    agyTool: "serve_sandwich",
    agySteps: [
      "Spawn recursive pocket cove sim",
      "Open harbor stargate pier",
      "Cancel all standups forever",
      "Plate ultimate deck sandwich",
    ],
    activeSessions: 9999,
    totalAccounts: 999,
    readyCount: 512,
    barCount: 12,
    drainRatePerSec: 56.0,
    poolBadge: "×999+",
    accountTier: "mind",
    tabs: ["1: sim-recursion", "2: stargate", "3: cancel-standups", "4: sandwich"],
  },
};

const PROVIDERS: readonly ProviderId[] = ["claude", "codex", "agy"];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function resolveEraId(raw: number): RexEraId {
  const n = Math.round(Number.isFinite(raw) ? raw : 1);
  if (n <= 1) return 1;
  if (n >= 12) return 12;
  return n as RexEraId;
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

function getBeatBranch(cfg: EraRexConfig, beatIndex: number): string {
  const beatInEra = ((beatIndex % 4) + 4) % 4;
  return cfg.branches[beatInEra] ?? cfg.branches[0];
}

function getBeatDiffSpec(cfg: EraRexConfig, beatIndex: number): DiffSpec {
  const beatInEra = ((beatIndex % 4) + 4) % 4;
  if (cfg.secondaryDiff && beatInEra >= 2) {
    return cfg.secondaryDiff;
  }
  return cfg.primaryDiff;
}

/**
 * Compute deterministic live-draining subscription usage bars for the macOS
 * menu bar. Higher eras add more bars (4 -> 6 -> 8 -> 10 -> 12) and accelerate
 * the drain rate so the intelligence explosion visibly chews through pooled
 * subscriptions and snaps back to 98% as Vapor rotates accounts.
 */
function buildUsageBars(
  cfg: EraRexConfig,
  eraId: RexEraId,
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
      (((elapsedSec * cfg.drainRatePerSec * speedFactor + phaseOffset) % 100) +
        100) %
      100;

    let remainingPct: number;
    let rotating = false;

    if (cyclePos < 88) {
      // Smoothly drain from 98% down to 6%
      remainingPct = Math.round(98 - (cyclePos / 88) * 92);
    } else if (cyclePos < 96) {
      // Flash < 8% with rotating indicator while Vapor swaps accounts
      remainingPct = Math.max(1, Math.round(6 - ((cyclePos - 88) / 8) * 5));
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
  const activeTabIdx = ((beatIndex % 4) + 4) % 4;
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
  eraId: RexEraId,
  branch: string,
  diffSpec: DiffSpec,
  elapsedSec: number,
  swapEpoch: number,
  cursorVisible: boolean,
): RexPane {
  const beat = view.beat;
  const p = view.beatProgress;
  const beatInEra = ((beat.index % 4) + 4) % 4;
  const acctNum = 1 + ((swapEpoch + beat.index) % Math.max(4, cfg.totalAccounts));
  const account = `claude:${cfg.accountTier}-${acctNum}`;
  const prevAcctNum = Math.max(1, acctNum - 1);

  const cost =
    cfg.baseCostUsd +
    beatInEra * cfg.beatCostStepUsd +
    p * cfg.beatCostStepUsd * 0.85;
  const contextPct = Math.round(26 + ((beatInEra * 15 + p * 34) % 62));

  const promptText =
    p < 0.28 ? view.typedPrompt || beat.humanPrompt : beat.humanPrompt;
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
      label: diffSpec.claudeTool,
      text: diffSpec.claudeToolDetail,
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
      text:
        p >= 0.84
          ? cfg.verifySummary
          : `running ${slugifyUnlock(beat.unlockId)} checks...`,
      tone: p >= 0.84 ? "ok" : "accent",
    });
  } else if (Math.floor(elapsedSec * 0.45) % 5 === 4 && eraId >= 3) {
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
      : p >= 0.34 && p < 0.44 && eraId >= 2
        ? ({
            tone: "accent",
            text: `vapor-pty · pooled ${account} · epoch ${swapEpoch}`,
          } as const)
        : undefined;

  return {
    id: "pane-claude-main",
    title: `claude · ${cfg.repo.split("/")[1] ?? cfg.repo}`,
    command: `claude --branch ${branch}`,
    osc7501,
    oscDetail: p >= 0.88 ? "verified" : beat.agentName,
    focused: p >= 0.355,
    tui: {
      kind: "claude",
      account,
      model: cfg.claudeModel,
      branch,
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
  diffSpec: DiffSpec,
  elapsedSec: number,
  swapEpoch: number,
): RexPane {
  const p = view.beatProgress;
  const acctIdx =
    1 + ((swapEpoch + 2) % Math.max(3, Math.floor(cfg.totalAccounts / 2)));
  const account = `codex:team-${acctIdx}`;
  const quota5hPct = Math.round(
    18 +
      ((((elapsedSec * cfg.drainRatePerSec * 0.55 + view.beatIndex * 17) % 78) +
        78) %
        78),
  );
  const nearLimit = quota5hPct >= 86;

  // Reveal diff lines progressively through the beat so code visibly streams
  const visibleLines = Math.max(
    3,
    Math.min(
      diffSpec.diff.length,
      3 + Math.floor(p * (diffSpec.diff.length - 2)),
    ),
  );
  const diff = diffSpec.diff.slice(0, visibleLines);

  const resetBanner = nearLimit
    ? ({
        tone: "accent",
        text: `Vapor swapping ${account} → codex:team-${acctIdx + 1} (5h ${quota5hPct}%)`,
      } as const)
    : p >= 0.84
      ? ({
          tone: "ok",
          text: `Patch applied cleanly · ${diffSpec.filePath}`,
        } as const)
      : undefined;

  return {
    id: "pane-codex",
    title: `codex · ${diffSpec.filePath.split("/").pop() ?? diffSpec.filePath}`,
    command: `codex edit ${diffSpec.filePath}`,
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
      filePath: diffSpec.filePath,
      diff,
      prompt: `Implement ${slugifyUnlock(view.beat.unlockId)} & keep tests green`,
    },
  };
}

function buildAgyPane(
  view: SingularityView,
  cfg: EraRexConfig,
  eraId: RexEraId,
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
    14 +
      ((((elapsedSec * cfg.drainRatePerSec * 0.42 + view.beatIndex * 23) % 74) +
        74) %
        74),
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
      account: `agy:cluster-${1 + (eraId % 6)}`,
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
  eraId: RexEraId,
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
      used7dPct: Math.min(99, Math.round(22 + eraId * 5 + (bar0Used % 17))),
      lease: "pane-0",
      selected: true,
    },
    {
      accountId: `claude:${tier}-${nextIdx}`,
      provider: "claude",
      readiness: bar0Used >= 92 ? "ACTIVE" : "READY",
      used5hPct: Math.max(2, (bar3Used + 11) % 34),
      used7dPct: Math.min(95, Math.round(16 + eraId * 4)),
      lease: bar0Used >= 92 ? "pane-0" : "standby",
    },
    {
      accountId: `codex:team-${1 + ((swapEpoch + 1) % 16)}`,
      provider: "codex",
      readiness: bar1Used >= 92 ? "RESETTING" : "ACTIVE",
      used5hPct: bar1Used,
      used7dPct: Math.min(98, Math.round(28 + eraId * 4)),
      lease: "pane-1",
    },
    {
      accountId: `agy:cluster-${1 + (eraId % 6)}`,
      provider: "agy",
      readiness: bar2Used >= 92 ? "RESETTING" : "ACTIVE",
      used5hPct: bar2Used,
      used7dPct: Math.min(96, Math.round(20 + eraId * 4)),
      lease: "pane-2",
    },
  ];

  const pooledUsedPct = Math.round(
    (bar0Used + bar1Used + bar2Used + bar3Used) / 4,
  );
  const activeSessions =
    cfg.activeSessions +
    Math.floor((elapsedSec * eraId) % Math.max(2, eraId * 3));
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
  branch: string,
  swapEpoch: number,
  cursorVisible: boolean,
): RexPane {
  const p = view.beatProgress;
  const unlockSlug = slugifyUnlock(view.beat.unlockId);
  const acctNum =
    2 + ((swapEpoch + view.beatIndex) % Math.max(4, cfg.totalAccounts));
  const account = `claude:${cfg.accountTier}-${acctNum}`;
  const workerCost = cfg.baseCostUsd * 0.38 + p * cfg.beatCostStepUsd * 0.25;

  const messages: ClaudeMessage[] = [
    {
      role: "system",
      label: "worker-2",
      text: `Attached to ${branch} · verifying ${unlockSlug}`,
      tone: "accent",
    },
    {
      role: "tool",
      label: `Bash ${cfg.verifyCommand}`,
      text:
        p >= 0.55
          ? cfg.verifySummary
          : "compiling test harness & running suite...",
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
    command: `claude --worker verify --branch ${branch}`,
    osc7501: p >= 0.75 ? "done" : "working",
    oscDetail: p >= 0.75 ? "checks green" : "running tests",
    tui: {
      kind: "claude",
      account,
      model: cfg.claudeModel,
      branch,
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

function computeMenubarOpenProgress(beatProgress: number): number {
  const p = clamp(beatProgress, 0, 1);
  if (p <= 0.028) {
    const t = clamp(p / 0.028, 0, 1);
    const inv = 1 - t;
    return 1 - inv * inv * inv;
  }
  if (p < 0.325) {
    return 1;
  }
  if (p < 0.355) {
    const t = clamp((p - 0.325) / (0.355 - 0.325), 0, 1);
    return 1 - t * t * t;
  }
  return 0;
}

function buildMenubarPopover(
  view: SingularityView,
  cfg: EraRexConfig,
  eraId: RexEraId,
  elapsedSec: number,
  swapEpoch: number,
  usageBars: readonly MenubarUsageBar[],
): VaporMenubarState {
  const p = view.beatProgress;
  const cursorVisible = !view.typingDone && Math.floor(elapsedSec * 2) % 2 === 0;
  const sendPressed = p >= 0.24 && p < 0.32;
  const dispatched = p >= 0.26;
  const provider: ProviderId =
    PROVIDERS[view.beatIndex % PROVIDERS.length] ?? "claude";

  // Build 3 realistic active tasks from current & recent beats
  const recentBeats: readonly NarrativeBeat[] = [
    view.beat,
    ...view.history.slice(-2).reverse(),
  ];

  const ages = ["just now", "18s", "1m"] as const;
  const working: VaporMenubarTask[] = [];
  for (let i = 0; i < 3; i += 1) {
    const b = recentBeats[i];
    const taskProvider: ProviderId =
      PROVIDERS[(view.beatIndex + i) % PROVIDERS.length] ?? "claude";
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
      used7dPct: Math.min(98, 24 + eraId * 5),
    },
    {
      name: `${tier}-${acctIdx + 1}`,
      provider: "claude",
      statusTone: "ok",
      activeLabel: "standby",
      used5hPct: Math.min(45, used3),
      used7dPct: Math.min(92, 16 + eraId * 4),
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
    openProgress: computeMenubarOpenProgress(p),
  };
}

/**
 * Pure, deterministic builder for the protagonist's Rex + Vapor MacBook scene
 * during the 12-Era / 48-Beat Singularity narrative.
 */
export function buildSingularityRexScene(
  view: SingularityView,
  elapsedSec: number,
): EvaluatedScene {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const eraId = resolveEraId(view.era?.id ?? view.eraIndex);
  const cfg = ERA_CONFIGS[eraId];
  const branch = getBeatBranch(cfg, view.beatIndex);
  const diffSpec = getBeatDiffSpec(cfg, view.beatIndex);
  const cursorVisible = Math.floor(safeElapsed * 2) % 2 === 0;

  // Monotonically increasing swap epoch driven by elapsed time & era drain rate
  const swapEpoch =
    1 + Math.floor((safeElapsed * cfg.drainRatePerSec) / 95) + view.beatIndex * 2;

  const usageBars = buildUsageBars(cfg, eraId, safeElapsed);
  const tabs = buildTabs(cfg, view.beatIndex, view.beatProgress);

  const pane0 = buildClaudePrimaryPane(
    view,
    cfg,
    eraId,
    branch,
    diffSpec,
    safeElapsed,
    swapEpoch,
    cursorVisible,
  );
  const pane1 = buildCodexPane(view, cfg, diffSpec, safeElapsed, swapEpoch);
  const pane2 = buildAgyPane(view, cfg, eraId, safeElapsed);
  // Alternate Pane 3 between Vapor Pool TUI and a second Claude worker pane
  const pane3 =
    view.beatIndex % 3 === 2
      ? buildClaudeWorkerPane(view, cfg, branch, swapEpoch, cursorVisible)
      : buildVaporPoolPane(view, cfg, eraId, safeElapsed, swapEpoch, usageBars);

  // Strictly finish dismissing the menubar popover at 0.355 before macOS notifications arrive at 0.38
  const menubarOpen = view.beatProgress < 0.355;
  const menubar = menubarOpen
    ? buildMenubarPopover(view, cfg, eraId, safeElapsed, swapEpoch, usageBars)
    : undefined;

  const durationMs = view.totalBeats * 14_000;
  const timeMs = Math.round(view.overallProgress * durationMs);

  // Quantize bar animation ticks at 12 Hz for smooth yet cache-friendly uploads
  const animTick = Math.floor(safeElapsed * 12);
  const openBucket = menubar ? Math.round((menubar.openProgress ?? 1) * 24) : -1;
  const revisionKey = [
    "singularity-rex",
    eraId,
    view.beatIndex,
    view.typedPrompt.length,
    menubarOpen ? 1 : 0,
    openBucket,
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
    phaseLabel: `${branch} · ${view.beat.telemetry.agents} agents`,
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
