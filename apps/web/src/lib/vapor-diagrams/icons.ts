// Source: https://github.com/vaportown/vapor-diagrams (src/icons.ts)
import { VAPOR_FONT_FAMILY } from "./tokens";

/**
 * Dual-mode icon system for Vapor Town diagrams.
 *
 * - "nerd-font": renders the exact verified OpenMono Nerd Font v1.001 Unicode codepoint
 *   (matching apps/web/src/components/NerdGlyph.tsx on vapor.town).
 * - "vector": renders crisp 16x16 stroke-based inline SVG paths so standalone GitHub
 *   README <img src="...svg"> diagrams render faithfully with zero tofu boxes.
 */

export type IconMode = "nerd-font" | "vector";

export interface VaporIconDefinition {
  readonly nerdGlyph: string;
  /** Inline SVG path `d` strings in a 16x16 coordinate space (stroke-width="1.5"). */
  readonly vectorPaths: readonly string[];
}

export const VAPOR_ICONS = {
  terminal: {
    nerdGlyph: "\uEA85", // cod-terminal
    vectorPaths: [
      "M2 3.5h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z",
      "M4 6.5l2.2 1.8L4 10.1",
      "M7.8 10.1h3.8",
    ],
  },
  server: {
    nerdGlyph: "\uF473", // oct-server
    vectorPaths: [
      "M2.5 2.5h11a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z",
      "M2.5 9.5h11a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1Z",
      "M4.5 5h.01M4.5 12h.01M8 5h4M8 12h4",
    ],
  },
  globe: {
    nerdGlyph: "\uEB01", // cod-globe
    vectorPaths: [
      "M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z",
      "M1.8 8h12.4",
      "M8 1.5c1.9 1.8 2.9 4.1 2.9 6.5s-1 4.7-2.9 6.5c-1.9-1.8-2.9-4.1-2.9-6.5s1-4.7 2.9-6.5Z",
    ],
  },
  plug: {
    nerdGlyph: "\uF492", // oct-plug
    vectorPaths: [
      "M6 1.8v3.2M10 1.8v3.2",
      "M4 5h8v2.5a4 4 0 0 1-8 0V5Z",
      "M8 11.5v2.7",
    ],
  },
  shield: {
    nerdGlyph: "\uF132", // fa-shield
    vectorPaths: [
      "M8 1.6 13.5 3.8v3.9c0 3.4-2.3 5.7-5.5 6.8-3.2-1.1-5.5-3.4-5.5-6.8V3.8L8 1.6Z",
      "M5.8 8l1.6 1.6L10.6 6.4",
    ],
  },
  lock: {
    nerdGlyph: "\uEA75", // cod-lock
    vectorPaths: [
      "M3.5 7.5h9a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z",
      "M5.2 7.5V5.2a2.8 2.8 0 0 1 5.6 0v2.3",
      "M8 10.2v1.8",
    ],
  },
  key: {
    nerdGlyph: "\uF084", // fa-key
    vectorPaths: [
      "M5.3 11.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6Z",
      "M8.4 7.5 14 2",
      "M11.6 4.4l1.6 1.6",
      "M13.2 2.8l1.5 1.5",
    ],
  },
  verified: {
    nerdGlyph: "\uF4A1", // oct-verified
    vectorPaths: [
      "M8 1.5 9.9 2.6l2.2.1 1 2 1.4 1.7-.7 2.1.7 2.1-1.4 1.7-1 2-2.2.1L8 14.5l-1.9-1.1-2.2-.1-1-2-1.4-1.7.7-2.1-.7-2.1 1.4-1.7 1-2 2.2-.1L8 1.5Z",
      "M5.5 8.2l1.8 1.8 3.4-3.6",
    ],
  },
  sync: {
    nerdGlyph: "\uF46A", // oct-sync
    vectorPaths: [
      "M13.5 6.2A5.8 5.8 0 0 0 3.7 4.4L2.5 5.6",
      "M2.5 2.6v3h3",
      "M2.5 9.8a5.8 5.8 0 0 0 9.8 1.8l1.2-1.2",
      "M13.5 13.4v-3h-3",
    ],
  },
  zap: {
    nerdGlyph: "\u26A1", // oct-zap
    vectorPaths: [
      "M9.2 1.5 3.5 8.8h4.2l-1 5.7 5.8-7.3H8.3l.9-5.7Z",
    ],
  },
  layers: {
    nerdGlyph: "\uEBC6", // cod-layers
    vectorPaths: [
      "M8 2 14.2 5.3 8 8.6 1.8 5.3 8 2Z",
      "M1.8 8.2 8 11.5l6.2-3.3",
      "M1.8 11.1 8 14.4l6.2-3.3",
    ],
  },
  extensions: {
    nerdGlyph: "\uEAE6", // cod-extensions
    vectorPaths: [
      "M2 2h4.8v4.8H2V2Z",
      "M2 9.2h4.8V14H2V9.2Z",
      "M9.2 9.2H14V14H9.2V9.2Z",
      "M9.5 1.8h4.7v4.7H9.5V1.8Z",
    ],
  },
  graph: {
    nerdGlyph: "\uF437", // oct-graph
    vectorPaths: [
      "M2 2v12h12",
      "M4.5 11.2 7.5 8l2.5 1.8 3.5-4.8",
      "M11.5 5h2v2",
    ],
  },
  code: {
    nerdGlyph: "\uEAC4", // cod-code
    vectorPaths: [
      "M5.2 4.5 1.8 8l3.4 3.5",
      "M10.8 4.5 14.2 8l-3.4 3.5",
      "M9.2 3.2 6.8 12.8",
    ],
  },
  cpu: {
    nerdGlyph: "\uF4BC", // oct-cpu
    vectorPaths: [
      "M4.5 4.5h7v7h-7v-7Z",
      "M6.5 1.8v2.7M9.5 1.8v2.7M6.5 11.5v2.7M9.5 11.5v2.7",
      "M1.8 6.5h2.7M1.8 9.5h2.7M11.5 6.5h2.7M11.5 9.5h2.7",
    ],
  },
  eye: {
    nerdGlyph: "\uF441", // oct-eye
    vectorPaths: [
      "M1.5 8s2.4-4.2 6.5-4.2S14.5 8 14.5 8s-2.4 4.2-6.5 4.2S1.5 8 1.5 8Z",
      "M8 6.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8Z",
    ],
  },
  check: {
    nerdGlyph: "\uEAB2", // cod-check
    vectorPaths: [
      "M2.8 8.3 6.4 11.9 13.4 4.4",
    ],
  },
  rocket: {
    nerdGlyph: "\uEB2D", // cod-rocket
    vectorPaths: [
      "M9.2 2.2c2.5-.5 4.2-.2 4.6.2.4.4.7 2.1.2 4.6-.5 2.2-2.2 4-4.1 5.1L6.9 9.1c1.1-1.9 2.9-3.6 5.1-4.1",
      "M6.9 9.1 4.2 11.8l-1.8-.3.3-1.8L5.4 7",
      "M9.8 6.2h.01",
      "M4.5 5.8 2.2 6.2l2 2",
      "M10.2 11.5l-.4 2.3-2-2",
    ],
  },
  book: {
    nerdGlyph: "\uEA7B", // cod-book
    vectorPaths: [
      "M2.5 2.8h4.2A1.8 1.8 0 0 1 8 4.2a1.8 1.8 0 0 1 1.3-1.4h4.2v10.2H9.3A1.5 1.5 0 0 0 8 13.8a1.5 1.5 0 0 0-1.3-.8H2.5V2.8Z",
      "M8 4.2v9.6",
    ],
  },
  beaker: {
    nerdGlyph: "\uEA79", // cod-beaker
    vectorPaths: [
      "M5.5 2h5",
      "M6.4 2v4.1L2.9 12.2a1.2 1.2 0 0 0 1.1 1.8h8a1.2 1.2 0 0 0 1.1-1.8L9.6 6.1V2",
      "M4.6 10h6.8",
    ],
  },
  sparkle: {
    nerdGlyph: "\uEC1E", // cod-sparkle
    vectorPaths: [
      "M8 1.8 9.5 6.5 14.2 8 9.5 9.5 8 14.2 6.5 9.5 1.8 8 6.5 6.5 8 1.8Z",
    ],
  },
} as const satisfies Record<string, VaporIconDefinition>;

