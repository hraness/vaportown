import { drawFernhillLandscape, fernhillDeployments } from "../fernhill.js";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import type { CoastalStep } from "../coastal-story.js";

type Context = CanvasRenderingContext2D;
export type BrowserStep = Exclude<CoastalStep["id"], "dispatch" | "done">;

// The WKWebView handoff is a titled Mac window with its own footer below the website.
const LEFT = 112;
const TOP = 89;
const WIDTH = 808;
const HEIGHT = 448;
const FOOTER = 394;
const ink = "#182824";
const muted = "#556761";
const green = "#1f5f4a";
const greenHover = "#184d3b";
const rule = "#d5ded7";

const OTP_CODE = "419728";
const OTP_TIMES = [12050, 12260, 12480, 12700, 12940, 13160] as const;

interface ClickRippleSpec {
  readonly atMs: number;
  readonly x: number;
  readonly y: number;
  readonly color: string;
  readonly recording?: boolean;
}

const CLICK_RIPPLES: readonly ClickRippleSpec[] = [
  { atMs: 10050, x: 551, y: 328, color: green },
  { atMs: 11850, x: 399, y: 233, color: green },
  { atMs: 14300, x: 551, y: 296, color: green },
  { atMs: 16080, x: 726, y: 420, color: "#cf5123" },
  { atMs: 20480, x: 524, y: 212, color: "#ce4d20" },
  { atMs: 21680, x: 222, y: 177, color: "#e85d2a", recording: true },
  { atMs: 22830, x: 106, y: 257, color: "#e85d2a", recording: true },
  { atMs: 24380, x: 726, y: 420, color: "#cf5123" },
];

export interface BrowserCursorState {
  readonly x: number;
  readonly y: number;
  readonly pressed: boolean;
}

