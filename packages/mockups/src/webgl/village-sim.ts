/**
 * The people of Vapor Town.
 *
 * Every villager has a home, a trade and a day: fishers put out before dawn
 * and land their catch mid-morning, the baker's oven is lit at four, children
 * go to school on weekdays and play until dusk, the lamplighter walks the
 * streets as the light goes, and on the night of a full moon the town gathers
 * in the square. People change their minds with the weather: rain empties the
 * square into the tavern and a squall keeps the boats in harbour.
 *
 * It is a discrete-event simulation. Each agent holds one action with an end
 * time; when it ends the agent decides what to do next from the time, the
 * calendar, the weather and what the rest of the town is doing. Between
 * events nothing is computed, so a whole day costs a few thousand decisions
 * and a frame costs a few interpolations.
 *
 * It is deterministic. At 03:30 every night the whole town is at home asleep,
 * so the state at any moment follows from the plan, the weather since that
 * anchor, and nothing else: reloading the page, or jumping the clock, lands
 * on the same town a visitor who stayed would see.
 */
import type { TownPlace, TownPlan } from "./village-plan.js";

const MS_PER_MIN = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
/** The hour of the nightly anchor, when everyone is at home asleep. */
export const VILLAGE_ANCHOR_HOUR = 3.5;

export interface Conditions {
  /** 0 in the dark, 1 in full daylight. */
  readonly daylight: number;
  /** Rain or snow falling on the town, 0 to 1. */
  readonly rain: number;
  /** A squall over the bay, 0 to 1. */
  readonly storm: number;
  readonly fog: number;
  /** Wind in metres per second. */
  readonly wind: number;
  /** How much of the Moon is lit, 0 to 1. */
  readonly moon: number;
  /** Whether the fire on the beach is burning. */
  readonly fire: boolean;
}
export type ConditionsAt = (worldMs: number) => Conditions;

export type Role =
  | "fisher"
  | "baker"
  | "innkeeper"
  | "shopkeeper"
  | "vendor"
  | "farmer"
  | "shepherd"
  | "lamplighter"
  | "priest"
  | "teacher"
  | "child"
  | "carpenter"
  | "elder"
  | "musician"
  | "watchman"
  | "townsfolk"
  | "cat";

export type Activity =
  | "sleep"
  | "inside"
  | "walk"
  | "stand"
  | "chat"
  | "sit"
  | "work"
  | "sell"
  | "shop"
  | "fish"
  | "mend"
  | "lamp"
  | "herd"
  | "play"
  | "dance"
  | "music"
  | "listen"
  | "sail"
  | "aboard"
  | "kite"
  | "wash"
  | "watch";

/** How an agent is moving when its action has a route. */
export type Gait = "walk" | "stroll" | "run" | "carry" | "herd" | "sail";

const GAIT_SPEED: Record<Gait, number> = {
  walk: 2.6,
  stroll: 1.5,
  run: 5.2,
  carry: 2.0,
  herd: 1.7,
  sail: 3.0,
};

interface Intent {
  readonly act: Activity;
  /** Place to do it at; -1 means "where I am". */
  readonly place: number;
  /** Absolute time the activity ends. */
  readonly until: number;
  /** Can be called off for the weather. */
  readonly fair?: boolean | undefined;
  readonly gait?: Gait | undefined;
  /** A node to go to instead of one of the place's spots. */
  readonly node?: number | undefined;
  /** What happens when the stay ends. */
  readonly effect?: Effect | undefined;
  /** Effect applied when the stay begins. */
  readonly onArrive?: Effect | undefined;
  /** Stay exactly this long after arriving, whenever that is. */
  readonly hold?: number | undefined;
}

type Effect =
  | { readonly kind: "lamp"; readonly lamp: number; readonly lit: boolean }
  | { readonly kind: "flock"; readonly out: boolean }
  | { readonly kind: "cast-off" }
  | { readonly kind: "landed" };

export interface Villager {
  readonly id: number;
  readonly role: Role;
  readonly home: number;
  readonly work: number;
  /** Boat this fisher crews, or -1. */
  readonly boat: number;
  readonly skipper: boolean;
  readonly child: boolean;
  /** 0 to 1, fixed for life: clothes, height, habits. */
  readonly trait: number;
  /** Whether a dog follows this person about. */
  readonly dog: boolean;
}

interface Agent extends Villager {
  node: number;
  act: Activity;
  startMs: number;
  endMs: number;
  route: number[] | null;
  routeLength: Float32Array | null;
  speed: number;
  gait: Gait;
  place: number;
  spot: number;
  hidden: boolean;
  follow: number;
  queue: Intent[];
  pending: Intent | null;
  effect: Effect | null;
  calls: number;
  faceNode: number;
  /** Outdoors by choice: the weather can send them in. */
  fair: boolean;
}

export interface AgentSample {
  x: number;
  y: number;
  z: number;
  /** Unit heading in the ground plane. */
  hx: number;
  hz: number;
  act: Activity;
  gait: Gait;
  visible: boolean;
  /** Scene units per second right now. */
  speed: number;
  /** Boat the agent is in, or -1. */
  aboard: number;
  /** Distance walked along the current route, for the stride. */
  stride: number;
}

export interface BoatSample {
  x: number;
  z: number;
  hx: number;
  hz: number;
  /** Under way rather than moored or lying to. */
  moving: boolean;
  /** At sea, away from its berth. */
  out: boolean;
  crew: number;
  fishing: boolean;
}

export interface VillageOptions {
  /** How far the town has grown for this visitor; unlocks staged buildings and their people. */
  readonly level?: number;
  readonly seed?: number;
}

function fract(x: number): number {
  return x - Math.floor(x);
}

function hash(a: number, b: number, c: number): number {
  return fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7 + 13.37) * 43758.5453123);
}

const dayOf = (ms: number): number => Math.floor(ms / MS_PER_DAY);
const hourOn = (day: number, hour: number): number => day * MS_PER_DAY + hour * MS_PER_HOUR;
/** 0 is Sunday, as in Date. */
export const weekdayOf = (day: number): number => (((day + 4) % 7) + 7) % 7;
export const isMarketDay = (day: number): boolean => weekdayOf(day) === 3 || weekdayOf(day) === 6;
export const isRestDay = (day: number): boolean => weekdayOf(day) === 0;
const isSchoolDay = (day: number): boolean => weekdayOf(day) >= 1 && weekdayOf(day) <= 5;

const foul = (c: Conditions): boolean => c.rain > 0.42 || c.storm > 0.45;
const seaworthy = (c: Conditions): boolean => c.storm < 0.3 && c.fog < 0.55 && c.wind < 11.5 && c.rain < 0.8;

export class VillageSim {
  readonly plan: TownPlan;
  readonly villagers: readonly Villager[];
  readonly boatCount: number;
  /** Simulation time reached. */
  simMs = Number.NaN;

