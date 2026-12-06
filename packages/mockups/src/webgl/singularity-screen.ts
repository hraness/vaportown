import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import type { SingularityView } from "./singularity-sim.js";

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 580;

const CONSOLE_X = 8;
const CONSOLE_Y = 70;
const CONSOLE_W = 944;
const CONSOLE_H = 502;
const CONSOLE_BOTTOM_RADIUS = 14;

const TOTAL_BEATS = 40;

const MAC_NOTIF_X = 560;
const MAC_NOTIF_Y = 36;
const MAC_NOTIF_W = 382;
const MAC_NOTIF_H = 92;

interface AppBadgeStyle {
  readonly bg: string;
  readonly glyph: string;
  readonly label: string;
}

function monoFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${VAPOR_FONT_FAMILY}`;
}

function uiFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bottomRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bottomRadius: number,
): void {
  const r = Math.max(0, Math.min(bottomRadius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y);
  ctx.closePath();
}

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string | CanvasGradient,
): void {
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  stroke: string,
  lineWidth = 1,
): void {
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

/**
 * Word-wraps text to fit strictly within `maxWidth` using the current `ctx.font`.
 * Respects hard line breaks, breaks long unspaced tokens cleanly, and applies an
 * ellipsis when `maxLines` is reached so text never overflows its container.
 */
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number,
): string[] {
  if (maxWidth <= 4) return [""];
  const paragraphs = text.split(/\r\n?|\n/);
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().length === 0 ? [""] : paragraph.split(/\s+/);
    let current = "";

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = "";
      }

      if (ctx.measureText(word).width <= maxWidth) {
        current = word;
      } else {
        // Hard-break an overly long word/URL so it never overflows.
        let chunk = "";
        for (const ch of word) {
          if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }

    lines.push(current);
  }

  if (maxLines !== undefined && maxLines > 0 && lines.length > maxLines) {
    const clipped = lines.slice(0, maxLines);
    let last = clipped[maxLines - 1] ?? "";
    const ellipsis = "…";
    while (last.length > 0 && ctx.measureText(last + ellipsis).width > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    clipped[maxLines - 1] = last ? `${last}${ellipsis}` : ellipsis;
    return clipped;
  }

  return lines;
}

function fitSingleLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  let trimmed = text;
  while (trimmed.length > 0 && ctx.measureText(trimmed + ellipsis).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed ? `${trimmed}${ellipsis}` : ellipsis;
}

function getAppBadgeStyle(app: string, isPhone = false): AppBadgeStyle {
  const key = app.trim().toLowerCase();
  if (key.includes("slack")) {
    return { bg: "#E01E5A", glyph: "#", label: "Slack" };
  }
  if (key.includes("cal")) {
    return { bg: isPhone ? "#FF3B30" : "#E5484D", glyph: "31", label: "Calendar" };
  }
  if (key.includes("mail")) {
    return { bg: "#3B82F6", glyph: "✉", label: "Mail" };
  }
  if (key.includes("imessage") || key.includes("message") || key.includes("sms")) {
    return { bg: "#34C759", glyph: "●", label: "iMessage" };
  }
  if (key.includes("alert") || key.includes("pager") || key.includes("ops")) {
    return { bg: "#F59E0B", glyph: "!", label: "Alert" };
  }
  return { bg: "#64748B", glyph: "◈", label: app || "Notice" };
}

function drawAppBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  style: AppBadgeStyle,
): void {
  const radius = Math.round(size * 0.25);
  fillRoundRect(ctx, x, y, size, size, radius, style.bg);

  // Subtle top sheen
  const sheen = ctx.createLinearGradient(x, y, x, y + size);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.22)");
  sheen.addColorStop(0.55, "rgba(255, 255, 255, 0.0)");
  fillRoundRect(ctx, x, y, size, size, radius, sheen);

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (style.label === "iMessage") {
    // Crisp white speech bubble glyph
    const cx = x + size / 2;
    const cy = y + size / 2 - 1;
    const rx = size * 0.29;
    const ry = size * 0.23;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.45, cy + ry * 0.72);
    ctx.lineTo(cx - rx * 0.85, cy + ry * 1.25);
    ctx.lineTo(cx - rx * 0.02, cy + ry * 0.92);
    ctx.closePath();
    ctx.fill();
  } else {
    const fontSize = style.glyph.length > 1 ? Math.round(size * 0.44) : Math.round(size * 0.56);
    ctx.font = uiFont(fontSize, 700);
    ctx.fillText(style.glyph, x + size / 2, y + size / 2 + 1);
  }
  ctx.restore();
}

function drawMacPointerCursor(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);

  // Subtle click ripple behind pointer tip
  ctx.beginPath();
  ctx.arc(1, 1, 9, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Classic crisp macOS black pointer with white border
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 17);
  ctx.lineTo(4.2, 13.2);
  ctx.lineTo(7.4, 19.2);
  ctx.lineTo(10.0, 17.9);
  ctx.lineTo(6.9, 11.9);
  ctx.lineTo(12.2, 11.9);
  ctx.closePath();

  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = "#0b0f18";
  ctx.fill();

  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

interface MeasuredBeat {
  readonly promptLines: string[];
  readonly responseLines: string[];
  readonly totalHeight: number;
  readonly isActive: boolean;
  readonly showAgent: boolean;
}

function measureBeatBlock(
  ctx: CanvasRenderingContext2D,
  promptText: string,
  responseText: string | null,
  textWidth: number,
  isActive: boolean,
): MeasuredBeat {
  ctx.font = monoFont(isActive ? 16.5 : 15.5, isActive ? 600 : 500);
  const promptLines = wrapText(ctx, promptText, textWidth, isActive ? 3 : 2);

  let responseLines: string[] = [];
  if (responseText !== null) {
    ctx.font = monoFont(isActive ? 15.5 : 14.5, isActive ? 500 : 400);
    responseLines = wrapText(ctx, responseText, textWidth, isActive ? 3 : 2);
  }

  const promptLineH = isActive ? 22 : 20;
  const responseLineH = isActive ? 21 : 19;
  const padY = isActive ? 14 : 8;
  const gap = responseLines.length > 0 ? (isActive ? 9 : 6) : 0;

  const totalHeight =
    padY * 2 +
    promptLines.length * promptLineH +
    gap +
    responseLines.length * responseLineH;

  return {
    promptLines,
    responseLines,
    totalHeight,
    isActive,
    showAgent: responseText !== null,
  };
}

/**
 * Paints the Vapor Town Singularity Agent Orchestration Console inside the
 * MacBook's Rex terminal window (`x: 8, y: 70, w: 944, h: 502` on the `960×580`
 * logical grid) plus a live sliding macOS notification banner at top-right.
 */
export function paintMacBookSingularityOverlay(
  ctx: CanvasRenderingContext2D,
  view: SingularityView,
  elapsedSec: number,
): void {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // ── 1. Clip to Rex/Vapor Terminal Content Area ────────────────────────────
  ctx.save();
  bottomRoundRectPath(ctx, CONSOLE_X, CONSOLE_Y, CONSOLE_W, CONSOLE_H, CONSOLE_BOTTOM_RADIUS);
  ctx.clip();

  // Tokyo-Night / Charcoal console backdrop
  const bgGrad = ctx.createLinearGradient(CONSOLE_X, CONSOLE_Y, CONSOLE_X, CONSOLE_Y + CONSOLE_H);
  bgGrad.addColorStop(0, "#0c101b");
  bgGrad.addColorStop(0.5, "#101626");
  bgGrad.addColorStop(1, "#0a0e18");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(CONSOLE_X, CONSOLE_Y, CONSOLE_W, CONSOLE_H);

  // Subtle warm-amber atmospheric glow near top-left for depth
  const ambientGlow = ctx.createRadialGradient(
    CONSOLE_X + 180,
    CONSOLE_Y + 40,
    10,
    CONSOLE_X + 180,
    CONSOLE_Y + 40,
    420,
  );
  ambientGlow.addColorStop(0, "rgba(246, 196, 106, 0.06)");
  ambientGlow.addColorStop(0.6, "rgba(124, 224, 178, 0.025)");
  ambientGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = ambientGlow;
  ctx.fillRect(CONSOLE_X, CONSOLE_Y, CONSOLE_W, CONSOLE_H);

  // ── 2. Top Telemetry Strip ────────────────────────────────────────────────
  const stripH = 48;
  ctx.fillStyle = "rgba(16, 22, 37, 0.94)";
  ctx.fillRect(CONSOLE_X, CONSOLE_Y, CONSOLE_W, stripH);

  // Top hairline below Rex titlebar
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fillRect(CONSOLE_X, CONSOLE_Y, CONSOLE_W, 1);

  const telemetry = view.beat.telemetry;
  const totalBeats = Math.max(1, view.totalBeats || TOTAL_BEATS);
  const eraLeftText = `◈ VAPOR TOWN · ERA ${view.era.id}/${view.totalEras} — ${view.era.name.toUpperCase()}`;
  ctx.font = monoFont(14.5, 700);
  ctx.fillStyle = "#f6c46a";
  ctx.fillText(fitSingleLine(ctx, eraLeftText, 470), CONSOLE_X + 18, CONSOLE_Y + 29);

  // Right-side telemetry metrics
  const rightX = CONSOLE_X + CONSOLE_W - 18;
  const rightSegments: ReadonlyArray<{ text: string; color: string }> = [
    { text: `K ${telemetry.kardashev.toFixed(2)}`, color: "#f6c46a" },
    { text: " · ", color: "rgba(148, 163, 184, 0.45)" },
    { text: `${telemetry.agents} AGENTS`, color: "#93c5fd" },
    { text: " · ", color: "rgba(148, 163, 184, 0.45)" },
    { text: telemetry.flops, color: "#7ce0b2" },
    { text: " · ", color: "rgba(148, 163, 184, 0.45)" },
    { text: telemetry.vibes, color: "#e2e8f0" },
  ];

  ctx.font = monoFont(12.5, 600);
  let totalMetricsW = 0;
  for (const seg of rightSegments) {
    totalMetricsW += ctx.measureText(seg.text).width;
  }
  const maxMetricsW = 430;
  let drawCursorX = rightX - Math.min(totalMetricsW, maxMetricsW);

  if (totalMetricsW <= maxMetricsW) {
    for (const seg of rightSegments) {
      ctx.fillStyle = seg.color;
      ctx.fillText(seg.text, drawCursorX, CONSOLE_Y + 29);
      drawCursorX += ctx.measureText(seg.text).width;
    }
  } else {
    const combined = `K ${telemetry.kardashev.toFixed(2)} · ${telemetry.agents} AGENTS · ${telemetry.flops} · ${telemetry.vibes}`;
    const fitted = fitSingleLine(ctx, combined, maxMetricsW);
    ctx.fillStyle = "#cbd5e1";
    ctx.textAlign = "right";
    ctx.fillText(fitted, rightX, CONSOLE_Y + 29);
    ctx.textAlign = "left";
  }

  // Subtle progress bar along the bottom edge of telemetry strip
  const progressY = CONSOLE_Y + stripH - 3;
  ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
  ctx.fillRect(CONSOLE_X, progressY, CONSOLE_W, 3);

  const progressFrac = clamp((view.beatIndex + 1) / totalBeats, 0.02, 1);
  const progressGrad = ctx.createLinearGradient(CONSOLE_X, progressY, CONSOLE_X + CONSOLE_W, progressY);
  progressGrad.addColorStop(0, "#f6c46a");
  progressGrad.addColorStop(1, "#7ce0b2");
  ctx.fillStyle = progressGrad;
  ctx.fillRect(CONSOLE_X, progressY, Math.round(CONSOLE_W * progressFrac), 3);

  // ── 3. Bottom Status Bar ──────────────────────────────────────────────────
  const footerH = 38;
  const footerY = CONSOLE_Y + CONSOLE_H - footerH;
  ctx.fillStyle = "rgba(8, 12, 20, 0.96)";
  ctx.fillRect(CONSOLE_X, footerY, CONSOLE_W, footerH);

  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fillRect(CONSOLE_X, footerY, CONSOLE_W, 1);

  // Left: LOCKED IN 🌴 badge
  const pulse = 0.55 + 0.45 * Math.sin(elapsedSec * 3.0);
  fillRoundRect(ctx, CONSOLE_X + 16, footerY + 8, 124, 22, 11, "rgba(124, 224, 178, 0.12)");
  strokeRoundRect(ctx, CONSOLE_X + 16, footerY + 8, 124, 22, 11, "rgba(124, 224, 178, 0.32)", 1);

  ctx.beginPath();
  ctx.arc(CONSOLE_X + 29, footerY + 19, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(124, 224, 178, ${pulse.toFixed(2)})`;
  ctx.fill();

  ctx.font = monoFont(12, 700);
  ctx.fillStyle = "#7ce0b2";
  ctx.fillText("LOCKED IN 🌴", CONSOLE_X + 39, footerY + 23);

  // Center: IGNORED WORK PINGS: N
  const ignoredPrefix = "IGNORED WORK PINGS: ";
  const ignoredCountStr = String(view.state.dismissedCount);
  ctx.font = monoFont(12.5, 600);
  const prefixW = ctx.measureText(ignoredPrefix).width;
  const countW = ctx.measureText(ignoredCountStr).width;
  const centerStartX = CONSOLE_X + CONSOLE_W / 2 - (prefixW + countW) / 2;

  ctx.fillStyle = "#94a3b8";
  ctx.fillText(ignoredPrefix, centerStartX, footerY + 23);
  ctx.fillStyle = "#f6c46a";
  ctx.fillText(ignoredCountStr, centerStartX + prefixW, footerY + 23);

  // Right: Speed / Paused pill + Beat counter
  const speedLabel = view.state.paused ? "PAUSED" : `${view.state.speed}×`;
  const beatLabel = `BEAT ${view.beatIndex + 1}/${totalBeats}`;
  ctx.font = monoFont(12, 600);
  const speedW = Math.max(60, ctx.measureText(speedLabel).width + 20);
  const speedX = CONSOLE_X + CONSOLE_W - 16 - speedW;

  fillRoundRect(
    ctx,
    speedX,
    footerY + 8,
    speedW,
    22,
    6,
    view.state.paused ? "rgba(245, 158, 11, 0.20)" : "rgba(148, 163, 184, 0.14)",
  );
  strokeRoundRect(
    ctx,
    speedX,
    footerY + 8,
    speedW,
    22,
    6,
    view.state.paused ? "rgba(245, 158, 11, 0.55)" : "rgba(148, 163, 184, 0.25)",
    1,
  );
  ctx.fillStyle = view.state.paused ? "#fbbf24" : "#e2e8f0";
  ctx.textAlign = "center";
  ctx.fillText(speedLabel, speedX + speedW / 2, footerY + 23);

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(148, 163, 184, 0.75)";
  ctx.fillText(beatLabel, speedX - 12, footerY + 23);
  ctx.textAlign = "left";

  // ── 4. Civ-style Wonder / Paradigm Shift Banner ───────────────────────────
  const hasWonder = Boolean(view.wonderVisible && view.beat.wonderBanner);
  const wonderH = 52;
  const wonderMarginBottom = 10;
  const wonderY = footerY - wonderH - wonderMarginBottom;

  if (hasWonder && view.beat.wonderBanner) {
    const glowAlpha = 0.24 + 0.14 * Math.sin(elapsedSec * 3.1);
    const bannerX = CONSOLE_X + 20;
    const bannerW = CONSOLE_W - 40;

    ctx.save();
    ctx.shadowColor = `rgba(246, 196, 106, ${glowAlpha.toFixed(2)})`;
    ctx.shadowBlur = 18;
    const bannerGrad = ctx.createLinearGradient(bannerX, wonderY, bannerX + bannerW, wonderY);
    bannerGrad.addColorStop(0, "rgba(44, 33, 14, 0.94)");
    bannerGrad.addColorStop(0.5, "rgba(58, 43, 18, 0.96)");
    bannerGrad.addColorStop(1, "rgba(38, 29, 13, 0.94)");
    fillRoundRect(ctx, bannerX, wonderY, bannerW, wonderH, 10, bannerGrad);
    ctx.restore();

    strokeRoundRect(ctx, bannerX, wonderY, bannerW, wonderH, 10, "rgba(246, 196, 106, 0.72)", 1.5);
    strokeRoundRect(
      ctx,
      bannerX + 3,
      wonderY + 3,
      bannerW - 6,
      wonderH - 6,
      7,
      "rgba(253, 230, 138, 0.18)",
      1,
    );

    ctx.font = monoFont(15.5, 700);
    ctx.fillStyle = "#fde68a";
    ctx.textAlign = "center";
    const bannerText = fitSingleLine(ctx, `★  ${view.beat.wonderBanner}  ★`, bannerW - 36);
    ctx.fillText(bannerText, bannerX + bannerW / 2, wonderY + 31);
    ctx.textAlign = "left";
  }

  // ── 5. Scrolling Prompt & Agent Log ───────────────────────────────────────
  const logTop = CONSOLE_Y + stripH + 10;
  const logBottom = hasWonder ? wonderY - 10 : footerY - 12;
  const logH = Math.max(60, logBottom - logTop);
  const logX = CONSOLE_X + 20;
  const logW = CONSOLE_W - 40;
  const prefixIndent = 92; // room for "you ❯ " / "vapor ◈ "
  const textMaxW = logW - prefixIndent - 22;

  ctx.save();
  ctx.beginPath();
  ctx.rect(CONSOLE_X, logTop, CONSOLE_W, logH);
  ctx.clip();

  // Measure active beat first so it is always fully visible.
  const activeBeat = measureBeatBlock(
    ctx,
    view.typedPrompt,
    view.agentVisible ? view.beat.agentResponse : null,
    textMaxW,
    true,
  );

  // Measure up to 3 most recent completed beats from view.history (excluding the active beat).
  const recentHistory = view.history
    .filter((item) => item.index !== view.beat.index)
    .slice(-3);
  const measuredHistory: MeasuredBeat[] = recentHistory.map((item) =>
    measureBeatBlock(ctx, item.humanPrompt, item.agentResponse, textMaxW, false),
  );

  // Fit as many recent history beats as cleanly sit above the active beat.
  const beatGap = 10;
  const visibleHistory: MeasuredBeat[] = [];
  let usedH = activeBeat.totalHeight;
  for (let i = measuredHistory.length - 1; i >= 0; i -= 1) {
    const candidate = measuredHistory[i];
    if (!candidate) continue;
    if (usedH + beatGap + candidate.totalHeight <= logH) {
      visibleHistory.unshift(candidate);
      usedH += beatGap + candidate.totalHeight;
    } else {
      break;
    }
  }

  let cursorY = logTop + Math.max(0, Math.min(8, logH - usedH));

  // Render past completed beats (dimmed slightly to 0.68 alpha)
  for (const item of visibleHistory) {
    ctx.save();
    ctx.globalAlpha = 0.68;

    let y = cursorY + 8;
    const promptLineH = 20;
    const responseLineH = 19;

    // "you ❯"
    ctx.font = monoFont(15.5, 700);
    ctx.fillStyle = "#7dd3fc";
    ctx.fillText("you ❯", logX + 12, y + 15);

    ctx.font = monoFont(15.5, 500);
    ctx.fillStyle = "#e2e8f0";
    for (let li = 0; li < item.promptLines.length; li += 1) {
      ctx.fillText(item.promptLines[li] ?? "", logX + prefixIndent, y + 15 + li * promptLineH);
    }
    y += item.promptLines.length * promptLineH + 6;

    // "vapor ◈"
    if (item.responseLines.length > 0) {
      ctx.font = monoFont(14.5, 700);
      ctx.fillStyle = "#7ce0b2";
      ctx.fillText("vapor ◈", logX + 12, y + 14);

      ctx.font = monoFont(14.5, 400);
      ctx.fillStyle = "#a7f3d0";
      for (let li = 0; li < item.responseLines.length; li += 1) {
        ctx.fillText(
          item.responseLines[li] ?? "",
          logX + prefixIndent,
          y + 14 + li * responseLineH,
        );
      }
    }

    // Subtle hairline separator beneath completed beat
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fillRect(logX + 12, cursorY + item.totalHeight + 4, logW - 24, 1);

    ctx.restore();
    cursorY += item.totalHeight + beatGap;
  }

  // Render active current beat with subtle card highlight and left accent bar
  const activeCardY = cursorY;
  const activeCardH = activeBeat.totalHeight;
  fillRoundRect(ctx, logX, activeCardY, logW, activeCardH, 10, "rgba(26, 36, 58, 0.56)");
  strokeRoundRect(ctx, logX, activeCardY, logW, activeCardH, 10, "rgba(148, 163, 184, 0.14)", 1);

  // Left accent bar
  const accentColor = view.agentVisible ? "#7ce0b2" : "#f6c46a";
  fillRoundRect(ctx, logX + 1, activeCardY + 6, 4, Math.max(12, activeCardH - 12), 2, accentColor);

  let ay = activeCardY + 14;
  const activePromptLineH = 22;
  const activeResponseLineH = 21;

  // "you ❯" + typed prompt + blinking block cursor while typing
  ctx.font = monoFont(16.5, 700);
  ctx.fillStyle = "#93c5fd";
  ctx.fillText("you ❯", logX + 16, ay + 16);

  ctx.font = monoFont(16.5, 600);
  ctx.fillStyle = "#f8fafc";
  for (let li = 0; li < activeBeat.promptLines.length; li += 1) {
    const lineText = activeBeat.promptLines[li] ?? "";
    const lineBaseline = ay + 16 + li * activePromptLineH;
    ctx.fillText(lineText, logX + prefixIndent, lineBaseline);

    // Blinking block cursor at the end of the last line while typing
    if (!view.typingDone && li === activeBeat.promptLines.length - 1) {
      const blinkOn = Math.floor(elapsedSec * 2.4) % 2 === 0;
      if (blinkOn) {
        const cursorX = logX + prefixIndent + ctx.measureText(lineText).width + 3;
        fillRoundRect(ctx, cursorX, lineBaseline - 14, 9, 17, 1.5, "#f6c46a");
      }
    }
  }

  ay += activeBeat.promptLines.length * activePromptLineH;

  // "vapor ◈" + agent response + live [BUILDING...] -> [DEPLOYED] badge
  if (view.agentVisible && activeBeat.responseLines.length > 0) {
    ay += 9;

    ctx.font = monoFont(15.5, 700);
    ctx.fillStyle = "#7ce0b2";
    ctx.fillText("vapor ◈", logX + 16, ay + 15);

    // Live status pill at top-right of the active agent response row
    const isDeployed = view.wonderVisible || view.typingDone;
    const badgeLabel = isDeployed ? "[DEPLOYED]" : "[BUILDING...]";
    ctx.font = monoFont(11.5, 700);
    const badgeW = ctx.measureText(badgeLabel).width + 14;
    const badgeX = logX + logW - badgeW - 12;
    const badgeY = ay - 1;

    fillRoundRect(
      ctx,
      badgeX,
      badgeY,
      badgeW,
      20,
      5,
      isDeployed ? "rgba(52, 211, 153, 0.16)" : "rgba(246, 196, 106, 0.18)",
    );
    strokeRoundRect(
      ctx,
      badgeX,
      badgeY,
      badgeW,
      20,
      5,
      isDeployed ? "rgba(52, 211, 153, 0.45)" : "rgba(246, 196, 106, 0.48)",
      1,
    );
    ctx.fillStyle = isDeployed ? "#34d399" : "#f6c46a";
    ctx.textAlign = "center";
    ctx.fillText(badgeLabel, badgeX + badgeW / 2, badgeY + 14);
    ctx.textAlign = "left";

    // Wrap first line slightly shorter if it would collide with the status pill
    ctx.font = monoFont(15.5, 500);
    ctx.fillStyle = "#d1fae5";
    const firstLineMaxW = badgeX - (logX + prefixIndent) - 10;
    for (let li = 0; li < activeBeat.responseLines.length; li += 1) {
      let lineText = activeBeat.responseLines[li] ?? "";
      if (li === 0 && ctx.measureText(lineText).width > firstLineMaxW) {
        lineText = fitSingleLine(ctx, lineText, firstLineMaxW);
      }
      ctx.fillText(lineText, logX + prefixIndent, ay + 15 + li * activeResponseLineH);
    }
  }

  ctx.restore(); // unclip log viewport
  ctx.restore(); // unclip terminal window

  // ── 6. Real-looking macOS Notification Banner (Top-Right) ─────────────────
  const notif = view.beat.notification;
  if (notif && notif.device === "macbook" && view.notificationSlide > 0.01) {
    const slide = clamp(view.notificationSlide, 0, 1);
    const slideOffset = (1 - slide) * 410;
    const cardX = MAC_NOTIF_X + slideOffset;
    const cardY = MAC_NOTIF_Y;
    const cardW = MAC_NOTIF_W;
    const cardH = MAC_NOTIF_H;

    ctx.save();
    ctx.globalAlpha = clamp(slide * 1.25, 0, 1);

    // Frosted dark glass card with elevation shadow
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.52)";
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 8;
    const glassGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    glassGrad.addColorStop(0, "rgba(32, 37, 50, 0.96)");
    glassGrad.addColorStop(1, "rgba(21, 25, 35, 0.96)");
    fillRoundRect(ctx, cardX, cardY, cardW, cardH, 16, glassGrad);
    ctx.restore();

    strokeRoundRect(ctx, cardX, cardY, cardW, cardH, 16, "rgba(255, 255, 255, 0.20)", 1);

    // Left App Badge
    const badgeStyle = getAppBadgeStyle(notif.app, false);
    drawAppBadge(ctx, cardX + 14, cardY + 18, 38, badgeStyle);

    // Right-hand Dismiss Action Pill
    ctx.font = uiFont(11.5, 600);
    const pillLabel = notif.dismissLabel || "Snooze";
    const pillW = clamp(ctx.measureText(pillLabel).width + 22, 74, 108);
    const pillH = 30;
    const pillX = cardX + cardW - pillW - 12;
    const pillY = cardY + Math.round((cardH - pillH) / 2);

    if (view.dismissHighlight) {
      ctx.save();
      ctx.shadowColor = "rgba(246, 196, 106, 0.55)";
      ctx.shadowBlur = 12;
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "#f6c46a");
      ctx.restore();
      strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "#fef3c7", 1.2);
      ctx.fillStyle = "#0f172a";
    } else {
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "rgba(255, 255, 255, 0.11)");
      strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "rgba(255, 255, 255, 0.22)", 1);
      ctx.fillStyle = "#f1f5f9";
    }

    ctx.font = uiFont(11.5, 700);
    ctx.textAlign = "center";
    ctx.fillText(fitSingleLine(ctx, pillLabel, pillW - 10), pillX + pillW / 2, pillY + 19);
    ctx.textAlign = "left";

    // Center text column (sender + app + "now", and 2-line body)
    const textX = cardX + 62;
    const textMaxW = pillX - textX - 10;

    // Header row: Bold sender + muted app · now
    ctx.font = uiFont(13, 700);
    ctx.fillStyle = "#f8fafc";
    const metaSuffix = ` · ${badgeStyle.label} · now`;
    ctx.font = uiFont(11, 500);
    const metaW = ctx.measureText(metaSuffix).width;
    ctx.font = uiFont(13, 700);
    const senderFitted = fitSingleLine(ctx, notif.sender, Math.max(48, textMaxW - metaW));
    const senderW = ctx.measureText(senderFitted).width;
    ctx.fillText(senderFitted, textX, cardY + 29);

    ctx.font = uiFont(11, 500);
    ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
    ctx.fillText(fitSingleLine(ctx, metaSuffix, Math.max(24, textMaxW - senderW)), textX + senderW, cardY + 29);

    // Body (max 2 lines)
    ctx.font = uiFont(12.5, 400);
    ctx.fillStyle = "#e2e8f0";
    const bodyLines = wrapText(ctx, notif.body, textMaxW, 2);
    for (let i = 0; i < bodyLines.length; i += 1) {
      ctx.fillText(bodyLines[i] ?? "", textX, cardY + 50 + i * 17);
    }

    // Crisp macOS pointer cursor clicking the dismiss pill during dismissHighlight
    if (view.dismissHighlight) {
      drawMacPointerCursor(ctx, pillX + pillW * 0.62, pillY + pillH * 0.62);
    }

    ctx.restore();
  }

  // Ensure we never leak clipping or transform outside 960x580
  void LOGICAL_WIDTH;
  void LOGICAL_HEIGHT;
  ctx.restore();
}

