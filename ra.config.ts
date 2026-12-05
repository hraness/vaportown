/**
 * ra visual & user-journey configuration for https://vapor.town.
 *
 * Build, then start the fixture server outside the browser lease:
 *   npm run build
 *   node scripts/serve-cloud-journeys.mjs
 * Check its printed loopback address under the browser lease:
 *   ra check --url http://127.0.0.1:PORT
 * VAPOR_URL may also point to that externally owned server.
 *
 * Or against the live production deployment:
 *   ra check --url https://vapor.town
 */
import { assertReadableOverlay, assertViewport } from "./scripts/navigation-assertions.mjs";
import { defineConfig } from "@hraness/ra";

const appOrigin = process.env.VAPOR_URL;

export default defineConfig({
  ...(appOrigin ? { app: { url: appOrigin } } : {}),
  views: ["desktop", "phone", "phone.dark", "narrow"],
  world: {
    block: ["static.cloudflareinsights.com", "us.i.posthog.com"],
    replies: {
      "GET /api/health": {
        json: { status: "ok", service: "vaportown", timestamp: "2026-12-04T00:00:00.000Z" },
      },
      "GET /api/auth/session": { json: { authenticated: false, authMode: "live", user: null, session: null, passkeys: [] } },
      "GET /api/auth/me": {
        status: 401,
        json: { ok: false, error: "UNAUTHORIZED" },
      },
      "POST /api/analytics": {
        status: 204,
      },
      "GET /api/analytics/config": { json: { enabled: false } },
      "GET /api/weather": { json: { status: "unavailable", reason: "closed-world" } },
    },
  },
  states: {
    home: "/",
    pricing: "/pricing",
    "pricing-canceled": "/pricing?checkout=canceled",
    account: "/account",
    "account-active": {
      url: "/account?checkout=success",
      ready: ".status-banner-icon",
      world: {
        replies: {
          "GET /api/auth/session": {
            json: {
              authenticated: true,
              authMode: "live",
              user: { id: "u1", email: "pro@vapor.town" },
              session: null,
              passkeys: [],
            },
          },
          "GET /api/billing/status": {
            json: {
              plan: "pro",
              status: "active",
              active: true,
              currentPeriodEndMs: null,
              cancelAtPeriodEnd: false,
              priceMonthlyUsd: 10,
              configured: true,
            },
          },
          "GET /api/devices": {
            json: { devices: [] },
          },
        },
      },
    },
    device: "/device?code=ABCD-EFGH",
    download: "/download",
    browser: "/browser",
    harness: "/harness",
    app: "/app",
    studio: "/studio",
    forum: "/forum",
    buildlog: "/buildlog",
    music: "/music",
    "docs-getting-started": "/docs/getting-started",
    "docs-rex-dispatch": "/docs/rex-task-dispatch",
    "docs-rotation": "/docs/in-place-rotation",
    auth: "/auth",
    "not-found": { url: "/no-such-coordinate", status: 200 },
    "docs-menu": {
      url: "/harness",
      views: ["desktop", "901x640", "901x420"],
      live: true,
      steps: async (page) => {
        await page.getByRole("navigation", { name: "Primary navigation" })
          .getByRole("button", { name: "Docs", exact: true }).click();
        await page.mouse.move(0, 0);
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-popover");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "mobile-navigation": {
      url: "/harness",
      views: ["phone", "phone.dark", "narrow"],
      live: true,
      steps: async (page) => {
        await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-drawer");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "command-search": {
      url: "/harness",
      live: true,
      steps: async (page) => {
        await page.getByRole("button", { name: "Open command palette", exact: true }).click();
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-command-modal");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "keyboard-shortcuts": {
      url: "/harness",
      live: true,
      steps: async (page) => { await page.keyboard.press("?"); },
      expect: async (page) => {
        const overlay = page.locator(".ui-shortcuts-modal");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
  },
});
