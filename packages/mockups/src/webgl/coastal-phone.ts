import {
  drawHomeScreen,
  drawIPhone,
  drawNotification,
  IPHONE,
  PHONE_HEIGHT,
  PHONE_WIDTH,
} from "@vaportown/phonemock";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import { coastalNotification, type CoastalStep } from "../coastal-story.js";
import { drawAuthenticatorApp } from "./ios-authenticator.js";

export { PHONE_HEIGHT, PHONE_WIDTH };

type TaskStepId = Exclude<CoastalStep["id"], "dispatch" | "handoff">;

// IOSTasksView and IOSTaskDetailSheet, populated with the same synthetic run as the Mac.
const taskScreens: Record<TaskStepId, { readonly url: string; readonly status: string }> = {
  verify: { url: new URL("../assets/ios-verify.webp", import.meta.url).href, status: "Waiting for sign-in on your Mac." },
  resume: { url: new URL("../assets/ios-resume.webp", import.meta.url).href, status: "Opening the staging dashboard." },
  teach: { url: new URL("../assets/ios-teach.webp", import.meta.url).href, status: "Following your demonstration." },
  done: { url: new URL("../assets/ios-done.webp", import.meta.url).href, status: "All four staging checks passed." },
};

const previousTaskStep: Partial<Record<TaskStepId, TaskStepId>> = {
  resume: "verify",
  teach: "resume",
  done: "teach",
};

const images = new Map<string, HTMLImageElement>();
const noop = () => {};
let preloadedAll = false;

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

/** Evaluates a CSS `cubic-bezier(x1, y1, x2, y2)` timing curve at progress `t` in [0, 1]. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  const target = clamp01(t);
  if (target === 0 || target === 1) return target;

  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const sampleDerivX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s;

  let s = target;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(s) - target;
    if (Math.abs(err) < 1e-6) break;
    const d = sampleDerivX(s);
    if (Math.abs(d) < 1e-6) break;
    s = clamp01(s - err / d);
  }
  if (Math.abs(sampleX(s) - target) > 1e-4) {
    let lo = 0;
    let hi = 1;
    s = target;
    for (let i = 0; i < 10; i++) {
      const x = sampleX(s);
      if (Math.abs(x - target) < 1e-6) break;
      if (target > x) lo = s;
      else hi = s;
      s = 0.5 * (lo + hi);
    }
  }
  return sampleY(s);
}

/** Damped iOS push-banner spring with ~4px overshoot settling cleanly to 1 at u = 1. */
export function iosBannerSpring(t: number): number {
  const u = clamp01(t);
  if (u === 0 || u === 1) return u;
  const raw = 1 - Math.exp(-7.4 * u) * Math.cos(5.0 * u);
  const endRaw = 1 - Math.exp(-7.4) * Math.cos(5.0);
  return raw + (1 - endRaw) * u;
}

export interface CoastalPhoneVisualState {
  readonly mode:
    | "home"
    | "handoff-banner"
    | "handoff-launch"
    | "verify-vapor"
    | "switcher-to-auth"
    | "authenticator"
    | "switcher-to-vapor"
    | "task-transition"
    | "task-settled";
  readonly bannerY: number;
  readonly bannerTapScale: number;
  readonly launchProgress: number;
  readonly homeBarY: number;
  readonly vaporCardX: number;
  readonly authCardX: number;
  readonly switcherScale: number;
  readonly remainingSec: number;
  readonly copiedProgress: number;
  readonly stepCrossfade: number;
}

