// This scheduled publisher has one public-artifact bucket binding and no HTTP ingress.
import { verifyDetachedSignature, verifyMinisignPublicKey } from "./minisign.mjs";

const REPO = "vaportown/vapor";
const PUBLIC_KEY = "d8b47631f9c92db4dd6e2e67386e7ed83e6d9819e5ff6592ea66cb60388604e7";
const REVISION_URL = `https://api.github.com/repos/${REPO}/commits?sha=main&path=registry&per_page=1`;
const INDEX_LIMIT = 128 * 1024;
const PACKAGE_LIMIT = 512 * 1024;
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
const unhex = value => Uint8Array.from(value.match(/../g), byte => Number.parseInt(byte, 16));
const text = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

async function readBytes(fetchImpl, url, limit) {
  const response = await fetchImpl(url, { redirect: "manual", headers: { "user-agent": "Vapor-Plugin-Registry" } });
  if (!response.ok || !response.body) throw new Error(`Registry source returned HTTP ${response.status}`);
  if (Number(response.headers.get("content-length")) > limit) throw new Error("Registry source exceeds its byte limit");
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Error("Registry source exceeds its byte limit");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of chunks) { out.set(part, offset); offset += part.length; }
  return out;
}

function parseIndex(bytes, publisher) {
  const index = JSON.parse(text(bytes));
  const seen = new Set();
  if (index.schema !== 1 || !Array.isArray(index.packages) || index.packages.length > 256) throw new Error("Invalid registry index");
  for (const entry of index.packages) {
    const identity = entry.id + "@" + entry.version;
    if (!/^@vapor\/[a-z0-9][a-z0-9-]{0,79}$/.test(entry.id) ||
        !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(entry.version) ||
        entry.publisher !== publisher || !/^[0-9a-f]{64}$/.test(entry.sha256) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 1 || entry.bytes > PACKAGE_LIMIT || seen.has(identity)) {
      throw new Error("Invalid or duplicate registry entry");
    }
    seen.add(identity);
  }
  return index.packages;
}

async function verifyPackage(bytes, entry, publicKey) {
  if (bytes.length !== entry.bytes || hex(await crypto.subtle.digest("SHA-256", bytes)) !== entry.sha256) {
    throw new Error("Registry bundle size or digest mismatch");
  }
  const pkg = JSON.parse(text(bytes));
  const permissions = {};
  for (const name of ["storage", "facets_read", "facets_write", "ml", "network", "ui_slots"]) {
    const value = pkg.permissions?.[name];
    if (name === "storage" ? typeof value !== "boolean" : !Array.isArray(value) || !value.every(v => typeof v === "string")) {
      throw new Error("Invalid signed permissions");
    }
    permissions[name] = value;
  }
  if (pkg.id !== entry.id || pkg.version !== entry.version || typeof pkg.source !== "string" ||
      !/^[0-9a-f]{128}$/.test(pkg.signature) || Object.keys(pkg.permissions).length !== Object.keys(permissions).length) {
    throw new Error("Invalid signed bundle");
  }
  const message = JSON.stringify(["vapor-vpkg-v1", pkg.id, pkg.version, permissions, pkg.source]);
  if (!await crypto.subtle.verify("Ed25519", publicKey, unhex(pkg.signature), new TextEncoder().encode(message))) {
    throw new Error("Registry bundle signature mismatch");
  }
}

// Public signatures and their public key are immutable alongside the packages they authenticate.
async function publishProof(bucket, filename, bytes, metadata) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const existing = await bucket.head(filename);
  if (existing) {
    if (existing.size !== bytes.length || !existing.checksums?.sha256 || hex(existing.checksums.sha256) !== hex(digest)) {
      throw new Error("Published Minisign artifact changed");
    }
    return true;
  }
  return !!await bucket.put(filename, bytes, {
    onlyIf: { etagDoesNotMatch: "*" }, sha256: digest,
    httpMetadata: { contentType: "text/plain; charset=utf-8", cacheControl: "public, max-age=31536000, immutable" },
    customMetadata: metadata,
  });
}

