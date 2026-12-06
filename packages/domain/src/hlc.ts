import {
  isValidHlcStamp,
  type ClockPort,
  type HlcStamp,
} from "@vaportown/contracts";

export const HLC_MAX_MS = 9_999_999_999_999;
export const HLC_MAX_COUNTER = 9_999;

export interface ParsedHlc {
  readonly ms: number;
  readonly counter: number;
  readonly device: string;
}

const DEVICE_HEX_RE = /^[0-9a-f]{16}$/;

export function deviceIdToHlcHex(deviceId: string): string {
  const lower = deviceId.trim().toLowerCase();
  if (DEVICE_HEX_RE.test(lower)) return lower;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < deviceId.length; i++) {
    const c = deviceId.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((c << 5) | (c >>> 3)), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

export function formatHlc(parts: ParsedHlc): HlcStamp {
  const { ms, counter, device } = parts;
  if (
    !Number.isSafeInteger(ms) ||
    ms < 0 ||
    ms > HLC_MAX_MS ||
    !Number.isSafeInteger(counter) ||
    counter < 0 ||
    counter > HLC_MAX_COUNTER ||
    !DEVICE_HEX_RE.test(device)
  ) {
    throw new RangeError("Invalid HLC components.");
  }
  return `${String(ms).padStart(13, "0")}${String(counter).padStart(4, "0")}-${device}`;
}

export function parseHlc(stamp: string): ParsedHlc | null {
  if (!isValidHlcStamp(stamp)) return null;
  return {
    ms: Number(stamp.slice(0, 13)),
    counter: Number(stamp.slice(13, 17)),
    device: stamp.slice(18),
  };
}

export function compareHlc(a: HlcStamp, b: HlcStamp): -1 | 0 | 1 {
  if (!isValidHlcStamp(a) || !isValidHlcStamp(b)) {
    throw new TypeError("compareHlc requires canonical HLC stamps.");
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

function asParsed(input: HlcStamp | ParsedHlc): ParsedHlc {
  if (typeof input === "string") {
    const parsed = parseHlc(input);
    if (!parsed) throw new TypeError(`Invalid HLC stamp: ${input}`);
    return parsed;
  }
  return input;
}

function normalizeWallMs(clock: ClockPort): number {
  const raw = Math.trunc(clock.nowMs());
  if (!Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(raw, HLC_MAX_MS);
}

export function tickHlc(
  last: HlcStamp | ParsedHlc | null,
  clock: ClockPort,
  device: string,
): HlcStamp {
  const wallMs = normalizeWallMs(clock);
  const devHex = deviceIdToHlcHex(device);
  if (last === null) {
    return formatHlc({ ms: wallMs, counter: 0, device: devHex });
  }
  const prev = asParsed(last);
  if (wallMs > prev.ms) {
    return formatHlc({ ms: wallMs, counter: 0, device: devHex });
  }
  if (prev.counter < HLC_MAX_COUNTER) {
    return formatHlc({ ms: prev.ms, counter: prev.counter + 1, device: devHex });
  }
  return formatHlc({
    ms: prev.ms + 1,
    counter: 0,
    device: devHex,
  });
}

export function observeHlc(
  local: HlcStamp | ParsedHlc | null,
  remote: HlcStamp | ParsedHlc,
  clock: ClockPort,
  device: string,
): HlcStamp {
  const wallMs = normalizeWallMs(clock);
  const devHex = deviceIdToHlcHex(device);
  const rem = asParsed(remote);
  const loc = local === null ? null : asParsed(local);

  const nextMs = Math.max(wallMs, loc ? loc.ms : 0, rem.ms);
  let nextCounter = 0;
  if (loc && nextMs === loc.ms && nextMs === rem.ms) {
    nextCounter = Math.max(loc.counter, rem.counter) + 1;
  } else if (loc && nextMs === loc.ms) {
    nextCounter = loc.counter + 1;
  } else if (nextMs === rem.ms) {
    nextCounter = rem.counter + 1;
  }

  if (nextCounter > HLC_MAX_COUNTER) {
    return formatHlc({
      ms: nextMs + 1,
      counter: 0,
      device: devHex,
    });
  }
  return formatHlc({ ms: nextMs, counter: nextCounter, device: devHex });
}
