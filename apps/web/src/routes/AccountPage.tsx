import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Guides } from "../components/Guides";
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

interface PublicDevice {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly hostId: string | null;
  readonly hasPushToken: boolean;
  readonly apnsEnvironment: string | null;
  readonly lastSeenAtMs: number;
  readonly createdAtMs: number;
}

interface MagicLinkResponse {
  readonly ok: boolean;
  readonly message?: string;
  readonly error?: { readonly message: string };
  readonly devPreview?: {
    readonly token: string;
    readonly verifyUrl: string;
  };
}

function formatTimestamp(ms: number): string {
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return String(ms);
  }
}

export function AccountPage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [devices, setDevices] = useState<readonly PublicDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState("");
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutSuccess, setCheckoutSuccess] = useState(false);

  async function refreshAll() {
    setLoading(true);
    try {
      const sRes = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (!sRes.ok) {
        setSession(null);
        setBilling(null);
        setDevices([]);
        return;
      }
      const sData = (await sRes.json()) as SessionResponse;
      setSession(sData);

      if (!sData.authenticated) {
        setBilling(null);
        setDevices([]);
        return;
      }

      const [bRes, dRes] = await Promise.all([
        fetch("/api/billing/status", { credentials: "same-origin" }),
        fetch("/api/devices", { credentials: "same-origin" }),
      ]);

      if (bRes.ok) {
        setBilling((await bRes.json()) as BillingStatusResponse);
      }
      if (dRes.ok) {
        const dData = (await dRes.json()) as { devices?: PublicDevice[] };
        setDevices(dData.devices ?? []);
      }
    } catch {
      setErrorMsg("Unable to load account details.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("checkout") === "success") {
      setCheckoutSuccess(true);
    }
    void refreshAll();
  }, []);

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
        setStatusMsg(data.message ?? "Sign-in link sent.");
        rememberAuthReturn("/account");
        setDevPreview(data.devPreview);
      }
    } catch {
      setErrorMsg("Network error while requesting sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyToken(token: string) {
    setBusy(true);
    setErrorMsg(null);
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
        setErrorMsg(data.error?.message ?? "Verification failed.");
      } else {
        setDevPreview(undefined);
        consumeAuthReturn();
        setStatusMsg("Signed in.");
        await refreshAll();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleBillingAction(endpoint: "/api/billing/portal" | "/api/billing/checkout") {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        error?: { message?: string };
      };
      if (!res.ok || !data.ok || !data.url) {
        setErrorMsg(data.error?.message ?? "Billing redirect failed.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setErrorMsg("Network error while contacting billing service.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeDevice(deviceId: string) {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: { message?: string } };
        setErrorMsg(data.error?.message ?? "Failed to revoke device.");
      } else {
        setStatusMsg("Device revoked.");
        await refreshAll();
      }
    } catch {
      setErrorMsg("Network error while revoking device.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });
      setStatusMsg("Signed out.");
      await refreshAll();
    } finally {
      setBusy(false);
    }
  }

  const subBadge = billing?.active
    ? "VAPOR PRO · ACTIVE"
    : billing?.status === "past_due"
      ? "PAST DUE"
      : "FREE · INACTIVE";

  return (
    <section className="panel t-dark">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <strong>ACCOUNT // VAPOR PRO &amp; DEVICES</strong>
          </span>
          <span>
            STATUS: {session?.authenticated ? subBadge : "SIGNED OUT"}
          </span>
        </div>

        <div className="section-head" style={{ marginBottom: 20 }}>
          <h1 className="section-title">Account &amp; Cloud Relay</h1>
          <p className="section-lead">
            Manage your Vapor Pro subscription, connected Macs, and Vapor iOS
            devices.
          </p>
        </div>

        {checkoutSuccess && (
          <div className="status-banner status-banner-icon status-ok" style={{ marginBottom: 18 }}>
            <NerdGlyph name="pass" />
            <span>
              Welcome to Vapor Pro.{" "}
              {billing?.active ? "Your Cloud Relay is active." : "Your subscription is activating."}{" "}
              Pair a Mac with <code>vapor login</code> below.
            </span>
          </div>
        )}

        {statusMsg && (
          <div className="status-banner status-ok" style={{ marginBottom: 16 }}>
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="status-banner status-err" style={{ marginBottom: 16 }}>
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="status-banner">Loading account state...</div>
        ) : !session?.authenticated ? (
          <div className="auth-grid">
            <div className="auth-col-6">
              <form
                onSubmit={handleRequestMagicLink}
                className="field"
                style={{ gap: 14 }}
              >
                <div className="field">
                  <label htmlFor="account-email">Sign in with Email</label>
                  <input
                    id="account-email"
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
                  <span>Send Magic Link</span>
                  <NerdGlyph name="arrowRight" />
                </button>
              </form>

              {devPreview && (
                <div className="dev-preview-box" style={{ marginTop: 16 }}>
                  <div>
                    <strong>DEV MODE</strong> — Click to verify sign-in link:
                  </div>
                  <div className="cta-row" style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={busy}
                      onClick={() => void handleVerifyToken(devPreview.token)}
                    >
                      <NerdGlyph name="check" />
                      <span>Verify &amp; Sign In</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="auth-grid">
            <div className="auth-col-12">
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>SUBSCRIPTION</strong>
                </span>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void handleLogout()}
                  disabled={busy}
                >
                  <span>Sign Out</span>
                </button>
              </div>

              <div className="kv-grid" style={{ marginBottom: 16 }}>
                <div className="kv-item">
                  <div className="kv-key">Email</div>
                  <div className="kv-val">{session.user?.email}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Plan</div>
                  <div className="kv-val">{subBadge}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Renewal / Period End</div>
                  <div className="kv-val">
                    {billing?.currentPeriodEndMs
                      ? `${formatTimestamp(billing.currentPeriodEndMs)}${billing.cancelAtPeriodEnd ? " (canceling)" : ""}`
                      : "—"}
                  </div>
                </div>
              </div>

              <div className="cta-row">
                {billing?.active || billing?.status === "past_due" ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void handleBillingAction("/api/billing/portal")}
                  >
                    <span>Manage Billing</span>
                    <NerdGlyph name="external" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() =>
                      void handleBillingAction("/api/billing/checkout")
                    }
                  >
                    <span>Upgrade to Vapor Pro ($10/mo)</span>
                    <NerdGlyph name="arrowRight" />
                  </button>
                )}
                <Link to="/device" className="btn">
                  <span>Pair a Device</span>
                </Link>
              </div>
            </div>

            <div className="auth-col-6 top-rule" style={{ paddingTop: 18 }}>
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>CONNECTED DEVICES ({devices.length})</strong>
                </span>
              </div>

              {devices.length === 0 ? (
                <div className="status-banner status-banner-icon">
                  <NerdGlyph name="info" className="glyph-accent" />
                  <span>No paired Macs or iOS devices yet.</span>
                </div>
              ) : (
                <div style={{ display: "grid", gap: 10 }}>
                  {devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="kv-item"
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 12,
                      }}
                    >
                      <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                        <div className="kv-val" style={{ fontWeight: 700 }}>
                          {dev.name}{" "}
                          <span
                            style={{
                              fontSize: "0.75rem",
                              textTransform: "uppercase",
                              opacity: 0.72,
                              whiteSpace: "nowrap",
                            }}
                          >
                            [{dev.kind}]
                          </span>
                        </div>
                        <div className="kv-key">
                          Last seen: {formatTimestamp(dev.lastSeenAtMs)}
                          {dev.hasPushToken
                            ? " · Notifications on"
                            : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => void handleRevokeDevice(dev.id)}
                      >
                        <NerdGlyph name="close" />
                        <span>Revoke</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="auth-col-6 top-rule" style={{ paddingTop: 18 }}>
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <strong>PAIRING INSTRUCTIONS</strong>
                </span>
              </div>
              <div style={{ display: "grid", gap: 14 }}>
                <div className="kv-item">
                  <div className="kv-key">1. Pair your Mac (CLI / vapord)</div>
                  <div className="kv-val" style={{ marginTop: 6 }}>
                    <code>vapor login</code>
                  </div>
                  <div className="kv-key" style={{ marginTop: 6 }}>
                    Prints a short pairing code and opens{" "}
                    <code>vapor.town/device</code> to approve.
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">2. Pair Vapor iOS</div>
                  <div className="kv-key" style={{ marginTop: 6 }}>
                    Open Vapor on your iPhone, tap{" "}
                    <strong>Sign in with Vapor Cloud</strong>, and approve the
                    code on{" "}
                    <Link to="/device" style={{ textDecoration: "underline" }}>
                      /device
                    </Link>
                    . Allow notifications to receive instant rate-limit and task
                    alerts.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
