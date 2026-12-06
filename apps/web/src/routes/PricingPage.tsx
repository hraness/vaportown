import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "../components/NerdGlyph";

interface SessionResponse {
  readonly authenticated: boolean;
  readonly authMode: "live" | "dev";
  readonly user: { readonly id: string; readonly email: string } | null;
}

interface BillingStatusResponse {
  readonly plan: string;
  readonly status: string;
  readonly active: boolean;
  readonly currentPeriodEndMs: number | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly priceMonthlyUsd: number;
  readonly configured: boolean;
}

interface MagicLinkResponse {
  readonly ok: boolean;
  readonly message?: string;
  readonly error?: { readonly code: string; readonly message: string };
  readonly devPreview?: {
    readonly token: string;
    readonly verifyUrl: string;
    readonly expiresAtMs: number;
  };
}

const FREE_FEATURES = [
  "Unlimited local Claude Code, Codex, and Antigravity subscriptions",
  "In-place account rotation at 5-hour and weekly limits",
  "Automatic Codex reset claiming and one-click Claude reset helper",
  "Vapor for Mac (⌘⇧V menu bar + ⌘O session window) and cross-platform CLI",
  "Vapor Browser with 18 CLI/MCP commands, workflow teaching, and desktop mode",
  "Hot-reloaded lifecycle hooks and routing plugins in ~/.config/vapor/plugins/",
] as const;

const PRO_FEATURES = [
  {
    title: "Multi-machine Cloud Relay",
    detail:
      "Sign in from Vapor for Mac or run vapor login on any Mac or Linux host. Inspect pools, monitor active sessions, and dispatch tasks across machines over outbound HTTPS with zero open ports.",
  },
  {
    title: "Vapor for iOS & push notifications",
    detail:
      "Pair your iPhone with an 8-character code to view blocked sessions across every Mac, check 5-hour and weekly pools, dispatch work away from your desk, and receive push alerts.",
  },
  {
    title: "Managed SQLite-to-D1 sync engine",
    detail:
      "Syncs structured device state and local-first plugin tables across paired Macs, Linux hosts, and iPhone through Cloudflare D1 and your account's Durable Object (powers Vapor Forum, currently in design preview).",
  },
  {
    title: "Vendor credentials stay on your machines",
    detail:
      "Claude Code, Codex, and Antigravity credentials remain in their native local directories and Keychain entries. Cloud Relay carries only task prompts, project names, account labels, and usage readings.",
  },
] as const;

