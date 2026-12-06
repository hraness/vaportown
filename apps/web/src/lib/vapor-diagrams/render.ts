// Source: https://github.com/vaportown/vapor-diagrams (src/render.ts)
import { renderIcon } from "./icons";
import {
  resolveToneColor,
  VAPOR_FONT_FAMILY,
  VAPOR_THEMES,
} from "./tokens";
import type { ToneName, VaporThemeTokens } from "./tokens";
import type {
  AnchorSide,
  DiagramArrow,
  DiagramCard,
  DiagramColumn,
  DiagramFooter,
  DiagramRow,
  DiagramSpec,
  DiagramSubcard,
  RenderDiagramOptions,
} from "./types";

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/**
 * Tufte + Alexander layout constants:
 * - High data-ink ratio (no background grid, no nested badge/footer boxes)
 * - Generous positive whitespace around every center
 * - Sparse, legible icons (20px on primary cards only)
 */
const DEFAULT_WIDTH = 980;
const DEFAULT_HEIGHT = 460;
const PAD_X = 32;
const TOP_BAR_H = 48;
const BODY_PAD_TOP = 26;
const BODY_PAD_BOTTOM = 26;
const CARD_GAP = 20;
const CARD_PAD_X = 18;
const CARD_PAD_Y = 16;
const SUBCARD_GAP = 10;
const ROW_H = 26;

const ALL_TONES: readonly ToneName[] = ["accent", "ok", "warn", "err", "muted"];

/**
 * Strict XML 1.0 escaping. Strips illegal control characters and escapes
 * all XML metacharacters so output is guaranteed well-formed XML.
 */
export function escapeXml(value: string): string {
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
  return cleaned
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, "_");
  return cleaned.length > 0 ? cleaned : "diagram";
}

