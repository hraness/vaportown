import { consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import type { PasskeyRecord, SessionRecord, UserRecord } from "@vaportown/contracts";
import { NerdGlyph } from "../components/NerdGlyph";

interface SessionPayload {
  readonly authenticated: boolean;
  readonly authMode: "live" | "dev";
  readonly user: UserRecord | null;
  readonly session: SessionRecord | null;
  readonly passkeys: readonly PasskeyRecord[];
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

interface GenericAuthResponse {
  readonly ok: boolean;
  readonly error?: { readonly code: string; readonly message: string };
  readonly passkey?: PasskeyRecord;
  readonly session?: SessionRecord;
  readonly user?: UserRecord;
}

export function AuthPage() {
  const [sessionState, setSessionState] = useState<SessionPayload | null>(null);
  const [email, setEmail] = useState("");
  const [magicLinkStatus, setMagicLinkStatus] = useState<string | null>(null);
  const [magicLinkError, setMagicLinkError] = useState<string | null>(null);
  const [devPreview, setDevPreview] =
    useState<MagicLinkResponse["devPreview"]>(undefined);
  const [busy, setBusy] = useState(false);

  const [passkeyLabel, setPasskeyLabel] = useState("MacBook Touch ID");
  const [verifyCredentialId, setVerifyCredentialId] = useState("");
  const [verifyCounter, setVerifyCounter] = useState("1");
  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);

  async function refreshSession() {
    try {
      const res = await fetch("/api/auth/session", { credentials: "same-origin" });
      if (res.ok) {
        const data = (await res.json()) as SessionPayload;
        setSessionState(data);
        const firstPasskey = data.passkeys[0];
        if (firstPasskey && !verifyCredentialId) {
          setVerifyCredentialId(firstPasskey.credentialId);
          setVerifyCounter(String(firstPasskey.counter + 1));
        }
      }
    } catch {
      // Leave state unchanged if offline
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (token) {
      void verifyToken(token);
      window.history.replaceState({}, "", "/auth");
    } else {
      void refreshSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleRequestMagicLink(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMagicLinkStatus(null);
    setMagicLinkError(null);
    setDevPreview(undefined);

    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as MagicLinkResponse;
      if (!res.ok || !data.ok) {
        setMagicLinkError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Request failed.",
        );
      } else {
        setMagicLinkStatus(data.message ?? "Sign-in link sent. Check your inbox.");
        setDevPreview(data.devPreview);
      }
    } catch {
      setMagicLinkError("Network error while requesting sign-in link.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyToken(token: string) {
    setBusy(true);
    setMagicLinkError(null);
    setMagicLinkStatus(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token }),
      });
      const data = (await res.json()) as GenericAuthResponse;
      if (!res.ok || !data.ok) {
        setMagicLinkError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Verification failed.",
        );
      } else {
        setMagicLinkStatus("Sign-in link verified. Your session is active.");
        setDevPreview(undefined);
        await refreshSession();
        const returnTo = consumeAuthReturn();
        if (returnTo) window.location.assign(returnTo);
      }
    } catch {
      setMagicLinkError("Network error while verifying sign-in link.");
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
      setMagicLinkStatus("Signed out.");
      setPasskeyStatus(null);
      setPasskeyError(null);
      await refreshSession();
    } finally {
      setBusy(false);
    }
  }

  async function handleRegisterPasskey(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPasskeyStatus(null);
    setPasskeyError(null);
    try {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      const credentialId = `cred_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
      const publicKeyBase64Url = btoa(credentialId)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/g, "");

      const res = await fetch("/api/auth/passkey/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          credentialId,
          publicKeyBase64Url,
          label: passkeyLabel.trim() || "Primary passkey",
        }),
      });
      const data = (await res.json()) as GenericAuthResponse;
      if (!res.ok || !data.ok) {
        setPasskeyError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Passkey registration failed.",
        );
      } else {
        setPasskeyStatus(
          `Registered passkey ${data.passkey?.credentialId ?? credentialId}.`,
        );
        setVerifyCredentialId(data.passkey?.credentialId ?? credentialId);
        setVerifyCounter("1");
        await refreshSession();
      }
    } catch {
      setPasskeyError("Network error while registering passkey.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyPasskey(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPasskeyStatus(null);
    setPasskeyError(null);
    try {
      const nextCounter = Number(verifyCounter);
      const res = await fetch("/api/auth/passkey/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          credentialId: verifyCredentialId.trim(),
          nextCounter,
        }),
      });
      const data = (await res.json()) as GenericAuthResponse;
      if (!res.ok || !data.ok) {
        setPasskeyError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Passkey verification failed.",
        );
      } else {
        setPasskeyStatus(
          `Passkey verified at counter ${nextCounter}. Session active.`,
        );
        setVerifyCounter(String(nextCounter + 1));
        await refreshSession();
      }
    } catch {
      setPasskeyError("Network error while verifying passkey.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Account sign-in</div>

        <div className="section-head" style={{ marginBottom: 18 }}>
          <h1 className="section-title">Sign in to Vapor</h1>
          <p className="section-lead">
            Sign in with a single-use email link to manage your Vapor Pro
            subscription, Cloud Relay hosts, and paired iOS devices.
          </p>
        </div>

        <div className="auth-grid">
          <div className="auth-col-12">
            <div className="meta">
              <span>
                <NerdGlyph name="shield" />{" "}
                <strong>
                  {sessionState?.authenticated ? "Active session" : "Session status"}
                </strong>
              </span>
              {sessionState?.authenticated && (
                <div className="cta-row" style={{ margin: 0 }}>
                  <Link to="/account" className="btn btn-primary">
                    <span>Account &amp; billing</span>
                    <NerdGlyph name="arrowRight" />
                  </Link>
                  <Link to="/device" className="btn">
                    <span>Pair a device</span>
                  </Link>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void handleLogout()}
                    disabled={busy}
                  >
                    <NerdGlyph name="lock" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>

            {sessionState?.authenticated && sessionState.user && sessionState.session ? (
              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">Email</div>
                  <div className="kv-val">{sessionState.user.email}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Account ID</div>
                  <div className="kv-val">{sessionState.user.id}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Session ID</div>
                  <div className="kv-val">{sessionState.session.id}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-key">Expires</div>
                  <div className="kv-val">
                    v{sessionState.session.version} ·{" "}
                    {new Date(sessionState.session.expiresAtMs).toISOString()}
                  </div>
                </div>
              </div>
            ) : (
              <div className="status-banner status-banner-icon">
                <NerdGlyph name="info" className="glyph-accent" />
                <span>
                  Not signed in. Local Vapor CLI, Vapor for Mac, and Vapor
                  Browser require no account; sign in below only for Vapor Pro
                  billing and Cloud Relay pairing.
                </span>
              </div>
            )}
          </div>

          <div className="auth-col-6">
            <div className="meta" style={{ marginBottom: 12 }}>
              <span>
                <NerdGlyph name="key" /> <strong>Email sign-in link</strong>
              </span>
            </div>
            <form onSubmit={handleRequestMagicLink} className="field" style={{ gap: 14 }}>
              <div className="field">
                <label htmlFor="auth-email">Email address</label>
                <input
                  id="auth-email"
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
                <NerdGlyph name="arrowRight" />
                <span>Send sign-in link</span>
              </button>
            </form>

            {magicLinkStatus && (
              <div className="status-banner status-ok">{magicLinkStatus}</div>
            )}
            {magicLinkError && (
              <div className="status-banner status-err">{magicLinkError}</div>
            )}

            {devPreview && (
              <div className="dev-preview-box">
                <div>
                  <strong>Dev mode:</strong> single-use token generated locally
                  without external SMTP:
                </div>
                <div>Token: {devPreview.token}</div>
                <div>URL: {devPreview.verifyUrl}</div>
                <div className="cta-row">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => void verifyToken(devPreview.token)}
                  >
                    <NerdGlyph name="check" />
                    <span>Verify sign-in link</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {sessionState?.authMode === "dev" && (
            <div className="auth-col-6">
              <div className="meta" style={{ marginBottom: 12 }}>
                <span>
                  <NerdGlyph name="octKey" /> <strong>Dev mode · counter harness</strong>
                </span>
              </div>

              <form onSubmit={handleRegisterPasskey} className="field" style={{ gap: 10 }}>
                <div className="field">
                  <label htmlFor="passkey-label">Passkey label (requires active session)</label>
                  <input
                    id="passkey-label"
                    type="text"
                    className="input"
                    value={passkeyLabel}
                    onChange={(e) => setPasskeyLabel(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn"
                  disabled={busy || !sessionState?.authenticated}
                >
                  <NerdGlyph name="octKey" />
                  <span>Register passkey</span>
                </button>
              </form>

              <form
                onSubmit={handleVerifyPasskey}
                className="field top-rule"
                style={{ gap: 10 }}
              >
                <div className="field">
                  <label htmlFor="passkey-id">Credential ID</label>
                  <input
                    id="passkey-id"
                    type="text"
                    className="input"
                    placeholder="cred_…"
                    value={verifyCredentialId}
                    onChange={(e) => setVerifyCredentialId(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="passkey-counter">Next signature counter</label>
                  <input
                    id="passkey-counter"
                    type="number"
                    min={0}
                    className="input"
                    value={verifyCounter}
                    onChange={(e) => setVerifyCounter(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy || !verifyCredentialId.trim()}
                >
                  <NerdGlyph name="verified" />
                  <span>Verify passkey</span>
                </button>
              </form>

              {passkeyStatus && (
                <div className="status-banner status-ok">{passkeyStatus}</div>
              )}
              {passkeyError && (
                <div className="status-banner status-err">{passkeyError}</div>
              )}

              {sessionState.passkeys.length > 0 && (
                <div className="top-rule">
                  <div className="kv-key" style={{ marginBottom: 8 }}>
                    Registered passkeys ({sessionState.passkeys.length})
                  </div>
                  <div className="kv-grid">
                    {sessionState.passkeys.map((pk) => (
                      <div className="kv-item" key={pk.credentialId}>
                        <div className="kv-key">{pk.label}</div>
                        <div className="kv-val">{pk.credentialId}</div>
                        <div className="kv-key" style={{ marginTop: 4 }}>
                          Counter: {pk.counter}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
