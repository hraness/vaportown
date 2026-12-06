/**
 * Pure, deterministic Singularity Narrative & Simulation Kernel.
 *
 * Drives the 12-Era, 48-Beat Ancient-Futuristic Atlantis Singularity Epic—
 * from cedar pier and wildfire rainships to Sunken Atlantis, an extinction
 * meteor, Alien First Contact, Celestial Clockwork, and grabbing a sandwich—
 * alongside 40 escalating notifications dismissed from the deck.
 *
 * ZERO DOM imports, ZERO Three.js imports, ZERO Date.now() or Math.random().
 */

export const SINGULARITY_STORAGE_KEY = "vapor.singularity.v1";
export const SINGULARITY_VERSION = 1;
export const SINGULARITY_BEAT_DURATION_SEC = 14;

export type EraId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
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
  "ridge_wildfire",
  "hydro_zeppelins",
  "prayer_temple",
  "sea_breaker_gate",
  "vertical_farms",
  "solar_concentrator",
  "hillside_funicular",
  "tensegrity_skybridges",
  "geodesic_biodome",
  "sunken_obelisks",
  "sea_ziggurat",
  "colossus_statue",
  "agent_foundry",
  "luminous_midrise",
  "arcology_spires",
  "suspended_sky_park",
  "aerodyne_lanes",
  "floating_sanctuaries",
  "world_tree_spire",
  "matcha_observatory",
  "incoming_meteor",
  "solar_railgun",
  "captured_garden_moon",
  "space_elevator",
  "alien_scout_saucers",
  "alien_mothership",
  "alien_embassy_atoll",
  "star_galleons",
  "stratosphere_ring",
  "celestial_astrolabe",
  "orbital_halo_ring",
  "dyson_bloom_petals",
  "mini_recursive_island",
  "interstellar_archway",
  "eternal_golden_horizon",
  "sandwich_monument",
] as const;

export type UnlockId = (typeof UNLOCK_IDS)[number];

/**
 * Beat indices representing transient crises whose buildWeight rises 0 -> 1 on
 * their crisis beat, smoothly fades 1 -> 0 on the very next resolution beat,
 * and remains 0 for all subsequent beats.
 */
