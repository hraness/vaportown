/**
 * Pure deterministic timeline helpers for @vaportown/mockups.
 * Zero Date.now(), zero Math.random(), zero side effects.
 */

export function clampTime(timeMs: number, durationMs: number): number {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    return 0;
  }
  if (!Number.isFinite(timeMs) || timeMs <= 0) {
    return 0;
  }
  if (timeMs >= durationMs) {
    return durationMs;
  }
  return timeMs;
}

export function typewriterText(
  fullText: string,
  timeMs: number,
  startMs: number,
  charsPerSec: number,
): string {
  if (fullText.length === 0) {
    return "";
  }
  if (!Number.isFinite(timeMs) || !Number.isFinite(startMs) || timeMs < startMs) {
    return "";
  }
  if (!Number.isFinite(charsPerSec)) {
    return charsPerSec > 0 ? fullText : "";
  }
  if (charsPerSec <= 0) {
    return "";
  }
  const elapsedMs = timeMs - startMs;
  const visibleChars = Math.floor((elapsedMs * charsPerSec) / 1000);
  if (visibleChars <= 0) {
    return "";
  }
  if (visibleChars >= fullText.length) {
    return fullText;
  }
  return fullText.slice(0, visibleChars);
}

export function stepIndex(
  timeMs: number,
  breakpoints: readonly number[],
): number {
  if (!Number.isFinite(timeMs) || breakpoints.length === 0) {
    return 0;
  }
  let index = 0;
  for (const bp of breakpoints) {
    if (timeMs >= bp) {
      index += 1;
    } else {
      break;
    }
  }
  return index;
}

export function lerpNumber(a: number, b: number, t: number): number {
  if (!Number.isFinite(t) || t <= 0) {
    return a;
  }
  if (t >= 1) {
    return b;
  }
  return a + (b - a) * t;
}
