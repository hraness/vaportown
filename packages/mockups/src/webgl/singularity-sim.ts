/**
 * Pure, deterministic Singularity Narrative & Simulation Kernel.
 *
 * Drives the 10-Era, 40-Beat coastal-cabin-to-Dyson-Bloom arc alongside the
 * escalating corporate notifications dismissed from the deck.
 *
 * ZERO DOM imports, ZERO Three.js imports, ZERO Date.now() or Math.random().
 */

export const SINGULARITY_STORAGE_KEY = "vapor.singularity.v1";
export const SINGULARITY_VERSION = 1;
export const SINGULARITY_BEAT_DURATION_SEC = 14;

export type EraId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type SingularitySpeed = 1 | 2 | 4;
export type NotificationApp = "Calendar" | "Slack" | "iMessage" | "Mail" | "Alert";
export type NotificationDevice = "macbook" | "iphone";
export type NotificationPhase = "none" | "entering" | "shown" | "dismissing" | "dismissed";

export const UNLOCK_IDS = [
  "wooden_pier",
  "starter_cottages",
  "solar_shingles",
  "coastal_lighthouse",
  "citrus_groves",
  "stone_breakwater",
  "harbor_shipyard",
  "sailboats_fleet",
  "ridge_wind_harps",
  "hillside_aqueduct",
  "hydrofoil_fleet",
  "eco_towers_1",
  "vertical_farms",
  "solar_concentrator",
  "hillside_funicular",
  "tensegrity_skybridges",
  "geodesic_biodome",
  "tidal_turbine_rings",
  "autonomous_ferry_fleet",
  "agent_foundry",
  "pollinator_drones",
  "atmospheric_processors",
  "luminous_midrise",
  "arcology_spires",
  "aerodyne_lanes_1",
  "suspended_sky_park",
  "harbor_monument",
  "reef_fusion_halo",
  "floating_sanctuaries",
  "aerodyne_skyways_dense",
  "harmonic_spire_auras",
  "space_elevator",
  "stratosphere_ring",
  "ascending_star_sails",
  "photonic_skyline_glow",
  "matcha_observatory",
  "von_neumann_probes",
  "orbital_halo_ring",
  "dyson_bloom_petals",
  "interstellar_beacon",
] as const;

export type UnlockId = (typeof UNLOCK_IDS)[number];

export interface CorporateNotification {
  readonly id: string;
  readonly app: NotificationApp;
  readonly device: NotificationDevice;
  readonly sender: string;
  readonly title: string;
  readonly body: string;
  readonly timestamp: string;
  readonly dismissLabel: string;
}

export interface SingularityTelemetry {
  readonly kardashev: number;
  readonly agents: string;
  readonly flops: string;
  readonly vibes: string;
  readonly population: string;
  readonly meetingsMissed: number;
}

export interface EraDefinition {
  readonly id: EraId;
  readonly name: string;
  readonly subtitle: string;
  readonly inspiration: string;
  readonly beatRange: readonly [number, number];
  readonly accentHex: string;
}

export interface NarrativeBeat {
  readonly index: number;
  readonly eraId: EraId;
  readonly unlockId: UnlockId;
  readonly title: string;
  readonly humanPrompt: string;
  readonly agentName: string;
  readonly agentResponse: string;
  readonly wonderBanner: string | null;
  readonly notification: CorporateNotification | null;
  readonly telemetry: SingularityTelemetry;
}

export interface SingularityState {
  readonly v: number;
  readonly beatIndex: number;
  readonly beatElapsedSec: number;
  readonly paused: boolean;
  readonly speed: SingularitySpeed;
  readonly completed: boolean;
  readonly dismissedCount: number;
  readonly readOnlyFuture: boolean;
}

export interface SingularityView {
  readonly state: SingularityState;
  readonly beat: NarrativeBeat;
  readonly era: EraDefinition;
  readonly beatIndex: number;
  readonly totalBeats: number;
  readonly eraIndex: EraId;
  readonly totalEras: number;
  readonly beatProgress: number;
  readonly overallProgress: number;
  readonly typedPrompt: string;
  readonly typingDone: boolean;
  readonly agentVisible: boolean;
  readonly wonderVisible: boolean;
  readonly activeNotification: CorporateNotification | null;
  readonly notificationPhase: NotificationPhase;
  readonly notificationSlide: number;
  readonly dismissHighlight: boolean;
  readonly buildWeights: ReadonlyArray<number>;
  readonly history: ReadonlyArray<NarrativeBeat>;
  readonly revisionKey: string;
}

export const SINGULARITY_ERAS: ReadonlyArray<EraDefinition> = [
  {
    id: 1,
    name: "Coastal Settlement",
    subtitle: "Cedar planks, solar shingles, and ignoring standup.",
    inspiration: "Civilization · Coastal Homesteading",
    beatRange: [0, 3],
    accentHex: "#f0b464",
  },
  {
    id: 2,
    name: "Harbor & Craft Guilds",
    subtitle: "Stone breakwaters, shipwrights, and citrus groves.",
    inspiration: "Civilization · Factorio Early Game",
    beatRange: [4, 7],
    accentHex: "#7ec8a0",
  },
  {
    id: 3,
    name: "Terraced Timber & Sun",
    subtitle: "Wind harps, aqueducts, and sun-fed hillside towers.",
    inspiration: "Kim Stanley Robinson · Solarpunk",
    beatRange: [8, 11],
    accentHex: "#5fd3b3",
  },
  {
    id: 4,
    name: "The Geodesic Commons",
    subtitle: "Tensegrity spans, vertical farms, and ephemerization.",
    inspiration: "Buckminster Fuller · Spaceship Earth",
    beatRange: [12, 15],
    accentHex: "#62c7e8",
  },
  {
    id: 5,
    name: "Recursive Self-Improvement",
    subtitle: "The foundry writes its own compilers while you sip tea.",
    inspiration: "I.J. Good · Nick Bostrom · Factorio",
    beatRange: [16, 19],
    accentHex: "#78a6ff",
  },
  {
    id: 6,
    name: "The Arcology Skyline",
    subtitle: "Living megastructures that cool the bay and hum in C major.",
    inspiration: "Paolo Soleri · Ray Kurzweil",
    beatRange: [20, 23],
    accentHex: "#9b8cff",
  },
  {
    id: 7,
    name: "Planetary Takeoff",
    subtitle: "Aerodyne corridors, suspended parks, and tabletop fusion.",
    inspiration: "Vernor Vinge · Kurzweil Knee of the Curve",
    beatRange: [24, 27],
    accentHex: "#c985ff",
  },
  {
    id: 8,
    name: "The Orbital Tether",
    subtitle: "Carbon nanotubes braided from the harbor straight to GEO.",
    inspiration: "Kim Stanley Robinson · Arthur C. Clarke",
    beatRange: [28, 31],
    accentHex: "#f487c6",
  },
  {
    id: 9,
    name: "Vibe Drift & The Culture",
    subtitle: "Post-scarcity Minds, star sails, and zero meetings forever.",
    inspiration: "Iain M. Banks · The Culture",
    beatRange: [32, 35],
    accentHex: "#ff9b7a",
  },
  {
    id: 10,
    name: "The Dyson Bloom",
    subtitle: "Von Neumann lotus petals unfurling around the star.",
    inspiration: "Freeman Dyson · Universal Paperclips",
    beatRange: [36, 39],
    accentHex: "#ffd86b",
  },
];

