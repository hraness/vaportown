import type {
  AgyTuiState,
  ClaudeTuiState,
  CodexTuiState,
  EvaluatedScene,
  Osc7501State,
  PaneTuiState,
  RexPane,
  TerminalTheme,
  VaporPoolRow,
  VaporTuiState,
} from "../types.js";

/** Backing pixel dimensions (HiDPI 2x over a 960x580 logical grid). */
export const CANVAS_WIDTH = 1920;
export const CANVAS_HEIGHT = 1160;

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 580;
const PIXEL_SCALE = CANVAS_WIDTH / LOGICAL_WIDTH;

const MONO_FONT = "'OpenMono Nerd', ui-monospace, monospace";

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function fontSpec(size: number, weight: 400 | 500 | 600 | 700 = 400): string {
  return `${weight} ${size}px ${MONO_FONT}`;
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
  const r = Math.min(radius, w / 2, h / 2);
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

function oscColor(state: Osc7501State, theme: TerminalTheme): string {
  switch (state) {
    case "working":
      return theme.accent;
    case "done":
      return theme.ok;
    case "blocked":
      return theme.warn;
    case "error":
      return theme.err;
    case "idle":
      return theme.muted;
  }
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
    ctx.arc(cx, cy, radius + 2.5, 0, Math.PI * 2);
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
  fontSize = 9.5,
  padX = 6,
  height = 16,
): number {
  ctx.font = fontSpec(fontSize, 600);
  const textW = ctx.measureText(text).width;
  const w = Math.ceil(textW + padX * 2);
  fillRoundRect(ctx, x, y, w, height, height / 2, bg);
  if (border) {
    strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, height - 1, height / 2, border, 1);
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
  fillRoundRect(ctx, x, y, w, h, h / 2, hexToRgba(theme.border, 0.7));
  const fillW = Math.max(clamped > 0 ? h : 0, (w * clamped) / 100);
  if (fillW > 0) {
    fillRoundRect(ctx, x, y, fillW, h, h / 2, fillColor);
  }
}

function drawChromeAndTabs(
  ctx: CanvasRenderingContext2D,
  scene: EvaluatedScene,
  theme: TerminalTheme,
): number {
  const titleBarH = 34;
  const tabBarH = 30;

  // Title bar background
  ctx.fillStyle = theme.chromeBg;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, titleBarH + tabBarH);

  // macOS traffic lights
  const lights: readonly { color: string; stroke: string }[] = [
    { color: "#ff5f57", stroke: "#e0443e" },
    { color: "#febc2e", stroke: "#d89e24" },
    { color: "#28c840", stroke: "#1aab29" },
  ];
  for (let i = 0; i < lights.length; i += 1) {
    const light = lights[i];
    if (!light) continue;
    const cx = 18 + i * 18;
    const cy = titleBarH / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = light.color;
    ctx.fill();
    ctx.strokeStyle = hexToRgba(light.stroke, 0.55);
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  // Rex window title & host label pill (centered)
  ctx.font = fontSpec(11, 600);
  const hostText = `REX · ${scene.hostLabel}`;
  const hostW = ctx.measureText(hostText).width;
  const pillW = Math.min(340, hostW + 22);
  const pillX = (LOGICAL_WIDTH - pillW) / 2;
  fillRoundRect(
    ctx,
    pillX,
    7,
    pillW,
    20,
    6,
    hexToRgba(theme.surface, 0.9),
  );
  strokeRoundRect(
    ctx,
    pillX + 0.5,
    7.5,
    pillW - 1,
    19,
    6,
    theme.chromeBorder,
    1,
  );
  ctx.fillStyle = theme.fg;
  ctx.textBaseline = "middle";
  const fittedHost = truncateText(ctx, hostText, pillW - 16);
  const fittedHostW = ctx.measureText(fittedHost).width;
  ctx.fillText(fittedHost, pillX + (pillW - fittedHostW) / 2, 17.5);

  // Right phase badge
  ctx.font = fontSpec(10, 600);
  const phaseLabel = truncateText(ctx, scene.phaseLabel, 210);
  const phaseW = ctx.measureText(phaseLabel).width + 18;
  const phaseX = LOGICAL_WIDTH - phaseW - 12;
  fillRoundRect(
    ctx,
    phaseX,
    8,
    phaseW,
    18,
    9,
    hexToRgba(theme.accent, 0.16),
  );
  strokeRoundRect(
    ctx,
    phaseX + 0.5,
    8.5,
    phaseW - 1,
    17,
    9,
    hexToRgba(theme.accent, 0.45),
    1,
  );
  ctx.fillStyle = theme.accent;
  ctx.fillText(phaseLabel, phaseX + 9, 17.5);

  // Subtle divider between title bar and tab bar
  ctx.fillStyle = theme.chromeBorder;
  ctx.fillRect(0, titleBarH, LOGICAL_WIDTH, 1);

  // Tab bar
  const tabY = titleBarH + 1;
  const tabs = scene.tabs;
  if (tabs.length > 0) {
    const maxTabW = Math.min(220, Math.floor((LOGICAL_WIDTH - 24) / tabs.length));
    let cursorX = 10;
    for (let i = 0; i < tabs.length; i += 1) {
      const tab = tabs[i];
      if (!tab) continue;
      const isActive = tab.active === true;
      const tabW = maxTabW - 4;
      const tabH = tabBarH - 5;
      const y = tabY + 3;

      if (isActive) {
        fillRoundRect(ctx, cursorX, y, tabW, tabH + 3, 6, theme.bg);
        strokeRoundRect(
          ctx,
          cursorX + 0.5,
          y + 0.5,
          tabW - 1,
          tabH + 2,
          6,
          theme.border,
          1,
        );
        // Active accent bar at top of tab
        fillRoundRect(ctx, cursorX + 10, y + 1, tabW - 20, 2, 1, theme.accent);
      } else {
        fillRoundRect(
          ctx,
          cursorX,
          y + 1,
          tabW,
          tabH - 1,
          5,
          hexToRgba(theme.surface, 0.45),
        );
      }

      const dotCol = oscColor(tab.osc7501, theme);
      drawStatusDot(
        ctx,
        cursorX + 12,
        y + tabH / 2 + 0.5,
        3.5,
        dotCol,
        tab.osc7501 === "working",
      );

      ctx.font = fontSpec(10.5, isActive ? 600 : 400);
      ctx.fillStyle = isActive ? theme.fg : theme.muted;
      ctx.textBaseline = "middle";
      const label = truncateText(ctx, tab.label, tabW - 30);
      ctx.fillText(label, cursorX + 22, y + tabH / 2 + 0.5);

      cursorX += maxTabW;
    }
  }

  // Bottom border of tab bar
  ctx.fillStyle = theme.chromeBorder;
  ctx.fillRect(0, titleBarH + tabBarH, LOGICAL_WIDTH, 1);

  return titleBarH + tabBarH + 1;
}

function drawBottomStatusBar(
  ctx: CanvasRenderingContext2D,
  scene: EvaluatedScene,
  theme: TerminalTheme,
  y: number,
  h: number,
): void {
  ctx.fillStyle = theme.chromeBg;
  ctx.fillRect(0, y, LOGICAL_WIDTH, h);
  ctx.fillStyle = theme.chromeBorder;
  ctx.fillRect(0, y, LOGICAL_WIDTH, 1);

  const midY = y + h / 2 + 0.5;
  ctx.font = fontSpec(9.5, 600);
  ctx.fillStyle = theme.accent;
  ctx.textBaseline = "middle";
  ctx.fillText("OSC 7501", 12, midY);

  ctx.font = fontSpec(9.5, 400);
  ctx.fillStyle = theme.muted;
  const metaText = `${scene.layout} · ${scene.panes.length} pane${scene.panes.length === 1 ? "" : "s"} · ${scene.scenarioId}`;
  ctx.fillText(truncateText(ctx, metaText, 420), 72, midY);

  // Right timeline progress bar
  const barW = 140;
  const barX = LOGICAL_WIDTH - barW - 58;
  drawMiniProgressBar(
    ctx,
    barX,
    midY - 2.5,
    barW,
    5,
    clamp(scene.progress * 100, 0, 100),
    theme.accent,
    theme,
  );

  ctx.font = fontSpec(9.5, 500);
  ctx.fillStyle = theme.muted;
  const sec = (scene.timeMs / 1000).toFixed(1);
  const totalSec = (scene.durationMs / 1000).toFixed(1);
  ctx.fillText(`${sec}s/${totalSec}s`, barX + barW + 8, midY);
}

function computePaneRects(
  scene: EvaluatedScene,
  content: Rect,
): Rect[] {
  const gap = 8;
  const count = scene.panes.length;
  if (count === 0) return [];

  if (scene.layout === "single" || count === 1) {
    return [content];
  }

  if (scene.layout === "split-v" || count === 2) {
    const cols = Math.max(2, count);
    const colW = (content.w - gap * (cols - 1)) / cols;
    const rects: Rect[] = [];
    for (let i = 0; i < count; i += 1) {
      rects.push({
        x: content.x + i * (colW + gap),
        y: content.y,
        w: colW,
        h: content.h,
      });
    }
    return rects;
  }

  // split-3: primary left pane (~54%) + stacked top-right & bottom-right panes
  const leftW = Math.floor((content.w - gap) * 0.54);
  const rightW = content.w - gap - leftW;
  const rightX = content.x + leftW + gap;
  const topH = Math.floor((content.h - gap) * 0.5);
  const botH = content.h - gap - topH;

  const rects: Rect[] = [
    { x: content.x, y: content.y, w: leftW, h: content.h },
    { x: rightX, y: content.y, w: rightW, h: topH },
    { x: rightX, y: content.y + topH + gap, w: rightW, h: botH },
  ];

  // If more than 3 panes ever appear, stack extra into bottom-right
  return rects.slice(0, count);
}

function drawPaneHeader(
  ctx: CanvasRenderingContext2D,
  pane: RexPane,
  rect: Rect,
  theme: TerminalTheme,
): number {
  const headerH = 26;

  // Header surface background
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 6);
  ctx.clip();
  ctx.fillStyle = pane.focused
    ? hexToRgba(theme.accent, theme.mode === "dark" ? 0.1 : 0.08)
    : theme.surface;
  ctx.fillRect(rect.x, rect.y, rect.w, headerH);
  ctx.fillStyle = theme.border;
  ctx.fillRect(rect.x, rect.y + headerH - 1, rect.w, 1);
  ctx.restore();

  const midY = rect.y + headerH / 2;

  // Right OSC 7501 pill
  const dotCol = oscColor(pane.osc7501, theme);
  const detailSuffix =
    pane.oscDetail && rect.w > 320 ? ` · ${pane.oscDetail}` : "";
  ctx.font = fontSpec(9, 600);
  const maxPillTextW = Math.max(54, Math.min(180, rect.w * 0.44));
  const pillText = truncateText(
    ctx,
    `${pane.osc7501.toUpperCase()}${detailSuffix}`,
    maxPillTextW,
  );
  const pillW = Math.ceil(ctx.measureText(pillText).width + 22);
  const pillX = rect.x + rect.w - pillW - 8;
  const pillY = rect.y + 5;

  fillRoundRect(ctx, pillX, pillY, pillW, 16, 8, hexToRgba(dotCol, 0.16));
  strokeRoundRect(
    ctx,
    pillX + 0.5,
    pillY + 0.5,
    pillW - 1,
    15,
    8,
    hexToRgba(dotCol, 0.45),
    1,
  );
  drawStatusDot(ctx, pillX + 9, pillY + 8, 3, dotCol, pane.osc7501 === "working");
  ctx.fillStyle = dotCol;
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, pillX + 16, pillY + 8.5);

  // Left command / title
  const availLeft = Math.max(40, pillX - rect.x - 16);
  ctx.font = fontSpec(10, 600);
  const cmdLabel = pane.command.length > 0 ? `$ ${pane.command}` : pane.title;
  ctx.fillStyle = pane.focused ? theme.fg : theme.muted;
  ctx.fillText(truncateText(ctx, cmdLabel, availLeft), rect.x + 10, midY + 0.5);

  return headerH;
}

