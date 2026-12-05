/**
 * The living side of the island, as pure functions of the island's clock:
 *
 *  - the islander's day (where they are along their shore path and what they
 *    are doing),
 *  - the sea life that passes through (whales, dolphins, a ship on the horizon),
 *  - and the visitor's own habitat record, kept in the browser, which lets the
 *    place change a little each day they come back.
 *
 * Everything here is deterministic. Two visitors looking at the same island
 * minute see the same whale; only the habitat record is personal.
 * No DOM, no Three.js, no clock or storage access.
 */

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function fract(x: number): number {
  return x - Math.floor(x);
}

function hash1(n: number): number {
  return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
}

function smooth(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function valueNoise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  return hash1(i) + (hash1(i + 1) - hash1(i)) * smooth(f);
}

function hourOfDay(worldMs: number): number {
  const safe = Number.isFinite(worldMs) ? worldMs : 0;
  return (((safe / MS_PER_HOUR) % 24) + 24) % 24;
}

// ---------------------------------------------------------------------------
// The islander's day
// ---------------------------------------------------------------------------

export type IslanderActivity = "indoors" | "walking" | "wandering" | "fishing" | "fireside";

export interface IslanderState {
  readonly activity: IslanderActivity;
  /** Position along the shore path, 0 (cabin end) to 1 (the point). */
  readonly pathPosition: number;
  /** Whether the figure is outside and should be drawn. */
  readonly outside: boolean;
  readonly carriesLantern: boolean;
  /** Campfire brightness, 0 to 1. */
  readonly fire: number;
  /** Cabin window glow, 0 to 1. */
  readonly cabinLight: number;
  /** Chimney smoke, 0 to 1. */
  readonly smoke: number;
}

export const ISLANDER_CABIN = 0.1;
export const ISLANDER_FIRE = 0.5;
export const ISLANDER_POINT = 0.93;

interface DaySegment {
  readonly from: number;
  readonly to: number;
  readonly start: number;
  readonly end: number;
  readonly activity: IslanderActivity;
  /** Half-width of an idle meander about the segment's position. */
  readonly wander: number;
}

// One island day, hour by hour. Positions join end to start, so the islander
// never jumps: they walk everywhere they go.
const ISLANDER_DAY: ReadonlyArray<DaySegment> = [
  { from: 0, to: 5.75, start: ISLANDER_CABIN, end: ISLANDER_CABIN, activity: "indoors", wander: 0 },
  { from: 5.75, to: 6.1, start: ISLANDER_CABIN, end: 0.42, activity: "walking", wander: 0 },
  { from: 6.1, to: 7.4, start: 0.42, end: 0.42, activity: "wandering", wander: 0.16 },
  { from: 7.4, to: 7.8, start: 0.42, end: ISLANDER_POINT, activity: "walking", wander: 0 },
  { from: 7.8, to: 11.4, start: ISLANDER_POINT, end: ISLANDER_POINT, activity: "fishing", wander: 0 },
  { from: 11.4, to: 11.9, start: ISLANDER_POINT, end: ISLANDER_CABIN, activity: "walking", wander: 0 },
  { from: 11.9, to: 13.4, start: ISLANDER_CABIN, end: ISLANDER_CABIN, activity: "indoors", wander: 0 },
  { from: 13.4, to: 13.8, start: ISLANDER_CABIN, end: 0.6, activity: "walking", wander: 0 },
  { from: 13.8, to: 18.4, start: 0.6, end: 0.6, activity: "wandering", wander: 0.28 },
  { from: 18.4, to: 18.7, start: 0.6, end: ISLANDER_FIRE, activity: "walking", wander: 0 },
  { from: 18.7, to: 21.6, start: ISLANDER_FIRE, end: ISLANDER_FIRE, activity: "fireside", wander: 0 },
  { from: 21.6, to: 21.95, start: ISLANDER_FIRE, end: 0.86, activity: "walking", wander: 0 },
  { from: 21.95, to: 22.4, start: 0.86, end: ISLANDER_CABIN, activity: "walking", wander: 0 },
  { from: 22.4, to: 24, start: ISLANDER_CABIN, end: ISLANDER_CABIN, activity: "indoors", wander: 0 },
];

