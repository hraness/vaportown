import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";

const ROUTER_SETUPS = [
  {
    setup: "Single Mac (any terminal)",
    environment: "Ghostty, iTerm2, Kitty, Alacritty, VS Code",
    howItFits:
      "Run vapor claude, vapor codex, or vapor agy directly. Local vapord manages leases and in-place PTY swaps with zero UI.",
  },
  {
    setup: "Multi-Mac / Tailscale Fleet",
    environment: "Multiple Macs sharing one vapord pool",
    howItFits:
      "Connect to a shared daemon through an SSH tunnel or private network. Each execution host needs its own provider profiles; host pins restrict which accounts it can lease.",
  },
  {
    setup: "Headless Linux / SSH / tmux",
    environment: "Remote Linux VMs, tmux, Zellij, mosh",
    howItFits:
      "Zero macOS or GUI dependency. Single Rust binary wraps interactive agent sessions inside existing tmux panes or SSH shells.",
  },
  {
    setup: "Rex Workspace",
    environment: "Rex desktop & iOS terminal",
    howItFits:
      "Seamless upgrade path: keeps your exact pool, adds self-organizing 2-pane splits, OSC 7501 status, and one-keystroke dispatch.",
  },
  {
    setup: "CI / Automation Scripts",
    environment: "Cron, GitHub runners, headless batch jobs",
    howItFits:
      "Wrap an installed agent CLI with vapor claude, vapor codex, or vapor agy. The daemon coordinates leases; vapor pool ls and vapor doctor --json expose pool and service health.",
  },
] as const;