function renderClaudeTui(
  ctx: CanvasRenderingContext2D,
  tui: ClaudeTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 10;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 8;

  // Header strip
  const headerH = 22;
  fillRoundRect(ctx, x, y, w, headerH, 5, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, headerH - 1, 5, theme.border, 1);

  const hMid = y + headerH / 2;
  drawStatusDot(ctx, x + 10, hMid, 3.5, theme.claude, false);
  ctx.font = fontSpec(10, 700);
  ctx.fillStyle = theme.claude;
  ctx.textBaseline = "middle";
  ctx.fillText("CLAUDE", x + 18, hMid + 0.5);

  // Right context % + cost
  const ctxLabel = `${Math.round(tui.contextPct)}% ctx`;
  const costLabel = tui.costUsd;
  ctx.font = fontSpec(9.5, 500);
  const rightStr = w > 340 ? `${costLabel} · ${ctxLabel}` : ctxLabel;
  const rightW = ctx.measureText(rightStr).width;
  const barW = w > 380 ? 44 : 0;
  const rightStartX = x + w - rightW - barW - (barW > 0 ? 14 : 8);

  if (barW > 0) {
    drawMiniProgressBar(
      ctx,
      x + w - rightW - barW - 14,
      hMid - 2.5,
      barW,
      5,
      tui.contextPct,
      tui.contextPct > 85 ? theme.warn : theme.claude,
      theme,
    );
  }
  ctx.fillStyle = theme.muted;
  ctx.fillText(rightStr, x + w - rightW - 8, hMid + 0.5);

  // Middle model / account / branch
  const midAvail = rightStartX - (x + 68);
  if (midAvail > 40) {
    ctx.font = fontSpec(9.5, 400);
    ctx.fillStyle = theme.fg;
    const meta =
      w > 460
        ? `${tui.model} · ${tui.account} · ⎇ ${tui.branch}`
        : `${tui.model} · ${tui.account}`;
    ctx.fillText(truncateText(ctx, meta, midAvail), x + 64, hMid + 0.5);
  }

  y += headerH + 8;

  // Optional status banner
  if (tui.statusBanner) {
    const bCol = toneColor(tui.statusBanner.tone, theme);
    const bannerH = 22;
    fillRoundRect(ctx, x, y, w, bannerH, 4, hexToRgba(bCol, 0.14));
    fillRoundRect(ctx, x, y, 3, bannerH, 2, bCol);
    ctx.font = fontSpec(9.5, 600);
    ctx.fillStyle = bCol;
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, tui.statusBanner.text, w - 16),
      x + 10,
      y + bannerH / 2 + 0.5,
    );
    y += bannerH + 8;
  }

  // Reserve bottom input draft box
  const inputH = 28;
  const inputY = body.y + body.h - inputH - 8;
  const messagesMaxY = inputY - 8;

  // Render messages cleanly inside [y, messagesMaxY]
  const lineH = 14.5;
  for (const msg of tui.messages) {
    if (y + lineH > messagesMaxY) break;

    if (msg.role === "user") {
      ctx.font = fontSpec(10, 500);
      const lines = wrapText(ctx, msg.text, w - 24, 3);
      const boxH = lines.length * lineH + 8;
      if (y + boxH > messagesMaxY) break;
      fillRoundRect(ctx, x, y, w, boxH, 5, hexToRgba(theme.selection, 0.75));
      fillRoundRect(ctx, x, y, 3, boxH, 2, theme.accent);
      ctx.fillStyle = theme.accent;
      ctx.textBaseline = "top";
      ctx.fillText("❯", x + 9, y + 4);
      ctx.fillStyle = theme.fg;
      for (let i = 0; i < lines.length; i += 1) {
        ctx.fillText(lines[i] ?? "", x + 21, y + 4 + i * lineH);
      }
      y += boxH + 6;
    } else if (msg.role === "tool") {
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.info;
      ctx.font = fontSpec(9.5, 600);
      const label = msg.label ?? "tool";
      const pillW = Math.min(120, Math.ceil(ctx.measureText(label).width + 12));
      const rowH = 19;
      if (y + rowH > messagesMaxY) break;
      fillRoundRect(ctx, x, y, pillW, rowH, 4, hexToRgba(col, 0.16));
      ctx.fillStyle = col;
      ctx.textBaseline = "middle";
      ctx.fillText(truncateText(ctx, label, pillW - 10), x + 6, y + rowH / 2 + 0.5);

      ctx.font = fontSpec(9.5, 400);
      ctx.fillStyle = msg.tone ? col : theme.muted;
      ctx.fillText(
        truncateText(ctx, msg.text, w - pillW - 10),
        x + pillW + 8,
        y + rowH / 2 + 0.5,
      );
      y += rowH + 5;
    } else if (msg.role === "system") {
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.muted;
      ctx.font = fontSpec(9.5, 500);
      ctx.fillStyle = col;
      ctx.textBaseline = "top";
      ctx.fillText(truncateText(ctx, `· ${msg.text}`, w - 4), x + 2, y);
      y += lineH + 4;
    } else {
      // assistant
      const col = msg.tone ? toneColor(msg.tone, theme) : theme.fg;
      ctx.font = fontSpec(10, 400);
      const prefix = msg.label ? `${msg.label}: ` : "";
      const lines = wrapText(ctx, `${prefix}${msg.text}`, w - 18, 4);
      const blockH = lines.length * lineH;
      if (y + lineH > messagesMaxY) break;
      drawStatusDot(ctx, x + 5, y + 6, 3, theme.claude, false);
      ctx.fillStyle = col;
      ctx.textBaseline = "top";
      for (let i = 0; i < lines.length; i += 1) {
        if (y + (i + 1) * lineH > messagesMaxY) break;
        ctx.fillText(lines[i] ?? "", x + 15, y + i * lineH);
      }
      y += blockH + 6;
    }
  }

  // Input composer box
  if (inputY > body.y + 40) {
    fillRoundRect(ctx, x, inputY, w, inputH, 5, theme.surface);
    strokeRoundRect(
      ctx,
      x + 0.5,
      inputY + 0.5,
      w - 1,
      inputH - 1,
      5,
      theme.border,
      1,
    );
    const inMid = inputY + inputH / 2;
    ctx.font = fontSpec(10.5, 600);
    ctx.fillStyle = theme.claude;
    ctx.textBaseline = "middle";
    ctx.fillText("❯", x + 9, inMid + 0.5);

    ctx.font = fontSpec(10.5, 400);
    const draft = truncateText(ctx, tui.inputDraft, w - 36);
    ctx.fillStyle = draft.length > 0 ? theme.fg : theme.muted;
    ctx.fillText(draft.length > 0 ? draft : "Type a message…", x + 22, inMid + 0.5);

    if (tui.cursorVisible) {
      const textW = draft.length > 0 ? ctx.measureText(draft).width : 0;
      const curX = Math.min(x + w - 12, x + 23 + textW);
      fillRoundRect(ctx, curX, inMid - 6, 6.5, 13, 1.5, theme.cursor);
    }
  }
}