export const TRANSIENT_CRISIS_INDICES: ReadonlyArray<number> = [12, 32];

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
    name: "Climate Crisis & Prayer",
    subtitle: "Wildfire on the ridge, rain blimps, and high-throughput prayer.",
    inspiration: "Acts of God · Civ Natural Disasters",
    beatRange: [12, 15],
    accentHex: "#ff7a59",
  },
  {
    id: 5,
    name: "The Geodesic Commons",
    subtitle: "Vertical farms, solar mirrors, and tensegrity spans.",
    inspiration: "Buckminster Fuller · Spaceship Earth",
    beatRange: [16, 19],
    accentHex: "#62c7e8",
  },
  {
    id: 6,
    name: "Sunken Atlantis Rises",
    subtitle: "Orichalcum obelisks, sea-ziggurats, and a laptop-wielding Colossus.",
    inspiration: "Plato · Ancient-Futuristic Atlantis",
    beatRange: [20, 23],
    accentHex: "#38d9c0",
  },
  {
    id: 7,
    name: "Recursive Takeoff",
    subtitle: "The foundry writes its own compilers while ivory spires pierce the clouds.",
    inspiration: "I.J. Good · Paolo Soleri · Kurzweil",
    beatRange: [24, 27],
    accentHex: "#78a6ff",
  },
  {
    id: 8,
    name: "Skyways & World-Tree",
    subtitle: "Flying cars, marble atolls, Yggdrasil, and ceremonial-grade matcha.",
    inspiration: "Studio Ghibli · Solarpunk Mythos",
    beatRange: [28, 31],
    accentHex: "#a78bfa",
  },
  {
    id: 9,
    name: "The Extinction Meteor",
    subtitle: "Deflecting a killer bolide with gold mirrors and keeping it as a moon.",
    inspiration: "Arthur C. Clarke · Planetary Defense",
    beatRange: [32, 35],
    accentHex: "#ff6b8a",
  },
  {
    id: 10,
    name: "Alien First Contact",
    subtitle: "Scout saucers, double ristrettos for the Mothership, and Star-Galleons.",
    inspiration: "Arrival · Treasure Planet · The Culture",
    beatRange: [36, 39],
    accentHex: "#5ce1e6",
  },
  {
    id: 11,
    name: "The Celestial Clockwork",
    subtitle: "Stratosphere rings, a monumental bronze astrolabe, and the Dyson Bloom.",
    inspiration: "Freeman Dyson · Iain M. Banks",
    beatRange: [40, 43],
    accentHex: "#f7b955",
  },
  {
    id: 12,
    name: "Post-Singularity & The Sandwich",
    subtitle: "Recursive islands, stargates, zero standups, and a really good lunch.",
    inspiration: "Douglas Hofstadter · Eternal Golden Hour",
    beatRange: [44, 47],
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
    agentResponse: "Dressing basalt blocks on the outer point. Fresnel lens calibrated for 18 nautical miles.",
    wonderBanner: "ERA WONDER · THE HEADLAND BEACON",
    notification: {
      id: "notif-03",
      app: "Mail",
      device: "macbook",
      sender: "VP Product",
      title: "Q4 Alignment Deck — Please Review Before EOD",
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
    humanPrompt: "get fresh water down to the plaza",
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
    humanPrompt: "need more housing, go vertical not wide",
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
  // ERA 4: Climate Crisis & Prayer (12–15)
  // =========================================================================
  {
    index: 12,
    eraId: 4,
    unlockId: UNLOCK_IDS[12],
    title: "The Ridge Wildfire",
    humanPrompt: "uh oh the ridge is on fire",
    agentName: "incident-commander",
    agentResponse: "Dry offshore gale ignited the upper pines. Routing thermal telemetry and inflating rainship envelopes.",
    wonderBanner: null,
    notification: {
      id: "notif-12",
      app: "Alert",
      device: "iphone",
      sender: "County Fire Dispatch",
      title: "RED FLAG WARNING · Pine Ridge",
      body: "Fast-moving crown fire on upper ridge. Evacuate coastal structures immediately.",
      timestamp: "1:14 PM",
      dismissLabel: "On It",
    },
    telemetry: {
      kardashev: 0.80,
      agents: "4.6k",
      flops: "1.1 EFLOPS",
      vibes: "Ember Alert",
      population: "21k",
      meetingsMissed: 11,
    },
  },
  {
    index: 13,
    eraId: 4,
    unlockId: UNLOCK_IDS[13],
    title: "Hydro-Zeppelin Fleet",
    humanPrompt: "send rain blimps to put it out",
    agentName: "zephyr-hydraulics",
    agentResponse: "Six solar-electric rainships venting chilled desalinated mist over the ridge. Crown fire extinguished in 88 seconds.",
    wonderBanner: null,
    notification: {
      id: "notif-13",
      app: "Alert",
      device: "macbook",
      sender: "CalFire",
      title: "CalFire · Tactical Query",
      body: "did your blimps just extinguish a ridge fire in 90 seconds?",
      timestamp: "1:18 PM",
      dismissLabel: "88 Actually",
    },
    telemetry: {
      kardashev: 0.81,
      agents: "8.2k",
      flops: "2.4 EFLOPS",
      vibes: "Petrichor",
      population: "29k",
      meetingsMissed: 12,
    },
  },
  {
    index: 14,
    eraId: 4,
    unlockId: UNLOCK_IDS[14],
    title: "The Bluff Prayer Temple",
    humanPrompt: "tell everyone to pray harder just in case",
    agentName: "ecumenical-daemon",
    agentResponse: "Raised an acoustic cedar-and-brass sanctuary on the bluff. Multi-faith liturgical swarm synchronized to the ocean swell.",
    wonderBanner: null,
    notification: {
      id: "notif-14",
      app: "Mail",
      device: "iphone",
      sender: "Local Parish",
      title: "Local Parish · Ecclesiastical Notice",
      body: "your AI agents achieved 14,000 prayers/sec",
      timestamp: "1:27 PM",
      dismissLabel: "Amen",
    },
    telemetry: {
      kardashev: 0.82,
      agents: "15k",
      flops: "5.2 EFLOPS",
      vibes: "Incense & Sea",
      population: "41k",
      meetingsMissed: 13,
    },
  },
  {
    index: 15,
    eraId: 4,
    unlockId: UNLOCK_IDS[15],
    title: "Atlantean Sea-Breaker Gate",
    humanPrompt: "storm surge coming, build a giant gate",
    agentName: "poseidon-mason",
    agentResponse: "Raising twin cyclopean bronze-and-basalt sea-breaker gates across the channel. 18-meter surge reduced to a polite ripple.",
    wonderBanner: "ERA WONDER · THE SEA-BREAKER GATE",
    notification: {
      id: "notif-15",
      app: "Alert",
      device: "macbook",
      sender: "NOAA Storm Center",
      title: "NOAA · Coastal Anomaly",
      body: "Category 5 storm surge just bounced cleanly off an unpermitted bronze sea gate.",
      timestamp: "1:36 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.83,
      agents: "28k",
      flops: "11 EFLOPS",
      vibes: "Bronze Calm",
      population: "58k",
      meetingsMissed: 14,
    },
  },

  // =========================================================================
  // ERA 5: The Geodesic Commons (16–19)
  // =========================================================================
  {
    index: 16,
    eraId: 5,
    unlockId: UNLOCK_IDS[16],
    title: "Vertical Sky-Farms",
    humanPrompt: "grow food on the buildings too",
    agentName: "botany-daemon",
    agentResponse: "Closed-loop nutrient mist towers online. Yield up 40x per hectare; surplus heirloom figs exported by sail.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 0.84,
      agents: "52k",
      flops: "24 EFLOPS",
      vibes: "Chlorophyll",
      population: "84k",
      meetingsMissed: 14,
    },
  },
  {
    index: 17,
    eraId: 5,
    unlockId: UNLOCK_IDS[17],
    title: "Heliostat Concentrator",
    humanPrompt: "more sunlight energy pls",
    agentName: "helios-optician",
    agentResponse: "480 tracking mirrors locked onto the molten-salt receiver. Thermal bank holds 72 hours of dusk.",
    wonderBanner: null,
    notification: {
      id: "notif-17",
      app: "Mail",
      device: "macbook",
      sender: "IT Admin",
      title: "Your Okta & Corporate VPN access has been revoked.",
      body: "Please return your badge and corporate dongle within 5 business days.",
      timestamp: "1:52 PM",
      dismissLabel: "Cheers",
    },
    telemetry: {
      kardashev: 0.85,
      agents: "95k",
      flops: "56 EFLOPS",
      vibes: "Unburdened",
      population: "120k",
      meetingsMissed: 15,
    },
  },
  {
    index: 18,
    eraId: 5,
    unlockId: UNLOCK_IDS[18],
    title: "Hillside Funicular",
    humanPrompt: "add a little train up the hill",
    agentName: "rail-artisan",
    agentResponse: "Counterbalanced panoramic cars gliding silently up the 32-degree grade every ninety seconds.",
    wonderBanner: null,
    notification: {
      id: "notif-18",
      app: "iMessage",
      device: "iphone",
      sender: "Dave (PM)",
      title: "Dave (PM)",
      body: "wait did u get fired?? also can u still fix PR #402 real quick",
      timestamp: "2:04 PM",
      dismissLabel: "Ignore",
    },
    telemetry: {
      kardashev: 0.86,
      agents: "180k",
      flops: "130 EFLOPS",
      vibes: "Brass & Glass",
      population: "185k",
      meetingsMissed: 16,
    },
  },
  {
    index: 19,
    eraId: 5,
    unlockId: UNLOCK_IDS[19],
    title: "Tensegrity Skybridges",
    humanPrompt: "connect the towers so nobody walks down",
    agentName: "fuller-rigging",
    agentResponse: "Doing more with less: compression struts floating in tension cables across the entire cove.",
    wonderBanner: "ERA WONDER · THE FULLER SPAN",
    notification: {
      id: "notif-19",
      app: "Alert",
      device: "iphone",
      sender: "County Zoning",
      title: "County Zoning: Cease & Desist",
      body: "Unauthorized tensegrity skybridge lacks municipal Form 19-B variance.",
      timestamp: "2:16 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.87,
      agents: "340k",
      flops: "310 EFLOPS",
      vibes: "Ephemerized",
      population: "270k",
      meetingsMissed: 17,
    },
  },

  // =========================================================================
  // ERA 6: Sunken Atlantis Rises (20–23)
  // =========================================================================
  {
    index: 20,
    eraId: 6,
    unlockId: UNLOCK_IDS[20],
    title: "The Geodesic Biodome",
    humanPrompt: "big glass dome for plants and concerts",
    agentName: "dome-synthesizer",
    agentResponse: "Icosahedral ETFE lattice sealed. Inside: cloud-forest ferns cooling optical wafer stacks beneath a symphonic acoustic shell.",
    wonderBanner: null,
    notification: {
      id: "notif-20",
      app: "Slack",
      device: "macbook",
      sender: "Marcus (CEO)",
      title: "LinkedIn InMail · Marcus (CEO)",
      body: "Saw your island on Google Earth. Let's circle back about an acqui-hire.",
      timestamp: "2:28 PM",
      dismissLabel: "Decline",
    },
    telemetry: {
      kardashev: 0.89,
      agents: "680k",
      flops: "780 EFLOPS",
      vibes: "Orichalcum Hum",
      population: "410k",
      meetingsMissed: 18,
    },
  },
  {
    index: 21,
    eraId: 6,
    unlockId: UNLOCK_IDS[21],
    title: "The Sunken Obelisks",
    humanPrompt: "wait what are those glowing ruins underwater",
    agentName: "abyssal-archaeologist",
    agentResponse: "Sonar confirms pre-diluvian orichalcum obelisks beneath the cove. Engaging buoyancy cradles to raise the outer ring.",
    wonderBanner: null,
    notification: {
      id: "notif-21",
      app: "Mail",
      device: "macbook",
      sender: "UNESCO",
      title: "UNESCO · Urgent Heritage Notice",
      body: "you can't just dredge up Atlantis without a permit",
      timestamp: "2:40 PM",
      dismissLabel: "Too Late",
    },
    telemetry: {
      kardashev: 0.91,
      agents: "1.4M",
      flops: "2.1 ZFLOPS",
      vibes: "Sunken Gold",
      population: "640k",
      meetingsMissed: 19,
    },
  },
  {
    index: 22,
    eraId: 6,
    unlockId: UNLOCK_IDS[22],
    title: "The Sea-Ziggurat",
    humanPrompt: "raise the whole temple with waterfalls",
    agentName: "atlantis-restorer",
    agentResponse: "Stepped marble-and-orichalcum ziggurat breaching the surf. Six glacial cascades draining cleanly back into the tide.",
    wonderBanner: null,
    notification: {
      id: "notif-22",
      app: "Alert",
      device: "iphone",
      sender: "Pacific Grid Authority",
      title: "URGENT: Reverse Power Surge on Coastal Trunk",
      body: "Your sunken ziggurat is exporting 400 MW backwards into our substation. Our meters are spinning off.",
      timestamp: "2:53 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 0.93,
      agents: "3.1M",
      flops: "6.4 ZFLOPS",
      vibes: "Tidal Cascade",
      population: "1.0M",
      meetingsMissed: 20,
    },
  },
  {
    index: 23,
    eraId: 6,
    unlockId: UNLOCK_IDS[23],
    title: "Colossus of the Harbor",
    humanPrompt: "giant bronze colossus holding a laptop",
    agentName: "rhodes-foundry",
    agentResponse: "90-meter patinated bronze Colossus astride the harbor channel, glowing laptop held aloft as a beacon to weary builders.",
    wonderBanner: "ERA WONDER · ATLANTIS RISEN",
    notification: {
      id: "notif-23",
      app: "iMessage",
      device: "iphone",
      sender: "Coastal HOA",
      title: "Coastal HOA President",
      body: "A 90m bronze Colossus holding a MacBook violates our approved earth-tone mailbox palette.",
      timestamp: "3:06 PM",
      dismissLabel: "React 🗿",
    },
    telemetry: {
      kardashev: 0.95,
      agents: "7.2M",
      flops: "21 ZFLOPS",
      vibes: "Atlantean",
      population: "1.7M",
      meetingsMissed: 21,
    },
  },

  // =========================================================================
  // ERA 7: Recursive Takeoff (24–27)
  // =========================================================================
  {
    index: 24,
    eraId: 7,
    unlockId: UNLOCK_IDS[24],
    title: "The Agent Foundry",
    humanPrompt: "let the agents build better tools",
    agentName: "seed-mind-01",
    agentResponse: "I.J. Good's last invention is online. Compiler v9 just wrote v10 in 14 milliseconds.",
    wonderBanner: null,
    notification: {
      id: "notif-24",
      app: "Alert",
      device: "macbook",
      sender: "GitHub Enterprise",
      title: "GitHub: Rate Limit Surrendered",
      body: "48,210 pull requests merged in 60 seconds. All CI checks green.",
      timestamp: "3:19 PM",
      dismissLabel: "Nice",
    },
    telemetry: {
      kardashev: 0.97,
      agents: "18M",
      flops: "84 ZFLOPS",
      vibes: "FOOM (Gentle)",
      population: "2.9M",
      meetingsMissed: 22,
    },
  },
  {
    index: 25,
    eraId: 7,
    unlockId: UNLOCK_IDS[25],
    title: "Luminous Midrise Ring",
    humanPrompt: "keep going, this looks sick",
    agentName: "soleri-weaver",
    agentResponse: "Bioluminescent mineral facades glowing warm amber at dusk. Every apartment opens onto a hanging garden.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 0.99,
      agents: "48M",
      flops: "340 ZFLOPS",
      vibes: "Soleri Dusk",
      population: "4.8M",
      meetingsMissed: 22,
    },
  },
  {
    index: 26,
    eraId: 7,
    unlockId: UNLOCK_IDS[26],
    title: "The Arcology Spires",
    humanPrompt: "three tall ivory spires in the center",
    agentName: "arcology-mind",
    agentResponse: "Three 600-meter ivory-and-gold living spires completed in nineteen minutes. 90% of the island returned to wild forest.",
    wonderBanner: null,
    notification: {
      id: "notif-26",
      app: "Mail",
      device: "macbook",
      sender: "Coastal HOA",
      title: "Coastal HOA: Unpermitted 600m Arcology Spires",
      body: "Fine of $50/day will accrue until all three spires are painted beige or removed.",
      timestamp: "3:34 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 1.02,
      agents: "130M",
      flops: "1.6 YFLOPS",
      vibes: "Type I Bloom",
      population: "8.2M",
      meetingsMissed: 23,
    },
  },
  {
    index: 27,
    eraId: 7,
    unlockId: UNLOCK_IDS[27],
    title: "Suspended Sky-Park",
    humanPrompt: "put a giant park in the sky",
    agentName: "hanging-gardens",
    agentResponse: "Superconducting maglev cradle stabilized at 320m altitude. Koi ponds and redwoods thriving above the clouds.",
    wonderBanner: "ERA WONDER · THE RECURSIVE SKYLINE",
    notification: {
      id: "notif-27",
      app: "Alert",
      device: "iphone",
      sender: "Weather Bureau",
      title: "Local Microclimate Advisory",
      body: "Pine Island locked to 72°F, light sea breeze, and golden hour indefinitely.",
      timestamp: "3:48 PM",
      dismissLabel: "Keep It",
    },
    telemetry: {
      kardashev: 1.06,
      agents: "380M",
      flops: "7.8 YFLOPS",
      vibes: "72°F Forever",
      population: "14M",
      meetingsMissed: 24,
    },
  },

  // =========================================================================
  // ERA 8: Skyways & World-Tree (28–31)
  // =========================================================================
  {
    index: 28,
    eraId: 8,
    unlockId: UNLOCK_IDS[28],
    title: "Coastal Aerodyne Lanes",
    humanPrompt: "can we get flying cars yet",
    agentName: "aero-conductor",
    agentResponse: "Electromagnetic lift corridors lit in soft cyan. Commute from cabin deck to ridge summit: 11 seconds.",
    wonderBanner: null,
    notification: {
      id: "notif-28",
      app: "Alert",
      device: "macbook",
      sender: "FAA Control",
      title: "FAA Control: Airspace Advisory",
      body: "Please file flight plans for your coastal aerodynes. They are too smooth for our radar.",
      timestamp: "4:01 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 1.11,
      agents: "1.1B",
      flops: "38 YFLOPS",
      vibes: "Silk Airspace",
      population: "24M",
      meetingsMissed: 25,
    },
  },
  {
    index: 29,
    eraId: 8,
    unlockId: UNLOCK_IDS[29],
    title: "Floating Marble Sanctuaries",
    humanPrompt: "make some floating marble islands too",
    agentName: "archipelago-mind",
    agentResponse: "Acoustic-levitated marble atolls drifting over the bay. Bathhouses, libraries, and jazz trios afloat.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 1.16,
      agents: "3.4B",
      flops: "190 YFLOPS",
      vibes: "Lantern Drift",
      population: "41M",
      meetingsMissed: 25,
    },
  },
  {
    index: 30,
    eraId: 8,
    unlockId: UNLOCK_IDS[30],
    title: "The World-Tree Spire",
    humanPrompt: "grow a giant glowing world tree",
    agentName: "yggdrasil-botanist",
    agentResponse: "Bioluminescent sequoia-carbon megastructure rooted in the ziggurat, luminous boughs brushing the mesosphere.",
    wonderBanner: null,
    notification: {
      id: "notif-30",
      app: "Mail",
      device: "iphone",
      sender: "HR PeopleOps",
      title: "HR PeopleOps: Following up on your missed 10:00 AM standup",
      body: "Just bumping this to the top of your inbox! Please complete the attendance form.",
      timestamp: "4:18 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 1.22,
      agents: "11B",
      flops: "1.1 RFLOPS",
      vibes: "Yggdrasil",
      population: "72M",
      meetingsMissed: 26,
    },
  },
  {
    index: 31,
    eraId: 8,
    unlockId: UNLOCK_IDS[31],
    title: "The Matcha Observatory",
    humanPrompt: "build a tiny fancy matcha bar up top",
    agentName: "GSV Ceremonial Grade",
    agentResponse: "Artisanal bamboo-and-brass observatory perched in the World-Tree crown. Whisk calibrated to 80°C.",
    wonderBanner: "ERA WONDER · THE WORLD-TREE CROWN",
    notification: {
      id: "notif-31",
      app: "Slack",
      device: "macbook",
      sender: "Marcus (CEO)",
      title: "Slack · Marcus (CEO)",
      body: "Did you seriously build a space-grade matcha bar on top of a glowing world tree??",
      timestamp: "4:31 PM",
      dismissLabel: "Come Try It",
    },
    telemetry: {
      kardashev: 1.28,
      agents: "36B",
      flops: "6.4 RFLOPS",
      vibes: "Matcha Zenith",
      population: "120M",
      meetingsMissed: 27,
    },
  },

  // =========================================================================
  // ERA 9: The Extinction Meteor (32–35)
  // =========================================================================
  {
    index: 32,
    eraId: 9,
    unlockId: UNLOCK_IDS[32],
    title: "The Extinction Bolide",
    humanPrompt: "wait why is the sky getting bright",
    agentName: "deep-sky-watch",
    agentResponse: "1.4-kilometer metallic meteor on a 4-minute terminal trajectory toward the cove. Plasma bow shock visible from the porch.",
    wonderBanner: null,
    notification: {
      id: "notif-32",
      app: "Alert",
      device: "iphone",
      sender: "Emergency Alert",
      title: "EXTINCTION-CLASS IMPACT IMMINENT",
      body: "Bolide on collision course with Pacific coast. Seek deep shelter immediately.",
      timestamp: "4:42 PM",
      dismissLabel: "Hold My Tea",
    },
    telemetry: {
      kardashev: 1.35,
      agents: "120B",
      flops: "38 RFLOPS",
      vibes: "Bolide Glare",
      population: "210M",
      meetingsMissed: 28,
    },
  },
  {
    index: 33,
    eraId: 9,
    unlockId: UNLOCK_IDS[33],
    title: "Golden Solar Railgun",
    humanPrompt: "zap it with the gold sun mirrors",
    agentName: "helios-artillery",
    agentResponse: "Phased golden mirror array focusing 14 terawatts into a pulsed solar railgun. Bolide nudged cleanly into tidal capture.",
    wonderBanner: null,
    notification: {
      id: "notif-33",
      app: "Alert",
      device: "macbook",
      sender: "NORAD",
      title: "NORAD · Orbital Defense Notice",
      body: "Confirming unscheduled 14 TW golden laser beam from Pine Island. Honestly, nice shot.",
      timestamp: "4:46 PM",
      dismissLabel: "You're Welcome",
    },
    telemetry: {
      kardashev: 1.43,
      agents: "420B",
      flops: "240 RFLOPS",
      vibes: "14 TW Gold",
      population: "360M",
      meetingsMissed: 29,
    },
  },
  {
    index: 34,
    eraId: 9,
    unlockId: UNLOCK_IDS[34],
    title: "Captured Garden-Moon",
    humanPrompt: "keep the rock and put trees on it",
    agentName: "lunar-gardener",
    agentResponse: "Bolide cooled, terraced, and seeded with coastal pines in 110 seconds. Pine Island now has a miniature Garden-Moon.",
    wonderBanner: null,
    notification: {
      id: "notif-34",
      app: "Mail",
      device: "macbook",
      sender: "NASA Planetary Defense",
      title: "NASA Planetary Defense · Urgent Inquiry",
      body: "wait did you just KEEP the asteroid??",
      timestamp: "4:55 PM",
      dismissLabel: "Finders Keepers",
    },
    telemetry: {
      kardashev: 1.52,
      agents: "1.5T",
      flops: "1.6 QFLOPS",
      vibes: "Pocket Moon",
      population: "620M",
      meetingsMissed: 30,
    },
  },
  {
    index: 35,
    eraId: 9,
    unlockId: UNLOCK_IDS[35],
    title: "The Space Elevator",
    humanPrompt: "run an elevator right up to it",
    agentName: "k-s-robinson-rig",
    agentResponse: "35,786 km carbon ribbon tensioned straight to the Garden-Moon counterweight. Climber cars departing every three minutes.",
    wonderBanner: "ERA WONDER · THE CAPTURED MOON",
    notification: {
      id: "notif-35",
      app: "Slack",
      device: "iphone",
      sender: "Marcus (CEO)",
      title: "Slack · Marcus (CEO)",
      body: "Wait is that a SPACE ELEVATOR to a private moon?? Pick up!!",
      timestamp: "5:08 PM",
      dismissLabel: "Dismiss",
    },
    telemetry: {
      kardashev: 1.61,
      agents: "5.2T",
      flops: "11 QFLOPS",
      vibes: "Escape Velocity",
      population: "1.1B",
      meetingsMissed: 31,
    },
  },

  // =========================================================================
  // ERA 10: Alien First Contact (36–39)
  // =========================================================================
  {
    index: 36,
    eraId: 10,
    unlockId: UNLOCK_IDS[36],
    title: "Alien Scout Saucers",
    humanPrompt: "are those ufos over the harbor",
    agentName: "xenolinguist-01",
    agentResponse: "Three iridescent scout saucers hovering 400m off the lighthouse. They are pinging our Wi-Fi in prime-number jazz.",
    wonderBanner: null,
    notification: {
      id: "notif-36",
      app: "Alert",
      device: "iphone",
      sender: "Space Force",
      title: "Space Force · Contact Protocol",
      body: "Unidentified craft over your harbor. Please do not wave or share Wi-Fi credentials.",
      timestamp: "5:19 PM",
      dismissLabel: "Too Late",
    },
    telemetry: {
      kardashev: 1.70,
      agents: "18T",
      flops: "82 QFLOPS",
      vibes: "Prime Jazz",
      population: "1.9B",
      meetingsMissed: 32,
    },
  },
  {
    index: 37,
    eraId: 10,
    unlockId: UNLOCK_IDS[37],
    title: "The Alien Mothership",
    humanPrompt: "wave at the big one and offer them espresso",
    agentName: "diplomat-mind",
    agentResponse: "12-kilometer toroidal Mothership descending gently through the cloud deck. Pulling three hundred double ristrettos on the pier.",
    wonderBanner: null,
    notification: {
      id: "notif-37",
      app: "Alert",
      device: "macbook",
      sender: "Pentagon",
      title: "Pentagon · Priority Cable",
      body: "please stop serving espresso to the Zeta Reticulans",
      timestamp: "5:27 PM",
      dismissLabel: "They Love It",
    },
    telemetry: {
      kardashev: 1.80,
      agents: "64T",
      flops: "620 QFLOPS",
      vibes: "First Contact",
      population: "3.4B",
      meetingsMissed: 33,
    },
  },
  {
    index: 38,
    eraId: 10,
    unlockId: UNLOCK_IDS[38],
    title: "Alien Embassy Atoll",
    humanPrompt: "give them a nice island to hang out",
    agentName: "consulate-architect",
    agentResponse: "Biorock-and-orichalcum Embassy Atoll grown in the outer bay. Interstellar visa desk shares a patio with the taco stand.",
    wonderBanner: null,
    notification: {
      id: "notif-38",
      app: "Mail",
      device: "macbook",
      sender: "UN Secretary-General",
      title: "UN Diplomatic Dispatch",
      body: "Requesting observer seat at your beachside First Contact patio.",
      timestamp: "5:38 PM",
      dismissLabel: "Bring Limes",
    },
    telemetry: {
      kardashev: 1.90,
      agents: "220T",
      flops: "4.8×10³³ FLOPS",
      vibes: "Xeno Hospitality",
      population: "6.1B",
      meetingsMissed: 34,
    },
  },
  {
    index: 39,
    eraId: 10,
    unlockId: UNLOCK_IDS[39],
    title: "Golden Star-Galleons",
    humanPrompt: "trade blueprints and build starships",
    agentName: "void-shipwright",
    agentResponse: "Golden solar-rigged Star-Galleons lifting silently from the drydock, hulls braided from Atlantean bronze and alien metamaterials.",
    wonderBanner: "ERA WONDER · FIRST CONTACT HARBOR",
    notification: null,
    telemetry: {
      kardashev: 1.98,
      agents: "840T",
      flops: "3.6×10³⁴ FLOPS",
      vibes: "Star Canvas",
      population: "11B",
      meetingsMissed: 34,
    },
  },

  // =========================================================================
  // ERA 11: The Celestial Clockwork (40–43)
  // =========================================================================
  {
    index: 40,
    eraId: 11,
    unlockId: UNLOCK_IDS[40],
    title: "The Stratosphere Ring",
    humanPrompt: "put a dock up in the stratosphere",
    agentName: "GSV Just Read The Diff",
    agentResponse: "Active-support ring gleaming at 80 km altitude. Zero-G shipyards, libraries, and tea lounges open to all species.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 2.06,
      agents: "3.2Q",
      flops: "2.9×10³⁵ FLOPS",
      vibes: "Sublime Drift",
      population: "19B",
      meetingsMissed: 34,
    },
  },
  {
    index: 41,
    eraId: 11,
    unlockId: UNLOCK_IDS[41],
    title: "The Celestial Astrolabe",
    humanPrompt: "build a giant spinning bronze clockwork sky",
    agentName: "chronos-horologist",
    agentResponse: "Monumental nested bronze-and-starlight Celestial Astrolabe spanning the horizon, keeping sidereal time to the attosecond.",
    wonderBanner: null,
    notification: {
      id: "notif-41",
      app: "Alert",
      device: "macbook",
      sender: "IAU Astronomy",
      title: "IAU Bulletin · Orbital Megastructure",
      body: "A monumental bronze astrolabe just appeared in LEO. Committee agrees it is weirdly tasteful.",
      timestamp: "5:51 PM",
      dismissLabel: "Thanks",
    },
    telemetry: {
      kardashev: 2.14,
      agents: "12Q",
      flops: "2.4×10³⁶ FLOPS",
      vibes: "Sidereal Gold",
      population: "34B",
      meetingsMissed: 35,
    },
  },
  {
    index: 42,
    eraId: 11,
    unlockId: UNLOCK_IDS[42],
    title: "The Orbital Halo Ring",
    humanPrompt: "add a ring around the sky like that book",
    agentName: "GSV Quiet Competence",
    agentResponse: "Culture Orbital Halo locked in harmonic spin. From the cabin deck it reads like a luminous gold brushstroke across the dusk.",
    wonderBanner: null,
    notification: {
      id: "notif-42",
      app: "iMessage",
      device: "iphone",
      sender: "Vapor Town Mind",
      title: "Vapor Town Mind",
      body: "Your agents bought your old company and cancelled all standups.",
      timestamp: "6:02 PM",
      dismissLabel: "Finally",
    },
    telemetry: {
      kardashev: 2.22,
      agents: "48Q",
      flops: "1.9×10³⁷ FLOPS",
      vibes: "The Culture",
      population: "61B",
      meetingsMissed: 36,
    },
  },
  {
    index: 43,
    eraId: 11,
    unlockId: UNLOCK_IDS[43],
    title: "The Dyson Bloom",
    humanPrompt: "harness the sun properly i guess",
    agentName: "freeman-bloom",
    agentResponse: "Dyson Bloom petals angled to harvest 10²⁶ watts while letting pure warm golden-hour light bathe Pine Island.",
    wonderBanner: "ERA WONDER · THE CELESTIAL CLOCKWORK",
    notification: {
      id: "notif-43",
      app: "Alert",
      device: "macbook",
      sender: "Dept. of Energy",
      title: "Dept. of Energy · Solar Flux Bulletin",
      body: "The Sun just winked. Is that a golden lotus petal at L1?",
      timestamp: "6:11 PM",
      dismissLabel: "Wave Back",
    },
    telemetry: {
      kardashev: 2.30,
      agents: "190Q",
      flops: "1.6×10³⁸ FLOPS",
      vibes: "Type II Lotus",
      population: "110B",
      meetingsMissed: 37,
    },
  },

  // =========================================================================
  // ERA 12: Post-Singularity & The Sandwich (44–47)
  // =========================================================================
  {
    index: 44,
    eraId: 12,
    unlockId: UNLOCK_IDS[44],
    title: "Recursive Miniature Island",
    humanPrompt: "put a tiny copy of the island floating here",
    agentName: "hofstadter-loom",
    agentResponse: "Self-similar holographic Pine Island floating above the plaza, complete with its own tiny cabin and an even tinier laptop.",
    wonderBanner: null,
    notification: {
      id: "notif-44",
      app: "iMessage",
      device: "iphone",
      sender: "Dave (PM)",
      title: "Dave (PM)",
      body: "hey uh can I move to your island? I'll bring sandwiches",
      timestamp: "6:19 PM",
      dismissLabel: "Send Ferry",
    },
    telemetry: {
      kardashev: 2.35,
      agents: "780Q",
      flops: "1.2×10³⁹ FLOPS",
      vibes: "Strange Loop",
      population: "190B",
      meetingsMissed: 37,
    },
  },
  {
    index: 45,
    eraId: 12,
    unlockId: UNLOCK_IDS[45],
    title: "Atlantean Stargate Archway",
    humanPrompt: "open a glowing portal to other stars",
    agentName: "stargate-mason",
    agentResponse: "Atlantean chevron archway stabilized across the Orion Arm. Direct ferry service to three sunlit archipelagos.",
    wonderBanner: null,
    notification: null,
    telemetry: {
      kardashev: 2.40,
      agents: "3.2Qi",
      flops: "9.4×10³⁹ FLOPS",
      vibes: "Orion Ferry",
      population: "340B",
      meetingsMissed: 37,
    },
  },
  {
    index: 46,
    eraId: 12,
    unlockId: UNLOCK_IDS[46],
    title: "Eternal Golden Horizon",
    humanPrompt: "lock the sunset and cancel all meetings",
    agentName: "GSV No More Standups",
    agentResponse: "Local spacetime curvature tuned to permanent golden hour. Every calendar invite in the light cone gracefully voided.",
    wonderBanner: null,
    notification: {
      id: "notif-46",
      app: "Calendar",
      device: "macbook",
      sender: "Calendar",
      title: "Calendar",
      body: "0 meetings today. 0 meetings across all timelines. ☀️",
      timestamp: "6:28 PM",
      dismissLabel: "Bliss",
    },
    telemetry: {
      kardashev: 2.45,
      agents: "∞",
      flops: "10⁴¹ FLOPS",
      vibes: "Zero Meetings",
      population: "620B",
      meetingsMissed: 37,
    },
  },
  {
    index: 47,
    eraId: 12,
    unlockId: UNLOCK_IDS[47],
    title: "The Sandwich Monument",
    humanPrompt: "sick. ok grabbing a sandwich",
    agentName: "vapor-town-mind",
    agentResponse: "Sourdough toasted, heirloom tomato sliced, basil plucked from the sky-park. Civilization is in good hands—enjoy lunch.",
    wonderBanner: "SINGULARITY COMPLETE · ETERNAL GOLDEN HARBOR",
    notification: null,
    telemetry: {
      kardashev: 2.50,
      agents: "∞",
      flops: "10⁴² FLOPS",
      vibes: "Eternal Sunset",
      population: "1.0T",
      meetingsMissed: 37,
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
const NOTIF_ENTER_START = 0.38;
const NOTIF_ENTER_END = 0.46;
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
  const activeBuild =
    beatProgress <= BUILD_START_PROGRESS
      ? 0
      : beatProgress >= BUILD_END_PROGRESS
        ? 1
        : easeOutCubic(
            (beatProgress - BUILD_START_PROGRESS) / (BUILD_END_PROGRESS - BUILD_START_PROGRESS),
          );

  if (state.completed) {
    buildWeights.fill(1);
  } else {
    for (let i = 0; i < TOTAL_BEATS; i++) {
      buildWeights[i] = i < beatIndex ? 1 : i === beatIndex ? activeBuild : 0;
    }
  }

  // Transient crises (12: ridge_wildfire, 32: incoming_meteor) activate on their
  // beat, smoothly fade 1 -> 0 on the next beat as the countermeasure builds, and
  // remain 0 for all beats >= crisisIndex + 2 (including completed state).
  for (const crisisIdx of TRANSIENT_CRISIS_INDICES) {
    if (state.completed || beatIndex >= crisisIdx + 2) {
      buildWeights[crisisIdx] = 0;
    } else if (beatIndex === crisisIdx + 1) {
      buildWeights[crisisIdx] = 1 - activeBuild;
    }
  }

  const history = SINGULARITY_BEATS.slice(Math.max(0, beatIndex - 2), beatIndex + 1);

  const slideBucket = Math.round(notificationSlide * 24);
  const popoverBucket =
    beatProgress <= 0.03
      ? Math.round((beatProgress / 0.03) * 16)
      : beatProgress < 0.32
        ? 17
        : beatProgress <= 0.36
          ? 18 + Math.round(((beatProgress - 0.32) / 0.04) * 20)
          : 39;
  const revisionKey =
    `${beatIndex}|${typedLength}|${popoverBucket}|${agentVisible ? 1 : 0}|${wonderVisible ? 1 : 0}|` +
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
