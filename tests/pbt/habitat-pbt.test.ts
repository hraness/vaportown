import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  DOLPHIN_DURATION_SEC,
  WHALE_DURATION_SEC,
  WHALE_SPEED,
  describeHabitat,
  habitatGrowth,
  islanderAt,
  newHabitat,
  parseHabitat,
  recordSighting,
  recordVisit,
  seaLifeAt,
  serializeHabitat,
  setTrait,
  type HabitatState,
} from "../../packages/mockups/src/webgl/habitat.ts";

const worldMs = fc.double({ min: 0, max: 4e12, noNaN: true, noDefaultInfinity: true });
const DAY = 86_400_000;

function assertValid(state: HabitatState): void {
  assert.equal(state.v, 1);
  assert.ok(Number.isFinite(state.createdMs) && Number.isFinite(state.lastSeenMs));
  assert.ok(state.lastSeenMs >= state.createdMs);
  assert.ok(Number.isInteger(state.visits) && state.visits >= 0);
  assert.ok(Number.isInteger(state.daysSeen) && state.daysSeen >= 0 && state.daysSeen <= state.visits);
  assert.ok(state.log.length <= 48);
  for (const s of Object.values(state.sightings)) {
    assert.ok(s.count >= 1 && s.lastMs >= s.firstMs);
  }
}

describe("habitat record (PBT)", () => {
  it("reads anything at all into a valid record without throwing", () => {
    fc.assert(
      fc.property(fc.oneof(fc.anything(), fc.json(), fc.string()), worldMs, (raw, now) => {
        assertValid(parseHabitat(raw, now));
      }),
      { numRuns: 400 },
    );
  });

  it("survives a round trip through storage, unknown fields and all", () => {
    const step = fc.oneof(
      fc.record({ kind: fc.constant("visit" as const), dt: fc.double({ min: 0, max: 3 * DAY, noNaN: true }) }),
      fc.record({
        kind: fc.constant("sighting" as const),
        dt: fc.double({ min: 0, max: DAY, noNaN: true }),
        what: fc.constantFrom("whale", "dolphins", "ship", "aurora"),
      }),
    );
    fc.assert(
      fc.property(worldMs, fc.array(step, { maxLength: 80 }), fc.jsonValue(), (start, steps, rawFuture) => {
        // What storage can hold: JSON has no negative zero.
        const future: unknown = JSON.parse(JSON.stringify(rawFuture));
        let now = start;
        let state = parseHabitat({ futureField: future, v: 7 }, now);
        for (const s of steps) {
          now += s.dt;
          state = s.kind === "visit" ? recordVisit(state, now) : recordSighting(state, s.what, now);
          assertValid(state);
        }
        state = setTrait(state, "seen.whale", 12);
        const back = parseHabitat(serializeHabitat(state), now);
        assert.deepEqual(back, state);
        assert.deepEqual(back.extra["futureField"], future);
      }),
      { numRuns: 150 },
    );
  });

  it("counts every visit, and each island day once", () => {
    fc.assert(
      fc.property(worldMs, fc.array(fc.double({ min: 0, max: 2 * DAY, noNaN: true }), { maxLength: 60 }), (start, gaps) => {
        let now = start;
        let state = newHabitat(now);
        const days = new Set<number>();
        let before = habitatGrowth(state);
        for (const gap of gaps) {
          now += gap;
          state = recordVisit(state, now);
          days.add(Math.floor(now / DAY));
          const after = habitatGrowth(state);
          // The island only ever gains things.
          assert.ok(after.cairnStones >= before.cairnStones && after.cairnStones <= 9);
          assert.ok(after.pathLanterns >= before.pathLanterns && after.pathLanterns <= 6);
          assert.ok(after.garden >= before.garden && after.garden <= 1);
          assert.ok(!before.pennant || after.pennant);
          before = after;
        }
        assert.equal(state.visits, gaps.length);
        assert.equal(state.daysSeen, days.size);
        const journal = describeHabitat(state);
        assert.ok(journal.lines.length >= 3 && journal.lines.every((line) => line.length > 0));
      }),
      { numRuns: 120 },
    );
  });

  it("ignores hostile keys instead of polluting the record", () => {
    const state = recordSighting(newHabitat(0), "__proto__", 5);
    assert.deepEqual(state.sightings, {});
    const parsed = parseHabitat('{"traits":{"__proto__":{"x":1},"ok":true},"sightings":{"whale":{"count":-4}}}', 0);
    assert.deepEqual(parsed.traits, { ok: true });
    assert.deepEqual(parsed.sightings, {});
    assert.equal(({} as Record<string, unknown>)["x"], undefined);
  });
});

describe("islander and sea life schedules (PBT)", () => {
  it("keeps the islander on the path and walking, never jumping", () => {
    fc.assert(
      fc.property(worldMs, (t) => {
        const a = islanderAt(t);
        const b = islanderAt(t + 1000);
        assert.ok(a.pathPosition >= 0 && a.pathPosition <= 1);
        // One second of island time moves them at most a stride or two.
        assert.ok(Math.abs(a.pathPosition - b.pathPosition) < 0.012);
        for (const v of [a.fire, a.cabinLight, a.smoke]) assert.ok(v >= 0 && v <= 1);
        assert.equal(a.outside, a.activity !== "indoors");
        if (a.carriesLantern) assert.ok(a.outside);
      }),
      { numRuns: 400 },
    );
  });

  it("schedules sea life inside its bounds, the same for everyone", () => {
    fc.assert(
      fc.property(worldMs, fc.double({ min: 0, max: 1, noNaN: true }), (t, daylight) => {
        const life = seaLifeAt(t, daylight);
        assert.deepEqual(seaLifeAt(t, daylight), life);
        if (life.whale) {
          assert.ok(life.whale.ageSec >= 0 && life.whale.ageSec < WHALE_DURATION_SEC);
          // Its whole track stays in the open water of the left window, clear
          // of the islands and of the rocks under the desk.
          for (const sec of [0, WHALE_DURATION_SEC]) {
            const x = life.whale.x + Math.sin(life.whale.heading) * WHALE_SPEED * sec;
            const z = life.whale.z + Math.cos(life.whale.heading) * WHALE_SPEED * sec;
            assert.ok(x >= -124 && x <= -72);
            assert.ok(z <= -200 && z >= -260);
          }
          assert.ok(daylight > 0.12);
        }
        if (life.dolphins) {
          assert.ok(life.dolphins.ageSec >= 0 && life.dolphins.ageSec < DOLPHIN_DURATION_SEC);
          assert.ok(life.dolphins.count >= 3 && life.dolphins.count <= 5);
        }
        if (life.ship) assert.ok(life.ship.progress >= 0 && life.ship.progress < 1);
        assert.ok(life.meteorRate > 0 && life.meteorRate < 3);
      }),
      { numRuns: 400 },
    );
  });

  it("raises the meteor rate on shower nights", () => {
    assert.equal(seaLifeAt(Date.UTC(2026, 11, 14, 2)).meteorShower, "Geminids");
    assert.equal(seaLifeAt(Date.UTC(2026, 7, 12, 2)).meteorShower, "Perseids");
    assert.equal(seaLifeAt(Date.UTC(2026, 5, 2, 2)).meteorShower, null);
    assert.ok(seaLifeAt(Date.UTC(2026, 11, 14, 2)).meteorRate > seaLifeAt(Date.UTC(2026, 5, 2, 2)).meteorRate);
  });
});