function ramp(hour: number, on: number, full: number, fade: number, off: number): number {
  if (hour <= on || hour >= off) return 0;
  if (hour < full) return smooth((hour - on) / (full - on));
  if (hour > fade) return 1 - smooth((hour - fade) / (off - fade));
  return 1;
}

/** What the islander is doing at this island instant. */
export function islanderAt(worldMs: number): IslanderState {
  const hour = hourOfDay(worldMs);
  const segment =
    ISLANDER_DAY.find((s) => hour >= s.from && hour < s.to) ?? ISLANDER_DAY[0]!;
  const t = smooth((hour - segment.from) / (segment.to - segment.from));
  let pathPosition = segment.start + (segment.end - segment.start) * t;
  if (segment.wander > 0) {
    // A slow meander that eases in and out at the ends of the segment, so the
    // walk that follows starts from where the meander left off.
    const span = segment.to - segment.from;
    const edge = smooth(Math.min(hour - segment.from, segment.to - hour) / Math.min(0.2, span / 2));
    const seconds = (Number.isFinite(worldMs) ? worldMs : 0) / 1000;
    pathPosition += (valueNoise1(seconds / 55) * 2 - 1) * segment.wander * edge;
  }
  const evening = ramp(hour, 18.0, 18.6, 22.6, 23.2);
  const morning = ramp(hour, 5.2, 5.5, 6.2, 6.8);
  return {
    activity: segment.activity,
    pathPosition: clamp(pathPosition, 0, 1),
    outside: segment.activity !== "indoors",
    carriesLantern: hour >= 21.55 && hour < 22.4,
    fire: ramp(hour, 18.72, 18.9, 22.8, 23.6),
    cabinLight: Math.max(evening, morning),
    smoke: Math.max(ramp(hour, 11.9, 12.1, 13.3, 13.6), ramp(hour, 5.4, 5.6, 6.6, 7.0), evening * 0.6),
  };
}

// ---------------------------------------------------------------------------
// Sea life: rare, scheduled by the island's clock, the same for everyone
// ---------------------------------------------------------------------------

export interface WhaleSighting {
  /** Seconds since the whale first surfaced. */
  readonly ageSec: number;
  readonly durationSec: number;
  readonly x: number;
  readonly z: number;
  /** Heading in radians about +Y; the whale travels along it at WHALE_SPEED. */
  readonly heading: number;
  /** A breach (leap clear of the water) rather than a quiet roll and blow. */
  readonly breaches: boolean;
}

export interface DolphinPod {
  readonly ageSec: number;
  readonly durationSec: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly toX: number;
  readonly toZ: number;
  readonly count: number;
}

export interface HorizonShip {
  /** Progress along its passage, 0 to 1. */
  readonly progress: number;
  readonly fromX: number;
  readonly toX: number;
  readonly z: number;
}

export interface SeaLife {
  readonly whale: WhaleSighting | null;
  readonly dolphins: DolphinPod | null;
  readonly ship: HorizonShip | null;
  /** Shooting stars per minute expected tonight: showers raise it. */
  readonly meteorRate: number;
  readonly meteorShower: string | null;
}

export const WHALE_SLOT_MS = 20 * 60_000;
export const WHALE_DURATION_SEC = 150;
export const DOLPHIN_SLOT_MS = 13 * 60_000;
export const DOLPHIN_DURATION_SEC = 75;
export const SHIP_SLOT_MS = 90 * 60_000;

function slotEvent(
  worldMs: number,
  slotMs: number,
  durationSec: number,
  chance: number,
  salt: number,
): { ageSec: number; slot: number } | null {
  const slot = Math.floor(worldMs / slotMs);
  if (hash1(slot * 1.37 + salt) >= chance) return null;
  const startMs = slot * slotMs + hash1(slot * 2.11 + salt + 7) * (slotMs - durationSec * 1000);
  const ageSec = (worldMs - startMs) / 1000;
  return ageSec >= 0 && ageSec < durationSec ? { ageSec, slot } : null;
}