function renderCodexTui(
  ctx: CanvasRenderingContext2D,
  tui: CodexTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 10;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 8;

  // Header strip
  const headerH = 22;
  fillRoundRect(ctx, x, y, w, headerH, 5, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, headerH - 1, 5, theme.border, 1);

  const hMid = y + headerH / 2;
  drawStatusDot(ctx, x + 10, hMid, 3.5, theme.codex, false);
  ctx.font = fontSpec(10, 700);
  ctx.fillStyle = theme.codex;
  ctx.textBaseline = "middle";
  ctx.fillText("CODEX", x + 18, hMid + 0.5);

  // Right 5h quota + optional reset credit badge
  let rightEdge = x + w - 8;
  const quotaStr = `5h ${Math.round(tui.quota5hPct)}%`;
  ctx.font = fontSpec(9.5, 500);
  const quotaW = ctx.measureText(quotaStr).width;
  ctx.fillStyle = tui.quota5hPct >= 85 ? theme.warn : theme.muted;
  ctx.fillText(quotaStr, rightEdge - quotaW, hMid + 0.5);
  rightEdge -= quotaW + 6;

  if (w > 340) {
    const barW = 42;
    drawMiniProgressBar(
      ctx,
      rightEdge - barW,
      hMid - 2.5,
      barW,
      5,
      tui.quota5hPct,
      tui.quota5hPct >= 85 ? theme.warn : theme.codex,
      theme,
    );
    rightEdge -= barW + 8;
  }

  if (tui.resetCreditAvailable && w > 420) {
    const badge = "✦ Reset";
    ctx.font = fontSpec(8.5, 600);
    const bw = Math.ceil(ctx.measureText(badge).width + 10);
    fillRoundRect(
      ctx,
      rightEdge - bw,
      y + 4,
      bw,
      14,
      7,
      hexToRgba(theme.ok, 0.18),
    );
    ctx.fillStyle = theme.ok;
    ctx.fillText(badge, rightEdge - bw + 5, hMid + 0.5);
    rightEdge -= bw + 8;
  }

  const midAvail = rightEdge - (x + 62);
  if (midAvail > 40) {
    ctx.font = fontSpec(9.5, 400);
    ctx.fillStyle = theme.fg;
    const meta =
      w > 460
        ? `${tui.model} · ${tui.account} · ${tui.turnLabel}`
        : `${tui.model} · ${tui.turnLabel}`;
    ctx.fillText(truncateText(ctx, meta, midAvail), x + 60, hMid + 0.5);
  }

  y += headerH + 7;

  // Optional reset banner
  if (tui.resetBanner) {
    const bCol = toneColor(tui.resetBanner.tone, theme);
    const bannerH = 22;
    fillRoundRect(ctx, x, y, w, bannerH, 4, hexToRgba(bCol, 0.14));
    fillRoundRect(ctx, x, y, 3, bannerH, 2, bCol);
    ctx.font = fontSpec(9.5, 600);
    ctx.fillStyle = bCol;
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, tui.resetBanner.text, w - 16),
      x + 10,
      y + bannerH / 2 + 0.5,
    );
    y += bannerH + 7;
  }

  // File path bar
  const fileBarH = 20;
  fillRoundRect(ctx, x, y, w, fileBarH, 4, hexToRgba(theme.surface, 0.85));
  ctx.font = fontSpec(9.5, 600);
  ctx.fillStyle = theme.info;
  ctx.textBaseline = "middle";
  ctx.fillText(
    truncateText(ctx, `Δ ${tui.filePath}`, w - 14),
    x + 8,
    y + fileBarH / 2 + 0.5,
  );
  y += fileBarH + 5;

  // Reserve prompt footer
  const promptH = 26;
  const promptY = body.y + body.h - promptH - 8;
  const diffMaxY = promptY - 6;

  // Diff viewer box
  const diffBoxH = Math.max(0, diffMaxY - y);
  if (diffBoxH > 16) {
    fillRoundRect(ctx, x, y, w, diffBoxH, 4, hexToRgba(theme.surface, 0.45));
    strokeRoundRect(
      ctx,
      x + 0.5,
      y + 0.5,
      w - 1,
      diffBoxH - 1,
      4,
      hexToRgba(theme.border, 0.7),
      1,
    );

    const rowH = 15;
    let dy = y + 4;
    ctx.font = fontSpec(9.5, 400);
    ctx.textBaseline = "middle";

    for (const line of tui.diff) {
      if (dy + rowH > y + diffBoxH - 2) break;

      if (line.kind === "add") {
        ctx.fillStyle = hexToRgba(theme.ok, 0.14);
        ctx.fillRect(x + 1, dy, w - 2, rowH);
        ctx.fillStyle = theme.ok;
      } else if (line.kind === "del") {
        ctx.fillStyle = hexToRgba(theme.err, 0.14);
        ctx.fillRect(x + 1, dy, w - 2, rowH);
        ctx.fillStyle = theme.err;
      } else if (line.kind === "hunk") {
        ctx.fillStyle = hexToRgba(theme.info, 0.12);
        ctx.fillRect(x + 1, dy, w - 2, rowH);
        ctx.fillStyle = theme.info;
      } else {
        ctx.fillStyle = theme.muted;
      }

      ctx.fillText(truncateText(ctx, line.text, w - 14), x + 7, dy + rowH / 2 + 0.5);
      dy += rowH;
    }
  }

  // Bottom prompt bar
  if (promptY > body.y + 40) {
    fillRoundRect(ctx, x, promptY, w, promptH, 5, theme.surface);
    strokeRoundRect(
      ctx,
      x + 0.5,
      promptY + 0.5,
      w - 1,
      promptH - 1,
      5,
      theme.border,
      1,
    );
    const pMid = promptY + promptH / 2;
    ctx.font = fontSpec(10, 700);
    ctx.fillStyle = theme.codex;
    ctx.textBaseline = "middle";
    ctx.fillText("›", x + 9, pMid + 0.5);

    ctx.font = fontSpec(10, 400);
    ctx.fillStyle = theme.fg;
    ctx.fillText(truncateText(ctx, tui.prompt, w - 28), x + 20, pMid + 0.5);
  }
}