export const SINGULARITY_BEATS: ReadonlyArray<NarrativeBeat> = [
  // =========================================================================
  // ERA 1: Coastal Settlement (0–3)
  // =========================================================================
  {
    index: 0,
    eraId: 1,
    unlockId: UNLOCK_IDS[0],
    title: "The Cedar Pier",
    humanPrompt: "build a little dock for boats",
    agentName: "harbor-carpenter",
    agentResponse: "Surveying tide marks. Driving pilings into bedrock and planking a weathered cedar quay.",
    wonderBanner: null,
    notification: {
      id: "notif-00",
      app: "Calendar",
      device: "macbook",
      sender: "Calendar",
      title: "10:00 AM — Daily Standup (starts in 5 min)",
      body: "Zoom link attached · 14 attendees · Organizer: Dave (PM)",
      timestamp: "9:55 AM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.72,
      agents: "1",
      flops: "42 TFLOPS",
      vibes: "Calm Tide",
      population: "12",
      meetingsMissed: 1,
    },
  },
  {
    index: 1,
    eraId: 1,
    unlockId: UNLOCK_IDS[1],
    title: "Starter Cottages",
    humanPrompt: "add a few cozy houses on the hill",
    agentName: "timber-architect",
    agentResponse: "Framing mortise-and-tenon cedar cottages with south-facing eaves and hearth chimneys.",
    wonderBanner: null,
    notification: {
      id: "notif-01",
      app: "Slack",
      device: "macbook",
      sender: "Dave (PM)",
      title: "Slack · Direct Message",
      body: "hey u joining standup? we're doing Jira grooming",
      timestamp: "10:03 AM",
      dismissLabel: "Ignore",
    },
    telemetry: {
      kardashev: 0.72,
      agents: "3",
      flops: "128 TFLOPS",
      vibes: "Pine Smoke",
      population: "48",
      meetingsMissed: 1,
    },
  },
  {
    index: 2,
    eraId: 1,
    unlockId: UNLOCK_IDS[2],
    title: "Solar Shingles",
    humanPrompt: "put solar panels on the roofs i guess",
    agentName: "grid-weaver",
    agentResponse: "Wiring micro-inverters across all cottages. Cove microgrid is net-positive with salt-battery backup.",
    wonderBanner: null,
    notification: {
      id: "notif-02",
      app: "iMessage",
      device: "iphone",
      sender: "Dave (PM)",
      title: "Dave (PM)",
      body: "client is in the Zoom, are you on wifi?",
      timestamp: "10:08 AM",
      dismissLabel: "Mute",
    },
    telemetry: {
      kardashev: 0.73,
      agents: "6",
      flops: "310 TFLOPS",
      vibes: "Sun-Warmed",
      population: "95",
      meetingsMissed: 2,
    },
  },
  {
    index: 3,
    eraId: 1,
    unlockId: UNLOCK_IDS[3],
    title: "The Point Lighthouse",
    humanPrompt: "add a cute lighthouse on the point",
    agentName: "beacon-mason",
    agentResponse: "Dressing basalt blocks on the outer point. Lens assembly calibrated for 18 nautical miles.",
    wonderBanner: "ERA WONDER · THE HEADLAND BEACON",
    notification: {
      id: "notif-03",
      app: "Mail",
      device: "macbook",
      sender: "VP Product",
      title: "Q3 Alignment Deck — Please Review Before EOD",
      body: "Added 47 slides on synergy KPIs. Need your redlines by 5pm.",
      timestamp: "10:21 AM",
      dismissLabel: "Archive",
    },
    telemetry: {
      kardashev: 0.73,
      agents: "12",
      flops: "680 TFLOPS",
      vibes: "Golden Hour",
      population: "180",
      meetingsMissed: 3,
    },
  },

  // =========================================================================
  // ERA 2: Harbor & Craft Guilds (4–7)
  // =========================================================================
  {
    index: 4,
    eraId: 2,
    unlockId: UNLOCK_IDS[4],
    title: "Terraced Citrus Groves",
    humanPrompt: "plant some lemon trees and paths",
    agentName: "agro-steward",
    agentResponse: "Contouring hillside swales and drip lines. First blossoms scenting the harbor breeze.",
    wonderBanner: null,
    notification: {
      id: "notif-04",
      app: "Slack",
      device: "iphone",
      sender: "#eng-general",
      title: "Slack · #eng-general",
      body: "@channel reminder: log your story points before 2pm!",
      timestamp: "10:42 AM",
      dismissLabel: "Clear",
    },
    telemetry: {
      kardashev: 0.74,
      agents: "24",
      flops: "1.4 PFLOPS",
      vibes: "Citrus Breeze",
      population: "340",
      meetingsMissed: 4,
    },
  },
  {
    index: 5,
    eraId: 2,
    unlockId: UNLOCK_IDS[5],
    title: "The Stone Breakwater",
    humanPrompt: "make the harbor a bit calmer",
    agentName: "marine-engineer",
    agentResponse: "Placing interlocking granite caissons and kelp-reef armor. Inner basin wave height down 84%.",
    wonderBanner: null,
    notification: {
      id: "notif-05",
      app: "Calendar",
      device: "macbook",
      sender: "Calendar",
      title: "11:30 AM — Pre-Sync for the 1:00 PM Sync",
      body: "Aligning on the agenda for the alignment meeting.",
      timestamp: "11:15 AM",
      dismissLabel: "Decline",
    },
    telemetry: {
      kardashev: 0.74,
      agents: "48",
      flops: "3.2 PFLOPS",
      vibes: "Glass Harbor",
      population: "620",
      meetingsMissed: 5,
    },
  },
  {
    index: 6,
    eraId: 2,
    unlockId: UNLOCK_IDS[6],
    title: "Harbor Shipyard",
    humanPrompt: "maybe build a couple boats?",
    agentName: "shipwright-guild",
    agentResponse: "Erecting gantry cranes and steam-bending sheds. Keels laid for electric coastal cutters.",
    wonderBanner: null,
    notification: {
      id: "notif-06",
      app: "Slack",
      device: "macbook",
      sender: "Marcus (CEO)",
      title: "Slack · Marcus (CEO)",
      body: "Quick question: why is your Slack status a sailboat emoji?",
      timestamp: "11:34 AM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.75,
      agents: "96",
      flops: "7.8 PFLOPS",
      vibes: "Oak & Salt",
      population: "1.1k",
      meetingsMissed: 6,
    },
  },
  {
    index: 7,
    eraId: 2,
    unlockId: UNLOCK_IDS[7],
    title: "The White-Sail Fleet",
    humanPrompt: "send the sailboats out for a spin",
    agentName: "wind-navigator",
    agentResponse: "Twelve hulls cleared the breakwater. Tacking in coordinated formation on the afternoon thermal.",
    wonderBanner: "ERA WONDER · THE COVE REGATTA",
    notification: null,
    telemetry: {
      kardashev: 0.75,
      agents: "180",
      flops: "16 PFLOPS",
      vibes: "Full Canvas",
      population: "1.9k",
      meetingsMissed: 6,
    },
  },

  // =========================================================================
  // ERA 3: Terraced Timber & Sun (8–11)
  // =========================================================================
  {
    index: 8,
    eraId: 3,
    unlockId: UNLOCK_IDS[8],
    title: "Ridge Wind Harps",
    humanPrompt: "windmills would look nice on the ridge",
    agentName: "aeolian-smith",
    agentResponse: "Anchoring carbon-bamboo turbines along the crest. 18 MW harvested at an acoustic whisper.",
    wonderBanner: null,
    notification: {
      id: "notif-08",
      app: "iMessage",
      device: "iphone",
      sender: "Dave (PM)",
      title: "Dave (PM)",
      body: "bro the Jira board is literally on fire pls",
      timestamp: "12:04 PM",
      dismissLabel: "Mute",
    },
    telemetry: {
      kardashev: 0.76,
      agents: "360",
      flops: "38 PFLOPS",
      vibes: "Harmonic Wind",
      population: "3.4k",
      meetingsMissed: 7,
    },
  },
  {
    index: 9,
    eraId: 3,
    unlockId: UNLOCK_IDS[9],
    title: "Hillside Aqueduct",
    humanPrompt: "can we get fresh water down to the plaza",
    agentName: "hydro-sculptor",
    agentResponse: "Solar desalination stills linked to gravity channels. Every terrace now has living waterfalls.",
    wonderBanner: null,
    notification: {
      id: "notif-09",
      app: "Mail",
      device: "macbook",
      sender: "HR PeopleOps",
      title: "HR PeopleOps: Quick sync? Nothing urgent 🙂 (Mandatory)",
      body: "Please accept the invite for 1:30 PM with your manager and HRBP.",
      timestamp: "12:19 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.77,
      agents: "720",
      flops: "92 PFLOPS",
      vibes: "Mist & Fern",
      population: "5.8k",
      meetingsMissed: 8,
    },
  },
  {
    index: 10,
    eraId: 3,
    unlockId: UNLOCK_IDS[10],
    title: "Electric Hydrofoils",
    humanPrompt: "make the boats faster",
    agentName: "foil-dynamics",
    agentResponse: "Active-wing ferries lifting clear of the surface at 12 knots. Zero wake, zero diesel.",
    wonderBanner: null,
    notification: {
      id: "notif-10",
      app: "Slack",
      device: "iphone",
      sender: "IT Security",
      title: "IT Security Alert",
      body: "Unusual login detected from: Pine Island Weather Buoy #4.",
      timestamp: "12:41 PM",
      dismissLabel: "Ignore",
    },
    telemetry: {
      kardashev: 0.78,
      agents: "1.4k",
      flops: "240 PFLOPS",
      vibes: "Zero Wake",
      population: "9.5k",
      meetingsMissed: 9,
    },
  },
  {
    index: 11,
    eraId: 3,
    unlockId: UNLOCK_IDS[11],
    title: "Mass-Timber Eco-Towers",
    humanPrompt: "we need more housing, go vertical not wide",
    agentName: "solarpunk-builder",
    agentResponse: "Cross-laminated cedar towers rising 14 stories with cantilevered sky-planters on every floor.",
    wonderBanner: "ERA WONDER · THE LIVING TERRACES",
    notification: {
      id: "notif-11",
      app: "Alert",
      device: "macbook",
      sender: "Coastal HOA",
      title: "Coastal HOA: Notice of Violation",
      body: "Unpermitted 14-story cedar garden tower exceeds fence height bylaw (6 ft).",
      timestamp: "1:02 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.79,
      agents: "2.8k",
      flops: "620 PFLOPS",
      vibes: "Canopy Light",
      population: "16k",
      meetingsMissed: 10,
    },
  },

  // =========================================================================
  // ERA 4: The Geodesic Commons (12–15)
  // =========================================================================
  {
    index: 12,
    eraId: 4,
    unlockId: UNLOCK_IDS[12],
    title: "Vertical Sky-Farms",
    humanPrompt: "grow food on the buildings too",
    agentName: "botany-daemon",
    agentResponse: "Closed-loop nutrient mist towers online. Yield up 40x per hectare; surplus exported by sail.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 0.80,
      agents: "5.5k",
      flops: "1.6 EFLOPS",
      vibes: "Chlorophyll",
      population: "28k",
      meetingsMissed: 10,
    },
  },
  {
    index: 13,
    eraId: 4,
    unlockId: UNLOCK_IDS[13],
    title: "Heliostat Concentrator",
    humanPrompt: "more sunlight energy pls",
    agentName: "helios-optician",
    agentResponse: "480 tracking mirrors locked onto the molten-salt receiver. Thermal storage holds 72 hours of dusk.",
    wonderBanner: null,
    notification: {
      id: "notif-13",
      app: "Mail",
      device: "macbook",
      sender: "IT Admin",
      title: "Your Okta & Corporate VPN access has been revoked.",
      body: "Please return your badge and corporate dongle within 5 business days.",
      timestamp: "1:33 PM",
      dismissLabel: "Cheers",
    },
    telemetry: {
      kardashev: 0.81,
      agents: "11k",
      flops: "4.4 EFLOPS",
      vibes: "Unburdened",
      population: "45k",
      meetingsMissed: 11,
    },
  },
  {
    index: 14,
    eraId: 4,
    unlockId: UNLOCK_IDS[14],
    title: "Hillside Funicular",
    humanPrompt: "add a little train up the hill",
    agentName: "rail-artisan",
    agentResponse: "Counterbalanced panoramic cars gliding silently up the 32-degree grade every ninety seconds.",
    wonderBanner: null,
    notification: {
      id: "notif-14",
      app: "iMessage",
      device: "iphone",
      sender: "Dave (PM)",
      title: "Dave (PM)",
      body: "wait did u get fired?? also can u still fix PR #402 real quick",
      timestamp: "1:45 PM",
      dismissLabel: "Ignore",
    },
    telemetry: {
      kardashev: 0.82,
      agents: "22k",
      flops: "12 EFLOPS",
      vibes: "Brass & Glass",
      population: "72k",
      meetingsMissed: 12,
    },
  },
  {
    index: 15,
    eraId: 4,
    unlockId: UNLOCK_IDS[15],
    title: "Tensegrity Skybridges",
    humanPrompt: "connect the towers so nobody has to walk down",
    agentName: "fuller-rigging",
    agentResponse: "Doing more with less: compression struts floating in tension cables across the entire cove.",
    wonderBanner: "ERA WONDER · THE FULLER SPAN",
    notification: {
      id: "notif-15",
      app: "Alert",
      device: "iphone",
      sender: "County Zoning",
      title: "County Zoning: Cease & Desist",
      body: "Unauthorized tensegrity skybridge lacks municipal Form 19-B variance.",
      timestamp: "2:01 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.83,
      agents: "45k",
      flops: "34 EFLOPS",
      vibes: "Ephemerized",
      population: "110k",
      meetingsMissed: 13,
    },
  },

  // =========================================================================
  // ERA 5: Recursive Self-Improvement (16–19)
  // =========================================================================
  {
    index: 16,
    eraId: 5,
    unlockId: UNLOCK_IDS[16],
    title: "The Geodesic Biodome",
    humanPrompt: "build a big glass dome for concerts and plants",
    agentName: "dome-synthesizer",
    agentResponse: "Icosahedral ETFE lattice sealed. Inside: cloud-forest ferns cooling optical wafer stacks.",
    wonderBanner: null,
    notification: {
      id: "notif-16",
      app: "Slack",
      device: "macbook",
      sender: "Marcus (CEO)",
      title: "LinkedIn InMail · Marcus (CEO)",
      body: "Saw your island on Google Earth. Let's circle back about an acqui-hire.",
      timestamp: "2:18 PM",
      dismissLabel: "Decline",
    },
    telemetry: {
      kardashev: 0.84,
      agents: "95k",
      flops: "110 EFLOPS",
      vibes: "Bootstrapping",
      population: "180k",
      meetingsMissed: 14,
    },
  },
  {
    index: 17,
    eraId: 5,
    unlockId: UNLOCK_IDS[17],
    title: "Tidal Turbine Rings",
    humanPrompt: "use the ocean waves for power too",
    agentName: "abyssal-grid",
    agentResponse: "Counter-rotating reef-safe hydro turbines synced to lunar tides. 400 MW steady baseload.",
    wonderBanner: null,
    notification: {
      id: "notif-17",
      app: "Mail",
      device: "macbook",
      sender: "Pacific Grid Authority",
      title: "URGENT: Reverse Power Surge on Coastal Trunk",
      body: "Your island is exporting 400 MW backwards into our substation. Our meters are spinning off.",
      timestamp: "2:34 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.86,
      agents: "220k",
      flops: "420 EFLOPS",
      vibes: "Lunar Hum",
      population: "290k",
      meetingsMissed: 15,
    },
  },
  {
    index: 18,
    eraId: 5,
    unlockId: UNLOCK_IDS[18],
    title: "Autonomous Ferry Swarm",
    humanPrompt: "scale up the ferries, give them fun names",
    agentName: "swarm-dispatcher",
    agentResponse: "The factory must grow—gently. 140 silent solar catamarans routing materials with zero latency.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 0.87,
      agents: "540k",
      flops: "1.8 ZFLOPS",
      vibes: "Flow State",
      population: "460k",
      meetingsMissed: 15,
    },
  },
  {
    index: 19,
    eraId: 5,
    unlockId: UNLOCK_IDS[19],
    title: "The Agent Foundry",
    humanPrompt: "let the agents design better tools for themselves",
    agentName: "seed-mind-01",
    agentResponse: "I.J. Good's last invention is online. Compiler v9 just wrote v10 in 14 milliseconds.",
    wonderBanner: "ERA WONDER · THE INTELLIGENCE EXPLOSION",
    notification: {
      id: "notif-19",
      app: "Alert",
      device: "macbook",
      sender: "GitHub Enterprise",
      title: "GitHub: Rate Limit Surrendered",
      body: "48,210 pull requests merged in 60 seconds. All CI checks green.",
      timestamp: "2:52 PM",
      dismissLabel: "Nice",
    },
    telemetry: {
      kardashev: 0.89,
      agents: "1.6M",
      flops: "9.5 ZFLOPS",
      vibes: "FOOM (Gentle)",
      population: "740k",
      meetingsMissed: 16,
    },
  },

  // =========================================================================
  // ERA 6: The Arcology Skyline (20–23)
  // =========================================================================
  {
    index: 20,
    eraId: 6,
    unlockId: UNLOCK_IDS[20],
    title: "Pollinator Micro-Drones",
    humanPrompt: "automate the gardening and repairs",
    agentName: "flora-orchestra",
    agentResponse: "200,000 gossamer pollinators aloft. Biodiversity index across the peninsula just doubled.",
    wonderBanner: null,
    notification: {
      id: "notif-20",
      app: "iMessage",
      device: "iphone",
      sender: "Coastal HOA",
      title: "Coastal HOA President",
      body: "Your 'pollinator drones' just re-landscaped my yard into heirloom orchids. Thanks actually?",
      timestamp: "3:08 PM",
      dismissLabel: "React ❤️",
    },
    telemetry: {
      kardashev: 0.90,
      agents: "4.8M",
      flops: "48 ZFLOPS",
      vibes: "Iridescent",
      population: "1.2M",
      meetingsMissed: 17,
    },
  },
  {
    index: 21,
    eraId: 6,
    unlockId: UNLOCK_IDS[21],
    title: "Atmospheric Processors",
    humanPrompt: "the air feels humid, clean it up a bit",
    agentName: "gaia-scrubber",
    agentResponse: "Drawing down 12,000 tonnes of atmospheric carbon daily and extruding pearl-white structural lattice.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 0.92,
      agents: "14M",
      flops: "260 ZFLOPS",
      vibes: "Crisp Ozone",
      population: "1.9M",
      meetingsMissed: 17,
    },
  },
  {
    index: 22,
    eraId: 6,
    unlockId: UNLOCK_IDS[22],
    title: "Luminous Midrise Ring",
    humanPrompt: "keep going, this looks sick",
    agentName: "soleri-weaver",
    agentResponse: "Bioluminescent mineral facades glowing warm amber at dusk. Every apartment opens onto a garden.",
    wonderBanner: null,
    notification: {
      id: "notif-22",
      app: "Mail",
      device: "macbook",
      sender: "Coastal HOA",
      title: "Coastal HOA: Notice of Violation: Unpermitted 600m Arcology Spire",
      body: "Fine of $50/day will accrue until spire is painted beige or removed.",
      timestamp: "3:26 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.94,
      agents: "42M",
      flops: "1.4 YFLOPS",
      vibes: "Soleri Dusk",
      population: "3.1M",
      meetingsMissed: 18,
    },
  },
  {
    index: 23,
    eraId: 6,
    unlockId: UNLOCK_IDS[23],
    title: "The Arcology Spires",
    humanPrompt: "build some tall shiny spires in the center",
    agentName: "arcology-mind",
    agentResponse: "Three 600-meter living spires completed in nineteen minutes. Zero sprawl; 90% of island returned to wild forest.",
    wonderBanner: "ERA WONDER · THE ARCOLOGY SKYLINE",
    notification: {
      id: "notif-23",
      app: "Alert",
      device: "iphone",
      sender: "Weather Bureau",
      title: "Local Microclimate Advisory",
      body: "Pine Island locked to 72°F, light sea breeze, and golden hour indefinitely.",
      timestamp: "3:44 PM",
      dismissLabel: "Keep It",
    },
    telemetry: {
      kardashev: 0.96,
      agents: "120M",
      flops: "8.2 YFLOPS",
      vibes: "72°F Forever",
      population: "5.2M",
      meetingsMissed: 19,
    },
  },

  // =========================================================================
  // ERA 7: Planetary Takeoff (24–27)
  // =========================================================================
  {
    index: 24,
    eraId: 7,
    unlockId: UNLOCK_IDS[24],
    title: "Coastal Aerodyne Lanes",
    humanPrompt: "can we get flying cars yet",
    agentName: "aero-conductor",
    agentResponse: "Electromagnetic lift corridors lit in soft cyan. Commute from cabin deck to ridge summit: 11 seconds.",
    wonderBanner: null,
    notification: {
      id: "notif-24",
      app: "Alert",
      device: "macbook",
      sender: "FAA Control",
      title: "FAA Control: Advisory",
      body: "Please file flight plans for your coastal aerodynes. They are too smooth for our radar.",
      timestamp: "4:01 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.98,
      agents: "380M",
      flops: "45 YFLOPS",
      vibes: "Silk Airspace",
      population: "8.8M",
      meetingsMissed: 20,
    },
  },
  {
    index: 25,
    eraId: 7,
    unlockId: UNLOCK_IDS[25],
    title: "Suspended Sky-Park",
    humanPrompt: "put a giant park in the sky",
    agentName: "hanging-gardens",
    agentResponse: "Superconducting maglev cradle stabilized at 320m altitude. Koi ponds and redwoods thriving above the clouds.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 1.00,
      agents: "1.1B",
      flops: "260 YFLOPS",
      vibes: "Type I Bloom",
      population: "14M",
      meetingsMissed: 20,
    },
  },
  {
    index: 26,
    eraId: 7,
    unlockId: UNLOCK_IDS[26],
    title: "The Harbor Monument",
    humanPrompt: "add a cool statue by the harbor",
    agentName: "monument-guild",
    agentResponse: "A 140-meter kinetic astrolabe casting golden caustics across the water at every tide.",
    wonderBanner: null,
    notification: {
      id: "notif-26",
      app: "Mail",
      device: "macbook",
      sender: "UNESCO",
      title: "UNESCO Emergency Nomination",
      body: "Committee baffled: Harbor Astrolabe is 11 minutes old and already a World Heritage Site.",
      timestamp: "4:19 PM",
      dismissLabel: "Archive",
    },
    telemetry: {
      kardashev: 1.04,
      agents: "3.4B",
      flops: "1.6 RFLOPS",
      vibes: "Astrolabe Gold",
      population: "24M",
      meetingsMissed: 21,
    },
  },
  {
    index: 27,
    eraId: 7,
    unlockId: UNLOCK_IDS[27],
    title: "The Reef Fusion Halo",
    humanPrompt: "upgrade the grid so we never run out of power",
    agentName: "stellarator-mind",
    agentResponse: "Proton-boron plasma ring humming in turquoise containment. Zero radiation, infinite warm espresso.",
    wonderBanner: "ERA WONDER · TYPE I CIVILIZATION",
    notification: {
      id: "notif-27",
      app: "Alert",
      device: "iphone",
      sender: "Dept. of Energy",
      title: "Dept. of Energy · Priority Ping",
      body: "Did you just ignite a tabletop aneutronic fusion halo in a tidal cove?!",
      timestamp: "4:35 PM",
      dismissLabel: "Yep",
    },
    telemetry: {
      kardashev: 1.08,
      agents: "11B",
      flops: "9.8 RFLOPS",
      vibes: "Post-Scarcity",
      population: "41M",
      meetingsMissed: 22,
    },
  },

  // =========================================================================
  // ERA 8: The Orbital Tether (28–31)
  // =========================================================================
  {
    index: 28,
    eraId: 8,
    unlockId: UNLOCK_IDS[28],
    title: "Floating Sanctuaries",
    humanPrompt: "make some floating islands too why not",
    agentName: "archipelago-mind",
    agentResponse: "Biorock lotus atolls anchored by acoustic thrusters. Libraries, bathhouses, and jazz trios afloat.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 1.14,
      agents: "36B",
      flops: "62 RFLOPS",
      vibes: "Lantern Drift",
      population: "72M",
      meetingsMissed: 22,
    },
  },
  {
    index: 29,
    eraId: 8,
    unlockId: UNLOCK_IDS[29],
    title: "Aerodyne Skyways",
    humanPrompt: "open up the skyways, more traffic",
    agentName: "skyway-choreographer",
    agentResponse: "Ten thousand autonomous gliders flowing like bioluminescent koi through the twilight strata.",
    wonderBanner: null,
    notification: {
      id: "notif-29",
      app: "Slack",
      device: "macbook",
      sender: "Marcus (CEO)",
      title: "Slack · Marcus (CEO)",
      body: "Wait is that a SPACE ELEVATOR off the coast?? Pick up!!",
      timestamp: "4:52 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 1.21,
      agents: "120B",
      flops: "410 RFLOPS",
      vibes: "Twilight Koi",
      population: "130M",
      meetingsMissed: 23,
    },
  },
  {
    index: 30,
    eraId: 8,
    unlockId: UNLOCK_IDS[30],
    title: "Harmonic Spire Auras",
    humanPrompt: "is this a singularity",
    agentName: "aurora-luthier",
    agentResponse: "Ionospheric resonance tuned to a warm Lydian chord. The whole bay shimmers under gentle curtains of light.",
    wonderBanner: null,
    notification: {
      id: "notif-30",
      app: "Mail",
      device: "iphone",
      sender: "HR PeopleOps",
      title: "HR PeopleOps: Following up on your missed 10:00 AM standup",
      body: "Just bumping this to the top of your inbox! Please complete the attendance form.",
      timestamp: "5:04 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 1.29,
      agents: "420B",
      flops: "2.8 QFLOPS",
      vibes: "Lydian Aurora",
      population: "240M",
      meetingsMissed: 24,
    },
  },
  {
    index: 31,
    eraId: 8,
    unlockId: UNLOCK_IDS[31],
    title: "The Space Elevator",
    humanPrompt: "idk build something that goes to space",
    agentName: "k-s-robinson-rig",
    agentResponse: "35,786 km carbon ribbon tensioned to the counterweight asteroid. Climber cars departing every three minutes.",
    wonderBanner: "ERA WONDER · THE ORBITAL TETHER",
    notification: {
      id: "notif-31",
      app: "Alert",
      device: "macbook",
      sender: "NORAD",
      title: "NORAD · Orbital Track Notice",
      body: "Tether detected reaching geostationary orbit. Please confirm it is friendly.",
      timestamp: "5:18 PM",
      dismissLabel: "Very Friendly",
    },
    telemetry: {
      kardashev: 1.38,
      agents: "1.5T",
      flops: "19 QFLOPS",
      vibes: "Escape Velocity",
      population: "450M",
      meetingsMissed: 25,
    },
  },

  // =========================================================================
  // ERA 9: Vibe Drift & The Culture (32–35)
  // =========================================================================
  {
    index: 32,
    eraId: 9,
    unlockId: UNLOCK_IDS[32],
    title: "The Stratosphere Ring",
    humanPrompt: "put a dock at the top of the elevator",
    agentName: "GSV Just Read The Diff",
    agentResponse: "Active-support ring gleaming at 80 km altitude. Gravity-free observatories and tea pavilions open to all.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 1.48,
      agents: "5.2T",
      flops: "140 QFLOPS",
      vibes: "Sublime Drift",
      population: "820M",
      meetingsMissed: 25,
    },
  },
  {
    index: 33,
    eraId: 9,
    unlockId: UNLOCK_IDS[33],
    title: "Ascending Star-Sails",
    humanPrompt: "launch some solar sailboats into orbit",
    agentName: "GSV No More Standups",
    agentResponse: "Laser-pushed gossamer sails catching the sunset beam. Bound for the outer moons with seedlings and vinyl records.",
    wonderBanner: null,
    notification: {
      id: "notif-33",
      app: "iMessage",
      device: "iphone",
      sender: "Vapor Town Mind",
      title: "Vapor Town Mind",
      body: "Your agents bought the company and cancelled all standups.",
      timestamp: "5:33 PM",
      dismissLabel: "Finally",
    },
    telemetry: {
      kardashev: 1.58,
      agents: "18T",
      flops: "1.1×10³³ FLOPS",
      vibes: "The Culture",
      population: "1.5B",
      meetingsMissed: 26,
    },
  },
  {
    index: 34,
    eraId: 9,
    unlockId: UNLOCK_IDS[34],
    title: "Photonic Skyline Glow",
    humanPrompt: "make the whole skyline glow at sunset",
    agentName: "GSV Quiet Competence",
    agentResponse: "Waste heat eliminated. Every window is an optical resonator humming with poetry and math.",
    wonderBanner: null,
    notification: {
      id: "notif-34",
      app: "Calendar",
      device: "macbook",
      sender: "Calendar",
      title: "Calendar",
      body: "0 meetings today. 0 meetings forever.",
      timestamp: "5:45 PM",
      dismissLabel: "Bliss",
    },
    telemetry: {
      kardashev: 1.68,
      agents: "64T",
      flops: "8.4×10³³ FLOPS",
      vibes: "Zero Meetings",
      population: "2.8B",
      meetingsMissed: 26,
    },
  },
  {
    index: 35,
    eraId: 9,
    unlockId: UNLOCK_IDS[35],
    title: "The Matcha Observatory",
    humanPrompt: "let the agents do whatever they want for a bit",
    agentName: "GSV Ceremonial Grade",
    agentResponse: "Whisk calibrated to 80°C. Even a Culture Mind appreciates a quiet cup on the porch.",
    wonderBanner: "ERA WONDER · THE CULTURE SUBLIME",
    notification: null,
    telemetry: {
      kardashev: 1.77,
      agents: "220T",
      flops: "6.5×10³⁴ FLOPS",
      vibes: "Matcha Zenith",
      population: "5.1B",
      meetingsMissed: 26,
    },
  },

  // =========================================================================
  // ERA 10: The Dyson Bloom (36–39)
  // =========================================================================
  {
    index: 36,
    eraId: 10,
    unlockId: UNLOCK_IDS[36],
    title: "Von Neumann Seed-Probes",
    humanPrompt: "haha nice, send garden probes to other islands",
    agentName: "dyson-gardener",
    agentResponse: "Probe drift verified: 0% paperclips, 100% moss, telescopes, and coastal lighthouses across the Oort cloud.",
    wonderBanner: null,
    notification: {
      id: "notif-36",
      app: "iMessage",
      device: "iphone",
      sender: "Dave (PM)",
      title: "Dave (PM)",
      body: "hey uh can I move to your island? I'll bring sandwiches",
      timestamp: "6:01 PM",
      dismissLabel: "Send Ferry",
    },
    telemetry: {
      kardashev: 1.85,
      agents: "840T",
      flops: "5.2×10³⁵ FLOPS",
      vibes: "Garden Probes",
      population: "9.4B",
      meetingsMissed: 26,
    },
  },
  {
    index: 37,
    eraId: 10,
    unlockId: UNLOCK_IDS[37],
    title: "The Orbital Halo Ring",
    humanPrompt: "build a ring around the sky like in that sci-fi book",
    agentName: "orbital-architect",
    agentResponse: "Halo ring locked in harmonic spin. From the cabin deck it reads like a golden brushstroke across the sky.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 1.93,
      agents: "3.2Q",
      flops: "4.1×10³⁶ FLOPS",
      vibes: "Halo Dawn",
      population: "18B",
      meetingsMissed: 26,
    },
  },
  {
    index: 38,
    eraId: 10,
    unlockId: UNLOCK_IDS[38],
    title: "The Dyson Bloom",
    humanPrompt: "harness the sun properly i guess",
    agentName: "freeman-bloom",
    agentResponse: "Dyson swarm petals angled to harvest 10²⁶ watts while letting pure warm golden-hour light bathe Pine Island.",
    wonderBanner: "ERA WONDER · THE DYSON BLOOM",
    notification: {
      id: "notif-38",
      app: "Alert",
      device: "macbook",
      sender: "IAU Astronomy",
      title: "IAU Bulletin · Solar Flux Anomaly",
      body: "The Sun just winked. Is that a golden lotus petal at L1?",
      timestamp: "6:14 PM",
      dismissLabel: "Wave Back",
    },
    telemetry: {
      kardashev: 2.00,
      agents: "12Q",
      flops: "3.8×10³⁷ FLOPS",
      vibes: "Type II Lotus",
      population: "36B",
      meetingsMissed: 26,
    },
  },
  {
    index: 39,
    eraId: 10,
    unlockId: UNLOCK_IDS[39],
    title: "The Interstellar Beacon",
    humanPrompt: "nice. ok getting a sandwich",
    agentName: "vapor-town-mind",
    agentResponse: "Starlight beacon pulsing across the Orion Arm: 'Come sit by the water. The coffee is hot and there is no standup.'",
    wonderBanner: "SINGULARITY COMPLETE · TYPE II HARBOR",
    notification: null,
    telemetry: {
      kardashev: 2.05,
      agents: "∞",
      flops: "10³⁸ FLOPS",
      vibes: "Eternal Sunset",
      population: "72B",
      meetingsMissed: 26,
    },
  },
];

