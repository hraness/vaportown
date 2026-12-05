import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@hraness/ra";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to the running site’s origin.");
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

async function fits(page) {
  await page.evaluate(() => document.fonts.ready);
  assert.ok(await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth + 1), "Page overflows horizontally.");
  const clipped = await page.locator(".sl-cli-caption").evaluateAll(elements =>
    elements.filter(element => {
      const bounds = element.getBoundingClientRect();
      const panel = element.closest("section").getBoundingClientRect();
      return bounds.right > panel.right + 1;
    }).length);
  assert.equal(clipped, 0, "Section captions are clipped by their panel.");
}

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  await context.route("**/*", route => {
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
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin);
  await page.getByRole("link", { name: "Subscription & Device Router", exact: true }).first().click();
  await page.getByRole("heading", { name: "Route subscriptions and devices. Keep your exact terminal." }).waitFor();

  const wrap = page.getByRole("tab", { name: "Wrap Any CLI", exact: true });
  await wrap.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Shared Fleet Pool", exact: true }).getAttribute("aria-selected"), "true");
  assert.match(await page.getByRole("tabpanel").innerText(), /ssh -N -L 17845/);
  await page.keyboard.press("ArrowRight");
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const rules = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(rules, /\[\[rules\]\]\nproject = "payments"/);
  assert.match(rules, /set_provider = "codex"/);
  assert.ok(!rules.includes("$"), "Copied config includes a shell prompt.");
  await fits(page);
  await checkpoint(page, "01-router.png");

  await page.getByRole("link", { name: "Explore Dispatch", exact: true }).first().click();
  await page.getByRole("heading", { name: "Floating calm across every coding agent you run." }).waitFor();
  await page.getByRole("tab", { name: "routing.toml", exact: true }).click();
  assert.match(await page.getByRole("tabpanel").innerText(), /network = \["WS", "backoff", "socket"\]/);
  await page.getByRole("tab", { name: "Custom Router Plugin", exact: true }).click();
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const plugin = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(plugin, /import \{ readFileSync \} from "node:fs"/);
  assert.match(plugin, /JSON.stringify\(\{ window_label, provider: "codex" \}\)/);
  await fits(page);
  await checkpoint(page, "02-dispatch.png");

  await page.getByRole("link", { name: "Rex Task Dispatch Docs", exact: true }).click();
  await page.waitForURL("**/docs/rex-task-dispatch");
  await page.getByRole("heading", { name: /^Routing Rules and Capability Hooks/ }).waitFor();
  await page.goto(`${origin}/no-such-coordinate`);
  await page.getByRole("heading", { name: "Nothing at this coordinate.", exact: true }).waitFor();
  await checkpoint(page, "03-recovery.png");
  await page.getByRole("link", { name: "Back to Index", exact: true }).click();
  await page.waitForURL(`${origin}/`);
  await page.getByRole("link", { name: "Subscription & Device Router", exact: true }).first().waitFor();

  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto(`${origin}/router`);
  await page.getByRole("heading", { name: "Route subscriptions and devices. Keep your exact terminal." }).waitFor();
  await fits(page);
  const setup = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Multi-Mac / Tailscale Fleet", exact: true }),
  });
  assert.ok(await setup.evaluate(element => element.getBoundingClientRect().width >= 240), "Setup text is squeezed into a narrow table column.");
  await checkpoint(page, "04-router-phone.png");
  await page.getByRole("link", { name: "Explore Dispatch", exact: true }).first().click();
  await page.getByRole("heading", { name: "Floating calm across every coding agent you run." }).waitFor();
  await page.getByRole("tab", { name: "Custom Router Plugin", exact: true }).click();
  await fits(page);
  await checkpoint(page, "05-dispatch-phone.png");
  assert.deepEqual(errors, [], "Uncaught page errors.");
  console.log("Router and dispatch journey passed on desktop and 320px phone; docs and unknown-route recovery passed.");
} finally {
  await owned.close();
}