function renderAgyTui(
  ctx: CanvasRenderingContext2D,
  tui: AgyTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 10;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 8;

  // Header strip
  const headerH = 22;
  fillRoundRect(ctx, x, y, w, headerH, 5, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, headerH - 1, 5, theme.border, 1);

  const hMid = y + headerH / 2;
  drawStatusDot(ctx, x + 10, hMid, 3.5, theme.agy, false);
  ctx.font = fontSpec(10, 700);
  ctx.fillStyle = theme.agy;
  ctx.textBaseline = "middle";
  ctx.fillText("AGY", x + 18, hMid + 0.5);

  const qStr = `${Math.round(tui.quotaPct)}%`;
  ctx.font = fontSpec(9.5, 500);
  const qW = ctx.measureText(qStr).width;
  ctx.fillStyle = theme.muted;
  ctx.fillText(qStr, x + w - qW - 8, hMid + 0.5);

  const barW = w > 320 ? 44 : 0;
  if (barW > 0) {
    drawMiniProgressBar(
      ctx,
      x + w - qW - barW - 14,
      hMid - 2.5,
      barW,
      5,
      tui.quotaPct,
      theme.agy,
      theme,
    );
  }

  const midAvail = x + w - qW - barW - (barW > 0 ? 22 : 16) - (x + 52);
  if (midAvail > 40) {
    ctx.font = fontSpec(9.5, 400);
    ctx.fillStyle = theme.fg;
    ctx.fillText(
      truncateText(ctx, `${tui.model} · ${tui.account}`, midAvail),
      x + 48,
      hMid + 0.5,
    );
  }

  y += headerH + 8;

  // Steps checklist
  const stepRowH = 18;
  const maxStepY = body.y + body.h * 0.56;
  for (const step of tui.steps) {
    if (y + stepRowH > maxStepY) break;
    const isActive = step.status === "active";
    if (isActive) {
      fillRoundRect(ctx, x, y, w, stepRowH, 4, hexToRgba(theme.selection, 0.7));
      fillRoundRect(ctx, x, y, 2.5, stepRowH, 1.5, theme.agy);
    }

    const glyph =
      step.status === "done" ? "✓" : step.status === "active" ? "◉" : "○";
    const glyphCol =
      step.status === "done"
        ? theme.ok
        : step.status === "active"
          ? theme.agy
          : theme.muted;

    ctx.font = fontSpec(10, 600);
    ctx.fillStyle = glyphCol;
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, x + 8, y + stepRowH / 2 + 0.5);

    ctx.font = fontSpec(10, isActive ? 600 : 400);
    ctx.fillStyle =
      step.status === "pending" ? theme.muted : theme.fg;
    ctx.fillText(
      truncateText(ctx, step.title, w - 28),
      x + 22,
      y + stepRowH / 2 + 0.5,
    );

    y += stepRowH + 3;
  }

  y += 4;

  // Active tool badge bar
  const toolH = 22;
  if (y + toolH < body.y + body.h - 24) {
    fillRoundRect(ctx, x, y, w, toolH, 4, hexToRgba(theme.agy, 0.13));
    strokeRoundRect(
      ctx,
      x + 0.5,
      y + 0.5,
      w - 1,
      toolH - 1,
      4,
      hexToRgba(theme.agy, 0.42),
      1,
    );
    ctx.font = fontSpec(9.5, 600);
    ctx.fillStyle = theme.agy;
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, `⚡ ${tui.activeTool}`, w - 16),
      x + 8,
      y + toolH / 2 + 0.5,
    );
    y += toolH + 7;
  }

  // Live log panel
  const logH = body.y + body.h - y - 8;
  if (logH > 18) {
    fillRoundRect(ctx, x, y, w, logH, 4, theme.surface);
    strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, logH - 1, 4, theme.border, 1);

    const logLineH = 14;
    let ly = y + 5;
    ctx.font = fontSpec(9, 400);
    ctx.textBaseline = "top";
    for (const line of tui.logLines) {
      if (ly + logLineH > y + logH - 3) break;
      ctx.fillStyle = theme.muted;
      ctx.fillText("│", x + 6, ly);
      ctx.fillStyle = theme.fg;
      ctx.fillText(truncateText(ctx, line, w - 22), x + 15, ly);
      ly += logLineH;
    }
  }
}