  private readonly agents: Agent[] = [];
  private readonly level: number;
  private readonly seed: number;
  private readonly adjacency: number[][] = [];
  private readonly lengths: number[][] = [];
  private readonly trees = new Map<number, Int16Array>();
  private readonly occupied = new Map<number, number>();
  private readonly byKind = new Map<string, TownPlace[]>();
  private readonly lampLit: Uint8Array;
  private readonly boats: { skipper: number; crew: number[]; berth: number; ground: number }[] = [];
  private flockOut = false;
  private flockNode = -1;
  private readonly shepherd: number;
  private nextWatchMs = Number.NaN;
  private wasFoul = false;
  private fleetLandingMs = Number.NaN;
  private festivalDay = Number.NaN;
  private festivalOn = false;
  private readonly sunCache = new Map<number, { dawn: number; dusk: number }>();
  private conditionsAt: ConditionsAt = () => ({ daylight: 1, rain: 0, storm: 0, fog: 0, wind: 4, moon: 0.5, fire: false });

  constructor(plan: TownPlan, options: VillageOptions = {}) {
    this.plan = plan;
    this.level = options.level ?? 0;
    this.seed = options.seed ?? 7;
    for (let i = 0; i < plan.nodeCount; i++) {
      this.adjacency.push([]);
      this.lengths.push([]);
    }
    for (let i = 0; i < plan.edges.length; i += 2) {
      const a = plan.edges[i]!;
      const b = plan.edges[i + 1]!;
      const d = Math.hypot(
        plan.nodes[a * 3]! - plan.nodes[b * 3]!,
        plan.nodes[a * 3 + 1]! - plan.nodes[b * 3 + 1]!,
        plan.nodes[a * 3 + 2]! - plan.nodes[b * 3 + 2]!,
      );
      this.adjacency[a]!.push(b);
      this.lengths[a]!.push(d);
      this.adjacency[b]!.push(a);
      this.lengths[b]!.push(d);
    }
    for (const place of plan.places) {
      if (place.stage > this.level) continue;
      const list = this.byKind.get(place.kind) ?? [];
      list.push(place);
      this.byKind.set(place.kind, list);
    }
    this.lampLit = new Uint8Array(plan.lamps.length);
    this.populate();
    this.villagers = this.agents;
    this.boatCount = this.boats.length;
    this.shepherd = this.agents.findIndex((a) => a.role === "shepherd");
  }

  // ---- Who lives here ---------------------------------------------------------

  private kind(kind: string): TownPlace[] {
    return this.byKind.get(kind) ?? [];
  }

  private first(kind: string): number {
    return this.kind(kind)[0]?.id ?? -1;
  }

  private populate(): void {
    const homes = this.kind("house");
    if (homes.length === 0) return;
    let nextHome = 0;
    const add = (role: Role, options: { work?: number; boat?: number; skipper?: boolean; home?: number; dog?: boolean } = {}): number => {
      const id = this.agents.length;
      const home = options.home ?? homes[nextHome++ % homes.length]!.id;
      this.agents.push({
        id,
        role,
        home,
        work: options.work ?? -1,
        boat: options.boat ?? -1,
        skipper: options.skipper ?? false,
        child: role === "child",
        trait: hash(this.seed, id, 1),
        dog: options.dog ?? false,
        node: this.plan.places[home]!.door,
        act: "sleep",
        startMs: 0,
        endMs: 0,
        route: null,
        routeLength: null,
        speed: 0,
        gait: "walk",
        place: home,
        spot: -1,
        hidden: true,
        follow: -1,
        queue: [],
        pending: null,
        effect: null,
        calls: 0,
        faceNode: -1,
        fair: false,
      });
      return id;
    };
    const berths = this.plan.berths.map((b, i) => ({ b, i })).filter(({ b }) => b.stage <= this.level);
    const boatCount = Math.min(berths.length, 3 + (this.level >= 2 ? 1 : 0));
    for (let i = 0; i < boatCount; i++) {
      const skipper = add("fisher", { boat: i, skipper: true });
      const mate = add("fisher", { boat: i, home: this.agents[skipper]!.home });
      this.boats.push({ skipper, crew: [mate], berth: berths[i]!.i, ground: -1 });
    }
    add("baker", { work: this.first("bakery") });
    add("innkeeper", { work: this.first("tavern") });
    add("shopkeeper", { work: this.first("shop") });
    add("vendor");
    add("vendor");
    for (let i = 0; i < 3; i++) add("farmer");
    add("shepherd", { dog: true });
    add("lamplighter");
    add("priest", { work: this.first("chapel") });
    add("teacher", { work: this.first("school") });
    add("carpenter", { work: this.first("workshop") });
    add("carpenter", { work: this.first("boatshed") });
    for (let i = 0; i < 3; i++) add("elder");
    add("musician");
    add("watchman");
    for (let i = 0; i < 3 + Math.min(3, this.level); i++) add("townsfolk");
    // Children live with the families already housed.
    for (let i = 0; i < 5 + Math.min(2, this.level); i++) {
      add("child", { home: this.agents[(i * 5 + 2) % 14]!.home, dog: i === 0 });
    }
    add("cat", { home: this.first("tavern") >= 0 ? this.first("tavern") : homes[0]!.id });
    add("cat", { home: homes[Math.min(homes.length - 1, 4)]!.id });
  }

  // ---- Paths --------------------------------------------------------------------

  private tree(source: number, bySea: boolean): Int16Array {
    const key = source * 2 + (bySea ? 1 : 0);
    const cached = this.trees.get(key);
    if (cached) return cached;
    const n = this.plan.nodeCount;
    const sea = this.plan.sea;
    const distance = new Float64Array(n).fill(Infinity);
    const previous = new Int16Array(n).fill(-1);
    const done = new Uint8Array(n);
    distance[source] = 0;
    for (;;) {
      let best = -1;
      let bestDistance = Infinity;
      for (let i = 0; i < n; i++) {
        if (!done[i] && distance[i]! < bestDistance) {
          best = i;
          bestDistance = distance[i]!;
        }
      }
      if (best < 0) break;
      done[best] = 1;
      const next = this.adjacency[best]!;
      for (let k = 0; k < next.length; k++) {
        const to = next[k]!;
        // People keep to the land; boats keep to the water and their berths.
        const wet = sea[best] === 1 || sea[to] === 1;
        if (wet !== bySea) continue;
        const d = bestDistance + this.lengths[best]![k]!;
        if (d < distance[to]!) {
          distance[to] = d;
          previous[to] = best;
        }
      }
    }
    this.trees.set(key, previous);
    return previous;
  }

  /** Nodes from `from` to `to` inclusive, or null when there is no way. */
  private path(from: number, to: number, bySea: boolean): number[] | null {
    if (from === to) return [from];
    const previous = this.tree(from, bySea);
    if (previous[to]! < 0) return null;
    const out: number[] = [];
    for (let n = to; n !== from; n = previous[n]!) {
      out.push(n);
      if (out.length > this.plan.nodeCount) return null;
    }
    out.push(from);
    return out.reverse();
  }

  // ---- Time and the sky ----------------------------------------------------------

  private rnd(agent: Agent, day: number): number {
    return hash(this.seed + agent.id * 3.1, day, agent.calls++);
  }

