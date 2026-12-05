import {
  createCloudflareEmailAdapter,
  createD1AuthStore,
  createSystemClock,
  createWebCryptoAdapter,
  createWebRng,
  type CloudflareEmailBinding,
} from "@vaportown/adapters";
import type { AuthErrorCode, AuthStorePort, RuntimeConfig } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import {
  createAuthService,
  renderDocMarkdown,
  renderLlmsTxt,
  renderSitemapXml,
} from "@vaportown/domain";
import { DOC_PAGES, SITE_META, getDocBySlug } from "./data/docs";
import { createInMemoryAuthStore } from "./server/memory-auth-store";

export interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  readonly ASSETS?: AssetsBinding;
  readonly DB?: D1DatabaseLike;
  readonly SEND_EMAIL?: CloudflareEmailBinding;
  readonly APP_ORIGIN?: string;
  readonly EMAIL_FROM?: string;
  readonly AUTH_MODE?: string;
  readonly COMMIT_SHA?: string;
  readonly POSTHOG_TOKEN?: string;
}

const SESSION_COOKIE_NAME = "vt_session";
const devFallbackStore = createInMemoryAuthStore();

function jsonResponse(
  body: unknown,
  status = 200,
  headers?: HeadersInit,
): Response {
  const merged = new Headers(headers);
  merged.set("content-type", "application/json; charset=utf-8");
  merged.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: merged });
}