// Meteor showers by island calendar: [month (0-based), first day, last day, name, per-minute rate].
const METEOR_SHOWERS: ReadonlyArray<readonly [number, number, number, string, number]> = [
  [0, 2, 4, "Quadrantids", 1.6],
  [3, 21, 23, "Lyrids", 0.9],
  [7, 10, 14, "Perseids", 2.2],
  [9, 20, 22, "Orionids", 0.9],
  [10, 16, 18, "Leonids", 0.8],
  [11, 12, 15, "Geminids", 2.4],
];

/** Scene units per second a surfacing whale travels. */
export const WHALE_SPEED = 0.24;

/**
 * Where a whale surfaces and which way it swims: across the open water of the
 * left window, broadside to the desk, so that the middle of its visit is the
 * middle of the view.
 */
function whaleTrack(slot: number): { x: number; z: number; heading: number } {
  const side = hash1(slot * 5.9 + 3) < 0.5 ? 1 : -1;
  const heading = side * (Math.PI / 2) + (hash1(slot * 7.3 + 5) - 0.5) * 0.5;
  const half = (WHALE_SPEED * WHALE_DURATION_SEC) / 2;
  const cx = -98 + (hash1(slot * 3.3 + 1) - 0.5) * 8;
  const cz = -212 - hash1(slot * 4.7 + 2) * 36;
  return {
    x: cx - Math.sin(heading) * half,
    z: cz - Math.cos(heading) * half,
    heading,
  };
}

/** Sea life and sky events at an island instant. `daylight` gates the animals. */
export function seaLifeAt(worldMs: number, daylight = 1): SeaLife {
  const safe = Number.isFinite(worldMs) ? worldMs : 0;
  const light = clamp(daylight, 0, 1);

  let whale: WhaleSighting | null = null;
  const w = light > 0.12 ? slotEvent(safe, WHALE_SLOT_MS, WHALE_DURATION_SEC, 0.34, 3.1) : null;
  if (w) {
    whale = {
      ageSec: w.ageSec,
      durationSec: WHALE_DURATION_SEC,
      ...whaleTrack(w.slot),
      breaches: hash1(w.slot * 6.1 + 4) < 0.3,
    };
  }

  let dolphins: DolphinPod | null = null;
  const d = light > 0.2 ? slotEvent(safe, DOLPHIN_SLOT_MS, DOLPHIN_DURATION_SEC, 0.3, 11.7) : null;
  if (d) {
    // Either across the open left window or down the channel by the sailboat.
    const left = hash1(d.slot * 2.9 + 5) < 0.5;
    const flip = hash1(d.slot * 3.7 + 6) < 0.5 ? 1 : -1;
    const cx = left ? -105 : 86;
    const cz = left ? -205 : -200;
    dolphins = {
      ageSec: d.ageSec,
      durationSec: DOLPHIN_DURATION_SEC,
      fromX: cx - 46 * flip,
      fromZ: cz - 12 * flip,
      toX: cx + 46 * flip,
      toZ: cz + 12 * flip,
      count: 3 + Math.floor(hash1(d.slot * 4.1 + 8) * 3),
    };
  }

  let ship: HorizonShip | null = null;
  const shipSlot = Math.floor(safe / SHIP_SLOT_MS);
  if (hash1(shipSlot * 1.91 + 23.4) < 0.55) {
    const eastbound = hash1(shipSlot * 2.3 + 9) < 0.5;
    ship = {
      progress: (safe - shipSlot * SHIP_SLOT_MS) / SHIP_SLOT_MS,
      // From beyond the left edge of the view to behind the laptop, or back.
      fromX: eastbound ? -1150 : 150,
      toX: eastbound ? 150 : -1150,
      z: -1040,
    };
  }

  const date = new Date(safe);
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const shower = METEOR_SHOWERS.find(([m, a, b]) => m === month && day >= a && day <= b);
  return {
    whale,
    dolphins,
    ship,
    meteorRate: shower ? shower[4] : 0.8,
    meteorShower: shower ? shower[3] : null,
  };
}

