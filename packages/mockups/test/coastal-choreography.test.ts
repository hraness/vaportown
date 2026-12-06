import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  COASTAL_DURATION,
  COASTAL_STEPS,
  coastalStepAt,
  isCoastalAnimatingAt,
  nextCoastalWakeDelayMs,
} from "../src/coastal-story.ts";
import { COASTAL_SCENARIO_ID, getScenarioById } from "../src/scenarios.ts";
import { getThemeById } from "../src/themes.ts";
import { renderSceneToCanvas } from "../src/webgl/canvas-renderer.ts";
import { evaluateCoastalBrowserState } from "../src/webgl/coastal-browser.ts";
import {
  cubicBezier,
  evaluateCoastalPhoneState,
  iosBannerSpring,
  paintCoastalPhone,
  PHONE_HEIGHT,
  PHONE_WIDTH,
} from "../src/webgl/coastal-phone.ts";
import { AUTHENTICATOR_PRIMARY, drawAuthenticatorApp } from "../src/webgl/ios-authenticator.ts";

function createRecordingCanvas(width = 804, height = 1748) {
  if (typeof globalThis.Path2D === "undefined") {
    (globalThis as unknown as { Path2D: unknown }).Path2D = class FakePath2D {};
  }
  const texts: string[] = [];
  let shadowBlurWrites = 0;
  let currentShadowBlur = 0;

  const gradientStub = {
    addColorStop() {},
  };

  const ctxStub: Record<string, unknown> = {
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    lineCap: "butt",
    lineJoin: "miter",
    globalAlpha: 1,
    font: "12px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    imageSmoothingEnabled: true,
    imageSmoothingQuality: "high",
    save() {},
    restore() {},
    setTransform() {},
    translate() {},
    scale() {},
    rotate() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    rect() {},
    clip() {},
    fill() {},
    stroke() {},
    fillText(value: unknown) {
      texts.push(String(value));
    },
    measureText(value: unknown) {
      return { width: String(value).length * 6.5 };
    },
    createLinearGradient() {
      return gradientStub;
    },
    createRadialGradient() {
      return gradientStub;
    },
  };

  Object.defineProperty(ctxStub, "shadowBlur", {
    get() {
      return currentShadowBlur;
    },
    set(v: number) {
      currentShadowBlur = v;
      if (v > 0) shadowBlurWrites += 1;
    },
  });

  const canvas = {
    width,
    height,
    dataset: {} as Record<string, string>,
    getContext(kind: string) {
      return kind === "2d" ? (ctxStub as unknown as CanvasRenderingContext2D) : null;
    },
  } as unknown as HTMLCanvasElement;

  return {
    canvas,
    ctx: ctxStub as unknown as CanvasRenderingContext2D,
    texts,
    getShadowBlurWrites: () => shadowBlurWrites,
  };
}

describe("COASTAL_STEPS navigation & landing journey contracts", () => {
  it("preserves exact step ids, button labels, and phone accessibility regexes", () => {
    assert.deepEqual(
      COASTAL_STEPS.map((s) => s.id),
      ["dispatch", "handoff", "verify", "resume", "teach", "done"],
    );
    assert.deepEqual(
      COASTAL_STEPS.map((s) => s.label),
      ["Dispatch", "Sign in", "Verify", "Resume", "Teach", "Review"],
    );

    const byId = Object.fromEntries(COASTAL_STEPS.map((s) => [s.id, s]));
    assert.match(byId.handoff!.phone, /notification asking you to sign in/);
    assert.match(byId.handoff!.phone, /iPhone notification asking you to sign in/);
    assert.match(byId.verify!.phone, /sign-in is waiting/);
    assert.match(byId.resume!.phone, /showing the staging smoke checks in progress/);
    assert.match(byId.teach!.phone, /running staging task details/);
    assert.match(byId.done!.phone, /showing the staging smoke checks finished/);
  });
});

