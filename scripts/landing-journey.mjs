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
  await page.getByRole("heading", { level: 1, name: "Keep coding agents running across every subscription" }).waitFor();
  const demo = page.locator(".ps-coastal-demo");
  await demo.getByRole("button", { name: "Sign in", exact: true }).click();
  await demo.getByRole("img", { name: /iPhone notification asking you to sign in/ }).waitFor();
  await fits(page);
  await checkpoint(page, "00-home.png");

  // Follow the owner’s reason to return, then wait for the allowance.
  await page.getByRole("link", { name: "Walk through a Mission" }).click();
  await page.waitForURL("**/app#missions");
  const mission = page.getByRole("region", { name: "Mission example" });
  const missionHeading = name => mission.getByRole("heading", { name, exact: true });
  const missionAction = name => mission.getByRole("button", { name });
  const missionCheckpoint = async (file) => {
    if (output) await mission.screenshot({ path: join(output, file), animations: "disabled" });
  };
  await missionHeading("Waiting for the musician").waitFor();
  await missionCheckpoint("00-mission-question.png");
  await missionAction("Answer with Lantern").focus();
  await page.keyboard.press("Enter");
  await missionHeading("Answer received. Waiting for fuel.").waitFor();
  assert.match(await mission.innerText(), /300 fuel short/);
  assert.equal(await missionAction("Advance 36 hours").evaluate(button => document.activeElement === button), true);
  await missionCheckpoint("00-mission-fuel.png");
  await page.keyboard.press("Space");
  await missionHeading("Back at work on the guide").waitFor();
  assert.match(await mission.innerText(), /200 available, then 200 reserved/);
  await missionCheckpoint("00-mission-resume.png");
  await missionAction("Replay the example").click();
  await missionHeading("Waiting for the musician").waitFor();
  await page.getByRole("link", { name: "Read the Missions guide" }).click();
  await page.waitForURL("**/docs/missions");
  await page.getByRole("heading", { name: "Running a Mission", exact: true }).waitFor();
  await page.getByRole("heading", { name: /^Set the pace with fuel/ }).waitFor();
  await page.goto(origin);

  // The CLI page: any terminal, accounts, two machines.
  await page.getByRole("link", { name: "Explore the CLI", exact: true }).first().click();
  await page.waitForURL("**/harness");
  await page.getByRole("heading", { level: 1, name: "Rotate rate-limited agents live in the same pane" }).waitFor();
  const start = page.getByRole("tab", { name: "Start an agent", exact: true });
  await start.focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Your accounts", exact: true }).getAttribute("aria-selected"), "true");
  assert.match(await page.getByRole("tabpanel").innerText(), /vapor pool claim-reset codex:team/);
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.getByRole("tab", { name: "Two machines", exact: true }).getAttribute("aria-selected"), "true");
  assert.match(await page.getByRole("tabpanel").innerText(), /ssh -fN -L 17845/);
  await page.getByRole("tabpanel").getByRole("button", { name: "Copy", exact: true }).click();
  const tunnel = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(tunnel, /export VAPOR_DAEMON_URL=http:\/\/127\.0\.0\.1:17845/);
  assert.ok(!tunnel.includes("$ "), "Copied commands include a shell prompt.");
  await fits(page);
  await roundedMenuBars(page);
  await checkpoint(page, "01-cli.png");

  // The App page: real Mac + iOS screenshots, routing rules, a routing plugin.
  await page.getByRole("link", { name: "Explore the app", exact: true }).first().click();
  await page.waitForURL("**/app");
  await page.getByRole("heading", { level: 1, name: "Dispatch and unblock agents from Mac and iPhone" }).waitFor();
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

  await page.getByRole("link", { name: "Read dispatch guide", exact: true }).click();
  await page.waitForURL("**/docs/rex-task-dispatch");
  await page.getByRole("heading", { name: /^Routing rules and capability hooks/ }).waitFor();

  // Recovery: an unknown address leads back to the index.
  await page.goto(`${origin}/no-such-coordinate`);
  await page.getByRole("heading", { name: "Nothing at this coordinate.", exact: true }).waitFor();
  await checkpoint(page, "03-recovery.png");
  await page.getByRole("link", { name: "Back to Index", exact: true }).click();
  await page.waitForURL(`${origin}/`);
  await page.getByRole("heading", { level: 1, name: "Keep coding agents running across every subscription" }).waitFor();

  // The browser page and the comparison page.
  await page.goto(`${origin}/browser`);
  await page.getByRole("heading", { level: 1, name: "Share one web sign-in across every coding agent" }).waitFor();
  const example = page.getByRole("region", { name: "Browser sign-in example" });
  const clickHandoff = (name) => example.getByRole("button", { name, exact: true }).click();
  await clickHandoff("Continue");
  await example.getByRole("heading", { name: "Two-step verification" }).waitFor();
  await clickHandoff("Cancel");
  await example.getByRole("heading", { name: "Handoff cancelled" }).waitFor();
  await clickHandoff("Retry handoff");
  await example.getByRole("heading", { name: "Sign in to Fernhill" }).waitFor();
  await clickHandoff("Continue");
  await clickHandoff("Verify code");
  await example.getByRole("cell", { name: /web #184/ }).waitFor();
  await clickHandoff("Return to agent");
  assert.match(await example.getByRole("status").innerText(), /Control returned/);
  await example.getByRole("heading", { name: "Deployments" }).waitFor();
  await clickHandoff("Hide");
  await clickHandoff("Replay example");
  await example.getByRole("heading", { name: "Sign in to Fernhill" }).waitFor();
  const handoff = page.locator("#how .ps-win img").first();
  await handoff.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const image = document.querySelector("#how .ps-win img");
    return image && image.complete && image.naturalWidth === 2080;
  });
  await fits(page);
  await checkpoint(page, "04-browser.png");
  const workflow = page.getByRole("region", { name: "Workflow recording example" });
  const workflowCheckpoint = async (file) => {
    if (!output) return;
    await workflow.evaluate(el => scrollTo({top: scrollY + el.getBoundingClientRect().top - 90, behavior: "instant"}));
    await workflow.screenshot({ path: join(output, file), animations: "disabled" });
  };
  const action = (name) => workflow.getByRole("button", { name, exact: true });
  await action("Start teaching").click();
  await action("Production").click();
  await action("Cancel").click();
  assert.match(await workflow.getByRole("status").innerText(), /discarded/);
  assert.equal(await workflow.locator(".wf-trace li").count(), 0);
  await action("Start teaching").click();
  await action("Staging").click();
  await action("Deployment #184").click();
  assert.equal(await workflow.locator(".wf-checks li").count(), 4);
  await action("Return to agent").click();
  assert.deepEqual(await workflow.locator(".wf-trace li b").allTextContents(), ["Staging", "Deployment #184"]);
  await workflowCheckpoint("04-workflow-saved.png");
  await action("Replay workflow").click();
  for (const target of ["Staging", "Deployment #184"]) {
    assert.equal(await action(target).isEnabled(), false);
    await action("Approve once").click();
    assert.equal(await action("Return to agent").isEnabled(), false);
    assert.equal(await action(target).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
    assert.equal(await action("Return to agent").evaluate(el => el === document.activeElement), true);
    await page.keyboard.press("Enter");
  }
  assert.match(await workflow.getByRole("status").innerText(), /2 verified actions/);
  await page.goto(`${origin}/studio`);
  await page.getByRole("heading", { level: 1, name: "Every app, CLI, and instrument in Vapor" }).waitFor();
  await fits(page);
  const trail = page.locator("#trail");
  assert.equal(await trail.getByRole("link", { name: "Explore Trail" }).getAttribute("href"), "https://github.com/vaportown/vapor-trail");
  for (const name of ["trail", "music"]) {
    const mark = page.locator(`.studio-family-strip img[src="/studio-icons/${name}.svg"]`);
    await mark.evaluate(img => img.decode());
    assert.ok(await mark.evaluate(img => img.naturalWidth > 0), `Loaded ${name} mark`);
  }
  await checkpoint(page, "studio-family.png");
  await page.getByRole("link", { name: "Explore Vapor Forum", exact: true }).first().click();
  await page.waitForURL("**/forum");
  await page.getByRole("heading", { level: 1, name: "Keep project decisions where agents can find them" }).waitFor();
  await fits(page);
  await page.goto(`${origin}/compare`);
  await page.getByRole("heading", { level: 1, name: "Where Vapor fits in your coding agent stack" }).waitFor();
  await page.getByRole("link", { name: "Compare Vapor Browser", exact: true }).click();
  await page.waitForURL("**/browser#compare");
  await fits(page);

  // Phone.
  await page.setViewportSize({ width: 320, height: 760 });
  for (const [path, heading] of [
    ["/", "Keep coding agents running across every subscription"],
    ["/harness", "Rotate rate-limited agents live in the same pane"],
    ["/app", "Dispatch and unblock agents from Mac and iPhone"],
    ["/studio", "Every app, CLI, and instrument in Vapor"],
    ["/forum", "Keep project decisions where agents can find them"],
    ["/browser", "Share one web sign-in across every coding agent"],
    ["/compare", "Where Vapor fits in your coding agent stack"],
    ["/download", "Install Vapor and import your signed-in accounts"],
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
      await missionAction("Answer with Lantern").click();
      await missionHeading("Answer received. Waiting for fuel.").waitFor();
      await fits(page);
      if (output) {
        const headerBottom = await page.locator(".ui-sticky-header").evaluate(el => el.getBoundingClientRect().bottom);
        const log = mission.locator(".mission-log");
        await log.evaluate((el, inset) => scrollTo({ top: scrollY + el.getBoundingClientRect().top - inset - 6, behavior: "instant" }), headerBottom);
        assert.ok(await missionAction("Advance 36 hours").evaluate(el => {
          const rect = el.getBoundingClientRect();
          return rect.top >= 0 && rect.bottom <= innerHeight;
        }), "The phone checkpoint must include the next action.");
        await page.screenshot({ path: join(output, "06-mission-phone.png"), animations: "disabled" });
      }
      await missionAction("Advance 36 hours").click();
      await missionHeading("Back at work on the guide").waitFor();
      await page.getByRole("tab", { name: "A routing plugin", exact: true }).click();
      await fits(page);
      await checkpoint(page, "06-mac-app-phone.png");
    }
    if (path === "/") {
      await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
      await fits(page);
      await checkpoint(page, "07-home-phone.png");
    }
    if (path === "/browser") {
      await clickHandoff("Continue");
      await example.getByRole("heading", { name: "Two-step verification" }).waitFor();
      await fits(page);
      if (output) await example.screenshot({ path: join(output, "08-handoff-phone.png"), animations: "disabled" });
      await checkpoint(page, "08-browser-phone.png");
      await action("Start teaching").click();
      await action("Staging").click();
      await fits(page);
      await workflowCheckpoint("08-workflow-phone.png");
    }
  }
  assert.deepEqual(errors, [], "Uncaught page errors.");
  console.log("Home, CLI, Mac app, browser, compare and download passed on desktop and a 320px phone; Mission question, fuel wait, return, docs and unknown-route recovery passed.");
} finally {
  await owned.close();
}
