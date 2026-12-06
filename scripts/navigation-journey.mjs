import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@hraness/ra";
import { assertReadableOverlay, assertViewport } from "./navigation-assertions.mjs";
import { verifySiteTypography } from "./navigation-typography.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served outside the browser lease.");
const origin = new URL(base).origin;
const output = process.env.RA_WALK_DIR;
const contrastOnly = process.argv.includes("--contrast-only");
const legacy = process.argv.includes("--legacy-menu-buttons");
const section = process.argv.find(value => value.startsWith("--section="))?.split("=")[1];
assert.ok(section === undefined || ["docs", "search", "mobile", "recovery", "orbit", "typography", "coastal"].includes(section),
  "Use --section=docs|search|mobile|recovery|orbit|typography|coastal for a focused rerun.");
const runs = name => !section || section === name;
const softwareWebGL = process.platform === "linux" || process.argv.includes("--software-webgl");
const browserOptions = { args: softwareWebGL ? [
  "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
] : [] };
const canvasReadyBudget = softwareWebGL ? 45_000 : 15_000;
// Keep the desktop CSS viewport and real shaders/controls. A software renderer
// draws a quarter of the pixels; navigation coverage still uses DPR 1.
const orbitPixelRatio = softwareWebGL ? 0.5 : 1;
let owned = await openBrowser(browserOptions);
console.log(JSON.stringify(owned.receipt));
const receipts = [];
const errors = [];
const consoleWarnings = [];
let context;
// The stub API has no forecast until a step supplies one: the island then
// keeps its own sky and weather, which is also what a failed request gives.
let weatherForecast = null;
const weatherQueries = [];
let activeState = "starting";
let originalFailure;

async function freshBrowser(state) {
  try {
    await context?.close();
  } finally {
    context = undefined;
    await owned.close();
  }
  owned = await openBrowser(browserOptions);
  console.log(JSON.stringify({ state, browser: owned.receipt, softwareWebGL }));
}

// Avoid synchronous WebGL readbacks while measuring renderer responsiveness.
function pageDiagnostics() {
  const canvas = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
  const style = canvas ? getComputedStyle(canvas) : null;
  return {
    readyState: document.readyState, title: document.title,
    coarsePointer: matchMedia("(pointer: coarse)").matches, devicePixelRatio,
    hardwareConcurrency: navigator.hardwareConcurrency,
    statuses: Array.from(document.querySelectorAll('[role="status"]')).map(element => element.textContent?.slice(0, 500)),
    buttons: Array.from(document.querySelectorAll("button")).slice(0, 30).map(element => ({
      label: element.getAttribute("aria-label") ?? element.textContent?.trim(),
      pressed: element.getAttribute("aria-pressed"),
    })),
    canvas: canvas ? { width: canvas.width, height: canvas.height,
      bounds: canvas.getBoundingClientRect().toJSON(), opacity: style.opacity,
      cursor: style.cursor, pointerEvents: style.pointerEvents } : null,
  };
}

async function boundedDiagnostics(page) {
  let timer;
  try {
    return await Promise.race([
      page.evaluate(pageDiagnostics).catch(error => ({ unavailable: error.message })),
      new Promise(resolve => { timer = setTimeout(() => resolve({ unavailable: "Page did not answer diagnostics within 2s." }), 2000); }),
    ]);
  } finally { clearTimeout(timer); }
}

async function canvasReady(page, state) {
  const started = Date.now();
  await page.waitForFunction(() => {
    const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    return element && getComputedStyle(element).opacity === "1" &&
      element.closest("[aria-busy]")?.getAttribute("aria-busy") === "false";
  }, undefined, { timeout: canvasReadyBudget });
  const receipt = { state, canvasReadyMs: Date.now() - started, canvasReadyBudget,
    softwareWebGL, ...await boundedDiagnostics(page) };
  receipts.push(receipt);
  console.log(JSON.stringify(receipt));
}

async function freshPage(touch = false, graphics = false) {
  await context?.close();
  context = await owned.browser.newContext({ viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce", hasTouch: touch, isMobile: touch,
    deviceScaleFactor: graphics ? orbitPixelRatio : 1 });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/session") return route.fulfill({ json: {
      authenticated: false, authMode: "live", user: null, session: null, passkeys: [],
    } });
    if (url.pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: false } });
    if (url.pathname === "/api/weather") {
      weatherQueries.push(url.search);
      if (weatherForecast) return route.fulfill({ json: weatherForecast() });
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(graphics ? canvasReadyBudget : 10_000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (["warning", "error"].includes(message.type()) && consoleWarnings.length < 40) {
      consoleWarnings.push({ state: activeState, type: message.type(), text: message.text().slice(0, 1000) });
    }
  });
  page.on("crash", () => {
    if (consoleWarnings.length < 40) consoleWarnings.push({ state: activeState, type: "crash", text: "Page crashed." });
  });
  return page;
}

async function checkpoint(locator, name, timeout = 10_000) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await locator.screenshot({ path: join(output, name), timeout });
}

async function inspect(page, locator, state) {
  activeState = state;
  await assertViewport(page, locator);
  receipts.push({ state, ...await assertReadableOverlay(locator) });
}

async function focusIs(locator, message) {
  assert.ok(await locator.evaluate(element => element === document.activeElement), message);
  assert.ok(await locator.evaluate(element => {
    const box = element.getBoundingClientRect();
    return box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
  }), "The focused navigation destination must be visible inside the viewport.");
}