function fmt(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function estimateTextWidth(text: string, fontSize: number): number {
  return text.length * fontSize * 0.61;
}

function fitText(text: string, maxWidthPx: number, fontSize: number): string {
  if (maxWidthPx <= 12) return "";
  const charW = fontSize * 0.61;
  const maxChars = Math.max(1, Math.floor(maxWidthPx / charW));
  if (text.length <= maxChars) return text;
  if (maxChars <= 2) return text.slice(0, maxChars);
  return `${text.slice(0, maxChars - 1)}…`;
}

function measureSubcardHeight(sub: DiagramSubcard): number {
  const headerH = 18;
  const linesH = sub.lines.length * 16;
  const padY = 14;
  const gapAfterTitle = sub.lines.length > 0 ? 4 : 0;
  return padY + headerH + gapAfterTitle + linesH;
}

function measureCardIntrinsicHeight(card: DiagramCard): number {
  let h = CARD_PAD_Y * 2;
  if (card.eyebrow) h += 17;
  h += 24; // title + 20px icon height
  if (card.subtitle) h += 17;

  const hasSubcards = (card.subcards?.length ?? 0) > 0;
  const hasRows = (card.rows?.length ?? 0) > 0;

  if (hasSubcards || hasRows) {
    h += 16; // hairline divider + breathing room
  }

  if (card.subcards && card.subcards.length > 0) {
    for (let i = 0; i < card.subcards.length; i++) {
      const sub = card.subcards[i]!;
      h += measureSubcardHeight(sub);
      if (i < card.subcards.length - 1) h += SUBCARD_GAP;
    }
  }

  if (hasSubcards && hasRows) {
    h += 10;
  }

  if (card.rows && card.rows.length > 0) {
    h += card.rows.length * ROW_H;
  }

  return Math.max(h, 80);
}

function measureFooterHeight(footer: DiagramFooter | undefined): number {
  if (!footer || footer.items.length === 0) return 0;
  const hasDetails = footer.items.some((item) => Boolean(item.detail));
  return hasDetails ? 60 : 44;
}

function computeColumnLayout(
  columns: readonly DiagramColumn[],
  totalWidth: number,
  colGap: number,
): readonly { readonly col: DiagramColumn; readonly x: number; readonly w: number }[] {
  if (columns.length === 0) return [];

  const innerW = Math.max(120, totalWidth - PAD_X * 2 - colGap * (columns.length - 1));
  let fixedW = 0;
  let totalFlex = 0;

  for (const col of columns) {
    if (col.width !== undefined && col.width > 0) {
      fixedW += col.width;
    } else {
      totalFlex += col.flex !== undefined && col.flex > 0 ? col.flex : 1;
    }
  }

  const remainingW = Math.max(0, innerW - fixedW);
  const result: { col: DiagramColumn; x: number; w: number }[] = [];
  let cursorX = PAD_X;

  for (const col of columns) {
    const w =
      col.width !== undefined && col.width > 0
        ? col.width
        : totalFlex > 0
          ? (remainingW * (col.flex !== undefined && col.flex > 0 ? col.flex : 1)) / totalFlex
          : innerW / columns.length;
    result.push({ col, x: cursorX, w });
    cursorX += w + colGap;
  }

  return result;
}

/**
 * Clean Tufte sub-section: left hairline tone bar + direct typography,
 * no nested boxes, no 12px micro-icons, no competing badge pills.
 */
function renderSubcard(
  sub: DiagramSubcard,
  x: number,
  y: number,
  w: number,
  theme: VaporThemeTokens,
): { readonly svg: string; readonly height: number } {
  const h = measureSubcardHeight(sub);
  const tone: ToneName = sub.tone ?? "muted";
  const stripeColor = resolveToneColor(theme, tone);
  const parts: string[] = [];

  // Subtle recessed fill + crisp 2px semantic left bar (no full border box)
  parts.push(
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="4" fill="${theme.subcard}" />`,
  );
  parts.push(
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="2.5" height="${fmt(h)}" rx="1.25" fill="${stripeColor}" />`,
  );

  const textX = x + 12;
  const titleY = y + 8;

  let tagW = 0;
  if (sub.badge) {
    const tagText = fitText(sub.badge, Math.min(96, w * 0.35), 9.5);
    tagW = Math.ceil(estimateTextWidth(tagText, 9.5)) + 10;
    parts.push(
      `<text x="${fmt(x + w - 10)}" y="${fmt(titleY + 11)}" fill="${stripeColor}" font-size="9.5" font-weight="600" letter-spacing="0.5" text-anchor="end">${escapeXml(tagText)}</text>`,
    );
  }

  const maxTitleW = w - 22 - tagW;
  const titleText = fitText(sub.title, maxTitleW, 11.5);
  parts.push(
    `<text x="${fmt(textX)}" y="${fmt(titleY + 11.5)}" fill="${theme.text}" font-size="11.5" font-weight="600">${escapeXml(titleText)}</text>`,
  );

  let lineY = titleY + 28;
  const maxLineW = w - 22;
  for (const line of sub.lines) {
    const fitted = fitText(line, maxLineW, 10.2);
    parts.push(
      `<text x="${fmt(textX)}" y="${fmt(lineY)}" fill="${theme.muted}" font-size="10.2">${escapeXml(fitted)}</text>`,
    );
    lineY += 16;
  }

  return { svg: parts.join(""), height: h };
}

/**
 * Tufte tabular row: hairline rule separation, semantic 5px indicator dot,
 * direct right-aligned metadata — no filled box per row, no tiny icons.
 */
function renderRow(
  row: DiagramRow,
  x: number,
  y: number,
  w: number,
  isLast: boolean,
  theme: VaporThemeTokens,
): string {
  const tone: ToneName = row.tone ?? "muted";
  const toneColor = resolveToneColor(theme, tone);
  const parts: string[] = [];

  parts.push(
    `<circle cx="${fmt(x + 4)}" cy="${fmt(y + ROW_H / 2)}" r="2.75" fill="${toneColor}" />`,
  );

  const labelX = x + 15;
  let metaW = 0;
  if (row.meta) {
    const metaText = fitText(row.meta, w * 0.44, 10);
    metaW = estimateTextWidth(metaText, 10) + 12;
    parts.push(
      `<text x="${fmt(x + w)}" y="${fmt(y + ROW_H / 2 + 3.5)}" fill="${theme.muted}" font-size="10" text-anchor="end">${escapeXml(metaText)}</text>`,
    );
  }

  const maxLabelW = w - 15 - metaW - 6;
  const labelText = fitText(row.label, maxLabelW, 11);
  parts.push(
    `<text x="${fmt(labelX)}" y="${fmt(y + ROW_H / 2 + 3.5)}" fill="${theme.text}" font-size="11">${escapeXml(labelText)}</text>`,
  );

  if (!isLast) {
    parts.push(
      `<line x1="${fmt(x)}" y1="${fmt(y + ROW_H)}" x2="${fmt(x + w)}" y2="${fmt(y + ROW_H)}" stroke="${theme.border}" stroke-opacity="0.55" stroke-width="0.75" />`,
    );
  }

  return parts.join("");
}

function renderCard(
  card: DiagramCard,
  rect: Rect,
  theme: VaporThemeTokens,
  iconMode: "nerd-font" | "vector",
): string {
  const parts: string[] = [];
  const cardTone: ToneName = card.tone ?? (card.accent ? "accent" : "muted");
  const accentColor = resolveToneColor(theme, cardTone);
  const borderColor = card.accent ? theme.accent : theme.border;
  const borderWidth = card.accent ? "1.5" : "1";

  parts.push(`<g data-card-id="${escapeXml(card.id)}">`);
  parts.push(
    `<rect x="${fmt(rect.x)}" y="${fmt(rect.y)}" width="${fmt(rect.w)}" height="${fmt(rect.h)}" rx="6" fill="${theme.card}" stroke="${borderColor}" stroke-width="${borderWidth}" />`,
  );

  let cursorY = rect.y + CARD_PAD_Y;
  const innerX = rect.x + CARD_PAD_X;
  const innerW = rect.w - CARD_PAD_X * 2;

  if (card.eyebrow) {
    const eyebrowColor = card.accent ? theme.accent : theme.muted;
    const eyebrowText = fitText(card.eyebrow.toUpperCase(), innerW, 9.8);
    parts.push(
      `<text x="${fmt(innerX)}" y="${fmt(cursorY + 10)}" fill="${eyebrowColor}" font-size="9.8" font-weight="600" letter-spacing="0.9">${escapeXml(eyebrowText)}</text>`,
    );
    cursorY += 17;
  }

  let titleX = innerX;
  if (card.icon) {
    const iconColor = card.accent || card.tone ? accentColor : theme.muted;
    parts.push(renderIcon(card.icon, innerX, cursorY, 20, iconColor, iconMode));
    titleX += 28;
  }

  const maxTitleW = innerW - (titleX - innerX);
  const titleText = fitText(card.title, maxTitleW, 14.5);
  parts.push(
    `<text x="${fmt(titleX)}" y="${fmt(cursorY + 15)}" fill="${theme.text}" font-size="14.5" font-weight="700">${escapeXml(titleText)}</text>`,
  );
  cursorY += 24;

  if (card.subtitle) {
    const subText = fitText(card.subtitle, innerW, 11);
    parts.push(
      `<text x="${fmt(innerX)}" y="${fmt(cursorY + 11)}" fill="${theme.muted}" font-size="11">${escapeXml(subText)}</text>`,
    );
    cursorY += 17;
  }

  const hasSubcards = (card.subcards?.length ?? 0) > 0;
  const hasRows = (card.rows?.length ?? 0) > 0;

  if (hasSubcards || hasRows) {
    cursorY += 6;
    parts.push(
      `<line x1="${fmt(innerX)}" y1="${fmt(cursorY)}" x2="${fmt(innerX + innerW)}" y2="${fmt(cursorY)}" stroke="${theme.border}" stroke-width="0.75" />`,
    );
    cursorY += 10;
  }

  if (card.subcards && card.subcards.length > 0) {
    for (let i = 0; i < card.subcards.length; i++) {
      const sub = card.subcards[i]!;
      const rendered = renderSubcard(sub, innerX, cursorY, innerW, theme);
      parts.push(rendered.svg);
      cursorY += rendered.height;
      if (i < card.subcards.length - 1) cursorY += SUBCARD_GAP;
    }
  }

  if (hasSubcards && hasRows) {
    cursorY += 10;
  }

  if (card.rows && card.rows.length > 0) {
    for (let i = 0; i < card.rows.length; i++) {
      const row = card.rows[i]!;
      parts.push(
        renderRow(row, innerX, cursorY, innerW, i === card.rows.length - 1, theme),
      );
      cursorY += ROW_H;
    }
  }

  parts.push(`</g>`);
  return parts.join("");
}

function getAnchorPoint(rect: Rect, side: AnchorSide): { readonly x: number; readonly y: number } {
  switch (side) {
    case "left":
      return { x: rect.x, y: rect.y + rect.h / 2 };
    case "right":
      return { x: rect.x + rect.w, y: rect.y + rect.h / 2 };
    case "top":
      return { x: rect.x + rect.w / 2, y: rect.y };
    case "bottom":
      return { x: rect.x + rect.w / 2, y: rect.y + rect.h };
  }
}

function resolveArrowSides(
  fromRect: Rect,
  toRect: Rect,
  arrow: DiagramArrow,
): { readonly fromSide: AnchorSide; readonly toSide: AnchorSide } {
  if (arrow.fromSide && arrow.toSide) {
    return { fromSide: arrow.fromSide, toSide: arrow.toSide };
  }
  if (toRect.x >= fromRect.x + fromRect.w - 1) {
    return { fromSide: arrow.fromSide ?? "right", toSide: arrow.toSide ?? "left" };
  }
  if (fromRect.x >= toRect.x + toRect.w - 1) {
    return { fromSide: arrow.fromSide ?? "left", toSide: arrow.toSide ?? "right" };
  }
  if (toRect.y >= fromRect.y + fromRect.h - 1) {
    return { fromSide: arrow.fromSide ?? "bottom", toSide: arrow.toSide ?? "top" };
  }
  return { fromSide: arrow.fromSide ?? "top", toSide: arrow.toSide ?? "bottom" };
}

function renderArrow(
  arrow: DiagramArrow,
  bounds: ReadonlyMap<string, Rect>,
  theme: VaporThemeTokens,
  safeId: string,
): string {
  const fromRect = bounds.get(arrow.from);
  const toRect = bounds.get(arrow.to);
  if (!fromRect || !toRect) return "";

  const { fromSide, toSide } = resolveArrowSides(fromRect, toRect, arrow);
  const p1 = getAnchorPoint(fromRect, fromSide);
  const p2 = getAnchorPoint(toRect, toSide);
  const tone: ToneName = arrow.tone ?? "accent";
  const color = resolveToneColor(theme, tone);

  const isHorizontal =
    (fromSide === "right" || fromSide === "left") &&
    (toSide === "left" || toSide === "right");
  const isVertical =
    (fromSide === "bottom" || fromSide === "top") &&
    (toSide === "top" || toSide === "bottom");

  const endInset = 3;
  const startInset = arrow.bidirectional ? 3 : 0;

  let x1 = p1.x;
  let y1 = p1.y;
  let x2 = p2.x;
  let y2 = p2.y;

  if (fromSide === "right") x1 += startInset;
  if (fromSide === "left") x1 -= startInset;
  if (fromSide === "bottom") y1 += startInset;
  if (fromSide === "top") y1 -= startInset;

  if (toSide === "left") x2 -= endInset;
  if (toSide === "right") x2 += endInset;
  if (toSide === "top") y2 -= endInset;
  if (toSide === "bottom") y2 += endInset;

  let pathD: string;
  let labelX: number;
  let labelY: number;

  if (isHorizontal) {
    const midX = (x1 + x2) / 2;
    if (Math.abs(y1 - y2) <= 1) {
      pathD = `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)}`;
    } else {
      pathD = `M ${fmt(x1)} ${fmt(y1)} L ${fmt(midX)} ${fmt(y1)} L ${fmt(midX)} ${fmt(y2)} L ${fmt(x2)} ${fmt(y2)}`;
    }
    labelX = midX;
    labelY = (y1 + y2) / 2;
  } else if (isVertical) {
    const midY = (y1 + y2) / 2;
    if (Math.abs(x1 - x2) <= 1) {
      pathD = `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x2)} ${fmt(y2)}`;
    } else {
      pathD = `M ${fmt(x1)} ${fmt(y1)} L ${fmt(x1)} ${fmt(midY)} L ${fmt(x2)} ${fmt(midY)} L ${fmt(x2)} ${fmt(y2)}`;
    }
    labelX = (x1 + x2) / 2;
    labelY = midY;
  } else {
    const cornerX = fromSide === "left" || fromSide === "right" ? x2 : x1;
    const cornerY = fromSide === "left" || fromSide === "right" ? y1 : y2;
    pathD = `M ${fmt(x1)} ${fmt(y1)} L ${fmt(cornerX)} ${fmt(cornerY)} L ${fmt(x2)} ${fmt(y2)}`;
    labelX = cornerX;
    labelY = cornerY;
  }

  const dashAttr = arrow.dashed ? ` stroke-dasharray="4 3"` : "";
  const markerEnd = ` marker-end="url(#${safeId}-arrow-${tone})"`;
  const markerStart = arrow.bidirectional
    ? ` marker-start="url(#${safeId}-arrow-start-${tone})"`
    : "";

  const parts: string[] = [];
  parts.push(
    `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"${dashAttr}${markerStart}${markerEnd} />`,
  );

  // Direct Tufte labeling: clean canvas knock-out halo, no enclosing border box
  if (arrow.label) {
    const line1 = fitText(arrow.label, 98, 9.5);
    const line2 = arrow.sublabel ? fitText(arrow.sublabel, 98, 8.8) : undefined;
    const w1 = estimateTextWidth(line1, 9.5);
    const w2 = line2 ? estimateTextWidth(line2, 8.8) : 0;
    const pillW = Math.max(w1, w2) + 12;
    const pillH = line2 ? 28 : 18;
    const pillX = labelX - pillW / 2;
    const pillY = labelY - pillH / 2;

    parts.push(
      `<rect x="${fmt(pillX)}" y="${fmt(pillY)}" width="${fmt(pillW)}" height="${fmt(pillH)}" rx="3" fill="${theme.canvas}" />`,
    );
    if (line2) {
      parts.push(
        `<text x="${fmt(labelX)}" y="${fmt(pillY + 11.5)}" fill="${theme.text}" font-size="9.5" font-weight="600" text-anchor="middle">${escapeXml(line1)}</text>`,
      );
      parts.push(
        `<text x="${fmt(labelX)}" y="${fmt(pillY + 23)}" fill="${theme.muted}" font-size="8.8" text-anchor="middle">${escapeXml(line2)}</text>`,
      );
    } else {
      parts.push(
        `<text x="${fmt(labelX)}" y="${fmt(pillY + 12.5)}" fill="${theme.text}" font-size="9.5" font-weight="600" text-anchor="middle">${escapeXml(line1)}</text>`,
      );
    }
  }

  return parts.join("");
}

/**
 * Quiet Tufte caption strip: hairline separator + direct typographic columns,
 * zero nested mini-boxes or micro-icons.
 */
function renderFooter(
  footer: DiagramFooter,
  y: number,
  width: number,
  height: number,
  theme: VaporThemeTokens,
): string {
  if (footer.items.length === 0) return "";
  const parts: string[] = [];

  parts.push(
    `<line x1="${fmt(PAD_X)}" y1="${fmt(y)}" x2="${fmt(width - PAD_X)}" y2="${fmt(y)}" stroke="${theme.border}" stroke-width="0.75" />`,
  );

  const gap = 20;
  const innerW = width - PAD_X * 2 - gap * (footer.items.length - 1);
  const cellW = innerW / footer.items.length;
  const topY = y + (height - (footer.items.some((i) => i.detail) ? 28 : 14)) / 2;

  for (let i = 0; i < footer.items.length; i++) {
    const item = footer.items[i]!;
    const cx = PAD_X + i * (cellW + gap);
    const tone: ToneName = item.tone ?? "muted";
    const toneColor = resolveToneColor(theme, tone);

    parts.push(
      `<circle cx="${fmt(cx + 3.5)}" cy="${fmt(topY + 6.5)}" r="2.75" fill="${toneColor}" />`,
    );
    parts.push(
      `<text x="${fmt(cx + 13)}" y="${fmt(topY + 10)}" fill="${theme.text}" font-size="10.5" font-weight="600">${escapeXml(fitText(item.label, cellW - 14, 10.5))}</text>`,
    );

    if (item.detail) {
      parts.push(
        `<text x="${fmt(cx + 13)}" y="${fmt(topY + 25)}" fill="${theme.muted}" font-size="9.8">${escapeXml(fitText(item.detail, cellW - 14, 9.8))}</text>`,
      );
    }
  }

  return parts.join("");
}

/**
 * Renders a declarative `DiagramSpec` to a deterministic, standalone SVG string.
 */
export function renderDiagram(
  spec: DiagramSpec,
  options: RenderDiagramOptions = {},
): string {
  const themeName = options.theme ?? "dark";
  const iconMode = options.iconMode ?? "vector";
  const theme = VAPOR_THEMES[themeName];

  const width = Math.max(360, spec.width ?? DEFAULT_WIDTH);
  const minHeight = Math.max(200, spec.height ?? DEFAULT_HEIGHT);
  const safeId = sanitizeId(spec.id);

  const hasArrows = (spec.arrows?.length ?? 0) > 0;
  const colGap = hasArrows ? 68 : 24;
  const colLayout = computeColumnLayout(spec.columns, width, colGap);

  const colIntrinsicHeights = colLayout.map(({ col }) => {
    if (col.cards.length === 0) return 80;
    let total = 0;
    for (let i = 0; i < col.cards.length; i++) {
      total += measureCardIntrinsicHeight(col.cards[i]!);
      if (i < col.cards.length - 1) total += CARD_GAP;
    }
    return total;
  });

  const footerH = measureFooterHeight(spec.footer);
  const maxColIntrinsicH = colIntrinsicHeights.reduce((a, b) => Math.max(a, b), 80);
  const minBodyH = Math.max(
    80,
    minHeight - TOP_BAR_H - BODY_PAD_TOP - BODY_PAD_BOTTOM - footerH,
  );
  const bodyH = Math.max(maxColIntrinsicH, minBodyH);
  const height = TOP_BAR_H + BODY_PAD_TOP + bodyH + BODY_PAD_BOTTOM + footerH;
  const bodyTop = TOP_BAR_H + BODY_PAD_TOP;

  const bounds = new Map<string, Rect>();
  const cardPlacements: { readonly card: DiagramCard; readonly rect: Rect }[] = [];

  for (let ci = 0; ci < colLayout.length; ci++) {
    const { col, x, w } = colLayout[ci]!;
    bounds.set(col.id, { x, y: bodyTop, w, h: bodyH });

    if (col.cards.length === 0) continue;

    const intrinsicHeights = col.cards.map((c) => measureCardIntrinsicHeight(c));
    const sumIntrinsic = intrinsicHeights.reduce((a, b) => a + b, 0);
    const gapsH = CARD_GAP * (col.cards.length - 1);
    const extraH = Math.max(0, bodyH - sumIntrinsic - gapsH);

    let cursorY = bodyTop;
    for (let i = 0; i < col.cards.length; i++) {
      const card = col.cards[i]!;
      const baseH = intrinsicHeights[i]!;
      const share = sumIntrinsic > 0 ? (extraH * baseH) / sumIntrinsic : extraH / col.cards.length;
      const cardH = baseH + share;
      const rect: Rect = { x, y: cursorY, w, h: cardH };
      bounds.set(card.id, rect);
      cardPlacements.push({ card, rect });
      cursorY += cardH + CARD_GAP;
    }
  }

  // Clean arrowhead markers only (no background grid chartjunk)
  const markerDefs = ALL_TONES.map((tone) => {
    const color = resolveToneColor(theme, tone);
    return [
      `<marker id="${safeId}-arrow-${tone}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">`,
      `<path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="${color}" />`,
      `</marker>`,
      `<marker id="${safeId}-arrow-start-${tone}" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">`,
      `<path d="M 9 1.5 L 1.5 5 L 9 8.5 z" fill="${color}" />`,
      `</marker>`,
    ].join("");
  }).join("");

  const defs = `<defs>${markerDefs}</defs>`;

  // Calm Tufte header: direct typography, subtle hairline rule, no boxed badges
  const headerParts: string[] = [];
  headerParts.push(
    `<line x1="${fmt(PAD_X)}" y1="${fmt(TOP_BAR_H)}" x2="${fmt(width - PAD_X)}" y2="${fmt(TOP_BAR_H)}" stroke="${theme.border}" stroke-width="0.75" />`,
  );

  let badgeW = 0;
  if (spec.headerBadge) {
    const badgeText = fitText(spec.headerBadge, Math.min(280, width * 0.36), 10.5);
    badgeW = Math.ceil(estimateTextWidth(badgeText, 10.5)) + 16;
    headerParts.push(
      `<text x="${fmt(width - PAD_X)}" y="${fmt(TOP_BAR_H / 2 + 4)}" fill="${theme.muted}" font-size="10.5" font-weight="500" letter-spacing="0.6" text-anchor="end">${escapeXml(badgeText)}</text>`,
    );
  }

  const maxEyebrowW = width - PAD_X * 2 - (badgeW > 0 ? badgeW + 12 : 0);
  const eyebrowText = fitText(spec.eyebrow, maxEyebrowW, 11.5);
  headerParts.push(
    `<text x="${fmt(PAD_X)}" y="${fmt(TOP_BAR_H / 2 + 4)}" fill="${theme.text}" font-size="11.5" font-weight="700" letter-spacing="0.8">${escapeXml(eyebrowText)}</text>`,
  );

  const cardsSvg = cardPlacements
    .map(({ card, rect }) => renderCard(card, rect, theme, iconMode))
    .join("");

  const arrowsSvg = (spec.arrows ?? [])
    .map((arrow) => renderArrow(arrow, bounds, theme, safeId))
    .join("");

  const footerSvg =
    spec.footer && footerH > 0
      ? renderFooter(spec.footer, height - footerH, width, footerH, theme)
      : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(width)} ${fmt(height)}" width="${fmt(width)}" height="${fmt(height)}" role="img" aria-label="${escapeXml(spec.ariaLabel)}" data-vapor-diagram="${escapeXml(spec.id)}" data-theme="${themeName}" data-icon-mode="${iconMode}">`,
    defs,
    `<style>text{font-family:${escapeXml(VAPOR_FONT_FAMILY)};}</style>`,
    `<rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" rx="8" fill="${theme.canvas}" />`,
    `<rect x="0.5" y="0.5" width="${fmt(width - 1)}" height="${fmt(height - 1)}" rx="8" fill="none" stroke="${theme.border}" stroke-width="1" />`,
    headerParts.join(""),
    cardsSvg,
    arrowsSvg,
    footerSvg,
    `</svg>`,
  ].join("\n");
}
