import { blake2b } from "@noble/hashes/blake2.js";

const decoder = new TextDecoder("utf-8", { fatal: true });
const encoder = new TextEncoder();
const keyId = Uint8Array.of(0x6e, 0x04, 0xb2, 0xaf, 0x6f, 0xb4, 0x49, 0xeb);

function lines(bytes, count) {
  const rows = decoder.decode(bytes).trimEnd().split(/\r?\n/);
  if (rows.length !== count || !rows[0].startsWith("untrusted comment: ")) throw new Error("Invalid Minisign file");
  return rows;
}

function packet(line, length, algorithm) {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(line)) throw new Error("Invalid Minisign base64");
  const bytes = Uint8Array.from(atob(line), char => char.charCodeAt(0));
  if (bytes.length !== length || (algorithm && (decoder.decode(bytes.subarray(0, 2)) !== algorithm ||
      !keyId.every((byte, i) => byte === bytes[2 + i])))) throw new Error("Unexpected Minisign packet or key ID");
  return bytes;
}

export function verifyMinisignPublicKey(bytes, expected) {
  const key = packet(lines(bytes, 2)[1], 42, "Ed").subarray(10);
  if (!key.every((byte, i) => byte === expected[i])) throw new Error("Unexpected Minisign publisher");
}

export async function verifyDetachedSignature(bundle, proof, publicKey, expectedComment) {
  const [, encoded, note, global] = lines(proof, 4);
  if (note !== "trusted comment: " + expectedComment) throw new Error("Unexpected Minisign trusted comment");
  const signature = packet(encoded, 74, "ED").subarray(10);
  const comment = encoder.encode(note.slice("trusted comment: ".length));
  const message = new Uint8Array(signature.length + comment.length);
  message.set(signature);
  message.set(comment, signature.length);
  if (!await crypto.subtle.verify("Ed25519", publicKey, signature, blake2b(bundle, { dkLen: 64 })) ||
      !await crypto.subtle.verify("Ed25519", publicKey, packet(global, 64), message)) {
    throw new Error("Detached Minisign signature mismatch");
  }
}
