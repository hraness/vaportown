import { drawNotification } from "@vaportown/phonemock";
import { drawCoastalBrowser } from "./coastal-browser.js";
import { COASTAL_DURATION, coastalNotification } from "../coastal-story.js";
import { wrapPrompt } from "./prompt-layout.js";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import type {
  AgyTuiState,
  ClaudeTuiState,
  CodexTuiState,
  EvaluatedScene,
  MenubarUsageBar,
  PaneTuiState,
  RexPane,
  RexTab,
  TerminalTheme,
  TuiKind,
  VaporMenubarState,
  VaporPoolRow,
  VaporTuiState,
} from "../types.js";

/** Backing pixel dimensions (HiDPI 2x over a 960x580 logical grid). */
export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1160;

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 580;
const PIXEL_SCALE = CANVAS_WIDTH / LOGICAL_WIDTH;

const MENU_BAR_H = 26;
const NOTCH_W = 126;
const NOTCH_H = 26;
const NOTCH_R = 9;

const WIN_MARGIN_TOP = 6;
const WIN_MARGIN_X = 8;
const WIN_MARGIN_BOTTOM = 8;
const WIN_RADIUS = 14;
const TITLEBAR_H = 38;

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const WIN_RECT: Rect = {
  x: WIN_MARGIN_X,
  y: MENU_BAR_H + WIN_MARGIN_TOP,
  w: LOGICAL_WIDTH - WIN_MARGIN_X * 2,
  h: LOGICAL_HEIGHT - (MENU_BAR_H + WIN_MARGIN_TOP) - WIN_MARGIN_BOTTOM,
};

const FONT_CHECK_SPEC = `500 11px ${VAPOR_FONT_FAMILY}`;
const MAX_FONT_CACHE_ENTRIES = 64;
const asciiCharWidthCache = new Map<string, number>();
const ellipsisWidthCache = new Map<string, number>();
let cachedFontsReady = false;

function areVaporFontsReady(): boolean {
  return (
    typeof document !== "undefined" &&
    Boolean(document.fonts?.check(FONT_CHECK_SPEC))
  );
}

function syncFontMetricCaches(): void {
  const ready = areVaporFontsReady();
  if (ready !== cachedFontsReady) {
    cachedFontsReady = ready;
    asciiCharWidthCache.clear();
    ellipsisWidthCache.clear();
  }
}

function isPrintableAscii(str: string): boolean {
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code < 0x20 || code > 0x7e) return false;
  }
  return true;
}

function getMonoAsciiCharWidth(ctx: CanvasRenderingContext2D): number {
  syncFontMetricCaches();
  const font = ctx.font;
  let width = asciiCharWidthCache.get(font);
  if (width === undefined) {
    if (asciiCharWidthCache.size >= MAX_FONT_CACHE_ENTRIES) {
      asciiCharWidthCache.clear();
    }
    width = ctx.measureText("M").width;
    asciiCharWidthCache.set(font, width);
  }
  return width;
}

function getEllipsisWidth(ctx: CanvasRenderingContext2D): number {
  syncFontMetricCaches();
  const font = ctx.font;
  let width = ellipsisWidthCache.get(font);
  if (width === undefined) {
    if (ellipsisWidthCache.size >= MAX_FONT_CACHE_ENTRIES) {
      ellipsisWidthCache.clear();
    }
    width = ctx.measureText("…").width;
    ellipsisWidthCache.set(font, width);
  }
  return width;
}

function measureMonoText(ctx: CanvasRenderingContext2D, text: string): number {
  if (text.length === 0) return 0;
  if (isPrintableAscii(text)) {
    return text.length * getMonoAsciiCharWidth(ctx);
  }
  return ctx.measureText(text).width;
}

function monoFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${VAPOR_FONT_FAMILY}`;
}

function hexToRgba(color: string, alpha: number): string {
  const trimmed = color.trim();
  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = Number.parseInt((hex[0] ?? "0") + (hex[0] ?? "0"), 16);
      const g = Number.parseInt((hex[1] ?? "0") + (hex[1] ?? "0"), 16);
      const b = Number.parseInt((hex[2] ?? "0") + (hex[2] ?? "0"), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (hex.length === 6) {
      const r = Number.parseInt(hex.slice(0, 2), 16);
      const g = Number.parseInt(hex.slice(2, 4), 16);
      const b = Number.parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return trimmed;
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

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  fill: string | CanvasGradient,
): void {
  if (w <= 0 || h <= 0) return;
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
  stroke: string | CanvasGradient,
  lineWidth = 1,
): void {
  if (w <= 0 || h <= 0) return;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 4 || text.length === 0) return "";
  if (isPrintableAscii(text)) {
    const charW = getMonoAsciiCharWidth(ctx);
    if (text.length * charW <= maxWidth) return text;
    const ellipsisWidth = getEllipsisWidth(ctx);
    if (ellipsisWidth >= maxWidth) return "";
    const keep = Math.floor((maxWidth - ellipsisWidth) / charW);
    return keep > 0 ? text.slice(0, keep) + "…" : "";
  }
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  const ellipsisWidth = getEllipsisWidth(ctx);
  if (ellipsisWidth >= maxWidth) return "";

  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const candidate = text.slice(0, mid);
    if (ctx.measureText(candidate).width + ellipsisWidth <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? text.slice(0, lo) + ellipsis : "";
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (maxLines <= 0 || maxWidth <= 8) return [];
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push("");
      if (lines.length >= maxLines) break;
      continue;
    }

    let current = "";
    for (const word of words) {
      const next = current.length === 0 ? word : `${current} ${word}`;
      if (measureMonoText(ctx, next) <= maxWidth) {
        current = next;
      } else {
        if (current.length > 0) {
          lines.push(current);
          if (lines.length >= maxLines) {
            lines[maxLines - 1] = truncateText(
              ctx,
              `${lines[maxLines - 1] ?? ""} ${word}`,
              maxWidth,
            );
            return lines;
          }
          current = truncateText(ctx, word, maxWidth);
        } else {
          lines.push(truncateText(ctx, word, maxWidth));
          if (lines.length >= maxLines) return lines;
          current = "";
        }
      }
    }
    if (current.length > 0 && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

function dividerColor(theme: TerminalTheme): string {
  return theme.mode === "dark" ? "#202430" : "#dadad6";
}

function agentMark(kind: TuiKind): string {
  switch (kind) {
    case "agy":
      return "Λ";
    case "claude":
      return "✳";
    case "codex":
      return "›";
    case "vapor":
      return "◈";
  }
}

function formatPaneTitle(pane: RexPane): string {
  if (!pane.title.includes("·")) {
    return pane.title;
  }
  switch (pane.tui.kind) {
    case "agy":
      return "Antigravity ~";
    case "claude":
      return "Claude ~";
    case "codex":
      return "Codex ~";
    case "vapor":
      return "vapor tui";
  }
}

function formatTabLabel(tab: RexTab): string {
  return tab.label.replace(/^\d+:\s*/, "");
}

function formatAgyModel(model: string): string {
  if (model.toLowerCase() === "gemini-3-pro") {
    return "Gemini 4 Neon";
  }
  return model;
}

function toneColor(
  tone: "default" | "accent" | "ok" | "warn" | "err" | undefined,
  theme: TerminalTheme,
): string {
  switch (tone) {
    case "accent":
      return theme.accent;
    case "ok":
      return theme.ok;
    case "warn":
      return theme.warn;
    case "err":
      return theme.err;
    default:
      return theme.fg;
  }
}

function providerColor(
  provider: "claude" | "codex" | "agy",
  theme: TerminalTheme,
): string {
  switch (provider) {
    case "claude":
      return theme.claude;
    case "codex":
      return theme.codex;
    case "agy":
      return theme.agy;
  }
}

function readinessColor(
  readiness: VaporPoolRow["readiness"],
  theme: TerminalTheme,
): string {
  switch (readiness) {
    case "READY":
      return theme.ok;
    case "ACTIVE":
      return theme.accent;
    case "LIMITED":
      return theme.warn;
    case "RESETTING":
      return theme.info;
  }
}

function drawStatusDot(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  pulseHalo: boolean,
): void {
  if (pulseHalo) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 2.6, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(color, 0.24);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function asymmetricRoundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topRadius: number,
  bottomRadius: number,
): void {
  const tr = Math.max(0, Math.min(topRadius, w / 2, h / 2));
  const br = Math.max(0, Math.min(bottomRadius, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + tr, y);
  ctx.lineTo(x + w - tr, y);
  ctx.arcTo(x + w, y, x + w, y + tr, tr);
  ctx.lineTo(x + w, y + h - br);
  ctx.arcTo(x + w, y + h, x + w - br, y + h, br);
  ctx.lineTo(x + br, y + h);
  ctx.arcTo(x, y + h, x, y + h - br, br);
  ctx.lineTo(x, y + tr);
  ctx.arcTo(x, y, x + tr, y, tr);
  ctx.closePath();
}

function blockGaugeString(pct: number, cells: number): {
  readonly filled: string;
  readonly empty: string;
} {
  const clamped = clamp(Math.round(pct), 0, 100);
  const filledCount = Math.round((clamped / 100) * cells);
  return {
    filled: "█".repeat(filledCount),
    empty: "░".repeat(Math.max(0, cells - filledCount)),
  };
}

function padRight(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len);
  return str + " ".repeat(len - str.length);
}

function padLeft(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len);
  return " ".repeat(len - str.length) + str;
}

/**
 * Draws a pure monospaced character-cell Unicode box frame (╭─╮│╰─╯ or ┌─┐│└─┘)
 * with ZERO HTML/CSS rounded rects or shadows.
 */
function drawUnicodeBoxFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  innerRows: number,
  lineH: number,
  fontSize: number,
  borderColor: string,
  style: "round" | "square",
  title?: string,
  titleColor?: string,
): {
  readonly innerX: number;
  readonly innerW: number;
  readonly firstRowY: number;
  readonly nextY: number;
} {
  const tl = style === "round" ? "╭" : "┌";
  const tr = style === "round" ? "╮" : "┐";
  const bl = style === "round" ? "╰" : "└";
  const br = style === "round" ? "╯" : "┘";

  ctx.font = monoFont(fontSize, 400);
  const charW = Math.max(4.5, ctx.measureText("─").width);
  const cols = Math.max(10, Math.floor(w / charW));
  const rightX = x + (cols - 1) * charW;

  ctx.textBaseline = "middle";

  // Top edge
  const topMidY = y + lineH / 2;
  ctx.fillStyle = borderColor;
  if (title && title.length > 0) {
    const prefix = style === "round" ? `${tl}─── ` : `${tl}─ `;
    ctx.fillText(prefix, x, topMidY);
    const prefixW = ctx.measureText(prefix).width;

    ctx.font = monoFont(fontSize, 700);
    ctx.fillStyle = titleColor ?? borderColor;
    const maxTitleW = Math.max(20, (cols - 4) * charW - prefixW);
    const fittedTitle = truncateText(ctx, title, maxTitleW);
    ctx.fillText(fittedTitle, x + prefixW, topMidY);
    const titleW = ctx.measureText(fittedTitle).width;

    ctx.font = monoFont(fontSize, 400);
    ctx.fillStyle = borderColor;
    const afterTitleX = x + prefixW + titleW + charW * 0.6;
    const fillChars = Math.max(0, Math.floor((rightX - afterTitleX) / charW));
    if (fillChars > 0) {
      ctx.fillText("─".repeat(fillChars), afterTitleX, topMidY);
    }
    ctx.fillText(tr, rightX, topMidY);
  } else {
    ctx.fillText(tl + "─".repeat(Math.max(0, cols - 2)) + tr, x, topMidY);
  }

  // Side walls for each inner row
  const firstRowY = y + lineH;
  for (let r = 0; r < innerRows; r += 1) {
    const ry = firstRowY + r * lineH + lineH / 2;
    ctx.fillStyle = borderColor;
    ctx.font = monoFont(fontSize, 400);
    ctx.fillText("│", x, ry);
    ctx.fillText("│", rightX, ry);
  }

  // Bottom edge
  const botY = firstRowY + innerRows * lineH;
  ctx.fillStyle = borderColor;
  ctx.font = monoFont(fontSize, 400);
  ctx.fillText(
    bl + "─".repeat(Math.max(0, cols - 2)) + br,
    x,
    botY + lineH / 2,
  );

  return {
    innerX: x + charW * 1.6,
    innerW: Math.max(20, rightX - x - charW * 2.6),
    firstRowY,
    nextY: botY + lineH,
  };
}

/* ============================================================================
 * 1. macOS Sequoia / Tahoe Desktop Wallpaper + Menu Bar + Camera Notch
 * ========================================================================== */

function drawMacWallpaper(
  ctx: CanvasRenderingContext2D,
  theme: TerminalTheme,
): void {
  const isDark = theme.mode === "dark";

  // Base architectural / atmospheric macOS Sequoia/Tahoe gradient
  const baseGrad = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  if (isDark) {
    baseGrad.addColorStop(0.0, "#0b101d");
    baseGrad.addColorStop(0.32, "#131c32");
    baseGrad.addColorStop(0.68, "#18253a");
    baseGrad.addColorStop(1.0, "#151629");
  } else {
    baseGrad.addColorStop(0.0, "#eee8df");
    baseGrad.addColorStop(0.34, "#e7d8cc");
    baseGrad.addColorStop(0.68, "#d4e0ee");
    baseGrad.addColorStop(1.0, "#cad4e5");
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Atmospheric radial light blooms
  const bloom1 = ctx.createRadialGradient(
    LOGICAL_WIDTH * 0.18,
    LOGICAL_HEIGHT * 0.16,
    20,
    LOGICAL_WIDTH * 0.18,
    LOGICAL_HEIGHT * 0.16,
    LOGICAL_WIDTH * 0.55,
  );
  if (isDark) {
    bloom1.addColorStop(0, hexToRgba(theme.accent, 0.2));
    bloom1.addColorStop(0.55, "rgba(79, 70, 229, 0.10)");
    bloom1.addColorStop(1, "rgba(0, 0, 0, 0)");
  } else {
    bloom1.addColorStop(0, "rgba(255, 248, 236, 0.72)");
    bloom1.addColorStop(0.55, "rgba(247, 219, 198, 0.34)");
    bloom1.addColorStop(1, "rgba(255, 255, 255, 0)");
  }
  ctx.fillStyle = bloom1;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const bloom2 = ctx.createRadialGradient(
    LOGICAL_WIDTH * 0.84,
    LOGICAL_HEIGHT * 0.82,
    20,
    LOGICAL_WIDTH * 0.84,
    LOGICAL_HEIGHT * 0.82,
    LOGICAL_WIDTH * 0.52,
  );
  if (isDark) {
    bloom2.addColorStop(0, "rgba(56, 189, 248, 0.16)");
    bloom2.addColorStop(0.5, hexToRgba(theme.agy, 0.12));
    bloom2.addColorStop(1, "rgba(0, 0, 0, 0)");
  } else {
    bloom2.addColorStop(0, "rgba(186, 214, 245, 0.56)");
    bloom2.addColorStop(0.55, "rgba(209, 206, 238, 0.28)");
    bloom2.addColorStop(1, "rgba(255, 255, 255, 0)");
  }
  ctx.fillStyle = bloom2;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle flowing abstract architectural ribbons (macOS daylight/twilight depth)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT * 0.68);
  ctx.bezierCurveTo(
    LOGICAL_WIDTH * 0.26,
    LOGICAL_HEIGHT * 0.48,
    LOGICAL_WIDTH * 0.56,
    LOGICAL_HEIGHT * 0.86,
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT * 0.56,
  );
  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT);
  ctx.closePath();
  const waveGrad1 = ctx.createLinearGradient(0, LOGICAL_HEIGHT * 0.45, 0, LOGICAL_HEIGHT);
  if (isDark) {
    waveGrad1.addColorStop(0, "rgba(99, 102, 241, 0.13)");
    waveGrad1.addColorStop(1, "rgba(15, 23, 42, 0.24)");
  } else {
    waveGrad1.addColorStop(0, "rgba(255, 255, 255, 0.28)");
    waveGrad1.addColorStop(1, "rgba(148, 163, 184, 0.16)");
  }
  ctx.fillStyle = waveGrad1;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT * 0.28);
  ctx.bezierCurveTo(
    LOGICAL_WIDTH * 0.32,
    LOGICAL_HEIGHT * 0.12,
    LOGICAL_WIDTH * 0.66,
    LOGICAL_HEIGHT * 0.42,
    LOGICAL_WIDTH,
    LOGICAL_HEIGHT * 0.22,
  );
  ctx.lineTo(LOGICAL_WIDTH, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  const waveGrad2 = ctx.createLinearGradient(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT * 0.4);
  if (isDark) {
    waveGrad2.addColorStop(0, "rgba(56, 189, 248, 0.08)");
    waveGrad2.addColorStop(1, "rgba(30, 41, 59, 0.14)");
  } else {
    waveGrad2.addColorStop(0, "rgba(255, 250, 244, 0.34)");
    waveGrad2.addColorStop(1, "rgba(226, 232, 240, 0.12)");
  }
  ctx.fillStyle = waveGrad2;
  ctx.fill();
  ctx.restore();
}

function drawAppleLogoIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.fillStyle = color;
  // Crisp minimalist Apple-style silhouette
  ctx.beginPath();
  ctx.moveTo(cx + 0.2, cy - 2.6);
  ctx.bezierCurveTo(cx + 1.8, cy - 3.6, cx + 4.3, cy - 2.8, cx + 4.5, cy - 0.5);
  ctx.bezierCurveTo(cx + 3.2, cy + 0.1, cx + 3.1, cy + 2.0, cx + 4.4, cy + 2.6);
  ctx.bezierCurveTo(cx + 3.8, cy + 4.3, cx + 2.6, cy + 5.5, cx + 1.5, cy + 5.5);
  ctx.bezierCurveTo(cx + 0.8, cy + 5.5, cx + 0.5, cy + 5.0, cx - 0.1, cy + 5.0);
  ctx.bezierCurveTo(cx - 0.8, cy + 5.0, cx - 1.1, cy + 5.5, cx - 1.8, cy + 5.5);
  ctx.bezierCurveTo(cx - 3.0, cy + 5.5, cx - 4.6, cy + 3.4, cx - 4.6, cy + 0.8);
  ctx.bezierCurveTo(cx - 4.6, cy - 1.8, cx - 2.9, cy - 3.3, cx - 1.4, cy - 3.3);
  ctx.bezierCurveTo(cx - 0.6, cy - 3.3, cx - 0.2, cy - 2.6, cx + 0.2, cy - 2.6);
  ctx.closePath();
  ctx.fill();

  // Stem leaf
  ctx.beginPath();
  ctx.moveTo(cx + 0.2, cy - 3.4);
  ctx.quadraticCurveTo(cx + 0.5, cy - 5.8, cx + 2.5, cy - 6.0);
  ctx.quadraticCurveTo(cx + 2.3, cy - 3.8, cx + 0.2, cy - 3.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawWifiIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = 1.25;
  const radii = [6.2, 4.1, 2.1];
  for (const r of radii) {
    ctx.beginPath();
    ctx.arc(cx, cy + 3.4, r, Math.PI * 1.23, Math.PI * 1.77);
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy + 3.6, 1.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBatteryIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pct: number,
  strokeColor: string,
  fillColor: string,
): void {
  const bw = 20;
  const bh = 10;
  strokeRoundRect(ctx, x, y, bw, bh, 2.5, hexToRgba(strokeColor, 0.74), 1);
  // Terminal nub
  fillRoundRect(
    ctx,
    x + bw + 0.8,
    y + 3,
    1.7,
    4,
    0.85,
    hexToRgba(strokeColor, 0.74),
  );
  // Inner charge bar
  const innerW = (bw - 4) * clamp(pct / 100, 0, 1);
  fillRoundRect(ctx, x + 2, y + 2, innerW, bh - 4, 1.3, fillColor);
}

function drawMacMenuBarAndNotch(
  ctx: CanvasRenderingContext2D,
  theme: TerminalTheme,
  menubarOpen: boolean,
  frontApp: string,
  usageBars?: readonly MenubarUsageBar[],
  poolBadge?: string,
): number {
  const isDark = theme.mode === "dark";

  // Translucent macOS menu bar (26px logical height)
  const barGrad = ctx.createLinearGradient(0, 0, 0, MENU_BAR_H);
  if (isDark) {
    barGrad.addColorStop(0, "rgba(18, 22, 32, 0.78)");
    barGrad.addColorStop(1, "rgba(14, 17, 25, 0.68)");
  } else {
    barGrad.addColorStop(0, "rgba(255, 255, 255, 0.72)");
    barGrad.addColorStop(1, "rgba(246, 248, 252, 0.58)");
  }
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, MENU_BAR_H);

  // Subtle bottom hairline
  ctx.fillStyle = isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(15, 23, 42, 0.08)";
  ctx.fillRect(0, MENU_BAR_H - 0.5, LOGICAL_WIDTH, 0.5);

  const textColor = isDark
    ? "rgba(244, 247, 252, 0.92)"
    : "rgba(15, 23, 42, 0.88)";
  const midY = MENU_BAR_H / 2 + 0.5;

  // Left-side menus follow the frontmost Mac application.
  drawAppleLogoIcon(ctx, 18, midY - 0.5, textColor);

  const menuItems: readonly { readonly label: string; readonly bold?: boolean }[] = [
    { label: frontApp, bold: true },
    { label: "File" },
    { label: "Edit" },
    { label: "View" },
    { label: "Window" },
    { label: "Help" },
  ];

  let mx = 34;
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  for (const item of menuItems) {
    ctx.font = monoFont(11, item.bold ? 700 : 500);
    ctx.fillText(item.label, mx, midY);
    mx += ctx.measureText(item.label).width + 15;
  }

  // Center: hardware-black MacBook Pro camera notch (126x26px, bottom corners 9px)
  const notchX = (LOGICAL_WIDTH - NOTCH_W) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(notchX, 0);
  ctx.lineTo(notchX + NOTCH_W, 0);
  ctx.lineTo(notchX + NOTCH_W, NOTCH_H - NOTCH_R);
  ctx.arcTo(
    notchX + NOTCH_W,
    NOTCH_H,
    notchX + NOTCH_W - NOTCH_R,
    NOTCH_H,
    NOTCH_R,
  );
  ctx.lineTo(notchX + NOTCH_R, NOTCH_H);
  ctx.arcTo(notchX, NOTCH_H, notchX, NOTCH_H - NOTCH_R, NOTCH_R);
  ctx.closePath();
  ctx.fillStyle = "#050608";
  ctx.fill();

  // Subtle FaceTime camera lens inside notch
  const camX = LOGICAL_WIDTH / 2;
  const camY = 12.5;
  ctx.beginPath();
  ctx.arc(camX, camY, 3.0, 0, Math.PI * 2);
  ctx.fillStyle = "#121620";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(camX, camY, 1.7, 0, Math.PI * 2);
  ctx.fillStyle = "#0b1a30";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(camX - 0.55, camY - 0.55, 0.5, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(130, 185, 255, 0.48)";
  ctx.fill();
  ctx.restore();

  // Right: Wi-Fi + Battery 87% + Clock (padded generously from rounded bezel corner)
  const hasUsageBars = Boolean(usageBars && usageBars.length > 0);
  const timeText = hasUsageBars ? "4:37 PM" : "Fri Dec 4  4:37 PM";
  ctx.font = monoFont(10.5, 500);
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  const timeW = ctx.measureText(timeText).width;
  const timeX = LOGICAL_WIDTH - timeW - 24;
  ctx.fillText(timeText, timeX, midY);

  // Battery icon + 87%
  const batX = timeX - 31;
  drawBatteryIcon(
    ctx,
    batX,
    midY - 5,
    87,
    textColor,
    isDark ? "#e2e8f0" : "#1e293b",
  );
  const pctText = "87%";
  ctx.font = monoFont(10, 500);
  const pctW = ctx.measureText(pctText).width;
  const pctX = batX - pctW - 5;
  ctx.fillStyle = isDark ? "rgba(244, 247, 252, 0.82)" : "rgba(15, 23, 42, 0.78)";
  ctx.fillText(pctText, pctX, midY);

  // Wi-Fi icon
  const wifiX = pctX - 17;
  drawWifiIcon(ctx, wifiX, midY - 0.5, textColor);

  // Vapor menubar tray icon (highlighted when the Vapor menubar popover is open)
  const vaporPillW = 30;
  const vaporPillH = 18;
  const vaporPillX = wifiX - vaporPillW - 12;
  const vaporPillY = (MENU_BAR_H - vaporPillH) / 2;
  if (menubarOpen) {
    fillRoundRect(
      ctx,
      vaporPillX,
      vaporPillY,
      vaporPillW,
      vaporPillH,
      5,
      isDark ? "rgba(255, 255, 255, 0.18)" : "rgba(15, 23, 42, 0.14)",
    );
  }
  ctx.font = monoFont(11.5, 700);
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  ctx.fillText("◈", vaporPillX + 6, midY);
  drawStatusDot(ctx, vaporPillX + 22, midY, 2.3, "#34d399", false);

  // Live-draining subscription quota bars packed between the camera notch and Vapor tray icon
  if (hasUsageBars && usageBars) {
    const notchRightX = (LOGICAL_WIDTH + NOTCH_W) / 2 + 10;
    let rightEdge = vaporPillX - 8;

    if (poolBadge) {
      ctx.font = monoFont(9, 700);
      const badgeW = ctx.measureText(poolBadge).width + 10;
      const badgeX = rightEdge - badgeW;
      if (badgeX > notchRightX + 24) {
        fillRoundRect(
          ctx,
          badgeX,
          midY - 7,
          badgeW,
          14,
          4,
          isDark ? "rgba(246, 196, 106, 0.18)" : "rgba(217, 119, 6, 0.14)",
        );
        strokeRoundRect(
          ctx,
          badgeX,
          midY - 7,
          badgeW,
          14,
          4,
          isDark ? "rgba(246, 196, 106, 0.45)" : "rgba(217, 119, 6, 0.35)",
          0.75,
        );
        ctx.fillStyle = isDark ? "#fcd34d" : "#b45309";
        ctx.fillText(poolBadge, badgeX + 5, midY + 0.5);
        rightEdge = badgeX - 6;
      }
    }

    const availW = Math.max(0, rightEdge - notchRightX);
    const barGap = 4;
    const barW = Math.min(18, Math.max(10, Math.floor((availW - barGap * (usageBars.length - 1)) / Math.max(1, usageBars.length))));
    const barH = 10;
    const barY = midY - barH / 2;
    const maxVisible = Math.max(1, Math.floor((availW + barGap) / (barW + barGap)));
    const visibleCount = Math.min(usageBars.length, maxVisible);
    const totalBarsW = visibleCount * barW + (visibleCount - 1) * barGap;
    let bx = rightEdge - totalBarsW;

    for (let i = 0; i < visibleCount; i += 1) {
      const bar = usageBars[i];
      if (!bar) continue;
      const pct = clamp(bar.remainingPct / 100, 0, 1);
      const baseColor = providerColor(bar.provider, theme);
      const fillColor = bar.rotating
        ? "#fde68a"
        : pct < 0.18
          ? theme.err
          : pct < 0.38
            ? theme.warn
            : baseColor;

      // Track
      fillRoundRect(
        ctx,
        bx,
        barY,
        barW,
        barH,
        2.5,
        isDark ? "rgba(255, 255, 255, 0.11)" : "rgba(15, 23, 42, 0.12)",
      );
      // Remaining quota fill (drains right-to-left)
      const innerW = Math.max(pct > 0.01 ? 1.5 : 0, (barW - 2) * pct);
      if (innerW > 0) {
        fillRoundRect(ctx, bx + 1, barY + 1, innerW, barH - 2, 1.8, fillColor);
      }
      strokeRoundRect(
        ctx,
        bx,
        barY,
        barW,
        barH,
        2.5,
        bar.rotating
          ? "rgba(253, 230, 138, 0.85)"
          : hexToRgba(baseColor, isDark ? 0.55 : 0.45),
        0.75,
      );
      bx += barW + barGap;
    }
  }

  return vaporPillX + vaporPillW / 2;
}

function drawProviderBadgeIcon(
  ctx: CanvasRenderingContext2D,
  provider: "claude" | "codex" | "agy",
  cx: number,
  cy: number,
): void {
  ctx.save();
  if (provider === "claude") {
    // Warm coral-terracotta Claude crab/bot glyph
    fillRoundRect(ctx, cx - 5, cy - 3.5, 10, 6.5, 1.5, "#d97757");
    ctx.fillStyle = "#16171a";
    ctx.fillRect(cx - 2.6, cy - 1.5, 1.5, 1.8);
    ctx.fillRect(cx + 1.1, cy - 1.5, 1.5, 1.8);
    ctx.fillStyle = "#d97757";
    ctx.fillRect(cx - 3.6, cy + 3, 1.4, 1.6);
    ctx.fillRect(cx + 2.2, cy + 3, 1.4, 1.6);
  } else if (provider === "codex") {
    // Sky-blue Codex emblem
    ctx.beginPath();
    ctx.arc(cx, cy, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = "#60a5fa";
    ctx.fill();
    ctx.fillStyle = "#121316";
    ctx.fillRect(cx - 2.1, cy - 1.2, 1.5, 1.5);
    ctx.fillRect(cx + 0.6, cy - 1.2, 1.5, 1.5);
  } else {
    // Violet Antigravity chevron
    ctx.strokeStyle = "#a78bfa";
    ctx.lineWidth = 2.0;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - 4.2, cy + 3.4);
    ctx.lineTo(cx, cy - 3.8);
    ctx.lineTo(cx + 4.2, cy + 3.4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVaporMenubarPopover(
  ctx: CanvasRenderingContext2D,
  menubar: VaporMenubarState,
  trayAnchorX: number,
): void {
  const openProgress = menubar.openProgress;
  const hasOpenAnim = openProgress !== undefined && openProgress < 0.999;
  if (hasOpenAnim && openProgress <= 0.001) return;

  const popW = 342;
  const popX = clamp(Math.round(trayAnchorX - popW * 0.72), 16, LOGICAL_WIDTH - popW - 14);
  const popY = MENU_BAR_H + 6;
  if (hasOpenAnim) {
    const p = clamp(openProgress, 0, 1);
    const s = 0.94 + 0.06 * p;
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(trayAnchorX, popY);
    ctx.scale(s, s);
    ctx.translate(-trayAnchorX, -popY);
  }
  const radius = 12;
  const padX = 12;
  const innerX = popX + padX;
  const innerW = popW - padX * 2;
  const hasDraft = menubar.promptDraft.length > 0;
  const displayPrompt = hasDraft ? menubar.promptDraft : menubar.promptPlaceholder;
  const promptFont = monoFont(10.5, 500);
  ctx.font = promptFont;
  const promptLines = wrapPrompt(displayPrompt, innerW - 36, (line) => measureMonoText(ctx, line));
  const visibleLines = promptLines.slice(-6);
  const lineHeight = 15;
  const growth = (visibleLines.length - 1) * lineHeight;
  const composerH = 34 + growth;
  const popH = 448 + growth;

  // Lightweight layered drop shadow (avoids costly 2D shadowBlur on 1920x1160 uploads)
  fillRoundRect(ctx, popX - 3, popY + 6, popW + 6, popH + 6, radius + 3, "rgba(0, 0, 0, 0.24)");
  fillRoundRect(ctx, popX - 1, popY + 3, popW + 2, popH + 3, radius + 1, "rgba(0, 0, 0, 0.42)");
  fillRoundRect(ctx, popX, popY, popW, popH, radius, "#121316");

  // Clip interior
  ctx.save();
  roundRectPath(ctx, popX, popY, popW, popH, radius);
  ctx.clip();

  // Base surface
  ctx.fillStyle = "#121316";
  ctx.fillRect(popX, popY, popW, popH);

  let y = popY + 12;

  // 1. Composer input box
  fillRoundRect(ctx, innerX, y, innerW, composerH, 8, "#17181c");
  strokeRoundRect(
    ctx,
    innerX + 0.5,
    y + 0.5,
    innerW - 1,
    composerH - 1,
    7.5,
    menubar.promptDraft.length > 0
      ? "rgba(255, 255, 255, 0.22)"
      : "rgba(255, 255, 255, 0.11)",
    1,
  );
  ctx.textBaseline = "middle";
  ctx.font = monoFont(11, 600);
  ctx.fillStyle = menubar.promptDraft.length > 0 ? "#d97757" : "rgba(255, 255, 255, 0.36)";
  ctx.fillText(promptLines.length > visibleLines.length ? "↑" : ">", innerX + 10, y + 17);

  ctx.font = promptFont;
  ctx.fillStyle = hasDraft ? "#f3f4f6" : "rgba(255, 255, 255, 0.36)";
  visibleLines.forEach((line, index) => {
    ctx.fillText(line, innerX + 23, y + 17 + index * lineHeight);
  });

  if (menubar.cursorVisible) {
    const lastLine = hasDraft ? visibleLines.at(-1) ?? "" : "";
    const cursorX = innerX + 23 + measureMonoText(ctx, lastLine) + 1.5;
    ctx.fillStyle = "#f3f4f6";
    ctx.fillRect(cursorX, y + 10 + growth, 1.5, 14);
  }
  y += composerH + 8;

  // 2. Repo pill + Provider pill + Send button
  const pillH = 24;
  // Repo pill
  ctx.font = monoFont(10, 500);
  const repoLabel = `${menubar.repo} ▾`;
  const repoW = Math.max(58, ctx.measureText(repoLabel).width + 24);
  fillRoundRect(ctx, innerX, y, repoW, pillH, 6, "#1a1b20");
  strokeRoundRect(ctx, innerX + 0.5, y + 0.5, repoW - 1, pillH - 1, 5.5, "rgba(255,255,255,0.12)", 1);
  drawStatusDot(ctx, innerX + 10, y + pillH / 2, 2.5, "#34d399", false);
  ctx.fillStyle = "#e5e7eb";
  ctx.fillText(repoLabel, innerX + 17, y + pillH / 2);

  // Provider pill
  const providerName =
    menubar.provider === "claude"
      ? "Claude ▾"
      : menubar.provider === "codex"
        ? "Codex ▾"
        : "Agy ▾";
  const provX = innerX + repoW + 6;
  const provW = Math.max(80, ctx.measureText(providerName).width + 28);
  fillRoundRect(ctx, provX, y, provW, pillH, 6, "#1a1b20");
  strokeRoundRect(ctx, provX + 0.5, y + 0.5, provW - 1, pillH - 1, 5.5, "rgba(255,255,255,0.12)", 1);
  drawProviderBadgeIcon(ctx, menubar.provider, provX + 12, y + pillH / 2);
  ctx.fillStyle = "#e5e7eb";
  ctx.fillText(providerName, provX + 22, y + pillH / 2);

  // Send button [ ↑ ] on the right
  const sendSize = 24;
  const sendX = innerX + innerW - sendSize;
  const sendActive = hasDraft || menubar.sendPressed;
  fillRoundRect(
    ctx,
    sendX,
    y,
    sendSize,
    sendSize,
    6,
    menubar.sendPressed ? "#d97757" : sendActive ? "#f3f4f6" : "#1d1e24",
  );
  ctx.font = monoFont(11.5, 700);
  ctx.fillStyle = menubar.sendPressed
    ? "#121316"
    : sendActive
      ? "#121316"
      : "rgba(255,255,255,0.34)";
  ctx.fillText("↑", sendX + 8.5, y + sendSize / 2 + 0.5);
  y += pillH + 13;

  // 3. NEEDS YOU alert card
  if (menubar.needsYou) {
    drawStatusDot(ctx, innerX + 3, y + 4, 2.3, "#eab308", false);
    ctx.font = monoFont(8.5, 700);
    ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
    ctx.fillText("NEEDS YOU", innerX + 10, y + 4.5);
    y += 13;

    const alertH = 38;
    fillRoundRect(ctx, innerX, y, innerW, alertH, 7, "rgba(234, 179, 8, 0.11)");
    strokeRoundRect(
      ctx,
      innerX + 0.5,
      y + 0.5,
      innerW - 1,
      alertH - 1,
      6.5,
      "rgba(234, 179, 8, 0.36)",
      1,
    );
    // Amber left accent bar
    fillRoundRect(ctx, innerX, y + 3, 2.5, alertH - 6, 1.2, "#eab308");
    ctx.font = monoFont(10.5, 600);
    ctx.fillStyle = "#eab308";
    ctx.fillText("⚠", innerX + 8, y + 13);
    ctx.fillStyle = "#f9fafb";
    ctx.fillText(truncateText(ctx, menubar.needsYou.slug, innerW - 64), innerX + 22, y + 13);
    ctx.font = monoFont(9, 500);
    ctx.fillStyle = "#eab308";
    const ageW = ctx.measureText(menubar.needsYou.age).width;
    ctx.fillText(menubar.needsYou.age, innerX + innerW - ageW - 8, y + 13);

    ctx.font = monoFont(8.8, 400);
    ctx.fillStyle = "rgba(229, 231, 235, 0.72)";
    ctx.fillText(
      truncateText(ctx, menubar.needsYou.detail, innerW - 30),
      innerX + 22,
      y + 27,
    );
    y += alertH + 12;
  }

  // 4. WORKING · N list
  ctx.font = monoFont(8.5, 700);
  ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
  ctx.fillText(`WORKING · ${menubar.working.length}`, innerX, y + 4);
  y += 14;

  for (const task of menubar.working) {
    const rowH = 33;
    if (task.justArrived) {
      fillRoundRect(ctx, innerX - 4, y - 2, innerW + 8, rowH, 6, "rgba(96, 165, 250, 0.12)");
    }
    drawStatusDot(ctx, innerX + 4, y + 9, 2.6, "#3b82f6", Boolean(task.justArrived));
    ctx.font = monoFont(10.5, 600);
    ctx.fillStyle = "#f3f4f6";
    ctx.fillText(truncateText(ctx, task.slug, innerW - 56), innerX + 16, y + 9);

    ctx.font = monoFont(9, 400);
    ctx.fillStyle = task.justArrived ? "#93c5fd" : "rgba(255, 255, 255, 0.44)";
    const taskAgeW = ctx.measureText(task.age).width;
    ctx.fillText(task.age, innerX + innerW - taskAgeW, y + 9);

    drawProviderBadgeIcon(ctx, task.provider, innerX + 21, y + 23);
    ctx.font = monoFont(9, 400);
    ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
    ctx.fillText(`${task.repo} · ${task.model}`, innerX + 30, y + 23);
    y += rowH + 3;
  }

  // Divider
  y += 4;
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fillRect(innerX, y, innerW, 1);
  y += 11;

  // 5. ACCOUNTS section
  ctx.font = monoFont(8.5, 700);
  ctx.fillStyle = "rgba(255, 255, 255, 0.48)";
  ctx.fillText("ACCOUNTS", innerX, y + 4);
  const syncText = `${menubar.readyCount} ready · synced ${menubar.syncedAgo}`;
  ctx.font = monoFont(8.5, 400);
  const syncW = ctx.measureText(syncText).width;
  ctx.fillText(syncText, innerX + innerW - syncW, y + 4);
  y += 16;

  for (const acc of menubar.accounts) {
    const rowY = y + 9;
    drawProviderBadgeIcon(ctx, acc.provider, innerX + 6, rowY);
    ctx.font = monoFont(10, 600);
    ctx.fillStyle = "#f3f4f6";
    ctx.fillText(acc.name, innerX + 18, rowY);
    const nameW = ctx.measureText(acc.name).width;
    drawStatusDot(
      ctx,
      innerX + 24 + nameW,
      rowY,
      2.3,
      acc.statusTone === "ok" ? "#34d399" : "#eab308",
      false,
    );
    if (acc.activeLabel) {
      ctx.font = monoFont(8.5, 400);
      ctx.fillStyle = "rgba(255, 255, 255, 0.46)";
      ctx.fillText(acc.activeLabel, innerX + 31 + nameW, rowY);
    }

    if (acc.claimReset) {
      const btnW = 78;
      const btnH = 18;
      const btnX = innerX + innerW - btnW - 14;
      fillRoundRect(ctx, btnX, rowY - btnH / 2, btnW, btnH, 5, "rgba(217, 119, 87, 0.14)");
      strokeRoundRect(ctx, btnX + 0.5, rowY - btnH / 2 + 0.5, btnW - 1, btnH - 1, 4.5, "rgba(217, 119, 87, 0.72)", 1);
      ctx.font = monoFont(8.5, 600);
      ctx.fillStyle = "#f59e7a";
      ctx.fillText("Claim Reset", btnX + 10, rowY + 0.5);
    } else if (acc.used5hPct !== undefined) {
      const rightEdge = innerX + innerW - 16;
      const has7d = acc.used7dPct !== undefined;
      if (has7d) {
        const pct7d = `${acc.used7dPct}%`;
        ctx.font = monoFont(8.5, 500);
        ctx.fillStyle = "#e5e7eb";
        ctx.fillText(pct7d, rightEdge - 22, rowY);
        const bar7X = rightEdge - 48;
        fillRoundRect(ctx, bar7X, rowY - 2, 22, 3.5, 1.5, "rgba(255,255,255,0.14)");
        fillRoundRect(
          ctx,
          bar7X,
          rowY - 2,
          22 * clamp((acc.used7dPct ?? 0) / 100, 0, 1),
          3.5,
          1.5,
          "#34d399",
        );
        ctx.fillStyle = "rgba(255,255,255,0.44)";
        ctx.fillText("7d", bar7X - 15, rowY);
      }

      const base5X = has7d ? rightEdge - 92 : rightEdge - 24;
      ctx.font = monoFont(8.5, 500);
      ctx.fillStyle = acc.used5hWarn ? "#f87171" : "#e5e7eb";
      ctx.fillText(acc.used5hWarn ?? `${acc.used5hPct}%`, base5X, rowY);
      const bar5X = base5X - 27;
      fillRoundRect(ctx, bar5X, rowY - 2, 22, 3.5, 1.5, "rgba(255,255,255,0.14)");
      fillRoundRect(
        ctx,
        bar5X,
        rowY - 2,
        22 * clamp(acc.used5hPct / 100, 0, 1),
        3.5,
        1.5,
        acc.used5hWarn ? "#ef4444" : "#34d399",
      );
      ctx.fillStyle = "rgba(255,255,255,0.44)";
      ctx.fillText("5h", bar5X - 15, rowY);
    }

    ctx.font = monoFont(9.5, 600);
    ctx.fillStyle = "rgba(255,255,255,0.36)";
    ctx.fillText("…", innerX + innerW - 8, rowY - 1);
    y += 23;
  }

  // 6. Bottom bar (anchored to bottom of popover with opaque fill)
  const footerH = 30;
  const footerY = popY + popH - footerH;
  ctx.fillStyle = "#121316";
  ctx.fillRect(popX, footerY, popW, footerH);
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fillRect(popX, footerY, popW, 1);
  const fMidY = footerY + footerH / 2 + 0.5;

  fillRoundRect(ctx, innerX, footerY + 5, 58, 20, 5, "rgba(255, 255, 255, 0.11)");
  ctx.font = monoFont(9, 600);
  ctx.fillStyle = "#f3f4f6";
  ctx.fillText("Home", innerX + 7, fMidY);
  drawStatusDot(ctx, innerX + 39, fMidY, 2.2, "#34d399", false);
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.fillText(String(menubar.homeBadgeCount), innerX + 45, fMidY);

  ctx.font = monoFont(9, 400);
  ctx.fillStyle = "rgba(255, 255, 255, 0.54)";
  ctx.fillText("Activity", innerX + 66, fMidY);

  const openLabel = "Open VaporBrowser";
  ctx.font = monoFont(9, 600);
  ctx.fillStyle = "#e5e7eb";
  const openW = ctx.measureText(openLabel).width;
  ctx.fillText(openLabel, innerX + innerW - openW - 18, fMidY);
  drawStatusDot(ctx, innerX + innerW - 7, fMidY, 2.4, "#34d399", false);

  ctx.restore();

  // Crisp popover rim
  strokeRoundRect(
    ctx,
    popX + 0.5,
    popY + 0.5,
    popW - 1,
    popH - 1,
    radius - 0.5,
    "rgba(255, 255, 255, 0.14)",
    1,
  );
  if (hasOpenAnim) {
    ctx.restore();
  }
}

function coastalMacNotificationX(stepStart: number, stepEnd: number, timeMs: number): number {
  const inStart = stepStart + 60;
  if (timeMs <= inStart) return 965;
  if (timeMs < inStart + 280) {
    const u = clamp((timeMs - inStart) / 280, 0, 1);
    const raw = 1 - Math.exp(-6.2 * u) * Math.cos(5.0 * u);
    const endRaw = 1 - Math.exp(-6.2) * Math.cos(5.0);
    const spring = raw + (1 - endRaw) * u;
    return 965 + (609 - 965) * spring;
  }
  const outStart = stepEnd - 280;
  if (timeMs > outStart) {
    const u = clamp((timeMs - outStart) / 280, 0, 1);
    return 609 + (965 - 609) * (u * u * u);
  }
  return 609;
}

/* ============================================================================
 * 2. Real macOS Rex Unified Titlebar (No Open Sidebar by Default)
 * ========================================================================== */

function drawTrafficLights(
  ctx: CanvasRenderingContext2D,
  startX: number,
  cy: number,
  active: boolean,
): void {
  const lights: readonly { readonly fill: string; readonly rim: string }[] = [
    { fill: "#ff5f57", rim: "#d93d37" },
    { fill: "#febc2e", rim: "#d49419" },
    { fill: "#28c840", rim: "#179f28" },
  ];
  for (let i = 0; i < lights.length; i += 1) {
    const light = lights[i];
    if (!light) continue;
    // 12px circles (r = 6) with 8px spacing => 20px center-to-center
    const cx = startX + i * 20;
    const r = 6;

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = active ? light.fill : "#808184";
    ctx.fill();

    // Subtle 0.5px inner rim
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.25, 0, Math.PI * 2);
    ctx.strokeStyle = active ? hexToRgba(light.rim, 0.68) : "#67686b";
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
}

function drawSidebarToggleIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  strokeRoundRect(ctx, x, y, 13.5, 10.5, 2.2, color, 1.05);
  ctx.fillStyle = color;
  ctx.fillRect(x + 4.3, y + 0.6, 1.05, 9.3);
}

function drawStackedWindowIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.05;
  strokeRoundRect(ctx, x, y + 2.2, 6.4, 6.4, 1.2, color, 1.05);
  ctx.beginPath();
  ctx.moveTo(x + 2.2, y + 2.2);
  ctx.lineTo(x + 2.2, y + 1.2);
  ctx.arcTo(x + 2.2, y, x + 3.4, y, 1.1);
  ctx.lineTo(x + 7.6, y);
  ctx.arcTo(x + 8.8, y, x + 8.8, y + 1.2, 1.1);
  ctx.lineTo(x + 8.8, y + 5.4);
  ctx.arcTo(x + 8.8, y + 6.6, x + 7.6, y + 6.6, 1.1);
  ctx.lineTo(x + 6.4, y + 6.6);
  ctx.stroke();
  ctx.restore();
}

function drawTitlebarRightIcons(
  ctx: CanvasRenderingContext2D,
  rightEdgeX: number,
  midY: number,
  color: string,
): number {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";

  // 3. '+' new tab icon (rightmost)
  const plusCx = rightEdgeX - 10;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(plusCx, midY - 4);
  ctx.lineTo(plusCx, midY + 4);
  ctx.moveTo(plusCx - 4, midY);
  ctx.lineTo(plusCx + 4, midY);
  ctx.stroke();

  // 2. '⌘' command palette icon
  const cmdCx = plusCx - 24;
  ctx.font = monoFont(11.5, 500);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("⌘", cmdCx, midY + 0.5);
  ctx.textAlign = "left";

  // 1. Search magnifying glass
  const searchCx = cmdCx - 24;
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.arc(searchCx - 1, midY - 1, 3.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(searchCx + 1.5, midY + 1.5);
  ctx.lineTo(searchCx + 4.1, midY + 4.1);
  ctx.stroke();

  ctx.restore();
  return searchCx - 12;
}

function drawRexTitlebar(
  ctx: CanvasRenderingContext2D,
  win: Rect,
  scene: EvaluatedScene,
  theme: TerminalTheme,
  active: boolean,
): void {
  const isDark = theme.mode === "dark";
  const divCol = dividerColor(theme);

  // Clean flat titlebar background matching real macOS Rex
  ctx.fillStyle = theme.chromeBg;
  ctx.fillRect(win.x, win.y, win.w, TITLEBAR_H);

  // Crisp 1px bottom hairline
  ctx.fillStyle = divCol;
  ctx.fillRect(win.x, win.y + TITLEBAR_H - 1, win.w, 1);

  const midY = win.y + TITLEBAR_H / 2;

  // Left: traffic lights + collapsed sidebar toggle icon
  drawTrafficLights(ctx, win.x + 18, midY, active);

  const iconColor = hexToRgba(theme.muted, 0.88);
  const toggleX = win.x + 76;
  drawSidebarToggleIcon(ctx, toggleX, midY - 5.25, iconColor);

  // Far right: 3 minimal monochrome icons (search, ⌘, +)
  const rightIconsLeftX = drawTitlebarRightIcons(
    ctx,
    win.x + win.w - 10,
    midY,
    iconColor,
  );

  // Tabs directly in titlebar: rounded pill active tab + calm inactive tabs
  const tabs = scene.tabs;
  if (tabs.length > 0) {
    let tx = toggleX + 24;
    const maxTabsRight = rightIconsLeftX - 8;
    const tabH = 26;
    const tabY = win.y + (TITLEBAR_H - tabH) / 2;
    const gap = 5;

    for (let i = 0; i < tabs.length; i += 1) {
      const tab = tabs[i];
      if (!tab) continue;
      const isActive = tab.active === true;
      const label = formatTabLabel(tab);

      ctx.font = monoFont(11, isActive ? 600 : 500);
      const rawTextW = ctx.measureText(label).width;
      const desiredW = isActive
        ? Math.min(200, Math.max(96, rawTextW + 52))
        : Math.min(160, Math.max(72, rawTextW + 24));

      if (tx + 54 > maxTabsRight) break;
      const tabW = Math.min(desiredW, maxTabsRight - tx);

      if (isActive) {
        fillRoundRect(
          ctx,
          tx,
          tabY,
          tabW,
          tabH,
          10,
          isDark ? "#232630" : "#ffffff",
        );
        strokeRoundRect(
          ctx,
          tx + 0.5,
          tabY + 0.5,
          tabW - 1,
          tabH - 1,
          10,
          isDark ? "rgba(255, 255, 255, 0.10)" : "rgba(15, 23, 42, 0.10)",
          1,
        );

        // Tiny stacked-window icon on left
        drawStackedWindowIcon(
          ctx,
          tx + 10,
          tabY + (tabH - 8.8) / 2,
          hexToRgba(theme.fg, 0.88),
        );

        // Subtle '...' status indicator on right of active tab
        const dotsText = "···";
        ctx.font = monoFont(10.5, 600);
        const dotsW = ctx.measureText(dotsText).width;
        const dotsColor =
          tab.osc7501 === "blocked"
            ? theme.warn
            : tab.osc7501 === "error"
              ? theme.err
              : theme.muted;
        ctx.fillStyle = dotsColor;
        ctx.textBaseline = "middle";
        ctx.fillText(dotsText, tx + tabW - dotsW - 9, tabY + tabH / 2 + 0.5);

        // Active tab label
        ctx.font = monoFont(11, 600);
        ctx.fillStyle = theme.fg;
        ctx.fillText(
          truncateText(ctx, label, tabW - 34 - dotsW),
          tx + 24,
          tabY + tabH / 2 + 0.5,
        );
      } else {
        // Calm inactive tab
        ctx.font = monoFont(11, 500);
        ctx.fillStyle = theme.muted;
        ctx.textBaseline = "middle";
        ctx.fillText(
          truncateText(ctx, label, tabW - 18),
          tx + 10,
          tabY + tabH / 2 + 0.5,
        );
      }

      tx += tabW + gap;
    }
  }
}

function drawWindowRim(
  ctx: CanvasRenderingContext2D,
  win: Rect,
  theme: TerminalTheme,
): void {
  const isDark = theme.mode === "dark";
  strokeRoundRect(
    ctx,
    win.x + 0.5,
    win.y + 0.5,
    win.w - 1,
    win.h - 1,
    WIN_RADIUS,
    isDark ? "rgba(255, 255, 255, 0.13)" : "rgba(15, 23, 42, 0.14)",
    1,
  );
}

/* ============================================================================
 * 3. Real Rex Split Panes — 1px Hairline Dividers & 30px Ultra-Minimal Headers
 * ========================================================================== */

function computePaneRects(scene: EvaluatedScene, content: Rect): Rect[] {
  const divider = 1;
  const count = scene.panes.length;
  if (count === 0) return [];

  if (scene.layout === "single" || count === 1) {
    return [content];
  }

  if (scene.layout === "split-v" || count === 2) {
    const cols = Math.max(2, count);
    const colW = Math.floor((content.w - divider * (cols - 1)) / cols);
    const rects: Rect[] = [];
    for (let i = 0; i < count; i += 1) {
      const isLast = i === count - 1;
      const x = content.x + i * (colW + divider);
      const w = isLast ? content.x + content.w - x : colW;
      rects.push({ x, y: content.y, w, h: content.h });
    }
    return rects;
  }

  if (scene.layout === "grid-2x2" && count >= 4) {
    const leftW = Math.floor((content.w - divider) * 0.5);
    const rightW = content.w - divider - leftW;
    const rightX = content.x + leftW + divider;
    const topH = Math.floor((content.h - divider) * 0.5);
    const botH = content.h - divider - topH;
    const botY = content.y + topH + divider;
    return [
      { x: content.x, y: content.y, w: leftW, h: topH },
      { x: rightX, y: content.y, w: rightW, h: topH },
      { x: content.x, y: botY, w: leftW, h: botH },
      { x: rightX, y: botY, w: rightW, h: botH },
    ];
  }

  // split-3: primary left pane (~54%) + stacked top-right & bottom-right panes
  const leftW = Math.floor((content.w - divider) * 0.54);
  const rightW = content.w - divider - leftW;
  const rightX = content.x + leftW + divider;
  const topH = Math.floor((content.h - divider) * 0.5);
  const botH = content.h - divider - topH;

  const rects: Rect[] = [
    { x: content.x, y: content.y, w: leftW, h: content.h },
    { x: rightX, y: content.y, w: rightW, h: topH },
    { x: rightX, y: content.y + topH + divider, w: rightW, h: botH },
  ];

  return rects.slice(0, count);
}

function drawFocusedPaneActions(
  ctx: CanvasRenderingContext2D,
  rightEdgeX: number,
  midY: number,
  color: string,
): number {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.05;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const step = 19;
  // 4. close (×)
  const closeCx = rightEdgeX - 8;
  ctx.beginPath();
  ctx.moveTo(closeCx - 2.8, midY - 2.8);
  ctx.lineTo(closeCx + 2.8, midY + 2.8);
  ctx.moveTo(closeCx + 2.8, midY - 2.8);
  ctx.lineTo(closeCx - 2.8, midY + 2.8);
  ctx.stroke();

  // 3. expand (diagonal arrows)
  const expCx = closeCx - step;
  ctx.beginPath();
  ctx.moveTo(expCx + 0.8, midY - 3.3);
  ctx.lineTo(expCx + 3.3, midY - 3.3);
  ctx.lineTo(expCx + 3.3, midY - 0.8);
  ctx.moveTo(expCx - 0.8, midY + 3.3);
  ctx.lineTo(expCx - 3.3, midY + 3.3);
  ctx.lineTo(expCx - 3.3, midY + 0.8);
  ctx.moveTo(expCx + 3.1, midY - 3.1);
  ctx.lineTo(expCx + 0.6, midY - 0.6);
  ctx.moveTo(expCx - 3.1, midY + 3.1);
  ctx.lineTo(expCx - 0.6, midY + 0.6);
  ctx.stroke();

  // 2. split-v (horizontal divider)
  const svCx = expCx - step;
  strokeRoundRect(ctx, svCx - 4.4, midY - 3.8, 8.8, 7.6, 1.5, color, 1);
  ctx.beginPath();
  ctx.moveTo(svCx - 4.2, midY);
  ctx.lineTo(svCx + 4.2, midY);
  ctx.stroke();

  // 1. split-h (vertical divider)
  const shCx = svCx - step;
  strokeRoundRect(ctx, shCx - 4.4, midY - 3.8, 8.8, 7.6, 1.5, color, 1);
  ctx.beginPath();
  ctx.moveTo(shCx, midY - 3.6);
  ctx.lineTo(shCx, midY + 3.6);
  ctx.stroke();

  ctx.restore();
  return shCx - 10;
}

function drawPaneHeader(
  ctx: CanvasRenderingContext2D,
  pane: RexPane,
  rect: Rect,
  theme: TerminalTheme,
): number {
  const headerH = 30;
  const divCol = dividerColor(theme);

  ctx.fillStyle = theme.bg;
  ctx.fillRect(rect.x, rect.y, rect.w, headerH);

  // Subtle 1px bottom hairline
  ctx.fillStyle = divCol;
  ctx.fillRect(rect.x, rect.y + headerH - 1, rect.w, 1);

  const midY = rect.y + headerH / 2;

  // Right: 4 tiny monochrome pane icons ONLY on the focused pane
  let rightLimit = rect.x + rect.w - 10;
  if (pane.focused && rect.w > 160) {
    rightLimit = drawFocusedPaneActions(
      ctx,
      rect.x + rect.w - 8,
      midY,
      hexToRgba(theme.muted, 0.82),
    );
  }

  // Left: tiny agent mark + clean title
  const mark = agentMark(pane.tui.kind);
  const title = formatPaneTitle(pane);
  const fgCol = pane.focused ? theme.fg : theme.muted;

  ctx.font = monoFont(10.5, 600);
  ctx.fillStyle = fgCol;
  ctx.textBaseline = "middle";
  ctx.fillText(mark, rect.x + 11, midY + 0.5);

  const markW = ctx.measureText(mark).width;
  const titleX = rect.x + 11 + markW + 6;
  const showAlertDot = pane.osc7501 === "blocked" || pane.osc7501 === "error";
  const availTitleW = Math.max(
    24,
    rightLimit - titleX - (showAlertDot ? 14 : 4),
  );

  ctx.font = monoFont(11, pane.focused ? 600 : 500);
  ctx.fillStyle = fgCol;
  const fittedTitle = truncateText(ctx, title, availTitleW);
  ctx.fillText(fittedTitle, titleX, midY + 0.5);

  if (showAlertDot) {
    const titleW = ctx.measureText(fittedTitle).width;
    const dotCol = pane.osc7501 === "error" ? theme.err : theme.warn;
    drawStatusDot(ctx, titleX + titleW + 8, midY, 2.5, dotCol, false);
  }

  return headerH;
}

/* ============================================================================
 * 4. Authentic Character-Cell TUI Surfaces: Claude Code, Codex, Agy, Vapor
 * ========================================================================== */

function renderClaudeTui(
  ctx: CanvasRenderingContext2D,
  tui: ClaudeTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const padX = 10;
  const x = body.x + padX;
  const w = Math.max(0, body.w - padX * 2);
  const lineH = 13.5;

  // Reserve bottom composer: 1px rule + input line + 1px rule + status footer
  const footerH = 17;
  const inputH = 22;
  const footerY = body.y + body.h - footerH - 2;
  const bottomRuleY = footerY - 1;
  const inputY = bottomRuleY - inputH;
  const topRuleY = inputY - 1;
  const scrollMaxY = topRuleY - 4;

  let y = body.y + 6;

  // 1. Authentic Claude Code Unicode session box with pixel block mascot
  const boxBorderCol = hexToRgba(theme.claude, 0.72);
  const box = drawUnicodeBoxFrame(
    ctx,
    x,
    y,
    w,
    3,
    12.5,
    9.5,
    boxBorderCol,
    "round",
    "Claude Code v2.1",
    theme.claude,
  );

  const mascotLines = [" ▐▛███▜▌", "▝▜█████▛▘", "  ▘▘ ▝▝"];
  ctx.font = monoFont(9.5, 400);
  ctx.fillStyle = theme.claude;
  ctx.textBaseline = "middle";
  const mascotW = ctx.measureText("▝▜█████▛▘").width;
  for (let i = 0; i < mascotLines.length; i += 1) {
    ctx.fillText(mascotLines[i] ?? "", box.innerX, box.firstRowY + i * 12.5 + 6.25);
  }

  const metaX = box.innerX + mascotW + 10;
  const metaW = Math.max(20, box.innerX + box.innerW - metaX);
  const ctxPct = clamp(Math.round(tui.contextPct), 0, 100);

  // Meta row 1: model · account
  ctx.font = monoFont(9.5, 700);
  ctx.fillStyle = theme.fg;
  const modelFit = truncateText(ctx, tui.model, metaW);
  ctx.fillText(modelFit, metaX, box.firstRowY + 6.25);
  const modelW = ctx.measureText(modelFit).width;
  if (metaW - modelW > 24) {
    ctx.font = monoFont(9.5, 400);
    ctx.fillStyle = theme.muted;
    ctx.fillText(
      truncateText(ctx, ` · ${tui.account}`, metaW - modelW),
      metaX + modelW,
      box.firstRowY + 6.25,
    );
  }

  // Meta row 2: cwd · branch
  ctx.font = monoFont(9, 400);
  ctx.fillStyle = theme.muted;
  ctx.fillText(
    truncateText(ctx, `~/src/vapor · ⎇ ${tui.branch}`, metaW),
    metaX,
    box.firstRowY + 12.5 + 6.25,
  );

  // Meta row 3: cost · ctx %
  ctx.fillText(
    truncateText(ctx, `${tui.costUsd} · ctx ${ctxPct}%`, metaW),
    metaX,
    box.firstRowY + 25 + 6.25,
  );

  y = box.nextY + 5;

  // 2. Thinking / status line (no web banner card)
  if (y + lineH <= scrollMaxY) {
    const statusText = tui.statusBanner
      ? tui.statusBanner.text
      : "Cogitated for 4.2s · ↑ 1.2k tokens";
    const statusCol = tui.statusBanner
      ? toneColor(tui.statusBanner.tone, theme)
      : theme.claude;
    ctx.font = monoFont(9.5, 400);
    ctx.fillStyle = statusCol;
    ctx.textBaseline = "middle";
    ctx.fillText("✻", x, y + lineH / 2);
    ctx.fillText(truncateText(ctx, statusText, w - 14), x + 13, y + lineH / 2);
    y += lineH + 5;
  }

  // 3. Transcript messages (pure monospaced terminal lines, zero cards/pills)
  for (const msg of tui.messages) {
    if (y + lineH > scrollMaxY) break;

    if (msg.role === "user") {
      ctx.font = monoFont(9.5, 400);
      const lines = wrapText(ctx, msg.text, w - 16, 3);
      const bandH = lines.length * lineH + 6;
      if (y + bandH > scrollMaxY) break;

      // Full-width subtle tinted terminal band (NO rounded corners)
      ctx.fillStyle = hexToRgba(theme.fg, 0.07);
      ctx.fillRect(body.x, y, body.w, bandH);

      ctx.fillStyle = theme.muted;
      ctx.textBaseline = "top";
      ctx.fillText("❯", x, y + 3);
      ctx.fillStyle = theme.fg;
      for (let i = 0; i < lines.length; i += 1) {
        ctx.fillText(lines[i] ?? "", x + 13, y + 3 + i * lineH);
      }
      y += bandH + 5;
    } else if (msg.role === "tool") {
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.ok;
      const rawLabel = msg.label ?? "Read";
      const firstSpace = rawLabel.indexOf(" ");
      const toolVerb = firstSpace > 0 ? rawLabel.slice(0, firstSpace) : rawLabel;
      const toolArg = firstSpace > 0 ? rawLabel.slice(firstSpace + 1) : "";

      if (y + lineH * 2 > scrollMaxY) break;

      // Line 1: ● Edit(crates/vapor-pty/src/handoff.rs)
      ctx.font = monoFont(9, 700);
      ctx.fillStyle = col;
      ctx.textBaseline = "middle";
      ctx.fillText("●", x, y + lineH / 2);

      ctx.font = monoFont(9.5, 700);
      ctx.fillStyle = theme.fg;
      ctx.fillText(toolVerb, x + 12, y + lineH / 2);
      const verbW = ctx.measureText(toolVerb).width;

      if (toolArg.length > 0) {
        ctx.font = monoFont(9.5, 400);
        ctx.fillStyle = theme.muted;
        ctx.fillText(
          truncateText(ctx, `(${toolArg})`, Math.max(12, w - 14 - verbW)),
          x + 12 + verbW,
          y + lineH / 2,
        );
      }

      // Line 2:   ⎿  muted output
      const outY = y + lineH;
      ctx.font = monoFont(9, 400);
      ctx.fillStyle = hexToRgba(theme.muted, 0.72);
      ctx.fillText("⎿", x + 12, outY + lineH / 2);
      ctx.fillStyle = msg.tone === "ok" ? theme.ok : theme.muted;
      ctx.fillText(
        truncateText(ctx, msg.text, Math.max(12, w - 26)),
        x + 24,
        outY + lineH / 2,
      );

      y += lineH * 2 + 4;
    } else if (msg.role === "system") {
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.muted;
      ctx.font = monoFont(9, 400);
      ctx.fillStyle = col;
      ctx.textBaseline = "middle";
      ctx.fillText("✽", x, y + lineH / 2);
      const sysText = msg.label ? `[${msg.label}] ${msg.text}` : msg.text;
      ctx.fillText(truncateText(ctx, sysText, w - 14), x + 13, y + lineH / 2);
      y += lineH + 4;
    } else {
      // assistant
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.fg;
      ctx.font = monoFont(9.5, 400);
      const lines = wrapText(ctx, msg.text, w - 14, 4);
      if (y + lineH > scrollMaxY) break;

      ctx.fillStyle = hexToRgba(theme.fg, 0.82);
      ctx.textBaseline = "top";
      ctx.fillText("●", x, y + 1);
      ctx.fillStyle = col;
      for (let i = 0; i < lines.length; i += 1) {
        if (y + (i + 1) * lineH > scrollMaxY) break;
        ctx.fillText(lines[i] ?? "", x + 13, y + i * lineH);
      }
      y += lines.length * lineH + 5;
    }
  }

  // 4. Bottom composer: full-width 1px rules, ❯ prompt + solid block cursor, status footer
  if (topRuleY > body.y + 30) {
    const ruleCol = dividerColor(theme);
    ctx.fillStyle = ruleCol;
    ctx.fillRect(body.x, topRuleY, body.w, 1);
    ctx.fillRect(body.x, bottomRuleY, body.w, 1);

    const inMid = inputY + inputH / 2;
    ctx.font = monoFont(10, 700);
    ctx.fillStyle = theme.muted;
    ctx.textBaseline = "middle";
    ctx.fillText("❯", x, inMid);

    ctx.font = monoFont(9.5, 400);
    const draft = truncateText(ctx, tui.inputDraft, Math.max(20, w - 24));
    ctx.fillStyle = theme.fg;
    if (draft.length > 0) {
      ctx.fillText(draft, x + 14, inMid);
    }

    if (tui.cursorVisible) {
      const textW = draft.length > 0 ? ctx.measureText(draft).width : 0;
      ctx.fillStyle = theme.cursor;
      ctx.fillRect(x + 14 + textW + 1, inMid - 5.5, 6, 11);
    }

    // Status footer
    const fMid = footerY + footerH / 2;
    ctx.font = monoFont(8.5, 400);
    ctx.textBaseline = "middle";

    const rightText = `${tui.model} · ${ctxPct}%`;
    const rightW = ctx.measureText(rightText).width;
    ctx.fillStyle =
      ctxPct >= 85 ? theme.err : ctxPct >= 65 ? theme.warn : theme.muted;
    ctx.fillText(rightText, x + w - rightW, fMid);

    const leftAvail = w - rightW - 14;
    if (leftAvail > 40) {
      ctx.fillStyle = theme.claude;
      ctx.fillText("⏵⏵", x + 4, fMid);
      const permW = ctx.measureText("⏵⏵ ").width;
      ctx.fillStyle = theme.muted;
      ctx.fillText(
        truncateText(
          ctx,
          "accept edits on · shift+tab to cycle",
          leftAvail - permW - 4,
        ),
        x + 4 + permW,
        fMid,
      );
    }
  }
}

function renderCodexTui(
  ctx: CanvasRenderingContext2D,
  tui: CodexTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const padX = 10;
  const x = body.x + padX;
  const w = Math.max(0, body.w - padX * 2);
  const lineH = 13.5;

  // Reserve bottom composer: 1px rule + › prompt + dim status line
  const composerH = 34;
  const composerY = body.y + body.h - composerH - 2;
  const scrollMaxY = composerY - 4;

  let y = body.y + 6;

  // 1. Authentic OpenAI Codex Rust (ratatui) Unicode rounded header box
  const boxBorderCol = hexToRgba(theme.muted, 0.72);
  const box = drawUnicodeBoxFrame(
    ctx,
    x,
    y,
    w,
    3,
    12.5,
    9.5,
    boxBorderCol,
    "round",
  );

  ctx.textBaseline = "middle";
  // Row 1: >_ OpenAI Codex (v0.42.0)
  const r0Y = box.firstRowY + 6.25;
  ctx.font = monoFont(9.5, 700);
  ctx.fillStyle = theme.codex;
  ctx.fillText(">_", box.innerX, r0Y);
  const logoW = ctx.measureText(">_ ").width;
  ctx.fillStyle = theme.fg;
  ctx.fillText("OpenAI Codex", box.innerX + logoW, r0Y);
  const titleW = ctx.measureText("OpenAI Codex ").width;
  ctx.font = monoFont(9.5, 400);
  ctx.fillStyle = theme.muted;
  ctx.fillText(
    truncateText(ctx, "(v0.42.0)", Math.max(0, box.innerW - logoW - titleW)),
    box.innerX + logoW + titleW,
    r0Y,
  );

  // Row 2: model:     gpt-5.3-codex · reasoning: high
  const r1Y = box.firstRowY + 12.5 + 6.25;
  ctx.font = monoFont(9, 400);
  ctx.fillStyle = theme.muted;
  ctx.fillText("model:     ", box.innerX, r1Y);
  const lblW = ctx.measureText("model:     ").width;
  ctx.fillStyle = theme.fg;
  const modelText = truncateText(
    ctx,
    `${tui.model} · reasoning: high`,
    Math.max(10, box.innerW - lblW),
  );
  ctx.fillText(modelText, box.innerX + lblW, r1Y);

  // Row 3: directory: ~/src/vapor · account
  const r2Y = box.firstRowY + 25 + 6.25;
  ctx.fillStyle = theme.muted;
  ctx.fillText("directory: ", box.innerX, r2Y);
  ctx.fillStyle = theme.fg;
  ctx.fillText(
    truncateText(
      ctx,
      `~/src/vapor · ${tui.account}`,
      Math.max(10, box.innerW - lblW),
    ),
    box.innerX + lblW,
    r2Y,
  );

  y = box.nextY + 5;

  // 2. Full-width subtle dark-gray highlight band with › prompt (NO rounded border)
  if (y + lineH + 4 <= scrollMaxY) {
    const bandH = lineH + 5;
    ctx.fillStyle = hexToRgba(theme.fg, 0.07);
    ctx.fillRect(body.x, y, body.w, bandH);
    ctx.font = monoFont(9.5, 700);
    ctx.fillStyle = theme.muted;
    ctx.textBaseline = "middle";
    ctx.fillText("›", x, y + bandH / 2);
    ctx.font = monoFont(9.5, 400);
    ctx.fillStyle = theme.fg;
    ctx.fillText(
      truncateText(ctx, `${tui.turnLabel} — ${tui.filePath}`, w - 14),
      x + 12,
      y + bandH / 2,
    );
    y += bandH + 4;
  }

  // 3. Italic dimmed reasoning / status line (no banner card)
  if (tui.resetBanner && y + lineH <= scrollMaxY) {
    ctx.font = `italic 400 9px ${VAPOR_FONT_FAMILY}`;
    ctx.fillStyle = toneColor(tui.resetBanner.tone, theme);
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, tui.resetBanner.text, w),
      x,
      y + lineH / 2,
    );
    y += lineH + 3;
  }

  // 4. Bullet + plain monospaced unified diff lines (ZERO cards)
  let additions = 0;
  let deletions = 0;
  for (const line of tui.diff) {
    if (line.kind === "add") additions += 1;
    else if (line.kind === "del") deletions += 1;
  }

  if (y + lineH <= scrollMaxY) {
    ctx.font = monoFont(9.5, 700);
    ctx.fillStyle = theme.codex;
    ctx.textBaseline = "middle";
    ctx.fillText("•", x, y + lineH / 2);
    ctx.fillStyle = theme.fg;
    ctx.fillText("Edited", x + 11, y + lineH / 2);
    const editW = ctx.measureText("Edited ").width;
    ctx.font = monoFont(9, 400);
    ctx.fillStyle = theme.muted;
    const statsStr = ` +${additions} -${deletions}`;
    const statsW = ctx.measureText(statsStr).width;
    const fpFit = truncateText(
      ctx,
      tui.filePath,
      Math.max(20, w - 12 - editW - statsW),
    );
    ctx.fillText(fpFit, x + 11 + editW, y + lineH / 2);
    const fpW = ctx.measureText(fpFit).width;
    ctx.font = monoFont(9, 700);
    ctx.fillStyle = theme.ok;
    ctx.fillText(` +${additions}`, x + 11 + editW + fpW, y + lineH / 2);
    const addW = ctx.measureText(` +${additions}`).width;
    ctx.fillStyle = theme.err;
    ctx.fillText(` -${deletions}`, x + 11 + editW + fpW + addW, y + lineH / 2);
    y += lineH + 2;
  }

  // Reserve room for `• Ran cargo test` + `└ 42 passed` below diff
  const cmdBlockH = lineH * 2 + 4;
  const diffMaxY = Math.max(y, scrollMaxY - cmdBlockH);
  const diffRowH = 12.5;
  ctx.font = monoFont(8.8, 400);

  let oldLine = 84;
  let newLine = 84;
  for (const line of tui.diff) {
    if (y + diffRowH > diffMaxY) break;
    let lnum = "";
    let gutter = " ";
    if (line.kind === "hunk") {
      const m = /@@\s*-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s*@@/.exec(line.text);
      if (m) {
        oldLine = Number.parseInt(m[1] ?? "84", 10) || 84;
        newLine = Number.parseInt(m[2] ?? "84", 10) || 84;
      }
      lnum = "  ";
      gutter = "@";
    } else if (line.kind === "del") {
      lnum = String(oldLine);
      oldLine += 1;
      gutter = "-";
      ctx.fillStyle = hexToRgba(theme.err, 0.14);
      ctx.fillRect(body.x, y, body.w, diffRowH);
    } else if (line.kind === "add") {
      lnum = String(newLine);
      newLine += 1;
      gutter = "+";
      ctx.fillStyle = hexToRgba(theme.ok, 0.14);
      ctx.fillRect(body.x, y, body.w, diffRowH);
    } else {
      lnum = String(newLine);
      oldLine += 1;
      newLine += 1;
    }

    const midY = y + diffRowH / 2;
    ctx.fillStyle = theme.muted;
    ctx.fillText(padLeft(lnum, 3), x + 8, midY);

    ctx.fillStyle =
      line.kind === "add"
        ? theme.ok
        : line.kind === "del"
          ? theme.err
          : line.kind === "hunk"
            ? theme.info
            : theme.muted;
    ctx.fillText(gutter, x + 28, midY);

    ctx.fillStyle =
      line.kind === "hunk"
        ? theme.info
        : line.kind === "ctx"
          ? theme.muted
          : theme.fg;
    ctx.fillText(truncateText(ctx, line.text, w - 38), x + 38, midY);
    y += diffRowH;
  }

  // 5. Command execution summary (`• Ran ...` + `  └ ...`)
  y += 3;
  if (y + lineH * 2 <= scrollMaxY) {
    ctx.font = monoFont(9.5, 700);
    ctx.fillStyle = theme.codex;
    ctx.textBaseline = "middle";
    ctx.fillText("•", x, y + lineH / 2);
    ctx.fillStyle = theme.fg;
    ctx.fillText("Ran", x + 11, y + lineH / 2);
    ctx.font = monoFont(9, 400);
    ctx.fillStyle = theme.muted;
    ctx.fillText(
      truncateText(ctx, "cargo test -p vapord", w - 34),
      x + 34,
      y + lineH / 2,
    );
    y += lineH;

    ctx.fillStyle = hexToRgba(theme.muted, 0.72);
    ctx.fillText("└", x + 10, y + lineH / 2);
    ctx.fillStyle = theme.muted;
    const outStr = tui.resetCreditAvailable
      ? "42 passed; 0 failed (0.8s) · reset credit ready"
      : "42 passed; 0 failed (0.8s)";
    ctx.fillText(truncateText(ctx, outStr, w - 22), x + 21, y + lineH / 2);
  }

  // 6. Bottom composer: › prompt + solid block cursor + dim status line
  if (composerY > body.y + 30) {
    ctx.fillStyle = dividerColor(theme);
    ctx.fillRect(body.x, composerY, body.w, 1);

    const inMid = composerY + 11;
    ctx.font = monoFont(10, 700);
    ctx.fillStyle = theme.muted;
    ctx.textBaseline = "middle";
    ctx.fillText("›", x, inMid);

    ctx.font = monoFont(9.5, 400);
    const promptFit = truncateText(ctx, tui.prompt, Math.max(20, w - 24));
    ctx.fillStyle = theme.fg;
    ctx.fillText(promptFit, x + 12, inMid);

    const promptW = ctx.measureText(promptFit).width;
    ctx.fillStyle = theme.cursor;
    ctx.fillRect(x + 12 + promptW + 1, inMid - 5, 5.5, 10.5);

    // Dim status line underneath
    const ctxLeft = Math.max(0, 100 - Math.round(tui.quota5hPct));
    const statusStr = `${tui.model} high · ${ctxLeft}% context left · ? for shortcuts`;
    ctx.font = monoFont(8.5, 400);
    ctx.fillStyle = theme.muted;
    ctx.fillText(truncateText(ctx, statusStr, w - 12), x + 12, composerY + 25);
  }
}

type ParsedAgyLine =
  | { readonly kind: "prompt"; readonly text: string }
  | { readonly kind: "thought"; readonly text: string }
  | {
      readonly kind: "tool";
      readonly tone: "ok" | "accent" | "warn";
      readonly verb: string;
      readonly rest: string;
      readonly hint?: string | undefined;
    }
  | { readonly kind: "bullet"; readonly text: string };

function classifyAgyLogLine(raw: string): ParsedAgyLine {
  const trimmed = raw.trim();
  if (trimmed.startsWith("> ") || trimmed.startsWith("❯ ")) {
    return { kind: "prompt", text: trimmed.slice(2).trim() };
  }
  if (trimmed.startsWith("○ ") || trimmed.startsWith("Thought ")) {
    const clean = trimmed.startsWith("○ ") ? trimmed.slice(2).trim() : trimmed;
    return { kind: "thought", text: clean };
  }
  if (trimmed.startsWith("• ")) {
    return { kind: "bullet", text: trimmed.slice(2).trim() };
  }
  if (trimmed.startsWith("● ")) {
    const clean = trimmed.slice(2).trim();
    const isRunning = /^running/i.test(clean);
    const isEdited = /^edited/i.test(clean);
    const expandIdx = clean.indexOf("(ctrl+o");
    const main = expandIdx > 0 ? clean.slice(0, expandIdx).trim() : clean;
    const hint = expandIdx > 0 ? clean.slice(expandIdx).trim() : undefined;
    const sp = main.indexOf(" ");
    const verb = sp > 0 ? main.slice(0, sp) : main;
    const rest = sp > 0 ? main.slice(sp + 1) : "";
    return {
      kind: "tool",
      tone: isRunning || isEdited ? "warn" : "ok",
      verb,
      rest,
      hint,
    };
  }
  const withoutTs = trimmed.replace(/^\[\d{2}:\d{2}\]\s*/, "");
  return {
    kind: "bullet",
    text: withoutTs,
  };
}

function renderAgyTui(
  ctx: CanvasRenderingContext2D,
  tui: AgyTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const isDark = theme.mode === "dark";
  const padX = 11;
  const x = body.x + padX;
  const w = Math.max(0, body.w - padX * 2);

  // Reserve bottom composer: 1px rule + > █ + 1px rule + footer
  const footerH = 18;
  const inputH = 22;
  const footerY = body.y + body.h - footerH - 2;
  const bottomRuleY = footerY - 1;
  const inputY = bottomRuleY - inputH;
  const topRuleY = inputY - 1;
  const transcriptMaxY = topRuleY - 4;

  let y = body.y + 7;
  const lineH = 13.5;

  const parsedLogs = tui.logLines.map(classifyAgyLogLine);
  const hasExplicitPrompt = parsedLogs.some((l) => l.kind === "prompt");
  const hasExplicitThought = parsedLogs.some((l) => l.kind === "thought");

  const promptColor = isDark ? "#6b9eff" : "#2563eb";
  const promptBandBg = isDark
    ? "rgba(107, 158, 255, 0.08)"
    : "rgba(37, 99, 235, 0.07)";

  const drawPromptBand = (text: string): void => {
    ctx.font = monoFont(9.5, 400);
    const lines = wrapText(ctx, text, w - 14, 2);
    const bandH = lines.length * lineH + 6;
    if (y + bandH > transcriptMaxY) return;
    ctx.fillStyle = promptBandBg;
    ctx.fillRect(body.x, y, body.w, bandH);
    ctx.fillStyle = promptColor;
    ctx.textBaseline = "top";
    ctx.fillText(">", x, y + 3);
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i] ?? "", x + 12, y + 3 + i * lineH);
    }
    y += bandH + 4;
  };

  const drawThoughtLine = (text: string): void => {
    if (y + lineH > transcriptMaxY) return;
    ctx.font = monoFont(9, 400);
    ctx.fillStyle = hexToRgba(theme.muted, 0.82);
    ctx.textBaseline = "middle";
    ctx.fillText("○", x, y + lineH / 2);
    ctx.fillStyle = theme.muted;
    ctx.fillText(truncateText(ctx, text, w - 14), x + 12, y + lineH / 2);
    y += lineH + 2;
  };

  const drawToolLine = (
    tone: "ok" | "accent" | "warn",
    verb: string,
    rest: string,
    hint?: string,
  ): void => {
    if (y + lineH > transcriptMaxY) return;
    const verbCol =
      tone === "ok"
        ? theme.ok
        : tone === "warn"
          ? theme.warn
          : theme.accent;

    ctx.font = monoFont(8.5, 700);
    ctx.fillStyle = verbCol;
    ctx.textBaseline = "middle";
    ctx.fillText("●", x, y + lineH / 2);

    ctx.font = monoFont(9.2, 600);
    ctx.fillText(verb, x + 11, y + lineH / 2);
    const verbW = ctx.measureText(verb).width;

    ctx.font = monoFont(9, 400);
    const hintW = hint ? ctx.measureText(` ${hint}`).width : 0;
    const availRestW = Math.max(0, w - 15 - verbW - hintW);
    if (rest.length > 0 && availRestW > 12) {
      ctx.fillStyle = theme.muted;
      const fittedRest = truncateText(ctx, rest, availRestW);
      ctx.fillText(fittedRest, x + 15 + verbW, y + lineH / 2);
      const restW = ctx.measureText(fittedRest).width;
      if (hint && x + 15 + verbW + restW + hintW <= x + w) {
        ctx.fillStyle = theme.muted;
        ctx.fillText(` ${hint}`, x + 15 + verbW + restW, y + lineH / 2);
      }
    }
    y += lineH + 2;
  };

  // 1. User prompt band
  if (!hasExplicitPrompt) {
    const fallbackPrompt = tui.steps[0]?.title
      ? `${tui.steps[0].title} and verify deterministic OSC 7501 transitions`
      : "Verify workspace changes and run checks";
    drawPromptBand(fallbackPrompt);
  }

  // 2. Dimmed thinking & collapsible tool rows
  if (!hasExplicitThought) {
    drawThoughtLine("Thought for 18.4s (...)");
  }
  drawToolLine("ok", "Explored", "3 searches (...)");
  drawToolLine("ok", "Spawned", "1 subagent");

  const doneCount = tui.steps.filter((s) => s.status === "done").length;
  if (doneCount > 0) {
    drawToolLine(
      "ok",
      "Ran",
      `${Math.max(2, doneCount)} commands (...)`,
      "(ctrl+o to expand)",
    );
  }

  // 3. Plain monospaced prose bullets from logLines
  for (const entry of parsedLogs) {
    if (y + lineH > transcriptMaxY) break;
    if (entry.kind === "prompt") {
      drawPromptBand(entry.text);
    } else if (entry.kind === "thought") {
      drawThoughtLine(entry.text);
    } else if (entry.kind === "bullet") {
      ctx.font = monoFont(9, 400);
      ctx.textBaseline = "middle";
      ctx.fillStyle = theme.muted;
      ctx.fillText("•", x + 5, y + lineH / 2);
      ctx.fillStyle = theme.fg;
      ctx.fillText(truncateText(ctx, entry.text, w - 18), x + 15, y + lineH / 2);
      y += lineH + 2;
    } else {
      drawToolLine(entry.tone, entry.verb, entry.rest, entry.hint);
    }
  }

  // 4. Active running tool row
  const activeTrimmed = tui.activeTool.trim();
  const isIdle = /^idle/i.test(activeTrimmed);
  if (activeTrimmed.length > 0 && !isIdle && y + lineH <= transcriptMaxY) {
    drawToolLine("warn", "Running", `(${activeTrimmed})`, "(ctrl+o to expand)");
  }

  // 5. Step progress tree: ⣾ 3/4 steps · ... / └ ✓ ... / ● ...
  const totalCount = tui.steps.length;
  if (totalCount > 0 && y + lineH <= transcriptMaxY) {
    y += 2;
    const activeStep = tui.steps.find((s) => s.status === "active");
    ctx.font = monoFont(8.8, 400);
    ctx.fillStyle = theme.muted;
    ctx.textBaseline = "middle";
    const headStr = `${doneCount === totalCount ? "✓" : "⣾"} ${doneCount}/${totalCount} steps · ${activeStep ? "Running command… 7s" : isIdle ? "Verified" : "Generating…"}`;
    ctx.fillText(truncateText(ctx, headStr, w), x, y + lineH / 2);
    y += lineH + 1;

    for (let i = 0; i < tui.steps.length; i += 1) {
      const step = tui.steps[i];
      if (!step || y + lineH > transcriptMaxY) break;

      const midY = y + lineH / 2;
      if (i === 0) {
        ctx.fillStyle = hexToRgba(theme.muted, 0.65);
        ctx.fillText("└", x + 6, midY);
      }

      const glyph =
        step.status === "done" ? "✓" : step.status === "active" ? "●" : "○";
      const glyphCol =
        step.status === "done"
          ? theme.ok
          : step.status === "active"
            ? theme.warn
            : hexToRgba(theme.muted, 0.6);

      ctx.font = monoFont(9, 700);
      ctx.fillStyle = glyphCol;
      ctx.fillText(glyph, x + 16, midY);

      ctx.font = monoFont(9, 400);
      ctx.fillStyle =
        step.status === "active"
          ? theme.warn
          : step.status === "pending"
            ? theme.muted
            : hexToRgba(theme.muted, 0.9);
      ctx.fillText(truncateText(ctx, step.title, w - 28), x + 27, midY);
      y += lineH;
    }
  }

  // 6. Bottom composer: full-width 1px rule, > █, full-width 1px rule, status bar
  if (topRuleY > body.y + 24) {
    const ruleCol = dividerColor(theme);
    ctx.fillStyle = ruleCol;
    ctx.fillRect(body.x, topRuleY, body.w, 1);
    ctx.fillRect(body.x, bottomRuleY, body.w, 1);

    const inMid = inputY + inputH / 2;
    ctx.font = monoFont(10.5, 600);
    ctx.fillStyle = theme.muted;
    ctx.textBaseline = "middle";
    ctx.fillText(">", x, inMid);

    // Sharp solid block cursor
    ctx.fillStyle = promptColor;
    ctx.fillRect(x + 12, inMid - 5.5, 6, 11);

    const fMid = footerY + footerH / 2;
    ctx.font = monoFont(8.8, 400);
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.muted;
    ctx.fillText("esc to cancel", x, fMid);

    const autoStr = "auto";
    const restModelStr = ` · ${formatAgyModel(tui.model)} · medium`;
    const totalW = ctx.measureText(autoStr + restModelStr).width;
    const startX = Math.max(x + 86, x + w - totalW);
    ctx.fillStyle = isDark ? "#c99a5b" : "#9a6b24";
    ctx.fillText(autoStr, startX, fMid);
    const autoW = ctx.measureText(autoStr).width;
    ctx.fillStyle = theme.muted;
    ctx.fillText(
      truncateText(ctx, restModelStr, Math.max(20, x + w - (startX + autoW))),
      startX + autoW,
      fMid,
    );
  }
}

function renderVaporTui(
  ctx: CanvasRenderingContext2D,
  tui: VaporTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const padX = 10;
  const x = body.x + padX;
  const w = Math.max(0, body.w - padX * 2);
  const lineH = 13.5;
  const borderCol = hexToRgba(theme.muted, 0.72);

  // Reserve bottom event + keybind lines
  const footerH = 29;
  const footerY = body.y + body.h - footerH - 3;

  let y = body.y + 6;

  // 1. Pure ratatui Unicode square box: ┌─ vapor pool ──────────┐
  const headBox = drawUnicodeBoxFrame(
    ctx,
    x,
    y,
    w,
    2,
    lineH,
    9.2,
    borderCol,
    "square",
    "vapor pool",
    theme.muted,
  );

  ctx.textBaseline = "middle";
  ctx.font = monoFont(9, 400);

  // Row 1: ● daemonAddr · ready/total · active sess · ep#N
  const r0Y = headBox.firstRowY + lineH / 2;
  ctx.fillStyle = theme.ok;
  ctx.fillText("●", headBox.innerX, r0Y);
  const dotW = ctx.measureText("● ").width;
  ctx.fillStyle = theme.fg;
  const statsLine = `${tui.daemonAddr} · ${tui.readyAccounts}/${tui.totalAccounts} ready · ${tui.activeSessions} sess · ep#${tui.swapEpoch}`;
  ctx.fillText(
    truncateText(ctx, statsLine, headBox.innerW - dotW),
    headBox.innerX + dotW,
    r0Y,
  );

  // Row 2: capacity  ████████████████░░░░  80%
  const r1Y = headBox.firstRowY + lineH + lineH / 2;
  const pooledPct = clamp(Math.round(tui.pooledUsedPct), 0, 100);
  const pooledGauge = blockGaugeString(pooledPct, 14);
  const gaugeCol =
    pooledPct >= 88 ? theme.err : pooledPct >= 68 ? theme.warn : theme.ok;

  ctx.fillStyle = theme.muted;
  ctx.fillText("capacity  ", headBox.innerX, r1Y);
  const capW = ctx.measureText("capacity  ").width;
  ctx.fillStyle = gaugeCol;
  ctx.fillText(pooledGauge.filled, headBox.innerX + capW, r1Y);
  const fillW = ctx.measureText(pooledGauge.filled).width;
  ctx.fillStyle = hexToRgba(theme.muted, 0.35);
  ctx.fillText(pooledGauge.empty, headBox.innerX + capW + fillW, r1Y);
  const emptyW = ctx.measureText(pooledGauge.empty).width;
  ctx.fillStyle = gaugeCol;
  ctx.font = monoFont(9, 700);
  ctx.fillText(
    padLeft(`${pooledPct}%`, 5),
    headBox.innerX + capW + fillW + emptyW,
    r1Y,
  );

  y = headBox.nextY + 5;

  // 2. Pure ratatui Unicode square box: ┌─ accounts ────────────┐
  const availH = Math.max(lineH * 4, footerY - y - 4);
  const innerRows = Math.max(2, Math.floor((availH - lineH * 2) / lineH));
  const tblBox = drawUnicodeBoxFrame(
    ctx,
    x,
    y,
    w,
    innerRows,
    lineH,
    9.2,
    borderCol,
    "square",
    "accounts",
    theme.muted,
  );

  ctx.font = monoFont(8.8, 400);
  const cw = ctx.measureText("M").width;
  const showLease = tblBox.innerW >= cw * 52;
  const show7d = tblBox.innerW >= cw * 45;

  // Header row
  const hdrY = tblBox.firstRowY + lineH / 2;
  ctx.fillStyle = theme.muted;
  let hdrText = "  " + padRight("PROV", 7) + padRight("ACCOUNT", 14) + padRight("STATE", 9) + padRight("5H", 13);
  if (show7d) hdrText += padLeft("7D", 4) + " ";
  if (showLease) hdrText += padRight("LEASE", 6);
  ctx.fillText(truncateText(ctx, hdrText, tblBox.innerW), tblBox.innerX, hdrY);

  // Data rows
  const maxDataRows = Math.min(tui.rows.length, innerRows - 1);
  for (let i = 0; i < maxDataRows; i += 1) {
    const row = tui.rows[i];
    if (!row) continue;
    const rowTop = tblBox.firstRowY + (i + 1) * lineH;
    const midY = rowTop + lineH / 2;

    if (row.selected) {
      ctx.fillStyle = hexToRgba(theme.selection, 0.82);
      ctx.fillRect(tblBox.innerX - 3, rowTop, tblBox.innerW + 6, lineH);
    }

    let cx = tblBox.innerX;
    ctx.font = monoFont(8.8, row.selected ? 700 : 400);
    ctx.fillStyle = row.selected ? theme.accent : theme.muted;
    const marker = row.selected ? "▸ " : `${i + 1} `;
    ctx.fillText(marker, cx, midY);
    cx += cw * 2;

    // Provider (plain ANSI color, no pill)
    ctx.font = monoFont(8.8, 400);
    ctx.fillStyle = row.selected ? theme.muted : providerColor(row.provider, theme);
    ctx.fillText(padRight(row.provider, 7), cx, midY);
    cx += cw * 7;

    // Account
    ctx.fillStyle = theme.fg;
    ctx.fillText(padRight(row.accountId, 14), cx, midY);
    cx += cw * 14;

    // Readiness (plain ANSI color, no pill)
    ctx.fillStyle =
      row.selected && row.readiness === "ACTIVE"
        ? theme.muted
        : readinessColor(row.readiness, theme);
    ctx.fillText(padRight(row.readiness, 9), cx, midY);
    cx += cw * 9;

    // 5h Unicode block gauge + %
    const p5 = clamp(Math.round(row.used5hPct), 0, 100);
    const g5 = blockGaugeString(p5, 8);
    const c5 = p5 >= 88 ? theme.err : p5 >= 68 ? theme.warn : theme.ok;
    ctx.fillStyle = c5;
    ctx.fillText(g5.filled, cx, midY);
    const g5FillW = ctx.measureText(g5.filled).width;
    ctx.fillStyle = hexToRgba(theme.muted, 0.35);
    ctx.fillText(g5.empty, cx + g5FillW, midY);
    ctx.fillStyle = c5;
    ctx.fillText(padLeft(`${p5}%`, 5), cx + cw * 8, midY);
    cx += cw * 13;

    if (show7d) {
      ctx.fillStyle = theme.muted;
      ctx.fillText(padLeft(`${Math.round(row.used7dPct)}%`, 4) + " ", cx, midY);
      cx += cw * 5;
    }

    if (showLease) {
      ctx.fillStyle = row.lease !== "—" ? theme.fg : theme.muted;
      ctx.fillText(
        truncateText(ctx, row.lease, Math.max(0, tblBox.innerX + tblBox.innerW - cx)),
        cx,
        midY,
      );
    }
  }

  // 3. Event line + pure terminal keybind bar
  if (footerY > body.y + 60) {
    ctx.font = monoFont(8.5, 400);
    ctx.textBaseline = "middle";
    const evY = footerY + 6;
    ctx.fillStyle = theme.ok;
    ctx.fillText("●", x, evY);
    ctx.fillStyle = theme.muted;
    ctx.fillText(truncateText(ctx, tui.lastEvent, w - 12), x + 11, evY);

    const keyY = footerY + 20;
    const keybinds: readonly { readonly k: string; readonly label: string }[] = [
      { k: "[r]", label: " rotate  " },
      { k: "[p]", label: " pause  " },
      { k: "[c]", label: " claim  " },
      { k: "[q]", label: " quit" },
    ];
    let kx = x;
    for (const kb of keybinds) {
      ctx.font = monoFont(8.5, 700);
      ctx.fillStyle = theme.accent;
      ctx.fillText(kb.k, kx, keyY);
      kx += ctx.measureText(kb.k).width;
      ctx.font = monoFont(8.5, 400);
      ctx.fillStyle = theme.muted;
      ctx.fillText(kb.label, kx, keyY);
      kx += ctx.measureText(kb.label).width;
    }
  }
}