/**
 * Paints a crisp, readable iOS Lock / Focus Screen inside the iPhone display
 * area, keeping clean safe margins for the Dynamic Island / status bar at top
 * and home indicator at bottom.
 */
export function paintPhoneSingularityOverlay(
  ctx: CanvasRenderingContext2D,
  view: SingularityView,
  width: number,
  height: number,
): void {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  // ── 1. Deep Coastal Twilight Backdrop ─────────────────────────────────────
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#0d1520");
  bg.addColorStop(0.55, "#122030");
  bg.addColorStop(1, "#172738");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Soft coastal dusk horizon glow
  const horizonGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.76,
    width * 0.05,
    width * 0.5,
    height * 0.76,
    width * 0.9,
  );
  horizonGlow.addColorStop(0, "rgba(246, 196, 106, 0.14)");
  horizonGlow.addColorStop(0.45, "rgba(124, 224, 178, 0.06)");
  horizonGlow.addColorStop(1, "rgba(13, 21, 32, 0)");
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle twilight stars in the upper sky
  const starPositions: ReadonlyArray<readonly [number, number, number]> = [
    [0.16, 0.11, 1.3],
    [0.82, 0.13, 1.1],
    [0.74, 0.19, 0.9],
    [0.26, 0.21, 1.0],
    [0.88, 0.26, 1.2],
  ];
  for (const [sx, sy, r] of starPositions) {
    ctx.beginPath();
    ctx.arc(width * sx, height * sy, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(248, 250, 252, 0.38)";
    ctx.fill();
  }

  // Safe margins for Dynamic Island / status bar (top) and home indicator (bottom)
  const topSafe = Math.max(66, Math.round(height * 0.085));
  const bottomSafe = Math.max(34, Math.round(height * 0.05));
  const padX = Math.round(width * 0.055);
  const contentW = width - padX * 2;

  // ── 2. Lock Screen Clock & Focus Capsule ──────────────────────────────────
  const dateY = topSafe + 26;
  ctx.font = uiFont(Math.round(width * 0.042), 500);
  ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
  ctx.textAlign = "center";
  ctx.fillText(`Era ${view.era.id} · Coastal Twilight`, width / 2, dateY);

  const clockSize = Math.round(width * 0.21);
  const clockY = dateY + clockSize * 0.96;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.font = uiFont(clockSize, 700);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("5:12", width / 2, clockY);
  ctx.restore();

  // "🌴 Focus: Locked In" capsule badge
  const focusLabel = "🌴 Focus: Locked In";
  ctx.font = uiFont(Math.round(width * 0.036), 600);
  const focusW = Math.min(contentW, ctx.measureText(focusLabel).width + 32);
  const focusH = 30;
  const focusX = (width - focusW) / 2;
  const focusY = clockY + 18;

  fillRoundRect(ctx, focusX, focusY, focusW, focusH, 15, "rgba(15, 25, 40, 0.72)");
  strokeRoundRect(ctx, focusX, focusY, focusW, focusH, 15, "rgba(124, 224, 178, 0.38)", 1);
  ctx.fillStyle = "#d1fae5";
  ctx.fillText(focusLabel, width / 2, focusY + 20);
  ctx.textAlign = "left";

  // ── 3. Compact Live Vapor Town Widget Card ────────────────────────────────
  const widgetY = focusY + focusH + 22;
  const widgetH = 122;

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  fillRoundRect(ctx, padX, widgetY, contentW, widgetH, 22, "rgba(17, 28, 44, 0.82)");
  ctx.restore();
  strokeRoundRect(ctx, padX, widgetY, contentW, widgetH, 22, "rgba(255, 255, 255, 0.14)", 1);

  // Widget header row: ◈ VAPOR TOWN + K value
  const telemetry = view.beat.telemetry;
  const totalBeats = Math.max(1, view.totalBeats || TOTAL_BEATS);
  ctx.font = monoFont(12, 700);
  ctx.fillStyle = "#f6c46a";
  ctx.fillText("◈ VAPOR TOWN", padX + 18, widgetY + 28);

  ctx.textAlign = "right";
  ctx.font = monoFont(13.5, 700);
  ctx.fillStyle = "#f6c46a";
  ctx.fillText(`K ${telemetry.kardashev.toFixed(2)}`, padX + contentW - 18, widgetY + 28);
  ctx.textAlign = "left";

  // Widget title: Era {id} · {name}
  ctx.font = uiFont(19, 700);
  ctx.fillStyle = "#f8fafc";
  const eraTitle = fitSingleLine(ctx, `Era ${view.era.id} · ${view.era.name}`, contentW - 36);
  ctx.fillText(eraTitle, padX + 18, widgetY + 62);

  // Widget subrow: ignored pings + progress bar
  ctx.font = uiFont(13.5, 500);
  ctx.fillStyle = "#94a3b8";
  const ignoredText = `${view.state.dismissedCount} pings ignored`;
  ctx.fillText(ignoredText, padX + 18, widgetY + 88);

  ctx.textAlign = "right";
  ctx.font = monoFont(12, 600);
  ctx.fillStyle = "#7ce0b2";
  ctx.fillText(`${view.beatIndex + 1}/${totalBeats}`, padX + contentW - 18, widgetY + 88);
  ctx.textAlign = "left";

  // Mini progress bar inside widget
  const barX = padX + 18;
  const barY = widgetY + 102;
  const barW = contentW - 36;
  fillRoundRect(ctx, barX, barY, barW, 5, 2.5, "rgba(255, 255, 255, 0.10)");
  const frac = clamp((view.beatIndex + 1) / totalBeats, 0.03, 1);
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, "#f6c46a");
  barGrad.addColorStop(1, "#7ce0b2");
  fillRoundRect(ctx, barX, barY, Math.max(8, barW * frac), 5, 2.5, barGrad);

  // ── 4. Stacked iPhone Notification Card ───────────────────────────────────
  const notifTop = widgetY + widgetH + 22;
  const maxNotifH = Math.max(120, height - bottomSafe - notifTop - 20);
  const notif = view.beat.notification;

  if (notif && notif.device === "iphone" && view.notificationSlide > 0.01) {
    const slide = clamp(view.notificationSlide, 0, 1);
    const isDismissing = view.notificationPhase === "dismissing";
    // Enter gently from below/right; swipe cleanly off to the right during dismissing.
    const slideOffsetX = isDismissing ? (1 - slide) * (width * 1.05) : 0;
    const slideOffsetY = isDismissing ? 0 : (1 - slide) * 28;
    const cardX = padX + slideOffsetX;
    const cardTop = notifTop + slideOffsetY;

    ctx.save();
    ctx.globalAlpha = clamp(slide * 1.2, 0, 1);

    // Measure wrapped body to size card cleanly without overflow
    const textInnerW = contentW - 32;
    ctx.font = uiFont(15, 400);
    const bodyLines = wrapText(ctx, notif.body, textInnerW, 4);
    const bodyH = bodyLines.length * 21;
    const cardH = Math.min(maxNotifH, 108 + bodyH);

    // Stacked depth card peeking underneath
    fillRoundRect(
      ctx,
      cardX + 12,
      cardTop + cardH - 12,
      contentW - 24,
      24,
      16,
      "rgba(20, 31, 48, 0.56)",
    );
    strokeRoundRect(
      ctx,
      cardX + 12,
      cardTop + cardH - 12,
      contentW - 24,
      24,
      16,
      "rgba(255, 255, 255, 0.08)",
      1,
    );

    // Main frosted iOS notification card
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    const cardGrad = ctx.createLinearGradient(cardX, cardTop, cardX, cardTop + cardH);
    cardGrad.addColorStop(0, "rgba(31, 43, 62, 0.94)");
    cardGrad.addColorStop(1, "rgba(21, 31, 47, 0.94)");
    fillRoundRect(ctx, cardX, cardTop, contentW, cardH, 22, cardGrad);
    ctx.restore();
    strokeRoundRect(ctx, cardX, cardTop, contentW, cardH, 22, "rgba(255, 255, 255, 0.18)", 1);

    // Header: App badge + Sender + "now"
    const badgeStyle = getAppBadgeStyle(notif.app, true);
    drawAppBadge(ctx, cardX + 16, cardTop + 16, 36, badgeStyle);

    ctx.font = uiFont(12, 600);
    ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
    ctx.fillText(badgeStyle.label.toUpperCase(), cardX + 62, cardTop + 30);

    ctx.textAlign = "right";
    ctx.fillText(notif.timestamp || "now", cardX + contentW - 16, cardTop + 30);
    ctx.textAlign = "left";

    ctx.font = uiFont(15.5, 700);
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(fitSingleLine(ctx, notif.sender, contentW - 80), cardX + 62, cardTop + 49);

    // Wrapped message body
    ctx.font = uiFont(15, 400);
    ctx.fillStyle = "#e2e8f0";
    const bodyStartY = cardTop + 74;
    for (let i = 0; i < bodyLines.length; i += 1) {
      ctx.fillText(bodyLines[i] ?? "", cardX + 16, bodyStartY + i * 21);
    }

    // Swipe / tap dismiss pill along bottom-right of the notification card
    const pillLabel = notif.dismissLabel || "Dismiss";
    ctx.font = uiFont(13, 700);
    const pillW = clamp(ctx.measureText(pillLabel).width + 28, 92, contentW - 32);
    const pillH = 30;
    const pillX = cardX + contentW - pillW - 16;
    const pillY = cardTop + cardH - pillH - 14;

    if (view.dismissHighlight) {
      ctx.save();
      ctx.shadowColor = "rgba(246, 196, 106, 0.55)";
      ctx.shadowBlur = 14;
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "#f6c46a");
      ctx.restore();
      strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "#fef3c7", 1.2);
      ctx.fillStyle = "#0f172a";
    } else {
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "rgba(255, 255, 255, 0.12)");
      strokeRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "rgba(255, 255, 255, 0.22)", 1);
      ctx.fillStyle = "#f1f5f9";
    }

    ctx.textAlign = "center";
    ctx.fillText(fitSingleLine(ctx, pillLabel, pillW - 14), pillX + pillW / 2, pillY + 20);
    ctx.textAlign = "left";

    // Subtle tap ripple ring when dismissing
    if (view.dismissHighlight) {
      ctx.beginPath();
      ctx.arc(pillX + pillW * 0.72, pillY + pillH * 0.5, 13, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  } else {
    // Dimmed "recent ignored ping" stack when no active iPhone alert is sliding in
    ctx.save();
    ctx.globalAlpha = 0.58;
    const stackH = 74;

    fillRoundRect(
      ctx,
      padX + 12,
      notifTop + stackH - 10,
      contentW - 24,
      20,
      14,
      "rgba(18, 29, 45, 0.52)",
    );
    fillRoundRect(ctx, padX, notifTop, contentW, stackH, 20, "rgba(20, 32, 49, 0.78)");
    strokeRoundRect(ctx, padX, notifTop, contentW, stackH, 20, "rgba(255, 255, 255, 0.12)", 1);

    ctx.font = uiFont(13.5, 600);
    ctx.fillStyle = "#cbd5e1";
    const dismissedCount = view.state.dismissedCount;
    const summaryTitle =
      dismissedCount > 0
        ? `Silenced · ${dismissedCount} work ${dismissedCount === 1 ? "ping" : "pings"}`
        : "Focus Active · No Interruptions";
    ctx.fillText(fitSingleLine(ctx, summaryTitle, contentW - 36), padX + 18, notifTop + 31);

    ctx.font = uiFont(12.5, 400);
    ctx.fillStyle = "#94a3b8";
    const summarySub =
      dismissedCount > 0
        ? "Held quietly while Vapor Town ships."
        : "Coastal twilight mode is locked in.";
    ctx.fillText(fitSingleLine(ctx, summarySub, contentW - 36), padX + 18, notifTop + 53);

    ctx.restore();
  }

  ctx.restore();
}