export function RouterPage() {
  return (
    <>
      {/* 1. Dark Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8, paddingBottom: "var(--pad-y)" }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                VAPOR ROUTER · SUBSCRIPTION &amp; DEVICE ROUTING · MACOS &amp; LINUX
              </div>
              <h1 className="hero-claim">
                Route subscriptions and devices. Keep your exact terminal.
              </h1>
              <p className="hero-sub">
                Vapor Router is a modular, zero-UI Rust layer that meets you
                where you already work—Ghostty, iTerm2, tmux, Zellij, VS Code,
                headless Linux, CI, or Rex. No Mac app or multiplexer required:
                keep <code>Claude Code</code>, <code>Codex</code>, and{" "}
                <code>Antigravity</code> running in your existing terminal,
                with shared account leases across hosts.
              </p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn btn-primary"
                >
                  <span>Get Started</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/dispatch" className="btn">
                  <span>Explore Dispatch</span>
                </Link>
              </div>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Vapor Router examples"
                items={[
                  {
                    id: "wrap",
                    label: "Wrap Any CLI",
                    content: (
                      <TerminalFrame
                        title="Standalone in Any Terminal (macOS & Linux)"
                        commands={[
                          "vapor pool import && vapor pool status",
                          "vapor claude   # in-place PTY wrapper",
                          "vapor codex    # or vapor agy",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "fleet",
                    label: "Shared Fleet Pool",
                    content: (
                      <TerminalFrame
                        title="Shared Pool through an SSH Tunnel"
                        commands={[
                          "# Replace pool-host with your daemon host",
                          "ssh -N -L 17845:127.0.0.1:7845 user@pool-host",
                          "# In another terminal on the execution host:",
                          "export VAPOR_DAEMON_URL=http://127.0.0.1:17845",
                          "vapor pool status",
                          "# Matching provider profiles must exist locally",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "rules",
                    label: "Programmable Rules",
                    content: (
                      <TerminalFrame
                        title="Dispatch Rules in ~/.config/vapor/routing.toml"
                        prompt=""
                        commands={[
                          "[[rules]]",
                          'project = "payments"',
                          'prompt_contains = ["test", "lint"]',
                          'set_provider = "codex"',
                          'set_window = "ci"',
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Paper Architecture Section */}
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Modular Core · Zero-UI Daemon</div>
          <div className="section-head">
            <h2 className="section-title">
              Deterministic quota routing beneath any shell.
            </h2>
            <p className="section-lead">
              <code>vapord</code> tracks real headroom across local and remote
              accounts, can claim supported earned resets before rotating, and hands off
              active sessions inside the same PTY without touching your
              multiplexer or credentials.
            </p>
          </div>

          <div className="sl-cli-layout">
            <div className="sl-cli-list">
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Native Probing — refresh the usage windows exposed by each provider.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">curl -fsS -X POST</span>{" "}
                  <span className="sl-code-flag">http://127.0.0.1:7845/v1/probe</span>
                  {"\n"}
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor pool ls</span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  In-Place PTY Swaps &amp; Earned Resets — keep scrollback, cursor, and queued input intact.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor pool claim-reset</span>{" "}
                  <span className="sl-code-flag">codex:work</span>
                  {"\n"}
                  <span className="sl-code-ok">✓</span>{" "}
                  <span className="sl-code-out">
                    inline reset redeemed (0% used · 5h00m); fallback swaps PTY in place
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Atomic Lease Ledger — lease and rotation protocols checked with TLA+; ranking and lease arithmetic proved in Lean 4.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor pool status</span>{" "}
                  {"\n"}
                  <span className="sl-code-ok">✓</span>{" "}
                  <span className="sl-code-out">
                    Inspect account and lease counts; Kani separately checks terminal parser bounds.
                  </span>
                </pre>
              </div>
            </div>

            <div>
              <VaporDiagram
                diagram="vapor"
                theme="light"
                title="Vapor Subscription & Device Router"
              />
            </div>
          </div>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Device Pinning &amp; Fleet Pools</h3>
              <p>
                Share one <code>vapord</code> pool across laptops, desktops, and
                Linux build boxes over a private network or SSH tunnel.
                Set <code>--host</code> when adding an account to restrict it to
                that execution host. Profiles must exist on the host running
                the CLI; a shared pool does not move credentials or sessions.
              </p>
            </article>
            <article className="col-card">
              <h3>Declarative routing.toml + select_account Hooks</h3>
              <p>
                Route dispatches by project, working directory, prompt, or
                provider in <code>routing.toml</code>. Attach a bounded{" "}
                <code>select_account</code> capability plugin to pick accounts
                within the pool’s existing readiness, host, and capacity rules.
                Unavailable hooks fall back to normal selection.
              </p>
            </article>
            <article className="col-card">
              <h3>Zero Lock-In</h3>
              <p>
                No proprietary terminal, no cloud proxy, and no credential
                migration. Accounts remain in their native{" "}
                <code>~/.claude</code>, <code>~/.codex</code>, and{" "}
                <code>~/.gemini</code> directories—stop using Vapor at any time
                with nothing to unwind.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Light Compatibility Matrix */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Fits Your Stack · macOS &amp; Linux</div>
          <div className="section-head">
            <h2 className="section-title">
              Drop Vapor Router into any coding-agent setup.
            </h2>
            <p className="section-lead">
              Start with a single terminal command on one laptop, or coordinate
              a shared pool across remote Linux hosts and automation runners.
            </p>
          </div>

          <div className="doc-table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>Setup</th>
                  <th>Environment</th>
                  <th>How Vapor Router Fits</th>
                </tr>
              </thead>
              <tbody>
                {ROUTER_SETUPS.map((row) => (
                  <tr key={row.setup}>
                    <td><strong>{row.setup}</strong></td>
                    <td>{row.environment}</td>
                    <td>{row.howItFits}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 4. Dark Closing CTA */}
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Composable Upgrade Path</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Ready to add self-organizing dispatch on top?
            </h2>
            <p className="section-lead">
              Keep your exact <code>vapord</code> pool and layer on{" "}
              <Link to="/dispatch" className="sl-link">
                Vapor Dispatch
              </Link>{" "}
              for one-keystroke prompt routing into calm Rex splits, or pair{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>{" "}
              for persistent agent web sessions.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/dispatch" className="btn btn-primary">
              <span>Explore Dispatch</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/browser" className="btn">
              <span>Vapor Browser</span>
            </Link>
            <Link to="/download" className="btn">
              <span>Download</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