function renderPaneTui(
  ctx: CanvasRenderingContext2D,
  tui: PaneTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  switch (tui.kind) {
    case "claude":
      renderClaudeTui(ctx, tui, body, theme);
      break;
    case "codex":
      renderCodexTui(ctx, tui, body, theme);
      break;
    case "agy":
      renderAgyTui(ctx, tui, body, theme);
      break;
    case "vapor":
      renderVaporTui(ctx, tui, body, theme);
      break;
  }
}

function drawPane(
  ctx: CanvasRenderingContext2D,
  pane: RexPane,
  rect: Rect,
  theme: TerminalTheme,
): void {
  // Unified terminal canvas background — zero nested card borders or accent glows
  ctx.fillStyle = theme.bg;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Ultra-minimal 30px pane header
  const headerH = drawPaneHeader(ctx, pane, rect, theme);

  // Strictly clipped body so nothing can overflow the pane
  const bodyRect: Rect = {
    x: rect.x,
    y: rect.y + headerH,
    w: Math.max(0, rect.w),
    h: Math.max(0, rect.h - headerH),
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(bodyRect.x, bodyRect.y, bodyRect.w, bodyRect.h);
  ctx.clip();
  renderPaneTui(ctx, pane.tui, bodyRect, theme);
  ctx.restore();
}

/* ============================================================================
 * 5. Offscreen Wallpaper + Rex Window Layer Caches
 * ========================================================================== */

const MAX_WALLPAPER_CACHE_SLOTS = 4;
const MAX_REX_CACHE_SLOTS = 4;

interface LayerCacheSlot {
  key: string;
  readonly canvas: HTMLCanvasElement;
}

const wallpaperCacheSlots: LayerCacheSlot[] = [];
const rexCacheSlots: LayerCacheSlot[] = [];

function drawWinDropShadow(
  ctx: CanvasRenderingContext2D,
  win: Rect,
  isDark: boolean,
): void {
  // Concentric translucent round-rect shadow rings (kept strictly at y >= MENU_BAR_H
  // so the 26px top menu bar strip always composites over pure wallpaper).
  if (isDark) {
    fillRoundRect(
      ctx,
      win.x - 5,
      win.y + 1,
      win.w + 10,
      win.h + 12,
      WIN_RADIUS + 5,
      "rgba(0, 0, 0, 0.14)",
    );
    fillRoundRect(
      ctx,
      win.x - 3,
      win.y + 1.5,
      win.w + 6,
      win.h + 8,
      WIN_RADIUS + 3,
      "rgba(0, 0, 0, 0.22)",
    );
    fillRoundRect(
      ctx,
      win.x - 1,
      win.y + 1,
      win.w + 2,
      win.h + 4.5,
      WIN_RADIUS + 1,
      "rgba(0, 0, 0, 0.34)",
    );
  } else {
    fillRoundRect(
      ctx,
      win.x - 5,
      win.y + 1,
      win.w + 10,
      win.h + 12,
      WIN_RADIUS + 5,
      "rgba(15, 23, 42, 0.06)",
    );
    fillRoundRect(
      ctx,
      win.x - 3,
      win.y + 1.5,
      win.w + 6,
      win.h + 8,
      WIN_RADIUS + 3,
      "rgba(15, 23, 42, 0.10)",
    );
    fillRoundRect(
      ctx,
      win.x - 1,
      win.y + 1,
      win.w + 2,
      win.h + 4.5,
      WIN_RADIUS + 1,
      "rgba(15, 23, 42, 0.14)",
    );
  }
}

function renderRexWindowBody(
  ctx: CanvasRenderingContext2D,
  scene: EvaluatedScene,
  theme: TerminalTheme,
  active: boolean,
): void {
  fillRoundRect(
    ctx,
    WIN_RECT.x,
    WIN_RECT.y,
    WIN_RECT.w,
    WIN_RECT.h,
    WIN_RADIUS,
    theme.bg,
  );

  // Clip entire Rex window interior to crisp 14px rounded corners
  ctx.save();
  roundRectPath(ctx, WIN_RECT.x, WIN_RECT.y, WIN_RECT.w, WIN_RECT.h, WIN_RADIUS);
  ctx.clip();

  // Real Rex Titlebar (no open sidebar by default)
  drawRexTitlebar(ctx, WIN_RECT, scene, theme, active);

  // Unified terminal workspace with 1px hairline dividers between split panes
  const contentRect: Rect = {
    x: WIN_RECT.x,
    y: WIN_RECT.y + TITLEBAR_H,
    w: WIN_RECT.w,
    h: Math.max(0, WIN_RECT.h - TITLEBAR_H),
  };

  ctx.fillStyle = dividerColor(theme);
  ctx.fillRect(contentRect.x, contentRect.y, contentRect.w, contentRect.h);

  const paneRects = computePaneRects(scene, contentRect);
  for (let i = 0; i < paneRects.length; i += 1) {
    const pane = scene.panes[i];
    const rect = paneRects[i];
    if (!pane || !rect) continue;
    drawPane(ctx, pane, rect, theme);
  }

  ctx.restore();

  // Subtle crisp 1px outer window rim
  drawWindowRim(ctx, WIN_RECT, theme);
}

export function rexLayerKey(
  scene: EvaluatedScene,
  theme: TerminalTheme,
  browserInFront: boolean,
  hardwareBezel = false,
  fontsReady = areVaporFontsReady(),
): string {
  let key = `${theme.id}\x1f${hardwareBezel ? 1 : 0}\x1f${browserInFront ? 1 : 0}\x1f${fontsReady ? 1 : 0}\x1f${scene.layout}\x1f${scene.hostLabel}`;
  for (let i = 0; i < scene.tabs.length; i += 1) {
    const tab = scene.tabs[i];
    if (!tab) continue;
    key += `\x1e${tab.label}\x1f${tab.active ? 1 : 0}\x1f${tab.osc7501}`;
  }
  for (let i = 0; i < scene.panes.length; i += 1) {
    const pane = scene.panes[i];
    if (!pane) continue;
    key += `\x1d${pane.title}\x1f${pane.focused ? 1 : 0}\x1f${pane.osc7501}\x1f${pane.tui.kind}`;
    const tui = pane.tui;
    switch (tui.kind) {
      case "claude": {
        key += `\x1f${tui.account}\x1f${tui.model}\x1f${tui.branch}\x1f${tui.costUsd}\x1f${Math.round(tui.contextPct)}\x1f${tui.inputDraft}\x1f${tui.cursorVisible ? 1 : 0}`;
        if (tui.statusBanner) {
          key += `\x1f${tui.statusBanner.tone}:${tui.statusBanner.text}`;
        }
        for (let j = 0; j < tui.messages.length; j += 1) {
          const msg = tui.messages[j];
          if (!msg) continue;
          key += `\x1c${msg.role}\x1f${msg.label ?? ""}\x1f${msg.tone ?? ""}\x1f${msg.text}`;
        }
        break;
      }
      case "codex": {
        key += `\x1f${tui.account}\x1f${tui.model}\x1f${tui.turnLabel}\x1f${Math.round(tui.quota5hPct)}\x1f${tui.resetCreditAvailable ? 1 : 0}\x1f${tui.filePath}\x1f${tui.prompt}`;
        if (tui.resetBanner) {
          key += `\x1f${tui.resetBanner.tone}:${tui.resetBanner.text}`;
        }
        for (let j = 0; j < tui.diff.length; j += 1) {
          const d = tui.diff[j];
          if (!d) continue;
          key += `\x1c${d.kind}\x1f${d.text}`;
        }
        break;
      }
      case "agy": {
        key += `\x1f${tui.account}\x1f${tui.model}\x1f${tui.activeTool}`;
        for (let j = 0; j < tui.steps.length; j += 1) {
          const s = tui.steps[j];
          if (!s) continue;
          key += `\x1c${s.status}\x1f${s.title}`;
        }
        for (let j = 0; j < tui.logLines.length; j += 1) {
          key += `\x1c${tui.logLines[j] ?? ""}`;
        }
        break;
      }
      case "vapor": {
        key += `\x1f${tui.daemonAddr}\x1f${Math.round(tui.pooledUsedPct)}\x1f${tui.activeSessions}\x1f${tui.readyAccounts}\x1f${tui.totalAccounts}\x1f${tui.swapEpoch}\x1f${tui.lastEvent}`;
        for (let j = 0; j < tui.rows.length; j += 1) {
          const r = tui.rows[j];
          if (!r) continue;
          key += `\x1c${r.accountId}\x1f${r.provider}\x1f${r.readiness}\x1f${Math.round(r.used5hPct)}\x1f${Math.round(r.used7dPct)}\x1f${r.lease}\x1f${r.selected ? 1 : 0}`;
        }
        break;
      }
    }
  }
  return key;
}

function acquireCacheSlot(
  slots: LayerCacheSlot[],
  maxSlots: number,
  key: string,
): { readonly hit: boolean; readonly slot: LayerCacheSlot } | undefined {
  for (let i = 0; i < slots.length; i += 1) {
    const existing = slots[i];
    if (existing && existing.key === key) {
      if (i !== slots.length - 1) {
        slots.splice(i, 1);
        slots.push(existing);
      }
      return { hit: true, slot: existing };
    }
  }
  if (typeof document === "undefined") return undefined;
  let slot: LayerCacheSlot;
  if (slots.length >= maxSlots) {
    slot = slots.shift()!;
    slot.key = key;
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    slot = { key, canvas };
  }
  slots.push(slot);
  return { hit: false, slot };
}

function getCachedWallpaper(
  theme: TerminalTheme,
  hardwareBezel: boolean,
): HTMLCanvasElement | undefined {
  const key = `${theme.id}:${hardwareBezel ? 1 : 0}`;
  const acquired = acquireCacheSlot(
    wallpaperCacheSlots,
    MAX_WALLPAPER_CACHE_SLOTS,
    key,
  );
  if (!acquired) return undefined;
  if (acquired.hit) return acquired.slot.canvas;

  const offCtx = acquired.slot.canvas.getContext("2d");
  if (!offCtx) return undefined;

  offCtx.save();
  offCtx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
  offCtx.imageSmoothingEnabled = true;
  offCtx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  if (hardwareBezel) {
    offCtx.fillStyle = "#050608";
    offCtx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }
  asymmetricRoundRectPath(offCtx, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 14, 9);
  offCtx.clip();
  drawMacWallpaper(offCtx, theme);
  drawWinDropShadow(offCtx, WIN_RECT, theme.mode === "dark");
  offCtx.restore();

  return acquired.slot.canvas;
}

function getCachedRexLayer(
  scene: EvaluatedScene,
  theme: TerminalTheme,
  hardwareBezel: boolean,
  browserInFront: boolean,
): HTMLCanvasElement | undefined {
  const key = rexLayerKey(scene, theme, browserInFront, hardwareBezel);
  const acquired = acquireCacheSlot(rexCacheSlots, MAX_REX_CACHE_SLOTS, key);
  if (!acquired) return undefined;
  if (acquired.hit) return acquired.slot.canvas;

  const wallpaperCanvas = getCachedWallpaper(theme, hardwareBezel);
  const offCtx = acquired.slot.canvas.getContext("2d");
  if (!wallpaperCanvas || !offCtx) return undefined;

  offCtx.save();
  offCtx.setTransform(1, 0, 0, 1, 0, 0);
  offCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  offCtx.drawImage(wallpaperCanvas, 0, 0);

  offCtx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
  offCtx.imageSmoothingEnabled = true;
  asymmetricRoundRectPath(offCtx, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 14, 9);
  offCtx.clip();
  renderRexWindowBody(offCtx, scene, theme, !browserInFront);
  offCtx.restore();

  return acquired.slot.canvas;
}

/* ============================================================================
 * Public Entrypoint
 * ========================================================================== */

/**
 * Renders an EvaluatedScene at HiDPI 2x (1920x1160 backing store) onto a 2D
 * canvas simulating a real macOS desktop with Menu Bar, MacBook Pro Camera
 * Notch, and a full-width Rex terminal window.
 */
export function renderSceneToCanvas(
  canvas: HTMLCanvasElement,
  scene: EvaluatedScene,
  theme: TerminalTheme,
  hardwareBezel = false,
  overlayPainter?: (ctx: CanvasRenderingContext2D) => void,
): void {
  if (canvas.width !== CANVAS_WIDTH) {
    canvas.width = CANVAS_WIDTH;
  }
  if (canvas.height !== CANVAS_HEIGHT) {
    canvas.height = CANVAS_HEIGHT;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const step = scene.coastalStep;
  const browserInFront = step && step.id !== "dispatch" && step.id !== "done";
  const cachedRexLayer =
    typeof ctx.drawImage === "function"
      ? getCachedRexLayer(scene, theme, hardwareBezel, Boolean(browserInFront))
      : undefined;

  ctx.save();
  if (cachedRexLayer) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.drawImage(cachedRexLayer, 0, 0);
    ctx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = true;
    asymmetricRoundRectPath(ctx, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 14, 9);
    ctx.clip();
  } else {
    ctx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
    ctx.imageSmoothingEnabled = true;
    // Only the physical MacBook needs a dark bezel behind the display mask.
    ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    if (hardwareBezel) {
      ctx.fillStyle = "#050608";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }
    // Clip entire macOS desktop/Rex render inside rounded MacBook Air screen corners
    // (14px top / 9px bottom in 960x580 logical space = 28px / 18px on 1920x1160 canvas)
    asymmetricRoundRectPath(ctx, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT, 14, 9);
    ctx.clip();
    drawMacWallpaper(ctx, theme);
    drawWinDropShadow(ctx, WIN_RECT, theme.mode === "dark");
    renderRexWindowBody(ctx, scene, theme, !browserInFront);
  }

  const vaporTrayX = drawMacMenuBarAndNotch(
    ctx,
    theme,
    Boolean(scene.menubar),
    browserInFront ? "Vapor Browser" : "Rex",
    scene.menubarUsageBars,
    scene.menubarPoolBadge,
  );

  // 3. Open Vapor macOS Menubar Popover hovering over Rex when present
  if (scene.menubar) {
    drawVaporMenubarPopover(ctx, scene.menubar, vaporTrayX);
  }

  if (overlayPainter) {
    overlayPainter(ctx);
  } else if (step) {
    if (browserInFront) {
      drawCoastalBrowser(ctx, step.id, scene.timeMs);
    }
    const notification = coastalNotification(step);
    if (notification) {
      const stepEnd = step.id === "handoff" ? 11000 : COASTAL_DURATION;
      const notifX = coastalMacNotificationX(step.start, stepEnd, scene.timeMs);
      if (notifX < 962) {
        ctx.textBaseline = "alphabetic";
        drawNotification(ctx, notification, notifX, 37, 315, 0.88);
      }
    }
  }

  ctx.restore();
}