function renderVaporTui(
  ctx: CanvasRenderingContext2D,
  tui: VaporTuiState,
  body: Rect,
  theme: TerminalTheme,
): void {
  const pad = 10;
  const x = body.x + pad;
  const w = body.w - pad * 2;
  let y = body.y + 8;

  // Header strip
  const headerH = 22;
  fillRoundRect(ctx, x, y, w, headerH, 5, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, headerH - 1, 5, theme.border, 1);

  const hMid = y + headerH / 2;
  drawStatusDot(ctx, x + 10, hMid, 3.5, theme.accent, true);
  ctx.font = fontSpec(10, 700);
  ctx.fillStyle = theme.accent;
  ctx.textBaseline = "middle";
  ctx.fillText("VAPOR", x + 18, hMid + 0.5);

  const statsStr = `${tui.readyAccounts}/${tui.totalAccounts} ready · ${tui.activeSessions} active · ep#${tui.swapEpoch}`;
  ctx.font = fontSpec(9.5, 500);
  const statsMaxW = w * 0.56;
  const fittedStats = truncateText(ctx, statsStr, statsMaxW);
  const statsW = ctx.measureText(fittedStats).width;
  ctx.fillStyle = theme.muted;
  ctx.fillText(fittedStats, x + w - statsW - 8, hMid + 0.5);

  const addrAvail = x + w - statsW - 18 - (x + 62);
  if (addrAvail > 40) {
    ctx.font = fontSpec(9.5, 400);
    ctx.fillStyle = theme.fg;
    ctx.fillText(truncateText(ctx, tui.daemonAddr, addrAvail), x + 60, hMid + 0.5);
  }

  y += headerH + 8;

  // Smooth gradient Kitty Graphics capacity gauge bar
  const gaugeLabelH = 14;
  ctx.font = fontSpec(9, 600);
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = "middle";
  ctx.fillText("POOLED CAPACITY (KITTY GFX)", x + 2, y + gaugeLabelH / 2);

  const pctStr = `${Math.round(tui.pooledUsedPct)}% used`;
  const pctW = ctx.measureText(pctStr).width;
  ctx.fillStyle = tui.pooledUsedPct >= 85 ? theme.warn : theme.fg;
  ctx.fillText(pctStr, x + w - pctW - 2, y + gaugeLabelH / 2);
  y += gaugeLabelH + 3;

  const gaugeH = 16;
  fillRoundRect(ctx, x, y, w, gaugeH, 8, theme.surface);
  strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, gaugeH - 1, 8, theme.border, 1);

  const innerX = x + 2;
  const innerY = y + 2;
  const innerW = w - 4;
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

    // Subtle top specular sheen for crisp Kitty-graphics look
    const sheen = ctx.createLinearGradient(0, innerY, 0, innerY + innerH);
    sheen.addColorStop(0, "rgba(255, 255, 255, 0.28)");
    sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.04)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0.16)");
    ctx.fillStyle = sheen;
    ctx.fillRect(innerX, innerY, fillW, innerH);
    ctx.restore();
  }

  // Subtle quartile ticks
  ctx.fillStyle = hexToRgba(theme.bg, 0.45);
  for (const frac of [0.25, 0.5, 0.75]) {
    const tx = innerX + innerW * frac;
    ctx.fillRect(tx, innerY + 1, 1, innerH - 2);
  }

  y += gaugeH + 9;

  // Reserve event footer
  const eventH = 22;
  const eventY = body.y + body.h - eventH - 8;
  const tableMaxY = eventY - 6;

  // Pool table headers
  const wide = w >= 430;
  const colAcc = x + 6;
  const colProv = x + Math.floor(w * (wide ? 0.28 : 0.34));
  const colState = x + Math.floor(w * (wide ? 0.41 : 0.49));
  const col5h = x + Math.floor(w * (wide ? 0.59 : 0.73));
  const col7d = x + Math.floor(w * 0.74);
  const colLease = x + Math.floor(w * 0.87);

  ctx.font = fontSpec(8.5, 600);
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = "middle";
  ctx.fillText("ACCOUNT", colAcc, y + 6);
  ctx.fillText("PROV", colProv, y + 6);
  ctx.fillText("STATE", colState, y + 6);
  ctx.fillText("5H", col5h, y + 6);
  if (wide) {
    ctx.fillText("7D", col7d, y + 6);
    ctx.fillText("LEASE", colLease, y + 6);
  }
  y += 14;

  ctx.fillStyle = theme.border;
  ctx.fillRect(x, y, w, 1);
  y += 4;

  const rowH = 21;
  for (const row of tui.rows) {
    if (y + rowH > tableMaxY) break;
    const rMid = y + rowH / 2;

    if (row.selected) {
      fillRoundRect(ctx, x, y, w, rowH, 4, hexToRgba(theme.selection, 0.82));
      fillRoundRect(ctx, x, y, 2.5, rowH, 1.5, theme.accent);
    }

    // Account ID
    ctx.font = fontSpec(9.5, row.selected ? 600 : 400);
    ctx.fillStyle = theme.fg;
    ctx.textBaseline = "middle";
    ctx.fillText(
      truncateText(ctx, row.accountId, colProv - colAcc - 6),
      colAcc,
      rMid + 0.5,
    );

    // Provider dot + name
    const pCol = providerColor(row.provider, theme);
    drawStatusDot(ctx, colProv + 3, rMid, 3, pCol, false);
    ctx.font = fontSpec(9, 600);
    ctx.fillStyle = pCol;
    ctx.fillText(
      truncateText(ctx, row.provider, colState - colProv - 14),
      colProv + 10,
      rMid + 0.5,
    );

    // Readiness pill
    const rCol = readinessColor(row.readiness, theme);
    drawPill(
      ctx,
      colState,
      y + 3,
      row.readiness,
      rCol,
      hexToRgba(rCol, 0.16),
      hexToRgba(rCol, 0.4),
      8,
      5,
      15,
    );

    // 5h usage bar + label
    const barW5 = wide ? 30 : 26;
    drawMiniProgressBar(
      ctx,
      col5h,
      rMid - 2,
      barW5,
      4,
      row.used5hPct,
      row.used5hPct >= 85 ? theme.warn : theme.accent,
      theme,
    );
    ctx.font = fontSpec(9, 400);
    ctx.fillStyle = theme.muted;
    ctx.fillText(`${Math.round(row.used5hPct)}%`, col5h + barW5 + 4, rMid + 0.5);

    if (wide) {
      const barW7 = 28;
      drawMiniProgressBar(
        ctx,
        col7d,
        rMid - 2,
        barW7,
        4,
        row.used7dPct,
        row.used7dPct >= 85 ? theme.err : theme.info,
        theme,
      );
      ctx.fillText(`${Math.round(row.used7dPct)}%`, col7d + barW7 + 4, rMid + 0.5);

      ctx.fillStyle = theme.muted;
      ctx.fillText(
        truncateText(ctx, row.lease, x + w - colLease - 4),
        colLease,
        rMid + 0.5,
      );
    }

    y += rowH + 2;
  }

  // Bottom event ticker
  if (eventY > body.y + 50) {
    fillRoundRect(ctx, x, eventY, w, eventH, 4, theme.surface);
    strokeRoundRect(
      ctx,
      x + 0.5,
      eventY + 0.5,
      w - 1,
      eventH - 1,
      4,
      theme.border,
      1,
    );
    const eMid = eventY + eventH / 2;
    ctx.font = fontSpec(9.5, 600);
    ctx.fillStyle = theme.accent;
    ctx.textBaseline = "middle";
    ctx.fillText("▸", x + 8, eMid + 0.5);

    ctx.font = fontSpec(9.5, 400);
    ctx.fillStyle = theme.muted;
    ctx.fillText(truncateText(ctx, tui.lastEvent, w - 24), x + 18, eMid + 0.5);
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
  // Pane container background
  fillRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 6, theme.bg);

  // Header
  const headerH = drawPaneHeader(ctx, pane, rect, theme);

  // Strictly clipped body so nothing can overflow the pane
  const bodyRect: Rect = {
    x: rect.x + 1,
    y: rect.y + headerH,
    w: Math.max(0, rect.w - 2),
    h: Math.max(0, rect.h - headerH - 1),
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(bodyRect.x, bodyRect.y, bodyRect.w, bodyRect.h);
  ctx.clip();
  renderPaneTui(ctx, pane.tui, bodyRect, theme);
  ctx.restore();

  // Pane border (highlighted when focused)
  strokeRoundRect(
    ctx,
    rect.x + 0.5,
    rect.y + 0.5,
    rect.w - 1,
    rect.h - 1,
    6,
    pane.focused ? theme.accent : theme.border,
    pane.focused ? 1.5 : 1,
  );
}

