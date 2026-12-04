import type {
  AgyTuiState,
  ClaudeTuiState,
  CodexTuiState,
  EvaluatedScene,
  PaneTuiState,
  RexPane,
  RexTab,
  TerminalTheme,
  TuiKind,
  VaporPoolRow,
  VaporTuiState,
} from "../types.js";

/** Backing pixel dimensions (HiDPI 2x over a 960x580 logical grid). */
export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1160;

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 580;
const PIXEL_SCALE = CANVAS_WIDTH / LOGICAL_WIDTH;

const MONO_FONT = "'OpenMono Nerd', ui-monospace, 'SF Mono', Menlo, monospace";
const UI_FONT =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter', system-ui, sans-serif";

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

function monoFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${MONO_FONT}`;
}

function uiFont(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${UI_FONT}`;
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
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  const ellipsisWidth = ctx.measureText(ellipsis).width;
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
      if (ctx.measureText(next).width <= maxWidth) {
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

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  fg: string,
  bg: string,
  border: string | null,
  fontSize = 9,
  padX = 6,
  height = 15,
  useUiFont = false,
): number {
  ctx.font = useUiFont ? uiFont(fontSize, 600) : monoFont(fontSize, 600);
  const textW = ctx.measureText(text).width;
  const w = Math.ceil(textW + padX * 2);
  fillRoundRect(ctx, x, y, w, height, height / 2, bg);
  if (border) {
    strokeRoundRect(
      ctx,
      x + 0.5,
      y + 0.5,
      w - 1,
      height - 1,
      height / 2,
      border,
      1,
    );
  }
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + height / 2 + 0.5);
  return w;
}

function drawMiniProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  pct: number,
  fillColor: string,
  theme: TerminalTheme,
): void {
  const clamped = clamp(pct, 0, 100);
  fillRoundRect(ctx, x, y, w, h, h / 2, hexToRgba(theme.border, 0.72));
  const fillW = Math.max(clamped > 0 ? h : 0, (w * clamped) / 100);
  if (fillW > 0) {
    fillRoundRect(ctx, x, y, fillW, h, h / 2, fillColor);
  }
}

/**
 * Draws a ratatui-style rounded border box with an embedded title label on the top border.
 */
function drawTitledBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  titleColor: string,
  borderColor: string,
  bgColor: string,
  badge?: { readonly text: string; readonly fg: string; readonly bg: string },
): void {
  if (w <= 8 || h <= 8) return;
  const r = 6;
  fillRoundRect(ctx, x, y, w, h, r, bgColor);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r, borderColor, 1);

  if (title.length > 0) {
    ctx.font = monoFont(9, 700);
    const titleW = ctx.measureText(title).width;
    const badgeW = badge
      ? (() => {
          ctx.font = monoFont(7.5, 700);
          return Math.ceil(ctx.measureText(badge.text).width + 10);
        })()
      : 0;
    const totalLabelW = Math.min(
      w - 22,
      titleW + (badge ? badgeW + 8 : 0) + 12,
    );
    const labelX = x + 10;

    // Mask top border behind title + optional badge
    ctx.fillStyle = bgColor;
    ctx.fillRect(labelX - 3, y - 5, totalLabelW + 6, 10);

    ctx.font = monoFont(9, 700);
    ctx.fillStyle = titleColor;
    ctx.textBaseline = "middle";
    const fittedTitle = truncateText(
      ctx,
      title,
      Math.max(20, totalLabelW - (badge ? badgeW + 10 : 4)),
    );
    ctx.fillText(fittedTitle, labelX + 2, y + 0.5);

    if (badge) {
      const actualTitleW = ctx.measureText(fittedTitle).width;
      const bx = labelX + actualTitleW + 8;
      if (bx + badgeW < x + w - 10) {
        drawPill(
          ctx,
          bx,
          y - 6.5,
          badge.text,
          badge.fg,
          badge.bg,
          hexToRgba(badge.fg, 0.42),
          7.5,
          5,
          13,
        );
      }
    }
  }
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
): void {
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

  // Left: Apple logo + Rex File Edit View Window Help
  drawAppleLogoIcon(ctx, 18, midY - 0.5, textColor);

  const menuItems: readonly { readonly label: string; readonly bold?: boolean }[] = [
    { label: "Rex", bold: true },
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
    ctx.font = uiFont(11, item.bold ? 700 : 500);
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

  // Right: Wi-Fi + Battery 87% + Fri Dec 4  4:37 PM
  const timeText = "Fri Dec 4  4:37 PM";
  ctx.font = uiFont(10.5, 500);
  ctx.fillStyle = textColor;
  ctx.textBaseline = "middle";
  const timeW = ctx.measureText(timeText).width;
  const timeX = LOGICAL_WIDTH - timeW - 14;
  ctx.fillText(timeText, timeX, midY);

  // Battery icon + 87%
  const batX = timeX - 33;
  drawBatteryIcon(
    ctx,
    batX,
    midY - 5,
    87,
    textColor,
    isDark ? "#e2e8f0" : "#1e293b",
  );
  const pctText = "87%";
  ctx.font = uiFont(10, 500);
  const pctW = ctx.measureText(pctText).width;
  const pctX = batX - pctW - 5;
  ctx.fillStyle = isDark ? "rgba(244, 247, 252, 0.82)" : "rgba(15, 23, 42, 0.78)";
  ctx.fillText(pctText, pctX, midY);

  // Wi-Fi icon
  const wifiX = pctX - 18;
  drawWifiIcon(ctx, wifiX, midY - 0.5, textColor);
}

/* ============================================================================
 * 2. Real macOS Rex Unified Titlebar (No Open Sidebar by Default)
 * ========================================================================== */

function drawTrafficLights(
  ctx: CanvasRenderingContext2D,
  startX: number,
  cy: number,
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
    ctx.fillStyle = light.fill;
    ctx.fill();

    // Subtle 0.5px inner rim
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.25, 0, Math.PI * 2);
    ctx.strokeStyle = hexToRgba(light.rim, 0.68);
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
  ctx.font = uiFont(11.5, 500);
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
  drawTrafficLights(ctx, win.x + 18, midY);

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

      ctx.font = uiFont(11, isActive ? 600 : 500);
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
        ctx.font = uiFont(10.5, 600);
        const dotsW = ctx.measureText(dotsText).width;
        const dotsColor =
          tab.osc7501 === "blocked"
            ? theme.warn
            : tab.osc7501 === "error"
              ? theme.err
              : hexToRgba(theme.muted, 0.78);
        ctx.fillStyle = dotsColor;
        ctx.textBaseline = "middle";
        ctx.fillText(dotsText, tx + tabW - dotsW - 9, tabY + tabH / 2 + 0.5);

        // Active tab label
        ctx.font = uiFont(11, 600);
        ctx.fillStyle = theme.fg;
        ctx.fillText(
          truncateText(ctx, label, tabW - 34 - dotsW),
          tx + 24,
          tabY + tabH / 2 + 0.5,
        );
      } else {
        // Calm inactive tab
        ctx.font = uiFont(11, 500);
        ctx.fillStyle = hexToRgba(theme.muted, 0.86);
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

  ctx.font = uiFont(11, pane.focused ? 600 : 500);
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
 * 4. TUI Surfaces: Claude Code, Codex, Antigravity, vapor-tui
 * ========================================================================== */

function renderClaudeTui(
  ctx: CanvasRenderingContext2D,
  tui: ClaudeTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 9;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 7;

  // Header strip
  const headerH = 22;
  fillRoundRect(ctx, x, y, w, headerH, 5, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, headerH - 1, 5, theme.border, 1);

  const hMid = y + headerH / 2;
  const tagW = drawPill(
    ctx,
    x + 5,
    y + 3.5,
    "claude",
    theme.claude,
    hexToRgba(theme.claude, 0.16),
    hexToRgba(theme.claude, 0.4),
    8.5,
    6,
    15,
  );

  // Right context % + cost
  const ctxLabel = `${Math.round(tui.contextPct)}%`;
  ctx.font = monoFont(9, 500);
  const rightStr = w > 310 ? `${tui.costUsd} · ctx ${ctxLabel}` : `ctx ${ctxLabel}`;
  const rightW = ctx.measureText(rightStr).width;
  const barW = w > 360 ? 38 : 0;
  const rightStartX = x + w - rightW - barW - (barW > 0 ? 14 : 8);

  if (barW > 0) {
    drawMiniProgressBar(
      ctx,
      x + w - rightW - barW - 14,
      hMid - 2.2,
      barW,
      4.5,
      tui.contextPct,
      tui.contextPct >= 85 ? theme.err : tui.contextPct >= 65 ? theme.warn : theme.ok,
      theme,
    );
  }
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = "middle";
  ctx.fillText(rightStr, x + w - rightW - 7, hMid + 0.5);

  const metaX = x + 10 + tagW;
  const midAvail = rightStartX - metaX - 6;
  if (midAvail > 36) {
    ctx.font = monoFont(9, 400);
    ctx.fillStyle = theme.fg;
    const meta =
      w > 430
        ? `${tui.model} · ${tui.account} · ⎇ ${tui.branch}`
        : `${tui.model} · ${tui.account}`;
    ctx.fillText(truncateText(ctx, meta, midAvail), metaX, hMid + 0.5);
  }

  y += headerH + 7;

  // Optional status banner
  if (tui.statusBanner) {
    const bCol = toneColor(tui.statusBanner.tone, theme);
    const bannerH = 21;
    fillRoundRect(ctx, x, y, w, bannerH, 5, hexToRgba(bCol, 0.13));
    fillRoundRect(ctx, x, y, 3, bannerH, 1.5, bCol);
    drawStatusDot(ctx, x + 11, y + bannerH / 2, 2.6, bCol, false);
    ctx.font = monoFont(9, 600);
    ctx.fillStyle = bCol;
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, tui.statusBanner.text, w - 24),
      x + 19,
      y + bannerH / 2 + 0.5,
    );
    y += bannerH + 7;
  }

  // Reserve bottom rounded ❯ prompt box
  const inputH = 27;
  const inputY = body.y + body.h - inputH - 7;
  const messagesMaxY = inputY - 7;

  // Messages
  const lineH = 14;
  for (const msg of tui.messages) {
    if (y + lineH > messagesMaxY) break;

    if (msg.role === "user") {
      ctx.font = monoFont(9.5, 500);
      const lines = wrapText(ctx, msg.text, w - 26, 3);
      const boxH = lines.length * lineH + 8;
      if (y + boxH > messagesMaxY) break;
      fillRoundRect(ctx, x, y, w, boxH, 6, hexToRgba(theme.selection, 0.65));
      fillRoundRect(ctx, x, y, 2.5, boxH, 1.5, theme.accent);
      ctx.fillStyle = theme.accent;
      ctx.textBaseline = "top";
      ctx.fillText("❯", x + 8, y + 4);
      ctx.fillStyle = theme.fg;
      for (let i = 0; i < lines.length; i += 1) {
        ctx.fillText(lines[i] ?? "", x + 20, y + 4 + i * lineH);
      }
      y += boxH + 6;
    } else if (msg.role === "tool") {
      // Authentic Claude Code ● Read / ● Edit / ● Bash + ⎿ output row
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.ok;
      const rawLabel = msg.label ?? "Read";
      const firstSpace = rawLabel.indexOf(" ");
      const toolVerb = firstSpace > 0 ? rawLabel.slice(0, firstSpace) : rawLabel;
      const toolArg = firstSpace > 0 ? rawLabel.slice(firstSpace + 1) : "";

      const rowH = 29;
      if (y + rowH > messagesMaxY) break;

      // Top line: ● Edit crates/vapor-pty/src/handoff.rs
      drawStatusDot(ctx, x + 5, y + 6.5, 3, col, false);
      ctx.font = monoFont(9.5, 700);
      ctx.fillStyle = theme.fg;
      ctx.textBaseline = "middle";
      ctx.fillText(toolVerb, x + 13, y + 6.5);
      const verbW = ctx.measureText(toolVerb).width;

      if (toolArg.length > 0) {
        ctx.font = monoFont(9, 400);
        ctx.fillStyle = theme.muted;
        ctx.fillText(
          truncateText(ctx, `(${toolArg})`, w - verbW - 22),
          x + 17 + verbW,
          y + 6.5,
        );
      }

      // Second line: ⎿ detail text
      ctx.font = monoFont(9, 400);
      ctx.fillStyle = hexToRgba(theme.muted, 0.78);
      ctx.fillText("⎿", x + 11, y + 20);
      ctx.fillStyle = msg.tone ? col : theme.muted;
      ctx.fillText(truncateText(ctx, msg.text, w - 28), x + 23, y + 20);

      y += rowH + 4;
    } else if (msg.role === "system") {
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.muted;
      const rowH = 18;
      if (y + rowH > messagesMaxY) break;
      let textX = x + 4;
      if (msg.label) {
        const pw = drawPill(
          ctx,
          x,
          y + 1.5,
          msg.label,
          col,
          hexToRgba(col, 0.14),
          hexToRgba(col, 0.35),
          8,
          5,
          14,
        );
        textX = x + pw + 7;
      }
      ctx.font = monoFont(9, 500);
      ctx.fillStyle = col;
      ctx.textBaseline = "middle";
      ctx.fillText(
        truncateText(ctx, msg.text, x + w - textX - 4),
        textX,
        y + rowH / 2,
      );
      y += rowH + 4;
    } else {
      // assistant
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.fg;
      ctx.font = monoFont(9.5, 400);
      const prefix = msg.label ? `${msg.label}: ` : "";
      const lines = wrapText(ctx, `${prefix}${msg.text}`, w - 18, 4);
      const blockH = lines.length * lineH;
      if (y + lineH > messagesMaxY) break;
      drawStatusDot(ctx, x + 5, y + 6, 3, theme.claude, false);
      ctx.fillStyle = col;
      ctx.textBaseline = "top";
      for (let i = 0; i < lines.length; i += 1) {
        if (y + (i + 1) * lineH > messagesMaxY) break;
        ctx.fillText(lines[i] ?? "", x + 14, y + i * lineH);
      }
      y += blockH + 5;
    }
  }

  // Rounded ❯ prompt box
  if (inputY > body.y + 38) {
    fillRoundRect(ctx, x, inputY, w, inputH, 7, theme.surface);
    strokeRoundRect(
      ctx,
      x + 0.5,
      inputY + 0.5,
      w - 1,
      inputH - 1,
      7,
      hexToRgba(theme.claude, 0.45),
      1,
    );
    const inMid = inputY + inputH / 2;
    ctx.font = monoFont(10.5, 700);
    ctx.fillStyle = theme.claude;
    ctx.textBaseline = "middle";
    ctx.fillText("❯", x + 9, inMid + 0.5);

    const hint = w > 280 ? "esc · /compact" : "";
    ctx.font = monoFont(8.5, 400);
    const hintW = hint.length > 0 ? ctx.measureText(hint).width + 12 : 0;
    if (hint.length > 0) {
      ctx.fillStyle = hexToRgba(theme.muted, 0.78);
      ctx.fillText(hint, x + w - hintW + 4, inMid + 0.5);
    }

    ctx.font = monoFont(10, 400);
    const draft = truncateText(ctx, tui.inputDraft, w - 34 - hintW);
    ctx.fillStyle = draft.length > 0 ? theme.fg : theme.muted;
    ctx.fillText(
      draft.length > 0 ? draft : "Type a message…",
      x + 22,
      inMid + 0.5,
    );

    if (tui.cursorVisible) {
      const textW = draft.length > 0 ? ctx.measureText(draft).width : 0;
      const curX = Math.min(x + w - hintW - 10, x + 23 + textW);
      fillRoundRect(ctx, curX, inMid - 6, 6, 12.5, 1.5, theme.cursor);
    }
  }
}

