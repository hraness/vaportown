import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createOrbitControlState,
  getOrbitButtonAction,
  stepOrbitControlState,
} from "../src/orbit-control-machine.ts";

describe("orbit control state machine", () => {
  it("starts roomy desktop unlocked with no button until dragged, then reveals Lock", () => {
    const s0 = createOrbitControlState(true, true);
    assert.equal(s0.dragEnabled, true);
    assert.equal(getOrbitButtonAction(s0), "hidden");

    const s1 = stepOrbitControlState(s0, { type: "dragged" });
    assert.equal(s1.dragEnabled, true);
    assert.equal(s1.hasDragged, true);
    assert.equal(getOrbitButtonAction(s1), "lock");

    // Subsequent drag frames return the exact same state reference
    assert.equal(stepOrbitControlState(s1, { type: "dragged" }), s1);
  });

  it("switches Lock -> Orbit, and hides the button after clicking Orbit until dragged again", () => {
    const dragged = stepOrbitControlState(createOrbitControlState(true, true), {
      type: "dragged",
    });
    assert.equal(getOrbitButtonAction(dragged), "lock");

    const locked = stepOrbitControlState(dragged, { type: "toggle" });
    assert.equal(locked.dragEnabled, false);
    assert.equal(locked.hasDragged, false);
    assert.equal(getOrbitButtonAction(locked), "orbit");

    const reenabled = stepOrbitControlState(locked, { type: "toggle" });
    assert.equal(reenabled.dragEnabled, true);
    assert.equal(reenabled.hasDragged, false);
    assert.equal(getOrbitButtonAction(reenabled), "hidden");

    const draggedAgain = stepOrbitControlState(reenabled, { type: "dragged" });
    assert.equal(getOrbitButtonAction(draggedAgain), "lock");
  });

  it("starts compact and touch viewports locked with Orbit visible, then hides until dragged", () => {
    const s0 = createOrbitControlState(true, false);
    assert.equal(s0.dragEnabled, false);
    assert.equal(getOrbitButtonAction(s0), "orbit");

    // Drag events while locked are ignored
    assert.equal(stepOrbitControlState(s0, { type: "dragged" }), s0);

    const unlocked = stepOrbitControlState(s0, { type: "toggle" });
    assert.equal(unlocked.dragEnabled, true);
    assert.equal(getOrbitButtonAction(unlocked), "hidden");

    const dragged = stepOrbitControlState(unlocked, { type: "dragged" });
    assert.equal(getOrbitButtonAction(dragged), "lock");
  });

  it("preserves explicit Lock across roomy resizes and locks on compact viewports", () => {
    const s0 = createOrbitControlState(true, true);
    const s1 = stepOrbitControlState(s0, { type: "dragged" });
    const locked = stepOrbitControlState(s1, { type: "toggle" });

    const roomyResized = stepOrbitControlState(locked, {
      type: "viewport-changed",
      isRoomyDesktop: true,
    });
    assert.equal(roomyResized.dragEnabled, false);
    assert.equal(getOrbitButtonAction(roomyResized), "orbit");

    const unlocked = stepOrbitControlState(roomyResized, { type: "toggle" });
    const dragged = stepOrbitControlState(unlocked, { type: "dragged" });
    assert.equal(getOrbitButtonAction(dragged), "lock");

    const compact = stepOrbitControlState(dragged, {
      type: "viewport-changed",
      isRoomyDesktop: false,
    });
    assert.equal(compact.dragEnabled, false);
    assert.equal(compact.hasDragged, false);
    assert.equal(getOrbitButtonAction(compact), "orbit");

    const backToRoomy = stepOrbitControlState(compact, {
      type: "viewport-changed",
      isRoomyDesktop: true,
    });
    assert.equal(backToRoomy.dragEnabled, true);
    assert.equal(backToRoomy.hasDragged, false);
    assert.equal(getOrbitButtonAction(backToRoomy), "hidden");
  });

  it("never shows a button when requireDragToggle is false", () => {
    const s0 = createOrbitControlState(false, false);
    assert.equal(s0.dragEnabled, true);
    assert.equal(getOrbitButtonAction(s0), "hidden");
    const s1 = stepOrbitControlState(s0, { type: "dragged" });
    assert.equal(getOrbitButtonAction(s1), "hidden");
  });
});