export function evaluateCoastalPhoneState(
  step: CoastalStep,
  timeMs: number = step.sample,
): CoastalPhoneVisualState {
  const t = Number.isFinite(timeMs) ? timeMs : step.sample;
  const base: CoastalPhoneVisualState = {
    mode: "home",
    bannerY: 70,
    bannerTapScale: 1,
    launchProgress: 0,
    homeBarY: IPHONE.height - 14,
    vaporCardX: 0,
    authCardX: -426,
    switcherScale: 1,
    remainingSec: 21,
    copiedProgress: 0,
    stepCrossfade: 1,
  };

  if (step.id === "dispatch") {
    return base;
  }

  if (step.id === "handoff") {
    if (t < 10300) {
      const dropU = clamp01((t - 7000) / 420);
      const spring = iosBannerSpring(dropU);
      return {
        ...base,
        mode: "handoff-banner",
        bannerY: -95 + (70 - -95) * spring,
      };
    }
    const tapPulse = t < 10520 ? Math.sin(Math.PI * clamp01((t - 10300) / 220)) : 0;
    const morphU = clamp01((t - 10420) / 580);
    const launchProgress = cubicBezier(0.32, 0.72, 0, 1, morphU);
    return {
      ...base,
      mode: "handoff-launch",
      bannerY: 70,
      bannerTapScale: 1 - 0.032 * tapPulse,
      launchProgress,
    };
  }

  if (step.id === "verify") {
    const remainingSec = Math.max(1, 21 - (t - 11000) / 1000);
    const copiedProgress = t < 12050 ? 0 : clamp01((t - 12050) / 380);

    if (t < 11220) {
      const lift = easeOutCubic((t - 11000) / 220);
      return {
        ...base,
        mode: "verify-vapor",
        homeBarY: 860 - 10 * lift,
        remainingSec,
      };
    }
    if (t < 11780) {
      const u = clamp01((t - 11220) / 560);
      const slide = cubicBezier(0.28, 0.88, 0.22, 1, u);
      const switcherScale = 1 - 0.1 * Math.sin(Math.PI * u);
      return {
        ...base,
        mode: "switcher-to-auth",
        homeBarY: 850 + 10 * slide,
        vaporCardX: 426 * slide,
        authCardX: -426 * (1 - slide),
        switcherScale,
        remainingSec,
        copiedProgress,
      };
    }
    if (t < 13650) {
      return {
        ...base,
        mode: "authenticator",
        vaporCardX: 426,
        authCardX: 0,
        remainingSec,
        copiedProgress,
      };
    }
    if (t < 14220) {
      const u = clamp01((t - 13650) / 570);
      const slide = cubicBezier(0.28, 0.88, 0.22, 1, u);
      const switcherScale = 1 - 0.1 * Math.sin(Math.PI * u);
      return {
        ...base,
        mode: "switcher-to-vapor",
        homeBarY: 852 + 8 * slide,
        vaporCardX: 426 * (1 - slide),
        authCardX: -426 * slide,
        switcherScale,
        remainingSec,
        copiedProgress,
      };
    }
    return {
      ...base,
      mode: "verify-vapor",
      vaporCardX: 0,
      authCardX: -426,
      remainingSec,
      copiedProgress,
    };
  }

  const elapsed = t - step.start;
  if (elapsed >= 0 && elapsed < 340) {
    return {
      ...base,
      mode: "task-transition",
      stepCrossfade: easeOutCubic(elapsed / 340),
    };
  }
  return {
    ...base,
    mode: "task-settled",
    stepCrossfade: 1,
  };
}

function screenImage(url: string): HTMLImageElement | undefined {
  if (typeof Image === "undefined") return undefined;
  let image = images.get(url);
  if (!image) {
    image = new Image();
    images.set(url, image);
    image.addEventListener("error", () => images.delete(url), { once: true });
    image.src = url;
  }
  return image;
}

function warmAllTaskImages(): void {
  if (preloadedAll || typeof Image === "undefined") return;
  preloadedAll = true;
  for (const entry of Object.values(taskScreens)) {
    screenImage(entry.url);
  }
}

