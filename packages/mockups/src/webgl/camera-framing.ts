export interface CameraFramingInput {
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly bleedTop?: number | undefined;
  readonly bleedBottom?: number | undefined;
}

export interface CameraFraming {
  readonly canvasWidth: number;
  readonly canvasHeight: number;
  readonly bleedTop: number;
  readonly bleedBottom: number;
  readonly visibleHeight: number;
  readonly visibleAspect: number;
  readonly distanceScale: number;
  readonly hasViewOffset: boolean;
}

/**
 * Aspect ratio below which the camera pulls back so narrow and portrait
 * viewports still frame the ocean, horizon, and island around the laptop.
 */
export const NARROW_ASPECT_THRESHOLD = 1.75;
export const MAX_MOBILE_DISTANCE_SCALE = 2.8;
export const MOBILE_DISTANCE_EXPONENT = 1.0;

/**
 * Computes camera framing for a stage canvas that may extend above and below
 * its unobstructed middle band (for example, bleeding behind adjacent page
 * cards and footer).
 *
 * - `visibleAspect` and `setViewOffset(w, visibleHeight, 0, -bleedTop, w, h)`
 *   keep the exact same apparent zoom level and optical center in the
 *   unobstructed band while revealing extra sky above and extra desk below.
 * - `distanceScale` stays 1.0 on desktop/landscape viewports and smoothly
 *   pulls the camera back on narrow/portrait viewports so the coastal
 *   landscape remains visible around the MacBook.
 */
export function computeCameraFraming(input: CameraFramingInput): CameraFraming {
  const canvasWidth = Math.max(1, input.canvasWidth);
  const canvasHeight = Math.max(1, input.canvasHeight);
  const rawTop = Math.max(0, Number.isFinite(input.bleedTop) ? (input.bleedTop ?? 0) : 0);
  const rawBottom = Math.max(
    0,
    Number.isFinite(input.bleedBottom) ? (input.bleedBottom ?? 0) : 0,
  );
  const totalBleed = rawTop + rawBottom;
  const maxBleed = Math.max(0, canvasHeight - 1);
  const bleedScale = totalBleed > maxBleed && totalBleed > 0 ? maxBleed / totalBleed : 1;
  const bleedTop = rawTop * bleedScale;
  const bleedBottom = rawBottom * bleedScale;
  const visibleHeight = Math.max(1, canvasHeight - bleedTop - bleedBottom);
  const visibleAspect = canvasWidth / visibleHeight;

  const distanceScale =
    visibleAspect < NARROW_ASPECT_THRESHOLD
      ? Math.min(
          MAX_MOBILE_DISTANCE_SCALE,
          Math.max(
            1,
            Math.pow(NARROW_ASPECT_THRESHOLD / visibleAspect, MOBILE_DISTANCE_EXPONENT),
          ),
        )
      : 1;

  return {
    canvasWidth,
    canvasHeight,
    bleedTop,
    bleedBottom,
    visibleHeight,
    visibleAspect,
    distanceScale,
    hasViewOffset: bleedTop > 0.5 || bleedBottom > 0.5,
  };
}
