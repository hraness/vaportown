/**
 * Lightweight, cookieless, privacy-first PostHog client for vapor.town.
 *
 * Follows Hraness's production-only analytics standard:
 * - Zero third-party runtime dependencies (uses native fetch/sendBeacon to PostHog Capture API).
 * - Only activates when the Worker's `/api/analytics/config` reports `enabled: true`
 *   (production origin + valid `phc_` token).
 * - Respects Do Not Track (`navigator.doNotTrack === "1"`).
 * - Uses an ephemeral per-session random `distinct_id` (no cookies, no email/PII).
 */

interface AnalyticsConfig {
  readonly enabled: boolean;
  readonly token: string | null;
  readonly host: string;
}

export type AnalyticsEventName =
  | "$pageview"
  | "docs_viewed"
  | "docs_markdown_clicked"
  | "auth_magic_link_requested"
  | "auth_passkey_registered"
  | "auth_signed_in";

const SESSION_KEY = "vt_anon_session_id";
let configPromise: Promise<AnalyticsConfig> | null = null;
let lastTrackedPath: string | null = null;

function isDoNotTrackEnabled(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.doNotTrack === "1";
}

function getAnonymousSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const id = `anon_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    window.sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return "anon_ephemeral";
  }
}

async function loadAnalyticsConfig(): Promise<AnalyticsConfig> {
  if (typeof window === "undefined" || isDoNotTrackEnabled()) {
    return { enabled: false, token: null, host: "https://us.i.posthog.com" };
  }
  if (!configPromise) {
    configPromise = fetch("/api/analytics/config", { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return { enabled: false, token: null, host: "https://us.i.posthog.com" };
        const data = (await res.json()) as Partial<AnalyticsConfig>;
        return {
          enabled: data.enabled === true && typeof data.token === "string" && data.token.length > 0,
          token: typeof data.token === "string" ? data.token : null,
          host: typeof data.host === "string" ? data.host : "https://us.i.posthog.com",
        };
      })
      .catch(() => ({ enabled: false, token: null, host: "https://us.i.posthog.com" }));
  }
  return configPromise;
}

export async function trackEvent(
  event: AnalyticsEventName,
  properties: Record<string, string | number | boolean> = {},
): Promise<void> {
  const cfg = await loadAnalyticsConfig();
  if (!cfg.enabled || !cfg.token) return;

  const payload = JSON.stringify({
    api_key: cfg.token,
    event,
    distinct_id: getAnonymousSessionId(),
    properties: {
      $current_url: `${window.location.origin}${window.location.pathname}`,
      $pathname: window.location.pathname,
      $host: window.location.host,
      $lib: "vaportown-web",
      $process_person_profile: false,
      site_id: "vaportown",
      ...properties,
    },
    timestamp: new Date().toISOString(),
  });

  const endpoint = `${cfg.host.replace(/\/+$/, "")}/capture/`;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(endpoint, blob)) return;
    }
    await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Analytics must never interrupt user flows.
  }
}

export function trackPageView(pathname: string): void {
  if (pathname === lastTrackedPath) return;
  lastTrackedPath = pathname;
  void trackEvent("$pageview", { $pathname: pathname });
}
