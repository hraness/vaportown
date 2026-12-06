import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  SINGULARITY_BEAT_DURATION_SEC,
  SINGULARITY_BEATS,
  SINGULARITY_ERAS,
  SINGULARITY_STORAGE_KEY,
  SINGULARITY_VERSION,
  TRANSIENT_CRISIS_INDICES,
  UNLOCK_IDS,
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
  type NotificationApp,
} from "../src/webgl/singularity-sim.ts";

describe("Singularity Narrative & Simulation Kernel", () => {
  it("is pure deterministic TypeScript with zero DOM, Three.js, Date.now, or Math.random", () => {
    const raw = readFileSync(new URL("../src/webgl/singularity-sim.ts", import.meta.url), "utf8");
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    assert.ok(!/^\s*import\b/m.test(code), "must have zero imports (no DOM or Three.js)");
    assert.ok(!/\b(window|document|localStorage|sessionStorage)\s*\./.test(code), "must not access DOM globals");
    assert.ok(!/\bHTMLElement\b/.test(code), "must not reference HTMLElement");
    assert.ok(!/Date\.now\s*\(/.test(code), "must not call Date.now()");
    assert.ok(!/Math\.random\s*\(/.test(code), "must not call Math.random()");
  });

  it("defines 12 eras and 48 narrative beats mapped 1:1 to UNLOCK_IDS", () => {
    assert.equal(SINGULARITY_STORAGE_KEY, "vapor.singularity.v1");
    assert.equal(SINGULARITY_VERSION, 1);
    assert.equal(SINGULARITY_BEAT_DURATION_SEC, 14);

    assert.equal(SINGULARITY_ERAS.length, 12);
    assert.equal(UNLOCK_IDS.length, 48);
    assert.equal(new Set(UNLOCK_IDS).size, 48);
    assert.equal(SINGULARITY_BEATS.length, 48);
    assert.deepEqual(TRANSIENT_CRISIS_INDICES, [12, 32]);
    assert.equal(UNLOCK_IDS[12], "ridge_wildfire");
    assert.equal(UNLOCK_IDS[32], "incoming_meteor");
    assert.equal(UNLOCK_IDS[47], "sandwich_monument");

    for (let e = 0; e < 12; e++) {
      const era = SINGULARITY_ERAS[e]!;
      assert.equal(era.id, e + 1);
      assert.deepEqual(era.beatRange, [e * 4, e * 4 + 3]);
    }

    let prevK = 0;
    let prevMissed = 0;
    for (let i = 0; i < 48; i++) {
      const beat = SINGULARITY_BEATS[i]!;
      assert.equal(beat.index, i);
      assert.equal(beat.unlockId, UNLOCK_IDS[i]);
      const expectedEraId = Math.floor(i / 4) + 1;
      assert.equal(beat.eraId, expectedEraId);
      assert.ok(beat.title.length > 0);
      assert.ok(beat.humanPrompt.length > 0);
      assert.ok(beat.agentName.length > 0);
      assert.ok(beat.agentResponse.length > 0);
      assert.ok(beat.telemetry.kardashev >= prevK, `kardashev regressed at beat ${i}`);
      assert.ok(beat.telemetry.meetingsMissed >= prevMissed, `meetingsMissed regressed at beat ${i}`);
      prevK = beat.telemetry.kardashev;
      prevMissed = beat.telemetry.meetingsMissed;
    }
  });

  it("distributes 36+ escalating notifications across both macbook and iphone", () => {
    const notifications = SINGULARITY_BEATS.map((b) => b.notification).filter((n) => n !== null);
    assert.ok(notifications.length >= 36, `expected >= 36 notifications, got ${notifications.length}`);

    const ids = new Set(notifications.map((n) => n.id));
    assert.equal(ids.size, notifications.length, "notification ids must be unique");

    const macbookCount = notifications.filter((n) => n.device === "macbook").length;
    const iphoneCount = notifications.filter((n) => n.device === "iphone").length;
    assert.ok(macbookCount >= 14, `expected >= 14 macbook notifications, got ${macbookCount}`);
    assert.ok(iphoneCount >= 14, `expected >= 14 iphone notifications, got ${iphoneCount}`);

    const apps = new Set<NotificationApp>(notifications.map((n) => n.app));
    for (const app of ["Calendar", "Slack", "iMessage", "Mail", "Alert"] as const) {
      assert.ok(apps.has(app), `missing notification app: ${app}`);
    }
  });

  it("steps cleanly, respects pause & speed, counts dismissals once at 0.78, and completes at beat 47", () => {
    let state = createInitialSingularityState();
    assert.equal(state.beatIndex, 0);
    assert.equal(state.beatElapsedSec, 0);
    assert.equal(state.paused, false);
    assert.equal(state.speed, 1);
    assert.equal(state.completed, false);
    assert.equal(state.dismissedCount, 0);

    // Negative / NaN / Infinity dtSec are no-ops.
    assert.deepEqual(stepSingularity(state, -5), state);
    assert.deepEqual(stepSingularity(state, 0), state);
    assert.deepEqual(stepSingularity(state, Number.NaN), state);
    assert.deepEqual(stepSingularity(state, Number.POSITIVE_INFINITY), state);

    // Paused state does not advance.
    const paused = toggleSingularityPause(state);
    assert.equal(paused.paused, true);
    assert.deepEqual(stepSingularity(paused, 5), paused);
    assert.equal(toggleSingularityPause(paused).paused, false);

    // Step through beat 0 (which has a notification) in fine steps.
    // Crossing 0.78 * 14 = 10.92s should increment dismissedCount exactly once.
    for (let i = 0; i < 10; i++) {
      state = stepSingularity(state, 1);
    }
    assert.equal(state.beatIndex, 0);
    assert.equal(state.dismissedCount, 0);

    state = stepSingularity(state, 1); // 11s >= 10.92s
    assert.equal(state.beatIndex, 0);
    assert.equal(state.dismissedCount, 1);

    state = stepSingularity(state, 1); // 12s -> should not double-count
    assert.equal(state.dismissedCount, 1);

    // Advance into beat 1.
    state = stepSingularity(state, 3); // 15s total -> beat 1 at 1s
    assert.equal(state.beatIndex, 1);
    assert.equal(state.beatElapsedSec, 1);
    assert.equal(state.dismissedCount, 1);

    // Speed cycling: 1 -> 2 -> 4 -> 1.
    state = cycleSingularitySpeed(state);
    assert.equal(state.speed, 2);
    state = stepSingularity(state, 2); // +4s -> beat 1 at 5s
    assert.equal(state.beatElapsedSec, 5);
    state = cycleSingularitySpeed(state);
    assert.equal(state.speed, 4);
    state = cycleSingularitySpeed(state);
    assert.equal(state.speed, 1);

    // Beat 7 has no notification: crossing 0.78 must NOT increment dismissedCount.
    let noNotif = jumpSingularityBeat(createInitialSingularityState(), 7, 0);
    assert.equal(SINGULARITY_BEATS[7]!.notification, null);
    noNotif = stepSingularity(noNotif, SINGULARITY_BEAT_DURATION_SEC);
    assert.equal(noNotif.beatIndex, 8);
    assert.equal(noNotif.dismissedCount, 0);

    // Step all the way through the entire 48-beat arc (672s) to completion.
    let full = createInitialSingularityState();
    const totalNotifBeats = SINGULARITY_BEATS.filter((b) => b.notification !== null).length;
    for (let step = 0; step < 720; step++) {
      full = stepSingularity(full, 1);
    }
    assert.equal(full.beatIndex, 47);
    assert.equal(full.beatElapsedSec, SINGULARITY_BEAT_DURATION_SEC);
    assert.equal(full.completed, true);
    assert.equal(full.dismissedCount, totalNotifBeats);

    // Further stepping after completion is a no-op.
    assert.deepEqual(stepSingularity(full, 10), full);
  });

  it("advances, jumps, and resets safely without overflowing", () => {
    let state = createInitialSingularityState();
    state = advanceSingularityBeat(state);
    assert.equal(state.beatIndex, 1);
    assert.equal(state.beatElapsedSec, 0);
    assert.equal(state.completed, false);

    state = jumpSingularityBeat(state, 999, 0.5);
    assert.equal(state.beatIndex, 47);
    assert.equal(state.beatElapsedSec, 0.5 * SINGULARITY_BEAT_DURATION_SEC);
    assert.equal(state.completed, false);

    state = advanceSingularityBeat(state);
    assert.equal(state.beatIndex, 47);
    assert.equal(state.beatElapsedSec, SINGULARITY_BEAT_DURATION_SEC);
    assert.equal(state.completed, true);

    const jumpedNeg = jumpSingularityBeat(state, -5, -2);
    assert.equal(jumpedNeg.beatIndex, 0);
    assert.equal(jumpedNeg.beatElapsedSec, 0);
    assert.equal(jumpedNeg.completed, false);

    assert.deepEqual(resetSingularityState(), createInitialSingularityState());
  });

  it("parses corrupt, hostile, and future-version storage payloads safely", () => {
    const initial = createInitialSingularityState();
    assert.deepEqual(parseSingularityState(null), initial);
    assert.deepEqual(parseSingularityState(undefined), initial);
    assert.deepEqual(parseSingularityState(""), initial);
    assert.deepEqual(parseSingularityState("not-json"), initial);
    assert.deepEqual(parseSingularityState("[]"), initial);
    assert.deepEqual(parseSingularityState("42"), initial);

    // Clamping out-of-range fields.
    const clamped = parseSingularityState(
      JSON.stringify({
        v: 1,
        beatIndex: 999,
        beatElapsedSec: -100,
        paused: "yes",
        speed: 99,
        completed: false,
        dismissedCount: -5,
      }),
    );
    assert.equal(clamped.beatIndex, 47);
    assert.equal(clamped.beatElapsedSec, 0);
    assert.equal(clamped.paused, false);
    assert.equal(clamped.speed, 1);
    assert.equal(clamped.dismissedCount, 0);
    assert.equal(clamped.readOnlyFuture, false);

    // Completed cannot be true before beat 47.
    const earlyCompleted = parseSingularityState(JSON.stringify({ v: 1, beatIndex: 39, completed: true }));
    assert.equal(earlyCompleted.beatIndex, 39);
    assert.equal(earlyCompleted.completed, false);

    // Prototype pollution defense.
    const hostile = parseSingularityState(
      '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"beatIndex":12,"speed":4}',
    );
    assert.equal(hostile.beatIndex, 12);
    assert.equal(hostile.speed, 4);
    assert.equal(({} as Record<string, unknown>)["polluted"], undefined);

    // Future schema version sets readOnlyFuture: true.
    const future = parseSingularityState(JSON.stringify({ v: SINGULARITY_VERSION + 2, beatIndex: 10, speed: 2 }));
    assert.equal(future.readOnlyFuture, true);
    assert.equal(future.v, SINGULARITY_VERSION + 2);
    assert.equal(future.beatIndex, 10);
    assert.equal(future.speed, 2);

    // Round-trip serialization.
    const live = jumpSingularityBeat(cycleSingularitySpeed(initial), 22, 0.5);
    assert.deepEqual(parseSingularityState(serializeSingularityState(live)), live);
  });

  it("evaluates view choreography, >=0.38 notification phases, transient crisis fade-outs, and HUD status", () => {
    // Beat 22 is Era 6 ("Sunken Atlantis Rises", K 0.93) and has a notification.
    const at = (beatIndex: number, progress: number) =>
      evaluateSingularityView(jumpSingularityBeat(createInitialSingularityState(), beatIndex, progress));

    const v0 = at(22, 0);
    assert.equal(v0.totalBeats, 48);
    assert.equal(v0.totalEras, 12);
    assert.equal(v0.typedPrompt, "");
    assert.equal(v0.typingDone, false);
    assert.equal(v0.agentVisible, false);
    assert.equal(v0.wonderVisible, false);
    assert.equal(v0.notificationPhase, "none");
    assert.equal(v0.notificationSlide, 0);
    assert.equal(v0.activeNotification, null);
    assert.equal(v0.dismissHighlight, false);
    assert.equal(v0.buildWeights.length, 48);
    assert.equal(v0.buildWeights[21], 1);
    assert.equal(v0.buildWeights[22], 0);
    assert.equal(v0.buildWeights[23], 0);
    assert.equal(v0.buildWeights[12], 0, "wildfire slot 12 must be 0 by beat 22");
    assert.deepEqual(
      v0.history.map((b) => b.index),
      [20, 21, 22],
    );
    assert.equal(describeSingularityStatus(v0), "Era 6/12 · Sunken Atlantis Rises · K 0.93");

    // Mid-typing (0.12)
    const vTyping = at(22, 0.12);
    assert.ok(vTyping.typedPrompt.length > 0 && vTyping.typedPrompt.length < vTyping.beat.humanPrompt.length);
    assert.equal(vTyping.typingDone, false);
    assert.notEqual(vTyping.revisionKey, v0.revisionKey);

    // Typing done (0.24), agent not yet visible until 0.26
    const vDone = at(22, 0.24);
    assert.equal(vDone.typedPrompt, vDone.beat.humanPrompt);
    assert.equal(vDone.typingDone, true);
    assert.equal(vDone.agentVisible, false);

    const vAgent = at(22, 0.26);
    assert.equal(vAgent.agentVisible, true);

    // Notifications must remain strictly "none" before 0.38 so they never overlap popover closing at 0.34.
    const vPreNotif = at(22, 0.37);
    assert.equal(vPreNotif.notificationPhase, "none");
    assert.equal(vPreNotif.notificationSlide, 0);
    assert.equal(vPreNotif.activeNotification, null);

    // Notification entering (0.38..0.46)
    const vEnter = at(22, 0.42);
    assert.equal(vEnter.notificationPhase, "entering");
    assert.ok(vEnter.notificationSlide > 0 && vEnter.notificationSlide < 1);
    assert.ok(vEnter.activeNotification !== null);
    assert.ok(vEnter.buildWeights[22]! > 0 && vEnter.buildWeights[22]! < 1);

    // Notification shown (0.46..0.72)
    const vShown = at(22, 0.55);
    assert.equal(vShown.notificationPhase, "shown");
    assert.equal(vShown.notificationSlide, 1);
    assert.equal(vShown.dismissHighlight, false);

    // Dismiss highlight (0.70)
    const vHighlight = at(22, 0.70);
    assert.equal(vHighlight.dismissHighlight, true);

    // Notification dismissing (0.72..0.84)
    const vDismissing = at(22, 0.76);
    assert.equal(vDismissing.notificationPhase, "dismissing");
    assert.ok(vDismissing.notificationSlide > 0 && vDismissing.notificationSlide < 1);
    assert.equal(vDismissing.dismissHighlight, true);
    assert.equal(vDismissing.buildWeights[22], 1);

    // Notification dismissed (>= 0.84)
    const vDismissed = at(22, 0.90);
    assert.equal(vDismissed.notificationPhase, "dismissed");
    assert.equal(vDismissed.notificationSlide, 0);
    assert.equal(vDismissed.activeNotification, null);
    assert.equal(vDismissed.dismissHighlight, false);

    // Wonder banner visibility on beat 3 (which has a wonderBanner).
    assert.equal(at(3, 0.30).wonderVisible, false);
    assert.equal(at(3, 0.34).wonderVisible, true);

    // Transient crisis #1: slot 12 (ridge_wildfire) rises on beat 12, fades 1 -> 0 on beat 13, stays 0 >= 14.
    assert.equal(at(11, 0.99).buildWeights[12], 0);
    assert.equal(at(12, 0.0).buildWeights[12], 0);
    assert.ok(at(12, 0.5).buildWeights[12]! > 0 && at(12, 0.5).buildWeights[12]! < 1);
    assert.equal(at(12, 0.9).buildWeights[12], 1);
    assert.equal(at(13, 0.0).buildWeights[12], 1);
    assert.ok(at(13, 0.5).buildWeights[12]! > 0 && at(13, 0.5).buildWeights[12]! < 1);
    assert.equal(at(13, 0.8).buildWeights[12], 0);
    assert.equal(at(14, 0.0).buildWeights[12], 0);

    // Transient crisis #2: slot 32 (incoming_meteor) rises on beat 32, fades 1 -> 0 on beat 33, stays 0 >= 34.
    assert.equal(at(31, 0.99).buildWeights[32], 0);
    assert.equal(at(32, 0.0).buildWeights[32], 0);
    assert.ok(at(32, 0.5).buildWeights[32]! > 0 && at(32, 0.5).buildWeights[32]! < 1);
    assert.equal(at(32, 0.9).buildWeights[32], 1);
    assert.equal(at(33, 0.0).buildWeights[32], 1);
    assert.ok(at(33, 0.5).buildWeights[32]! > 0 && at(33, 0.5).buildWeights[32]! < 1);
    assert.equal(at(33, 0.8).buildWeights[32], 0);
    assert.equal(at(34, 0.0).buildWeights[32], 0);

    // History at beat 0 has length 1, at beat 1 has length 2.
    assert.deepEqual(
      at(0, 0).history.map((b) => b.index),
      [0],
    );
    assert.deepEqual(
      at(1, 0).history.map((b) => b.index),
      [0, 1],
    );

    // Completed state has all 46 cumulative buildWeights === 1 and the 2 transient crisis slots === 0.
    const completedView = at(47, 1);
    assert.equal(completedView.state.completed, true);
    assert.equal(completedView.beatProgress, 1);
    assert.equal(completedView.overallProgress, 1);
    for (let i = 0; i < 48; i++) {
      const expected = TRANSIENT_CRISIS_INDICES.includes(i) ? 0 : 1;
      assert.equal(completedView.buildWeights[i], expected, `completed buildWeight[${i}] mismatch`);
    }
  });
});
