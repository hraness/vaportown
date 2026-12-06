import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { createRequire } from "node:module";
import { test } from "node:test";
import { buildDeployWranglerConfig } from "../../scripts/deploy-config.mjs";
import { publishRegistry } from "../../apps/registry/worker.mjs";

const require = createRequire(import.meta.url);
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");

test("the actual scheduled Worker fetches canonical sources without following redirects", async () => {
  // Bundle the production entry for workerd. Node fetch alone accepts redirect modes that
  // the publisher's pinned Cloudflare compatibility date rejects before any request.
  const {outputFiles} = await wrangler("esbuild").build({
    stdin: {contents: `import { publishRegistry } from './apps/registry/worker.mjs';
      export default { async fetch(_req, env) {
        try { return new Response(await publishRegistry(env.PUBLIC_REGISTRY)); }
        catch (error) { return new Response(error.message, {status: 502}); }
      }};`, resolveDir: process.cwd()},
    bundle: true, write: false, format: "esm", platform: "browser",
  });
  let redirect = false;
  const requests: string[] = [];
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: outputFiles[0].text, compatibilityDate: "2026-04-01", r2Buckets: ["PUBLIC_REGISTRY"],
    outboundService: (request: Request) => {
      requests.push(new URL(request.url).hostname);
      return redirect ? new Response(null, {status:302, headers: {location:"https://unrelated.invalid/"}}) : Response.json([]);
    },
  }));
  try {
    assert.equal(await (await mf.dispatchFetch("http://fixture/")).text(), "awaiting first release");
    redirect = true;
    const refused = await mf.dispatchFetch("http://fixture/");
    assert.equal(refused.status,502);
    assert.match(await refused.text(), /source returned HTTP 302/);
    assert.deepEqual(requests, ["api.github.com", "api.github.com"]);
  } finally { await mf.dispose(); }
});