  /** When the light comes and goes on a day, found from the sky itself. */
  private sun(day: number): { dawn: number; dusk: number } {
    const cached = this.sunCache.get(day);
    if (cached) return cached;
    let dawn = hourOn(day, 6);
    for (let h = 3.5; h <= 11; h += 1 / 6) {
      if (this.conditionsAt(hourOn(day, h)).daylight > 0.25) {
        dawn = hourOn(day, h);
        break;
      }
    }
    let dusk = hourOn(day, 20);
    for (let h = 23.5; h >= 13; h -= 1 / 6) {
      if (this.conditionsAt(hourOn(day, h)).daylight > 0.25) {
        dusk = hourOn(day, h);
        break;
      }
    }
    // Clamp to hours a town keeps even where the sun does not set or rise.
    const out = {
      dawn: Math.min(Math.max(dawn, hourOn(day, 4.4)), hourOn(day, 9.5)),
      dusk: Math.min(Math.max(dusk, hourOn(day, 15.5)), hourOn(day, 22.2)),
    };
    if (this.sunCache.size > 8) this.sunCache.clear();
    this.sunCache.set(day, out);
    return out;
  }

  private isFestival(day: number): boolean {
    if (this.festivalDay !== day) {
      this.festivalDay = day;
      const evening = this.conditionsAt(hourOn(day, 20));
      this.festivalOn = evening.moon > 0.98 && !foul(evening) && evening.fog < 0.6;
    }
    return this.festivalOn;
  }

  // ---- The event loop -----------------------------------------------------------

  /** Brings the town to a moment. Weather is read through `conditionsAt`. */
  advanceTo(worldMs: number, conditionsAt: ConditionsAt): void {
    if (!Number.isFinite(worldMs) || this.agents.length === 0) return;
    this.conditionsAt = conditionsAt;
    if (!(worldMs >= this.simMs) || worldMs - this.simMs > 30 * MS_PER_HOUR) this.bootstrap(worldMs);
    for (;;) {
      let next = this.nextWatchMs;
      let who = -1;
      for (const agent of this.agents) {
        if (agent.endMs < next) {
          next = agent.endMs;
          who = agent.id;
        }
      }
      if (next > worldMs) break;
      this.simMs = next;
      if (who < 0) this.watch(next);
      else this.finish(this.agents[who]!, next);
    }
    this.simMs = worldMs;
  }

  /** Tells the town the weather has just been changed by hand. */
  weatherChanged(): void {
    this.festivalDay = Number.NaN;
    this.sunCache.clear();
    if (Number.isFinite(this.simMs)) this.nextWatchMs = this.simMs;
  }

  private bootstrap(worldMs: number): void {
    let day = dayOf(worldMs);
    if (worldMs < hourOn(day, VILLAGE_ANCHOR_HOUR)) day -= 1;
    const anchor = hourOn(day, VILLAGE_ANCHOR_HOUR);
    this.simMs = anchor;
    this.occupied.clear();
    this.sunCache.clear();
    this.festivalDay = Number.NaN;
    this.fleetLandingMs = Number.NaN;
    const dark = this.conditionsAt(anchor).daylight < 0.2;
    this.lampLit.fill(dark ? 1 : 0);
    this.flockOut = false;
    this.flockNode = this.first("fold") >= 0 ? this.plan.places[this.first("fold")]!.door : -1;
    for (const boat of this.boats) boat.ground = -1;
    this.wasFoul = foul(this.conditionsAt(anchor));
    this.nextWatchMs = anchor + MS_PER_MIN;
    for (const agent of this.agents) {
      agent.node = this.plan.places[agent.home]!.door;
      agent.act = "sleep";
      agent.startMs = anchor;
      agent.endMs = this.wakeTime(agent, day);
      agent.route = null;
      agent.routeLength = null;
      agent.place = agent.home;
      agent.spot = -1;
      agent.hidden = true;
      agent.follow = -1;
      agent.queue = [];
      agent.pending = null;
      agent.effect = null;
      agent.calls = 0;
      agent.faceNode = -1;
      agent.fair = false;
    }
  }

  /** Once a minute the town looks at the sky. */
  private watch(now: number): void {
    this.nextWatchMs = (Math.floor(now / MS_PER_MIN) + 1) * MS_PER_MIN;
    const conditions = this.conditionsAt(now);
    const bad = foul(conditions);
    if (bad && !this.wasFoul) {
      for (const agent of this.agents) {
        if (!agent.fair || agent.follow >= 0) continue;
        this.cutShort(agent, now + hash(this.seed, agent.id, Math.floor(now / MS_PER_MIN)) * 20_000);
      }
    }
    // A squall sends the boats home.
    if (!seaworthy(conditions)) {
      for (const boat of this.boats) {
        const skipper = this.agents[boat.skipper]!;
        const outwardOrFishing =
          skipper.act === "fish" ||
          (skipper.act === "sail" &&
            (skipper.pending?.act === "fish" || skipper.queue.some((i) => i.act === "fish")));
        const alreadyRecalled =
          skipper.queue.length > 0 &&
          skipper.queue[0]!.effect?.kind === "landed" &&
          skipper.pending?.act !== "fish";
        if (boat.ground >= 0 && outwardOrFishing && !alreadyRecalled) {
          skipper.queue = this.landing(skipper, boat, now);
          skipper.pending = null;
          this.cutShort(skipper, now + 5000);
        }
      }
    }
    this.wasFoul = bad;
  }

  /** Ends an agent's action early: at once if standing, at the next node if moving. */
  private cutShort(agent: Agent, at: number): void {
    if (agent.endMs <= at) return;
    if (agent.route && agent.routeLength) {
      const covered = Math.max(0, (at - agent.startMs) / 1000) * agent.speed;
      let k = 1;
      while (k < agent.route.length - 1 && agent.routeLength[k]! < covered) k++;
      agent.route = agent.route.slice(0, k + 1);
      agent.routeLength = agent.routeLength.slice(0, k + 1);
      agent.node = agent.route[k]!;
      agent.endMs = agent.startMs + (agent.routeLength[k]! / agent.speed) * 1000;
      agent.pending = null;
    } else {
      agent.endMs = at;
    }
  }

  private finish(agent: Agent, now: number): void {
    const effect = agent.effect;
    agent.effect = null;
    if (agent.route) {
      agent.node = agent.route[agent.route.length - 1]!;
      agent.route = null;
      agent.routeLength = null;
    }
    if (effect) this.apply(agent, effect, now);
    this.decide(agent, now);
  }

  private apply(agent: Agent, effect: Effect, now: number): void {
    switch (effect.kind) {
      case "lamp":
        this.lampLit[effect.lamp] = effect.lit ? 1 : 0;
        break;
      case "flock":
        this.flockOut = effect.out;
        this.flockNode = agent.node;
        break;
      case "cast-off": {
        const boat = this.boats[agent.boat]!;
        const conditions = this.conditionsAt(now);
        if (seaworthy(conditions)) {
          agent.queue = this.voyage(agent, boat, now);
        } else {
          boat.ground = -1;
          for (const id of boat.crew) this.agents[id]!.queue = this.ashoreDay(this.agents[id]!, now, true);
          this.release(boat, now);
          agent.queue = this.ashoreDay(agent, now, true);
        }
        break;
      }
      case "landed": {
        const boat = this.boats[agent.boat]!;
        boat.ground = -1;
        for (const id of boat.crew) this.agents[id]!.queue = this.ashoreDay(this.agents[id]!, now, false);
        this.release(boat, now);
        break;
      }
    }
  }