function renderCodexTui(
  ctx: CanvasRenderingContext2D,
  tui: CodexTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 9;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 7;

  // Header strip
  const headerH = 22;
  fillRoundRect(ctx, x, y, w, headerH, 5, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, headerH - 1, 5, theme.border, 1);

  const hMid = y + headerH / 2;
  const tagW = drawPill(
    ctx,
    x + 5,
    y + 3.5,
    "codex",
    theme.codex,
    hexToRgba(theme.codex, 0.16),
    hexToRgba(theme.codex, 0.4),
    8.5,
    6,
    15,
  );

  let rightEdge = x + w - 7;
  const quotaStr = `5h ${Math.round(tui.quota5hPct)}%`;
  ctx.font = monoFont(9, 500);
  const quotaW = ctx.measureText(quotaStr).width;
  ctx.fillStyle = tui.quota5hPct >= 85 ? theme.warn : theme.muted;
  ctx.textBaseline = "middle";
  ctx.fillText(quotaStr, rightEdge - quotaW, hMid + 0.5);
  rightEdge -= quotaW + 6;

  if (w > 320) {
    const barW = 38;
    drawMiniProgressBar(
      ctx,
      rightEdge - barW,
      hMid - 2.2,
      barW,
      4.5,
      tui.quota5hPct,
      tui.quota5hPct >= 90 ? theme.err : tui.quota5hPct >= 70 ? theme.warn : theme.codex,
      theme,
    );
    rightEdge -= barW + 7;
  }

  if (tui.resetCreditAvailable && w > 350) {
    const badge = "✦ reset credit";
    ctx.font = monoFont(8, 600);
    const bw = Math.ceil(ctx.measureText(badge).width + 10);
    drawPill(
      ctx,
      rightEdge - bw,
      y + 4,
      badge,
      theme.ok,
      hexToRgba(theme.ok, 0.16),
      hexToRgba(theme.ok, 0.42),
      8,
      5,
      14,
    );
    rightEdge -= bw + 7;
  }

  const metaX = x + 10 + tagW;
  const midAvail = rightEdge - metaX - 6;
  if (midAvail > 36) {
    ctx.font = monoFont(9, 400);
    ctx.fillStyle = theme.fg;
    const meta =
      w > 440
        ? `${tui.model} · ${tui.account} · ${tui.turnLabel}`
        : `${tui.model} · ${tui.turnLabel}`;
    ctx.fillText(truncateText(ctx, meta, midAvail), metaX, hMid + 0.5);
  }

  y += headerH + 6;

  // Optional reset banner
  if (tui.resetBanner) {
    const bCol = toneColor(tui.resetBanner.tone, theme);
    const bannerH = 21;
    fillRoundRect(ctx, x, y, w, bannerH, 5, hexToRgba(bCol, 0.14));
    fillRoundRect(ctx, x, y, 3, bannerH, 1.5, bCol);
    drawStatusDot(ctx, x + 11, y + bannerH / 2, 2.6, bCol, false);
    ctx.font = monoFont(9, 600);
    ctx.fillStyle = bCol;
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, tui.resetBanner.text, w - 24),
      x + 19,
      y + bannerH / 2 + 0.5,
    );
    y += bannerH + 6;
  }

  // Count additions / deletions for diff header
  let additions = 0;
  let deletions = 0;
  for (const line of tui.diff) {
    if (line.kind === "add") additions += 1;
    else if (line.kind === "del") deletions += 1;
  }

  // Reserve prompt footer
  const promptH = 26;
  const promptY = body.y + body.h - promptH - 7;
  const diffMaxY = promptY - 6;

  // Rounded Diff Card
  const diffBoxH = Math.max(0, diffMaxY - y);
  if (diffBoxH > 32) {
    fillRoundRect(ctx, x, y, w, diffBoxH, 6, hexToRgba(theme.surface, 0.52));
    strokeRoundRect(
      ctx,
      x + 0.5,
      y + 0.5,
      w - 1,
      diffBoxH - 1,
      6,
      theme.border,
      1,
    );

    const fileBarH = 20;
    ctx.save();
    roundRectPath(ctx, x, y, w, diffBoxH, 6);
    ctx.clip();

    ctx.fillStyle = hexToRgba(theme.surface, 0.92);
    ctx.fillRect(x, y, w, fileBarH);
    ctx.fillStyle = theme.border;
    ctx.fillRect(x, y + fileBarH - 1, w, 1);

    const fMid = y + fileBarH / 2;
    const delStr = `-${deletions}`;
    const addStr = `+${additions}`;
    ctx.font = monoFont(8.5, 600);
    const delW = ctx.measureText(delStr).width;
    const addW = ctx.measureText(addStr).width;
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.err;
    ctx.fillText(delStr, x + w - delW - 8, fMid + 0.5);
    ctx.fillStyle = theme.ok;
    ctx.fillText(addStr, x + w - delW - addW - 14, fMid + 0.5);

    ctx.font = monoFont(9, 600);
    ctx.fillStyle = theme.info;
    ctx.fillText(
      truncateText(ctx, `Δ ${tui.filePath}`, w - delW - addW - 30),
      x + 8,
      fMid + 0.5,
    );

    const rowH = 14.5;
    let dy = y + fileBarH + 3;
    ctx.font = monoFont(9, 400);

    for (const line of tui.diff) {
      if (dy + rowH > y + diffBoxH - 2) break;

      let gutter = " ";
      if (line.kind === "add") {
        ctx.fillStyle = hexToRgba(theme.ok, 0.14);
        ctx.fillRect(x + 1, dy, w - 2, rowH);
        ctx.fillStyle = theme.ok;
        gutter = "+";
      } else if (line.kind === "del") {
        ctx.fillStyle = hexToRgba(theme.err, 0.14);
        ctx.fillRect(x + 1, dy, w - 2, rowH);
        ctx.fillStyle = theme.err;
        gutter = "-";
      } else if (line.kind === "hunk") {
        ctx.fillStyle = hexToRgba(theme.info, 0.12);
        ctx.fillRect(x + 1, dy, w - 2, rowH);
        ctx.fillStyle = theme.info;
        gutter = "@";
      } else {
        ctx.fillStyle = theme.muted;
      }

      const midRow = dy + rowH / 2 + 0.5;
      ctx.fillText(gutter, x + 7, midRow);
      ctx.fillText(truncateText(ctx, line.text, w - 24), x + 17, midRow);
      dy += rowH;
    }
    ctx.restore();
  }

  // Bottom prompt bar
  if (promptY > body.y + 38) {
    fillRoundRect(ctx, x, promptY, w, promptH, 7, theme.surface);
    strokeRoundRect(
      ctx,
      x + 0.5,
      promptY + 0.5,
      w - 1,
      promptH - 1,
      7,
      hexToRgba(theme.codex, 0.42),
      1,
    );
    const pMid = promptY + promptH / 2;
    ctx.font = monoFont(10.5, 700);
    ctx.fillStyle = theme.codex;
    ctx.textBaseline = "middle";
    ctx.fillText("›", x + 9, pMid + 0.5);

    const hint = w > 260 ? "⏎ apply · esc" : "";
    ctx.font = monoFont(8.5, 400);
    const hintW = hint.length > 0 ? ctx.measureText(hint).width + 12 : 0;
    if (hint.length > 0) {
      ctx.fillStyle = hexToRgba(theme.muted, 0.78);
      ctx.fillText(hint, x + w - hintW + 4, pMid + 0.5);
    }

    ctx.font = monoFont(9.5, 400);
    ctx.fillStyle = theme.fg;
    ctx.fillText(
      truncateText(ctx, tui.prompt, w - 28 - hintW),
      x + 20,
      pMid + 0.5,
    );
  }
}

