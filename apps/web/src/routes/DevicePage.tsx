import { rememberAuthReturn, consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Guides } from "../components/Guides";
import { NerdGlyph } from "../components/NerdGlyph";

interface SessionResponse {
  readonly authenticated: boolean;
  readonly user: { readonly id: string; readonly email: string } | null;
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

export function DevicePage() {
  const [session, setSession] = useState<SessionResponse | null>(null);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [approvedDevice, setApprovedDevice] = useState<{
    readonly name: string;
    readonly kind: string;
  } | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);

  async function refreshSession() {
    try {
      const res = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (res.ok) {
        setSession((await res.json()) as SessionResponse);
      }
    } catch {
      // ignore offline
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialCode = params.get("code");
    if (initialCode) {
      setCode(initialCode.trim().toUpperCase());
    }
    void refreshSession();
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
        rememberAuthReturn(`/device?code=${code}`);
        setDevPreview(data.devPreview);
      }
    } catch {
      setErrorMsg("Network error while sending sign-in link.");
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
        setErrorMsg(data.error?.message ?? "Could not verify sign-in link.");
      } else {
        setDevPreview(undefined);
        consumeAuthReturn();
        setStatusMsg("Signed in. Click Approve Device below.");
        await refreshSession();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/device/approve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ userCode: code }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        device?: { name: string; kind: string };
        error?: { message?: string };
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error?.message ?? "Could not approve device code.");
      } else {
        setApprovedDevice(
          data.device ?? { name: "Your device", kind: "device" },
        );
      }
    } catch {
      setErrorMsg("Network error while approving device.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <strong>DEVICE PAIRING // VAPOR CLOUD RELAY</strong>
          </span>
          <span>
            {session?.authenticated
              ? `SIGNED IN: ${session.user?.email}`
              : "SIGN IN REQUIRED"}
          </span>
        </div>

        <div className="section-head" style={{ marginBottom: 20 }}>
          <h1 className="section-title">Approve Device</h1>
          <p className="section-lead">
            Confirm the 8-character pairing code shown in{" "}
            <code>vapor login</code> or the Vapor iOS app.
          </p>
        </div>

        <div className="auth-grid">
          <div className="auth-col-6">
            {approvedDevice ? (
              <div style={{ display: "grid", gap: 16 }}>
                <div className="status-banner status-banner-icon status-ok">
                  <NerdGlyph name="pass" />
                  <span>
                    Approved <strong>{approvedDevice.name}</strong> (
                    {approvedDevice.kind}). You can return to your Mac or iPhone
                    now.
                  </span>
                </div>
                <div className="cta-row">
                  <Link to="/account" className="btn btn-primary">
                    <span>View Connected Devices</span>
                    <NerdGlyph name="arrowRight" />
                  </Link>
                </div>
              </div>
            ) : !session?.authenticated ? (
              <div style={{ display: "grid", gap: 16 }}>
                {code && (
                  <div className="kv-item">
                    <div className="kv-key">Pending Pairing Code</div>
                    <div
                      className="kv-val"
                      style={{ fontSize: "1.35rem", letterSpacing: "0.12em" }}
                    >
                      {code}
                    </div>
                  </div>
                )}

                <form
                  onSubmit={handleRequestMagicLink}
                  className="field"
                  style={{ gap: 14 }}
                >
                  <div className="field">
                    <label htmlFor="device-email">
                      Sign in first to approve this device
                    </label>
                    <input
                      id="device-email"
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
                  <div className="dev-preview-box">
                    <div>
                      <strong>DEV MODE</strong> — Verify sign-in link inline:
                    </div>
                    <div className="cta-row" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy}
                        onClick={() => void handleVerifyToken(devPreview.token)}
                      >
                        <NerdGlyph name="check" />
                        <span>Verify &amp; Continue</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleApprove}
                className="field"
                style={{ gap: 14 }}
              >
                <div className="field">
                  <label htmlFor="device-code">Pairing Code (XXXX-XXXX)</label>
                  <input
                    id="device-code"
                    type="text"
                    required
                    className="input"
                    placeholder="ABCD-EFGH"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    style={{
                      fontSize: "1.25rem",
                      letterSpacing: "0.12em",
                      textTransform: "uppercase",
                    }}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || code.trim().length < 8}
                >
                  <NerdGlyph name="check" />
                  <span>{busy ? "Approving..." : "Approve Device"}</span>
                </button>
              </form>
            )}

            {statusMsg && (
              <div className="status-banner status-ok" style={{ marginTop: 14 }}>
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="status-banner status-err" style={{ marginTop: 14 }}>
                {errorMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