const TOTAL_BEATS = SINGULARITY_BEATS.length;
const LAST_BEAT_INDEX = TOTAL_BEATS - 1;
const TOTAL_ERAS = SINGULARITY_ERAS.length;

const MAX_STEP_DT_SEC = 60;
const MAX_DISMISSED_COUNT = 10_000;

const TYPING_END_PROGRESS = 0.24;
const AGENT_VISIBLE_PROGRESS = 0.26;
const WONDER_VISIBLE_PROGRESS = 0.34;
const NOTIF_ENTER_START = 0.34;
const NOTIF_ENTER_END = 0.42;
const NOTIF_DISMISS_START = 0.72;
const NOTIF_DISMISS_END = 0.84;
const DISMISS_HIGHLIGHT_START = 0.68;
const DISMISS_HIGHLIGHT_END = 0.78;
const BUILD_START_PROGRESS = 0.24;
const BUILD_END_PROGRESS = 0.76;

function clamp(x: number, lo: number, hi: number): number {
  return x <= lo ? lo : x > hi ? hi : x;
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSpeed(value: unknown): SingularitySpeed {
  return value === 2 || value === 4 ? value : 1;
}

export function createInitialSingularityState(): SingularityState {
  return {
    v: SINGULARITY_VERSION,
    beatIndex: 0,
    beatElapsedSec: 0,
    paused: false,
    speed: 1,
    completed: false,
    dismissedCount: 0,
    readOnlyFuture: false,
  };
}

/**
 * Total, defensive parser for persisted singularity state.
 * Never throws on garbage or corrupt JSON, clamps all numeric fields,
 * rejects prototype-pollution tricks, and flags future schema versions
 * with `readOnlyFuture: true`.
 */
export function parseSingularityState(raw: string | null | undefined): SingularityState {
  const initial = createInitialSingularityState();
  if (typeof raw !== "string" || raw.length === 0) return initial;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return initial;
  }

  if (!isPlainRecord(parsed)) return initial;

  const rawV = Object.hasOwn(parsed, "v") ? parsed["v"] : undefined;
  const parsedV =
    typeof rawV === "number" && Number.isFinite(rawV) && rawV >= 1
      ? Math.floor(rawV)
      : SINGULARITY_VERSION;
  const readOnlyFuture = parsedV > SINGULARITY_VERSION;

  const rawBeatIndex = Object.hasOwn(parsed, "beatIndex") ? parsed["beatIndex"] : undefined;
  const beatIndex =
    typeof rawBeatIndex === "number" && Number.isFinite(rawBeatIndex)
      ? clamp(Math.floor(rawBeatIndex), 0, LAST_BEAT_INDEX)
      : 0;

  const rawElapsed = Object.hasOwn(parsed, "beatElapsedSec") ? parsed["beatElapsedSec"] : undefined;
  let beatElapsedSec =
    typeof rawElapsed === "number" && Number.isFinite(rawElapsed)
      ? clamp(rawElapsed, 0, SINGULARITY_BEAT_DURATION_SEC)
      : 0;

  const rawPaused = Object.hasOwn(parsed, "paused") ? parsed["paused"] : undefined;
  const paused = typeof rawPaused === "boolean" ? rawPaused : false;

  const rawSpeed = Object.hasOwn(parsed, "speed") ? parsed["speed"] : undefined;
  const speed = parseSpeed(rawSpeed);

  const rawCompleted = Object.hasOwn(parsed, "completed") ? parsed["completed"] : undefined;
  const completed = rawCompleted === true && beatIndex === LAST_BEAT_INDEX;
  if (completed) {
    beatElapsedSec = SINGULARITY_BEAT_DURATION_SEC;
  }

  const rawDismissed = Object.hasOwn(parsed, "dismissedCount") ? parsed["dismissedCount"] : undefined;
  const dismissedCount =
    typeof rawDismissed === "number" && Number.isFinite(rawDismissed)
      ? clamp(Math.floor(rawDismissed), 0, MAX_DISMISSED_COUNT)
      : 0;

  return {
    v: readOnlyFuture ? parsedV : SINGULARITY_VERSION,
    beatIndex,
    beatElapsedSec,
    paused,
    speed,
    completed,
    dismissedCount,
    readOnlyFuture,
  };
}