/**
 * Renders an EvaluatedScene at HiDPI 2x (1920x1160 backing store) onto a 2D
 * canvas suitable for upload as a crisp WebGL THREE.CanvasTexture.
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

  // Base window background
  ctx.fillStyle = theme.chromeBg;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Top chrome & tab bar
  const topY = drawChromeAndTabs(ctx, scene, theme);

  // Bottom status bar
  const statusH = 22;
  const statusY = LOGICAL_HEIGHT - statusH;

  // Pane workspace area
  const pad = 8;
  const contentRect: Rect = {
    x: pad,
    y: topY + pad,
    w: LOGICAL_WIDTH - pad * 2,
    h: Math.max(0, statusY - topY - pad * 2),
  };

  const paneRects = computePaneRects(scene, contentRect);
  for (let i = 0; i < paneRects.length; i += 1) {
    const pane = scene.panes[i];
    const rect = paneRects[i];
    if (!pane || !rect) continue;
    drawPane(ctx, pane, rect, theme);
  }

  drawBottomStatusBar(ctx, scene, theme, statusY, statusH);

  // Outer crisp hairline frame
  ctx.strokeStyle = theme.chromeBorder;
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, LOGICAL_WIDTH - 1, LOGICAL_HEIGHT - 1);

  ctx.restore();
}