test("publishes verified bytes to real R2 before advancing or replacing the sparse index", async () => {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: "export default {}", compatibilityDate: "2026-04-01", r2Buckets: ["PUBLIC_REGISTRY"] }));
  try {
    const bucket = await mf.getR2Bucket("PUBLIC_REGISTRY");
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const publisher = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
    const permissions = { storage: false, facets_read: [], facets_write: [], ml: [], network: [], ui_slots: [] };
    const id = "@vapor/forum";
    const version = "1.0.0";
    const source = "export default {}";
    const signed = Buffer.from(JSON.stringify(["vapor-vpkg-v1", id, version, permissions, source]));
    const signature = sign(null, signed, privateKey).toString("hex");
    const makeBundle = (sig: string) => Buffer.from(JSON.stringify({ id, version, permissions, source, signature: sig }));
    const good = makeBundle(signature);
    const bad = makeBundle("00".repeat(64));
    const sha = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");
    const index = (buf: Buffer) => JSON.stringify({ schema: 1, packages: [{ id, version, publisher, sha256: sha(buf), bytes: buf.length }] });
    const keyId = Buffer.from("6e04b2af6fb449eb", "hex");
    const publicPacket = Buffer.concat([Buffer.from("Ed"), keyId, Buffer.from(publisher, "hex")]).toString("base64");
    const publicFile = "untrusted comment: test publisher\n" + publicPacket + "\n";
    const proof = (bytes: Buffer, corrupt: boolean) => {
      const signature = sign(null, createHash("blake2b512").update(bytes).digest(), privateKey);
      if (corrupt) signature[0] ^= 1;
      const comment = `file:${sha(bytes)}.vpkg package:${id} version:${version}`;
      const global = sign(null, Buffer.concat([signature, Buffer.from(comment)]), privateKey);
      const packet = Buffer.concat([Buffer.from("ED"), keyId, signature]).toString("base64");
      return `untrusted comment: fixture\n${packet}\ntrusted comment: ${comment}\n${global.toString("base64")}\n`;
    };
    let corruptProof = false;
    let revision = "a".repeat(40);
    let bundle = bad;
    let withdrawn = false;
    const fromMain = (url: string) => {
      const immutable = `https://raw.githubusercontent.com/vaportown/vapor/${revision}/registry`;
      if (url === "https://api.github.com/repos/vaportown/vapor/commits?sha=main&path=registry&per_page=1") {
        return new Response(JSON.stringify([{ sha: revision }]));
      }
      if (url === immutable + "/index.json") return new Response(withdrawn ? JSON.stringify({ schema: 1, packages: [] }) : index(bundle));
      if (url === immutable + "/publisher.minisign.pub") return new Response(publicFile);
      if (url === immutable + `/blobs/${sha(bundle)}.vpkg.minisig`) return new Response(proof(bundle, corruptProof));
      assert.equal(url, immutable + `/blobs/${sha(bundle)}.vpkg`);
      return new Response(bundle);
    };
    await assert.rejects(publishRegistry(bucket, fromMain, publisher), /signature mismatch/);
    assert.equal(await bucket.get("index.json"), null);
    assert.equal(await bucket.get(`blobs/${sha(bad)}.vpkg`), null);
    bundle = good;
    corruptProof = true;
    await assert.rejects(publishRegistry(bucket, fromMain, publisher), /Detached Minisign signature mismatch/);
    assert.equal(await bucket.get("index.json"), null);
    assert.equal(await bucket.get(`blobs/${sha(good)}.vpkg`), null);
    corruptProof = false;
    // An earlier production generation may already contain the verified package.
    await bucket.put(`blobs/${sha(good)}.vpkg`, good, {
      sha256: Buffer.from(sha(good),"hex"), customMetadata: {id, version, publisher},
      httpMetadata: {cacheControl:"public, max-age=31536000, immutable"},
    });
    await bucket.put("index.json", index(good), {customMetadata:{source:revision}});
    assert.equal(await publishRegistry(bucket, fromMain, publisher), "published");
    const pointer = await bucket.get("index.json");
    assert.equal(await pointer.text(), index(good));
    assert.equal(pointer.customMetadata.minisign, "1");
    assert.equal(await (await bucket.get("publisher.minisign.pub")).text(), publicFile);
    assert.equal(await (await bucket.get(`blobs/${sha(good)}.vpkg.minisig`)).text(), proof(good, false));
    assert.equal(pointer.customMetadata.source, revision);
    const content = await bucket.get(`blobs/${sha(good)}.vpkg`);
    assert.deepEqual(Buffer.from(await content.arrayBuffer()), good);
    assert.equal(Buffer.from(content.checksums.sha256).toString("hex"), sha(good));
    assert.match(content.httpMetadata.cacheControl, /immutable/);
    assert.equal(await publishRegistry(bucket, fromMain, publisher), "current");
    revision = "b".repeat(40);
    corruptProof = true;
    await assert.rejects(publishRegistry(bucket, fromMain, publisher), /Published Minisign artifact changed/);
    assert.equal((await bucket.head("index.json")).customMetadata.source, "a".repeat(40));
    corruptProof = false;
    assert.equal(await publishRegistry(bucket, fromMain, publisher), "published");
    withdrawn = true;
    revision = "c".repeat(40);
    await assert.rejects(publishRegistry(bucket, fromMain, publisher), /cannot be removed/);
    assert.equal(await (await bucket.get("index.json")).text(), index(good));
    withdrawn = false;
    bundle = bad;
    revision = "d".repeat(40);
    await assert.rejects(publishRegistry(bucket, fromMain, publisher), /changed digest/);
    assert.equal((await bucket.head("index.json")).customMetadata.source, "b".repeat(40));
  } finally {
    await mf.dispose();
  }
});

test("private account blob binding rejects the registry bucket", () => {
  assert.throws(() => buildDeployWranglerConfig({}, { r2BucketName: "vaportown-public-plugin-registry" }, "synthetic"), /public plugin registry/);
});
