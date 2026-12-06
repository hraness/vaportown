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

async function assertDesktopMarginNotes(page, label) {
  const report = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll(".vb-prose-row"));
    const notes = Array.from(document.querySelectorAll(".vb-margin-note"));
    if (notes.length < 5) {
      return { ok: false, reason: `Expected >= 5 margin notes, found ${notes.length}` };
    }
    for (const row of rows) {
      const main = row.querySelector(".vb-prose-row-main");
      const note = row.querySelector(".vb-margin-note");
      if (!main || !note) continue;
      const mr = main.getBoundingClientRect();
      const nr = note.getBoundingClientRect();
      if (nr.left < mr.right + 12) {
        return {
          ok: false,
          reason: `Margin note ${note.id} did not sit in right rail (note.left=${nr.left}, main.right=${mr.right})`,
        };
      }
    }
    const prose = document.querySelector(".vb-prose");
    if (prose) {
      const proseLeft = prose.getBoundingClientRect().left;
      for (const child of Array.from(prose.children)) {
        if (child.classList.contains("vb-margin-note")) continue;
        const cr = child.getBoundingClientRect();
        if (cr.width > 0 && cr.left > proseLeft + 80) {
          return {
            ok: false,
            reason: `Non-note element <${child.tagName.toLowerCase()} class="${child.className}"> auto-placed into right rail (left=${cr.left}, proseLeft=${proseLeft})`,
          };
        }
      }
    }
    for (let i = 1; i < notes.length; i += 1) {
      const prev = notes[i - 1].getBoundingClientRect();
      const curr = notes[i].getBoundingClientRect();
      if (curr.top < prev.bottom - 1) {
        return {
          ok: false,
          reason: `Vertical overlap between ${notes[i - 1].id} (bottom=${prev.bottom}) and ${notes[i].id} (top=${curr.top})`,
        };
      }
    }
    return { ok: true, count: notes.length };
  });
  assert.ok(report.ok, `${label} desktop margin-note check failed: ${report.reason}`);
}

