import { IPHONE } from "@vaportown/phonemock";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

export interface AuthenticatorRenderOptions {
  /** Live countdown seconds remaining in the 30-second TOTP window. */
  readonly remainingSec: number;
  /** 0..1 progress for tap highlight & Universal Clipboard toast after tapping Fernhill. */
  readonly copiedProgress: number;
}

interface TotpEntry {
  readonly issuer: string;
  readonly account: string;
  readonly code: string;
}

export const AUTHENTICATOR_PRIMARY: TotpEntry = {
  issuer: "Fernhill Console",
  account: "dev@atlas-team.example",
  code: "419 728",
};

const SECONDARY_ROWS: readonly TotpEntry[] = [
  { issuer: "GitHub", account: "dev@atlas-team.example", code: "802 441" },
  { issuer: "Cloudflare", account: "prod-edge", code: "195 063" },
  { issuer: "AWS", account: "atlas-staging", code: "634 819" },
  { issuer: "Stripe", account: "atlas-inc", code: "510 294" },
];

const UI_SANS = `-apple-system, BlinkMacSystemFont, system-ui, ${VAPOR_FONT_FAMILY}`;
const CODE_MONO = `ui-monospace, SFMono-Regular, Menlo, ${VAPOR_FONT_FAMILY}`;

function clamp01(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v >= 1 ? 1 : v;
}

function lerpHexChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function roundRectFill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawAuthenticatorEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  // 4-petal multicolor geometric Authenticator asterisk/pinwheel emblem
  const petals: readonly [angle: number, color: string][] = [
    [-Math.PI / 4, "#4285F4"],
    [Math.PI / 4, "#34A853"],
    [(3 * Math.PI) / 4, "#FBBC05"],
    [(-3 * Math.PI) / 4, "#EA4335"],
  ];
  ctx.save();
  ctx.translate(cx, cy);
  for (const [angle, color] of petals) {
    ctx.save();
    ctx.rotate(angle);
    roundRectFill(ctx, 1.2, -2.5, 9.6, 5, 2.5, color);
    ctx.restore();
  }
  // Crisp center hub
  ctx.beginPath();
  ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
  ctx.fillStyle = "#8ab4f8";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 1.3, 0, Math.PI * 2);
  ctx.fillStyle = "#1e1f21";
  ctx.fill();
  ctx.restore();
}

function drawCountdownRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  remainingSec: number,
  primary: boolean,
): void {
  const sec = Math.max(0, Math.min(30, remainingSec));
  const frac = sec / 30;
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + frac * Math.PI * 2;

  // Subtle pie wedge inside primary ring for unmistakable live motion
  if (primary && frac > 0.01) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r - 1.5, startAngle, endAngle, false);
    ctx.closePath();
    ctx.fillStyle = "rgba(138, 180, 248, 0.16)";
    ctx.fill();
  }

  // Track ring
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#3c4043";
  ctx.lineWidth = primary ? 2.8 : 2.3;
  ctx.stroke();

  // Live-draining sweep arc
  if (frac > 0.005) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, startAngle, endAngle, false);
    ctx.strokeStyle = primary ? "#8ab4f8" : "rgba(138, 180, 248, 0.72)";
    ctx.lineWidth = primary ? 2.8 : 2.3;
    ctx.lineCap = "round";
    ctx.stroke();
  }

  if (primary) {
    const wholeSec = Math.max(1, Math.ceil(sec));
    ctx.font = `600 10px ${CODE_MONO}`;
    ctx.fillStyle = "#c6dafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(wholeSec), cx, cy + 0.5);
  }
}

