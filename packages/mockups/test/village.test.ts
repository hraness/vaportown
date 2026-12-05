import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeHabitat, habitatGrowth, newHabitat, recordVisit } from "../src/webgl/habitat.ts";
import { islanderLandmarks } from "../src/webgl/islander.ts";
import { SEA_LEVEL_Y, islandSurfaceY } from "../src/webgl/ocean-deck.ts";
import { sailboatPose } from "../src/webgl/sailboat-course.ts";
import { buildTownPlan, placesOfKind } from "../src/webgl/village-plan.ts";
import { describeTown } from "../src/webgl/village-report.ts";
import {
  VillageSim,
  isMarketDay,
  isRestDay,
  type AgentSample,
  type BoatSample,
  type Conditions,
} from "../src/webgl/village-sim.ts";
import { inTownClearing, townToWorld, townU, townV } from "../src/webgl/village-site.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const fair = (ms: number): Conditions => {
  const h = (((ms / HOUR) % 24) + 24) % 24;
  return {
    daylight: Math.max(0, Math.min(1, Math.min(h - 5.6, 19.6 - h))),
    rain: 0,
    storm: 0,
    fog: 0,
    wind: 5,
    moon: 0.4,
    fire: false,
  };
};

describe("Vapor Town on Pine Island", () => {
  const landmarks = islanderLandmarks();
  const plan = buildTownPlan({
    groundY: (x, z) => islandSurfaceY(0, x, z, "high"),
    seaY: SEA_LEVEL_Y,
    keepClear: [{ x: landmarks.cabin.x, z: landmarks.cabin.z, radius: 5.5 }],
    fire: landmarks.fire,
  });

  it("is a whole town: streets, a square, a quay, homes and trades", () => {
    assert.equal(plan.streets.length, 4);
    assert.ok(plan.buildings.filter((b) => b.kind === "house").length >= 14);
    for (const kind of ["tavern", "bakery", "shop", "school", "chapel", "workshop", "mill", "fold"] as const) {
      assert.ok(plan.buildings.some((b) => b.kind === kind), `no ${kind}`);
    }
    for (const kind of ["square", "well", "stall", "quay", "jetty", "field", "pasture", "lookout", "beach"] as const) {
      assert.ok(placesOfKind(plan, kind).length > 0, `no ${kind}`);
    }
    assert.equal(plan.lamps.length, 26);
    assert.ok(plan.berths.length >= 4);
  });

  it("stands on the ground it was surveyed on, clear of the islander's cabin", () => {
    for (const b of plan.buildings) {
      const ground = islandSurfaceY(0, b.x, b.z, "high");
      assert.ok(b.y >= ground - 0.6 && b.y - SEA_LEVEL_Y > 2, `${b.kind} ${b.id} is sunk or awash`);
      assert.ok(Math.hypot(b.x - landmarks.cabin.x, b.z - landmarks.cabin.z) > 5.5);
      assert.ok(inTownClearing(b.x, b.z, Math.min(22, b.y - SEA_LEVEL_Y)), `${b.kind} ${b.id} is in the trees`);
    }
  });

  it("keeps the sloop's course clear of the jetties", () => {
    const pose = { x: 0, z: 0, headingX: 0, headingZ: 1 };
    for (let s = 0; s < 400; s += 2) {
      sailboatPose(s, pose);
      assert.ok(townV(pose.x, pose.z) < -52, "the sloop sails through the harbour");
    }
  });

  it("round-trips its own frame", () => {
    const [x, z] = townToWorld(12.5, -7.25);
    assert.ok(Math.abs(townU(x, z) - 12.5) < 1e-9 && Math.abs(townV(x, z) + 7.25) < 1e-9);
  });

  it("lives a market day: boats out at dawn, a full square by mid-morning, home by night", () => {
    const sim = new VillageSim(plan);
    const day = Math.floor(Date.UTC(2026, 11, 9) / DAY); // a Wednesday
    assert.ok(isMarketDay(day) && !isRestDay(day));
    const out = {} as AgentSample;
    const boat = {} as BoatSample;
    const at = (hour: number): { outdoors: number; boats: number; selling: number } => {
      const t = day * DAY + hour * HOUR;
      sim.advanceTo(t, fair);
      let outdoors = 0;
      for (const v of sim.villagers) {
        sim.sample(v.id, t, out);
        if (out.visible && out.aboard < 0) outdoors++;
      }
      let boats = 0;
      for (let i = 0; i < sim.boatCount; i++) if (sim.boat(i, t, boat, out).out) boats++;
      const selling = plan.places.filter((p) => sim.isSelling(p.id)).length;
      return { outdoors, boats, selling };
    };
    assert.ok(sim.villagers.length >= 30);
    assert.equal(at(3.6).outdoors, 0);
    assert.ok(at(7).boats >= 2, "the boats put out early");
    const morning = at(10.6);
    assert.ok(morning.outdoors >= 20, `only ${morning.outdoors} out on market morning`);
    assert.ok(morning.selling >= 2, "stalls are open on market day");
    assert.equal(at(23.9).boats, 0);
    assert.equal(at(27.4).outdoors, 0);
  });

  it("keeps a festival on a fair full-moon night, and only then", () => {
    const day = Math.floor(Date.UTC(2026, 11, 10) / DAY);
    const t = day * DAY + 21 * HOUR;
    const census = (moon: number, storm: number): { lit: number; acts: Set<string> } => {
      const sim = new VillageSim(plan);
      sim.advanceTo(t, (ms) => ({ ...fair(ms), moon, storm, rain: storm }));
      const out = {} as AgentSample;
      const acts = new Set(sim.villagers.map((v) => sim.sample(v.id, t, out).act as string));
      return { lit: sim.festival(t).lit, acts };
    };
    const full = census(1, 0);
    assert.equal(full.lit, 1);
    assert.ok(full.acts.has("dance") && full.acts.has("music"), [...full.acts].join(","));
    assert.equal(census(0.5, 0).lit, 0);
    assert.equal(census(1, 0.9).lit, 0, "a squall calls the festival off");
    assert.ok(!census(0.5, 0).acts.has("dance"));
  });

  it("grows with the visitor and says so", () => {
    let habitat = newHabitat(0);
    assert.equal(habitatGrowth(habitat).town, 0);
    for (let d = 0; d < 9; d++) habitat = recordVisit(habitat, d * DAY + HOUR);
    assert.equal(habitatGrowth(habitat).town, 3);
    assert.ok(describeHabitat(habitat).lines.some((line) => line.includes("3 new houses in Vapor Town")));
    assert.ok(new VillageSim(plan, { level: 3 }).villagers.length > new VillageSim(plan, { level: 0 }).villagers.length);
    assert.equal(
      describeTown({ villagers: 35, outdoors: 1, boatsOut: 1, lampsLit: 0, windowsLit: 0, marketDay: false, festival: false, centre: [0, 0, 0] }),
      "Vapor Town · 1 person out and about · 1 boat at sea",
    );
  });
});