describe("60fps Mac browser choreography & cursor continuity", () => {
  it("interpolates cursor smoothly with zero single-frame teleports > 40px across 16ms ticks", () => {
    let prev = evaluateCoastalBrowserState(7000).cursor;
    let maxStepPx = 0;

    for (let t = 7016; t <= 25200; t += 16) {
      const cur = evaluateCoastalBrowserState(t).cursor;
      const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y);
      if (dist > maxStepPx) maxStepPx = dist;
      assert.ok(
        dist <= 40,
        `cursor teleported ${dist.toFixed(2)}px between ${t - 16}ms and ${t}ms`,
      );
      prev = cur;
    }

    assert.ok(maxStepPx > 8 && maxStepPx < 30, `expected smooth peak speed, got ${maxStepPx}`);
  });

  it("enters 2FA code 419728 one digit at a time without 2-digit jumps", () => {
    let prevCount = 0;
    for (let t = 11000; t <= 13500; t += 16) {
      const state = evaluateCoastalBrowserState(t);
      const count = state.otpDigits.filter((d) => d.progress > 0).length;
      assert.ok(
        count - prevCount <= 1,
        `OTP jumped from ${prevCount} to ${count} digits at ${t}ms`,
      );
      prevCount = count;
    }
    assert.equal(prevCount, 6);
    assert.equal(
      evaluateCoastalBrowserState(13400)
        .otpDigits.map((d) => d.char)
        .join(""),
      "419728",
    );
  });

  it("animates macOS window appear & close while keeping sample frames settled", () => {
    const opening = evaluateCoastalBrowserState(7040);
    assert.ok(opening.windowScale > 0.968 && opening.windowScale < 1);
    assert.ok(opening.windowAlpha > 0 && opening.windowAlpha < 1);

    for (const sampleMs of [7800, 12900, 16300, 22600]) {
      const settled = evaluateCoastalBrowserState(sampleMs);
      assert.equal(settled.windowScale, 1);
      assert.equal(settled.windowAlpha, 1);
    }

    const closing = evaluateCoastalBrowserState(25120);
    assert.ok(closing.windowScale < 1 && closing.windowScale > 0.975);
    assert.ok(closing.windowAlpha > 0 && closing.windowAlpha < 1);
  });
});

describe("iOS Authenticator & SpringBoard app switcher choreography", () => {
  it("springs push banner with subtle ~4px overshoot and settles to y=70 before sample=7800", () => {
    assert.equal(iosBannerSpring(0), 0);
    assert.equal(iosBannerSpring(1), 1);

    const handoffStep = COASTAL_STEPS.find((s) => s.id === "handoff")!;
    let maxBannerY = -Infinity;
    for (let t = 7000; t <= 7420; t += 10) {
      const s = evaluateCoastalPhoneState(handoffStep, t);
      if (s.bannerY > maxBannerY) maxBannerY = s.bannerY;
    }
    assert.ok(maxBannerY > 72 && maxBannerY < 77, `expected ~4px overshoot, got ${maxBannerY}`);
    assert.equal(evaluateCoastalPhoneState(handoffStep, 7800).bannerY, 70);

    const morphMid = evaluateCoastalPhoneState(handoffStep, 10680);
    assert.equal(morphMid.mode, "handoff-launch");
    assert.ok(morphMid.launchProgress > 0.2 && morphMid.launchProgress < 0.98);
  });

  it("swipes via iOS home-bar switcher to Authenticator at verify sample=12900 and swipes back", () => {
    assert.equal(cubicBezier(0.28, 0.88, 0.22, 1, 0), 0);
    assert.equal(cubicBezier(0.28, 0.88, 0.22, 1, 1), 1);

    const verifyStep = COASTAL_STEPS.find((s) => s.id === "verify")!;
    const lift = evaluateCoastalPhoneState(verifyStep, 11180);
    assert.equal(lift.mode, "verify-vapor");
    assert.ok(lift.homeBarY < 855);

    const swipeIn = evaluateCoastalPhoneState(verifyStep, 11500);
    assert.equal(swipeIn.mode, "switcher-to-auth");
    assert.ok(swipeIn.switcherScale >= 0.899 && swipeIn.switcherScale < 0.92);
    assert.ok(swipeIn.vaporCardX > 100 && swipeIn.authCardX > -300);

    const sample = evaluateCoastalPhoneState(verifyStep, verifyStep.sample);
    assert.equal(sample.mode, "authenticator");
    assert.equal(sample.copiedProgress, 1);
    assert.ok(sample.remainingSec > 18 && sample.remainingSec < 20);

    const swipeBack = evaluateCoastalPhoneState(verifyStep, 13935);
    assert.equal(swipeBack.mode, "switcher-to-vapor");
    assert.ok(swipeBack.switcherScale >= 0.899 && swipeBack.switcherScale < 0.92);

    const settledBack = evaluateCoastalPhoneState(verifyStep, 14500);
    assert.equal(settledBack.mode, "verify-vapor");
  });

  it("renders crisp vector Authenticator app and phone screens with zero shadowBlur", () => {
    const rec = createRecordingCanvas();
    drawAuthenticatorApp(rec.ctx, { remainingSec: 19.1, copiedProgress: 1 });
    assert.equal(rec.getShadowBlurWrites(), 0);
    assert.ok(rec.texts.includes("Authenticator"));
    assert.ok(rec.texts.includes(AUTHENTICATOR_PRIMARY.issuer));
    assert.ok(rec.texts.includes(AUTHENTICATOR_PRIMARY.code));
    assert.ok(rec.texts.includes("Copied 419 728 · Universal Clipboard"));

    const phoneRec = createRecordingCanvas(PHONE_WIDTH * 2, PHONE_HEIGHT * 2);
    const verifyStep = COASTAL_STEPS.find((s) => s.id === "verify")!;
    paintCoastalPhone(phoneRec.canvas, verifyStep, 0, undefined, verifyStep.sample);
    assert.equal(phoneRec.canvas.dataset.phoneScreen, "ready");
    assert.equal(phoneRec.getShadowBlurWrites(), 0);

    const desktopRec = createRecordingCanvas(1920, 1160);
    const scenario = getScenarioById(COASTAL_SCENARIO_ID);
    const theme = getThemeById("tokyo-night");
    for (const t of [80, 5450, 6900, 7100, 7800, 12900, 16300, 22600, 25100, 26100]) {
      renderSceneToCanvas(desktopRec.canvas, scenario.evaluate(t), theme);
    }
    assert.equal(desktopRec.getShadowBlurWrites(), 0);
  });
});

