import {
  createCloudflareEmailAdapter,
  createD1AuthStore,
  createSystemClock,
  createWebCryptoAdapter,
  createWebRng,
  type CloudflareEmailBinding,
  type R2BucketLike,
} from "@vaportown/adapters";
import type {
  AuthErrorCode,
  AuthStorePort,
  RuntimeConfig,
  ClockPort,
  RngPort,
  UserRecord,
} from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import {
  createAuthService,
  renderLlmsTxt,
  renderSitemapXml,
} from "@vaportown/domain";
import { BLOG_NAV_ITEMS, blogLlmsSection, blogSitemapPaths } from "./data/blog/manifest";
import { DOC_NAV_ITEMS, SITE_META } from "./data/doc-nav";
import { musicDocument, musicLlmsSection } from "./music-route";
import {
  createD1BillingStore,
  createInMemoryBillingStore,
  isSubscriptionActive,
  toPublicDeviceView,
  type BillingDeviceStore,
  type DeviceRecord,
} from "./server/billing-store";
import { createInMemoryAuthStore } from "./server/memory-auth-store";
import {
  createStripePortalSession,
  getStripeEventAccountId,
  verifyStripeWebhookSignature,
  type StripeWebhookEvent,
} from "./server/stripe";
import {
  UserPoolDO,
  type DurableObjectNamespaceLike,
} from "./server/user-pool-do";
import { handleWeatherRequest, type WeatherCacheLike } from "./server/weather";

export { UserPoolDO };

export interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv {
  readonly ASSETS?: AssetsBinding;
  readonly DB?: D1DatabaseLike;
  readonly USER_BLOBS?: R2BucketLike;
  readonly SEND_EMAIL?: CloudflareEmailBinding;
  readonly USER_POOL_DO?: DurableObjectNamespaceLike;
  readonly CF_ACCOUNT_ID?: string;
  readonly CF_D1_API_TOKEN?: string;
  readonly APP_ORIGIN?: string;
  readonly EMAIL_FROM?: string;
  readonly AUTH_MODE?: string;
  readonly COMMIT_SHA?: string;
  readonly POSTHOG_TOKEN?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_WEBHOOK_SECRET?: string;
  readonly STRIPE_PRICE_ID?: string;
  readonly STRIPE_PORTAL_CONFIG_ID?: string;
  readonly APNS_KEY_P8?: string;
  readonly APNS_KEY_ID?: string;
  readonly APNS_TEAM_ID?: string;
  readonly APNS_BUNDLE_ID?: string;
  readonly RELAY_REQUIRE_SUBSCRIPTION?: string;
  /** Optional test-only fetch and cache overrides for the forecast route. */
  readonly __weatherFetch?: (input: string, init?: RequestInit) => Promise<Response>;
  readonly __weatherCache?: WeatherCacheLike;
  /** Optional test-only fetch override for Stripe API calls. */
  readonly __fetchImpl?: typeof fetch;
  readonly __clock?: ClockPort;
  readonly __rng?: RngPort;
}

const SESSION_COOKIE_NAME = "vt_session";
const DEVICE_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const APNS_TOKEN_RE = /^[0-9a-fA-F]{32,256}$/;

const devFallbackStore = createInMemoryAuthStore();
const devFallbackBillingStore = createInMemoryBillingStore();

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

function readBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1]! : null;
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
  const authMode: "live" | "dev" =
    env.AUTH_MODE === "live" || env.AUTH_MODE === "production" ? "live" : "dev";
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