  private release(boat: { crew: number[] }, now: number): void {
    for (const id of boat.crew) {
      const mate = this.agents[id]!;
      if (mate.follow >= 0) {
        mate.follow = -1;
        mate.node = this.agents[this.boats[mate.boat]!.skipper]!.node;
        mate.endMs = now;
      } else if (mate.act === "aboard" || mate.pending?.act === "aboard") {
        this.cutShort(mate, now);
      }
    }
  }

  // ---- Deciding what to do next ---------------------------------------------------

  private decide(agent: Agent, now: number): void {
    const day = dayOf(now - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR);
    if (agent.spot >= 0) {
      if (this.occupied.get(agent.spot) === agent.id) this.occupied.delete(agent.spot);
      agent.spot = -1;
    }
    let intent = agent.pending;
    agent.pending = null;
    if (!intent) {
      if (agent.act === "sleep" && agent.queue.length === 0) {
        // A new day: its choices are drawn afresh, the same for everyone who watches it.
        agent.calls = 0;
        agent.queue = this.program(agent, now);
      }
      intent = agent.queue.shift() ?? null;
      while (intent && intent.hold === undefined && !intent.effect && intent.until <= now + 45_000 && agent.queue.length > 0) {
        intent = agent.queue.shift() ?? null;
      }
    }
    if (!intent) intent = this.bedtime(agent, now);

    const conditions = this.conditionsAt(now);
    if (intent.fair && foul(conditions)) intent = this.shelter(agent, intent, now, day);

    const place = intent.place >= 0 ? this.plan.places[intent.place]! : null;
    let target = intent.node ?? agent.node;
    let spot = -1;
    if (place && intent.node === undefined) {
      if (place.indoor || place.spots.length === 0) {
        target = place.door;
      } else if (place.spots.includes(agent.node) && !this.occupied.has(agent.node)) {
        target = agent.node;
        spot = agent.node;
      } else {
        const start = Math.floor(this.rnd(agent, day) * place.spots.length);
        target = place.door;
        for (let k = 0; k < place.spots.length; k++) {
          const candidate = place.spots[(start + k) % place.spots.length]!;
          if (!this.occupied.has(candidate)) {
            target = candidate;
            spot = candidate;
            break;
          }
        }
      }
    }
    if (spot >= 0) {
      this.occupied.set(spot, agent.id);
      agent.spot = spot;
    }

    const bySea = intent.gait === "sail";
    if (target !== agent.node) {
      const route = this.path(agent.node, target, bySea);
      if (route && route.length > 1) {
        const gait: Gait =
          intent.gait ?? (foul(conditions) ? "run" : agent.role === "elder" ? "stroll" : "walk");
        const speed = GAIT_SPEED[gait] * (agent.child ? 1.15 : agent.role === "cat" ? 1.3 : 0.92 + agent.trait * 0.16);
        const lengths = new Float32Array(route.length);
        for (let i = 1; i < route.length; i++) {
          const a = route[i - 1]!;
          const b = route[i]!;
          lengths[i] =
            lengths[i - 1]! +
            Math.hypot(
              this.plan.nodes[a * 3]! - this.plan.nodes[b * 3]!,
              this.plan.nodes[a * 3 + 1]! - this.plan.nodes[b * 3 + 1]!,
              this.plan.nodes[a * 3 + 2]! - this.plan.nodes[b * 3 + 2]!,
            );
        }
        agent.route = route;
        agent.routeLength = lengths;
        agent.speed = speed;
        agent.gait = gait;
        agent.act = bySea ? "sail" : "walk";
        agent.startMs = now;
        agent.endMs = now + (lengths[route.length - 1]! / speed) * 1000;
        agent.hidden = false;
        agent.pending = intent;
        agent.fair = intent.fair ?? false;
        agent.place = -1;
        return;
      }
      // No way there: stay put and let the intent run its time here.
      if (spot >= 0) {
        this.occupied.delete(spot);
        agent.spot = -1;
      }
    }

    // Arrived (or already there): do it.
    agent.place = place ? place.id : -1;
    agent.act = intent.act;
    agent.gait = "walk";
    agent.speed = 0;
    agent.startMs = now;
    const until = intent.hold !== undefined ? now + intent.hold : intent.until;
    agent.endMs = Math.max(now + 20_000, until);
    agent.hidden = intent.act === "sleep" || intent.act === "inside" || (place?.indoor === true && intent.node === undefined);
    agent.effect = intent.effect ?? null;
    agent.fair = intent.fair ?? false;
    agent.faceNode = place && spot >= 0 ? place.door : -1;
    if (intent.onArrive) this.apply(agent, intent.onArrive, now);
    if (intent.act === "aboard" && !agent.skipper && agent.boat >= 0) {
      // The mate waits on the jetty and then goes wherever the skipper goes.
      const skipper = this.agents[this.boats[agent.boat]!.skipper]!;
      if (skipper.act === "aboard" || skipper.act === "sail" || skipper.act === "fish" || skipper.pending?.act === "aboard") {
        agent.follow = skipper.id;
        agent.endMs = Infinity;
      } else {
        if (agent.queue.length === 0) agent.queue = this.ashoreDay(agent, now, true);
        agent.endMs = now;
      }
    }
    // People out by choice look up at the sky every so often.
    if (agent.fair && agent.endMs - now > 12 * MS_PER_MIN) {
      agent.queue.unshift({ ...intent, onArrive: undefined });
      agent.effect = null;
      agent.endMs = now + (8 + this.rnd(agent, day) * 4) * MS_PER_MIN;
    }
  }

  private bedtime(agent: Agent, now: number): Intent {
    const day = dayOf(now - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR);
    return { act: "sleep", place: agent.home, until: this.wakeTime(agent, day + 1) };
  }

  /** Where someone goes instead when the weather turns. */
  private shelter(agent: Agent, intent: Intent, now: number, day: number): Intent {
    const hour = (now - day * MS_PER_DAY) / MS_PER_HOUR;
    const tavern = this.first("tavern");
    const adult = !agent.child && agent.role !== "cat";
    if (adult && tavern >= 0 && hour >= 10.5 && hour < 23.5 && this.rnd(agent, day) < 0.55) {
      return { act: "inside", place: tavern, until: intent.until, gait: "run" };
    }
    return { act: "inside", place: agent.home, until: intent.until, gait: "run" };
  }