describe("nextCoastalWakeDelayMs & evaluateCoastalHandoff gating", () => {
  it("requests RAF (0ms) during active motion and sleeps (> 16ms) during settled reading holds", () => {
    for (const activeMs of [0, 120, 3200, 6900, 7200, 9500, 11500, 12900, 14000, 15800, 20100, 22600, 25100, 30600]) {
      assert.equal(isCoastalAnimatingAt(activeMs), true, `expected ${activeMs}ms to be active`);
      assert.equal(nextCoastalWakeDelayMs(activeMs), 0, `expected 0ms RAF wake at ${activeMs}ms`);
    }

    for (const [holdMs, expectedWakeAt] of [
      [6000, 6820],
      [8000, 9100],
      [14800, 15400],
      [17000, 19400],
      [26100, 30500],
    ] as const) {
      assert.equal(isCoastalAnimatingAt(holdMs), false, `expected ${holdMs}ms to be a static hold`);
      const delay = nextCoastalWakeDelayMs(holdMs);
      assert.ok(delay > 16, `expected delay > 16ms at ${holdMs}ms, got ${delay}`);
      assert.equal(holdMs + delay, expectedWakeAt);
    }
  });

  it("evaluates coastal-handoff deterministically with menubar unfold/close and hold-aware revisionKey", () => {
    const scenario = getScenarioById(COASTAL_SCENARIO_ID);
    assert.equal(scenario.durationMs, COASTAL_DURATION);

    const opening = scenario.evaluate(80);
    assert.ok(opening.menubar?.openProgress !== undefined);
    assert.ok(opening.menubar.openProgress > 0 && opening.menubar.openProgress < 1);

    const settledOpen = scenario.evaluate(5450);
    assert.equal(settledOpen.menubar?.openProgress, 1);

    const closing = scenario.evaluate(6910);
    assert.ok(closing.menubar?.openProgress !== undefined);
    assert.ok(closing.menubar.openProgress > 0 && closing.menubar.openProgress < 1);

    // Static hold timestamps share the exact same revisionKey (zero wasted DesktopCanvas paints)
    const holdA = scenario.evaluate(16500);
    const holdB = scenario.evaluate(18900);
    assert.equal(holdA.revisionKey, holdB.revisionKey);

    // Active animation frames produce distinct 16ms-quantized revisionKeys
    const animA = scenario.evaluate(21000);
    const animB = scenario.evaluate(21032);
    assert.notEqual(animA.revisionKey, animB.revisionKey);

    // Determinism across repeated evaluations
    for (let t = 0; t <= COASTAL_DURATION; t += 950) {
      const s1 = scenario.evaluate(t);
      const s2 = scenario.evaluate(t);
      assert.deepEqual(s1, s2);
      assert.equal(s1.coastalStep, coastalStepAt(t));
    }
  });
});
