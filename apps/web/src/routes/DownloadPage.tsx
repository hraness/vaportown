import { Link } from "@tanstack/react-router";
import { useToast } from "@vaportown/ui";
import { NoiseGradient } from "../components/NoiseGradient";

const MAC_CMD =
  "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor";
const CLI_CMD =
  "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh";
const CARGO_CMD =
  "cargo install --git https://github.com/hraness/vapor.git vapor vapord";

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
    <div className="sl-page">
      <section className="sl-pane">
        <NoiseGradient variant="day" />
        <div className="sl-pane-inner">
          <div className="sl-eyebrow">Download</div>
          <h1 className="sl-display" style={{ maxWidth: "20ch" }}>
            Install Vapor on your machine.
          </h1>
          <p className="sl-lead">
            Free, open source, and telemetry-free. No account required. Prebuilt
            binaries ship for macOS ARM64, Linux x86_64, and Linux ARM64.
          </p>

          <div className="sl-download-grid" style={{ marginTop: 36 }}>
            <div className="sl-download-card">
              <span className="sl-suite-tag">macOS 14+ · Recommended</span>
              <h2 className="sl-h3" style={{ margin: 0 }}>
                Vapor.app + CLI
              </h2>
              <p className="sl-body">
                Installs the native macOS menu bar companion alongside{" "}
                <code>vapor</code> and <code>vapord</code>.
              </p>
              <pre className="sl-code-surface" style={{ fontSize: 11.5 }}>
                {MAC_CMD}
              </pre>
              <div style={{ marginTop: "auto", display: "flex", gap: 8 }}>
                <button
                  type="button"
                  className="sl-pill-cta"
                  onClick={() => void copy(MAC_CMD, "macOS install command")}
                >
                  Copy command
                </button>
                <a
                  href="https://github.com/hraness/vapor-mac/releases"
                  target="_blank"
                  rel="noreferrer"
                  className="sl-pill-secondary"
                  style={{ padding: "6px 14px", fontSize: 13 }}
                >
                  .dmg ↗
                </a>
              </div>
            </div>

            <div className="sl-download-card">
              <span className="sl-suite-tag">macOS ARM64 &amp; Linux</span>
              <h2 className="sl-h3" style={{ margin: 0 }}>
                CLI &amp; Daemon Only
              </h2>
              <p className="sl-body">
                Installs <code>vapor</code> and <code>vapord</code> into{" "}
                <code>~/.local/bin</code> with zero dependencies.
              </p>
              <pre className="sl-code-surface" style={{ fontSize: 11.5 }}>
                {CLI_CMD}
              </pre>
              <div style={{ marginTop: "auto" }}>
                <button
                  type="button"
                  className="sl-pill-cta"
                  onClick={() => void copy(CLI_CMD, "CLI install command")}
                >
                  Copy command
                </button>
              </div>
            </div>

            <div className="sl-download-card">
              <span className="sl-suite-tag">Any platform · Stable Rust</span>
              <h2 className="sl-h3" style={{ margin: 0 }}>
                From Source with Cargo
              </h2>
              <p className="sl-body">
                Build the latest <code>main</code> directly from{" "}
                <code>hraness/vapor</code> using Cargo.
              </p>
              <pre className="sl-code-surface" style={{ fontSize: 11.5 }}>
                {CARGO_CMD}
              </pre>
              <div style={{ marginTop: "auto" }}>
                <button
                  type="button"
                  className="sl-pill-cta"
                  onClick={() => void copy(CARGO_CMD, "Cargo install command")}
                >
                  Copy command
                </button>
              </div>
            </div>
          </div>

          <div
            style={{
              marginTop: 40,
              paddingTop: 28,
              borderTop: "0.5px solid var(--color-rule)",
            }}
          >
            <h2 className="sl-h3">First three commands</h2>
            <pre className="sl-code-surface" style={{ maxWidth: 680 }}>
              <span className="sl-code-prompt">$ </span>
              <span className="sl-code-cmd">vapor pool import</span>
              <span className="sl-code-out">
                {" "}
                # discover local ~/.claude, ~/.codex, ~/.gemini profiles
              </span>
              {"\n"}
              <span className="sl-code-prompt">$ </span>
              <span className="sl-code-cmd">vapor pool status</span>
              <span className="sl-code-out">
                {" "}
                # probe live 5h &amp; weekly windows
              </span>
              {"\n"}
              <span className="sl-code-prompt">$ </span>
              <span className="sl-code-cmd">vapor claude</span>
              <span className="sl-code-out">
                {" "}
                # or vapor codex / vapor agy / vapor dispatch
              </span>
            </pre>

            <p className="sl-body" style={{ marginTop: 18 }}>
              Looking for companion tools? See{" "}
              <a
                href="https://github.com/hraness/vapor-browser"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                vapor-browser
              </a>{" "}
              and{" "}
              <a
                href="https://github.com/hraness/vapor-plugin-claude-reset"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                vapor-plugin-claude-reset
              </a>
              , or continue to{" "}
              <Link
                to="/docs/$slug"
                params={{ slug: "getting-started" }}
                className="sl-link"
              >
                Getting Started
              </Link>
              .
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