  private wakeTime(agent: Agent, day: number): number {
    const jitter = (hash(this.seed + 1, agent.id, day) - 0.5) * 0.5;
    const base: Record<Role, number> = {
      fisher: 4.15,
      baker: 3.75,
      innkeeper: 8.2,
      shopkeeper: 6.9,
      vendor: 6.2,
      farmer: 5.9,
      shepherd: 5.8,
      lamplighter: 0,
      priest: 6.3,
      teacher: 6.8,
      child: 7.1,
      carpenter: 6.6,
      elder: 6.4,
      musician: 8.4,
      watchman: 11.5,
      townsfolk: 6.9,
      cat: 5.2,
    };
    if (agent.role === "lamplighter") return this.sun(day).dawn - 25 * MS_PER_MIN;
    const hour = agent.role === "fisher" ? base.fisher + (agent.skipper ? 0 : 0.05) : base[agent.role] + jitter;
    return hourOn(day, Math.max(VILLAGE_ANCHOR_HOUR + 0.12, hour));
  }

  // ---- A day's programme, by trade --------------------------------------------------

  private program(agent: Agent, now: number): Intent[] {
    const day = dayOf(now - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR);
    const at = (hour: number): number => hourOn(day, hour);
    const r = (): number => this.rnd(agent, day);
    const sun = this.sun(day);
    const out: Intent[] = [];
    const home = agent.home;
    const stay = (act: Activity, place: number, until: number, extra: Partial<Intent> = {}): void => {
      if (place < 0) return;
      out.push({ act, place, until, ...extra });
    };
    const pick = (kind: string): number => {
      const list = this.kind(kind);
      return list.length ? list[Math.floor(r() * list.length)]!.id : -1;
    };
    const festival = this.isFestival(day);
    const market = isMarketDay(day);
    const rest = isRestDay(day);
    const tavern = this.first("tavern");
    const square = this.first("square");

    /** How the evening goes for most grown-ups. */
    const evening = (_from: number, bed: number): void => {
      if (festival) {
        this.festivalEvening(agent, out, day, r);
        stay("inside", home, at(bed + 0.6));
        return;
      }
      const roll = r();
      const until = at(bed - 0.4 + r() * 0.3);
      if (roll < 0.34 && tavern >= 0) {
        stay(r() < 0.3 ? "sit" : "inside", tavern, until, { fair: false });
      } else if (roll < 0.56) {
        stay(this.musicianPlays(day) ? "listen" : "chat", square, Math.min(until, sun.dusk + 100 * MS_PER_MIN), { fair: true });
        stay("inside", home, until);
      } else if (roll < 0.7) {
        stay("sit", this.first("bench"), Math.min(until, sun.dusk + 30 * MS_PER_MIN), { fair: true });
        stay("inside", home, until);
      } else if (roll < 0.82 && this.plan.beach >= 0 && this.conditionsAt(at(19.5)).fire) {
        stay("sit", this.plan.beach, until, { fair: true });
      } else if (roll < 0.9) {
        stay("stand", this.first("front"), Math.min(until, sun.dusk + 20 * MS_PER_MIN), { fair: true, gait: "stroll" });
        stay("inside", home, until);
      } else {
        stay("inside", home, until);
      }
    };
    const lunch = (_from: number, to: number): void => {
      stay("inside", r() < 0.25 && tavern >= 0 ? tavern : home, at(to));
    };
    const errand = (until: number): void => {
      if (market && r() < 0.8) {
        stay("shop", pick("stall"), until, { fair: true, hold: (3 + r() * 5) * MS_PER_MIN });
      } else if (r() < 0.5) {
        stay("work", this.first("well"), until, { fair: true, hold: (2 + r() * 2) * MS_PER_MIN });
      }
    };

    switch (agent.role) {
      case "fisher": {
        const boat = this.boats[agent.boat]!;
        const berth = this.berthPlace(boat.berth);
        if (agent.skipper) {
          stay("aboard", berth, at(4.85), { effect: { kind: "cast-off" } });
        } else {
          // Released by the skipper with an ashoreDay schedule (which includes bedtime).
          stay("aboard", berth, at(4.9));
          return out;
        }
        break;
      }
      case "baker": {
        stay("inside", agent.work, at(6.9));
        // The morning round with the bread.
        stay("work", tavern, at(7.2), { gait: "carry", hold: 3 * MS_PER_MIN });
        stay("work", this.first("shop"), at(7.5), { gait: "carry", hold: 3 * MS_PER_MIN });
        stay("inside", agent.work, at(11.6));
        stay("inside", home, at(15));
        errand(at(16));
        stay("chat", square, at(17.6), { fair: true });
        evening(17.6, 20.6);
        break;
      }
      case "innkeeper": {
        stay("inside", home, at(9.6));
        stay("work", tavern, at(10.2), { node: this.plan.places[tavern]?.spots[0], fair: true });
        stay("inside", tavern, sun.dusk - 10 * MS_PER_MIN);
        stay("work", tavern, sun.dusk, { node: this.plan.places[tavern]?.spots[2], hold: 2 * MS_PER_MIN });
        stay("inside", tavern, at(24.3));
        break;
      }
      case "shopkeeper": {
        stay("inside", home, at(7.7));
        if (market) {
          stay("sell", this.kind("stall")[1]?.id ?? agent.work, at(13.4), { node: this.kind("stall")[1]?.door, fair: true });
          lunch(13.4, 14.3);
          stay("inside", agent.work, at(18));
        } else {
          stay("inside", agent.work, at(12.5));
          lunch(12.5, 13.5);
          stay("inside", agent.work, at(18));
        }
        evening(18, 22.2);
        break;
      }
      case "vendor": {
        stay("inside", home, at(6.9));
        if (market) {
          const stall = this.kind("stall")[agent.id % 2 === 0 ? 0 : 2];
          stay("sell", stall?.id ?? -1, at(13.5), { node: stall?.door, fair: true });
          lunch(13.5, 14.5);
          stay("work", pick("field"), at(17.3), { fair: true });
        } else {
          stay("work", pick("field"), at(11.8), { fair: true });
          lunch(11.8, 13.2);
          stay("wash", home, at(14.2), { node: this.plan.places[home]!.spots[1], fair: true });
          stay("work", pick("field"), at(17.3), { fair: true });
        }
        evening(17.3, 21.8);
        break;
      }
      case "farmer": {
        const mill = this.first("mill");
        stay("inside", home, at(6.5));
        if (rest) {
          this.restMorning(agent, out, day, r);
          lunch(11.6, 13.4);
          stay("sit", this.first("bench"), at(16), { fair: true });
        } else {
          stay("work", agent.id % 3 === 0 && mill >= 0 ? mill : pick("field"), at(11.6), { fair: true, node: agent.id % 3 === 0 && mill >= 0 ? this.plan.places[mill]!.spots[0] : undefined });
          lunch(11.6, 13.2);
          stay("work", pick("field"), Math.min(at(18), sun.dusk - 30 * MS_PER_MIN), { fair: true });
        }
        evening(18, 21.6);
        break;
      }
      case "shepherd": {
        const fold = this.first("fold");
        const pasture = this.kind("pasture")[0];
        stay("inside", home, at(6.2));
        if (fold >= 0 && pasture) {
          const foldNode = this.plan.places[fold]!.spots[0] ?? this.plan.places[fold]!.door;
          stay("work", fold, at(6.5), { node: foldNode, hold: 2 * MS_PER_MIN, effect: { kind: "flock", out: true } });
          const back = Math.min(at(18.6), sun.dusk - 35 * MS_PER_MIN);
          let t = at(7);
          let k = Math.floor(r() * pasture.spots.length);
          while (t < back) {
            const until = Math.min(back, t + (50 + r() * 50) * MS_PER_MIN);
            stay("herd", pasture.id, until, { node: pasture.spots[k % pasture.spots.length], gait: "herd", onArrive: { kind: "flock", out: true } });
            t = until;
            k += 1 + Math.floor(r() * 2);
          }
          stay("work", fold, back + 20 * MS_PER_MIN, { node: foldNode, gait: "herd", hold: 2 * MS_PER_MIN, effect: { kind: "flock", out: false } });
        }
        evening(19, 21.4);
        break;
      }
      case "lamplighter": {
        this.lampRound(out, false, sun.dawn + 40 * MS_PER_MIN);
        stay("inside", home, at(9));
        stay("work", square, at(11.5), { fair: true });
        lunch(11.5, 13);
        stay("work", this.first("quay"), at(15.5), { fair: true });
        stay("inside", home, sun.dusk - 40 * MS_PER_MIN);
        this.lampRound(out, true, sun.dusk + 45 * MS_PER_MIN);
        stay(tavern >= 0 ? "inside" : "sleep", tavern >= 0 ? tavern : home, at(22.3));
        break;
      }
      case "priest": {
        stay("inside", agent.work, at(8));
        if (rest) {
          stay("stand", this.first("yard"), at(9.9), { fair: true });
          stay("inside", agent.work, at(11));
          stay("chat", this.first("yard"), at(11.6), { fair: true });
        } else {
          stay("stand", this.first("front"), at(9.5), { fair: true, gait: "stroll" });
          stay("chat", square, at(11), { fair: true });
        }
        lunch(11.6, 13.5);
        stay("work", pick("field"), at(16.4), { fair: true });
        stay("inside", agent.work, at(19));
        stay("inside", home, at(21.3));
        break;
      }
      case "teacher": {
        stay("inside", home, at(7.9));
        if (isSchoolDay(day)) {
          stay("inside", agent.work, at(10.5));
          stay("watch", this.first("schoolyard"), at(10.85), { fair: true });
          stay("inside", agent.work, at(12.5));
          stay("watch", this.first("schoolyard"), at(13.15), { fair: true });
          stay("inside", agent.work, at(15.4));
        } else if (rest) {
          this.restMorning(agent, out, day, r);
          lunch(11.6, 13.4);
          stay("sit", this.first("lookout"), at(16), { fair: true });
        } else {
          errand(at(10));
          stay("chat", square, at(11.8), { fair: true });
          lunch(11.8, 13.4);
          stay("sit", this.first("lookout"), at(16), { fair: true });
        }
        evening(17, 22);
        break;
      }
      case "child": {
        stay("inside", home, at(8.1));
        const playAt = (until: number): void => {
          const places = [this.plan.beach, square, this.first("quay"), this.first("lookout"), this.first("schoolyard")].filter((p) => p >= 0);
          const place = places[Math.floor(r() * places.length)] ?? square;
          const windy = this.conditionsAt(until - MS_PER_HOUR).wind > 5.5;
          if (windy && this.first("lookout") >= 0 && r() < 0.5) stay("kite", this.first("lookout"), until, { fair: true });
          else stay("play", place, until, { fair: true });
        };
        if (isSchoolDay(day)) {
          stay("inside", this.first("school"), at(10.5), { gait: "run" });
          stay("play", this.first("schoolyard"), at(10.85), { fair: true, gait: "run" });
          stay("inside", this.first("school"), at(12.5));
          stay("play", this.first("schoolyard"), at(13.15), { fair: true, gait: "run" });
          stay("inside", this.first("school"), at(15));
          playAt(Math.min(at(18.2), sun.dusk - 10 * MS_PER_MIN));
        } else {
          if (rest) this.restMorning(agent, out, day, r);
          else playAt(at(11.7));
          lunch(11.7, 13);
          playAt(at(15.5));
          playAt(Math.min(at(18.2), sun.dusk - 10 * MS_PER_MIN));
        }
        if (festival) this.festivalEvening(agent, out, day, r);
        stay("inside", home, at(20.4));
        break;
      }
      case "carpenter": {
        stay("inside", home, at(7.4));
        const site = this.plan.places.find((p) => p.kind === "site" && p.stage === this.level + 1);
        const bench = this.plan.places[agent.work];
        const outside = bench?.spots[agent.id % 2];
        if (rest) {
          this.restMorning(agent, out, day, r);
          lunch(11.6, 13.4);
          stay("fish", pick("jetty"), at(17), { fair: true });
        } else {
          const where = site ? site.id : agent.work;
          const node = site ? undefined : outside;
          stay("work", where, at(12), { fair: true, node });
          lunch(12, 13.1);
          stay("work", where, at(17.3), { fair: true, node });
        }
        evening(17.3, 22);
        break;
      }
      case "elder": {
        stay("inside", home, at(7.6));
        if (rest) this.restMorning(agent, out, day, r);
        else {
          errand(at(9));
          stay("sit", r() < 0.5 ? this.first("bench") : this.first("quay"), at(11.5), { fair: true });
        }
        lunch(11.5, 14.6);
        stay("sit", this.first("bench"), sun.dusk - 70 * MS_PER_MIN, { fair: true });
        stay("stand", this.first("front"), sun.dusk - 5 * MS_PER_MIN, { fair: true, gait: "stroll" });
        if (festival) this.festivalEvening(agent, out, day, r);
        stay("inside", home, at(21));
        break;
      }
      case "musician": {
        stay("inside", home, at(9.5));
        stay("fish", pick("jetty"), at(12), { fair: true });
        lunch(12, 13.6);
        stay("mend", this.first("nets"), at(16.4), { fair: true });
        stay("inside", home, at(18.6));
        if (this.musicianPlays(day) || festival) {
          stay("music", this.first("stage"), festival ? at(22.2) : sun.dusk + 95 * MS_PER_MIN, { fair: true });
        }
        stay("inside", tavern >= 0 ? tavern : home, at(23));
        break;
      }
      case "watchman": {
        stay("inside", home, at(13));
        stay("work", this.first("quay"), at(16.5), { fair: true });
        stay("inside", home, at(21.7));
        // The night round, lantern in hand, by every lamp in town.
        let t = at(21.8);
        for (let lap = 0; lap < 4; lap++) {
          for (let k = lap % 2; k < this.plan.lamps.length; k += 2) {
            t += 4 * MS_PER_MIN;
            out.push({ act: "watch", place: -1, node: this.plan.lamps[k]!.node, until: t, gait: "stroll" });
          }
        }
        break;
      }
      case "townsfolk": {
        stay("inside", home, at(7.7));
        if (rest) this.restMorning(agent, out, day, r);
        else {
          if (!foul(this.conditionsAt(at(8.5)))) {
            stay("wash", home, at(8.8), { node: this.plan.places[home]!.spots[1], fair: true });
          }
          errand(at(10.4));
          stay("chat", square, at(11.4), { fair: true });
          if (Number.isFinite(this.fleetLandingMs) && dayOf(this.fleetLandingMs - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR) === day) {
            stay("shop", this.first("fishstall"), this.fleetLandingMs + 80 * MS_PER_MIN, { fair: true, hold: (3 + r() * 4) * MS_PER_MIN });
          }
        }
        lunch(12, 13.6);
        stay("work", r() < 0.5 ? pick("field") : this.first("well"), at(15), { fair: true });
        stay("chat", r() < 0.5 ? square : this.first("quay"), at(17.4), { fair: true });
        evening(17.4, 22);
        break;
      }
      case "cat": {
        const jetty = pick("jetty");
        stay("sit", jetty, at(7.5), { fair: true });
        stay("sit", this.first("fishstall"), at(13.2), { fair: true });
        stay("sit", this.first("bench"), at(17.5), { fair: true });
        stay("sit", this.first("quay"), sun.dusk + 30 * MS_PER_MIN, { fair: true });
        let t = sun.dusk + 30 * MS_PER_MIN;
        while (t < at(25.2)) {
          t += (14 + r() * 22) * MS_PER_MIN;
          const lamp = this.plan.lamps[Math.floor(r() * this.plan.lamps.length)];
          if (lamp) out.push({ act: "sit", place: -1, node: lamp.node, until: t, fair: true });
        }
        break;
      }
    }
    out.push(this.bedtimeAfter(agent, day));
    return out;
  }

