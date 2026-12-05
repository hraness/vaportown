import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";

const SUPPORTED_AGENTS = [
  { agent: "Claude Code", transport: "CLI Skill / stdio", cmd: "vapor-browser mcp-config --agent claude" },
  { agent: "OpenAI Codex CLI", transport: "CLI Skill / stdio", cmd: "vapor-browser mcp-config --agent codex" },
  { agent: "Google Antigravity", transport: "CLI Skill / stdio", cmd: "vapor-browser mcp-config --agent antigravity" },
  { agent: "OpenCode", transport: "CLI Skill / stdio", cmd: "vapor-browser mcp-config --agent opencode" },
  { agent: "Cursor", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent cursor" },
  { agent: "Windsurf", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent windsurf" },
  { agent: "Zed", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent zed" },
  { agent: "Goose", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent goose" },
  { agent: "Remote / Generic HTTP", transport: "Streamable HTTP", cmd: "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846" },
] as const;

export function BrowserPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8, paddingBottom: "var(--pad-y)" }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                hraness/vapor-browser · FSL-1.1-MIT · macOS 14+ · Works Standalone
              </div>
              <h1 className="hero-claim">
                Vapor Browser. The browser for agents.
              </h1>
              <p className="hero-sub">
                Standalone, agent-agnostic macOS <code>WKWebView</code> daemon
                and MCP server. Share persistent, isolated browser profiles
                across <code>Claude Code</code>, <code>Codex</code>,{" "}
                <code>Antigravity</code>, <code>Cursor</code>, and every other
                coding agent—locally on macOS, or remotely from Linux and cloud
                VMs over <code>rex forward</code> or Tailscale.
              </p>
              <div className="cta-row">
                <a
                  href="https://github.com/hraness/vapor-browser"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                >
                  <span>github.com/hraness/vapor-browser</span>
                  <NerdGlyph name="external" size="sm" />
                </a>
                <Link to="/download" className="btn">
                  <span>All Vapor Downloads</span>
                </Link>
                <Link to="/" className="btn">
                  <span>Vapor Suite</span>
                </Link>
              </div>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Install Vapor Browser"
                items={[
                  {
                    id: "install",
                    label: "Install",
                    content: (
                      <TerminalFrame
                        title="macOS 14+ (Signed VaporBrowser.app + CLI)"
                        commands={[
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-browser/main/scripts/install.sh | sh",
                          "vapor-browser login work --url https://github.com",
                          "vapor-browser skill",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "mcp",
                    label: "MCP Config",
                    content: (
                      <TerminalFrame
                        title="One-Command MCP Setup"
                        commands={[
                          "vapor-browser mcp-config --agent claude",
                          "vapor-browser mcp-config --agent cursor",
                          "vapor-browser service install",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "remote",
                    label: "Remote",
                    content: (
                      <TerminalFrame
                        title="Use from Linux or Cloud VMs"
                        commands={[
                          "# On your Mac:",
                          "vapor-browser serve --max-tabs 16 --idle-ttl 30m",
                          "# On a remote Linux box:",
                          "rex forward 7846:127.0.0.1:7846",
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

      {/* 2. Why Vapor Browser + Architecture */}
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Standalone or Paired with Vapor</div>
          <div className="section-head">
            <h2 className="section-title">
              Persistent logins. Zero Chrome driver hacks.
            </h2>
            <p className="section-lead">
              Use <code>vapor-browser</code> completely on its own with any
              coding agent, or pair it with <code>Vapor.app</code> and{" "}
              <code>vapor</code> so authenticated browser sessions survive every
              subscription rotation automatically.
            </p>
          </div>

          <div className="sl-cli-layout">
            <div className="sl-cli-list">
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Sign in once in a real macOS WebKit window (SSO, passkeys, 2FA).
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser login</span>{" "}
                  <span className="sl-code-flag">work</span>{" "}
                  <span className="sl-code-str">--url https://github.com</span>
                  {"\n"}
                  <span className="sl-code-ok">✓</span>{" "}
                  <span className="sl-code-out">
                    profile &quot;work&quot; persisted in isolated WKWebsiteDataStore
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Install the CLI-first skill for terminal agents (4x-10x fewer tokens).
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser skill</span>
                  {"\n"}
                  <span className="sl-code-out">
                    Drives 127.0.0.1:7846 directly without MCP schema overhead
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Keep it running across logins as a native macOS LaunchAgent.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser service install</span>
                  {"\n"}
                  <span className="sl-code-ok">●</span>{" "}
                  <span className="sl-code-out">
                    listening on 127.0.0.1:7846 (/mcp · /rpc · /profiles)
                  </span>
                </pre>
              </div>
            </div>

            <div>
              <VaporDiagram
                diagram="vapor-browser"
                theme="light"
                title="Vapor Browser Architecture"
              />
            </div>
          </div>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Isolated WKWebsiteDataStore profiles</h3>
              <p>
                Cookies, <code>localStorage</code>, and authenticated sessions
                live in named containers (<code>work</code>,{" "}
                <code>staging</code>, <code>personal</code>)—never touching your
                personal Chrome profile or requiring CDP flags.
              </p>
            </article>
            <article className="col-card">
              <h3>Deterministic @eN ref snapshots</h3>
              <p>
                <code>browser_snapshot</code> returns a compact semantic element
                tree tied to a per-tab epoch. Any navigation invalidates prior
                refs so agents fail closed instead of clicking stale buttons.
              </p>
            </article>
            <article className="col-card">
              <h3>Instant human-in-the-loop handoff</h3>
              <p>
                Run <code>vapor-browser show</code> or{" "}
                <code>login &lt;profile&gt;</code> to pop open the live WebKit
                window, complete SSO, passkeys, or CAPTCHAs yourself, close it,
                and let agents resume immediately.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Supported Agents Table */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Agent-Agnostic · CLI + MCP</div>
          <div className="section-head">
            <h2 className="section-title">Works with every coding agent.</h2>
            <p className="section-lead">
              Terminal agents use the zero-overhead CLI skill; GUI editors and
              remote hosts connect via stdio or Streamable HTTP MCP.
            </p>
          </div>

          <div className="doc-table-wrap">
            <table className="doc-table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Transport</th>
                  <th>Setup Command</th>
                </tr>
              </thead>
              <tbody>
                {SUPPORTED_AGENTS.map((row) => (
                  <tr key={row.agent}>
                    <td><strong>{row.agent}</strong></td>
                    <td>{row.transport}</td>
                    <td><code>{row.cmd}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 4. Closing CTA */}
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Part of the Vapor Suite</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Use Vapor Browser alone—or pair it with Vapor.app and Rex.
            </h2>
            <p className="section-lead">
              <code>Vapor.app</code> automatically detects your local{" "}
              <code>vapor-browser</code> daemon to show running status, open
              tabs, and persisted profiles right from your macOS menu bar.
            </p>
          </div>
          <div className="cta-row">
            <a
              href="https://github.com/hraness/vapor-browser"
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
            >
              <span>Install Vapor Browser</span>
              <NerdGlyph name="external" size="sm" />
            </a>
            <Link to="/" className="btn">
              <span>Explore Vapor Suite</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