export interface CoastalBrowserVisualState {
  readonly windowScale: number;
  readonly windowAlpha: number;
  readonly cursor: BrowserCursorState;
  readonly passwordDots: number;
  readonly continueHovered: boolean;
  readonly continueSubmitting: boolean;
  readonly otpDigits: readonly { readonly char: string; readonly progress: number }[];
  readonly otpFocusX: number;
  readonly otpFocused: boolean;
  readonly otpCaretVisible: boolean;
  readonly verifyHovered: boolean;
  readonly verifySubmitting: boolean;
  readonly clipboardBadgeAlpha: number;
  readonly authRevealProgress: number;
  readonly dashboardRevealProgress: number;
  readonly sheetAlpha: number;
  readonly sheetScale: number;
  readonly startTeachingHovered: boolean;
  readonly stagingProgress: number;
  readonly stagingHovered: boolean;
  readonly row184Hovered: boolean;
  readonly detailProgress: number;
  readonly returnHovered: boolean;
  readonly returnedProgress: number;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInCubic(t: number): number {
  const u = clamp01(t);
  return u * u * u;
}

function smootherstep(t: number): number {
  const u = clamp01(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

function arcPoint(
  t: number,
  t0: number,
  t1: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  arcX: number,
  arcY: number,
): { readonly x: number; readonly y: number } {
  const u = smootherstep((t - t0) / (t1 - t0));
  const inv = 1 - u;
  const cx = (x0 + x1) * 0.5 + arcX;
  const cy = (y0 + y1) * 0.5 + arcY;
  return {
    x: inv * inv * x0 + 2 * inv * u * cx + u * u * x1,
    y: inv * inv * y0 + 2 * inv * u * cy + u * u * y1,
  };
}

function evaluateCursor(t: number): BrowserCursorState {
  const pressed =
    (t >= 10050 && t < 10220) ||
    (t >= 11840 && t < 11970) ||
    (t >= 14300 && t < 14470) ||
    (t >= 16080 && t < 16230) ||
    (t >= 20480 && t < 20630) ||
    (t >= 21680 && t < 21830) ||
    (t >= 22830 && t < 22980) ||
    (t >= 24380 && t < 24530);

  let pt: { readonly x: number; readonly y: number };
  if (t < 9100) {
    pt = { x: 480, y: 281 };
  } else if (t < 9950) {
    pt = arcPoint(t, 9100, 9950, 480, 281, 551, 328, 14, -12);
  } else if (t < 11050) {
    pt = { x: 551, y: 328 };
  } else if (t < 11800) {
    pt = arcPoint(t, 11050, 11800, 551, 328, 399, 233, -24, 18);
  } else if (t < 11920) {
    pt = { x: 399, y: 233 };
  } else if (t < 12220) {
    pt = arcPoint(t, 11920, 12220, 399, 233, 415, 240, 2, 4);
  } else if (t < 13400) {
    pt = { x: 415, y: 240 };
  } else if (t < 14250) {
    pt = arcPoint(t, 13400, 14250, 415, 240, 551, 296, 18, -14);
  } else if (t < 15450) {
    pt = { x: 551, y: 296 };
  } else if (t < 16050) {
    pt = arcPoint(t, 15450, 16050, 551, 296, 726, 420, 28, -18);
  } else if (t < 19700) {
    pt = { x: 726, y: 420 };
  } else if (t < 20450) {
    pt = arcPoint(t, 19700, 20450, 726, 420, 524, 212, 32, -26);
  } else if (t < 20800) {
    pt = { x: 524, y: 212 };
  } else if (t < 21650) {
    pt = arcPoint(t, 20800, 21650, 524, 212, 222, 177, -18, -28);
  } else if (t < 21900) {
    pt = { x: 222, y: 177 };
  } else if (t < 22800) {
    pt = arcPoint(t, 21900, 22800, 222, 177, 106, 257, -22, -12);
  } else if (t < 23400) {
    pt = { x: 106, y: 257 };
  } else if (t < 24300) {
    pt = arcPoint(t, 23400, 24300, 106, 257, 726, 420, 24, -36);
  } else {
    pt = { x: 726, y: 420 };
  }

  return { x: pt.x, y: pt.y, pressed };
}

function resolveTimeMs(stage: BrowserStep, timeOrBeat?: number): number {
  if (timeOrBeat === undefined || !Number.isFinite(timeOrBeat)) {
    return { handoff: 7800, verify: 12900, resume: 16300, teach: 22600 }[stage];
  }
  // Backwards-compatible quantized 0..3 beat fallback
  if (timeOrBeat >= 0 && timeOrBeat <= 4 && stage !== "handoff") {
    if (stage === "verify") return 11400 + timeOrBeat * 800;
    if (stage === "resume") return 16300;
    return [20000, 21800, 23200, 24500][Math.min(3, Math.floor(timeOrBeat))] ?? 22600;
  }
  if (timeOrBeat >= 0 && timeOrBeat <= 4 && stage === "handoff") {
    return 7800;
  }
  return timeOrBeat;
}

export function evaluateCoastalBrowserState(timeMs: number): CoastalBrowserVisualState {
  const t = Number.isFinite(timeMs) ? timeMs : 7800;

  let windowScale = 1;
  let windowAlpha = 1;
  if (t >= 7000 && t < 7180) {
    const p = easeOutCubic((t - 7000) / 180);
    windowScale = 0.968 + 0.032 * p;
    windowAlpha = p;
  } else if (t >= 25020 && t <= 25200) {
    const p = easeInCubic((t - 25020) / 180);
    windowScale = 1 - 0.025 * p;
    windowAlpha = 1 - p;
  }

  const passwordDots =
    t < 7040 ? 3 : Math.min(11, 3 + Math.floor(clamp01((t - 7040) / 620) * 8.99));

  const otpDigits = OTP_TIMES.map((at, idx) => ({
    char: OTP_CODE[idx]!,
    progress: t < at ? 0 : easeOutCubic((t - at) / 110),
  }));

  // Smoothly glide focus box X from box i to box i+1 as each digit enters
  const baseFieldX = 374;
  let otpFocusIndex = 0;
  for (let i = 0; i < OTP_TIMES.length; i++) {
    const at = OTP_TIMES[i]!;
    if (t >= at) {
      const slide = easeOutCubic((t - at) / 115);
      otpFocusIndex = Math.min(5, i + slide);
    }
  }
  const otpFocusX = baseFieldX + otpFocusIndex * 60;
  const enteredCount = OTP_TIMES.filter((at) => t >= at).length;
  const otpFocused = t >= 11850 && t < 14300;
  const otpCaretVisible =
    otpFocused && enteredCount < 6 && Math.floor(Math.max(0, t - 11850) / 420) % 2 === 0;

  let sheetAlpha = 0;
  let sheetScale = 1;
  if (t >= 19400 && t < 20780) {
    if (t < 19620) {
      const p = easeOutCubic((t - 19400) / 220);
      sheetAlpha = p;
      sheetScale = 0.95 + 0.05 * p;
    } else if (t < 20550) {
      sheetAlpha = 1;
      sheetScale = 1;
    } else {
      const p = 1 - easeOutCubic((t - 20550) / 230);
      sheetAlpha = p;
      sheetScale = 0.96 + 0.04 * p;
    }
  }

  const returnedProgress =
    t >= 16080 && t < 19400
      ? easeOutCubic((t - 16080) / 160)
      : t >= 24380
        ? easeOutCubic((t - 24380) / 180)
        : 0;

  return {
    windowScale,
    windowAlpha,
    cursor: evaluateCursor(t),
    passwordDots,
    continueHovered: t >= 9800 && t < 10280,
    continueSubmitting: t >= 10260 && t < 11000,
    otpDigits,
    otpFocusX,
    otpFocused,
    otpCaretVisible,
    verifyHovered: t >= 14120 && t < 14560,
    verifySubmitting: t >= 14540 && t < 15400,
    clipboardBadgeAlpha:
      t >= 12050 && t < 14600
        ? clamp01((t - 12050) / 180) * (t > 14350 ? 1 - clamp01((t - 14350) / 250) : 1)
        : 0,
    authRevealProgress: t >= 11000 && t < 15400 ? easeOutCubic((t - 11000) / 260) : 1,
    dashboardRevealProgress: t >= 15400 && t < 15640 ? easeOutCubic((t - 15400) / 220) : 1,
    sheetAlpha,
    sheetScale,
    startTeachingHovered: t >= 20340 && t < 20600,
    stagingProgress: t >= 21700 ? easeOutCubic((t - 21700) / 220) : 0,
    stagingHovered: t >= 21540 && t < 21840,
    row184Hovered: t >= 22620 && t < 22920,
    detailProgress: t >= 22880 ? easeOutCubic((t - 22880) / 250) : 0,
    returnHovered: (t >= 15950 && t < 16120) || (t >= 24200 && t < 24420),
    returnedProgress,
  };
}

function box(
  ctx: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string | CanvasGradient,
  border?: string,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function text(
  ctx: Context,
  value: string,
  x: number,
  y: number,
  size: number,
  color = ink,
  weight = 400,
  mono = false,
): void {
  // Fernhill is the third-party site; the native handoff uses Vapor's own face.
  ctx.font = `${weight} ${size}px ${mono ? VAPOR_FONT_FAMILY : `system-ui, ${VAPOR_FONT_FAMILY}`}`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function button(
  ctx: Context,
  title: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  color: string,
  border?: string,
  mono = false,
  pressed = false,
): void {
  if (pressed) {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(0.982, 0.968);
    ctx.translate(-(x + w / 2), -(y + h / 2));
  }
  box(ctx, x, y, w, h, 6, fill, border);
  ctx.textAlign = "center";
  text(ctx, title, x + w / 2, y + h / 2, mono ? 11.5 : 13, color, 600, mono);
  ctx.textAlign = "left";
  if (pressed) {
    ctx.restore();
  }
}

function dot(ctx: Context, x: number, y: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function fernhill(ctx: Context, x: number, y: number, light = false): void {
  const paper = light ? "#eaf4dd" : "#fff";
  box(ctx, x, y, 23, 23, 6.5, light ? paper : green);
  dot(ctx, x + 11.5, y + 11.5, 4.3, light ? green : paper);
  text(ctx, "Fernhill", x + 32, y + 11, 18, light ? paper : ink, 700);
}

function authPage(ctx: Context, verify: boolean, state: CoastalBrowserVisualState): void {
  box(ctx, 0, 37, WIDTH, FOOTER - 37, 0, "#fafaf6");
  ctx.save();
  ctx.translate(0, 37);
  drawFernhillLandscape(ctx);
  fernhill(ctx, 24, 25, true);
  ctx.restore();

  const x = 374;
  const w = 355;
  const email = "dev@atlas-team.example";
  text(ctx, "Fernhill Console", x, 78, 12, muted, 600);

  if (verify) {
    ctx.save();
    const reveal = state.authRevealProgress;
    ctx.globalAlpha *= 0.25 + 0.75 * reveal;
    ctx.translate(0, (1 - reveal) * 7);

    text(ctx, "Two-step verification", x, 113, 28, ink, 650);
    text(ctx, "Enter the six-digit code from your authenticator.", x, 149, 14);
    text(ctx, email, x, 173, 13, muted, 550);

    if (state.clipboardBadgeAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha *= state.clipboardBadgeAlpha;
      box(ctx, x + 190, 163, 165, 19, 9.5, "#e6f2ec", "#b9d7c8");
      text(ctx, "⌘V · From iPhone Authenticator", x + 199, 172.5, 10, green, 600);
      ctx.restore();
    }

    // Smoothly gliding focus ring behind the active OTP box
    if (state.otpFocused) {
      const allEntered = state.otpDigits.every((d) => d.progress >= 0.99);
      ctx.save();
      if (allEntered) ctx.globalAlpha *= 0.55;
      box(ctx, state.otpFocusX - 2, 205, 54, 57, 8, "#b9d7c8");
      ctx.restore();
    }

    const enteredCount = state.otpDigits.filter((d) => d.progress > 0).length;
    for (let i = 0; i < 6; i++) {
      const fieldX = x + i * 60;
      const digit = state.otpDigits[i]!;
      const isActive = state.otpFocused && i === Math.min(5, enteredCount);
      const hasDigit = digit.progress > 0;
      box(ctx, fieldX, 207, 50, 53, 6, "#fff", isActive || hasDigit ? green : rule);

      if (hasDigit) {
        ctx.save();
        const s = 0.75 + 0.25 * digit.progress;
        ctx.globalAlpha *= digit.progress;
        ctx.translate(fieldX + 25, 233.5);
        ctx.scale(s, s);
        ctx.textAlign = "center";
        text(ctx, digit.char, 0, 0, 23, ink, 550, true);
        ctx.textAlign = "left";
        ctx.restore();
      } else if (isActive && state.otpCaretVisible) {
        box(ctx, fieldX + 24.25, 221, 1.5, 23, 0, green);
      }
    }

    const verifyFill = state.verifySubmitting
      ? "#2a6f59"
      : state.verifyHovered
        ? greenHover
        : green;
    button(
      ctx,
      state.verifySubmitting ? "Verifying…" : "Verify",
      x,
      279,
      w,
      35,
      verifyFill,
      "#fff",
      undefined,
      false,
      state.cursor.pressed && state.verifyHovered,
    );
    text(ctx, "Use a recovery code", x, 340, 13, green, 600);
    ctx.restore();
    return;
  }

  text(ctx, "Sign in to Fernhill", x, 113, 28, ink, 650);
  text(ctx, "Use your work account to open the deployment console.", x, 145, 12.5, muted);
  text(ctx, "Work email", x, 181, 12, ink, 600);
  box(ctx, x, 194, w, 34, 6, "#fff", rule);
  text(ctx, email, x + 12, 211, 13);
  text(ctx, "Password", x, 251, 12, ink, 600);
  box(ctx, x - 2, 262, w + 4, 38, 8, "#bcd6c8");
  box(ctx, x, 264, w, 34, 6, "#fff", green);
  for (let i = 0; i < state.passwordDots; i++) {
    dot(ctx, x + 14 + i * 7.5, 281, 2.1, ink);
  }
  const continueFill = state.continueSubmitting
    ? "#2a6f59"
    : state.continueHovered
      ? greenHover
      : green;
  button(
    ctx,
    state.continueSubmitting ? "Signing in…" : "Continue",
    x,
    311,
    w,
    35,
    continueFill,
    "#fff",
    undefined,
    false,
    state.cursor.pressed && state.continueHovered,
  );
  ctx.textAlign = "center";
  text(ctx, "Sign in with a passkey", x + w / 2, 367, 13, green, 600);
  ctx.textAlign = "left";
}

let pointerArrow: Path2D | null = null;

function pointer(ctx: Context, x: number, y: number, pressed = false): void {
  ctx.save();
  ctx.translate(x, y);
  if (pressed) {
    ctx.scale(0.91, 0.91);
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = 2.3;
  ctx.fillStyle = "#17201c";
  ctx.strokeStyle = "#fff";
  if (typeof Path2D !== "undefined") {
    pointerArrow ??= new Path2D("M0 0 L1 21 L6.7 16.2 L10.9 25 L15.3 22.6 L11 14.7 L19.5 13.8 Z");
    ctx.stroke(pointerArrow);
    ctx.fill(pointerArrow);
  } else {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(1, 21);
    ctx.lineTo(6.7, 16.2);
    ctx.lineTo(10.9, 25);
    ctx.lineTo(15.3, 22.6);
    ctx.lineTo(11, 14.7);
    ctx.lineTo(19.5, 13.8);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

function drawClickRipples(ctx: Context, timeMs: number): void {
  for (const ripple of CLICK_RIPPLES) {
    const dt = timeMs - ripple.atMs;
    const duration = ripple.recording ? 320 : 250;
    if (dt < 0 || dt > duration) continue;
    const p = clamp01(dt / duration);
    const ease = easeOutCubic(p);
    const radius = 5 + ease * (ripple.recording ? 26 : 20);
    const alpha = (1 - p) * (ripple.recording ? 0.62 : 0.45);

    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.beginPath();
    ctx.arc(ripple.x, ripple.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = ripple.color;
    ctx.lineWidth = ripple.recording ? 2.2 : 1.8;
    ctx.stroke();

    if (ripple.recording && p > 0.15) {
      const innerR = 3 + easeOutCubic((p - 0.15) / 0.85) * 14;
      ctx.beginPath();
      ctx.arc(ripple.x, ripple.y, innerR, 0, Math.PI * 2);
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSmokeChecksCard(ctx: Context): void {
  box(ctx, 35, 210, 738, 155, 9, "#fff", rule);
  text(ctx, "web / main", 54, 234, 17, ink, 650);
  text(ctx, "Deployment #184", 54, 258, 12, muted, 450, true);
  text(ctx, "Smoke checks", 54, 296, 14, ink, 650);
  dot(ctx, 61, 327, 4, "#36976a");
  text(ctx, "4 of 4 passed", 74, 327, 13, green, 600);
  box(ctx, 346, 225, 1, 125, 0, rule);
  for (const [i, title] of [
    "Dashboard opens",
    "Work profile signed in",
    "API responds",
    "Export completes",
  ].entries()) {
    const y = 242 + i * 28;
    dot(ctx, 370, y, 6.4, "#d9eee1");
    ctx.strokeStyle = green;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(367, y);
    ctx.lineTo(369.3, y + 2.1);
    ctx.lineTo(373, y - 2.8);
    ctx.stroke();
    text(ctx, title, 385, y, 13);
  }
}

function drawDeploymentsTable(
  ctx: Context,
  selected: boolean,
  row184Hovered: boolean,
): void {
  const visibleRows = selected
    ? fernhillDeployments.filter((row) => row.target === "Staging")
    : fernhillDeployments;
  box(ctx, 35, 206, 738, 31 + visibleRows.length * 40, 8, "#fff", rule);
  for (const [title, x] of [
    ["Deployment", 52],
    ["Branch", 245],
    ["Environment", 438],
    ["Updated", 628],
  ] as const) {
    text(ctx, title, x, 223, 12, muted, 600);
  }
  for (const [index, row] of visibleRows.entries()) {
    const y = 237 + index * 40;
    if (index === 0 && row184Hovered) {
      box(ctx, 36, y + 1, 736, 38, 4, "#eef5f0");
    }
    box(ctx, 36, y, 736, 1, 0, rule);
    dot(ctx, 53, y + 20, 3.6, "#428561");
    text(ctx, row.project, 66, y + 20, 14, ink, 650);
    text(ctx, `#${row.id}`, 111, y + 20, 11.5, muted, 400, true);
    text(ctx, row.branch, 245, y + 20, 12.5, ink, 450, true);
    text(ctx, row.target, 438, y + 20, 13);
    text(ctx, row.age, 628, y + 20, 12, muted);
    text(ctx, "›", 748, y + 19, 18, muted);
  }
}

function dashboard(ctx: Context, teaching: boolean, state: CoastalBrowserVisualState): void {
  box(ctx, 0, 37, WIDTH, FOOTER - 37, 0, "#f6f6f3");

  ctx.save();
  if (state.dashboardRevealProgress < 0.999) {
    const p = state.dashboardRevealProgress;
    ctx.globalAlpha *= p;
    ctx.translate(0, (1 - p) * 6);
  }

  box(ctx, 0, 37, WIDTH, 45, 0, "#fff");
  box(ctx, 0, 81.5, WIDTH, 1, 0, rule);
  fernhill(ctx, 25, 48);
  text(ctx, "/   Atlas workspace", 135, 59, 12.5, muted, 500);
  dot(ctx, WIDTH - 35, 60, 12, "#e6ece2");
  ctx.textAlign = "center";
  text(ctx, "AT", WIDTH - 35, 60, 9.5, green, 700);
  ctx.textAlign = "left";

  const selected = teaching && state.stagingProgress > 0.35;
  text(ctx, "Deployments", 35, 114, 26, ink, 650);
  text(ctx, "View recent releases and inspect deployment checks.", 35, 143, 13, muted);
  button(
    ctx,
    "All environments",
    35,
    163,
    136,
    28,
    selected ? "#fff" : "#e0eae3",
    selected ? muted : green,
    rule,
  );
  const stagingFill = selected ? "#d8e9df" : state.stagingHovered ? "#eff5f1" : "#fff";
  button(
    ctx,
    "Staging",
    179,
    163,
    86,
    28,
    stagingFill,
    selected || state.stagingHovered ? green : muted,
    selected ? "#9bbfab" : rule,
    false,
    teaching && state.cursor.pressed && state.stagingHovered,
  );

  const detailP = teaching ? state.detailProgress : 0;
  if (detailP <= 0.001) {
    drawDeploymentsTable(ctx, selected, teaching && state.row184Hovered);
  } else if (detailP >= 0.999) {
    drawSmokeChecksCard(ctx);
  } else {
    ctx.save();
    ctx.globalAlpha *= 1 - detailP;
    drawDeploymentsTable(ctx, selected, false);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha *= detailP;
    ctx.translate(404, 287);
    const s = 0.965 + 0.035 * detailP;
    ctx.scale(s, s);
    ctx.translate(-404, -287);
    drawSmokeChecksCard(ctx);
    ctx.restore();
  }

  ctx.restore();
}

function teachingSheet(ctx: Context, state: CoastalBrowserVisualState): void {
  if (state.sheetAlpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= state.sheetAlpha;
  box(ctx, 0, 37, WIDTH, HEIGHT - 37, 0, "#0c171f55");

  ctx.translate(404, 148);
  ctx.scale(state.sheetScale, state.sheetScale);
  ctx.translate(-404, -148);

  box(ctx, 198, 51, 412, 194, 12, "#272829", "#565856");
  text(ctx, "Teach a workflow", 218, 81, 17, "#f5f5f2", 650, true);
  text(ctx, "staging.checks · work", 218, 109, 12, "#e2e4df", 450, true);
  text(ctx, "console.fernhill.example", 218, 128, 12, "#b6bbb6", 400, true);
  text(ctx, "Demonstrate clicks on this page.", 218, 157, 12, "#e2e4df", 400, true);
  text(ctx, "Field contents are omitted.", 218, 175, 12, "#e2e4df", 400, true);
  button(ctx, "Cancel", 382, 197, 69, 30, "#363739", "#f0f0ef", "#545657", true);
  button(
    ctx,
    "Start teaching",
    460,
    197,
    129,
    30,
    state.startTeachingHovered ? "#dd5626" : "#ce4d20",
    "#fff",
    undefined,
    true,
    state.cursor.pressed && state.startTeachingHovered,
  );
  ctx.restore();
}

function footer(ctx: Context, stage: BrowserStep, state: CoastalBrowserVisualState): void {
  const returned = state.returnedProgress >= 0.5;
  const instruction =
    stage === "resume"
      ? returned
        ? "Control returned. Page stays open."
        : "Signed in. Return the window to resume."
      : stage === "teach" && returned
        ? "Workflow saved. Returning to Rex…"
        : {
            handoff: "Sign in to Fernhill in your work profile.",
            verify: "Enter the code from your authenticator.",
            teach: "Demonstrate the checks, then return to save.",
          }[stage];
  box(ctx, 0, FOOTER, WIDTH, HEIGHT - FOOTER, 0, "#1e1f22");
  dot(ctx, 17, FOOTER + 20, 3.5, returned ? "#68a57d" : "#e85d2a");
  text(ctx, instruction, 30, FOOTER + 19, 12.5, "#f1f1ef", 600, true);
  text(ctx, "profile: work · console.fernhill.example", 30, FOOTER + 37, 10.5, "#b4b7bc", 400, true);
  button(ctx, returned ? "Hide" : "Cancel", 581, FOOTER + 12, 67, 30, "#313235", "#d9dadd", "#515254", true);
  const returnFill = returned
    ? "#393b3b"
    : state.returnHovered
      ? "#de5a29"
      : "#cf5123";
  button(
    ctx,
    returned ? "Returned" : "Return to agent",
    659,
    FOOTER + 12,
    135,
    30,
    returnFill,
    returned ? "#babcb9" : "#fff",
    undefined,
    true,
    state.cursor.pressed && state.returnHovered,
  );
}

export function drawCoastalBrowser(ctx: Context, stage: BrowserStep, timeOrBeat?: number): void {
  const timeMs = resolveTimeMs(stage, timeOrBeat);
  const state = evaluateCoastalBrowserState(timeMs);
  if (state.windowAlpha <= 0.002) return;

  ctx.save();
  if (state.windowAlpha < 0.999) {
    ctx.globalAlpha *= state.windowAlpha;
  }
  if (state.windowScale < 0.9995) {
    const cx = LEFT + WIDTH / 2;
    const cy = TOP + HEIGHT / 2;
    ctx.translate(cx, cy);
    ctx.scale(state.windowScale, state.windowScale);
    ctx.translate(-cx, -cy);
  }

  ctx.save();
  ctx.translate(LEFT, TOP);
  box(ctx, -8, 3, WIDTH + 16, HEIGHT + 16, 18, "#070c1426");
  box(ctx, -4, 2, WIDTH + 8, HEIGHT + 10, 14, "#070c143d");
  box(ctx, -1.5, 1, WIDTH + 3, HEIGHT + 5, 12, "#070c1459");
  box(ctx, 0, 0, WIDTH, HEIGHT, 11, "#242526");
  ctx.clip();
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  box(ctx, 0, 0, WIDTH, 37, 0, "#28292d");
  for (const [i, color] of ["#ff6058", "#ffbd2d", "#29c841"].entries()) {
    dot(ctx, 18 + i * 16, 18, 5.4, color);
  }
  ctx.textAlign = "center";
  text(ctx, "Fernhill Console — work [tab-1]", WIDTH / 2, 18, 12, "#ececee", 550, true);
  ctx.textAlign = "left";

  if (stage === "handoff" || stage === "verify") {
    authPage(ctx, stage === "verify", state);
  } else {
    dashboard(ctx, stage === "teach", state);
  }
  footer(ctx, stage, state);
  if (stage === "teach") {
    teachingSheet(ctx, state);
  }

  drawClickRipples(ctx, timeMs);
  pointer(ctx, state.cursor.x, state.cursor.y, state.cursor.pressed);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(LEFT, TOP, WIDTH, HEIGHT, 11);
  ctx.strokeStyle = "#80837f";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