  private bedtimeAfter(agent: Agent, day: number): Intent {
    return { act: "sleep", place: agent.home, until: this.wakeTime(agent, day + 1) };
  }

  private berthPlace(berth: number): number {
    const node = this.plan.berths[berth]!.node;
    return this.plan.places.find((p) => p.kind === "berth" && p.door === node)?.id ?? -1;
  }

  private musicianPlays(day: number): boolean {
    return hash(this.seed + 5, day, 2) < 0.6 || isMarketDay(day) || this.isFestival(day);
  }

  private restMorning(agent: Agent, out: Intent[], day: number, r: () => number): void {
    const chapel = this.first("chapel");
    const yard = this.first("yard");
    if (chapel < 0 || yard < 0) return;
    out.push({ act: "chat", place: yard, until: hourOn(day, 9.95), fair: true });
    out.push({ act: "inside", place: chapel, until: hourOn(day, 11) });
    out.push({ act: "chat", place: yard, until: hourOn(day, 11.25 + r() * 0.3), fair: true });
    void agent;
  }

  private festivalEvening(agent: Agent, out: Intent[], day: number, r: () => number): void {
    const square = this.first("square");
    const ring = this.first("ring");
    const quay = this.first("quay");
    const front = this.first("front");
    let t = hourOn(day, 19.2 + r() * 0.3);
    const end = hourOn(day, 21.6);
    while (t < end) {
      const until = Math.min(end, t + (10 + r() * 10) * MS_PER_MIN);
      const dance = !agent.child && agent.role !== "elder" && r() < 0.45;
      out.push({ act: dance ? "dance" : r() < 0.5 ? "listen" : "chat", place: dance ? ring : square, until, fair: true });
      t = until;
    }
    // Down to the water to let the lanterns go.
    out.push({ act: "watch", place: r() < 0.6 ? quay : front, until: hourOn(day, 22.05), fair: true });
  }

