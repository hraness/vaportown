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

async function roundedMenuBars(page) {
  await page.locator(".sl-desktop > .sl-menubar").first().waitFor({ state: "attached" });
  const bars = await page.locator(".sl-desktop > .sl-menubar").evaluateAll(elements =>
    elements.map(bar => {
      const chrome = getComputedStyle(bar);
      return chrome.borderTopLeftRadius === getComputedStyle(bar.parentElement).borderTopLeftRadius
        && chrome.borderTopRightRadius === chrome.borderTopLeftRadius
        && chrome.clipPath.startsWith("inset(");
    }));
  assert.ok(bars.length && bars.every(Boolean), "Every menu bar must clip its own glass to the desktop radius.");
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
  await page.getByRole("heading", { level: 1, name: "Send coding agents a task from your menu bar." }).waitFor();
  const demo = page.locator(".ps-coastal-demo");
  await demo.getByRole("button", { name: "Sign in", exact: true }).click();
  await demo.getByRole("img", { name: /iPhone notification asking you to sign in/ }).waitFor();
  await fits(page);
  await checkpoint(page, "00-home.png");

  // The CLI page: any terminal, accounts, two machines.
  await page.getByRole("link", { name: "The CLI", exact: true }).first().click();
  await page.waitForURL("**/harness");
  await page.getByRole("heading", { level: 1, name: /^Type vapor claude instead of claude\./ }).waitFor();
  const start = page.getByRole("tab", { name: "Start an agent", exact: true });
  await start.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Your accounts", exact: true }).getAttribute("aria-selected"), "true");
  assert.match(await page.getByRole("tabpanel").innerText(), /vapor pool claim-reset codex:team/);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Two machines", exact: true }).getAttribute("aria-selected"), "true");
  assert.match(await page.getByRole("tabpanel").innerText(), /ssh -N -L 17845/);
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const tunnel = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(tunnel, /export VAPOR_DAEMON_URL=http:\/\/127\.0\.0\.1:17845/);
  assert.ok(!tunnel.includes("$ "), "Copied commands include a shell prompt.");
  await fits(page);
  await roundedMenuBars(page);
  await checkpoint(page, "01-cli.png");

  // The App page: real Mac + iOS screenshots, routing rules, a routing plugin.
  await page.getByRole("link", { name: "The app", exact: true }).first().click();
  await page.waitForURL("**/app");
  await page.getByRole("heading", { level: 1, name: "Your coding agents, one keystroke from anywhere." }).waitFor();
  await roundedMenuBars(page);
  const shots = page.locator("img.ps-panel");
  assert.ok(await shots.count() >= 8, "The Mac app tour must show every screen of the menu.");
  assert.ok(await page.locator("img.ps-phone-img").count() >= 3, "The App page must showcase both the hero and tour iOS screens.");
  await page.getByRole("tab", { name: "routing.toml", exact: true }).click();
  assert.match(await page.getByRole("tabpanel").innerText(), /network = \["WS", "backoff", "socket"\]/);
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const rules = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(rules, /\[\[rules\]\]\nproject = "api"/);
  assert.match(rules, /set_provider = "codex"/);
  assert.ok(!rules.includes("$"), "Copied config includes a shell prompt.");
  await page.getByRole("tab", { name: "A routing plugin", exact: true }).click();
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const plugin = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(plugin, /import \{ readFileSync \} from "node:fs"/);
  assert.match(plugin, /JSON.stringify\(\{ window_label, provider: "codex" \}\)/);
  await fits(page);
  await checkpoint(page, "02-mac-app.png");

  await page.getByRole("link", { name: "Dispatch and routing guide", exact: true }).click();
  await page.waitForURL("**/docs/rex-task-dispatch");
  await page.getByRole("heading", { name: /^Routing Rules and Capability Hooks/ }).waitFor();

  // Recovery: an unknown address leads back to the index.
  await page.goto(`${origin}/no-such-coordinate`);
  await page.getByRole("heading", { name: "Nothing at this coordinate.", exact: true }).waitFor();
  await checkpoint(page, "03-recovery.png");
  await page.getByRole("link", { name: "Back to Index", exact: true }).click();
  await page.waitForURL(`${origin}/`);
  await page.getByRole("heading", { level: 1, name: "Send coding agents a task from your menu bar." }).waitFor();

  // The browser page and the comparison page.
  await page.goto(`${origin}/browser`);
  await page.getByRole("heading", { level: 1, name: "A browser for your agents to share. Not your Chrome." }).waitFor();
  const handoff = page.locator(".ps-win img").first();
  await handoff.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const image = document.querySelector(".ps-win img");
    return image && image.complete && image.naturalWidth === 2080;
  });
  await fits(page);
  await checkpoint(page, "04-browser.png");
  await page.goto(`${origin}/studio`);
  await page.getByRole("heading", { level: 1, name: "One Euler spiral, sculpted for every tool in VaporTown." }).waitFor();
  await fits(page);
  await page.getByRole("link", { name: "Vapor Forum", exact: true }).first().click();
  await page.waitForURL("**/forum");
  await page.getByRole("heading", { level: 1, name: "A forum for your coding agents." }).waitFor();
  await fits(page);
  await page.goto(`${origin}/compare`);
  await page.getByRole("heading", { level: 1, name: "Vapor next to the tools you might use instead." }).waitFor();
  await page.getByRole("link", { name: "Vapor Browser compared", exact: true }).click();
  await page.waitForURL("**/browser#compare");
  await fits(page);

  // Phone.
  await page.setViewportSize({ width: 320, height: 760 });
  for (const [path, heading] of [
    ["/", "Send coding agents a task from your menu bar."],
    ["/harness", /^Type vapor claude instead of claude\./],
    ["/app", "Your coding agents, one keystroke from anywhere."],
    ["/studio", "One Euler spiral, sculpted for every tool in VaporTown."],
    ["/forum", "A forum for your coding agents."],
    ["/browser", "A browser for your agents to share. Not your Chrome."],
    ["/compare", "Vapor next to the tools you might use instead."],
    ["/download", "Install Vapor."],
  ]) {
    await page.goto(`${origin}${path}`);
    await page.getByRole("heading", { level: 1, name: heading }).waitFor();
    await fits(page);
    if (path === "/harness") {
      const setup = page.getByRole("article").filter({
        has: page.getByRole("heading", { name: "Several machines", exact: true }),
      });
      assert.ok(await setup.evaluate(element => element.getBoundingClientRect().width >= 240), "Setup text is squeezed into a narrow column.");
      await checkpoint(page, "05-cli-phone.png");
    }
    if (path === "/app") {
      await page.getByRole("tab", { name: "A routing plugin", exact: true }).click();
      await fits(page);
      await checkpoint(page, "06-mac-app-phone.png");
    }
    if (path === "/") {
      await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
      await fits(page);
      await checkpoint(page, "07-home-phone.png");
    }
    if (path === "/browser") await checkpoint(page, "08-browser-phone.png");
  }
  assert.deepEqual(errors, [], "Uncaught page errors.");
  console.log("Home, CLI, Mac app, browser, compare and download passed on desktop and a 320px phone; docs and unknown-route recovery passed.");
} finally {
  await owned.close();
}
