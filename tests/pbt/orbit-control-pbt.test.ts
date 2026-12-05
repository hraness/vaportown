import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  createOrbitControlState,
  getOrbitButtonAction,
  stepOrbitControlState,
  type OrbitControlEvent,
} from "../../packages/mockups/src/orbit-control-machine.ts";

const eventArb: fc.Arbitrary<OrbitControlEvent> = fc.oneof(
  fc.constant({ type: "dragged" } as const),
  fc.constant({ type: "toggle" } as const),
  fc.record({
    type: fc.constant("viewport-changed" as const),
    isRoomyDesktop: fc.boolean(),
  }),
  fc.record({
    type: fc.constant("config-changed" as const),
    requireDragToggle: fc.boolean(),
    isRoomyDesktop: fc.boolean(),
  }),
);

describe("orbit control machine invariants (PBT)", () => {
  it("enforces Lock/Orbit visibility invariants across arbitrary event sequences", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.array(eventArb, { maxLength: 50 }),
        (initialToggle, initialRoomy, events) => {
          let state = createOrbitControlState(initialToggle, initialRoomy);

          const checkInvariants = () => {
            const action = getOrbitButtonAction(state);
            if (!state.requireDragToggle) {
              assert.equal(state.dragEnabled, true);
              assert.equal(action, "hidden");
              return;
            }
            if (!state.dragEnabled) {
              assert.equal(state.hasDragged, false);
              assert.equal(action, "orbit");
            } else if (state.hasDragged) {
              assert.equal(action, "lock");
            } else {
              assert.equal(action, "hidden");
            }
          };

          checkInvariants();

          for (const event of events) {
            const prev = state;
            state = stepOrbitControlState(prev, event);
            checkInvariants();

            if (prev.requireDragToggle && event.type === "toggle") {
              if (!prev.dragEnabled) {
                // Clicking Orbit enables drag and hides the button until dragged
                assert.equal(state.dragEnabled, true);
                assert.equal(state.hasDragged, false);
                assert.equal(getOrbitButtonAction(state), "hidden");
              } else {
                // Clicking Lock disables drag and shows Orbit
                assert.equal(state.dragEnabled, false);
                assert.equal(state.hasDragged, false);
                assert.equal(getOrbitButtonAction(state), "orbit");
              }
            }

            if (
              prev.requireDragToggle &&
              prev.dragEnabled &&
              event.type === "dragged"
            ) {
              assert.equal(getOrbitButtonAction(state), "lock");
            }
          }
        },
      ),
      { numRuns: 400 },
    );
  });
});