  private lampRound(out: Intent[], lit: boolean, deadline: number): void {
    const lamps = this.plan.lamps;
    const order = lit ? lamps.map((_, i) => i) : lamps.map((_, i) => lamps.length - 1 - i);
    for (const k of order) {
      out.push({
        act: "lamp",
        place: -1,
        node: lamps[k]!.node,
        until: deadline,
        hold: 7000,
        effect: { kind: "lamp", lamp: k, lit },
      });
    }
  }

  /** A skipper's day once the boat has put out. */
  private voyage(agent: Agent, boat: { ground: number; berth: number }, now: number): Intent[] {
    const day = dayOf(now - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR);
    const r = (): number => this.rnd(agent, day);
    const grounds = this.plan.grounds;
    const roll = r();
    const which = grounds.length === 0 ? -1 : roll < 0.45 ? 0 : roll < 0.82 ? Math.min(1, grounds.length - 1) : grounds.length - 1;
    if (which < 0) return this.ashoreDay(agent, now, true);
    boat.ground = which;
    const ground = this.plan.places[grounds[which]!]!;
    const home = hourOn(day, which === grounds.length - 1 && grounds.length > 2 ? 11.4 : 9.6 + r() * 0.9);
    const out: Intent[] = [];
    let t = now;
    let k = Math.floor(r() * ground.spots.length);
    while (t < home) {
      const until = Math.min(home, t + (16 + r() * 16) * MS_PER_MIN);
      out.push({ act: "fish", place: ground.id, node: ground.spots[k % ground.spots.length], until, gait: "sail" });
      t = until;
      k += 1;
    }
    out.push(...this.landing(agent, boat, home));
    return out;
  }

  /** Home from the grounds, the catch ashore, and the rest of the day. */
  private landing(agent: Agent, boat: { berth: number }, from: number): Intent[] {
    const berth = this.berthPlace(boat.berth);
    const out: Intent[] = [
      { act: "aboard", place: berth, until: from, gait: "sail", hold: 60_000, effect: { kind: "landed" } },
    ];
    out.push(...this.ashoreDay(agent, from, false));
    return out;
  }

  /** What a fisher does with the day ashore, after landing or instead of sailing. */
  private ashoreDay(agent: Agent, from: number, stoodDown: boolean): Intent[] {
    const day = dayOf(from - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR);
    const at = (hour: number): number => hourOn(day, hour);
    const r = (): number => this.rnd(agent, day);
    const out: Intent[] = [];
    const stall = this.first("fishstall");
    const nets = this.first("nets");
    const tavern = this.first("tavern");
    const berth = this.berthPlace(this.boats[agent.boat]!.berth);
    if (stoodDown) {
      out.push({ act: "inside", place: agent.home, until: at(7.4) });
      out.push({ act: "mend", place: nets, until: at(11.5), fair: true });
    } else {
      // Two trips up the jetty with the catch, then the stall or the nets.
      for (let trip = 0; trip < 2; trip++) {
        out.push({ act: "work", place: stall, until: from, gait: "carry", hold: 40_000, node: this.plan.places[stall]?.door });
        if (trip === 0) out.push({ act: "work", place: berth, until: from, hold: 30_000 });
      }
      if (agent.skipper) {
        const known = Number.isFinite(this.fleetLandingMs) && dayOf(this.fleetLandingMs - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR) === day;
        this.fleetLandingMs = known ? Math.min(this.fleetLandingMs, from) : from;
        out.push({ act: "sell", place: stall, until: Math.max(at(13.1), from + 100 * MS_PER_MIN), node: this.plan.places[stall]?.door, fair: true });
      } else {
        out.push({ act: "mend", place: nets, until: Math.max(at(13), from + 90 * MS_PER_MIN), fair: true });
      }
    }
    out.push({ act: "inside", place: r() < 0.3 && tavern >= 0 ? tavern : agent.home, until: at(14.4) });
    out.push({ act: r() < 0.5 ? "mend" : "work", place: r() < 0.5 ? nets : berth, until: at(17.2), fair: true });
    if (this.isFestival(day)) this.festivalEvening(agent, out, day, r);
    else if (r() < 0.6 && tavern >= 0) out.push({ act: "inside", place: tavern, until: at(21.4) });
    else out.push({ act: "inside", place: agent.home, until: at(21.2) });
    out.push(this.bedtimeAfter(agent, day));
    return out;
  }

