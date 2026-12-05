// Renders the site's product figures to PNG files, for READMEs and for looking at pages.
//
//   VAPOR_URL=http://127.0.0.1:PORT OUT_DIR=shots node scripts/product-shots.mjs
//     One PNG per [data-shot] figure on the marketing pages, at 2x.
//   VAPOR_URL=... OUT_DIR=review node scripts/product-shots.mjs --review [/path ...]
//     Viewport-sized slices of each page at desktop and phone widths, lazy content loaded.
//
// Serve a fresh build outside the browser lease and run this under host-run --lane=browser.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@hraness/ra";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to the running site's origin.");
const origin = new URL(base).origin;
const output = process.env.OUT_DIR ?? "product-shots";
const args = process.argv.slice(2);
const review = args.includes("--review");
const paths = args.filter(arg => arg.startsWith("/"));

const SHOT_PAGES = ["/", "/app", "/browser"];
const REVIEW_PAGES = [
  "/", "/app", "/harness", "/studio", "/forum", "/browser", "/compare", "/download", "/pricing",
  "/docs/getting-started", "/docs/mac-app", "/docs/vapor-browser", "/docs/reset-claiming",
];

const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function newPage(viewport, deviceScaleFactor) {
  const context = await owned.browser.newContext({ viewport, deviceScaleFactor, reducedMotion: "reduce" });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: false } });
    if (url.pathname.startsWith("/api/")) {
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    }
    return route.continue();
  });
  return context.newPage();
}

/** Lets lazy images, lazy chunks and fonts near the viewport finish. */
async function settle(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(image => {
    const box = image.getBoundingClientRect();
    const near = box.bottom > -200 && box.top < innerHeight + 200;
    return !near || (image.complete && image.naturalWidth > 0);
  }), undefined, { timeout: 15_000 });
  await page.waitForTimeout(900);
}

async function scrollThrough(page, visit) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = page.viewportSize().height;
  for (let top = 0, index = 0; top < height && index < 24; top += step, index += 1) {
    await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), top);
    await settle(page);
    await visit?.(index);
  }
}

try {
  await mkdir(output, { recursive: true });
  if (review) {
    for (const [label, viewport, scale] of [
      ["desktop", { width: 1440, height: 1000 }, 1],
      ["phone", { width: 390, height: 844 }, 2],
    ]) {
      const page = await newPage(viewport, scale);
      for (const path of paths.length ? paths : REVIEW_PAGES) {
        await page.goto(origin + path);
        await page.locator("h1").first().waitFor();
        const slug = path === "/" ? "home" : path.slice(1).replaceAll("/", "-");
        await scrollThrough(page, index =>
          page.screenshot({ path: join(output, `${slug}-${label}-${String(index).padStart(2, "0")}.png`) }));
      }
      await page.context().close();
    }
  } else {
    const page = await newPage({ width: 1440, height: 1000 }, 2);
    const written = [];
    for (const path of paths.length ? paths : SHOT_PAGES) {
      await page.goto(origin + path);
      await page.locator("h1").first().waitFor();
      await scrollThrough(page);
      const figures = page.locator("[data-shot]");
      for (let index = 0; index < await figures.count(); index += 1) {
        const figure = figures.nth(index);
        const name = await figure.getAttribute("data-shot");
        await figure.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
        await settle(page);
        // A wrapper around a live mockup is captured as its desktop, without the playback controls.
        const desktop = figure.locator(".sl-desktop").first();
        const target = (await figure.evaluate(element => !element.classList.contains("sl-desktop"))) &&
          await desktop.count() ? desktop : figure;
        const bounds = await target.boundingBox();
        assert.ok(bounds && bounds.width > 200 && bounds.height > 200, `${name} did not render.`);
        await target.screenshot({ path: join(output, `${name}.png`) });
        written.push(name);
      }
    }
    assert.ok(written.length, "No [data-shot] figures were found.");
    console.log(JSON.stringify({ output, written }));
  }
} finally {
  await owned.close();
}
