import assert from "node:assert/strict";
import { it } from "node:test";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";

it("resolves text scores, signed scores, the guide and history transfer to their own documents", async () => {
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
    ["/music/", "/music/"],
    // A text score is the whole path, slashes and all, and opens the player.
    ["/music/v19.Glass-Hours/tempo=122/key=D.dor/pad:warm/A=chords:i9,IV9;pad:x", "/music/"],
    ["/music/v19.Hi/keys:piano/A=chords:C;keys:x/", "/music/"],
    ["/music/v20.Later", "/music/"],
    // Signed scores from editions 1 to 18 open the desk they were made on.
    ["/music/v1.payload.digest", "/music/legacy/"],
    ["/music/v15.payload.digest", "/music/legacy/"],
    ["/music/v18.payload.digest", "/music/legacy/"],
    ["/music/invalid", "/music/legacy/"],
    ["/music/legacy", "/music/legacy/"],
    ["/music/docs", "/music/docs/"],
    ["/music/docs/", "/music/docs/"],
    ["/music/skill.md", "/music/skill.md"],
    ["/music/transfer", "/music/transfer/"],
    ["/music/transfer/", "/music/transfer/"],
  ]) {
    const page = await worker.fetch(new Request(origin + route), env);
    assert.equal(page.status, 200);
    assert.equal(await page.text(), "document " + origin + asset);
    assert.equal(page.headers.get("content-type"), route === "/music/skill.md" ? "text/markdown; charset=utf-8" : "text/html");
    if (asset === "/music/transfer/") {
      assert.equal(page.headers.get("cache-control"), "no-cache, no-transform");
      assert.equal(page.headers.get("content-security-policy"), "script-src 'self'; connect-src 'none'; form-action 'none'");
    } else {
      assert.equal(page.headers.get("cache-control"), "no-cache");
    }
    // Only the front door and its guide are indexed.
    const indexed = ["/music?seed=2", "/music/", "/music/docs", "/music/docs/", "/music/skill.md"].includes(route);
    if (route === "/music/skill.md") {
      // An agent on any site may fetch the skill.
      assert.equal(page.headers.get("access-control-allow-origin"), "*");
    }
    assert.equal(page.headers.get("x-robots-tag"), indexed ? null : "noindex", route);
  }
  const head = await worker.fetch(new Request(origin + "/music", { method: "HEAD" }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const hits = requested.length;
  assert.equal((await worker.fetch(new Request(origin + "/music/a/b"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music/v18.payload/extra"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music/docs/more"), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + "/music", { method: "POST" }), env)).status, 405);
  assert.equal(requested.length, hits);
});

it("tells agents where the music skill is", async () => {
  const page = await worker.fetch(new Request("https://vapor.town/llms.txt"), {});
  assert.equal(page.status, 200);
  const text = await page.text();
  assert.match(text, /\n## Music\n\n- \[Vapor Music skill\]\(https:\/\/vapor\.town\/music\/skill\.md\)/);
  assert.match(text, /https:\/\/vapor\.town\/music\/docs/);
  const map = await (await worker.fetch(new Request("https://vapor.town/sitemap.xml"), {})).text();
  assert.match(map, /<loc>https:\/\/vapor\.town\/music\/docs<\/loc>/);
});
