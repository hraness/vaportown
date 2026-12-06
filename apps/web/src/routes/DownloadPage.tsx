import { Link } from "@tanstack/react-router";
import { NerdGlyph, useToast } from "@vaportown/ui";
import { INSTALL } from "../data/product";

const OPTIONS = [
  {
    title: "Mac app + CLI",
    label: "macOS install command",
    cmd: INSTALL.mac,
    body: "Installs Vapor.app (⌘O window and Vapor Browser), vapor, and vapord on Apple silicon Macs (macOS 14+). Developer ID signed, Apple notarized, and updated via Sparkle 2.",
    extra: { href: "https://github.com/vaportown/vapor-mac/releases", text: "Releases ↗" },
  },
  {
    title: "CLI only",
    label: "CLI install command",
    cmd: INSTALL.cli,
    body: "Installs vapor and vapord into ~/.local/bin for Apple silicon Macs, Linux x86_64, and Linux ARM64.",
    extra: null,
  },
  {
    title: "Vapor Browser",
    label: "Vapor Browser install command",
    cmd: INSTALL.browser,
    body: "Standalone installer for Apple silicon Macs (macOS 14+). Already bundled in Vapor.app; install standalone to launch from Applications or connect over CLI and MCP.",
    extra: null,
  },
  {
    title: "From source",
    label: "Cargo install command",
    cmd: INSTALL.cargo,
    body: "Compile vapor and vapord from the main branch with a stable Rust toolchain.",
    extra: null,
  },
] as const;

export function DownloadPage() {
  const toast = useToast();

  async function copy(cmd: string, label: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      toast.push({ title: `${label} copied`, tone: "ok" });
    } catch {
      toast.push({ title: "Copy failed", description: cmd, tone: "warn" });
    }
  }

  return (
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">macOS and Linux</div>
        <div className="section-head">
          <h1 className="section-title">
            Install Vapor and import your signed-in accounts
          </h1>
          <p className="section-lead">
            Run the installer for macOS 14+ or Linux, start the local background
            daemon, and pull in your Claude Code, Codex, and Antigravity logins.
          </p>
        </div>

        <div className="cols-4">
          {OPTIONS.map((option) => (
            <article className="col-card" key={option.title}>
              <h3>{option.title}</h3>
              <p>{option.body}</p>
              <pre
                className="sl-code-surface"
                style={{ fontSize: 11.5, marginTop: 12, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
              >
                {option.cmd}
              </pre>
              <div className="cta-row" style={{ marginTop: "auto", paddingTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void copy(option.cmd, option.label)}
                >
                  Copy command
                </button>
                {option.extra && (
                  <a
                    href={option.extra.href}
                    target="_blank"
                    rel="noreferrer"
                    className="btn"
                  >
                    {option.extra.text}
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>

        <div className="cols-3" style={{ marginTop: 28 }}>
          <article className="col-card">
            <h3>1. Start Vapor and import accounts</h3>
            <p>
              Run <code>vapor daemon install</code> on macOS (or{" "}
              <code>vapord --state ~/.config/vapor/pool.json</code> on Linux),
              then <code>vapor pool import</code>. Menu dispatch tiles panes in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>
              .
            </p>
          </article>

          <article className="col-card">
            <h3>2. Claude reset helper</h3>
            <p>
              Optional macOS plugin that clicks Claude&apos;s{" "}
              <strong>Reset for free</strong> button inside a dedicated sign-in
              window kept apart from your browser:
            </p>
            <pre
              className="sl-code-surface"
              style={{ fontSize: 11, marginTop: 10, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
            >
              {INSTALL.claudeReset}
            </pre>
            <div className="col-meta" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void copy(INSTALL.claudeReset, "Claude reset helper command")
                }
              >
                Copy helper command
              </button>
            </div>
          </article>

          <article className="col-card">
            <h3>3. Pair iOS and hosts</h3>
            <p>
              Link Macs, Linux hosts, and Vapor for iOS with{" "}
              <Link to="/pricing" className="sl-link">
                Vapor Pro
              </Link>{" "}
              ($10/mo). Run <code>vapor login</code> and approve the code at{" "}
              <Link to="/device" className="sl-link">
                vapor.town/device
              </Link>
              .
            </p>
          </article>
        </div>

        <p className="ps-note">
          Source code is published on GitHub under FSL-1.1-MIT (converting to
          MIT two years after each release).
        </p>

        <div className="cta-row" style={{ marginTop: 24 }}>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="btn btn-primary"
          >
            <span>Read getting started</span>
            <NerdGlyph name="arrowRight" size="sm" />
          </Link>
          <Link to="/app" className="btn">
            <span>See Mac &amp; iOS apps</span>
          </Link>
          <Link
            to="/browser"
            className="sl-link"
            style={{ alignSelf: "center", marginLeft: 6 }}
          >
            Explore Vapor Browser →
          </Link>
        </div>
      </div>
    </section>
  );
}