async function commandShortcut(page) {
  const modifier = await page.evaluate(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform))
    ? "Meta" : "Control";
  await page.keyboard.press(`${modifier}+k`);
}

async function assertCovered(locator) {
  assert.equal(await locator.getAttribute("aria-hidden"), "true", "Covered dialogs must leave the accessibility tree.");
  assert.ok(await locator.evaluate(element => element.parentElement.parentElement.inert),
    "Covered dialogs must not receive pointer or keyboard focus.");
}

async function scanScroll(page, locator, state) {
  await locator.evaluate(element => { element.scrollTop = 0; });
  let last = -1;
  for (let step = 0; step < 20; step += 1) {
    const current = await locator.evaluate(element => element.scrollTop);
    if (current === last) return;
    await inspect(page, locator, `${state}:${step}`);
    last = current;
    await locator.evaluate(element => { element.scrollTop += Math.max(1, element.clientHeight * 0.8); });
  }
  assert.fail(`${state} needs more than 20 screens of navigation.`);
}

async function desktopDocs(page, size) {
  activeState = `docs-${size.width}`;
  await page.setViewportSize(size);
  await page.goto(`${origin}/harness`);
  if (size.width === 1440) await checkpoint(page.locator("header"), "00-desktop-navigation.png");
  const trigger = page.getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Docs", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Docs", exact: true });
  await menu.waitFor();
  await page.mouse.move(0, 0);
  if (legacy) {
    // #45 changed non-native menu rows into buttons but left these UA defaults.
    // This diagnostic recreates that omission without changing the built app.
    await menu.locator("a.ui-menu-item").evaluateAll(links => {
      for (const link of links) {
        const button = document.createElement("button");
        button.className = link.className;
        button.setAttribute("role", "menuitem");
        button.append(...link.childNodes);
        link.replaceWith(button);
      }
    });
    await page.addStyleTag({ content: ".ui-menu-item { background: revert !important; border: revert; appearance: auto; transition: none !important; }" });
    await page.waitForFunction(() => {
      const item = document.querySelectorAll(".ui-menu-item")[1];
      return item && getComputedStyle(item).backgroundColor === "rgb(239, 239, 239)";
    });
    console.log(JSON.stringify({ legacyNativeButton: await itemsStyle(page) }));
  }
  const popover = page.locator(".ui-popover").filter({ has: menu });
  await scanScroll(page, popover, `docs-base-${size.width}`);
  await checkpoint(popover, size.width === 1440 ? "01-docs-open.png" : "02-docs-compact.png");
  if (!legacy && size.width === 1440) {
    const sentinel = await page.addStyleTag({ content:
      ".ui-menu-item { background: rgb(239,239,239) !important; transition: none !important; }",
    });
    try {
      await assert.rejects(() => assertReadableOverlay(popover), { name: "AssertionError" },
        "Contrast checks must reject the original near-white native button background.");
      receipts.push({ state: "native-button-negative-control", rejected: true });
    } finally {
      await sentinel.evaluate(element => element.remove());
    }
    await page.waitForFunction(() => {
      const item = document.querySelectorAll(".ui-menu-item")[1];
      return item && getComputedStyle(item).backgroundColor === "rgba(0, 0, 0, 0)";
    });
  }
  if (contrastOnly) return;
  const items = menu.getByRole("menuitem");
  assert.ok(await items.count() > 1, "Docs must offer direct guide selection.");
  const filter = popover.getByRole("searchbox", { name: "Filter Docs", exact: true });
  await filter.fill("zz-no-guide");
  await popover.getByRole("status").getByText("No matches").waitFor();
  assert.equal(await items.count(), 0);
  await filter.fill("gttngstrtd");
  await items.first().waitFor();
  assert.match(await items.first().innerText(), /Getting Started/i);
  await checkpoint(popover, "01b-filter-docs.png");
  await filter.fill("");
  await filter.press("ArrowDown");
  await focusIs(items.first(), "ArrowDown leaves the filter for the first guide.");
  const final = items.last();
  await final.hover();
  await inspect(page, popover, `docs-hover-${size.width}`);
  await page.keyboard.press("Home");
  await focusIs(items.first(), "Home must focus the first guide.");
  await page.keyboard.press("ArrowDown");
  await focusIs(items.nth(1), "ArrowDown must move through guide choices.");
  await inspect(page, popover, `docs-keyboard-${size.width}`);
  await page.keyboard.press("End");
  await focusIs(final, "End must make the final guide reachable.");
  await inspect(page, popover, `docs-final-${size.width}`);
  await commandShortcut(page);
  const search = page.getByRole("dialog", { name: "Command Palette", exact: true });
  await search.waitFor();
  await focusIs(search.getByRole("combobox", { name: "Search commands" }), "Search over Docs must receive focus.");
  await page.keyboard.press("Escape");
  assert.equal(await search.count(), 0, "First Escape must dismiss Search above Docs.");
  await menu.waitFor();
  await focusIs(final, "Closing Search must return to the previously focused guide.");
  await page.keyboard.press("Escape");
  assert.equal(await menu.count(), 0, "Escape must dismiss Docs.");
  await focusIs(trigger, "Escape must restore the Docs trigger.");
  await page.keyboard.press("ArrowDown");
  await menu.waitFor();
  await focusIs(items.first(), "ArrowDown on the trigger must open the first guide.");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/docs/getting-started");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await trigger.click();
  await menu.waitFor();
  await page.mouse.click(2, size.height - 2);
  assert.equal(await menu.count(), 0, "Clicking outside must dismiss Docs.");
}

