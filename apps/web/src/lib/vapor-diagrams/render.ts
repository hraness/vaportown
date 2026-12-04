// Source: https://github.com/hraness/vapor-diagrams (src/render.ts)
import { renderIcon } from "./icons";
import {
  resolveToneColor,
  resolveToneSoftColor,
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

const DEFAULT_WIDTH = 960;
const DEFAULT_HEIGHT = 440;
const PAD_X = 24;
const TOP_BAR_H = 44;
const BODY_PAD_TOP = 18;
const BODY_PAD_BOTTOM = 18;
const CARD_GAP = 14;
const CARD_PAD_X = 14;
const CARD_PAD_Y = 12;
const SUBCARD_GAP = 8;
const ROW_GAP = 5;
const ROW_H = 22;

const ALL_TONES: readonly ToneName[] = ["accent", "ok", "warn", "err", "muted"];

/**
 * Strict XML 1.0 escaping. Strips illegal control characters and escapes
 * all XML metacharacters so output is guaranteed well-formed XML.
 */
export function escapeXml(value: string): string {
  // Strip XML 1.0 disallowed control characters (keep \t, \n, \r)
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
  const headerH = 16;
  const linesH = sub.lines.length * 14;
  const padY = 14; // 7 top + 7 bottom
  const gapAfterTitle = sub.lines.length > 0 ? 4 : 0;
  return padY + headerH + gapAfterTitle + linesH;
}

function measureCardIntrinsicHeight(card: DiagramCard): number {
  let h = CARD_PAD_Y * 2;
  if (card.eyebrow) h += 15;
  h += 19; // title
  if (card.subtitle) h += 15;

  const hasSubcards = (card.subcards?.length ?? 0) > 0;
  const hasRows = (card.rows?.length ?? 0) > 0;

  if (hasSubcards || hasRows) {
    h += 12; // divider + gap
  }

  if (card.subcards && card.subcards.length > 0) {
    for (let i = 0; i < card.subcards.length; i++) {
      const sub = card.subcards[i]!;
      h += measureSubcardHeight(sub);
      if (i < card.subcards.length - 1) h += SUBCARD_GAP;
    }
  }

  if (hasSubcards && hasRows) {
    h += 8;
  }

  if (card.rows && card.rows.length > 0) {
    h += card.rows.length * ROW_H + (card.rows.length - 1) * ROW_GAP;
  }

  return Math.max(h, 64);
}

function measureFooterHeight(footer: DiagramFooter | undefined): number {
  if (!footer || footer.items.length === 0) return 0;
  const hasDetails = footer.items.some((item) => Boolean(item.detail));
  const eyebrowH = footer.eyebrow ? 16 : 0;
  return (hasDetails ? 52 : 38) + eyebrowH;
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

function renderSubcard(
  sub: DiagramSubcard,
  x: number,
  y: number,
  w: number,
  theme: VaporThemeTokens,
  iconMode: "nerd-font" | "vector",
): { readonly svg: string; readonly height: number } {
  const h = measureSubcardHeight(sub);
  const tone: ToneName = sub.tone ?? "muted";
  const stripeColor = resolveToneColor(theme, tone);
  const badgeBg = resolveToneSoftColor(theme, tone);
  const parts: string[] = [];

  parts.push(
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" rx="4" fill="${theme.subcard}" stroke="${theme.border}" stroke-width="0.75" />`,
  );
  // Left tone stripe
  parts.push(
    `<rect x="${fmt(x + 0.5)}" y="${fmt(y + 0.5)}" width="3" height="${fmt(h - 1)}" rx="1.5" fill="${stripeColor}" />`,
  );

  let titleX = x + 11;
  const titleY = y + 7;

  if (sub.icon) {
    parts.push(renderIcon(sub.icon, titleX, titleY + 1, 12, stripeColor, iconMode));
    titleX += 17;
  }

  let badgeW = 0;
  if (sub.badge) {
    const badgeText = fitText(sub.badge, Math.min(110, w * 0.4), 9);
    badgeW = Math.ceil(estimateTextWidth(badgeText, 9)) + 10;
    const badgeX = x + w - badgeW - 8;
    const badgeY = y + 6;
    parts.push(
      `<rect x="${fmt(badgeX)}" y="${fmt(badgeY)}" width="${fmt(badgeW)}" height="15" rx="3" fill="${badgeBg}" stroke="${stripeColor}" stroke-opacity="0.45" stroke-width="0.75" />`,
    );
    parts.push(
      `<text x="${fmt(badgeX + badgeW / 2)}" y="${fmt(badgeY + 10.5)}" fill="${stripeColor}" font-size="9" font-weight="600" text-anchor="middle">${escapeXml(badgeText)}</text>`,
    );
  }

  const maxTitleW = w - (titleX - x) - (badgeW > 0 ? badgeW + 14 : 10);
  const titleText = fitText(sub.title, maxTitleW, 11);
  parts.push(
    `<text x="${fmt(titleX)}" y="${fmt(titleY + 11)}" fill="${theme.text}" font-size="11" font-weight="600">${escapeXml(titleText)}</text>`,
  );

  let lineY = titleY + 26;
  const lineX = x + 11;
  const maxLineW = w - 20;
  for (const line of sub.lines) {
    const fitted = fitText(line, maxLineW, 9.8);
    parts.push(
      `<text x="${fmt(lineX)}" y="${fmt(lineY)}" fill="${theme.muted}" font-size="9.8">${escapeXml(fitted)}</text>`,
    );
    lineY += 14;
  }

  return { svg: parts.join(""), height: h };
}

function renderRow(
  row: DiagramRow,
  x: number,
  y: number,
  w: number,
  theme: VaporThemeTokens,
  iconMode: "nerd-font" | "vector",
): string {
  const tone: ToneName = row.tone ?? "muted";
  const toneColor = resolveToneColor(theme, tone);
  const parts: string[] = [];

  parts.push(
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(ROW_H)}" rx="3" fill="${theme.subcard}" />`,
  );

  let labelX = x + 8;
  if (row.icon) {
    parts.push(renderIcon(row.icon, labelX, y + 5, 12, toneColor, iconMode));
    labelX += 17;
  } else {
    parts.push(
      `<circle cx="${fmt(labelX + 3)}" cy="${fmt(y + ROW_H / 2)}" r="2.5" fill="${toneColor}" />`,
    );
    labelX += 11;
  }

  let metaW = 0;
  if (row.meta) {
    const metaText = fitText(row.meta, w * 0.45, 9.5);
    metaW = estimateTextWidth(metaText, 9.5) + 10;
    parts.push(
      `<text x="${fmt(x + w - 8)}" y="${fmt(y + 14.5)}" fill="${theme.muted}" font-size="9.5" text-anchor="end">${escapeXml(metaText)}</text>`,
    );
  }

  const maxLabelW = w - (labelX - x) - metaW - 8;
  const labelText = fitText(row.label, maxLabelW, 10.2);
  parts.push(
    `<text x="${fmt(labelX)}" y="${fmt(y + 14.5)}" fill="${theme.text}" font-size="10.2">${escapeXml(labelText)}</text>`,
  );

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
  const borderWidth = card.accent ? "1.25" : "1";

  parts.push(
    `<g data-card-id="${escapeXml(card.id)}">`,
  );
  parts.push(
    `<rect x="${fmt(rect.x)}" y="${fmt(rect.y)}" width="${fmt(rect.w)}" height="${fmt(rect.h)}" rx="6" fill="${theme.card}" stroke="${borderColor}" stroke-width="${borderWidth}" />`,
  );

  if (card.accent) {
    parts.push(
      `<rect x="${fmt(rect.x + 1)}" y="${fmt(rect.y + 1)}" width="${fmt(rect.w - 2)}" height="3" rx="1.5" fill="${theme.accent}" />`,
    );
  }

  let cursorY = rect.y + CARD_PAD_Y;
  const innerX = rect.x + CARD_PAD_X;
  const innerW = rect.w - CARD_PAD_X * 2;

  if (card.eyebrow) {
    const eyebrowColor = card.accent || card.tone ? accentColor : theme.muted;
    const eyebrowText = fitText(card.eyebrow.toUpperCase(), innerW, 9.5);
    parts.push(
      `<text x="${fmt(innerX)}" y="${fmt(cursorY + 10)}" fill="${eyebrowColor}" font-size="9.5" font-weight="600" letter-spacing="0.9">${escapeXml(eyebrowText)}</text>`,
    );
    cursorY += 15;
  }

  let titleX = innerX;
  if (card.icon) {
    const iconColor = card.accent || card.tone ? accentColor : theme.accent;
    parts.push(renderIcon(card.icon, innerX, cursorY + 2, 14, iconColor, iconMode));
    titleX += 20;
  }

  const maxTitleW = innerW - (titleX - innerX);
  const titleText = fitText(card.title, maxTitleW, 13.5);
  parts.push(
    `<text x="${fmt(titleX)}" y="${fmt(cursorY + 13.5)}" fill="${theme.text}" font-size="13.5" font-weight="700">${escapeXml(titleText)}</text>`,
  );
  cursorY += 19;

  if (card.subtitle) {
    const subText = fitText(card.subtitle, innerW, 10.2);
    parts.push(
      `<text x="${fmt(innerX)}" y="${fmt(cursorY + 10.5)}" fill="${theme.muted}" font-size="10.2">${escapeXml(subText)}</text>`,
    );
    cursorY += 15;
  }

  const hasSubcards = (card.subcards?.length ?? 0) > 0;
  const hasRows = (card.rows?.length ?? 0) > 0;

  if (hasSubcards || hasRows) {
    cursorY += 4;
    parts.push(
      `<line x1="${fmt(innerX)}" y1="${fmt(cursorY)}" x2="${fmt(innerX + innerW)}" y2="${fmt(cursorY)}" stroke="${theme.border}" stroke-width="0.75" />`,
    );
    cursorY += 8;
  }

  if (card.subcards && card.subcards.length > 0) {
    for (let i = 0; i < card.subcards.length; i++) {
      const sub = card.subcards[i]!;
      const rendered = renderSubcard(sub, innerX, cursorY, innerW, theme, iconMode);
      parts.push(rendered.svg);
      cursorY += rendered.height;
      if (i < card.subcards.length - 1) cursorY += SUBCARD_GAP;
    }
  }

  if (hasSubcards && hasRows) {
    cursorY += 8;
  }

  if (card.rows && card.rows.length > 0) {
    for (let i = 0; i < card.rows.length; i++) {
      const row = card.rows[i]!;
      parts.push(renderRow(row, innerX, cursorY, innerW, theme, iconMode));
      cursorY += ROW_H;
      if (i < card.rows.length - 1) cursorY += ROW_GAP;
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

  // Pull endpoint back slightly so arrowhead tip lands cleanly at border
  const endInset = 2;
  const startInset = arrow.bidirectional ? 2 : 0;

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
    // L-shaped orthogonal bend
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

  if (arrow.label) {
    const line1 = fitText(arrow.label, 92, 8.8);
    const line2 = arrow.sublabel ? fitText(arrow.sublabel, 92, 8.2) : undefined;
    const w1 = estimateTextWidth(line1, 8.8);
    const w2 = line2 ? estimateTextWidth(line2, 8.2) : 0;
    const pillW = Math.max(w1, w2) + 12;
    const pillH = line2 ? 26 : 16;
    const pillX = labelX - pillW / 2;
    const pillY = labelY - pillH / 2;

    parts.push(
      `<rect x="${fmt(pillX)}" y="${fmt(pillY)}" width="${fmt(pillW)}" height="${fmt(pillH)}" rx="3" fill="${theme.canvas}" stroke="${color}" stroke-opacity="0.65" stroke-width="0.85" />`,
    );
    if (line2) {
      parts.push(
        `<text x="${fmt(labelX)}" y="${fmt(pillY + 10.5)}" fill="${theme.text}" font-size="8.8" font-weight="600" text-anchor="middle">${escapeXml(line1)}</text>`,
      );
      parts.push(
        `<text x="${fmt(labelX)}" y="${fmt(pillY + 21)}" fill="${theme.muted}" font-size="8.2" text-anchor="middle">${escapeXml(line2)}</text>`,
      );
    } else {
      parts.push(
        `<text x="${fmt(labelX)}" y="${fmt(pillY + 11)}" fill="${theme.text}" font-size="8.8" font-weight="600" text-anchor="middle">${escapeXml(line1)}</text>`,
      );
    }
  }

  return parts.join("");
}

function renderFooter(
  footer: DiagramFooter,
  y: number,
  width: number,
  height: number,
  theme: VaporThemeTokens,
  iconMode: "nerd-font" | "vector",
): string {
  if (footer.items.length === 0) return "";
  const parts: string[] = [];

  parts.push(
    `<line x1="1" y1="${fmt(y)}" x2="${fmt(width - 1)}" y2="${fmt(y)}" stroke="${theme.border}" stroke-width="1" />`,
  );

  let itemsY = y + 10;
  if (footer.eyebrow) {
    const eyebrowText = fitText(footer.eyebrow.toUpperCase(), width - PAD_X * 2, 9);
    parts.push(
      `<text x="${fmt(PAD_X)}" y="${fmt(y + 17)}" fill="${theme.muted}" font-size="9" font-weight="600" letter-spacing="0.9">${escapeXml(eyebrowText)}</text>`,
    );
    itemsY = y + 24;
  }

  const gap = 10;
  const innerW = width - PAD_X * 2 - gap * (footer.items.length - 1);
  const cellW = innerW / footer.items.length;
  const cellH = Math.max(24, y + height - itemsY - 10);

  for (let i = 0; i < footer.items.length; i++) {
    const item = footer.items[i]!;
    const cx = PAD_X + i * (cellW + gap);
    const tone: ToneName = item.tone ?? "ok";
    const toneColor = resolveToneColor(theme, tone);

    parts.push(
      `<rect x="${fmt(cx)}" y="${fmt(itemsY)}" width="${fmt(cellW)}" height="${fmt(cellH)}" rx="4" fill="${theme.card}" stroke="${theme.border}" stroke-width="0.75" />`,
    );
    parts.push(
      `<rect x="${fmt(cx + 0.5)}" y="${fmt(itemsY + 0.5)}" width="2.5" height="${fmt(cellH - 1)}" rx="1" fill="${toneColor}" />`,
    );

    let textX = cx + 10;
    const labelBaseline = item.detail ? itemsY + 14.5 : itemsY + cellH / 2 + 3.5;

    if (item.icon) {
      const iconY = item.detail ? itemsY + 5 : itemsY + (cellH - 12) / 2;
      parts.push(renderIcon(item.icon, textX, iconY, 12, toneColor, iconMode));
      textX += 16;
    }

    const maxLabelW = cellW - (textX - cx) - 8;
    parts.push(
      `<text x="${fmt(textX)}" y="${fmt(labelBaseline)}" fill="${theme.text}" font-size="10" font-weight="600">${escapeXml(fitText(item.label, maxLabelW, 10))}</text>`,
    );

    if (item.detail) {
      parts.push(
        `<text x="${fmt(cx + 10)}" y="${fmt(itemsY + 28.5)}" fill="${theme.muted}" font-size="9.2">${escapeXml(fitText(item.detail, cellW - 18, 9.2))}</text>`,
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
  const colGap = hasArrows ? 56 : 20;
  const colLayout = computeColumnLayout(spec.columns, width, colGap);

  // Measure intrinsic heights per column
  const colIntrinsicHeights = colLayout.map(({ col }) => {
    if (col.cards.length === 0) return 64;
    let total = 0;
    for (let i = 0; i < col.cards.length; i++) {
      total += measureCardIntrinsicHeight(col.cards[i]!);
      if (i < col.cards.length - 1) total += CARD_GAP;
    }
    return total;
  });

  const footerH = measureFooterHeight(spec.footer);
  const maxColIntrinsicH = colIntrinsicHeights.reduce((a, b) => Math.max(a, b), 64);
  const minBodyH = Math.max(
    64,
    minHeight - TOP_BAR_H - BODY_PAD_TOP - BODY_PAD_BOTTOM - footerH,
  );
  const bodyH = Math.max(maxColIntrinsicH, minBodyH);
  const height = TOP_BAR_H + BODY_PAD_TOP + bodyH + BODY_PAD_BOTTOM + footerH;
  const bodyTop = TOP_BAR_H + BODY_PAD_TOP;

  // Compute card & column bounding rectangles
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

  // Build SVG <defs> (grid pattern + tone arrowhead markers)
  const gridId = `${safeId}-grid`;
  const markerDefs = ALL_TONES.map((tone) => {
    const color = resolveToneColor(theme, tone);
    return [
      `<marker id="${safeId}-arrow-${tone}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">`,
      `<path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="${color}" />`,
      `</marker>`,
      `<marker id="${safeId}-arrow-start-${tone}" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto">`,
      `<path d="M 9 1.5 L 1.5 5 L 9 8.5 z" fill="${color}" />`,
      `</marker>`,
    ].join("");
  }).join("");

  const defs = [
    `<defs>`,
    `<pattern id="${gridId}" width="20" height="20" patternUnits="userSpaceOnUse">`,
    `<path d="M 20 0 L 0 0 0 20" fill="none" stroke="${theme.grid}" stroke-width="0.75" />`,
    `</pattern>`,
    markerDefs,
    `</defs>`,
  ].join("");

  // Header bar
  const headerParts: string[] = [];
  headerParts.push(
    `<line x1="1" y1="${fmt(TOP_BAR_H)}" x2="${fmt(width - 1)}" y2="${fmt(TOP_BAR_H)}" stroke="${theme.border}" stroke-width="1" />`,
  );
  headerParts.push(
    `<rect x="${fmt(PAD_X)}" y="${fmt((TOP_BAR_H - 8) / 2)}" width="8" height="8" rx="1.5" fill="${theme.accent}" />`,
  );

  let badgeW = 0;
  if (spec.headerBadge) {
    const badgeText = fitText(spec.headerBadge, Math.min(260, width * 0.35), 10);
    badgeW = Math.ceil(estimateTextWidth(badgeText, 10)) + 16;
    const badgeX = width - PAD_X - badgeW;
    const badgeY = (TOP_BAR_H - 22) / 2;
    headerParts.push(
      `<rect x="${fmt(badgeX)}" y="${fmt(badgeY)}" width="${fmt(badgeW)}" height="22" rx="4" fill="${theme.subcard}" stroke="${theme.border}" stroke-width="0.85" />`,
    );
    headerParts.push(
      `<text x="${fmt(badgeX + badgeW / 2)}" y="${fmt(badgeY + 14.5)}" fill="${theme.muted}" font-size="10" font-weight="600" text-anchor="middle">${escapeXml(badgeText)}</text>`,
    );
  }

  const maxEyebrowW = width - PAD_X * 2 - 20 - (badgeW > 0 ? badgeW + 14 : 0);
  const eyebrowText = fitText(spec.eyebrow, maxEyebrowW, 11);
  headerParts.push(
    `<text x="${fmt(PAD_X + 16)}" y="${fmt(TOP_BAR_H / 2 + 4)}" fill="${theme.text}" font-size="11" font-weight="600" letter-spacing="1.1">${escapeXml(eyebrowText)}</text>`,
  );

  // Cards
  const cardsSvg = cardPlacements
    .map(({ card, rect }) => renderCard(card, rect, theme, iconMode))
    .join("");

  // Arrows
  const arrowsSvg = (spec.arrows ?? [])
    .map((arrow) => renderArrow(arrow, bounds, theme, safeId))
    .join("");

  // Footer
  const footerSvg =
    spec.footer && footerH > 0
      ? renderFooter(spec.footer, height - footerH, width, footerH, theme, iconMode)
      : "";

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(width)} ${fmt(height)}" width="${fmt(width)}" height="${fmt(height)}" role="img" aria-label="${escapeXml(spec.ariaLabel)}" data-vapor-diagram="${escapeXml(spec.id)}" data-theme="${themeName}" data-icon-mode="${iconMode}">`,
    defs,
    `<style>text{font-family:${escapeXml(VAPOR_FONT_FAMILY)};}</style>`,
    `<rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" rx="8" fill="${theme.canvas}" />`,
    `<rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" rx="8" fill="url(#${gridId})" />`,
    `<rect x="0.5" y="0.5" width="${fmt(width - 1)}" height="${fmt(height - 1)}" rx="8" fill="none" stroke="${theme.border}" stroke-width="1" />`,
    headerParts.join(""),
    cardsSvg,
    arrowsSvg,
    footerSvg,
    `</svg>`,
  ].join("\n");
}