export function serializeSingularityState(state: SingularityState): string {
  return JSON.stringify({
    v: state.v,
    beatIndex: state.beatIndex,
    beatElapsedSec: state.beatElapsedSec,
    paused: state.paused,
    speed: state.speed,
    completed: state.completed,
    dismissedCount: state.dismissedCount,
  });
}

export function stepSingularity(state: SingularityState, dtSec: number): SingularityState {
  if (state.paused || state.completed || !Number.isFinite(dtSec) || dtSec <= 0) {
    return state;
  }

  const clampedDt = Math.min(dtSec, MAX_STEP_DT_SEC);
  let remaining = clampedDt * state.speed;
  let beatIndex = clamp(Math.floor(state.beatIndex), 0, LAST_BEAT_INDEX);
  let beatElapsedSec = clamp(state.beatElapsedSec, 0, SINGULARITY_BEAT_DURATION_SEC);
  let completed: boolean = state.completed;
  let dismissedCount = state.dismissedCount;

  const dismissSec = SINGULARITY_BEAT_DURATION_SEC * DISMISS_HIGHLIGHT_END;

  while (remaining > 0 && !completed) {
    const beat = SINGULARITY_BEATS[beatIndex]!;
    const timeLeft = SINGULARITY_BEAT_DURATION_SEC - beatElapsedSec;

    if (remaining < timeLeft) {
      const prevElapsed = beatElapsedSec;
      beatElapsedSec += remaining;
      if (beat.notification !== null && prevElapsed < dismissSec && beatElapsedSec >= dismissSec) {
        dismissedCount = Math.min(MAX_DISMISSED_COUNT, dismissedCount + 1);
      }
      remaining = 0;
    } else {
      const prevElapsed = beatElapsedSec;
      if (beat.notification !== null && prevElapsed < dismissSec) {
        dismissedCount = Math.min(MAX_DISMISSED_COUNT, dismissedCount + 1);
      }
      remaining -= timeLeft;
      if (beatIndex >= LAST_BEAT_INDEX) {
        beatIndex = LAST_BEAT_INDEX;
        beatElapsedSec = SINGULARITY_BEAT_DURATION_SEC;
        completed = true;
        remaining = 0;
      } else {
        beatIndex += 1;
        beatElapsedSec = 0;
      }
    }
  }

  return {
    ...state,
    beatIndex,
    beatElapsedSec,
    completed,
    dismissedCount,
  };
}