// ---------------------------------------------------------------------------
// The visitor's habitat record
// ---------------------------------------------------------------------------

export const HABITAT_STORAGE_KEY = "vapor.habitat";
export const HABITAT_VERSION = 1;
const MAX_LOG_ENTRIES = 48;
const MAX_SIGHTING_KINDS = 32;
const MAX_KEY_LENGTH = 40;

export interface HabitatSighting {
  readonly count: number;
  readonly firstMs: number;
  readonly lastMs: number;
}

export interface HabitatLogEntry {
  /** Island time of the entry in ms. */
  readonly t: number;
  readonly kind: string;
}

/**
 * What the browser remembers about this visitor's island. The envelope is
 * versioned and open: `traits` holds any named number, string or boolean, and
 * `extra` carries fields this version does not know, so a newer or older build
 * can read the same record without losing anything.
 */
export interface HabitatState {
  readonly v: number;
  /** Island time of the first visit. */
  readonly createdMs: number;
  /** Island time of the latest visit. */
  readonly lastSeenMs: number;
  readonly visits: number;
  /** Distinct island days on which the visitor came by. */
  readonly daysSeen: number;
  /** Island day number (days since epoch) of the latest visit. */
  readonly lastDay: number;
  readonly traits: Readonly<Record<string, number | string | boolean>>;
  readonly sightings: Readonly<Record<string, HabitatSighting>>;
  readonly log: ReadonlyArray<HabitatLogEntry>;
  readonly extra: Readonly<Record<string, unknown>>;
}

const MAX_TRAITS = 64;

const KNOWN_KEYS = new Set([
  "v",
  "createdMs",
  "lastSeenMs",
  "visits",
  "daysSeen",
  "lastDay",
  "traits",
  "sightings",
  "log",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function countOr(value: unknown, fallback: number): number {
  return Math.max(0, Math.min(1e9, Math.floor(finiteOr(value, fallback))));
}

// Keys become properties of plain objects, so anything Object.prototype already
// answers to ("__proto__", "constructor", "toString", ...) is refused.
function safeKey(key: string): boolean {
  return key.length > 0 && key.length <= MAX_KEY_LENGTH && !(key in Object.prototype);
}

/**
 * The version a stored record claims, or 0 when it claims none. A record from a
 * newer version than this code may hold things this code would drop, so the
 * host reads it but must not write it back.
 */
export function storedHabitatVersion(raw: unknown): number {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return 0;
    }
  }
  if (!isRecord(value)) return 0;
  const v = value["v"];
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

export function newHabitat(nowMs: number): HabitatState {
  const now = finiteOr(nowMs, 0);
  return {
    v: HABITAT_VERSION,
    createdMs: now,
    lastSeenMs: now,
    visits: 0,
    daysSeen: 0,
    lastDay: Number.MIN_SAFE_INTEGER,
    traits: {},
    sightings: {},
    log: [],
    extra: {},
  };
}

/**
 * Reads a stored record. Anything malformed is repaired field by field rather
 * than discarded, and a missing or unreadable record becomes a fresh one.
 */
export function parseHabitat(raw: unknown, nowMs: number): HabitatState {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return newHabitat(nowMs);
    }
  }
  if (!isRecord(value)) return newHabitat(nowMs);
  const fresh = newHabitat(nowMs);

  const traits: Record<string, number | string | boolean> = {};
  if (isRecord(value["traits"])) {
    for (const [key, item] of Object.entries(value["traits"]).slice(0, MAX_TRAITS)) {
      if (!safeKey(key)) continue;
      if (typeof item === "boolean" || (typeof item === "number" && Number.isFinite(item))) {
        traits[key] = item;
      } else if (typeof item === "string") {
        traits[key] = item.slice(0, 200);
      }
    }
  }

  const sightings: Record<string, HabitatSighting> = {};
  if (isRecord(value["sightings"])) {
    for (const [key, item] of Object.entries(value["sightings"]).slice(0, MAX_SIGHTING_KINDS)) {
      if (!safeKey(key) || !isRecord(item)) continue;
      const count = countOr(item["count"], 0);
      if (count === 0) continue;
      const firstMs = finiteOr(item["firstMs"], fresh.createdMs);
      sightings[key] = { count, firstMs, lastMs: Math.max(firstMs, finiteOr(item["lastMs"], firstMs)) };
    }
  }

  const log: HabitatLogEntry[] = [];
  if (Array.isArray(value["log"])) {
    for (const item of value["log"].slice(-MAX_LOG_ENTRIES)) {
      if (!isRecord(item) || typeof item["kind"] !== "string" || !safeKey(item["kind"])) continue;
      log.push({ t: finiteOr(item["t"], fresh.createdMs), kind: item["kind"] });
    }
  }

  const extra: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (!KNOWN_KEYS.has(key) && safeKey(key)) extra[key] = item;
  }

  const createdMs = finiteOr(value["createdMs"], fresh.createdMs);
  const visits = countOr(value["visits"], 0);
  return {
    v: HABITAT_VERSION,
    createdMs,
    lastSeenMs: Math.max(createdMs, finiteOr(value["lastSeenMs"], createdMs)),
    visits,
    daysSeen: Math.min(visits, countOr(value["daysSeen"], 0)),
    lastDay: Math.floor(finiteOr(value["lastDay"], Number.MIN_SAFE_INTEGER)),
    traits,
    sightings,
    log,
    extra,
  };
}