  // ---- What the scene reads -----------------------------------------------------------

  /** Where an agent is and what they are doing at a moment within the current action. */
  sample(id: number, worldMs: number, out: AgentSample): AgentSample {
    const agent = this.agents[id]!;
    const leader = agent.follow >= 0 ? this.agents[agent.follow]! : null;
    if (leader && (leader.act === "sail" || leader.act === "fish")) {
      this.sample(leader.id, worldMs, out);
      out.act = "aboard";
      out.aboard = agent.boat;
      return out;
    }
    const nodes = this.plan.nodes;
    out.act = agent.act;
    out.gait = agent.gait;
    out.visible = !agent.hidden;
    out.aboard = agent.boat >= 0 && (agent.act === "sail" || agent.act === "fish") ? agent.boat : -1;
    out.speed = 0;
    out.stride = 0;
    if (agent.route && agent.routeLength) {
      const total = agent.routeLength[agent.route.length - 1]!;
      const covered = Math.min(total, Math.max(0, ((worldMs - agent.startMs) / 1000) * agent.speed));
      let k = 1;
      while (k < agent.route.length - 1 && agent.routeLength[k]! < covered) k++;
      const a = agent.route[k - 1]!;
      const b = agent.route[k]!;
      const span = agent.routeLength[k]! - agent.routeLength[k - 1]!;
      const f = span > 1e-6 ? (covered - agent.routeLength[k - 1]!) / span : 1;
      out.x = nodes[a * 3]! + (nodes[b * 3]! - nodes[a * 3]!) * f;
      out.y = nodes[a * 3 + 1]! + (nodes[b * 3 + 1]! - nodes[a * 3 + 1]!) * f;
      out.z = nodes[a * 3 + 2]! + (nodes[b * 3 + 2]! - nodes[a * 3 + 2]!) * f;
      const dx = nodes[b * 3]! - nodes[a * 3]!;
      const dz = nodes[b * 3 + 2]! - nodes[a * 3 + 2]!;
      const length = Math.hypot(dx, dz) || 1;
      out.hx = dx / length;
      out.hz = dz / length;
      out.speed = covered < total ? agent.speed : 0;
      out.stride = covered;
      return out;
    }
    const n = agent.node;
    out.x = nodes[n * 3]!;
    out.y = nodes[n * 3 + 1]!;
    out.z = nodes[n * 3 + 2]!;
    if (agent.faceNode >= 0 && agent.faceNode !== n) {
      const dx = nodes[agent.faceNode * 3]! - out.x;
      const dz = nodes[agent.faceNode * 3 + 2]! - out.z;
      const length = Math.hypot(dx, dz) || 1;
      out.hx = dx / length;
      out.hz = dz / length;
    } else {
      // Facing the water, which is where the desk is.
      out.hx = -0.36;
      out.hz = 0.93;
    }
    return out;
  }

  /** Where a boat is: with its skipper at sea, otherwise at its berth. */
  boat(index: number, worldMs: number, out: BoatSample, scratch: AgentSample): BoatSample {
    const boat = this.boats[index]!;
    const skipper = this.agents[boat.skipper]!;
    const berth = this.plan.berths[boat.berth]!;
    const atSea = skipper.act === "sail" || skipper.act === "fish";
    out.crew = 0;
    out.fishing = false;
    if (!atSea) {
      out.x = berth.x;
      out.z = berth.z;
      out.hx = Math.sin(berth.heading);
      out.hz = Math.cos(berth.heading);
      out.moving = false;
      out.out = false;
      return out;
    }
    this.sample(skipper.id, worldMs, scratch);
    // Leaving and making the berth, the boat slides between the jetty and its mooring.
    const bx = this.plan.nodes[berth.node * 3]!;
    const bz = this.plan.nodes[berth.node * 3 + 2]!;
    const near = Math.hypot(scratch.x - bx, scratch.z - bz);
    const blend = Math.max(0, 1 - near / 9);
    out.x = scratch.x + (berth.x - bx) * blend;
    out.z = scratch.z + (berth.z - bz) * blend;
    out.hx = scratch.hx;
    out.hz = scratch.hz;
    out.moving = scratch.speed > 0;
    out.out = true;
    out.fishing = skipper.act === "fish";
    out.crew = 1 + boat.crew.filter((id) => this.agents[id]!.follow === skipper.id).length;
    return out;
  }

  isLampLit(lamp: number): boolean {
    return this.lampLit[lamp] === 1;
  }

  /** How many people are awake inside a place, and how many are there at all. */
  occupants(
    place: number,
    out: { awake: number; total: number } = { awake: 0, total: 0 },
  ): { awake: number; total: number } {
    let awake = 0;
    let total = 0;
    for (const agent of this.agents) {
      if (agent.place !== place || agent.route || agent.role === "cat") continue;
      total += 1;
      if (agent.act !== "sleep") awake += 1;
    }
    out.awake = awake;
    out.total = total;
    return out;
  }

  /** Whether someone is selling at a stall, so its awning is up. */
  isSelling(place: number): boolean {
    return this.agents.some((a) => a.act === "sell" && a.place === place);
  }

  /** The flock: where it is and whether it is out of the fold. */
  flock(worldMs: number, out: AgentSample): boolean {
    if (this.shepherd < 0 || this.flockNode < 0) return false;
    const shepherd = this.agents[this.shepherd]!;
    if (this.flockOut && shepherd.route && shepherd.gait === "herd") {
      // On the move, a few paces behind the shepherd.
      this.sample(shepherd.id, worldMs - 2500, out);
      return true;
    }
    const nodes = this.plan.nodes;
    out.x = nodes[this.flockNode * 3]!;
    out.y = nodes[this.flockNode * 3 + 1]!;
    out.z = nodes[this.flockNode * 3 + 2]!;
    out.speed = 0;
    return this.flockOut;
  }

  /** The festival tonight: 0 before and after, 1 while the square is lit. */
  festival(worldMs: number): { lit: number; release: number } {
    const day = dayOf(worldMs - VILLAGE_ANCHOR_HOUR * MS_PER_HOUR);
    if (!this.isFestival(day)) return { lit: 0, release: 0 };
    const hour = (worldMs - day * MS_PER_DAY) / MS_PER_HOUR;
    const lit = Math.max(0, Math.min(1, (hour - 18.9) * 4, (22.4 - hour) * 4));
    const release = Math.max(0, Math.min(1, (hour - 21.7) / 0.6));
    return { lit, release: hour < 22.3 ? release : 0 };
  }

  /** A summary for tests and the journal: how many people are out, by activity. */
  census(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const agent of this.agents) {
      const key = agent.route ? agent.gait : agent.act;
      out[key] = (out[key] ?? 0) + 1;
    }
    return out;
  }
}