function mapErrorStatus(code: AuthErrorCode): number {
  switch (code) {
    case "INVALID_EMAIL":
    case "INVALID_TOKEN":
      return 400;
    case "EXPIRED_TOKEN":
    case "TOKEN_ALREADY_USED":
    case "SESSION_NOT_FOUND":
    case "SESSION_EXPIRED":
    case "SESSION_REVOKED":
    case "PASSKEY_NOT_FOUND":
      return 401;
    case "PASSKEY_COUNTER_REPLAY":
      return 409;
    case "RATE_LIMITED":
      return 429;
    case "EMAIL_DELIVERY_FAILED":
      return 502;
  }
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(trimmed.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

function buildSessionCookie(
  sessionId: string,
  maxAgeSeconds: number,
  isHttps: boolean,
): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

function buildClearSessionCookie(isHttps: boolean): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttps) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

function resolveRuntimeConfig(env: WorkerEnv, requestUrl: URL): RuntimeConfig {
  const authMode: "live" | "dev" = env.AUTH_MODE === "live" ? "live" : "dev";
  return {
    appOrigin: env.APP_ORIGIN?.trim() || requestUrl.origin,
    emailFrom: env.EMAIL_FROM?.trim() || "auth@vapor.town",
    authMode,
  };
}

async function resolveAuthStore(
  env: WorkerEnv,
  authMode: "live" | "dev",
): Promise<AuthStorePort> {
  if (!env.DB) {
    if (authMode === "live") {
      throw new Error("D1 binding DB is required when AUTH_MODE=live.");
    }
    return devFallbackStore;
  }

  if (authMode === "dev") {
    try {
      await env.DB.prepare("SELECT 1 FROM users LIMIT 1").first();
      return createD1AuthStore(env.DB);
    } catch {
      // Unmigrated local dev D1 database: fall back gracefully to in-memory store.
      return devFallbackStore;
    }
  }

  return createD1AuthStore(env.DB);
}

async function parseJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const isHttps = url.protocol === "https:";
    const siteForOrigin = { ...SITE_META, url: env.APP_ORIGIN?.trim() || url.origin };

    if (pathname === "/music" || pathname.startsWith("/music/")) {
      if (method !== "GET" && method !== "HEAD") {
        return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
      }
      const route = pathname.replace(/\/$/, "");
      if (route !== "/music" && !/^\/music\/[^/]+$/.test(route)) return new Response("Not found", { status: 404 });
      if (!env.ASSETS) return new Response("Music assets unavailable", { status: 503 });
      const transfer = route === "/music/transfer";
      const documentPath = transfer ? "/music/transfer/" : "/music/";
      const page = await env.ASSETS.fetch(new URL(documentPath, url.origin));
      const headers = new Headers(page.headers);
      headers.set("cache-control", transfer ? "no-cache, no-transform" : "no-cache");
      if (transfer) {
        // A history file is verified and saved on this device, even on a CDN that injects analytics.
        headers.set("content-security-policy", "script-src 'self'; connect-src 'none'; form-action 'none'");
      }
      if (route !== "/music") headers.set("x-robots-tag", "noindex");
      return new Response(method === "HEAD" ? null : page.body, { status: page.status, headers });
    }

    // 1. Health Check & Production-Only Analytics Config
    if (pathname === "/api/health" && method === "GET") {
      return jsonResponse({
        status: "ok",
        service: "vaportown",
        timestamp: new Date().toISOString(),
        commitSha: env.COMMIT_SHA ?? "dev",
      });
    }

    if (pathname === "/api/analytics/config" && method === "GET") {
      const origin = env.APP_ORIGIN?.trim().replace(/\/+$/, "") ?? "";
      const token = env.POSTHOG_TOKEN?.trim() ?? "";
      const isProductionHost = origin === "https://vapor.town" && url.hostname === "vapor.town";
      const validToken = /^phc_[A-Za-z0-9_]+$/.test(token);
      const enabled = isProductionHost && validToken;
      return jsonResponse(
        {
          enabled,
          token: enabled ? token : null,
          host: "https://us.i.posthog.com",
        },
        200,
        { "cache-control": "public, max-age=300" },
      );
    }

    // 2. Machine-Readable Docs & Discovery
    if (pathname === "/llms.txt" && method === "GET") {
      return new Response(renderLlmsTxt(DOC_PAGES, siteForOrigin), {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    if (pathname === "/sitemap.xml" && method === "GET") {
      return new Response(
        renderSitemapXml(DOC_PAGES, siteForOrigin, [
          "/",
          "/router",
          "/dispatch",
          "/music",
          "/browser",
          "/download",
          "/updates",
          "/vision",
          "/changelog",
          "/buildlog",
          "/docs",
          "/llms.txt",
        ]),
        {
          status: 200,
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=300",
          },
        },
      );
    }

    if (pathname.startsWith("/docs/") && pathname.endsWith(".md") && method === "GET") {
      const slug = pathname.slice("/docs/".length, -".md".length);
      const doc = getDocBySlug(slug);
      if (!doc) {
        return new Response("Not Found\n", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      return new Response(renderDocMarkdown(doc, siteForOrigin), {
        status: 200,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    // 3. Auth API Routes
    if (pathname.startsWith("/api/auth/")) {
      const config = resolveRuntimeConfig(env, url);
      const store = await resolveAuthStore(env, config.authMode);
      const authService = createAuthService({
        store,
        email: createCloudflareEmailAdapter(env.SEND_EMAIL, config.authMode),
        clock: createSystemClock(),
        rng: createWebRng(),
        crypto: createWebCryptoAdapter(),
        config,
      });

      if (pathname === "/api/auth/magic-link" && method === "POST") {
        const body = await parseJsonObject(request);
        const email = typeof body?.["email"] === "string" ? body["email"] : "";
        const result = await authService.requestMagicLink(email);
        if (!result.ok) {
          return jsonResponse(
            { ok: false, error: result.error },
            mapErrorStatus(result.error.code),
          );
        }

        const payload: Record<string, unknown> = {
          ok: true,
          message:
            config.authMode === "dev"
              ? "Magic link created in dev mode."
              : "If that address is valid, a sign-in link has been sent.",
          expiresAtMs: result.value.expiresAtMs,
        };
        if (result.value.devToken && result.value.devMagicLinkUrl) {
          payload["devPreview"] = {
            token: result.value.devToken,
            verifyUrl: result.value.devMagicLinkUrl,
            expiresAtMs: result.value.expiresAtMs,
          };
        }
        return jsonResponse(payload, 200);
      }

      if (pathname === "/api/auth/verify" && (method === "GET" || method === "POST")) {
        let token = "";
        if (method === "GET") {
          token = url.searchParams.get("token") ?? "";
        } else {
          const body = await parseJsonObject(request);
          token = typeof body?.["token"] === "string" ? body["token"] : "";
        }

        const result = await authService.verifyMagicLink(token);
        if (!result.ok) {
          return jsonResponse(
            { ok: false, error: result.error },
            mapErrorStatus(result.error.code),
          );
        }

        const maxAgeSeconds = Math.max(
          60,
          Math.floor((result.value.session.expiresAtMs - Date.now()) / 1000),
        );
        const headers = new Headers();
        headers.set(
          "set-cookie",
          buildSessionCookie(result.value.session.id, maxAgeSeconds, isHttps),
        );

        return jsonResponse(
          {
            ok: true,
            user: result.value.user,
            session: result.value.session,
            createdUser: result.value.createdUser,
          },
          200,
          headers,
        );
      }

      if (pathname === "/api/auth/session" && method === "GET") {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (!sessionId) {
          return jsonResponse({
            authenticated: false,
            authMode: config.authMode,
            user: null,
            session: null,
            passkeys: [],
          });
        }

        const result = await authService.getSessionUser(sessionId);
        if (!result.ok) {
          return jsonResponse({
            authenticated: false,
            authMode: config.authMode,
            user: null,
            session: null,
            passkeys: [],
          });
        }

        const passkeys = await store.listPasskeysByAccount(result.value.user.id);
        return jsonResponse({
          authenticated: true,
          authMode: config.authMode,
          user: result.value.user,
          session: result.value.session,
          passkeys,
        });
      }

      if (pathname === "/api/auth/logout" && method === "POST") {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (sessionId) {
          await authService.revokeSession(sessionId);
        }
        const headers = new Headers();
        headers.set("set-cookie", buildClearSessionCookie(isHttps));
        return jsonResponse({ ok: true }, 200, headers);
      }

      if (pathname === "/api/auth/passkey/register" && method === "POST") {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (!sessionId) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "SESSION_NOT_FOUND",
                message: "Sign in before registering a passkey.",
              },
            },
            401,
          );
        }

        const sessionResult = await authService.getSessionUser(sessionId);
        if (!sessionResult.ok) {
          return jsonResponse(
            { ok: false, error: sessionResult.error },
            mapErrorStatus(sessionResult.error.code),
          );
        }

        const body = await parseJsonObject(request);
        const credentialId =
          typeof body?.["credentialId"] === "string" ? body["credentialId"] : "";
        const publicKeyBase64Url =
          typeof body?.["publicKeyBase64Url"] === "string"
            ? body["publicKeyBase64Url"]
            : "";
        const label =
          typeof body?.["label"] === "string" ? body["label"] : "Passkey";

        if (!credentialId || !publicKeyBase64Url) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "INVALID_TOKEN",
                message: "credentialId and publicKeyBase64Url are required.",
              },
            },
            400,
          );
        }

        const registered = await authService.registerPasskey(
          sessionResult.value.user.id,
          credentialId,
          publicKeyBase64Url,
          label,
        );
        if (!registered.ok) {
          return jsonResponse(
            { ok: false, error: registered.error },
            mapErrorStatus(registered.error.code),
          );
        }

        return jsonResponse({ ok: true, passkey: registered.value }, 201);
      }

      if (pathname === "/api/auth/passkey/verify" && method === "POST") {
        const body = await parseJsonObject(request);
        const credentialId =
          typeof body?.["credentialId"] === "string" ? body["credentialId"] : "";
        const nextCounter =
          typeof body?.["nextCounter"] === "number" ? body["nextCounter"] : -1;

        const verified = await authService.verifyPasskeyAssertion(
          credentialId,
          nextCounter,
        );
        if (!verified.ok) {
          return jsonResponse(
            { ok: false, error: verified.error },
            mapErrorStatus(verified.error.code),
          );
        }

        const maxAgeSeconds = Math.max(
          60,
          Math.floor((verified.value.session.expiresAtMs - Date.now()) / 1000),
        );
        const headers = new Headers();
        headers.set(
          "set-cookie",
          buildSessionCookie(verified.value.session.id, maxAgeSeconds, isHttps),
        );

        return jsonResponse(
          {
            ok: true,
            user: verified.value.user,
            session: verified.value.session,
            passkey: verified.value.passkey,
          },
          200,
          headers,
        );
      }

      return jsonResponse(
        { ok: false, error: { code: "INVALID_TOKEN", message: "Unknown auth endpoint." } },
        404,
      );
    }

    // 4. Static Assets + SPA Fallback
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