type ParsedAgyLine =
  | { readonly kind: "prompt"; readonly text: string }
  | { readonly kind: "thought"; readonly text: string }
  | {
      readonly kind: "tool";
      readonly tone: "ok" | "accent" | "warn";
      readonly text: string;
      readonly hint?: string | undefined;
    };

function classifyAgyLogLine(raw: string): ParsedAgyLine {
  const trimmed = raw.trim();
  if (trimmed.startsWith("> ") || trimmed.startsWith("❯ ")) {
    return { kind: "prompt", text: trimmed.slice(2).trim() };
  }
  if (trimmed.startsWith("○ ") || trimmed.startsWith("Thought ")) {
    const clean = trimmed.startsWith("○ ") ? trimmed.slice(2).trim() : trimmed;
    return { kind: "thought", text: clean };
  }
  if (trimmed.startsWith("● ")) {
    const clean = trimmed.slice(2).trim();
    const isRunning = /^running\b/i.test(clean);
    const expandIdx = clean.indexOf("(ctrl+o");
    if (expandIdx > 0) {
      return {
        kind: "tool",
        tone: isRunning ? "accent" : "ok",
        text: clean.slice(0, expandIdx).trim(),
        hint: clean.slice(expandIdx).trim(),
      };
    }
    return {
      kind: "tool",
      tone: isRunning ? "accent" : "ok",
      text: clean,
    };
  }
  const withoutTs = trimmed.replace(/^\[\d{2}:\d{2}\]\s*/, "");
  return {
    kind: "tool",
    tone: /pass|valid|green|done|ok|edited|ran/i.test(withoutTs) ? "ok" : "accent",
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
  const padX = 12;
  const x = body.x + padX;
  const w = Math.max(0, body.w - padX * 2);

  // Reserve bottom hairline + input (> █) + clean footer
  const footerH = 18;
  const inputH = 22;
  const footerY = body.y + body.h - footerH - 4;
  const inputY = footerY - inputH;
  const transcriptMaxY = inputY - 6;

  let y = body.y + 10;
  const lineH = 16;

  const parsedLogs = tui.logLines.map(classifyAgyLogLine);
  const hasExplicitPrompt = parsedLogs.some((l) => l.kind === "prompt");
  const hasExplicitThought = parsedLogs.some((l) => l.kind === "thought");

  const promptColor = isDark ? "#6b9eff" : "#2563eb";
  const drawPromptText = (text: string): void => {
    ctx.font = monoFont(10.5, 500);
    const lines = wrapText(ctx, text, w, 2);
    ctx.fillStyle = promptColor;
    ctx.textBaseline = "top";
    for (const line of lines) {
      if (y + lineH > transcriptMaxY) return;
      ctx.fillText(line, x, y);
      y += lineH;
    }
    y += 4;
  };

  const drawThoughtLine = (text: string): void => {
    if (y + lineH > transcriptMaxY) return;
    ctx.font = monoFont(10, 400);
    ctx.fillStyle = hexToRgba(theme.muted, 0.86);
    ctx.textBaseline = "middle";
    ctx.fillText("○", x, y + lineH / 2);
    ctx.fillText(truncateText(ctx, text, w - 16), x + 14, y + lineH / 2);
    y += lineH + 3;
  };

  const drawToolLine = (
    tone: "ok" | "accent" | "warn",
    text: string,
    hint?: string,
  ): void => {
    if (y + lineH > transcriptMaxY) return;
    const dotCol =
      tone === "ok"
        ? theme.ok
        : tone === "warn"
          ? theme.warn
          : theme.accent;
    drawStatusDot(ctx, x + 3.5, y + lineH / 2, 2.8, dotCol, false);

    ctx.font = monoFont(10, 400);
    ctx.textBaseline = "middle";
    const hintW = hint ? ctx.measureText(` ${hint}`).width : 0;
    const availTextW = Math.max(24, w - 16 - hintW);
    const fitted = truncateText(ctx, text, availTextW);
    ctx.fillStyle = theme.fg;
    ctx.fillText(fitted, x + 14, y + lineH / 2);

    if (hint) {
      const textW = ctx.measureText(fitted).width;
      if (x + 14 + textW + hintW <= x + w) {
        ctx.fillStyle = hexToRgba(theme.muted, 0.8);
        ctx.fillText(` ${hint}`, x + 14 + textW, y + lineH / 2);
      }
    }
    y += lineH + 3;
  };

  // 1. Blue-tinted user prompt text
  if (!hasExplicitPrompt) {
    const fallbackPrompt = tui.steps[0]?.title
      ? `${tui.steps[0].title} and verify deterministic OSC 7501 transitions`
      : "Verify workspace changes and run checks";
    drawPromptText(fallbackPrompt);
  }

  // 2. Muted thought line
  if (!hasExplicitThought) {
    drawThoughtLine("Thought for 14.9s (...)");
  }

  // 3. Parsed transcript lines
  for (const entry of parsedLogs) {
    if (y + lineH > transcriptMaxY) break;
    if (entry.kind === "prompt") {
      drawPromptText(entry.text);
    } else if (entry.kind === "thought") {
      drawThoughtLine(entry.text);
    } else {
      drawToolLine(entry.tone, entry.text, entry.hint);
    }
  }

  const doneCount = tui.steps.filter((s) => s.status === "done").length;
  if (
    doneCount > 0 &&
    !parsedLogs.some((l) => l.kind === "tool" && /^Ran |^Edited /.test(l.text))
  ) {
    drawToolLine("ok", `Ran ${Math.max(2, doneCount)} commands`);
  }

  // 4. Clean flat step checklist (✓ green, ◐ accent, ○ muted)
  y += 2;
  const stepRowH = 16;
  for (const step of tui.steps) {
    if (y + stepRowH > transcriptMaxY) break;
    const glyph =
      step.status === "done" ? "✓" : step.status === "active" ? "◐" : "○";
    const glyphCol =
      step.status === "done"
        ? theme.ok
        : step.status === "active"
          ? theme.accent
          : hexToRgba(theme.muted, 0.72);

    ctx.font = monoFont(10.5, 700);
    ctx.fillStyle = glyphCol;
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, x, y + stepRowH / 2);

    ctx.font = monoFont(10, step.status === "active" ? 600 : 400);
    ctx.fillStyle =
      step.status === "active"
        ? theme.fg
        : hexToRgba(theme.muted, step.status === "pending" ? 0.72 : 0.92);
    ctx.fillText(
      truncateText(ctx, step.title, w - 16),
      x + 14,
      y + stepRowH / 2,
    );
    y += stepRowH + 2;
  }

  // 5. Active running / completed tool line
  const activeTrimmed = tui.activeTool.trim();
  if (activeTrimmed.length > 0 && y + lineH <= transcriptMaxY) {
    y += 3;
    const isIdle = /^idle\b/i.test(activeTrimmed);
    if (isIdle) {
      drawToolLine("ok", `Edited 3 files · ${activeTrimmed}`);
    } else {
      drawToolLine("accent", `Running (${activeTrimmed})`, "(ctrl+o to expand)");
    }
  }

  // 6. Thin hairline separator above bottom input (> █)
  if (inputY > body.y + 24) {
    ctx.fillStyle = dividerColor(theme);
    ctx.fillRect(body.x, inputY, body.w, 1);

    const inMid = inputY + inputH / 2 + 1;
    ctx.font = monoFont(11, 600);
    ctx.fillStyle = theme.muted;
    ctx.textBaseline = "middle";
    ctx.fillText(">", x, inMid);

    // Block cursor █
    fillRoundRect(
      ctx,
      x + 13,
      inMid - 6,
      6.5,
      12,
      1,
      hexToRgba(theme.fg, 0.86),
    );
  }

  // 7. Clean bottom footer: esc to cancel (left) | auto · Gemini 4 Neon · medium (right, warm amber/muted)
  if (footerY > body.y + 42) {
    const fMid = footerY + footerH / 2;
    ctx.font = monoFont(9.5, 400);
    ctx.textBaseline = "middle";

    ctx.fillStyle = hexToRgba(theme.muted, 0.82);
    ctx.fillText("esc to cancel", x, fMid);

    const modelText = `auto · ${formatAgyModel(tui.model)} · medium`;
    const modelW = ctx.measureText(modelText).width;
    ctx.fillStyle = isDark ? "#c99a5b" : "#9a6b24";
    const fittedModel = truncateText(ctx, modelText, Math.max(40, w - 92));
    const actualW = Math.min(modelW, ctx.measureText(fittedModel).width);
    ctx.fillText(fittedModel, x + w - actualW, fMid);
  }
}

