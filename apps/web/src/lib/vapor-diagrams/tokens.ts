// Source: https://github.com/hraness/vapor-diagrams (src/tokens.ts)
/**
 * Exact Vapor Town design system tokens (https://vapor.town).
 * Zero runtime dependencies; safe for browser, Cloudflare Workers, SSR, and Node 24.
 */

export const VAPOR_FONT_FAMILY =
  "'OpenMono Nerd', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

export interface VaporThemeTokens {
  readonly canvas: string;
  readonly grid: string;
  readonly card: string;
  readonly subcard: string;
  readonly border: string;
  readonly accent: string;
  readonly accentSoft: string;
  readonly ok: string;
  readonly okSoft: string;
  readonly warn: string;
  readonly warnSoft: string;
  readonly err: string;
  readonly text: string;
  readonly muted: string;
}

export type VaporThemeName = "dark" | "light";

export type ToneName = "accent" | "ok" | "warn" | "err" | "muted";

export const VAPOR_THEMES: Readonly<Record<VaporThemeName, VaporThemeTokens>> = {
  dark: {
    canvas: "#121212",
    grid: "#1b1b1b",
    card: "#1c1c1c",
    subcard: "#232323",
    border: "#343434",
    accent: "#e85d2a",
    accentSoft: "#2c1b15",
    ok: "#2fa36b",
    okSoft: "#162820",
    warn: "#d49b27",
    warnSoft: "#2b2314",
    err: "#d94b3d",
    text: "#f2f2f0",
    muted: "#a3a39e",
  },
  light: {
    canvas: "#ededeb",
    grid: "#e3e3e0",
    card: "#ffffff",
    subcard: "#e2e2df",
    border: "#cfcfca",
    accent: "#e85d2a",
    accentSoft: "#fbe9e2",
    ok: "#238756",
    okSoft: "#e1f2e9",
    warn: "#b88214",
    warnSoft: "#f6ecd6",
    err: "#c63c2f",
    text: "#141414",
    muted: "#5c5c58",
  },
} as const;

export function resolveToneColor(
  theme: VaporThemeTokens,
  tone: ToneName = "muted",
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
    case "muted":
      return theme.muted;
  }
}

export function resolveToneSoftColor(
  theme: VaporThemeTokens,
  tone: ToneName = "muted",
): string {
  switch (tone) {
    case "accent":
      return theme.accentSoft;
    case "ok":
      return theme.okSoft;
    case "warn":
      return theme.warnSoft;
    case "err":
      return theme.accentSoft;
    case "muted":
      return theme.subcard;
  }
}
