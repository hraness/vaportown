import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import type { SingularityView } from "./singularity-sim.js";

const TOTAL_BEATS = 48;

const MAC_NOTIF_X = 554;
const MAC_NOTIF_Y = 36;
const MAC_NOTIF_W = 384;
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
  stroke: string,
  lineWidth = 1,
): void {
  if (w <= 0 || h <= 0) return;
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

function fitSingleLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = "…";
  const ellW = ctx.measureText(ellipsis).width;
  if (ellW >= maxWidth) return "";
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid)).width + ellW <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return text.slice(0, lo).trimEnd() + ellipsis;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (!text || maxWidth <= 8 || maxLines <= 0) return [];
  const lines: string[] = [];
  const words = text.split(/\s+/).filter(Boolean);
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines) {
          lines[maxLines - 1] = fitSingleLine(ctx, lines[maxLines - 1] ?? "", maxWidth);
          return lines;
        }
      }
      current = ctx.measureText(word).width <= maxWidth ? word : fitSingleLine(ctx, word, maxWidth);
    }
  }
  if (current) {
    lines.push(
      lines.length + 1 >= maxLines ? fitSingleLine(ctx, current, maxWidth) : current,
    );
  }
  return lines.slice(0, maxLines);
}

function getAppBadgeStyle(app: string, isPhone: boolean): AppBadgeStyle {
  switch (app) {
    case "Slack":
      return { bg: "#E01E5A", glyph: "#", label: "Slack" };
    case "Calendar":
      return { bg: isPhone ? "#FF3B30" : "#E5484D", glyph: "4", label: "Calendar" };
    case "iMessage":
      return { bg: "#34C759", glyph: "●", label: "Messages" };
    case "Mail":
      return { bg: "#3B82F6", glyph: "✉", label: "Mail" };
    default:
      return { bg: "#F59E0B", glyph: "!", label: "Alert" };
  }
}

function drawAppBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  style: AppBadgeStyle,
): void {
  const radius = Math.round(size * 0.24);
  fillRoundRect(ctx, x, y, size, size, radius, style.bg);
  const sheen = ctx.createLinearGradient(x, y, x, y + size);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.22)");
  sheen.addColorStop(0.55, "rgba(255, 255, 255, 0.0)");
  fillRoundRect(ctx, x, y, size, size, radius, sheen);

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (style.label === "Messages") {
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

function drawLayeredShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  peakAlpha: number,
): void {
  fillRoundRect(
    ctx,
    x - 6,
    y + 3,
    w + 12,
    h + 13,
    radius + 6,
    `rgba(0, 0, 0, ${(peakAlpha * 0.34).toFixed(3)})`,
  );
  fillRoundRect(
    ctx,
    x - 3,
    y + 2,
    w + 6,
    h + 8,
    radius + 3,
    `rgba(0, 0, 0, ${(peakAlpha * 0.58).toFixed(3)})`,
  );
  fillRoundRect(
    ctx,
    x - 1,
    y + 1,
    w + 2,
    h + 4,
    radius + 1,
    `rgba(0, 0, 0, ${peakAlpha.toFixed(3)})`,
  );
}

function drawPillGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  fillRoundRect(ctx, x - 4, y - 4, w + 8, h + 8, radius + 4, "rgba(246, 196, 106, 0.16)");
  fillRoundRect(ctx, x - 2, y - 2, w + 4, h + 4, radius + 2, "rgba(246, 196, 106, 0.28)");
}

function traceCursorArrow(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
  ctx.beginPath();
  ctx.moveTo(ox, oy);
  ctx.lineTo(ox, oy + 17);
  ctx.lineTo(ox + 4.2, oy + 13.2);
  ctx.lineTo(ox + 7.4, oy + 19.2);
  ctx.lineTo(ox + 10.0, oy + 17.9);
  ctx.lineTo(ox + 6.9, oy + 11.9);
  ctx.lineTo(ox + 12.2, oy + 11.9);
  ctx.closePath();
}