function drawSearchAndMenuIcons(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = "#c4c7c5";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";

  // Search magnifier at (334, 81)
  ctx.beginPath();
  ctx.arc(332.5, 79.5, 6.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(337.2, 84.2);
  ctx.lineTo(341.5, 88.5);
  ctx.stroke();

  // Vertical 3-dot overflow menu at x = 370
  ctx.fillStyle = "#c4c7c5";
  for (const dy of [-6, 0, 6]) {
    ctx.beginPath();
    ctx.arc(370, 81 + dy, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloatingFab(ctx: CanvasRenderingContext2D, centerX: number, centerY: number): void {
  const size = 52;
  const x = centerX - size / 2;
  const y = centerY - size / 2;
  const r = 16;

  // Layered translucent drop shadow (zero shadowBlur)
  roundRectFill(ctx, x - 2, y + 4, size + 4, size + 4, r + 2, "rgba(0, 0, 0, 0.28)");
  roundRectFill(ctx, x - 1, y + 2, size + 2, size + 2, r + 1, "rgba(0, 0, 0, 0.38)");
  roundRectFill(ctx, x, y, size, size, r, "#1f2633", "rgba(138, 180, 248, 0.32)", 1);

  // Multicolor Google "+" glyph inside FAB
  const arm = 9.5;
  const thick = 3.2;
  const half = thick / 2;
  ctx.fillStyle = "#EA4335"; // top
  ctx.fillRect(centerX - half, centerY - arm, thick, arm - half);
  ctx.fillStyle = "#34A853"; // bottom
  ctx.fillRect(centerX - half, centerY + half, thick, arm - half);
  ctx.fillStyle = "#FBBC05"; // left
  ctx.fillRect(centerX - arm, centerY - half, arm - half, thick);
  ctx.fillStyle = "#4285F4"; // right + center
  ctx.fillRect(centerX - half, centerY - half, arm + half, thick);
}

function springToastProgress(p: number): number {
  const t = clamp01(p);
  if (t === 0 || t === 1) return t;
  // Crisp damped iOS spring with subtle overshoot
  return 1 - Math.exp(-6.5 * t) * Math.cos(7.5 * t);
}

/**
 * Renders a crisp vector dark-mode Google Authenticator-style iOS screen
 * in Phonemock's logical coordinate space (402 x 874).
 * Zero shadowBlur calls — all elevation uses layered translucent rounded rects.
 */
export function drawAuthenticatorApp(
  ctx: CanvasRenderingContext2D,
  opts: AuthenticatorRenderOptions,
): void {
  const { width, height } = IPHONE;
  const copied = clamp01(opts.copiedProgress);
  const toastSpring = springToastProgress(copied);

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  // 1. Opaque dark-mode surface (0..874 so status bar & home indicator sit cleanly on top)
  ctx.fillStyle = "#131314";
  ctx.fillRect(0, 0, width, height);

  // 2. Elevated top App Bar (0..106 covers safe area seamlessly)
  ctx.fillStyle = "#1e1f21";
  ctx.fillRect(0, 0, width, 106);
  ctx.fillStyle = "#2d2e31";
  ctx.fillRect(0, 105, width, 1);

  drawAuthenticatorEmblem(ctx, 34, 81);
  ctx.font = `600 21px ${UI_SANS}`;
  ctx.fillStyle = "#e3e3e3";
  ctx.fillText("Authenticator", 56, 88);
  drawSearchAndMenuIcons(ctx);

  // 3. Primary Highlighted TOTP Card (y = 118..236)
  const cardX = 14;
  const cardY = 118;
  const cardW = width - 28;
  const cardH = 118;
  const cardR = 16;
  const highlightMix = clamp01(copied * 1.25);
  const bgR = lerpHexChannel(0x1b, 0x22, highlightMix);
  const bgG = lerpHexChannel(0x22, 0x2c, highlightMix);
  const bgB = lerpHexChannel(0x2e, 0x3c, highlightMix);
  const cardFill = `rgb(${bgR}, ${bgG}, ${bgB})`;
  const cardBorder = copied > 0.02 ? "rgba(138, 180, 248, 0.52)" : "rgba(138, 180, 248, 0.27)";

  roundRectFill(ctx, cardX, cardY + 2, cardW, cardH + 2, cardR, "rgba(0, 0, 0, 0.28)");
  roundRectFill(ctx, cardX, cardY, cardW, cardH, cardR, cardFill, cardBorder, 1);

  // Tap ripple inside primary card when tapped
  if (copied > 0 && copied < 0.98) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, cardR);
    ctx.clip();
    const rippleT = clamp01(copied / 0.85);
    const rippleRadius = 28 + rippleT * 210;
    const rippleAlpha = (1 - rippleT) * 0.22;
    ctx.beginPath();
    ctx.arc(cardX + cardW * 0.46, cardY + cardH * 0.52, rippleRadius, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(138, 180, 248, ${rippleAlpha.toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 16px ${UI_SANS}`;
  ctx.fillStyle = "#f1f3f4";
  ctx.fillText(AUTHENTICATOR_PRIMARY.issuer, 30, 147);

  if (copied > 0.18) {
    const badgeAlpha = clamp01((copied - 0.18) / 0.35);
    ctx.save();
    ctx.globalAlpha = badgeAlpha;
    roundRectFill(ctx, 170, 133, 58, 18, 9, "rgba(138, 180, 248, 0.18)", "rgba(138, 180, 248, 0.38)", 0.8);
    ctx.font = `600 10.5px ${UI_SANS}`;
    ctx.fillStyle = "#a8c7fa";
    ctx.fillText("Copied", 181, 145.5);
    ctx.restore();
  }

  ctx.font = `400 13px ${UI_SANS}`;
  ctx.fillStyle = "#9aa0a6";
  ctx.fillText(AUTHENTICATOR_PRIMARY.account, 30, 167);

  // Giant crisp 2FA code: 419 728
  ctx.font = `700 34px ${CODE_MONO}`;
  ctx.fillStyle = "#8ab4f8";
  ctx.fillText(AUTHENTICATOR_PRIMARY.code, 30, 215);

  drawCountdownRing(ctx, 356, 188, 14, opts.remainingSec, true);

  // 4. Secondary Realistic TOTP Rows (y = 250..620)
  let rowY = 250;
  const rowH = 92;
  for (let i = 0; i < SECONDARY_ROWS.length; i++) {
    const row = SECONDARY_ROWS[i]!;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.font = `600 15px ${UI_SANS}`;
    ctx.fillStyle = "#e3e3e3";
    const issuerText = `${row.issuer}`;
    ctx.fillText(issuerText, 28, rowY + 24);
    const issuerW = ctx.measureText(issuerText).width;

    ctx.font = `400 13px ${UI_SANS}`;
    ctx.fillStyle = "#9aa0a6";
    ctx.fillText(` · ${row.account}`, 28 + issuerW, rowY + 24);

    ctx.font = `600 27px ${CODE_MONO}`;
    ctx.fillStyle = "#a8c7fa";
    ctx.fillText(row.code, 28, rowY + 64);

    drawCountdownRing(ctx, 356, rowY + 52, 11.5, opts.remainingSec, false);

    rowY += rowH;
    if (i < SECONDARY_ROWS.length - 1) {
      ctx.fillStyle = "#2d2e31";
      ctx.fillRect(24, rowY - 8, width - 48, 1);
    }
  }

  // 5. Floating "+" FAB at bottom-right ((344, 792) at rest, lifts smoothly for toast)
  const fabCenterY = 792 - 58 * clamp01(copied * 1.4);
  drawFloatingFab(ctx, 344, fabCenterY);

  // 6. Floating Universal Clipboard bottom toast pill (y = 786 when settled)
  if (copied > 0.01) {
    const pillW = 316;
    const pillH = 38;
    const pillX = (width - pillW) / 2;
    const pillY = 786 + (1 - toastSpring) * 44;
    const pillAlpha = clamp01(copied * 2.2);

    ctx.save();
    ctx.globalAlpha = pillAlpha;
    roundRectFill(ctx, pillX - 2, pillY + 3, pillW + 4, pillH + 3, 21, "rgba(0, 0, 0, 0.35)");
    roundRectFill(ctx, pillX, pillY, pillW, pillH, 19, "#2b313b", "rgba(138, 180, 248, 0.36)", 1);

    // Checkmark circle on left of toast
    ctx.beginPath();
    ctx.arc(pillX + 21, pillY + pillH / 2, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(138, 180, 248, 0.2)";
    ctx.fill();
    ctx.strokeStyle = "#8ab4f8";
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pillX + 17.3, pillY + pillH / 2 + 0.3);
    ctx.lineTo(pillX + 20.1, pillY + pillH / 2 + 3.1);
    ctx.lineTo(pillX + 25.0, pillY + pillH / 2 - 2.6);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `600 12.5px ${UI_SANS}`;
    ctx.fillStyle = "#f1f3f4";
    ctx.fillText("Copied 419 728 · Universal Clipboard", pillX + 36, pillY + pillH / 2 + 0.5);
    ctx.restore();
  }

  ctx.restore();
}
