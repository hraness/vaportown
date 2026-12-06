import assert from "node:assert/strict";
import { inspectPage } from "@hraness/ra";
import { assertVerticalAlignment } from "./navigation-assertions.mjs";

// Crawl each document family and every guide linked by the real documentation index.
// Canvas and WebGL lettering is checked at its source in site-typography.test.ts.
export async function verifySiteTypography(page, origin) {
  const routes = new Map([
    ["/docs", ".docs-nav-list"], ["/harness", ".hero-claim"],
    ["/app", ".hero-claim"], ["/studio", ".hero-claim"], ["/forum", ".hero-claim"],
    ["/browser", ".hero-claim"], ["/download", "h1"], ["/compare", "h1"],
    ["/buildlog", "#volume-title"], ["/blog", ".vb-title"], ["/blog/no-such-essay", ".vb-title"],
    ["/pricing", "h1"], ["/pricing?checkout=canceled", ".status-banner"],
    ["/account", "h1"], ["/device", "h1"], ["/auth", "h1"], ["/auth/verify", "h1"],
    ["/music/transfer", "#file"],
    ["/docs/no-such-guide", ".docs-title"], ["/no-such-route", ".docs-title"],
  ]);
  const webglRoutes = [
    ["/music", "#field"],
    ["/", ".hero-claim"],
  ];
  const readings = [];

  async function checkRoute(path, marker, navTimeout) {
    await page.goto(origin + path, navTimeout ? { timeout: navTimeout } : undefined);
    await page.locator(marker).first().waitFor({ state: "attached" });
    if (path === "/docs") {
      const guides = await page.locator(".docs-nav-list a").evaluateAll(links => links.map(a => a.pathname));
      assert.ok(guides.length, "The documentation index must expose guides to check.");
      for (const guide of guides) routes.set(guide, ".docs-nav-list");
    }
    if (path === "/blog") {
      const posts = await page.locator(".vb-index-list h2 a").evaluateAll(links => links.map(a => a.pathname));
      assert.ok(posts.length >= 3, "The blog index must expose published essays to check.");
      for (const post of posts) routes.set(post, ".vb-title");
    }
    const result = await page.evaluate(async () => {
      const expected = "OpenMono Nerd";
      const faces = await document.fonts.load('16px "OpenMono Nerd"', "Vapor");
      await document.fonts.ready;
      const violations = [];
      let elements = 0;
      function check(element, pseudo) {
        const family = getComputedStyle(element, pseudo).fontFamily.split(",")[0].trim().replace(/["']/g, "");
        if (family !== expected) violations.push({ tag: element.localName, class: element.getAttribute("class"), pseudo, family });
        elements++;
      }
      for (const element of document.body.querySelectorAll("*")) {
        if (element.matches("script, style, noscript, title, desc") || !element.getClientRects().length) continue;
        const ownsText = Array.from(element.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
        if (ownsText || element.matches("button, input, select, textarea")) check(element);
        if (element.matches("input[type=file]")) check(element, "::file-selector-button");
      }
      return { loaded: faces.some(f => f.status === "loaded"), elements, violations };
    });
    assert.ok(result.loaded && result.elements > 0, `${path} must render text with its local OpenMono face.`);
    assert.deepEqual(result.violations, [], path);
    await assertVerticalAlignment(page);
    readings.push({ path, elements: result.elements });
  }

  for (const [path, marker] of routes) {
    await checkRoute(path, marker);
  }

  // Verify signed-in Account & Cloud Relay banners (active Pro + empty devices) and negative control before WebGL pages.
  const mockSignedIn = async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/api/auth/session") {
      return route.fulfill({
        json: {
          authenticated: true,
          authMode: "live",
          user: { id: "u-fixture", email: "pro@vapor.town" },
          session: null,
          passkeys: [],
        },
      });
    }
    if (pathname === "/api/billing/status") {
      return route.fulfill({
        json: {
          plan: "pro",
          status: "active",
          active: true,
          currentPeriodEndMs: null,
          cancelAtPeriodEnd: false,
          priceMonthlyUsd: 10,
          configured: true,
        },
      });
    }
    if (pathname === "/api/devices") {
      return route.fulfill({ json: { devices: [] } });
    }
    return route.fallback();
  };
  await page.route("**/api/**", mockSignedIn);
  try {
    await page.goto(`${origin}/account?checkout=success`);
    await page.getByText("No paired Macs or iOS devices yet.", { exact: true }).waitFor();
    await assertVerticalAlignment(page);
    const brokenStyle = await page.addStyleTag({
      content: ".status-banner-icon { display: block !important; } .nf-glyph { vertical-align: baseline !important; }",
    });
    try {
      const sentinel = await page.evaluate(inspectPage, {
        scope: null,
        touch: false,
        tapTarget: 24,
        scroll: false,
        scripts: false,
      });
      const offCenter = sentinel.findings.filter(f => f.kind === "off-center");
      assert.ok(offCenter.length >= 2, "ra off-center check must reject baseline-drifted status-banner icons.");
    } finally {
      await brokenStyle.evaluate(el => el.remove());
    }
    await assertVerticalAlignment(page);
    readings.push({ path: "/account?checkout=success", elements: 2, negativeControlRejected: true });
  } finally {
    await page.unroute("**/api/**", mockSignedIn);
  }

  // Check WebGL documents last and release their renderer state before compact navigation runs.
  for (const [path, marker] of webglRoutes) {
    await checkRoute(path, marker, 30_000);
  }
  await page.goto("about:blank", { timeout: 30_000 });
  return readings;
}
