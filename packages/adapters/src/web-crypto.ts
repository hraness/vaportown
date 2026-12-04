import type { ClockPort, CryptoPort, RngPort } from "@vaportown/contracts";

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

export function createWebCryptoAdapter(): CryptoPort {
  const encoder = new TextEncoder();

  return {
    async sha256Hex(input: string): Promise<string> {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        encoder.encode(input),
      );
      return bytesToHex(new Uint8Array(digest));
    },
  };
}

export function createSystemClock(): ClockPort {
  return {
    nowMs(): number {
      return Date.now();
    },
  };
}

export function createWebRng(): RngPort {
  return {
    randomId(prefix: string): string {
      return `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
    },

    randomTokenHex(bytes = 32): string {
      if (!Number.isInteger(bytes) || bytes <= 0) {
        throw new RangeError(
          `bytes must be a positive integer; received ${String(bytes)}`,
        );
      }
      const buffer = new Uint8Array(bytes);
      crypto.getRandomValues(buffer);
      return bytesToHex(buffer);
    },
  };
}