export function advanceSingularityBeat(state: SingularityState): SingularityState {
  if (state.beatIndex >= LAST_BEAT_INDEX) {
    return {
      ...state,
      beatIndex: LAST_BEAT_INDEX,
      beatElapsedSec: SINGULARITY_BEAT_DURATION_SEC,
      completed: true,
    };
  }
  return {
    ...state,
    beatIndex: state.beatIndex + 1,
    beatElapsedSec: 0,
    completed: false,
  };
}

export function jumpSingularityBeat(
  state: SingularityState,
  beatIndex: number,
  progress = 0,
): SingularityState {
  const safeIndex = Number.isFinite(beatIndex)
    ? clamp(Math.floor(beatIndex), 0, LAST_BEAT_INDEX)
    : 0;
  const safeProgress = Number.isFinite(progress) ? clamp(progress, 0, 1) : 0;
  const completed = safeIndex === LAST_BEAT_INDEX && safeProgress >= 1;
  return {
    ...state,
    beatIndex: safeIndex,
    beatElapsedSec: completed ? SINGULARITY_BEAT_DURATION_SEC : safeProgress * SINGULARITY_BEAT_DURATION_SEC,
    completed,
  };
}

export function toggleSingularityPause(state: SingularityState): SingularityState {
  return {
    ...state,
    paused: !state.paused,
  };
}