export function PricingPage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [showSignIn, setShowSignIn] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [canceledNotice, setCanceledNotice] = useState(false);

  async function loadState(): Promise<{
    authenticated: boolean;
    billing: BillingStatusResponse | null;
  }> {
    try {
      const sRes = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (!sRes.ok) return { authenticated: false, billing: null };
      const sData = (await sRes.json()) as SessionResponse;
      setSession(sData);

      if (sData.authenticated) {
        const bRes = await fetch("/api/billing/status", {
          credentials: "same-origin",
        });
        if (bRes.ok) {
          const bData = (await bRes.json()) as BillingStatusResponse;
          setBilling(bData);
          return { authenticated: true, billing: bData };
        }
      } else {
        setBilling(null);
      }
      return { authenticated: sData.authenticated, billing: null };
    } catch {
      return { authenticated: false, billing: null };
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "canceled") {
      setCanceledNotice(true);
    }
    const token = params.get("token");
    if (token) {
      void verifyAndCheckout(token);
      window.history.replaceState({}, "", "/pricing");
    } else {
      void loadState().then((state) => {
        if (params.get("checkout") === "resume" && state.authenticated && !state.billing?.active) void startCheckout();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startCheckout() {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.url) {
        setErrorMsg(
          data.error?.message ?? "Unable to start Stripe Checkout right now.",
        );
        return;
      }
      window.location.assign(data.url);
    } catch {
      setErrorMsg("Network error while creating checkout session.");
    } finally {
      setBusy(false);
    }
  }

  async function handlePrimaryCta() {
    if (!session?.authenticated) {
      setShowSignIn(true);
      setErrorMsg(null);
      return;
    }
    await startCheckout();
  }

  async function handleRequestMagicLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setDevPreview(undefined);
    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as MagicLinkResponse;
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error?.message ?? "Could not send sign-in link.");
      } else {
        setStatusMsg(
          data.message ??
            "Check your inbox for a sign-in link. Once verified, you will continue directly to Stripe Checkout.",
        );
        rememberAuthReturn("/pricing?checkout=resume");
        setDevPreview(data.devPreview);
      }
    } catch {
      setErrorMsg("Network error while sending sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyAndCheckout(token: string) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error?.message ?? "Sign-in link could not be verified.");
        return;
      }
      setDevPreview(undefined);
      consumeAuthReturn();
      setShowSignIn(false);
      const loaded = await loadState();
      if (loaded.billing?.active) {
        setStatusMsg("You are signed in and Vapor Pro is already active.");
        return;
      }
      await startCheckout();
    } catch {
      setErrorMsg("Network error while verifying sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Plans and pricing</div>

        <div className="section-head" style={{ marginBottom: 24 }}>
          <h1 className="section-title">
            Use Vapor free locally or link hosts for $10/month
          </h1>
          <p className="section-lead">
            The Vapor CLI, Vapor for Mac, and Vapor Browser are free with
            unlimited local subscriptions. Vapor Pro adds Cloud Relay, Vapor for
            iOS, and managed D1 sync across all your machines.
          </p>
        </div>

        {canceledNotice && (
          <div className="status-banner status-banner-icon" style={{ marginBottom: 20 }}>
            <NerdGlyph name="info" className="glyph-accent" />
            <span>Checkout was canceled. No charge was made.</span>
          </div>
        )}

        <div className="auth-grid" style={{ alignItems: "start" }}>
          {/* Free Tier Card */}
          <div
            className="auth-col-6"
            style={{
              border: "1px solid var(--rule)",
              borderRadius: "var(--radius)",
              padding: "28px 28px 24px",
              background: "var(--surface-sub, rgba(0, 0, 0, 0.16))",
            }}
          >
            <div className="meta bottom-rule" style={{ marginBottom: 18 }}>
              <span>
                <strong>Local</strong>
              </span>
              <span style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                $0<span style={{ fontWeight: 400, opacity: 0.72 }}> · local</span>
              </span>
            </div>

            <div className="cta-row">
              <Link to="/download" className="btn">
                <span>Download Vapor</span>
                <NerdGlyph name="arrowRight" />
              </Link>
            </div>

            <p
              style={{
                color: "var(--muted)",
                fontSize: "0.82rem",
                marginTop: 18,
                marginBottom: 0,
              }}
            >
              No Vapor account required. Source available under FSL-1.1-MIT.
            </p>

            <div
              style={{
                display: "grid",
                gap: 12,
                marginTop: 24,
                marginBottom: 0,
              }}
            >
              {FREE_FEATURES.map((feature) => (
                <div
                  key={feature}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "22px 1fr",
                    gap: 10,
                    alignItems: "start",
                  }}
                >
                  <NerdGlyph name="check" className="glyph-accent" />
                  <div style={{ fontSize: "0.9rem" }}>{feature}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Vapor Pro Card */}
          <div
            className="auth-col-6"
            style={{
              border: "1px solid var(--rule)",
              borderRadius: "var(--radius)",
              padding: "28px 28px 24px",
              background: "var(--surface-sub, rgba(0, 0, 0, 0.28))",
            }}
          >
            <div className="meta bottom-rule" style={{ marginBottom: 18 }}>
              <span>
                <strong>Vapor Pro</strong>
              </span>
              <span style={{ fontSize: "1.25rem", fontWeight: 700 }}>
                $10<span style={{ fontWeight: 400, opacity: 0.72 }}>/month</span>
              </span>
            </div>

            {billing?.active ? (
              <div className="cta-row">
                <span className="status-banner status-banner-icon status-ok" style={{ margin: 0 }}>
                  <NerdGlyph name="pass" />
                  <span>
                    Vapor Pro is active on {session?.user?.email}
                  </span>
                </span>
                <Link to="/account" className="btn btn-primary">
                  <span>Manage billing and devices</span>
                  <NerdGlyph name="arrowRight" />
                </Link>
              </div>
            ) : (
              <>
                <div className="cta-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void handlePrimaryCta()}
                  >
                    <span>
                      {busy
                        ? "Preparing checkout…"
                        : "Start Vapor Pro · $10/mo"}
                    </span>
                    <NerdGlyph name="arrowRight" />
                  </button>
                  {session?.authenticated && (
                    <Link to="/account" className="btn">
                      <span>Account ({session.user?.email})</span>
                    </Link>
                  )}
                </div>

                {showSignIn && !session?.authenticated && (
                  <div
                    className="top-rule"
                    style={{ marginTop: 22, paddingTop: 18 }}
                  >
                    <div style={{ fontWeight: 700, marginBottom: 6 }}>
                      Sign in with email to continue to Stripe Checkout
                    </div>
                    <p
                      style={{
                        color: "var(--muted)",
                        fontSize: "0.88rem",
                        marginBottom: 12,
                      }}
                    >
                      Enter your email to receive a single-use sign-in link. No
                      password required.
                    </p>
                    <form
                      onSubmit={handleRequestMagicLink}
                      className="field"
                      style={{ gap: 12 }}
                    >
                      <div className="field">
                        <label htmlFor="pricing-email">Email address</label>
                        <input
                          id="pricing-email"
                          type="email"
                          required
                          className="input"
                          placeholder="you@domain.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                        />
                      </div>
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={busy || !email.trim()}
                      >
                        <span>Send sign-in link</span>
                        <NerdGlyph name="arrowRight" />
                      </button>
                    </form>
                  </div>
                )}
              </>
            )}

            {statusMsg && (
              <div className="status-banner status-ok" style={{ marginTop: 16 }}>
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="status-banner status-err" style={{ marginTop: 16 }}>
                {errorMsg}
              </div>
            )}

            {devPreview && (
              <div className="dev-preview-box" style={{ marginTop: 16 }}>
                <div>
                  <strong>Dev mode:</strong> verify sign-in link inline and
                  continue to checkout:
                </div>
                <div className="cta-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void verifyAndCheckout(devPreview.token)}
                  >
                    <NerdGlyph name="check" />
                    <span>Verify and start checkout</span>
                  </button>
                </div>
              </div>
            )}

            <p
              style={{
                color: "var(--muted)",
                fontSize: "0.82rem",
                marginTop: 18,
                marginBottom: 0,
              }}
            >
              Cancel anytime from your account. Billed monthly via Stripe.
            </p>
            <div
              style={{
                display: "grid",
                gap: 14,
                marginTop: 24,
                marginBottom: 0,
              }}
            >
              {PRO_FEATURES.map((item) => (
                <div
                  key={item.title}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "22px 1fr",
                    gap: 10,
                    alignItems: "start",
                  }}
                >
                  <NerdGlyph name="check" className="glyph-accent" />
                  <div>
                    <div style={{ fontWeight: 700, marginBottom: 2 }}>
                      {item.title}
                    </div>
                    <div style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
                      {item.detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
