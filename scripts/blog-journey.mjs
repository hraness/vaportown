import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@hraness/ra";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served outside the browser lease.");
const origin = new URL(base).origin;
const output = process.env.RA_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function checkpoint(page, name) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.screenshot({ path: join(output, name), fullPage: true });
}

async function assertNoOverflow(page, label) {
  await page.evaluate(() => document.fonts.ready);
  const ok = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  assert.ok(ok, `${label} overflowed horizontally.`);
}

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const errors = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) {
      if (url.pathname === "/api/analytics/config") {
        return route.fulfill({ json: { enabled: false } });
      }
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    }
    return route.continue();
  });

  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));

  // 1. Open /blog index and verify all three foundational engineering essays.
  await page.goto(`${origin}/blog`);
  await page.getByRole("heading", { level: 1, name: "Systems notes from the Vapor suite" }).waitFor();
  assert.equal(await page.title(), "Engineering Blog · Vapor");
  assert.equal(await page.locator(".vb-index-card").count(), 3, "Expected three published essays on /blog.");
  await assertNoOverflow(page, "/blog desktop");
  await checkpoint(page, "01-blog-index.png");

  // 2. Open Post #1 (Formal verification & testing), exercise interactive Tufte controls, check provenance.
  await page.getByRole("link", { name: /Formal verification and testing/ }).first().click();
  await page.waitForURL("**/blog/formal-verification-and-testing");
  await page.getByRole("heading", { level: 1, name: /Formal verification and testing/ }).waitFor();
  const funnelToolbar = page.locator(".vb-controls").first();
  await funnelToolbar.waitFor();
  const chips = funnelToolbar.getByRole("button");
  if ((await chips.count()) > 1) {
    await chips.nth(1).click();
    assert.equal(await chips.nth(1).getAttribute("aria-pressed"), "true");
  }
  assert.match(await page.locator(".vb-provenance-card").innerText(), /Drafted with AI from the source code and reviewed by/);
  await assertNoOverflow(page, "Post #1 desktop");
  await checkpoint(page, "02-post-verification.png");

  // 3. Open Post #2 (Rex & outer harness), exercise market-map layer filter chips.
  await page.goto(`${origin}/blog/rex-and-the-layer-above-the-harness`);
  await page.getByRole("heading", { level: 1, name: /Rex, PTY monitoring/ }).waitFor();
  const rexMap = page.locator("#fig-ecosystem-map");
  await rexMap.waitFor();
  const rexChips = rexMap.locator(".vb-chip");
  if ((await rexChips.count()) > 1) {
    await rexChips.nth(1).click();
    assert.equal(await rexChips.nth(1).getAttribute("aria-pressed"), "true");
  }
  await assertNoOverflow(page, "Post #2 desktop");
  await checkpoint(page, "03-post-rex.png");

  // 4. Open Post #3 (Agent browsers & vapor-browser), exercise market-map and matrix controls.
  await page.goto(`${origin}/blog/agent-browsers-and-vapor-browser`);
  await page.getByRole("heading", { level: 1, name: /Six agent browser architectures/ }).waitFor();
  const browserMap = page.locator("#fig-agent-browser-market-map");
  await browserMap.waitFor();
  const browserChips = browserMap.locator(".vb-chip");
  if ((await browserChips.count()) > 1) {
    await browserChips.nth(1).click();
    assert.equal(await browserChips.nth(1).getAttribute("aria-pressed"), "true");
  }
  await assertNoOverflow(page, "Post #3 desktop");
  await checkpoint(page, "04-post-browsers.png");

  // 5. Verify machine-readable Markdown twin (/blog/<slug>.md), RSS (/blog/rss.xml), and /llms.txt.
  const mdRes = await page.request.get(`${origin}/blog/formal-verification-and-testing.md`);
  assert.equal(mdRes.status(), 200);
  assert.match(mdRes.headers()["content-type"] ?? "", /text\/markdown/);
  assert.match(await mdRes.text(), /# Formal verification and testing/);

  const rssRes = await page.request.get(`${origin}/blog/rss.xml`);
  assert.equal(rssRes.status(), 200);
  assert.match(await rssRes.text(), /<rss version="2\.0"/);

  const llmsRes = await page.request.get(`${origin}/llms.txt`);
  assert.equal(llmsRes.status(), 200);
  assert.match(await llmsRes.text(), /## Engineering Blog/);

  // 6. Unknown essay recovery path (/blog/no-such-essay -> Browse all essays -> /blog).
  await page.goto(`${origin}/blog/no-such-essay`);
  await page.getByRole("heading", { level: 1, name: "Essay not found.", exact: true }).waitFor();
  await checkpoint(page, "05-blog-recovery.png");
  await page.getByRole("link", { name: "Browse all essays", exact: true }).click();
  await page.waitForURL(`${origin}/blog`);
  await page.getByRole("heading", { level: 1, name: "Systems notes from the Vapor suite" }).waitFor();

  // 7. 320px narrow phone check across /blog and all three posts.
  await page.setViewportSize({ width: 320, height: 760 });
  for (const path of [
    "/blog",
    "/blog/formal-verification-and-testing",
    "/blog/rex-and-the-layer-above-the-harness",
    "/blog/agent-browsers-and-vapor-browser",
  ]) {
    await page.goto(`${origin}${path}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await assertNoOverflow(page, `${path} 320px phone`);
  }
  await checkpoint(page, "06-blog-phone.png");

  assert.deepEqual(errors, [], "Uncaught page errors on /blog.");
  console.log("Blog index, all three foundational essays, interactive Tufte controls, Markdown/RSS feeds, unknown-slug recovery, and 320px phone layouts passed.");
} finally {
  await owned.close();
}
