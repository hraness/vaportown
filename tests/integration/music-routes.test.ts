import assert from "node:assert/strict";
import { it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";

it("resolves signed scores and history transfer to their own documents", async () => {
  const origin = "https://vapor.town";
  const requested: string[] = [];
  const env: WorkerEnv = {
    ASSETS: {
      async fetch(input) {
        const url = String(input);
        requested.push(url);
        return new Response("document " + url, { headers: { "content-type": "text/html" } });
      },
    },
  };
  for (const [route, asset] of [
    ["/music?seed=2", "/music/"],
    ["/music/v1.payload.digest", "/music/"],
    ["/music/v15.payload.digest", "/music/"],
    ["/music/v16.payload.digest", "/music/"],
    ["/music/invalid", "/music/"],
    ["/music/transfer", "/music/transfer/"],
    ["/music/transfer/", "/music/transfer/"],
  ]) {
    const page = await worker.fetch(new Request(origin + route), env);
    assert.equal(page.status, 200);
    assert.equal(await page.text(), "document " + origin + asset);
    assert.equal(page.headers.get("content-type"), "text/html");
    if (asset === "/music/transfer/") {
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform");
      assert.equal(page.headers.get("content-security-policy"), "script-src 'self'; connect-src 'none'; form-action 'none'");
    } else {
      assert.equal(page.headers.get("cache-control"), "no-cache");
    }
  }
  const head = await worker.fetch(new Request(origin + "/music", { method: "HEAD" }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const hits = requested.length;
  assert.equal((await worker.fetch(new Request(origin + "/music/a/b"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music", { method: "POST" }), env)).status, 405);
  assert.equal(requested.length, hits);
});