export type IconName = keyof typeof VAPOR_ICONS;

export const ICON_NAMES: readonly IconName[] = Object.keys(
  VAPOR_ICONS,
) as IconName[];

function fmtNum(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Renders a canonical Vapor icon at top-left `(x, y)` within a `size x size` box.
 */
export function renderIcon(
  name: IconName,
  x: number,
  y: number,
  size: number,
  color: string,
  mode: IconMode = "vector",
): string {
  const icon = VAPOR_ICONS[name];
  const safeColor = escapeAttr(color);

  if (mode === "nerd-font") {
    const cx = fmtNum(x + size * 0.5);
    const cy = fmtNum(y + size * 0.54);
    const fontSize = fmtNum(size * 0.94);
    return `<text x="${cx}" y="${cy}" fill="${safeColor}" font-family="${escapeAttr(VAPOR_FONT_FAMILY)}" font-size="${fontSize}" text-anchor="middle" dominant-baseline="central" aria-hidden="true">${icon.nerdGlyph}</text>`;
  }

  const scale = fmtNum(size / 16);
  const paths = icon.vectorPaths
    .map((d) => `<path d="${d}" />`)
    .join("");
  return `<g transform="translate(${fmtNum(x)}, ${fmtNum(y)}) scale(${scale})" fill="none" stroke="${safeColor}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</g>`;
}
