import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { buildTownPlan, type TownPlan } from "../../packages/mockups/src/webgl/village-plan.ts";
import { describeTown } from "../../packages/mockups/src/webgl/village-report.ts";
import {
  VILLAGE_ANCHOR_HOUR,
  VillageSim,
  type AgentSample,
  type BoatSample,
  type Conditions,
} from "../../packages/mockups/src/webgl/village-sim.ts";
import { townV } from "../../packages/mockups/src/webgl/village-site.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SEA_Y = -28;

/** A plain hillside facing the desk: `slope` units up for each unit inland. */
function hillside(slope: number, shore: number): (x: number, z: number) => number {
  return (x, z) => SEA_Y + Math.max(-5, Math.min(46, (townV(x, z) + shore) * slope));
}

const plans = new Map<string, TownPlan>();
function planFor(slope: number, shore: number): TownPlan {
  const key = `${slope}/${shore}`;
  let plan = plans.get(key);
  if (!plan) {
    plan = buildTownPlan({ groundY: hillside(slope, shore), seaY: SEA_Y });
    plans.set(key, plan);
  }
  return plan;
}
const PLAN = planFor(0.62, 12);

function daylightAt(ms: number): number {
  const h = (((ms / HOUR) % 24) + 24) % 24;
  return Math.max(0, Math.min(1, Math.min(h - 5.6, 19.6 - h)));
}
const fair = (ms: number): Conditions => ({
  daylight: daylightAt(ms),
  rain: 0,
  storm: 0,
  fog: 0,
  wind: 5,
  moon: 0.4,
  fire: false,
});
const gale = (ms: number): Conditions => ({ ...fair(ms), rain: 0.9, storm: 0.85, wind: 16 });

// A few years of island days, and a uniformly sampled moment within one.
const dayIndex = fc.noBias(fc.integer({ min: 20_000, max: 21_500 }));
const hourOfDay = fc.noBias(fc.integer({ min: 0, max: DAY - 1 })).map((ms) => ms / HOUR);
const stepHours = fc.noBias(fc.integer({ min: 36_000, max: 5 * HOUR })).map((ms) => ms / HOUR);

