import assert from "node:assert/strict";

// Crawl each document family and every guide linked by the real documentation index.
// Canvas and WebGL lettering is checked at its source in site-typography.test.ts.
export async function verifySiteTypography(page, origin) {
  const routes = new Map([
    ["/docs", ".docs-nav-list"], ["/", ".hero-claim"], ["/router", ".hero-claim"],
    ["/dispatch", ".hero-claim"], ["/browser", ".hero-claim"], ["/download", "h1"],
    ["/buildlog", "#volume-title"], ["/pricing", "h1"], ["/account", "h1"],
    ["/device", "h1"], ["/auth", "h1"], ["/auth/verify", "h1"],
    ["/music", "#field"], ["/music/transfer", "#file"],
    ["/docs/no-such-guide", ".docs-title"], ["/no-such-route", ".docs-title"],
  ]);
  const readings = [];
  for (const [path, marker] of routes) {
    await page.goto(origin + path);
    await page.locator(marker).first().waitFor({ state: "attached" });
    if (path === "/docs") {
      const guides = await page.locator(".docs-nav-list a").evaluateAll(links => links.map(a => a.pathname));
      assert.ok(guides.length, "The documentation index must expose guides to check.");
      for (const guide of guides) routes.set(guide, ".docs-nav-list");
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
    readings.push({ path, elements: result.elements });
  }
  return readings;
}
