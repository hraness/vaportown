import { Link } from "@tanstack/react-router";
import { useToast } from "@vaportown/ui";
import { INSTALL } from "../data/product";

const OPTIONS = [
  {
    title: "Mac app + CLI",
    label: "macOS install command",
    cmd: INSTALL.mac,
    body: "Vapor.app in your menu bar with Vapor Browser inside, the vapor command and the local service they share. Apple silicon, macOS 14 or later. Signed, notarized, updates itself.",
    extra: { href: "https://github.com/hraness/vapor-mac/releases", text: "Releases ↗" },
  },
  {
    title: "CLI only",
    label: "CLI install command",
    cmd: INSTALL.cli,
    body: "The vapor command and its service, in ~/.local/bin. Apple silicon Macs, Linux x86_64 and Linux ARM64.",
    extra: null,
  },
  {
    title: "Vapor Browser",
    label: "Vapor Browser install command",
    cmd: INSTALL.browser,
    body: "The shared browser for your agents, on its own. Apple silicon, macOS 14 or later. You do not need this if you installed the Mac app.",
    extra: null,
  },
  {
    title: "From source",
    label: "Cargo install command",
    cmd: INSTALL.cargo,
    body: "Build the CLI from the main branch with stable Rust.",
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
        <div className="eyebrow-quiet">Download · free · no account</div>
        <div className="section-head">
          <h1 className="section-title">Install Vapor.</h1>
          <p className="section-lead">
            Paste one line into a terminal. Vapor then finds the Claude Code,
            Codex and Antigravity accounts you are already signed in to.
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

        <p className="ps-note">
          After installing, start the local service with{" "}
          <code>vapor daemon install</code> (or <strong>Start Daemon</strong>{" "}
          in the menu; on Linux run{" "}
          <code>vapord --state ~/.config/vapor/pool.json</code>), then{" "}
          <code>vapor pool import</code>. Run <code>vapor claude</code> in any
          terminal or press <code>⌘⇧V</code> for the menu. Sending tasks from
          the menu needs{" "}
          <a
            href="https://www.superlogical.com/rex"
            target="_blank"
            rel="noreferrer"
            className="sl-link"
          >
            Rex
          </a>
          , a terminal other programs can drive; everything else works without
          it. The source is public under FSL-1.1-MIT.
        </p>

        <div className="cta-row" style={{ marginTop: 24 }}>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="btn"
          >
            Getting started →
          </Link>
          <Link to="/dispatch" className="btn">
            The Mac app →
          </Link>
          <Link to="/browser" className="btn">
            Vapor Browser →
          </Link>
        </div>
      </div>
    </section>
  );
}