function drawMacPointerCursor(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(1, 1, 9, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  traceCursorArrow(ctx, 0, 2.2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
  ctx.fill();

  traceCursorArrow(ctx, 0, 1.2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
  ctx.fill();

  traceCursorArrow(ctx, 0, 0);
  ctx.fillStyle = "#0b0f18";
  ctx.fill();

  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.6;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

/**
 * Paints ONLY the sliding macOS corporate notification banner (with animated
 * cursor click-to-dismiss) on top of the real 4-pane Rex + Vapor Menubar UI.
 */
export function paintMacBookSingularityOverlay(
  ctx: CanvasRenderingContext2D,
  view: SingularityView,
  _elapsedSec: number,
): void {
  const notif = view.beat.notification;
  if (!notif || notif.device !== "macbook" || view.notificationSlide <= 0.01) {
    return;
  }

  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const slide = clamp(view.notificationSlide, 0, 1);
  const slideOffset = (1 - slide) * 410;
  const cardX = MAC_NOTIF_X + slideOffset;
  const cardY = MAC_NOTIF_Y;
  const cardW = MAC_NOTIF_W;
  const cardH = MAC_NOTIF_H;

  ctx.globalAlpha = clamp(slide * 1.25, 0, 1);

  drawLayeredShadow(ctx, cardX, cardY, cardW, cardH, 16, 0.36);
  const glassGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
  glassGrad.addColorStop(0, "rgba(32, 37, 50, 0.96)");
  glassGrad.addColorStop(1, "rgba(21, 25, 35, 0.96)");
  fillRoundRect(ctx, cardX, cardY, cardW, cardH, 16, glassGrad);

  strokeRoundRect(ctx, cardX, cardY, cardW, cardH, 16, "rgba(255, 255, 255, 0.22)", 1);

  const badgeStyle = getAppBadgeStyle(notif.app, false);
  drawAppBadge(ctx, cardX + 14, cardY + 26, 38, badgeStyle);

  ctx.font = uiFont(11.5, 600);
  const pillLabel = notif.dismissLabel || "Snooze";
  const pillW = clamp(ctx.measureText(pillLabel).width + 22, 74, 112);
  const pillH = 30;
  const pillX = cardX + cardW - pillW - 12;
  const pillY = cardY + Math.round((cardH - pillH) / 2);

  if (view.dismissHighlight) {
    drawPillGlow(ctx, pillX, pillY, pillW, pillH, 9);
    fillRoundRect(ctx, pillX, pillY, pillW, pillH, 9, "#f6c46a");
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

  const textX = cardX + 62;
  const textMaxW = pillX - textX - 10;

  const metaSuffix = ` · ${badgeStyle.label} · now`;
  ctx.font = uiFont(11, 500);
  const metaW = ctx.measureText(metaSuffix).width;
  ctx.font = uiFont(13, 700);
  ctx.fillStyle = "#f8fafc";
  const senderFitted = fitSingleLine(ctx, notif.sender, Math.max(48, textMaxW - metaW));
  const senderW = ctx.measureText(senderFitted).width;
  ctx.fillText(senderFitted, textX, cardY + 29);

  ctx.font = uiFont(11, 500);
  ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
  ctx.fillText(fitSingleLine(ctx, metaSuffix, Math.max(24, textMaxW - senderW)), textX + senderW, cardY + 29);

  ctx.font = uiFont(12.5, 400);
  ctx.fillStyle = "#e2e8f0";
  const bodyLines = wrapText(ctx, notif.body, textMaxW, 2);
  for (let i = 0; i < bodyLines.length; i += 1) {
    ctx.fillText(bodyLines[i] ?? "", textX, cardY + 50 + i * 17);
  }

  if (view.dismissHighlight) {
    drawMacPointerCursor(ctx, pillX + pillW * 0.62, pillY + pillH * 0.62);
  }

  ctx.restore();
}

/**
 * Paints an authentic iOS Lock / Focus Screen inside the desk iPhone with a
 * minimal Vapor live-activity widget and stacked real-life notifications.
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

  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#0d1520");
  bg.addColorStop(0.55, "#122030");
  bg.addColorStop(1, "#172738");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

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

  const topSafe = Math.max(66, Math.round(height * 0.085));
  const bottomSafe = Math.max(34, Math.round(height * 0.05));
  const padX = Math.round(width * 0.055);
  const contentW = width - padX * 2;

  const dateY = topSafe + 26;
  ctx.font = uiFont(Math.round(width * 0.042), 500);
  ctx.fillStyle = "rgba(226, 232, 240, 0.85)";
  ctx.textAlign = "center";
  ctx.fillText("Friday, December 4", width / 2, dateY);

  const clockSize = Math.round(width * 0.21);
  const clockY = dateY + clockSize * 0.96;
  ctx.font = uiFont(clockSize, 700);
  ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
  ctx.fillText("4:37", width / 2, clockY + 1.5);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText("4:37", width / 2, clockY);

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

  // Compact Vapor Live Activity Card
  const widgetY = focusY + focusH + 22;
  const widgetH = 112;

  drawLayeredShadow(ctx, padX, widgetY, contentW, widgetH, 22, 0.22);
  fillRoundRect(ctx, padX, widgetY, contentW, widgetH, 22, "rgba(17, 28, 44, 0.84)");
  strokeRoundRect(ctx, padX, widgetY, contentW, widgetH, 22, "rgba(255, 255, 255, 0.14)", 1);

  const telemetry = view.beat.telemetry;
  ctx.font = monoFont(12, 700);
  ctx.fillStyle = "#7ce0b2";
  ctx.fillText("◈ VAPOR · LIVE", padX + 18, widgetY + 28);

  ctx.textAlign = "right";
  ctx.font = monoFont(12.5, 600);
  ctx.fillStyle = "#f6c46a";
  ctx.fillText(`${telemetry.agents} agents`, padX + contentW - 18, widgetY + 28);
  ctx.textAlign = "left";

  ctx.font = uiFont(17.5, 700);
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(fitSingleLine(ctx, view.era.name, contentW - 36), padX + 18, widgetY + 58);

  ctx.font = uiFont(13, 500);
  ctx.fillStyle = "#94a3b8";
  const subText =
    view.state.dismissedCount > 0
      ? `${view.state.dismissedCount} work pings silenced`
      : "4 sessions active · auto-rotating";
  ctx.fillText(fitSingleLine(ctx, subText, contentW - 36), padX + 18, widgetY + 83);

  const barX = padX + 18;
  const barY = widgetY + 95;
  const barW = contentW - 36;
  fillRoundRect(ctx, barX, barY, barW, 5, 2.5, "rgba(255, 255, 255, 0.10)");
  const frac = clamp((view.beatIndex + 1) / Math.max(1, view.totalBeats || TOTAL_BEATS), 0.04, 1);
  const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
  barGrad.addColorStop(0, "#f6c46a");
  barGrad.addColorStop(1, "#7ce0b2");
  fillRoundRect(ctx, barX, barY, Math.max(8, barW * frac), 5, 2.5, barGrad);

  // Stacked iPhone Notification Card
  const notifTop = widgetY + widgetH + 22;
  const maxNotifH = Math.max(120, height - bottomSafe - notifTop - 20);
  const notif = view.beat.notification;

  if (notif && notif.device === "iphone" && view.notificationSlide > 0.01) {
    const slide = clamp(view.notificationSlide, 0, 1);
    const isDismissing = view.notificationPhase === "dismissing";
    const slideOffsetX = isDismissing ? (1 - slide) * (width * 1.05) : 0;
    const slideOffsetY = isDismissing ? 0 : (1 - slide) * 28;
    const cardX = padX + slideOffsetX;
    const cardTop = notifTop + slideOffsetY;

    ctx.save();
    ctx.globalAlpha = clamp(slide * 1.2, 0, 1);

    const textInnerW = contentW - 32;
    ctx.font = uiFont(15, 400);
    const bodyLines = wrapText(ctx, notif.body, textInnerW, 4);
    const bodyH = bodyLines.length * 21;
    const cardH = Math.min(maxNotifH, 108 + bodyH);

    fillRoundRect(
      ctx,
      cardX + 12,
      cardTop + cardH - 12,
      contentW - 24,
      24,
      16,
      "rgba(20, 31, 48, 0.56)",
    );

    drawLayeredShadow(ctx, cardX, cardTop, contentW, cardH, 22, 0.28);
    const cardGrad = ctx.createLinearGradient(cardX, cardTop, cardX, cardTop + cardH);
    cardGrad.addColorStop(0, "rgba(31, 43, 62, 0.94)");
    cardGrad.addColorStop(1, "rgba(21, 31, 47, 0.94)");
    fillRoundRect(ctx, cardX, cardTop, contentW, cardH, 22, cardGrad);
    strokeRoundRect(ctx, cardX, cardTop, contentW, cardH, 22, "rgba(255, 255, 255, 0.18)", 1);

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

    ctx.font = uiFont(15, 400);
    ctx.fillStyle = "#e2e8f0";
    const bodyStartY = cardTop + 74;
    for (let i = 0; i < bodyLines.length; i += 1) {
      ctx.fillText(bodyLines[i] ?? "", cardX + 16, bodyStartY + i * 21);
    }

    const pillLabel = notif.dismissLabel || "Dismiss";
    ctx.font = uiFont(13, 700);
    const pillW = clamp(ctx.measureText(pillLabel).width + 28, 92, contentW - 32);
    const pillH = 30;
    const pillX = cardX + contentW - pillW - 16;
    const pillY = cardTop + cardH - pillH - 14;

    if (view.dismissHighlight) {
      drawPillGlow(ctx, pillX, pillY, pillW, pillH, 15);
      fillRoundRect(ctx, pillX, pillY, pillW, pillH, 15, "#f6c46a");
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

    if (view.dismissHighlight) {
      ctx.beginPath();
      ctx.arc(pillX + pillW * 0.72, pillY + pillH * 0.5, 13, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  } else {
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
        ? "Held quietly while agents ship."
        : "Do Not Disturb while locked in.";
    ctx.fillText(fitSingleLine(ctx, summarySub, contentW - 36), padX + 18, notifTop + 53);
    ctx.restore();
  }

  ctx.restore();
}
