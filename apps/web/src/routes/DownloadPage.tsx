import { Link } from "@tanstack/react-router";
import { useToast } from "@vaportown/ui";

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
    <section className="panel t-dark">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Download · Free · Source Available (FSL-1.1-MIT)</div>
        <div className="section-head">
          <h1 className="section-title">Install Vapor on your machine.</h1>
          <p className="section-lead">
            Local tools work without a Vapor account. Prebuilt binaries ship for
            macOS ARM64, Linux x86_64, and Linux ARM64.
          </p>
        </div>

        <div className="cols-3">
          <article className="col-card">
            <h3>macOS 14+ (Vapor.app + CLI)</h3>
            <p>
              Installs the signed macOS menu bar companion alongside{" "}
              <code>vapor</code> and <code>vapord</code>.
            </p>
            <pre className="sl-code-surface" style={{ fontSize: 11.5, marginTop: 12 }}>
              {MAC_CMD}
            </pre>
            <div className="cta-row" style={{ marginTop: "auto", paddingTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void copy(MAC_CMD, "macOS install command")}
              >
                Copy command
              </button>
              <a
                href="https://github.com/hraness/vapor-mac/releases"
                target="_blank"
                rel="noreferrer"
                className="btn"
              >
                .dmg ↗
              </a>
            </div>
          </article>

          <article className="col-card">
            <h3>CLI &amp; Daemon Only</h3>
            <p>
              Installs <code>vapor</code> and <code>vapord</code> into{" "}
              <code>~/.local/bin</code> on macOS ARM64 or Linux.
            </p>
            <pre className="sl-code-surface" style={{ fontSize: 11.5, marginTop: 12 }}>
              {CLI_CMD}
            </pre>
            <div className="cta-row" style={{ marginTop: "auto", paddingTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void copy(CLI_CMD, "CLI install command")}
              >
                Copy command
              </button>
            </div>
          </article>

          <article className="col-card">
            <h3>From Source (Cargo)</h3>
            <p>
              Build the latest <code>main</code> directly from{" "}
              <code>hraness/vapor</code> using stable Rust.
            </p>
            <pre className="sl-code-surface" style={{ fontSize: 11.5, marginTop: 12 }}>
              {CARGO_CMD}
            </pre>
            <div className="cta-row" style={{ marginTop: "auto", paddingTop: 14 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void copy(CARGO_CMD, "Cargo install command")}
              >
                Copy command
              </button>
            </div>
          </article>
        </div>

        <div className="cta-row" style={{ marginTop: 28 }}>
          <Link to="/browser" className="btn">
            Install Vapor Browser →
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="btn"
          >
            Continue to Getting Started →
          </Link>
        </div>
      </div>
    </section>
  );
}