function isImageLoaded(img: HTMLImageElement | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

function drawTaskOrFallback(
  ctx: CanvasRenderingContext2D,
  stepId: TaskStepId,
  img: HTMLImageElement | undefined,
): void {
  if (isImageLoaded(img)) {
    drawNativeContent(ctx, img);
    return;
  }
  const { width, height } = IPHONE;
  ctx.fillStyle = "#141414";
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 18px ${VAPOR_FONT_FAMILY}`;
  ctx.fillStyle = "#f2f2f0";
  ctx.fillText("Staging smoke checks", 22, 118);
  ctx.font = `400 15px ${VAPOR_FONT_FAMILY}`;
  ctx.fillStyle = "#c4c4c0";
  ctx.fillText(taskScreens[stepId].status, 22, 158, width - 44);
}

function drawSwitcherCard(
  ctx: CanvasRenderingContext2D,
  offsetX: number,
  scale: number,
  drawBody: (cardCtx: CanvasRenderingContext2D) => void,
): void {
  const { width, height } = IPHONE;
  if (offsetX <= -width - 30 || offsetX >= width + 30) return;

  const cardRadius = 44;
  ctx.save();
  ctx.translate(width / 2 + offsetX, height / 2);
  ctx.scale(scale, scale);
  ctx.translate(-width / 2, -height / 2);

  if (scale < 0.996) {
    // Layered card elevation against darkened switcher backdrop (zero shadowBlur)
    ctx.beginPath();
    ctx.roundRect(-4, 4, width + 8, height + 8, cardRadius + 4);
    ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, cardRadius);
  ctx.clip();
  drawBody(ctx);
  ctx.restore();

  if (scale < 0.996) {
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, width - 1, height - 1, cardRadius - 0.5);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Paint immediately and again when a native view loads. Release the paint subscription on step change or unmount. */
export function paintCoastalPhone(
  canvas: HTMLCanvasElement,
  step: CoastalStep,
  homePage = 0,
  onPaint?: () => void,
  timeMs: number = step.sample,
): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return noop;

  warmAllTaskImages();

  const state = evaluateCoastalPhoneState(step, timeMs);
  const notification = step.id === "handoff" ? coastalNotification(step) : undefined;

  let primaryTaskId: TaskStepId | undefined;
  if (step.id === "handoff" && state.mode === "handoff-launch") {
    primaryTaskId = "verify";
  } else if (step.id !== "dispatch" && step.id !== "handoff") {
    primaryTaskId = step.id;
  }

  const prevTaskId =
    primaryTaskId && state.mode === "task-transition" ? previousTaskStep[primaryTaskId] : undefined;
  const primaryImage = primaryTaskId ? screenImage(taskScreens[primaryTaskId].url) : undefined;
  const prevImage = prevTaskId ? screenImage(taskScreens[prevTaskId].url) : undefined;

  const paint = () => {
    const primaryReady = isImageLoaded(primaryImage);
    ctx.save();
    ctx.setTransform(canvas.width / PHONE_WIDTH, 0, 0, canvas.height / PHONE_HEIGHT, 0, 0);
    ctx.clearRect(0, 0, PHONE_WIDTH, PHONE_HEIGHT);

    if (step.id === "dispatch") {
      drawIPhone(ctx, { homePage });
    } else if (step.id === "handoff") {
      drawIPhone(ctx, {
        homePage,
        drawApp(appCtx) {
          if (state.mode === "handoff-banner") {
            drawHomeScreen(appCtx, undefined, homePage);
            if (notification) {
              drawNotification(appCtx, notification, 14, state.bannerY, IPHONE.width - 28);
            }
            return;
          }

          // Real iOS App-Launch Morph: Home Screen recedes & dims while Vapor expands
          const p = state.launchProgress;
          appCtx.fillStyle = "#080c14";
          appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);

          const homeScale = 1 - 0.08 * p;
          appCtx.save();
          appCtx.translate(IPHONE.width / 2, IPHONE.height / 2);
          appCtx.scale(homeScale, homeScale);
          appCtx.translate(-IPHONE.width / 2, -IPHONE.height / 2);
          drawHomeScreen(appCtx, undefined, homePage);
          if (notification && p < 0.42) {
            appCtx.save();
            appCtx.globalAlpha = 1 - p / 0.42;
            const tapS = state.bannerTapScale;
            appCtx.translate(IPHONE.width / 2, 108);
            appCtx.scale(tapS, tapS);
            appCtx.translate(-IPHONE.width / 2, -108);
            drawNotification(appCtx, notification, 14, 70, IPHONE.width - 28);
            if (tapS < 0.998) {
              appCtx.beginPath();
              appCtx.roundRect(14, 70, IPHONE.width - 28, 76, 20);
              appCtx.fillStyle = "rgba(255, 255, 255, 0.16)";
              appCtx.fill();
            }
            appCtx.restore();
          }
          appCtx.restore();

          if (p > 0.005) {
            appCtx.fillStyle = `rgba(7, 11, 18, ${(0.55 * p).toFixed(3)})`;
            appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);

            const appScale = 0.25 + 0.75 * p;
            const centerY = 112 + (IPHONE.height / 2 - 112) * p;
            const cornerR = 44 + (IPHONE.radius - 44) * p;
            const alpha = clamp01(p * 2.6);

            appCtx.save();
            appCtx.globalAlpha = alpha;
            appCtx.translate(IPHONE.width / 2, centerY);
            appCtx.scale(appScale, appScale);
            appCtx.translate(-IPHONE.width / 2, -IPHONE.height / 2);
            appCtx.beginPath();
            appCtx.roundRect(0, 0, IPHONE.width, IPHONE.height, cornerR);
            appCtx.clip();
            drawTaskOrFallback(appCtx, "verify", primaryImage);
            appCtx.restore();
          }
        },
      });
    } else if (step.id === "verify") {
      drawIPhone(ctx, {
        homePage,
        drawApp(appCtx) {
          if (state.mode === "authenticator") {
            drawAuthenticatorApp(appCtx, {
              remainingSec: state.remainingSec,
              copiedProgress: state.copiedProgress,
            });
            return;
          }
          if (state.mode === "verify-vapor") {
            drawTaskOrFallback(appCtx, "verify", primaryImage);
            return;
          }
          // Real iOS Home-Bar App Switcher Swipe (Vapor <-> Authenticator)
          appCtx.fillStyle = "#0c121d";
          appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);
          // Subtle ambient glass glow at top of switcher backdrop
          const switcherGlow = appCtx.createLinearGradient(0, 0, 0, IPHONE.height);
          switcherGlow.addColorStop(0, "rgba(38, 56, 89, 0.34)");
          switcherGlow.addColorStop(0.5, "rgba(15, 23, 38, 0.12)");
          switcherGlow.addColorStop(1, "rgba(8, 12, 20, 0.45)");
          appCtx.fillStyle = switcherGlow;
          appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);

          drawSwitcherCard(appCtx, state.vaporCardX, state.switcherScale, (cardCtx) => {
            drawTaskOrFallback(cardCtx, "verify", primaryImage);
          });
          drawSwitcherCard(appCtx, state.authCardX, state.switcherScale, (cardCtx) => {
            drawAuthenticatorApp(cardCtx, {
              remainingSec: state.remainingSec,
              copiedProgress: state.copiedProgress,
            });
          });
        },
      });

      // Animate lifted iOS Home Indicator pill during home-bar swipe gesture
      if (state.homeBarY < IPHONE.height - 14.2) {
        ctx.save();
        ctx.translate(4 + IPHONE.bezel, IPHONE.bezel);
        ctx.beginPath();
        ctx.roundRect(0, 0, IPHONE.width, IPHONE.height, IPHONE.radius);
        ctx.clip();
        // Clear stock resting home bar when lifted or swiping over #0c121d
        const barCoverFill =
          state.mode === "switcher-to-auth" || state.mode === "switcher-to-vapor"
            ? "#0c121d"
            : "#141414";
        ctx.fillStyle = barCoverFill;
        ctx.fillRect((IPHONE.width - 145) / 2, IPHONE.height - 15.5, 145, 8);
        if (state.mode === "verify-vapor" && primaryReady && primaryImage) {
          const sampleX = Math.round(primaryImage.naturalWidth * 0.08);
          const scaleY = primaryImage.naturalHeight / IPHONE.height;
          ctx.drawImage(
            primaryImage,
            sampleX,
            (IPHONE.height - 16) * scaleY,
            1,
            16 * scaleY,
            (IPHONE.width - 148) / 2,
            IPHONE.height - 16,
            148,
            16,
          );
        }
        // Subtle glow halo + lifted white Home Indicator bar
        ctx.beginPath();
        ctx.roundRect((IPHONE.width - 147) / 2, state.homeBarY - 2, 147, 9, 4.5);
        ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect((IPHONE.width - 141) / 2, state.homeBarY, 141, 5, 2.5);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.restore();
      }
    } else if (primaryTaskId) {
      drawIPhone(ctx, {
        homePage,
        drawApp(appCtx) {
          if (state.mode === "task-transition" && prevTaskId) {
            const p = state.stepCrossfade;
            appCtx.fillStyle = "#141414";
            appCtx.fillRect(0, 0, IPHONE.width, IPHONE.height);
            appCtx.save();
            appCtx.translate(0, -6 * p);
            drawTaskOrFallback(appCtx, prevTaskId, prevImage);
            appCtx.restore();

            appCtx.save();
            appCtx.globalAlpha = p;
            appCtx.translate(0, (1 - p) * 14);
            drawTaskOrFallback(appCtx, primaryTaskId, primaryImage);
            appCtx.restore();
            return;
          }
          drawTaskOrFallback(appCtx, primaryTaskId, primaryImage);
        },
      });
    }

    ctx.restore();

    // Home Screen and vector Authenticator are immediately ready without waiting for external webp.
    const requiresWebp =
      primaryTaskId !== undefined &&
      state.mode !== "authenticator" &&
      state.mode !== "handoff-banner";
    canvas.dataset.phoneScreen = !requiresWebp || primaryReady ? "ready" : "fallback";
    onPaint?.();
  };

  paint();

  const pending: HTMLImageElement[] = [];
  if (primaryImage && !primaryImage.complete) pending.push(primaryImage);
  if (prevImage && !prevImage.complete && prevImage !== primaryImage) pending.push(prevImage);
  if (pending.length === 0) return noop;

  for (const img of pending) {
    img.addEventListener("load", paint, { once: true });
  }
  return () => {
    for (const img of pending) {
      img.removeEventListener("load", paint);
    }
  };
}

function drawNativeContent(ctx: CanvasRenderingContext2D, image: HTMLImageElement): void {
  const { width, height } = IPHONE;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, width, height);
  // Let Phonemock own the status bar and home indicator. Keep the native view's
  // background in those safe areas so the bars stay seamless on a presented sheet.
  const sampleX = Math.round(image.naturalWidth * 0.08);
  const scaleY = image.naturalHeight / height;
  ctx.drawImage(image, sampleX, 0, 1, 49 * scaleY, 0, 0, width, 49);
  ctx.drawImage(image, sampleX, (height - 16) * scaleY, 1, 16 * scaleY, 0, height - 16, width, 16);
}