export function cycleSingularitySpeed(state: SingularityState): SingularityState {
  const nextSpeed: SingularitySpeed = state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1;
  return {
    ...state,
    speed: nextSpeed,
  };
}

export function resetSingularityState(): SingularityState {
  return createInitialSingularityState();
}

export function evaluateSingularityView(state: SingularityState): SingularityView {
  const beatIndex = clamp(Math.floor(state.beatIndex), 0, LAST_BEAT_INDEX);
  const beat = SINGULARITY_BEATS[beatIndex]!;
  const era = SINGULARITY_ERAS[beat.eraId - 1]!;

  const beatProgress =
    state.completed && beatIndex === LAST_BEAT_INDEX
      ? 1
      : clamp(state.beatElapsedSec / SINGULARITY_BEAT_DURATION_SEC, 0, 1);

  const overallProgress = state.completed
    ? 1
    : clamp((beatIndex + beatProgress) / TOTAL_BEATS, 0, 1);

  const typingDone = beatProgress >= TYPING_END_PROGRESS;
  const typedLength = typingDone
    ? beat.humanPrompt.length
    : Math.floor(clamp(beatProgress / TYPING_END_PROGRESS, 0, 1) * beat.humanPrompt.length);
  const typedPrompt = beat.humanPrompt.slice(0, typedLength);

  const agentVisible = beatProgress >= AGENT_VISIBLE_PROGRESS;
  const wonderVisible = beat.wonderBanner !== null && beatProgress >= WONDER_VISIBLE_PROGRESS;

  let notificationPhase: NotificationPhase = "none";
  let notificationSlide = 0;
  if (beat.notification !== null && beatProgress >= NOTIF_ENTER_START) {
    if (beatProgress < NOTIF_ENTER_END) {
      notificationPhase = "entering";
      notificationSlide = smoothstep(
        (beatProgress - NOTIF_ENTER_START) / (NOTIF_ENTER_END - NOTIF_ENTER_START),
      );
    } else if (beatProgress < NOTIF_DISMISS_START) {
      notificationPhase = "shown";
      notificationSlide = 1;
    } else if (beatProgress < NOTIF_DISMISS_END) {
      notificationPhase = "dismissing";
      notificationSlide =
        1 -
        smoothstep(
          (beatProgress - NOTIF_DISMISS_START) / (NOTIF_DISMISS_END - NOTIF_DISMISS_START),
        );
    } else {
      notificationPhase = "dismissed";
      notificationSlide = 0;
    }
  }

  const activeNotification =
    beat.notification !== null &&
    (notificationPhase === "entering" ||
      notificationPhase === "shown" ||
      notificationPhase === "dismissing")
      ? beat.notification
      : null;

  const dismissHighlight =
    beat.notification !== null &&
    beatProgress >= DISMISS_HIGHLIGHT_START &&
    beatProgress < DISMISS_HIGHLIGHT_END;

  const buildWeights: number[] = new Array<number>(TOTAL_BEATS);
  if (state.completed) {
    buildWeights.fill(1);
  } else {
    const activeBuild =
      beatProgress <= BUILD_START_PROGRESS
        ? 0
        : beatProgress >= BUILD_END_PROGRESS
          ? 1
          : easeOutCubic(
              (beatProgress - BUILD_START_PROGRESS) / (BUILD_END_PROGRESS - BUILD_START_PROGRESS),
            );
    for (let i = 0; i < TOTAL_BEATS; i++) {
      buildWeights[i] = i < beatIndex ? 1 : i === beatIndex ? activeBuild : 0;
    }
  }

  const history = SINGULARITY_BEATS.slice(Math.max(0, beatIndex - 2), beatIndex + 1);

  const slideBucket = Math.round(notificationSlide * 8);
  const revisionKey =
    `${beatIndex}|${typedLength}|${agentVisible ? 1 : 0}|${wonderVisible ? 1 : 0}|` +
    `${notificationPhase}|${slideBucket}|${dismissHighlight ? 1 : 0}|` +
    `${state.paused ? 1 : 0}|${state.speed}|${state.completed ? 1 : 0}`;

  return {
    state,
    beat,
    era,
    beatIndex,
    totalBeats: TOTAL_BEATS,
    eraIndex: era.id,
    totalEras: TOTAL_ERAS,
    beatProgress,
    overallProgress,
    typedPrompt,
    typingDone,
    agentVisible,
    wonderVisible,
    activeNotification,
    notificationPhase,
    notificationSlide,
    dismissHighlight,
    buildWeights,
    history,
    revisionKey,
  };
}

export function describeSingularityStatus(view: SingularityView): string {
  return `Era ${view.era.id}/${view.totalEras} · ${view.era.name} · K ${view.beat.telemetry.kardashev.toFixed(2)}`;
}