async function assertMobileMarginNotes(page, label) {
  const report = await page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll(".vb-prose-row"));
    if (rows.length < 5) {
      return { ok: false, reason: `Expected >= 5 prose-note rows, found ${rows.length}` };
    }
    for (const row of rows) {
      const main = row.querySelector(".vb-prose-row-main");
      const note = row.querySelector(".vb-margin-note");
      if (!main || !note) continue;
      const mr = main.getBoundingClientRect();
      const nr = note.getBoundingClientRect();
      if (nr.top < mr.bottom - 2) {
        return {
          ok: false,
          reason: `Mobile margin note ${note.id} did not stack below paragraph (note.top=${nr.top}, main.bottom=${mr.bottom})`,
        };
      }
      if (nr.right > window.innerWidth + 1) {
        return {
          ok: false,
          reason: `Mobile margin note ${note.id} overflowed viewport (right=${nr.right}, width=${window.innerWidth})`,
        };
      }
    }
    return { ok: true };
  });
  assert.ok(report.ok, `${label} mobile margin-note check failed: ${report.reason}`);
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

  // 1. Open /blog index and verify all four foundational engineering essays.
  await page.goto(`${origin}/blog`);
  await page
    .getByRole("heading", { level: 1, name: "Systems engineering behind coding agents" })
    .waitFor();
  assert.equal(await page.title(), "Engineering Blog · Vapor");
  assert.equal(
    await page.locator(".vb-index-card").count(),
    4,
    "Expected four published essays on /blog.",
  );
  await assertNoOverflow(page, "/blog desktop");
  await checkpoint(page, "01-blog-index.png");

  // 2. Open Post #4 (Vapor Trail subscription subsidies), exercise interactive controls, verify desktop margin rail.
  await page
    .getByRole("link", { name: /How to measure your own AI coding subscription subsidy/ })
    .first()
    .click();
  await page.waitForURL("**/blog/measuring-ai-subscription-subsidies");
  await page
    .getByRole("heading", {
      level: 1,
      name: /How to measure your own AI coding subscription subsidy/,
    })
    .waitFor();
  const trailControls = page.locator(".vb-controls").first();
  await trailControls.waitFor();
  const trailButtons = trailControls.getByRole("button");
  if ((await trailButtons.count()) > 1) {
    await trailButtons.nth(1).click();
  }
  await assertDesktopMarginNotes(page, "Post #4 (Vapor Trail)");
  await assertNoOverflow(page, "Post #4 desktop");
  await checkpoint(page, "02-post-trail.png");

  // 3. Open Post #1 (Verification & testing), exercise interactive Tufte controls, check provenance & margin rail.
  await page.goto(`${origin}/blog/formal-verification-and-testing`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /How we verify seven agent commits an hour in 40 seconds of CI/,
    })
    .waitFor();
  const funnelToolbar = page.locator(".vb-controls").first();
  await funnelToolbar.waitFor();
  const chips = funnelToolbar.getByRole("button");
  if ((await chips.count()) > 1) {
    await chips.nth(1).click();
    assert.equal(await chips.nth(1).getAttribute("aria-pressed"), "true");
  }
  assert.match(
    await page.locator(".vb-provenance-card").innerText(),
    /Drafted with AI from the source code and reviewed by/,
  );
  await assertDesktopMarginNotes(page, "Post #1 (Verification)");
  await assertNoOverflow(page, "Post #1 desktop");
  await checkpoint(page, "03-post-verification.png");

  // 4. Open Post #2 (Rex & in-place handoff), exercise market-map layer filter chips & margin rail.
  await page.goto(`${origin}/blog/rex-and-the-layer-above-the-harness`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /Swapping rate-limited coding agents live in the same terminal pane/,
    })
    .waitFor();
  const rexMap = page.locator("#fig-ecosystem-map");
  await rexMap.waitFor();
  const rexChips = rexMap.locator(".vb-chip");
  if ((await rexChips.count()) > 1) {
    await rexChips.nth(1).click();
    assert.equal(await rexChips.nth(1).getAttribute("aria-pressed"), "true");
  }
  await assertDesktopMarginNotes(page, "Post #2 (Rex & Vapor)");
  await assertNoOverflow(page, "Post #2 desktop");
  await checkpoint(page, "04-post-rex.png");

  // 5. Open Post #3 (Agent browsers & vapor-browser), exercise market-map controls & margin rail.
  await page.goto(`${origin}/blog/agent-browsers-and-vapor-browser`);
  await page
    .getByRole("heading", {
      level: 1,
      name: /Why Chrome breaks when three coding agents browse at once/,
    })
    .waitFor();
  const browserMap = page.locator("#fig-agent-browser-market-map");
  await browserMap.waitFor();
  const browserChips = browserMap.locator(".vb-chip");
  if ((await browserChips.count()) > 1) {
    await browserChips.nth(1).click();
    assert.equal(await browserChips.nth(1).getAttribute("aria-pressed"), "true");
  }
  await assertDesktopMarginNotes(page, "Post #3 (Agent Browsers)");
  await assertNoOverflow(page, "Post #3 desktop");
  await checkpoint(page, "05-post-browsers.png");

  // 6. Verify machine-readable Markdown twins (/blog/<slug>.md), RSS (/blog/rss.xml), and /llms.txt.
  for (const [slug, expectedHeading] of [
    [
      "measuring-ai-subscription-subsidies",
      "# How to measure your own AI coding subscription subsidy",
    ],
    [
      "formal-verification-and-testing",
      "# How we verify seven agent commits an hour in 40 seconds of CI",
    ],
    [
      "rex-and-the-layer-above-the-harness",
      "# Swapping rate-limited coding agents live in the same terminal pane",
    ],
    [
      "agent-browsers-and-vapor-browser",
      "# Why Chrome breaks when three coding agents browse at once",
    ],
  ]) {
    const mdRes = await page.request.get(`${origin}/blog/${slug}.md`);
    assert.equal(mdRes.status(), 200);
    assert.match(mdRes.headers()["content-type"] ?? "", /text\/markdown/);
    const mdText = await mdRes.text();
    assert.ok(mdText.includes(expectedHeading), `Missing heading in ${slug}.md`);
    assert.ok(mdText.includes("> **Note ("), `Missing margin-note blockquote in ${slug}.md`);
  }

  const rssRes = await page.request.get(`${origin}/blog/rss.xml`);
  assert.equal(rssRes.status(), 200);
  const rssText = await rssRes.text();
  assert.match(rssText, /<rss version="2\.0"/);
  assert.ok(rssText.includes("measuring-ai-subscription-subsidies"));

  const llmsRes = await page.request.get(`${origin}/llms.txt`);
  assert.equal(llmsRes.status(), 200);
  const llmsText = await llmsRes.text();
  assert.match(llmsText, /## Engineering Blog/);
  assert.ok(llmsText.includes("measuring-ai-subscription-subsidies.md"));

  // 7. Unknown essay recovery path (/blog/no-such-essay -> Browse all essays -> /blog).
  await page.goto(`${origin}/blog/no-such-essay`);
  await page.getByRole("heading", { level: 1, name: "Essay not found.", exact: true }).waitFor();
  await page.getByRole("link", { name: "Browse all essays", exact: true }).click();
  await page.waitForURL(`${origin}/blog`);
  await page
    .getByRole("heading", { level: 1, name: "Systems engineering behind coding agents" })
    .waitFor();

  // 8. 320px narrow phone check across /blog and all four posts (verifying stacked margin notes & zero overflow).
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(`${origin}/blog`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await assertNoOverflow(page, "/blog 320px phone");

  for (const path of [
    "/blog/measuring-ai-subscription-subsidies",
    "/blog/formal-verification-and-testing",
    "/blog/rex-and-the-layer-above-the-harness",
    "/blog/agent-browsers-and-vapor-browser",
  ]) {
    await page.goto(`${origin}${path}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await assertNoOverflow(page, `${path} 320px phone`);
    await assertMobileMarginNotes(page, `${path} 320px phone`);
  }
  await page.goto(`${origin}/blog/measuring-ai-subscription-subsidies`);
  await page.getByRole("heading", { level: 1 }).waitFor();
  await checkpoint(page, "06-blog-phone.png");

  assert.deepEqual(errors, [], "Uncaught page errors on /blog.");
  console.log(
    "Blog index, all four foundational essays, right-rail and 320px mobile margin notes, interactive Tufte controls, Markdown/RSS feeds, and unknown-slug recovery passed.",
  );
} finally {
  await owned.close();
}
