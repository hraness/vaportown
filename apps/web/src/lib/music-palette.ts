/**
 * Shared Vapor Music instrument family palette (mirrored from apps/web/music/open/roll.mjs).
 * Keeping these RGB triplets in one module lets both the live WebGL piano roll and the
 * 3D Vapor Music studio icon stay visually synchronized.
 */
export const MUSIC_FAMILY_HUES = {
  drums: [0.86, 0.86, 0.88] as const,
  bass: [0.36, 0.55, 1.0] as const,
  keys: [1.0, 0.71, 0.33] as const,
  pad: [0.71, 0.55, 1.0] as const,
  pluck: [0.37, 0.92, 0.83] as const,
  lead: [1.0, 0.42, 0.55] as const,
  mallets: [0.99, 0.88, 0.28] as const,
  winds: [0.53, 0.94, 0.67] as const,
} as const;

export function rgbTupleToCss([r, g, b]: readonly [number, number, number]): string {
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;
}

export function rgbTupleToHex([r, g, b]: readonly [number, number, number]): number {
  return (
    (Math.round(r * 255) << 16) |
    (Math.round(g * 255) << 8) |
    Math.round(b * 255)
  );
}