async function itemsStyle(page) {
  return page.locator(".ui-menu-item").nth(1).evaluate(element => ({
    text: element.textContent,
    color: getComputedStyle(element).color,
    background: getComputedStyle(element).backgroundColor,
  }));
}

async function searchAndShortcuts(page, size) {
  activeState = `search-and-shortcuts-${size.width}`;
  await page.setViewportSize(size);
  await page.goto(`${origin}/harness`);
  const trigger = page.getByRole("button", { name: "Open command palette", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Command Palette", exact: true });
  const input = dialog.getByRole("combobox", { name: "Search commands" });
  await input.waitFor();
  await focusIs(input, "Search must focus its input.");
  const results = dialog.getByRole("listbox", { name: "Results" });
  assert.equal(await input.getAttribute("aria-controls"), await results.getAttribute("id"));
  const options = results.getByRole("option");
  await input.press("ArrowUp");
  await focusIs(input, "Navigation retains the text caret.");
  const last = options.last();
  assert.equal(await input.getAttribute("aria-activedescendant"), await last.getAttribute("id"));
  assert.equal(await last.getAttribute("aria-selected"), "true");
  assert.ok(await last.evaluate(element => {
    const bounds = element.closest('[role="listbox"]').getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
  }), "The announced result must be visible even at the far end of an unfiltered list.");
  const beforeClose = page.url();
  await dialog.getByRole("button", { name: "Close command palette", exact: true }).focus();
  await page.keyboard.press("Enter");
  assert.equal(await dialog.count(), 0, "Enter on Close must close Search.");
  assert.equal(page.url(), beforeClose, "Enter on Close must not execute a command.");
  await focusIs(trigger, "Closing Search must restore its trigger.");
  await trigger.click();
  await input.waitFor();
  await scanScroll(page, page.locator(".ui-command-list"), `search-${size.width}`);
  await inspect(page, page.locator(".ui-command-modal"), `search-shell-${size.width}`);
  await input.fill("no-such-navigation-coordinate");
  await dialog.getByRole("status").getByText(/No commands match/).waitFor();
  assert.equal(await input.getAttribute("aria-activedescendant"), null);
  await inspect(page, page.locator(".ui-command-modal"), `search-empty-${size.width}`);
  await checkpoint(page.locator(".ui-command-modal"), "03-search-recovery.png");
  await input.fill("gttngstrtd");
  await dialog.getByRole("option").first().waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/docs/getting-started");
  assert.equal(await dialog.count(), 0, "Selecting a result must close Search.");
  await trigger.click();
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await focusIs(trigger, "Search dismissal must restore its trigger.");
  await trigger.click();
  const routerOption = dialog.getByRole("option", { name: /^Vapor CLI/ });
  await routerOption.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/harness");
  assert.equal(await dialog.count(), 0, "Enter must activate the focused option, not a different active result.");
  await trigger.focus();
  const originalOverflow = await page.evaluate(() => document.body.style.overflow);
  await page.keyboard.press("?");
  const shortcuts = page.getByRole("dialog", { name: "Keyboard Shortcuts", exact: true });
  await shortcuts.waitFor();
  await scanScroll(page, page.locator(".ui-shortcuts-modal"), `shortcuts-${size.width}`);
  await focusIs(shortcuts.getByRole("button", { name: "Close shortcuts" }), "Shortcuts must receive focus.");
  await commandShortcut(page);
  await dialog.waitFor();
  await focusIs(input, "Search opened over shortcuts must own keyboard focus.");
  await assertCovered(page.locator(".ui-shortcuts-dialog"));
  await page.keyboard.press("Escape");
  assert.equal(await dialog.count(), 0, "First Escape must dismiss only the top Search dialog.");
  await shortcuts.waitFor();
  await focusIs(shortcuts.getByRole("button", { name: "Close shortcuts" }), "Closing Search must restore shortcuts focus.");
  assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden", "Underlying modal must retain the scroll lock.");
  await page.keyboard.press("Tab");
  await focusIs(shortcuts.getByRole("button", { name: "Close shortcuts" }), "Tab must remain in shortcuts.");
  await page.keyboard.press("Escape");
  await focusIs(trigger, "Shortcuts dismissal must restore the prior focus.");
  assert.equal(await page.evaluate(() => document.body.style.overflow), originalOverflow,
    "The last dialog must restore the original body scroll behavior.");
}

async function mobileDrawer(page, size) {
  activeState = `drawer-${size.width}`;
  await page.setViewportSize(size);
  await page.goto(`${origin}/harness`);
  const trigger = page.getByRole("button", { name: "Open navigation menu", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Mobile navigation", exact: true });
  await dialog.waitFor();
  const close = dialog.getByRole("button", { name: "Close navigation menu", exact: true });
  await focusIs(close, "Opening mobile navigation must focus its close control.");
  await scanScroll(page, page.locator(".ui-drawer"), `drawer-${size.width}`);
  await checkpoint(page.locator(".ui-drawer"), size.width === 390 ? "04-phone-navigation.png" : "05-narrow-navigation.png");
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  const final = dialog.getByRole("link").last();
  await focusIs(final, "Shift+Tab must wrap to the final mobile destination.");
  await page.keyboard.press("Tab");
  await focusIs(close, "Tab must wrap within mobile navigation.");
  await commandShortcut(page);
  const search = page.getByRole("dialog", { name: "Command Palette", exact: true });
  await search.waitFor();
  await focusIs(search.getByRole("combobox", { name: "Search commands" }), "Search over the drawer must own focus.");
  await assertCovered(page.locator(".ui-drawer-dialog"));
  await page.keyboard.press("Escape");
  assert.equal(await search.count(), 0, "First Escape must leave the underlying drawer open.");
  await dialog.waitFor();
  await focusIs(close, "Closing Search must restore drawer focus.");
  await page.keyboard.press("Escape");
  assert.equal(await dialog.count(), 0, "Escape must dismiss mobile navigation.");
  await focusIs(trigger, "Mobile dismissal must restore its opener.");
  await trigger.click();
  const filter = dialog.getByRole("searchbox", { name: "Filter navigation", exact: true });
  await filter.fill("zz-no-destination");
  await dialog.getByRole("status").getByText("No matches").waitFor();
  await filter.fill("dwnld");
  await checkpoint(page.locator(".ui-drawer"), "04b-filter-phone.png");
  await dialog.getByRole("link", { name: "Download", exact: true }).tap();
  await page.waitForURL("**/download");
  assert.equal(await dialog.count(), 0, "Download must close mobile navigation.");
  await trigger.click();
  await dialog.getByRole("link", { name: "CLI", exact: true }).click();
  await page.waitForURL("**/harness");
  assert.equal(await dialog.count(), 0, "Navigation must close the drawer.");
}

async function recovery(page) {
  activeState = "destination-recovery";
  await page.goto(`${origin}/docs/no-such-guide`);
  await page.getByRole("heading", { name: "Guide not found.", exact: true }).waitFor();
  const recover = page.getByRole("link", { name: "Browse documentation", exact: true });
  await recover.click();
  await page.waitForURL("**/docs/getting-started");
  for (const [path, destination] of [["/dispatch", "/app"], ["/dispatch#routing", "/app#routing"], ["/router", "/harness"], ["/router#install", "/harness#install"], ["/lab", "/studio"], ["/updates", "/buildlog"], ["/changelog", "/buildlog"], ["/vision", "/"]]) {
    await page.goto(`${origin}${path}`);
    await page.waitForURL(`${origin}${destination}`);
  }
  await page.goto(`${origin}/no-such-coordinate`);
  await page.getByRole("heading", { name: "Nothing at this coordinate.", exact: true }).waitFor();
  await page.getByRole("link", { name: "Back to Index", exact: true }).click();
  await page.waitForURL(`${origin}/`);
}

async function coastalDemo(page) {
  activeState = "coastal-demo";
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(origin);
  const demo = page.locator(".ps-coastal-demo");
  const play = demo.getByRole("button", { name: "Play demo" });
  await play.waitFor();
  assert.equal(await demo.getAttribute("data-step"), "dispatch");
  const cornerAlpha = await demo.locator(".vt-desktop-preview").evaluate(canvas => {
    const ctx = canvas.getContext("2d");
    return [0, canvas.width - 1].map(x => ctx.getImageData(x, 0, 1, 1).data[3]);
  });
  assert.deepEqual(cornerAlpha, [0, 0], "The desktop mask must clear both top corners.");
  await demo.getByText("Read the example prompt").click();
  assert.match(await demo.locator("blockquote").innerText(), /tell me if the site is ready to ship/);
  await demo.getByText("Read the example prompt").click();

  for (const [button, step, phoneLabel, image] of [
    ["Sign in", "handoff", /notification asking you to sign in/, "coastal-handoff.png"],
    ["Verify", "verify", /sign-in is waiting/, "coastal-verify.png"],
    ["Resume", "resume", /showing the staging smoke checks in progress/, "coastal-resume.png"],
    ["Teach", "teach", /running staging task details/, "coastal-teach.png"],
    ["Review", "done", /showing the staging smoke checks finished/, "coastal-result.png"],
  ]) {
    const control = demo.getByRole("button", { name: button, exact: true });
    await control.focus();
    await page.keyboard.press("Enter");
    assert.equal(await control.getAttribute("aria-pressed"), "true");
    assert.equal(await demo.getAttribute("data-step"), step);
    const phone = demo.getByRole("img", { name: phoneLabel });
    await phone.and(demo.locator('[data-phone-screen="ready"]')).waitFor();
    const ink = await phone.evaluate(canvas =>
      canvas.getContext("2d").getImageData(canvas.width / 2, 130, 1, 1).data[3]);
    assert.equal(ink, 255, "The iPhone must paint a screen for each beat.");
    await checkpoint(demo, image);
  }

  await page.setViewportSize({ width: 320, height: 760 });
  await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
  assert.ok(await demo.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await demo.getByRole("button", { name: "Enlarge iPhone screen" }).click();
  const detail = page.getByRole("dialog", { name: "iPhone screen detail" });
  const firstPage = await detail.locator("canvas").evaluate(c => c.toDataURL());
  await detail.getByRole("button", { name: "Home screen page 2" }).click();
  await detail.getByRole("img", { name: /page 2/ }).waitFor();
  assert.notEqual(await detail.locator("canvas").evaluate(c => c.toDataURL()), firstPage);
  await checkpoint(detail, "coastal-app-icons.png");
  await commandShortcut(page);
  const search = page.getByRole("dialog", {name: "Command Palette"});
  await search.waitFor();
  await focusIs(search.getByRole("combobox", {name: "Search commands"}), "Search above the device must own focus.");
  await assertCovered(page.locator(".ps-inspector-content"));
  await page.keyboard.press("Escape");
  await focusIs(detail.getByRole("button", {name: "Home screen page 2"}), "Closing Search restores the home page control.");
  await detail.getByRole("button", { name: "Next step" }).click();
  await detail.getByRole("img", { name: /notification asking you to sign in/ }).waitFor();
  await page.keyboard.press("Escape");
  await detail.waitFor({state: "hidden"});
  assert.equal(await demo.getByRole("button", { name: "Enlarge iPhone screen" }).evaluate(b => b === document.activeElement), true);
  await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
  await checkpoint(demo, "coastal-phone.png");

  await demo.getByRole("button", { name: "Review", exact: true }).click();
  await play.click();
  await page.waitForFunction(() => document.querySelector(".ps-coastal-demo")?.dataset.step === "dispatch");
  await demo.getByRole("button", { name: "Pause demo" }).click();
  await page.emulateMedia({ reducedMotion: null });
}

async function assertWorldReachesFooter(showcase) {
  const gap = await showcase.evaluate(region => {
    const scene = region.getBoundingClientRect();
    const canvas = region.querySelector("canvas")?.getBoundingClientRect();
    const footer = region.closest("footer").getBoundingClientRect();
    if (!canvas) throw new Error("The world canvas is missing.");
    return Math.max(Math.abs(scene.bottom - footer.bottom), Math.abs(canvas.bottom - footer.bottom));
  });
  assert.ok(gap <= 1, `The world must cover the bottom of the footer (gap: ${gap}px).`);
}

async function revealShowcase(showcase, graphicsWait) {
  await showcase.waitFor({ state: "attached", ...graphicsWait });
  // Sections above load lazily and can move the stage. Wait until their placeholders are gone.
  await showcase.page().waitForFunction(
    () => !document.querySelector('.sl-desktop[aria-hidden="true"]'), undefined, graphicsWait);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await showcase.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const settled = await showcase.evaluate(async element => {
      const before = element.getBoundingClientRect().top;
      await new Promise(resolve => setTimeout(resolve, 500));
      const after = element.getBoundingClientRect();
      return Math.abs(after.top - before) < 1 && after.top < innerHeight && after.bottom > 0;
    });
    if (settled) return;
  }
  assert.fail("The 3D showcase never settled inside the viewport.");
}

async function dragShowcase(page, canvas, graphicsWait) {
  await canvas.hover(graphicsWait);
  const bounds = await canvas.boundingBox();
  assert.ok(bounds, "Orbit needs the real rendered canvas.");
  try {
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 48, bounds.y + bounds.height / 2 - 12, { steps: 4 });
    await page.waitForFunction(() => {
      const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
      return element && getComputedStyle(element).cursor === "grabbing";
    }, undefined, graphicsWait);
  } finally {
    await page.mouse.up();
  }
  await page.waitForFunction(() => {
    const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    return element && getComputedStyle(element).cursor === "grab";
  }, undefined, graphicsWait);
}

async function mockupOrbit(page) {
  activeState = "mockup-orbit";
  const graphicsWait = { timeout: canvasReadyBudget };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin);
  const showcase = page.getByRole("region", { name: "Vapor 3D workstation showcase", exact: true });
  // The stage sits below the product tour and only starts WebGL near the viewport.
  await revealShowcase(showcase, graphicsWait);
  await canvasReady(page, "fine-pointer-canvas-ready");
  await showcase.waitFor(graphicsWait);
  await assertWorldReachesFooter(showcase);
  const orbitButtons = showcase.locator('button[aria-label$="3D drag orbit"]');
  const canvas = showcase.getByLabel(/^3D MacBook Air terminal mockup/);
  assert.equal(await orbitButtons.count(), 0,
    "Always-on orbit must never render an Orbit or Lock button.");

  const coastalControls = showcase.getByRole("group", { name: "Coastal time of day and sea state", exact: true });
  await coastalControls.waitFor(graphicsWait);
  await inspect(page, coastalControls, "desktop-seascape-controls");
  // Going from one preset straight to another must leave the new one marked.
  const dawnBtn = coastalControls.getByRole("button", { name: "Dawn", exact: true });
  await dawnBtn.click(graphicsWait);
  await page.waitForFunction(() => window.__VAPOR_SEASCAPE_TELEMETRY__?.live === false, undefined, graphicsWait);
  assert.equal(await dawnBtn.getAttribute("aria-pressed"), "true", "Dawn must read as the chosen moment.");
  const starsBtn = coastalControls.getByRole("button", { name: "Stars", exact: true });
  await starsBtn.click(graphicsWait);
  assert.equal(await starsBtn.getAttribute("aria-pressed"), "true", "Stars preset must mark itself active.");
  await page.waitForFunction(() => {
    const t = window.__VAPOR_SEASCAPE_TELEMETRY__;
    return t && t.keyboardBacklight === 1 && t.bioluminescence > 0.6;
  }, undefined, graphicsWait);
  // Sea: the glassy and whitecap presets differ whatever the night's own weather is.
  const seaBtn = coastalControls.getByRole("button", { name: /^Cycle sea and wind turbulence/ });
  await seaBtn.click(graphicsWait);
  await coastalControls.getByRole("button", { name: /^Cycle sea and wind turbulence \(Glassy/ }).waitFor(graphicsWait);
  await page.waitForFunction(() => (window.__VAPOR_SEASCAPE_TELEMETRY__?.waterTurbulence ?? 9) < 0.4, undefined, graphicsWait);
  await seaBtn.click(graphicsWait);
  await seaBtn.click(graphicsWait);
  await coastalControls.getByRole("button", { name: /^Cycle sea and wind turbulence \(Whitecap/ }).waitFor(graphicsWait);
  await page.waitForFunction(() => (window.__VAPOR_SEASCAPE_TELEMETRY__?.waterTurbulence ?? 0) > 1.0, undefined, graphicsWait);
  // Sky: one click leaves the island's own weather for a clear sky.
  const skyBtn = coastalControls.getByRole("button", { name: /^Cycle sky and weather/ });
  await skyBtn.click(graphicsWait);
  await page.waitForFunction(() => {
    const t = window.__VAPOR_SEASCAPE_TELEMETRY__;
    return t && t.fogAmount === 0 && t.weatherLabel === "Clear";
  }, undefined, graphicsWait);
  // Rate: time runs at the real rate until asked otherwise.
  const rateBtn = coastalControls.getByRole("button", { name: /^Change time rate/ });
  assert.match(await rateBtn.getAttribute("aria-label"), /^Change time rate \(1×, real time\)/,
    "The island must run in real time by default.");
  await rateBtn.click(graphicsWait);
  await page.waitForFunction(() => window.__VAPOR_SEASCAPE_TELEMETRY__?.speed === 60, undefined, graphicsWait);
  // Journal: what the island has become for this visitor, readable and dismissible.
  const journalBtn = coastalControls.getByRole("button", { name: /^Island journal/ });
  await journalBtn.click(graphicsWait);
  const journal = coastalControls.getByRole("region", { name: "Island journal", exact: true });
  await journal.waitFor(graphicsWait);
  assert.match(await journal.innerText(), /Day 1 on the island/, "A first visit is day one.");
  await inspect(page, journal, "desktop-island-journal");
  // Escape closes it from anywhere on the page, not only from its button.
  await page.keyboard.press("Escape");
  await journal.waitFor({ state: "hidden", ...graphicsWait });
  assert.equal(await journalBtn.getAttribute("aria-expanded"), "false", "A closed journal must say so.");
  // The spyglass: a closer look at Vapor Town, with a line saying what is going on there.
  const townBtn = coastalControls.getByRole("button", { name: "Look closer at Vapor Town", exact: true });
  await townBtn.click(graphicsWait);
  const townCaption = coastalControls.locator("[data-town-caption]");
  await townCaption.waitFor(graphicsWait);
  await page.waitForFunction(
    () => /^Vapor Town · /.test(document.querySelector("[data-town-caption]")?.textContent ?? ""),
    undefined,
    graphicsWait,
  );
  const deskBtn = coastalControls.getByRole("button", { name: "Back to the desk", exact: true });
  assert.equal(await deskBtn.getAttribute("aria-pressed"), "true", "The closer view must say it is on.");
  const townNow = await page.evaluate(() => window.__VAPOR_SEASCAPE_DEBUG__.town());
  assert.ok(townNow && townNow.villagers >= 30, "Vapor Town must have its people.");
  await inspect(page, townCaption, "desktop-town-caption");
  // Escape is the way back to the desk.
  await page.keyboard.press("Escape");
  await townCaption.waitFor({ state: "hidden", ...graphicsWait });
  assert.equal(await townBtn.getAttribute("aria-pressed"), "false", "Escape must return to the desk.");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("vapor.habitat") ?? "null"));
  assert.ok(stored && stored.v === 1 && stored.visits === 1 && stored.daysSeen === 1,
    "The visit must be recorded in the browser's habitat record.");
  // Recovery: the clock returns to live island time at the real rate.
  const goLive = coastalControls.getByRole("button", { name: /^Return to live island time/ });
  await goLive.click(graphicsWait);
  await coastalControls.getByRole("button", { name: /^Island time is live/ }).waitFor(graphicsWait);
  await page.waitForFunction(() => {
    const t = window.__VAPOR_SEASCAPE_TELEMETRY__;
    return t && t.live === true && t.speed === 1;
  }, undefined, graphicsWait);
  // The visitor's own sky and weather. No forecast is on offer yet, so the island shows its own.
  const placeBtn = coastalControls.getByRole("button", { name: /^Whose sky and weather the island shows/ });
  assert.match(await placeBtn.getAttribute("aria-label"),
    /shows: the island's own\. Press to use your precise location\.$/,
    "Without a forecast the island must say it shows its own sky.");
  assert.equal(await page.evaluate(() => window.__VAPOR_SEASCAPE_TELEMETRY__?.weatherSource), "island",
    "A stub or failed forecast must leave the island's own weather.");
  // Recovery: the browser refuses the precise location, so the island falls
  // back to the approximate place, says why, and shows that place's rain.
  weatherForecast = () => ({
    v: 1, source: "journey", attribution: "Synthetic forecast for the journey",
    licenseUrl: "https://example.com/license", cell: { lat: 12.25, lon: 56.75 }, precise: false,
    hours: Array.from({ length: 48 }, (_, i) => ({
      t: Math.floor(Date.now() / 3_600_000) * 3_600_000 + (i - 3) * 3_600_000,
      cloud: 1, fog: 0, rain: 9, snow: 0, wind: 7, windFrom: 240, thunder: 0, temp: 11,
    })),
  });
  await placeBtn.click(graphicsWait);
  await coastalControls.getByRole("button", { name: /shows: the approximate place near you\./ }).waitFor(graphicsWait);
  assert.match(await placeBtn.getAttribute("title"), /location was not shared/,
    "A refused location must be explained.");
  // A forecast only replaces the island's own weather, so return the sky control to automatic.
  for (let i = 0; i < 6; i++) await skyBtn.click(graphicsWait);
  await page.waitForFunction(() => {
    const t = window.__VAPOR_SEASCAPE_TELEMETRY__;
    return t && t.weatherSource === "local" && t.realSky === true && t.placeMode === "approx" &&
      t.rainAmount > 0.6 && t.weatherLabel === "Heavy rain";
  }, undefined, graphicsWait);
  assert.match(await skyBtn.innerText(), /^Local · Heavy rain$/, "Real weather must read as Local.");
  // Allowed this time: only the grid cell leaves the browser.
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.3456, longitude: 56.789 });
  await placeBtn.click(graphicsWait);
  await coastalControls.getByRole("button", { name: /shows: your precise location\./ }).waitFor(graphicsWait);
  for (let i = 0; i < 100 && !weatherQueries.includes("?lat=12.25&lon=56.75"); i++) await page.waitForTimeout(50);
  assert.ok(weatherQueries.includes("?lat=12.25&lon=56.75"), "The precise request must carry the snapped cell.");
  assert.ok(weatherQueries.every(query => !/12\.3|56\.78/.test(query)), "No exact coordinate may be sent.");
  await journalBtn.click(graphicsWait);
  await journal.waitFor(graphicsWait);
  assert.match(await journal.innerText(), /follow your precise location[\s\S]*Synthetic forecast for the journey/,
    "The journal must credit the forecast and say whose sky it is.");
  await inspect(page, journal, "desktop-island-journal-local-weather");
  await page.keyboard.press("Escape");
  await journal.waitFor({ state: "hidden", ...graphicsWait });
  // And off again: the island's own sky, with only the choice remembered.
  await placeBtn.click(graphicsWait);
  await coastalControls.getByRole("button", { name: /shows: the island's own\. Press to use the approximate place/ })
    .waitFor(graphicsWait);
  await page.waitForFunction(() => {
    const t = window.__VAPOR_SEASCAPE_TELEMETRY__;
    return t && t.weatherSource === "island" && t.realSky === false && t.placeMode === "island";
  }, undefined, graphicsWait);
  const remembered = await page.evaluate(() => localStorage.getItem("vapor.habitat") ?? "");
  assert.equal(JSON.parse(remembered).traits["weather.mode"], "island", "The choice must be remembered.");
  assert.ok(!/12\.[23]|56\.7/.test(remembered), "No position may be stored.");
  weatherForecast = null;
  await skyBtn.click(graphicsWait);
  await coastalControls.getByRole("button", { name: "Sunset", exact: true }).click(graphicsWait);

  await page.waitForFunction(() => {
    const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    return element && getComputedStyle(element).cursor === "grab";
  }, undefined, graphicsWait);
  await revealShowcase(showcase, graphicsWait);
  const initialBounds = await canvas.boundingBox();
  assert.ok(initialBounds, "Orbit needs the real rendered canvas.");
  await page.mouse.click(initialBounds.x + initialBounds.width / 2, initialBounds.y + initialBounds.height / 2);
  assert.equal(await orbitButtons.count(), 0,
    "Clicking without dragging must not show any orbit toggle button.");
  await dragShowcase(page, canvas, graphicsWait);
  assert.equal(await orbitButtons.count(), 0,
    "Dragging must keep orbit always-on without showing a Lock button.");
  await checkpoint(showcase, "06-desktop-orbit.png", canvasReadyBudget);
  // The world is now the last element on the page. Scroll up a little so the
  // wheel can advance while still hovering over the canvas.
  const start = await page.evaluate(() => {
    scrollBy({ top: -140, behavior: "instant" });
    return scrollY;
  });
  await canvas.hover(graphicsWait);
  await page.mouse.wheel(0, 240);
  await page.waitForFunction(before => scrollY > before, start, graphicsWait);
  await page.setViewportSize({ width: 901, height: 640 });
  await revealShowcase(showcase, graphicsWait);
  await page.waitForFunction(() => {
    const region = document.querySelector('section[aria-label="Vapor 3D workstation showcase"]');
    const element = region?.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    return region && !region.querySelector('button[aria-label$="3D drag orbit"]') && element && getComputedStyle(element).cursor === "grab";
  }, undefined, graphicsWait);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await revealShowcase(showcase, graphicsWait);
  await canvasReady(page, "phone-canvas-ready");
  await assertWorldReachesFooter(showcase);
  assert.equal(await orbitButtons.count(), 0, "Phone must have always-on orbit with no Orbit button.");
  await page.waitForFunction(() => {
    const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    const style = element ? getComputedStyle(element) : null;
    return style?.pointerEvents === "auto" && style?.cursor === "grab" && style?.touchAction === "none";
  }, undefined, graphicsWait);
  // On a phone, Town must pan across the village and close journal before Town on Escape.
  const phoneControls = showcase.getByRole("group", { name: "Coastal time of day and sea state", exact: true });
  await inspect(page, phoneControls, "phone-seascape-controls");
  await phoneControls.getByRole("button", { name: "Look closer at Vapor Town", exact: true }).click(graphicsWait);
  assert.equal(await orbitButtons.count(), 0, "No orbit toggle button while looking at Vapor Town.");
  await page.waitForFunction(() => {
    const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    const style = element ? getComputedStyle(element) : null;
    return style?.pointerEvents === "auto" && style?.cursor === "grab" && style?.touchAction === "none";
  }, undefined, graphicsWait);
  await phoneControls.getByRole("button", { name: /^Island journal/ }).click(graphicsWait);
  const phoneJournal = phoneControls.getByRole("region", { name: "Island journal", exact: true });
  await phoneJournal.waitFor(graphicsWait);
  await page.keyboard.press("Escape");
  await phoneJournal.waitFor({ state: "hidden", ...graphicsWait });
  assert.equal(
    await phoneControls.getByRole("button", { name: "Back to the desk", exact: true }).getAttribute("aria-pressed"),
    "true",
    "Closing the journal with Escape must keep Vapor Town in view.",
  );
  await page.keyboard.press("Escape");
  assert.equal(
    await phoneControls.getByRole("button", { name: "Look closer at Vapor Town", exact: true }).getAttribute("aria-pressed"),
    "false",
    "Second Escape must return to the desk.",
  );
  assert.equal(await orbitButtons.count(), 0, "Returning to the desk must keep orbit always-on with no button.");
}

try {
  let page = await freshPage();
  if (contrastOnly || runs("docs")) await desktopDocs(page, { width: 1440, height: 900 });
  if (!contrastOnly) {
    if (runs("typography")) {
      activeState = "site-typography";
      receipts.push({ state: activeState, routes: await verifySiteTypography(page, origin) });
    }
    if (runs("docs")) {
      await desktopDocs(page, { width: 901, height: 640 });
      await desktopDocs(page, { width: 901, height: 420 });
    }
    if (runs("search")) await searchAndShortcuts(page, { width: 1440, height: 900 });
    if (runs("mobile") || runs("search")) {
      page = await freshPage(true);
      if (runs("mobile")) {
        await mobileDrawer(page, { width: 390, height: 844 });
        await mobileDrawer(page, { width: 320, height: 640 });
      }
      if (runs("search")) await searchAndShortcuts(page, { width: 320, height: 640 });
    }
    if (runs("recovery")) await recovery(page);
    if (runs("coastal")) await coastalDemo(page);
    if (runs("orbit")) {
      activeState = "coarse-pointer-orbit";
      await freshBrowser(activeState);
      page = await freshPage(true, true);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(origin);
      assert.ok(await page.evaluate(() => matchMedia("(pointer: coarse)").matches));
      const graphicsWait = { timeout: canvasReadyBudget };
      const coarseShowcase = page.getByRole("region", { name: "Vapor 3D workstation showcase", exact: true });
      const coarseOrbitButtons = coarseShowcase.locator('button[aria-label$="3D drag orbit"]');
      await revealShowcase(coarseShowcase, graphicsWait);
      await canvasReady(page, "coarse-pointer-canvas-ready");
      assert.equal(await coarseOrbitButtons.count(), 0,
        "Touch screens must have always-on orbit with no Orbit button.");
      await page.waitForFunction(() => {
        const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
        const style = element ? getComputedStyle(element) : null;
        return style?.pointerEvents === "auto" && style?.cursor === "grab" && style?.touchAction === "none";
      }, undefined, graphicsWait);
      receipts.push({ state: activeState, alwaysOnOrbit: true });
      await freshBrowser("fine-pointer-orbit");
      page = await freshPage(false, true);
      await mockupOrbit(page);
    }
  }
  assert.deepEqual(errors, [], "Uncaught errors during navigation.");
  console.log(JSON.stringify({ passed: contrastOnly ? "Docs contrast" : section ?? "navigation, recovery and Orbit", receipts }));
} catch (error) {
  originalFailure = error;
  if (output) {
    try {
      await mkdir(output, { recursive: true });
      const page = context?.pages().at(-1);
      await writeFile(join(output, "failure.json"), JSON.stringify({
        state: activeState, url: page?.url(), viewport: page?.viewportSize(),
        error: { name: error.name, message: error.message, stack: error.stack,
          actual: error.actual, expected: error.expected },
        browser: owned.receipt, softwareWebGL, canvasReadyBudget, receipts,
        pageErrors: errors, consoleWarnings,
        page: page ? await boundedDiagnostics(page) : null,
      }, null, 2));
      if (page) {
        await page.screenshot({ path: join(output, "failure-viewport.png"), timeout: canvasReadyBudget });
        for (const overlay of (await page.locator(".ui-popover, .ui-modal, .ui-drawer").all()).reverse()) {
          if (await overlay.isVisible() && await overlay.evaluate(element => !element.closest("[inert]"))) {
            await overlay.screenshot({ path: join(output, "failure-overlay.png") });
            break;
          }
        }
      }
    } catch (artifactError) {
      console.error(`Could not finish navigation failure artifacts: ${artifactError.message}`);
    }
  }
  throw error;
} finally {
  try {
    await owned.close();
  } catch (cleanupError) {
    if (!originalFailure) throw cleanupError;
    console.error(`Navigation cleanup failed after the original error: ${cleanupError.message}`);
  }
}