export async function publishRegistry(bucket, fetchImpl = fetch, publisher = PUBLIC_KEY) {
  // Read the CAS generation before observing main. An older concurrent run cannot overwrite a newer index.
  const previous = await bucket.get("index.json");
  const revisions = JSON.parse(text(await readBytes(fetchImpl, REVISION_URL, 128 * 1024)));
  if (Array.isArray(revisions) && revisions.length === 0) return "awaiting first release";
  const revision = revisions[0]?.sha;
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Invalid registry source commit");
  if (previous?.customMetadata?.source === revision && previous.customMetadata.minisign === "1") return "current";

  const origin = `https://raw.githubusercontent.com/${REPO}/${revision}/registry`;
  const bytes = await readBytes(fetchImpl, origin + "/index.json", INDEX_LIMIT);
  const entries = parseIndex(bytes, publisher);
  if (previous) {
    const published = parseIndex(new Uint8Array(await previous.arrayBuffer()), publisher);
    const prior = new Map(published.map(entry => [entry.id + "@" + entry.version, entry.sha256]));
    for (const entry of entries) {
      const digest = prior.get(entry.id + "@" + entry.version);
      if (digest && digest !== entry.sha256) throw new Error("Published revision changed digest");
      prior.delete(entry.id + "@" + entry.version);
    }
    if (prior.size) throw new Error("Published revisions cannot be removed from the index");
  }
  const key = await crypto.subtle.importKey("raw", unhex(publisher), "Ed25519", false, ["verify"]);
  const keyFile = "publisher.minisign.pub";
  const pub = await readBytes(fetchImpl, `${origin}/${keyFile}`, 1024);
  verifyMinisignPublicKey(pub, unhex(publisher));
  if (!await publishProof(bucket, keyFile, pub, { publisher })) return "another publisher staged the public key";
  let staged = 0;
  for (const entry of entries) {
    const filename = `blobs/${entry.sha256}.vpkg`;
    const existing = await bucket.head(filename);
    if (existing && (existing.size !== entry.bytes || !existing.checksums?.sha256 || hex(existing.checksums.sha256) !== entry.sha256 ||
        existing.customMetadata?.publisher !== publisher || existing.customMetadata?.id !== entry.id ||
        existing.customMetadata?.version !== entry.version)) throw new Error("Existing object disagrees with signed registry");
    const sidecar = filename + ".minisig";
    const proof = await readBytes(fetchImpl, `${origin}/${sidecar}`, 4096);
    const signed = await bucket.head(sidecar);
    if (signed) {
      if (!signed.checksums?.sha256 || signed.size !== proof.length || signed.customMetadata?.bundle !== entry.sha256 ||
          hex(signed.checksums.sha256) !== hex(await crypto.subtle.digest("SHA-256", proof))) throw new Error("Published Minisign artifact changed");
      if (existing) continue;
    }
    if (staged === 16) return "staged a bounded batch";
    const bundle = await readBytes(fetchImpl, `${origin}/${filename}`, entry.bytes);
    await verifyPackage(bundle, entry, key);
    await verifyDetachedSignature(bundle, proof, key, `file:${entry.sha256}.vpkg package:${entry.id} version:${entry.version}`);
    if (!existing && !await bucket.put(filename, bundle, {
      onlyIf: { etagDoesNotMatch: "*" }, sha256: unhex(entry.sha256),
      httpMetadata: { contentType: "application/octet-stream", cacheControl: "public, max-age=31536000, immutable" },
      customMetadata: { id: entry.id, version: entry.version, publisher },
    })) return "another publisher staged an artifact";
    if (!signed && !await publishProof(bucket, sidecar, proof, { publisher, bundle: entry.sha256 })) return "another publisher staged a signature";
    staged++;
  }
  const updated = await bucket.put("index.json", bytes, {
    onlyIf: previous ? { etagMatches: previous.etag } : { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "application/json", cacheControl: "public, max-age=60, must-revalidate" },
    customMetadata: { source: revision, minisign: "1" },
  });
  return updated ? "published" : "another publisher updated the index";
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(publishRegistry(env.PUBLIC_REGISTRY));
  },
};