/** Nodes that can be walked to from `from`, never crossing water. */
function reachable(plan: TownPlan, from: number): Set<number> {
  const next = new Map<number, number[]>();
  for (let e = 0; e < plan.edges.length / 2; e++) {
    const a = plan.edges[e * 2]!;
    const b = plan.edges[e * 2 + 1]!;
    if (plan.sea[a] === 1 || plan.sea[b] === 1) continue;
    (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    (next.get(b) ?? next.set(b, []).get(b)!).push(a);
  }
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length > 0) {
    for (const n of next.get(queue.pop()!) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

describe("Vapor Town plan (PBT)", () => {
  it("lays out a connected town on any reasonable hillside", () => {
    fc.assert(
      fc.property(fc.integer({ min: 50, max: 78 }), fc.integer({ min: 9, max: 15 }), (slopePct, shore) => {
        const plan = planFor(slopePct / 100, shore);
        assert.ok(plan.nodes.every(Number.isFinite));
        assert.ok(plan.buildings.length >= 20 && plan.lamps.length >= 12);
        const well = plan.places.find((p) => p.kind === "well");
        assert.ok(well);
        const walkable = reachable(plan, well.door);
        for (const place of plan.places) {
          for (const n of [place.door, ...place.spots]) {
            if (plan.sea[n] === 1) continue; // a fishing ground, out on the water
            assert.ok(walkable.has(n), `${place.kind} ${place.id} cannot be walked to`);
          }
        }
        for (const lamp of plan.lamps) assert.ok(walkable.has(lamp.node));
        // Jetties stand in the water and every berth can be sailed from.
        for (const platform of plan.platforms) {
          if (platform.kind === "jetty") assert.ok(platform.y > SEA_Y + 1 && platform.y < SEA_Y + 4);
        }
        assert.ok(plan.berths.length >= 3);
      }),
      { numRuns: 12 },
    );
  });

  it("is the same town every time it is built", () => {
    const again = buildTownPlan({ groundY: hillside(0.62, 12), seaY: SEA_Y });
    assert.deepEqual(Array.from(again.nodes), Array.from(PLAN.nodes));
    assert.deepEqual(Array.from(again.edges), Array.from(PLAN.edges));
    assert.equal(again.buildings.length, PLAN.buildings.length);
  });
});

function snapshot(sim: VillageSim, t: number): string[] {
  const out = {} as AgentSample;
  return sim.villagers.map((v) => {
    sim.sample(v.id, t, out);
    return `${out.act}:${out.visible ? 1 : 0}:${out.aboard}:${out.x.toFixed(3)}:${out.z.toFixed(3)}`;
  });
}

describe("Vapor Town simulation (PBT)", () => {
  it("has everyone home asleep at the small-hours anchor after living a full day, whatever the weather", () => {
    fc.assert(
      fc.property(dayIndex, fc.boolean(), fc.integer({ min: 0, max: 3 }), (day, stormy, level) => {
        const weather = stormy ? gale : fair;
        const sim = new VillageSim(PLAN, { level });
        // Step through a whole lived day and cross the next 03:30 anchor.
        for (const h of [9.5, 16.0, 21.5]) sim.advanceTo(day * DAY + h * HOUR, weather);
        const t = (day + 1) * DAY + VILLAGE_ANCHOR_HOUR * HOUR + 60_000;
        sim.advanceTo(t, weather);
        const out = {} as AgentSample;
        for (const v of sim.villagers) {
          sim.sample(v.id, t, out);
          assert.equal(out.visible, false, `${v.role} ${v.id} is out at the anchor (${out.act})`);
        }
        const boat = {} as BoatSample;
        for (let i = 0; i < sim.boatCount; i++) assert.equal(sim.boat(i, t, boat, out).out, false);
        assert.equal(sim.flock(t, out), false);
        const fresh = new VillageSim(PLAN, { level });
        fresh.advanceTo(t, weather);
        assert.deepEqual(snapshot(sim, t), snapshot(fresh, t));
        // And waking up after the anchor must match a fresh start too.
        const wakeCheck = (day + 1) * DAY + 4.202 * HOUR;
        sim.advanceTo(wakeCheck, weather);
        fresh.advanceTo(wakeCheck, weather);
        assert.deepEqual(snapshot(sim, wakeCheck), snapshot(fresh, wakeCheck));
      }),
      { numRuns: 20 },
    );
  });

  it("reaches the same moment however it gets there", () => {
    fc.assert(
      fc.property(
        dayIndex,
        hourOfDay,
        fc.array(stepHours, { minLength: 1, maxLength: 12 }),
        fc.boolean(),
        (day, hour, steps, stormy) => {
          const weather = stormy
            ? (ms: number): Conditions => ((((ms / HOUR) % 24) + 24) % 24 > 13 ? gale(ms) : fair(ms))
            : fair;
          const stepped = new VillageSim(PLAN);
          let t = day * DAY + hour * HOUR;
          stepped.advanceTo(t, weather);
          for (const step of steps) {
            t += step * HOUR;
            stepped.advanceTo(t, weather);
          }
          const direct = new VillageSim(PLAN);
          direct.advanceTo(t, weather);
          assert.deepEqual(snapshot(stepped, t), snapshot(direct, t));
        },
      ),
      { numRuns: 25 },
    );
  });

  it("never moves anyone faster than they can go", () => {
    fc.assert(
      fc.property(dayIndex, hourOfDay, (day, hour) => {
        const sim = new VillageSim(PLAN);
        const t = day * DAY + hour * HOUR;
        sim.advanceTo(t, fair);
        const before = {} as AgentSample;
        const after = {} as AgentSample;
        for (let step = 1; step <= 40; step++) {
          const from = t + (step - 1) * 2000;
          const to = t + step * 2000;
          const was = sim.villagers.map((v) => ({ ...sim.sample(v.id, from, before) }));
          sim.advanceTo(to, fair);
          for (const v of sim.villagers) {
            sim.sample(v.id, to, after);
            const prior = was[v.id]!;
            assert.ok(Number.isFinite(after.x) && Number.isFinite(after.y) && Number.isFinite(after.z));
            // Going through a door or stepping aboard is not travel.
            if (!prior.visible || !after.visible || prior.aboard !== after.aboard) continue;
            const moved = Math.hypot(after.x - prior.x, after.z - prior.z);
            const maxSpeed = 5.2 * (v.role === "cat" ? 1.3 : v.child ? 1.15 : 1.08);
            assert.ok(moved <= maxSpeed * 2 + 0.6, `${v.role} ${v.id} moved ${moved.toFixed(2)} in two seconds`);
          }
        }
      }),
      { numRuns: 25 },
    );
  });

  it("keeps people ashore and under a roof in a gale", () => {
    const galeHour = fc.noBias(fc.integer({ min: 7 * HOUR, max: 20 * HOUR })).map((ms) => ms / HOUR);
    fc.assert(
      fc.property(dayIndex, galeHour, fc.boolean(), (day, hour, midMorningOnset) => {
        const weather = midMorningOnset
          ? (ms: number): Conditions => ((((ms / HOUR) % 24) + 24) % 24 >= 6.8 ? gale(ms) : fair(ms))
          : gale;
        const sim = new VillageSim(PLAN);
        const t = day * DAY + Math.max(hour, midMorningOnset ? 7.8 : 7) * HOUR;
        sim.advanceTo(t, weather);
        const out = {} as AgentSample;
        const boat = {} as BoatSample;
        let outdoors = 0;
        for (const v of sim.villagers) {
          sim.sample(v.id, t, out);
          if (out.visible && v.role !== "shepherd" && v.role !== "cat") outdoors++;
        }
        assert.ok(outdoors <= 3, `${outdoors} people out in a gale at ${hour.toFixed(2)}`);
        for (let i = 0; i < sim.boatCount; i++) assert.equal(sim.boat(i, t, boat, out).out, false);
      }),
      { numRuns: 25 },
    );
  });

  it("lights every lamp by night and none by day in fair weather", () => {
    fc.assert(
      fc.property(dayIndex, (day) => {
        const sim = new VillageSim(PLAN);
        sim.advanceTo(day * DAY + 13 * HOUR, fair);
        assert.equal(PLAN.lamps.filter((_, i) => sim.isLampLit(i)).length, 0);
        sim.advanceTo(day * DAY + 25 * HOUR, fair);
        assert.equal(PLAN.lamps.filter((_, i) => sim.isLampLit(i)).length, PLAN.lamps.length);
      }),
      { numRuns: 12 },
    );
  });

  it("describes any report in one line", () => {
    fc.assert(
      fc.property(
        fc.record({
          villagers: fc.nat(60),
          outdoors: fc.nat(60),
          boatsOut: fc.nat(4),
          lampsLit: fc.nat(30),
          windowsLit: fc.nat(30),
          marketDay: fc.boolean(),
          festival: fc.boolean(),
        }),
        (report) => {
          const line = describeTown({ ...report, centre: [0, 0, 0] });
          assert.ok(line.startsWith("Vapor Town"));
          assert.ok(!line.includes("\n") && line.length < 120);
          assert.ok(!/\b1 (people|boats|lamps)\b/.test(line));
        },
      ),
    );
  });
});