async function resolveBillingStore(
  env: WorkerEnv,
  authMode: "live" | "dev",
): Promise<BillingDeviceStore> {
  if (!env.DB) {
    if (authMode === "live") {
      throw new Error("D1 binding DB is required when AUTH_MODE=live.");
    }
    return devFallbackBillingStore;
  }

  if (authMode === "dev") {
    try {
      await env.DB.prepare("SELECT 1 FROM subscriptions LIMIT 1").first();
      return createD1BillingStore(env.DB);
    } catch {
      // Unmigrated local dev D1 database: fall back gracefully to in-memory store.
      return devFallbackBillingStore;
    }
  }

  return createD1BillingStore(env.DB);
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

function generateUserCode(rng: RngPort): string {
  const hex = rng.randomTokenHex(8);
  const bytes = Uint8Array.from(hex.match(/../g)!, (part) => Number.parseInt(part, 16));
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += USER_CODE_ALPHABET[bytes[i]! % USER_CODE_ALPHABET.length]!;
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function normalizeUserCode(input: string): string | null {
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 8) return null;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
}

interface AuthenticatedActor {
  readonly kind: "session" | "device";
  readonly accountId: string;
  readonly user: UserRecord | null;
  readonly device: DeviceRecord | null;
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
      const documentPath = musicDocument(pathname);
      if (!documentPath) return new Response("Not found", { status: 404 });
      if (!env.ASSETS) return new Response("Music assets unavailable", { status: 503 });
      const transfer = documentPath === "/music/transfer/";
      const page = await env.ASSETS.fetch(new URL(documentPath, url.origin));
      const headers = new Headers(page.headers);
      headers.set("cache-control", transfer ? "no-cache, no-transform" : "no-cache");
      if (transfer) {
        // A history file is verified and saved on this device, even on a CDN that injects analytics.
        headers.set("content-security-policy", "script-src 'self'; connect-src 'none'; form-action 'none'");
      }
      // The front door, its guide and the skill are indexed; a score is somebody's link, not a page of the site.
      const route = pathname.replace(/\/$/, "");
      if (route !== "/music" && route !== "/music/docs" && documentPath !== "/music/skill.md") headers.set("x-robots-tag", "noindex");
      if (documentPath === "/music/skill.md") {
        headers.set("content-type", "text/markdown; charset=utf-8");
        headers.set("access-control-allow-origin", "*");
      }
      return new Response(method === "HEAD" ? null : page.body, { status: page.status, headers });
    }

    // 1. Health Check & Production-Only Analytics Config
    if (pathname === "/api/health" && method === "GET") {
      const authMode = resolveRuntimeConfig(env, url).authMode;
      const emailBindingReady = typeof env.SEND_EMAIL?.send === "function";
      const healthy = authMode === "dev" || emailBindingReady;
      return jsonResponse({
        status: healthy ? "ok" : "degraded",
        service: "vaportown",
        timestamp: new Date().toISOString(),
        commitSha: env.COMMIT_SHA ?? "dev",
        auth: { mode: authMode, emailBindingReady },
      }, healthy ? 200 : 503);
    }

    // Forecast for the visitor's coarse grid cell, for the home page's seascape.
    if (pathname === "/api/weather") {
      const edgeCache = (globalThis as { caches?: { default?: WeatherCacheLike } }).caches?.default;
      return handleWeatherRequest(request, {
        fetch: env.__weatherFetch ?? ((input, init) => fetch(input, init)),
        cache: env.__weatherCache ?? (typeof edgeCache?.match === "function" ? edgeCache : undefined),
        now: () => env.__clock?.nowMs() ?? Date.now(),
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
      const body =
        renderLlmsTxt(DOC_NAV_ITEMS, siteForOrigin) +
        "\n" +
        blogLlmsSection(siteForOrigin.url) +
        "\n" +
        musicLlmsSection(siteForOrigin.url);
      return new Response(body, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=300",
        },
      });
    }

    if (pathname === "/sitemap.xml" && method === "GET") {
      return new Response(
        renderSitemapXml(DOC_NAV_ITEMS, siteForOrigin, [
          "/",
          "/pricing",
          "/harness",
          "/app",
          "/studio",
          "/forum",
          "/music",
          "/music/docs",
          "/music/skill.md",
          "/browser",
          "/compare",
          "/download",
          "/buildlog",
          ...blogSitemapPaths(),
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

    if (
      (pathname === "/blog/rss.xml" ||
        (pathname.startsWith("/blog/") && pathname.endsWith(".md"))) &&
      (method === "GET" || method === "HEAD")
    ) {
      if (pathname.endsWith(".md")) {
        const slug = pathname.slice("/blog/".length, -".md".length);
        if (!BLOG_NAV_ITEMS.some((item) => item.slug === slug)) {
          return new Response("Not Found\n", {
            status: 404,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }
      }
      if (!env.ASSETS) {
        return new Response("Blog assets unavailable\n", { status: 503 });
      }
      const assetRes = await env.ASSETS.fetch(new URL(pathname, url.origin));
      if (!assetRes.ok) {
        return new Response("Not Found\n", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      const headers = new Headers(assetRes.headers);
      headers.set(
        "content-type",
        pathname.endsWith(".xml")
          ? "application/rss+xml; charset=utf-8"
          : "text/markdown; charset=utf-8",
      );
      headers.set("cache-control", "public, max-age=300");
      headers.set("access-control-allow-origin", "*");
      return new Response(method === "HEAD" ? null : assetRes.body, {
        status: 200,
        headers,
      });
    }

    if (pathname.startsWith("/docs/") && pathname.endsWith(".md") && (method === "GET" || method === "HEAD")) {
      const slug = pathname.slice("/docs/".length, -".md".length);
      if (!DOC_NAV_ITEMS.some((item) => item.slug === slug)) {
        return new Response("Not Found\n", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      if (!env.ASSETS) {
        return new Response("Docs assets unavailable\n", { status: 503 });
      }
      const assetRes = await env.ASSETS.fetch(new URL(pathname, url.origin));
      if (!assetRes.ok) {
        return new Response("Not Found\n", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      let body: BodyInit | null = method === "HEAD" ? null : assetRes.body;
      if (method === "GET" && siteForOrigin.url !== SITE_META.url) {
        body = (await assetRes.text()).replaceAll(SITE_META.url, siteForOrigin.url);
      }
      return new Response(body, {
        status: 200,
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "cache-control": "public, max-age=300",
          "access-control-allow-origin": "*",
        },
      });
    }

    // Shared runtime services for /api/* routes
    const createApiContext = async () => {
      const config = resolveRuntimeConfig(env, url);
      const authStore = await resolveAuthStore(env, config.authMode);
      const billingStore = await resolveBillingStore(env, config.authMode);
      const cryptoAdapter = createWebCryptoAdapter();
      const rng = env.__rng ?? createWebRng();
      const clock = env.__clock ?? createSystemClock();
      const authService = createAuthService({
        store: authStore,
        email: createCloudflareEmailAdapter(env.SEND_EMAIL, config.authMode),
        clock,
        rng,
        crypto: cryptoAdapter,
        config,
      });

      const getSessionUser = async (): Promise<UserRecord | null> => {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (!sessionId) return null;
        const result = await authService.getSessionUser(sessionId);
        return result.ok ? result.value.user : null;
      };

      const getBearerDevice = async (touch = true): Promise<DeviceRecord | null> => {
        const token = readBearerToken(request);
        if (!token) return null;
        const hash = await cryptoAdapter.sha256Hex(token);
        const device = await billingStore.getDeviceByTokenHash(hash);
        if (device && touch) {
          await billingStore.touchDeviceLastSeen(device.id, clock.nowMs());
        }
        return device;
      };

      const authenticateAny = async (): Promise<AuthenticatedActor | null> => {
        const bearerDevice = await getBearerDevice();
        if (bearerDevice) {
          const user = await authStore.getUserById(bearerDevice.accountId);
          return {
            kind: "device",
            accountId: bearerDevice.accountId,
            user,
            device: bearerDevice,
          };
        }
        const sessionUser = await getSessionUser();
        if (sessionUser) {
          return {
            kind: "session",
            accountId: sessionUser.id,
            user: sessionUser,
            device: null,
          };
        }
        return null;
      };

      return {
        config,
        authStore,
        billingStore,
        cryptoAdapter,
        rng,
        clock,
        authService,
        getSessionUser,
        getBearerDevice,
        authenticateAny,
      };
    };

    const revalidateRelay = async (accountId: string): Promise<void> => {
      if (!env.USER_POOL_DO) return;
      const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(accountId));
      await stub.fetch(new Request("https://relay.internal/internal/revalidate", {
        method: "POST", headers: { "x-vapor-account-id": accountId },
      }));
    };

    // 3. Auth API Routes
    if (pathname.startsWith("/api/auth/")) {
      const { config, authStore: store, authService } = await createApiContext();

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

    // 4. Stripe Billing API Routes
    if (pathname.startsWith("/api/billing/")) {
      const { config, billingStore, clock, getSessionUser, authenticateAny } =
        await createApiContext();

      if (pathname === "/api/billing/status" && method === "GET") {
        const actor = await authenticateAny();
        if (!actor) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Authentication required." } },
            401,
          );
        }

        const sub = await billingStore.getSubscriptionByAccountId(actor.accountId);
        const status = sub?.status ?? "inactive";
        const plan = sub?.plan ?? "free";
        const configured = Boolean(
          env.STRIPE_SECRET_KEY?.trim() && env.STRIPE_PRICE_ID?.trim(),
        );

        return jsonResponse({
          plan,
          status,
          active: plan === "pro" && isSubscriptionActive(status),
          currentPeriodEndMs: sub?.currentPeriodEndMs ?? null,
          cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
          priceMonthlyUsd: 10,
          configured,
        });
      }

      if (pathname === "/api/billing/checkout" && method === "POST") {
        const user = await getSessionUser();
        if (!user) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to subscribe." } },
            401,
          );
        }

        const secretKey = env.STRIPE_SECRET_KEY?.trim();
        const priceId = env.STRIPE_PRICE_ID?.trim();
        if (!secretKey || !priceId) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "BILLING_NOT_CONFIGURED",
                message: "Stripe billing is not configured on this environment.",
              },
            },
            503,
          );
        }

        if (!env.USER_POOL_DO) return jsonResponse({ ok: false, error: { code: "RELAY_UNAVAILABLE" } }, 503);
        const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(user.id));
        return stub.fetch(new Request("https://relay.internal/internal/checkout", {
          method: "POST", headers: { "content-type": "application/json", "x-vapor-account-id": user.id },
          body: JSON.stringify({ email: user.email }),
        }));
      }

      if (pathname === "/api/billing/portal" && method === "POST") {
        const user = await getSessionUser();
        if (!user) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to manage billing." } },
            401,
          );
        }

        const secretKey = env.STRIPE_SECRET_KEY?.trim();
        if (!secretKey) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "BILLING_NOT_CONFIGURED",
                message: "Stripe billing is not configured on this environment.",
              },
            },
            503,
          );
        }

        const sub = await billingStore.getSubscriptionByAccountId(user.id);
        if (!sub?.stripeCustomerId) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "NO_BILLING_ACCOUNT",
                message: "No Stripe billing profile exists for this account yet.",
              },
            },
            400,
          );
        }

        const portalRes = await createStripePortalSession({
          secretKey,
          customerId: sub.stripeCustomerId,
          appOrigin: config.appOrigin,
          portalConfigId: env.STRIPE_PORTAL_CONFIG_ID,
          fetchImpl: env.__fetchImpl,
        });
        if (!portalRes.ok) {
          return jsonResponse(
            { ok: false, error: { code: "STRIPE_ERROR", message: portalRes.error.message } },
            502,
          );
        }

        return jsonResponse({ ok: true, url: portalRes.url });
      }

      if (pathname === "/api/billing/webhook" && method === "POST") {
        const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim();
        if (!webhookSecret) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "WEBHOOK_NOT_CONFIGURED",
                message: "Stripe webhook secret is not configured.",
              },
            },
            503,
          );
        }

        const rawBody = await request.text();
        const sigHeader = request.headers.get("stripe-signature");
        const valid = await verifyStripeWebhookSignature(
          rawBody,
          sigHeader,
          webhookSecret,
          Math.floor(clock.nowMs() / 1000),
        );
        if (!valid) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_SIGNATURE", message: "Invalid Stripe signature." } },
            400,
          );
        }

        let event: StripeWebhookEvent;
        try {
          event = JSON.parse(rawBody) as StripeWebhookEvent;
        } catch {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_JSON", message: "Malformed webhook JSON." } },
            400,
          );
        }

        if (!event || typeof event.id !== "string" || typeof event.type !== "string" ||
            !Number.isSafeInteger(event.created) || event.created <= 0) {
          return jsonResponse({ ok: false, error: { code: "INVALID_EVENT", message: "Invalid Stripe event." } }, 400);
        }
        if (!env.STRIPE_SECRET_KEY?.trim() || !env.STRIPE_PRICE_ID?.trim()) {
          return jsonResponse({ ok: false, error: { code: "BILLING_NOT_CONFIGURED" } }, 503);
        }
        const accountId = await getStripeEventAccountId(event, billingStore);
        if (!accountId) return jsonResponse({ ok: true, received: true, handled: false });
        if (!env.USER_POOL_DO) return jsonResponse({ ok: false, error: { code: "RELAY_UNAVAILABLE" } }, 503);
        const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(accountId));
        return stub.fetch(new Request("https://relay.internal/internal/reconcile", {
          method: "POST", headers: { "content-type": "application/json", "x-vapor-account-id": accountId },
          body: JSON.stringify(event),
        }));
      }

      return jsonResponse(
        { ok: false, error: { code: "NOT_FOUND", message: "Unknown billing endpoint." } },
        404,
      );
    }

    // 5. Device Auth & Device Management Routes
    if (pathname.startsWith("/api/device/") || pathname === "/api/devices" || pathname.startsWith("/api/devices/")) {
      const {
        config,
        authStore,
        billingStore,
        cryptoAdapter,
        rng,
        clock,
        getSessionUser,
        getBearerDevice,
        authenticateAny,
      } = await createApiContext();

      if (pathname === "/api/device/start" && method === "POST") {
        const body = await parseJsonObject(request);
        const deviceName =
          typeof body?.["deviceName"] === "string" ? body["deviceName"].trim() : "";
        const kind =
          typeof body?.["kind"] === "string" ? body["kind"].trim().toLowerCase() : "";
        const hostId =
          typeof body?.["hostId"] === "string" && body["hostId"].trim().length > 0
            ? body["hostId"].trim().slice(0, 128)
            : null;

        if (!deviceName || deviceName.length > 120) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_DEVICE_NAME", message: "deviceName is required (1-120 chars)." } },
            400,
          );
        }
        if (!kind || kind.length > 32) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_DEVICE_KIND", message: "kind is required (e.g. mac, ios, cli)." } },
            400,
          );
        }

        const nowMs = clock.nowMs();
        const expiresAtMs = nowMs + DEVICE_CODE_TTL_MS;
        const deviceCode = rng.randomTokenHex(32);
        const deviceCodeHash = await cryptoAdapter.sha256Hex(deviceCode);
        const userCode = generateUserCode(rng);

        await billingStore.insertDeviceAuthCode({
          deviceCodeHash,
          userCode,
          deviceName,
          deviceKind: kind,
          hostId,
          accountId: null,
          status: "pending",
          createdAtMs: nowMs,
          expiresAtMs,
        });

        const origin = config.appOrigin.replace(/\/+$/, "");
        return jsonResponse({
          ok: true,
          deviceCode,
          userCode,
          verificationUrl: `${origin}/device?code=${encodeURIComponent(userCode)}`,
          expiresAtMs,
          intervalSecs: 3,
        });
      }

      if (pathname === "/api/device/approve" && method === "POST") {
        const user = await getSessionUser();
        if (!user) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to approve a device." } },
            401,
          );
        }

        const body = await parseJsonObject(request);
        const rawCode =
          typeof body?.["userCode"] === "string" ? body["userCode"] : "";
        const normalized = normalizeUserCode(rawCode);
        if (!normalized) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_USER_CODE", message: "Enter a valid 8-character code (XXXX-XXXX)." } },
            400,
          );
        }

        const result = await billingStore.approveDeviceAuthCode(
          normalized,
          user.id,
          clock.nowMs(),
        );
        if (!result.ok) {
          const status =
            result.reason === "NOT_FOUND"
              ? 404
              : result.reason === "EXPIRED"
                ? 410
                : 409;
          return jsonResponse(
            { ok: false, error: { code: result.reason, message: `Device code is ${result.reason.toLowerCase()}.` } },
            status,
          );
        }

        return jsonResponse({
          ok: true,
          device: {
            name: result.record.deviceName,
            kind: result.record.deviceKind,
            hostId: result.record.hostId,
          },
        });
      }

      if (pathname === "/api/device/poll" && method === "POST") {
        const body = await parseJsonObject(request);
        const deviceCode =
          typeof body?.["deviceCode"] === "string" ? body["deviceCode"].trim() : "";
        if (!deviceCode) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_DEVICE_CODE", message: "deviceCode is required." } },
            400,
          );
        }

        const nowMs = clock.nowMs();
        const hash = await cryptoAdapter.sha256Hex(deviceCode);
        const token = `vpt_${rng.randomTokenHex(32)}`;
        const tokenHash = await cryptoAdapter.sha256Hex(token);
        const consumed = await billingStore.redeemDeviceAuthCode(hash, rng.randomId("dev"), tokenHash, nowMs);

        if (!consumed.ok) {
          if (consumed.reason === "PENDING") {
            return jsonResponse({ ok: true, status: "pending" });
          }
          const status =
            consumed.reason === "NOT_FOUND"
              ? 404
              : 410;
          return jsonResponse(
            { ok: false, error: { code: consumed.reason, message: `Device code is ${consumed.reason.toLowerCase()}.` } },
            status,
          );
        }

        const deviceRecord = consumed.device;
        const accountId = deviceRecord.accountId;

        const [user, sub] = await Promise.all([
          authStore.getUserById(accountId),
          billingStore.getSubscriptionByAccountId(accountId),
        ]);
        const subStatus = sub?.status ?? "inactive";
        const subPlan = sub?.plan ?? "free";

        return jsonResponse({
          ok: true,
          status: "approved",
          token,
          device: {
            id: deviceRecord.id,
            name: deviceRecord.name,
            kind: deviceRecord.kind,
            hostId: deviceRecord.hostId,
          },
          user: {
            id: accountId,
            email: user?.email ?? "",
          },
          subscription: {
            active: subPlan === "pro" && isSubscriptionActive(subStatus),
            plan: subPlan,
            status: subStatus,
          },
        });
      }

      if (pathname === "/api/devices" && method === "GET") {
        const actor = await authenticateAny();
        if (!actor) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Authentication required." } },
            401,
          );
        }

        const list = await billingStore.listActiveDevicesByAccount(actor.accountId);
        return jsonResponse({
          ok: true,
          devices: list.map(toPublicDeviceView),
        });
      }

      if (pathname === "/api/devices/push-token" && method === "POST") {
        const device = await getBearerDevice();
        if (!device) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Valid device Bearer token required." } },
            401,
          );
        }

        const body = await parseJsonObject(request);
        const apnsToken =
          typeof body?.["apnsToken"] === "string" ? body["apnsToken"].trim() : "";
        const rawEnv =
          typeof body?.["environment"] === "string"
            ? body["environment"].trim().toLowerCase()
            : "production";

        if (!APNS_TOKEN_RE.test(apnsToken)) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_APNS_TOKEN", message: "apnsToken must be a valid hex string." } },
            400,
          );
        }
        if (rawEnv !== "production" && rawEnv !== "sandbox") {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_ENVIRONMENT", message: "environment must be 'production' or 'sandbox'." } },
            400,
          );
        }

        await billingStore.updateDevicePushToken(
          device.id,
          device.accountId,
          apnsToken.toLowerCase(),
          rawEnv,
          clock.nowMs(),
        );

        return jsonResponse({
          ok: true,
          deviceId: device.id,
          environment: rawEnv,
        });
      }

      if (pathname === "/api/device/current" && method === "GET") {
        const device = await getBearerDevice();
        if (!device) return jsonResponse({ ok: false, error: { code: "UNAUTHORIZED" } }, 401);
        const user = await authStore.getUserById(device.accountId);
        return jsonResponse({ ok: true, device: toPublicDeviceView(device), user: { id: device.accountId, email: user?.email ?? "" } });
      }

      if (pathname === "/api/device/current" && method === "DELETE") {
        const device = await getBearerDevice();
        if (!device) return jsonResponse({ ok: false, error: { code: "UNAUTHORIZED" } }, 401);
        await billingStore.revokeDevice(device.id, device.accountId, clock.nowMs());
        await revalidateRelay(device.accountId);
        return jsonResponse({ ok: true, id: device.id });
      }

      const deleteDeviceMatch = pathname.match(/^\/api\/devices\/([^/]+)$/);
      if (deleteDeviceMatch && method === "DELETE") {
        const actor = await authenticateAny();
        if (!actor) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Authentication required." } },
            401,
          );
        }

        const deviceId = decodeURIComponent(deleteDeviceMatch[1]!);
        const revoked = await billingStore.revokeDevice(
          deviceId,
          actor.accountId,
          clock.nowMs(),
        );
        if (!revoked) {
          return jsonResponse(
            { ok: false, error: { code: "DEVICE_NOT_FOUND", message: "Device not found." } },
            404,
          );
        }

        await revalidateRelay(actor.accountId);
        return jsonResponse({ ok: true, id: deviceId });
      }

      return jsonResponse(
        { ok: false, error: { code: "NOT_FOUND", message: "Unknown device endpoint." } },
        404,
      );
    }

    // 6. Cloud Relay API & WebSocket Routes (Durable Object: UserPoolDO)
    if (pathname.startsWith("/api/relay/")) {
      const { config, billingStore, getBearerDevice } = await createApiContext();
      const syncRoute = pathname.startsWith("/api/relay/v1/sync/") || pathname.startsWith("/api/relay/v1/blobs/");
      const device = await getBearerDevice(!syncRoute);
      if (!device) {
        return jsonResponse(
          { ok: false, error: { code: "UNAUTHORIZED", message: "Valid device Bearer token required." } },
          401,
        );
      }

      if (pathname === "/api/relay/agent/ws") {
        const hostId = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
        if (!["mac", "host", "linux", "cli"].includes(device.kind) || !device.hostId || hostId !== device.hostId) {
          return jsonResponse({ ok: false, error: { code: "HOST_IDENTITY_MISMATCH", message: "This device is not authorized for that host." } }, 403);
        }
      }

      if (!syncRoute) {
        const sub = await billingStore.getSubscriptionByAccountId(device.accountId);
        const isProActive = sub?.plan === "pro" && isSubscriptionActive(sub?.status);
        const devBypass =
          config.authMode === "dev" &&
          env.RELAY_REQUIRE_SUBSCRIPTION !== "true" &&
          !env.STRIPE_SECRET_KEY?.trim();

        if (!isProActive && !devBypass) {
          const origin = config.appOrigin.replace(/\/+$/, "");
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "SUBSCRIPTION_REQUIRED",
                message: "Vapor Pro ($10/mo) is required for Cloud Relay.",
                upgradeUrl: `${origin}/pricing`,
              },
            },
            402,
          );
        }
      }

      if (!env.USER_POOL_DO) {
        return jsonResponse(
          {
            ok: false,
            error: {
              code: "RELAY_UNAVAILABLE",
              message: "Cloud Relay Durable Object binding is not configured.",
            },
          },
          503,
        );
      }

      const doId = env.USER_POOL_DO.idFromName(device.accountId);
      const stub = env.USER_POOL_DO.get(doId);
      const forwardHeaders = new Headers(request.headers);
      forwardHeaders.set("x-vapor-account-id", device.accountId);
      forwardHeaders.set("x-vapor-device-id", device.id);
      forwardHeaders.set("x-vapor-host-id", device.hostId ?? "");
      forwardHeaders.delete("authorization");

      const forwarded = new Request(request, { headers: forwardHeaders });
      return stub.fetch(forwarded);
    }

    // 7. Static Assets + SPA Fallback
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
