// This scheduled publisher has one public-artifact bucket binding and no HTTP ingress.
const REPO = "vaportown/vapor";
const PUBLIC_KEY = "d8b47631f9c92db4dd6e2e67386e7ed83e6d9819e5ff6592ea66cb60388604e7";
const REVISION_URL = `https://api.github.com/repos/${REPO}/commits?sha=main&path=registry%2Findex.json&per_page=1`;
const INDEX_LIMIT = 128 * 1024;
const PACKAGE_LIMIT = 512 * 1024;
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
const unhex = value => Uint8Array.from(value.match(/../g), byte => Number.parseInt(byte, 16));
const text = bytes => new TextDecoder("utf-8", { fatal: true }).decode(bytes);

async function readBytes(fetchImpl, url, limit) {
  const response = await fetchImpl(url, { redirect: "error", headers: { "user-agent": "Vapor-Plugin-Registry" } });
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

export async function publishRegistry(bucket, fetchImpl = fetch, publisher = PUBLIC_KEY) {
  // Read the CAS generation before observing main. An older concurrent run cannot overwrite a newer index.
  const previous = await bucket.get("index.json");
  const revisions = JSON.parse(text(await readBytes(fetchImpl, REVISION_URL, 128 * 1024)));
  if (Array.isArray(revisions) && revisions.length === 0) return "awaiting first release";
  const revision = revisions[0]?.sha;
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Invalid registry source commit");
  if (previous?.customMetadata?.source === revision) return "current";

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
  let staged = 0;
  for (const entry of entries) {
    const filename = `blobs/${entry.sha256}.vpkg`;
    const existing = await bucket.head(filename);
    if (existing) {
      if (existing.size !== entry.bytes || !existing.checksums?.sha256 || hex(existing.checksums.sha256) !== entry.sha256 ||
          existing.customMetadata?.publisher !== publisher || existing.customMetadata?.id !== entry.id ||
          existing.customMetadata?.version !== entry.version) throw new Error("Existing object disagrees with signed registry");
      continue;
    }
    if (staged === 16) return "staged a bounded batch";
    const bundle = await readBytes(fetchImpl, origin + "/" + filename, entry.bytes);
    await verifyPackage(bundle, entry, key);
    const saved = await bucket.put(filename, bundle, {
      onlyIf: { etagDoesNotMatch: "*" }, sha256: unhex(entry.sha256),
      httpMetadata: { contentType: "application/octet-stream", cacheControl: "public, max-age=31536000, immutable" },
      customMetadata: { id: entry.id, version: entry.version, publisher },
    });
    if (!saved) return "another publisher staged an artifact";
    staged++;
  }
  const updated = await bucket.put("index.json", bytes, {
    onlyIf: previous ? { etagMatches: previous.etag } : { etagDoesNotMatch: "*" },
    httpMetadata: { contentType: "application/json", cacheControl: "public, max-age=60, must-revalidate" },
    customMetadata: { source: revision },
  });
  return updated ? "published" : "another publisher updated the index";
}

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(publishRegistry(env.PUBLIC_REGISTRY));
  },
};