function deriveResetCountdown(row: VaporPoolRow): string {
  if (row.readiness === "RESETTING") return "now";
  if (row.readiness === "LIMITED") return "1h12m";
  const mins = Math.max(18, Math.round((100 - clamp(row.used5hPct, 0, 100)) * 2.8));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h${String(m).padStart(2, "0")}m` : `${m}m`;
}

function renderVaporTui(
  ctx: CanvasRenderingContext2D,
  tui: VaporTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 9;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 10;

  // 1. Rounded-border VAPOR header box with KITTY GFX pill + smooth gradient capacity gauge
  const headerBoxH = 54;
  drawTitledBox(
    ctx,
    x,
    y,
    w,
    headerBoxH,
    "VAPOR",
    theme.accent,
    theme.border,
    hexToRgba(theme.surface, 0.72),
    {
      text: "KITTY GFX",
      fg: theme.info,
      bg: hexToRgba(theme.info, 0.16),
    },
  );

  // Inside header row 1: daemonAddr + epoch / ready telemetry
  const r1Y = y + 15;
  const statsStr = `${tui.readyAccounts}/${tui.totalAccounts} ready · ${tui.activeSessions} sess · ep#${tui.swapEpoch}`;
  ctx.font = monoFont(8.5, 500);
  const fittedStats = truncateText(ctx, statsStr, w * 0.62);
  const statsW = ctx.measureText(fittedStats).width;
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = "middle";
  ctx.fillText(fittedStats, x + w - statsW - 10, r1Y);

  const addrAvail = w - statsW - 28;
  if (addrAvail > 48) {
    drawStatusDot(ctx, x + 12, r1Y, 2.8, theme.ok, true);
    ctx.font = monoFont(8.5, 500);
    ctx.fillStyle = theme.fg;
    ctx.fillText(truncateText(ctx, tui.daemonAddr, addrAvail - 10), x + 20, r1Y);
  }

  // Inside header row 2: Smooth gradient Kitty Graphics capacity gauge
  const gaugeY = y + 29;
  const gaugeH = 15;
  const pctStr = `${Math.round(tui.pooledUsedPct)}%`;
  ctx.font = monoFont(9, 700);
  const pctW = ctx.measureText(pctStr).width;
  const gaugeX = x + 10;
  const gaugeW = Math.max(60, w - pctW - 28);

  fillRoundRect(ctx, gaugeX, gaugeY, gaugeW, gaugeH, 7.5, theme.bg);
  strokeRoundRect(
    ctx,
    gaugeX + 0.5,
    gaugeY + 0.5,
    gaugeW - 1,
    gaugeH - 1,
    7.5,
    theme.border,
    1,
  );

  const innerX = gaugeX + 2;
  const innerY = gaugeY + 2;
  const innerW = gaugeW - 4;
  const innerH = gaugeH - 4;
  const usedRatio = clamp(tui.pooledUsedPct / 100, 0, 1);
  const fillW = Math.max(usedRatio > 0 ? innerH : 0, innerW * usedRatio);

  if (fillW > 0) {
    const grad = ctx.createLinearGradient(innerX, innerY, innerX + innerW, innerY);
    grad.addColorStop(0.0, theme.ok);
    grad.addColorStop(0.45, theme.accent);
    grad.addColorStop(0.78, theme.warn);
    grad.addColorStop(1.0, theme.err);

    ctx.save();
    roundRectPath(ctx, innerX, innerY, fillW, innerH, innerH / 2);
    ctx.clip();
    ctx.fillStyle = grad;
    ctx.fillRect(innerX, innerY, fillW, innerH);

    const sheen = ctx.createLinearGradient(0, innerY, 0, innerY + innerH);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.30)");
    sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.04)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0.16)");
    ctx.fillStyle = sheen;
    ctx.fillRect(innerX, innerY, fillW, innerH);
    ctx.restore();
  }

  // Quartile ticks
  ctx.fillStyle = hexToRgba(theme.bg, 0.45);
  for (const frac of [0.25, 0.5, 0.75]) {
    ctx.fillRect(innerX + innerW * frac, innerY + 1, 1, innerH - 2);
  }

  ctx.font = monoFont(9, 700);
  ctx.fillStyle = tui.pooledUsedPct >= 85 ? theme.warn : theme.fg;
  ctx.textBaseline = "middle";
  ctx.fillText(pctStr, gaugeX + gaugeW + 8, gaugeY + gaugeH / 2 + 0.5);

  y += headerBoxH + 11;

  // 3. Reserve bottom Active Sessions / keybind footer box
  const footerH = 28;
  const footerY = body.y + body.h - footerH - 7;
  const poolBoxH = Math.max(44, footerY - y - 9);

  // 2. Rounded "Account Pool & Quota" box
  drawTitledBox(
    ctx,
    x,
    y,
    w,
    poolBoxH,
    "Account Pool & Quota",
    theme.fg,
    theme.border,
    hexToRgba(theme.surface, 0.42),
  );

  // Strictly clip pool table inside rounded box
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, w - 2, poolBoxH - 2, 5);
  ctx.clip();

  const innerLeft = x + 8;
  const innerRight = x + w - 8;
  const tw = innerRight - innerLeft;

  const fullCols = tw >= 460;
  const midCols = tw >= 340;

  // Responsive column X positions
  const colRank = innerLeft;
  const colProv = innerLeft + 18;
  const colAcc = innerLeft + (fullCols ? 74 : 68);
  const colReadiness = innerLeft + Math.floor(tw * (fullCols ? 0.34 : midCols ? 0.42 : 0.46));
  const col5h = innerLeft + Math.floor(tw * (fullCols ? 0.51 : midCols ? 0.67 : 0.74));
  const col7d = innerLeft + Math.floor(tw * 0.67);
  const colSess = innerLeft + Math.floor(tw * (fullCols ? 0.82 : 0.87));
  const colReset = innerLeft + Math.floor(tw * 0.905);

  let ty = y + 16;
  ctx.font = monoFont(8, 700);
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = "middle";
  ctx.fillText("#", colRank, ty);
  ctx.fillText("Provider", colProv, ty);
  ctx.fillText("Account", colAcc, ty);
  ctx.fillText("Readiness", colReadiness, ty);
  ctx.fillText("5h Usage", col5h, ty);
  if (fullCols) {
    ctx.fillText("7d Usage", col7d, ty);
    ctx.fillText("Sess", colSess, ty);
    ctx.fillText("Reset", colReset, ty);
  } else if (midCols) {
    ctx.fillText("Sess", colSess, ty);
  }

  ty += 9;
  ctx.fillStyle = hexToRgba(theme.border, 0.85);
  ctx.fillRect(innerLeft, ty, tw, 1);
  ty += 4;

  const rowH = 21;
  const tableBottom = y + poolBoxH - 4;

  for (let i = 0; i < tui.rows.length; i += 1) {
    const row = tui.rows[i];
    if (!row) continue;
    if (ty + rowH > tableBottom) break;

    const rMid = ty + rowH / 2;

    if (row.selected) {
      fillRoundRect(
        ctx,
        innerLeft - 3,
        ty,
        tw + 6,
        rowH,
        5,
        hexToRgba(theme.selection, 0.82),
      );
      fillRoundRect(ctx, innerLeft - 3, ty, 2.5, rowH, 1.25, theme.accent);
    }

    // # Rank
    ctx.font = monoFont(8.5, row.selected ? 700 : 500);
    ctx.fillStyle = row.selected ? theme.accent : theme.muted;
    ctx.textBaseline = "middle";
    ctx.fillText(row.selected ? "▸" : String(i + 1), colRank, rMid + 0.5);

    // Provider colored pill
    const pCol = providerColor(row.provider, theme);
    drawPill(
      ctx,
      colProv,
      ty + 3.5,
      row.provider,
      pCol,
      hexToRgba(pCol, 0.16),
      hexToRgba(pCol, 0.38),
      7.5,
      5,
      14,
    );

    // Account ID
    ctx.font = monoFont(9, row.selected ? 600 : 400);
    ctx.fillStyle = theme.fg;
    ctx.fillText(
      truncateText(ctx, row.accountId, colReadiness - colAcc - 6),
      colAcc,
      rMid + 0.5,
    );

    // Readiness pill
    const rCol = readinessColor(row.readiness, theme);
    drawPill(
      ctx,
      colReadiness,
      ty + 3.5,
      row.readiness,
      rCol,
      hexToRgba(rCol, 0.16),
      hexToRgba(rCol, 0.4),
      7.5,
      5,
      14,
    );

    // 5h Usage bar + %
    const barW5 = fullCols ? 34 : 24;
    const p5 = Math.round(row.used5hPct);
    drawMiniProgressBar(
      ctx,
      col5h,
      rMid - 2,
      barW5,
      4,
      p5,
      p5 >= 88 ? theme.err : p5 >= 68 ? theme.warn : theme.ok,
      theme,
    );
    ctx.font = monoFont(8.5, 500);
    ctx.fillStyle = p5 >= 88 ? theme.err : p5 >= 68 ? theme.warn : theme.muted;
    ctx.fillText(`${p5}%`, col5h + barW5 + 4, rMid + 0.5);

    if (fullCols) {
      // 7d Usage bar + %
      const barW7 = 32;
      const p7 = Math.round(row.used7dPct);
      drawMiniProgressBar(
        ctx,
        col7d,
        rMid - 2,
        barW7,
        4,
        p7,
        p7 >= 88 ? theme.err : p7 >= 68 ? theme.warn : theme.info,
        theme,
      );
      ctx.fillStyle = theme.muted;
      ctx.fillText(`${p7}%`, col7d + barW7 + 4, rMid + 0.5);

      // Sess
      ctx.fillStyle = row.lease !== "—" ? theme.fg : theme.muted;
      ctx.fillText(
        truncateText(ctx, row.lease, colReset - colSess - 4),
        colSess,
        rMid + 0.5,
      );

      // Reset countdown
      ctx.fillStyle = row.readiness === "RESETTING" ? theme.info : theme.muted;
      ctx.fillText(
        truncateText(ctx, deriveResetCountdown(row), innerRight - colReset),
        colReset,
        rMid + 0.5,
      );
    } else if (midCols) {
      ctx.fillStyle = row.lease !== "—" ? theme.fg : theme.muted;
      ctx.fillText(
        truncateText(ctx, row.lease, innerRight - colSess),
        colSess,
        rMid + 0.5,
      );
    }

    ty += rowH + 2;
  }

  ctx.restore();

  // Active Sessions & keybind footer
  if (footerY > body.y + 70) {
    fillRoundRect(ctx, x, footerY, w, footerH, 6, theme.surface);
    strokeRoundRect(
      ctx,
      x + 0.5,
      footerY + 0.5,
      w - 1,
      footerH - 1,
      6,
      theme.border,
      1,
    );

    const fMid = footerY + footerH / 2;
    const sessBadge = `Active Sessions ${tui.activeSessions}`;
    const sessW = drawPill(
      ctx,
      x + 6,
      footerY + 6.5,
      sessBadge,
      theme.accent,
      hexToRgba(theme.accent, 0.15),
      hexToRgba(theme.accent, 0.36),
      8,
      6,
      15,
    );

    const keysText = w > 420 ? "j/k · s swap · r sync · q" : "j/k · s · q";
    ctx.font = monoFont(8.5, 500);
    const keysW = ctx.measureText(keysText).width;
    ctx.fillStyle = hexToRgba(theme.muted, 0.84);
    ctx.textBaseline = "middle";
    ctx.fillText(keysText, x + w - keysW - 8, fMid + 0.5);

    const evtX = x + sessW + 14;
    const evtMaxW = x + w - keysW - 18 - evtX;
    if (evtMaxW > 32) {
      ctx.font = monoFont(8.5, 400);
      ctx.fillStyle = theme.muted;
      ctx.fillText(
        truncateText(ctx, `▸ ${tui.lastEvent}`, evtMaxW),
        evtX,
        fMid + 0.5,
      );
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
): void {
  if (canvas.width !== CANVAS_WIDTH) {
    canvas.width = CANVAS_WIDTH;
  }
  if (canvas.height !== CANVAS_HEIGHT) {
    canvas.height = CANVAS_HEIGHT;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
  ctx.imageSmoothingEnabled = true;

  // 1. Real macOS Desktop Backdrop + Translucent Menu Bar (26px) + Camera Notch
  drawMacWallpaper(ctx, theme);
  drawMacMenuBarAndNotch(ctx, theme);

  // 2. Full-width Rex Window cleanly filling below the menu bar (14px rounded corners)
  const winRect: Rect = {
    x: WIN_MARGIN_X,
    y: MENU_BAR_H + WIN_MARGIN_TOP,
    w: LOGICAL_WIDTH - WIN_MARGIN_X * 2,
    h: LOGICAL_HEIGHT - (MENU_BAR_H + WIN_MARGIN_TOP) - WIN_MARGIN_BOTTOM,
  };

  const isDark = theme.mode === "dark";

  // Clean subtle window drop shadow
  ctx.save();
  ctx.shadowColor = isDark
    ? "rgba(0, 0, 0, 0.58)"
    : "rgba(15, 23, 42, 0.22)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 10;
  fillRoundRect(
    ctx,
    winRect.x,
    winRect.y,
    winRect.w,
    winRect.h,
    WIN_RADIUS,
    theme.bg,
  );
  ctx.restore();

  // Clip entire Rex window interior to crisp 14px rounded corners
  ctx.save();
  roundRectPath(ctx, winRect.x, winRect.y, winRect.w, winRect.h, WIN_RADIUS);
  ctx.clip();

  // Real Rex Titlebar (no open sidebar by default)
  drawRexTitlebar(ctx, winRect, scene, theme);

  // Unified terminal workspace with 1px hairline dividers between split panes
  const contentRect: Rect = {
    x: winRect.x,
    y: winRect.y + TITLEBAR_H,
    w: winRect.w,
    h: Math.max(0, winRect.h - TITLEBAR_H),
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
  drawWindowRim(ctx, winRect, theme);

  ctx.restore();
}
