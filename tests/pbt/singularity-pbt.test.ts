import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  SINGULARITY_BEAT_DURATION_SEC,
  SINGULARITY_BEATS,
  SINGULARITY_VERSION,
  TRANSIENT_CRISIS_INDICES,
  advanceSingularityBeat,
  createInitialSingularityState,
  cycleSingularitySpeed,
  describeSingularityStatus,
  evaluateSingularityView,
  jumpSingularityBeat,
  parseSingularityState,
  resetSingularityState,
  serializeSingularityState,
  stepSingularity,
  toggleSingularityPause,
  type SingularityState,
} from "../../packages/mockups/src/webgl/singularity-sim.ts";

const TOTAL_BEATS = 48;
const LAST_BEAT_INDEX = TOTAL_BEATS - 1;
const TOTAL_ERAS = 12;
const TRANSIENT_SET = new Set<number>(TRANSIENT_CRISIS_INDICES);

function assertValidState(state: SingularityState): void {
  assert.ok(Number.isInteger(state.v) && state.v >= 1);
  assert.ok(Number.isInteger(state.beatIndex) && state.beatIndex >= 0 && state.beatIndex <= LAST_BEAT_INDEX);
  assert.ok(
    Number.isFinite(state.beatElapsedSec) &&
      state.beatElapsedSec >= 0 &&
      state.beatElapsedSec <= SINGULARITY_BEAT_DURATION_SEC,
  );
  assert.equal(typeof state.paused, "boolean");
  assert.ok(state.speed === 1 || state.speed === 2 || state.speed === 4);
  assert.equal(typeof state.completed, "boolean");
  if (state.completed) {
    assert.equal(state.beatIndex, LAST_BEAT_INDEX);
    assert.equal(state.beatElapsedSec, SINGULARITY_BEAT_DURATION_SEC);
  }
  assert.ok(Number.isInteger(state.dismissedCount) && state.dismissedCount >= 0);
  assert.equal(typeof state.readOnlyFuture, "boolean");
  assert.equal(state.readOnlyFuture, state.v > SINGULARITY_VERSION);
}

function assertValidView(state: SingularityState): void {
  const view = evaluateSingularityView(state);
  assert.deepEqual(evaluateSingularityView(state), view, "view evaluation must be deterministic");
  assert.equal(view.beatIndex, state.beatIndex);
  assert.equal(view.totalBeats, TOTAL_BEATS);
  assert.equal(view.totalEras, TOTAL_ERAS);
  assert.ok(view.beatProgress >= 0 && view.beatProgress <= 1);
  assert.ok(view.overallProgress >= 0 && view.overallProgress <= 1);
  assert.ok(view.notificationSlide >= 0 && view.notificationSlide <= 1);
  assert.ok(view.beat.humanPrompt.startsWith(view.typedPrompt));
  assert.equal(view.typingDone, view.beatProgress >= 0.24);
  assert.equal(view.agentVisible, view.beatProgress >= 0.26);
  if (view.beat.notification === null || view.beatProgress < 0.38) {
    assert.equal(view.notificationPhase, "none");
    assert.equal(view.notificationSlide, 0);
    assert.equal(view.activeNotification, null);
    assert.equal(view.dismissHighlight, false);
  }
  assert.equal(view.buildWeights.length, TOTAL_BEATS);
  let prevCumulative = 1;
  for (let i = 0; i < TOTAL_BEATS; i++) {
    const w = view.buildWeights[i]!;
    assert.ok(Number.isFinite(w) && w >= 0 && w <= 1);
    if (TRANSIENT_SET.has(i)) {
      if (state.completed || state.beatIndex < i || state.beatIndex >= i + 2) {
        assert.equal(w, 0, `transient crisis slot ${i} must be 0 outside beats ${i}..${i + 1}`);
      }
    } else {
      assert.ok(w <= prevCumulative + 1e-12, "cumulative buildWeights must be non-increasing by index");
      prevCumulative = w;
    }
  }
  assert.ok(view.history.length >= 1 && view.history.length <= 3);
  assert.equal(view.history[view.history.length - 1]!.index, view.beatIndex);
  assert.ok(view.revisionKey.length > 0);
  const status = describeSingularityStatus(view);
  assert.ok(status.startsWith(`Era ${view.era.id}/${TOTAL_ERAS} · ${view.era.name} · K `));
}

const actionArb = fc.oneof(
  fc.record({ kind: fc.constant("step" as const), dt: fc.double({ min: -5, max: 100, noNaN: false }) }),
  fc.record({ kind: fc.constant("advance" as const) }),
  fc.record({
    kind: fc.constant("jump" as const),
    beatIndex: fc.integer({ min: -10, max: 60 }),
    progress: fc.double({ min: -1, max: 2, noNaN: false }),
  }),
  fc.record({ kind: fc.constant("pause" as const) }),
  fc.record({ kind: fc.constant("speed" as const) }),
  fc.record({ kind: fc.constant("reset" as const) }),
);

