/**
 * ra visual & user-journey configuration for https://vapor.town.
 *
 * Run locally against a built static bundle:
 *   npm run build && ra check
 *
 * Or against the live production deployment:
 *   ra check --url https://vapor.town
 */
export default {
  app: {
    static: "apps/web/dist/client",
    spa: true,
  },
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
    },
  },
  states: {
    home: "/",
    pricing: "/pricing",
    account: "/account",
    device: "/device?code=ABCD-EFGH",
    router: "/router",
    dispatch: "/dispatch",
    buildlog: "/buildlog",
    music: "/music",
    "docs-getting-started": "/docs/getting-started",
    "docs-rex-dispatch": "/docs/rex-task-dispatch",
    "docs-rotation": "/docs/in-place-rotation",
    auth: "/auth",
    "not-found": { url: "/no-such-coordinate", status: 200 },
  },
};
