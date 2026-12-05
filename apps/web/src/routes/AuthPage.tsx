import { consumeAuthReturn } from "../lib/auth-return";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { PasskeyRecord, SessionRecord, UserRecord } from "@vaportown/contracts";
import { Guides } from "../components/Guides";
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
          data.error ? `${data.error.code}: ${data.error.message}` : "Request failed",
        );
      } else {
        setMagicLinkStatus(data.message ?? "Magic link dispatched.");
        setDevPreview(data.devPreview);
      }
    } catch {
      setMagicLinkError("Network error while requesting magic link.");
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
          data.error ? `${data.error.code}: ${data.error.message}` : "Verification failed",
        );
      } else {
        setMagicLinkStatus("Token verified atomically. Session active.");
        setDevPreview(undefined);
        await refreshSession();
        const returnTo = consumeAuthReturn();
        if (returnTo) window.location.assign(returnTo);
      }
    } catch {
      setMagicLinkError("Network error while verifying token.");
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
      setMagicLinkStatus("Session revoked.");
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
          label: passkeyLabel.trim() || "Primary Passkey",
        }),
      });
      const data = (await res.json()) as GenericAuthResponse;
      if (!res.ok || !data.ok) {
        setPasskeyError(
          data.error ? `${data.error.code}: ${data.error.message}` : "Passkey registration failed",
        );
      } else {
        setPasskeyStatus(
          `Registered passkey ${data.passkey?.credentialId ?? credentialId} (counter = 0).`,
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
          data.error ? `${data.error.code}: ${data.error.message}` : "Passkey verification failed",
        );
      } else {
        setPasskeyStatus(
          `Passkey verified with monotonic counter ${nextCounter}. Fresh session minted.`,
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
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <NerdGlyph name="lock" />{" "}
            <strong>02 // AUTH SANDBOX (PLACEHOLDER)</strong>
          </span>
          <span>MODE: {(sessionState?.authMode ?? "dev").toUpperCase()}</span>
          <span>
            STATE: {sessionState?.authenticated ? "AUTHENTICATED" : "ANONYMOUS"}
          </span>
        </div>

        <div className="section-head" style={{ marginBottom: 12 }}>
          <h1 className="section-title">Auth Foundation Placeholder</h1>
          <p className="section-lead">
            Account features for vapor.town are still being scoped. Meanwhile,
            the underlying Magic Link &amp; Passkey state machine is live below
            for testing SHA-256 single-use tokens and monotonic counters.
          </p>
        </div>

        <div className="auth-grid">
          <div className="auth-col-12">
            <div className="meta">
              <span>
                <NerdGlyph name="shield" /> <strong>ACTIVE SESSION</strong>
              </span>
              {sessionState?.authenticated && (
                <button
                  type="button"
                  className="btn"
                  onClick={handleLogout}
                  disabled={busy}
                >
                  <NerdGlyph name="lock" />
                  <span>Revoke &amp; Sign Out</span>
                </button>
              )}
            </div>

            {sessionState?.authenticated && sessionState.user && sessionState.session ? (
              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-key">Account Email</div>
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
                  <div className="kv-key">Version / Expires</div>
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
                  No active session cookie. Request a magic link or verify a
                  registered passkey below to mint a sandbox session.
                </span>
              </div>
            )}
          </div>

          <div className="auth-col-6">
            <div className="idx">
              <span className="idx-num">02.1</span>
              <NerdGlyph name="key" />
              <span>MAGIC LINK SIGN-IN</span>
            </div>
            <form onSubmit={handleRequestMagicLink} className="field" style={{ gap: 14 }}>
              <div className="field">
                <label htmlFor="auth-email">Email Address</label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  className="input"
                  placeholder="operator@vapor.town"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || !email.trim()}
              >
                <NerdGlyph name="rocket" />
                <span>Send Magic Link</span>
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
                  <strong>AUTH_MODE=dev PREVIEW</strong> — Single-use token
                  generated without external SMTP:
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
                    <span>Verify Magic Link Now</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="auth-col-6">
            <div className="idx">
              <span className="idx-num">02.2</span>
              <NerdGlyph name="octKey" />
              <span>PASSKEY REGISTER &amp; VERIFY</span>
            </div>

            <form onSubmit={handleRegisterPasskey} className="field" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor="passkey-label">New Passkey Label (Requires Session)</label>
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
                <span>Register Passkey</span>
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
                  placeholder="cred_..."
                  value={verifyCredentialId}
                  onChange={(e) => setVerifyCredentialId(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="passkey-counter">
                  Next Signature Counter (Try Replaying Same Value)
                </label>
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
                <span>Verify Passkey Assertion</span>
              </button>
            </form>

            {passkeyStatus && (
              <div className="status-banner status-ok">{passkeyStatus}</div>
            )}
            {passkeyError && (
              <div className="status-banner status-err">{passkeyError}</div>
            )}

            {sessionState && sessionState.passkeys.length > 0 && (
              <div className="top-rule">
                <div className="kv-key" style={{ marginBottom: 8 }}>
                  Registered Passkeys ({sessionState.passkeys.length})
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
        </div>
      </div>
    </section>
  );
}
