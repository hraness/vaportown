import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Guides } from "../components/Guides";
import { NerdGlyph } from "../components/NerdGlyph";
import { VaporPlume } from "../components/VaporMark";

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

const VALUE_PROPS = [
  {
    title: "Cloud Relay across your machines",
    detail:
      "Sign in from the Mac app's Settings, or with vapor login on a Mac or Linux machine. A picker in the menu, or the vapor command, then shows the accounts, tasks and projects on any of your machines and sends tasks there. No tunnels or open ports.",
  },
  {
    title: "iPhone companion & push alerts",
    detail:
      "Pair Vapor for iOS with a short device code to inspect tasks across all your Macs, see 5-hour and weekly pools, dispatch work away from your desk, and get push alerts when an agent needs you.",
  },
  {
    title: "Managed SQLite-to-D1 sync for plugins",
    detail:
      "Plugins like Vapor Forum store data locally in SQLite first; Vapor Pro syncs your structured tables across every Mac, Linux host and iPhone via Cloudflare D1 and your account's Durable Object.",
  },
  {
    title: "Provider credentials stay local",
    detail:
      "Your Claude Code and Codex credentials stay on your machines. The relay carries task prompts, project names, account labels and usage numbers, not terminal output or sign-ins.",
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
            "Check your inbox for a sign-in link. Once verified, you will continue straight to Checkout.",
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
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <VaporPlume size={14} />
            <strong>PRICING // VAPOR PRO</strong>
          </span>
          <span>LOCAL CLI &amp; MAC APP: FREE</span>
          <span>CLOUD RELAY: $10/MO</span>
        </div>

        <div className="section-head" style={{ marginBottom: 24 }}>
          <h1 className="section-title">Free on one machine. $10 a month across several.</h1>
          <p className="section-lead">
            The CLI, the Mac app and Vapor Browser are free. Vapor Pro adds
            Cloud Relay, which links your machines so each can see and send
            tasks to the others.
          </p>
        </div>

        {canceledNotice && (
          <div className="status-banner status-banner-icon" style={{ marginBottom: 20 }}>
            <NerdGlyph name="info" className="glyph-accent" />
            <span>Checkout was canceled. No charge was made.</span>
          </div>
        )}

        <div className="auth-grid">
          <div
            className="auth-col-12"
            style={{
              maxWidth: 680,
              border: "1px solid var(--rule)",
              borderRadius: "var(--radius)",
              padding: "28px 28px 24px",
              background: "var(--surface-sub, rgba(0, 0, 0, 0.22))",
            }}
          >
            <div className="meta bottom-rule" style={{ marginBottom: 18 }}>
              <span>
                <strong>VAPOR PRO</strong>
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
                  <span>Manage Billing &amp; Devices</span>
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
                        ? "Preparing Checkout..."
                        : "Start Vapor Pro — $10/mo"}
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
                      We will send a single-use magic link — no password
                      required.
                    </p>
                    <form
                      onSubmit={handleRequestMagicLink}
                      className="field"
                      style={{ gap: 12 }}
                    >
                      <div className="field">
                        <label htmlFor="pricing-email">Email Address</label>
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
                        <span>Send Sign-In Link &amp; Continue</span>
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
                  <strong>DEV MODE</strong> — Verify magic link inline and
                  continue to Checkout:
                </div>
                <div className="cta-row" style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void verifyAndCheckout(devPreview.token)}
                  >
                    <NerdGlyph name="check" />
                    <span>Verify &amp; Start Checkout</span>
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
              {VALUE_PROPS.map((item) => (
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