describe("singularity simulation kernel (PBT)", () => {
  it("round-trips a jump to negative zero through JSON", () => {
    const state = jumpSingularityBeat(createInitialSingularityState(), -0, -0);
    assert.equal(state.beatIndex, 0);
    assert.equal(state.beatElapsedSec, 0);
    assert.deepEqual(parseSingularityState(serializeSingularityState(state)), state);
  });

  it("parseSingularityState is total and never throws on arbitrary inputs", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json(), fc.constant(null), fc.constant(undefined)), (raw) => {
        const state = parseSingularityState(raw);
        assertValidState(state);
        assertValidView(state);
      }),
      { numRuns: 500 },
    );
  });

  it("maintains all state, view, and round-trip invariants across arbitrary action sequences", () => {
    fc.assert(
      fc.property(fc.array(actionArb, { maxLength: 80 }), (actions) => {
        let state = createInitialSingularityState();
        for (const action of actions) {
          switch (action.kind) {
            case "step":
              state = stepSingularity(state, action.dt);
              break;
            case "advance":
              state = advanceSingularityBeat(state);
              break;
            case "jump":
              state = jumpSingularityBeat(state, action.beatIndex, action.progress);
              break;
            case "pause":
              state = toggleSingularityPause(state);
              break;
            case "speed":
              state = cycleSingularitySpeed(state);
              break;
            case "reset":
              state = resetSingularityState();
              break;
          }
          assertValidState(state);
          assertValidView(state);
        }
        const roundTripped = parseSingularityState(serializeSingularityState(state));
        assert.deepEqual(roundTripped, state);
      }),
      { numRuns: 200 },
    );
  });

  it("advances monotonically for cumulative slots and fades transient crises smoothly when stepping forward", () => {
    fc.assert(
      fc.property(
        fc.constantFrom<1 | 2 | 4>(1, 2, 4),
        fc.array(fc.double({ min: 0, max: 20, noNaN: true, noDefaultInfinity: true }), { maxLength: 120 }),
        (speed, dts) => {
          let state = createInitialSingularityState();
          while (state.speed !== speed) state = cycleSingularitySpeed(state);
          let prevView = evaluateSingularityView(state);

          for (const dt of dts) {
            const nextState = stepSingularity(state, dt);
            assert.deepEqual(stepSingularity(state, dt), nextState, "stepSingularity must be deterministic");
            assertValidState(nextState);
            const nextView = evaluateSingularityView(nextState);
            assertValidView(nextState);

            assert.ok(nextState.beatIndex >= state.beatIndex);
            assert.ok(nextState.dismissedCount >= state.dismissedCount);
            assert.ok(nextView.overallProgress >= prevView.overallProgress - 1e-12);
            for (let i = 0; i < TOTAL_BEATS; i++) {
              if (TRANSIENT_SET.has(i)) {
                if (state.beatIndex === i && nextState.beatIndex === i) {
                  assert.ok(nextView.buildWeights[i]! >= prevView.buildWeights[i]! - 1e-12);
                } else if (state.beatIndex === i + 1 && nextState.beatIndex === i + 1) {
                  assert.ok(nextView.buildWeights[i]! <= prevView.buildWeights[i]! + 1e-12);
                }
              } else {
                assert.ok(nextView.buildWeights[i]! >= prevView.buildWeights[i]! - 1e-12);
              }
            }
            if (nextState.beatIndex === state.beatIndex) {
              assert.ok(nextView.typedPrompt.length >= prevView.typedPrompt.length);
            }

            state = nextState;
            prevView = nextView;
          }

          const totalNotifs = SINGULARITY_BEATS.filter((b) => b.notification !== null).length;
          assert.ok(state.dismissedCount <= totalNotifs);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("treats paused and completed states as fixed points under stepSingularity", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: LAST_BEAT_INDEX }),
        fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: -1000, max: 1e6, noNaN: false }),
        (beatIndex, progress, dt) => {
          const paused = toggleSingularityPause(jumpSingularityBeat(createInitialSingularityState(), beatIndex, progress));
          assert.deepEqual(stepSingularity(paused, dt), paused);

          const completed = jumpSingularityBeat(createInitialSingularityState(), LAST_BEAT_INDEX, 1);
          assert.equal(completed.completed, true);
          assert.deepEqual(stepSingularity(completed, dt), completed);
        },
      ),
      { numRuns: 300 },
    );
  });
});