export function serializeHabitat(state: HabitatState): string {
  return JSON.stringify({
    ...state.extra,
    v: state.v,
    createdMs: state.createdMs,
    lastSeenMs: state.lastSeenMs,
    visits: state.visits,
    daysSeen: state.daysSeen,
    lastDay: state.lastDay,
    traits: state.traits,
    sightings: state.sightings,
    log: state.log,
  });
}

function withLog(state: HabitatState, t: number, kind: string): ReadonlyArray<HabitatLogEntry> {
  return [...state.log, { t, kind }].slice(-MAX_LOG_ENTRIES);
}

/** Records one visit at island time `nowMs`: a new island day counts once. */
export function recordVisit(state: HabitatState, nowMs: number): HabitatState {
  const now = finiteOr(nowMs, state.lastSeenMs);
  const day = Math.floor(now / MS_PER_DAY);
  // Only a later day counts: a clock set back and forth must not earn days.
  const newDay = day > state.lastDay;
  return {
    ...state,
    lastSeenMs: Math.max(state.lastSeenMs, now),
    visits: state.visits + 1,
    daysSeen: state.daysSeen + (newDay ? 1 : 0),
    lastDay: Math.max(state.lastDay, day),
    log: newDay ? withLog(state, now, "visit") : state.log,
  };
}

/** Records having watched something happen (a whale, an aurora). */
export function recordSighting(state: HabitatState, kind: string, nowMs: number): HabitatState {
  if (!safeKey(kind)) return state;
  const now = finiteOr(nowMs, state.lastSeenMs);
  const before = Object.hasOwn(state.sightings, kind) ? state.sightings[kind] : undefined;
  if (!before && Object.keys(state.sightings).length >= MAX_SIGHTING_KINDS) return state;
  return {
    ...state,
    sightings: {
      ...state.sightings,
      [kind]: before
        ? { count: before.count + 1, firstMs: before.firstMs, lastMs: Math.max(before.lastMs, now) }
        : { count: 1, firstMs: now, lastMs: now },
    },
    log: withLog(state, now, kind),
  };
}

/** How the island has grown for this visitor. Every field only ever increases. */
export interface HabitatGrowth {
  /** Stones on the cairn by the fire: one per island day visited, up to nine. */
  readonly cairnStones: number;
  /** Lanterns along the shore path: one for every two days visited, up to six. */
  readonly pathLanterns: number;
  /** The cabin gains a second lit window after three days. */
  readonly secondWindow: boolean;
  /** A pennant flies from the sailboat's masthead after five days. */
  readonly pennant: boolean;
  /** The garden beside the cabin, 0 to 1, over three weeks since the first visit. */
  readonly garden: number;
  /** How far Vapor Town has grown: a new building is finished every other day visited, up to three. */
  readonly town: number;
}

export function habitatGrowth(state: HabitatState): HabitatGrowth {
  const days = Math.max(0, state.daysSeen);
  const ageDays = Math.max(0, (state.lastSeenMs - state.createdMs) / MS_PER_DAY);
  return {
    cairnStones: Math.min(9, days),
    pathLanterns: Math.min(6, Math.floor(days / 2)),
    secondWindow: days >= 3,
    pennant: days >= 5,
    garden: clamp(ageDays / 21, 0, 1),
    town: Math.min(3, Math.floor(days / 2)),
  };
}

/** Sets one named trait, leaving the rest of the record as it was. */
export function setTrait(
  state: HabitatState,
  key: string,
  value: number | string | boolean,
): HabitatState {
  if (!safeKey(key)) return state;
  if (typeof value === "number" && !Number.isFinite(value)) return state;
  if (!Object.hasOwn(state.traits, key) && Object.keys(state.traits).length >= MAX_TRAITS) return state;
  return { ...state, traits: { ...state.traits, [key]: value } };
}

const SIGHTING_NAMES: Readonly<Record<string, string>> = {
  whale: "a whale",
  dolphins: "dolphins",
  ship: "a ship on the horizon",
  aurora: "the aurora",
  storm: "a squall with lightning",
  meteors: "a meteor shower",
  market: "market day in the square",
  festival: "the full-moon festival",
  fleet: "the fishing boats putting out",
};

export interface HabitatJournal {
  readonly day: number;
  readonly visits: number;
  readonly sightingCount: number;
  /** Short plain sentences for the journal panel. */
  readonly lines: ReadonlyArray<string>;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** The visitor's record in words: how long they have been coming and what they have seen. */
export function describeHabitat(state: HabitatState): HabitatJournal {
  const growth = habitatGrowth(state);
  const day = Math.max(1, state.daysSeen);
  const lines: string[] = [`Day ${day} on the island · ${plural(state.visits, "visit", "visits")}`];

  const grown: string[] = [];
  if (growth.cairnStones > 0) grown.push(`a cairn of ${plural(growth.cairnStones, "stone", "stones")}`);
  if (growth.pathLanterns > 0) grown.push(plural(growth.pathLanterns, "path lantern", "path lanterns"));
  if (growth.secondWindow) grown.push("a second lit window");
  if (growth.pennant) grown.push("a pennant on the sloop");
  if (growth.garden > 0.05) grown.push("a garden coming up by the cabin");
  if (growth.town > 0) grown.push(`${plural(growth.town, "new house", "new houses")} in Vapor Town`);
  lines.push(grown.length > 0 ? `So far: ${grown.join(", ")}.` : "The island is as you found it.");

  const next =
    growth.pathLanterns === 0
      ? "a lantern on the shore path"
      : !growth.secondWindow
        ? "a second window in the cabin"
        : !growth.pennant
          ? "a pennant on the sloop"
          : growth.town < 3
            ? "the house going up in Vapor Town"
            : growth.cairnStones < 9
              ? "another stone on the cairn"
              : null;
  if (next) lines.push(`Come back another day: ${next} is next.`);

  const seen = Object.entries(state.sightings)
    .filter(([, s]) => s.count > 0)
    .sort((a, b) => b[1].lastMs - a[1].lastMs)
    .slice(0, 6)
    .map(([kind, s]) => `${Object.hasOwn(SIGHTING_NAMES, kind) ? SIGHTING_NAMES[kind] : kind}${s.count > 1 ? ` ×${s.count}` : ""}`);
  lines.push(
    seen.length > 0
      ? `Seen: ${seen.join(", ")}.`
      : "Nothing rare seen yet. Whales and dolphins pass by day; watch the open water.",
  );
  const sightingCount = Object.values(state.sightings).reduce((sum, s) => sum + s.count, 0);
  return { day, visits: state.visits, sightingCount, lines };
}
