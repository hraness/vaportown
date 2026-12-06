import { lazy, Suspense } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { BrowserShot, FeatureRow, PanelShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { INSTALL, REPOS } from "../data/product";

const BrowserHandoffDemo = lazy(() => import("../components/BrowserHandoffDemo"));
const WorkflowDemo = lazy(() => import("../components/WorkflowDemo"));

const SUPPORTED_AGENTS = [
  { agent: "Claude Code", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent claude" },
  { agent: "Codex CLI", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent codex" },
  { agent: "Antigravity", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent antigravity" },
  { agent: "OpenCode", transport: "CLI skill or stdio MCP", cmd: "vapor-browser mcp-config --agent opencode" },
  { agent: "Cursor", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent cursor" },
  { agent: "Windsurf", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent windsurf" },
  { agent: "Zed", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent zed" },
  { agent: "Goose", transport: "stdio MCP", cmd: "vapor-browser mcp-config --agent goose" },
  { agent: "Anything else", transport: "Streamable HTTP MCP", cmd: "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846" },
] as const;

/** What people do today, and what each choice costs. Sources are linked in the section below. */
const CHROME_PROBLEMS = [
  {
    title: "Attach to your own Chrome",
    body: "The agent gets every site you are signed in to: mail, bank, cloud console. Google's own guide says the agent inherits your active session and to use it only with agents you trust.",
    source: "Chrome DevTools: agent configuration",
    href: "https://developer.chrome.com/docs/devtools/agents/get-started/configuration",
  },
  {
    title: "Open a debugging port",
    body: "Since Chrome 136 the debugging port only works on a separate profile, because malware used it to copy cookies. Newer Chrome can connect a tool to your everyday profile again after you approve a dialog, which is the first case.",
    source: "Chrome: remote debugging changes",
    href: "https://developer.chrome.com/blog/remote-debugging-port",
  },
  {
    title: "A separate profile for agents",
    body: "A Chrome profile can be open in one browser at a time. Most tools make their own profile per tool or per project, so you sign in again in each. Sharing one means launching a browser yourself and pointing every agent at it.",
    source: "Playwright MCP: user profile",
    href: "https://github.com/microsoft/playwright-mcp",
  },
  {
    title: "Hope the page is friendly",
    body: "A web page can carry instructions aimed at the agent reading it. Nobody has a complete defence, so what matters is how much a tricked agent can reach.",
    source: "Anthropic: prompt injection defenses",
    href: "https://www.anthropic.com/research/prompt-injection-defenses",
  },
] as const;

const COMPARISON = [
  ["Kept apart from your personal sign-ins", "Yes", "No", "Yes"],
  ["One sign-in, used by several agents at once", "Yes", "Yes", "Only if they all attach to one browser you keep running"],
  ["Still signed in after switching account or vendor", "Yes", "Depends on the tool; a vendor's extension serves that vendor", "If every agent uses the same profile"],
  ["You are asked, in the window, when a human is needed", "Yes", "Varies by tool", "Varies by tool"],
  ["Setup", "One install", "None", "A profile to create, launch and keep signed in"],
  ["Chromium engine, extensions, DevTools traces", "No: WebKit", "Yes", "Yes"],
  ["Runs on", "Apple silicon Macs, macOS 14+", "Wherever Chrome runs", "Wherever Chrome runs"],
] as const;

export function BrowserPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                Vapor Browser · free · Apple silicon, macOS 14+ · CLI and MCP
              </div>
              <h1 className="hero-claim">
                A browser for your agents to share. Not your Chrome.
              </h1>
              <p className="hero-sub">
                Sign in to a site once. Every agent you run, on any
                subscription, uses that sign-in, in a browser that holds
                nothing else of yours. When a site needs a human, the agent
                hands you the window and waits.
              </p>
              <div className="cta-row">
                <a href="#install" className="btn btn-primary">
                  <span>Install</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </a>
                <a href="#teach" className="btn">
                  <span>Try a workflow</span>
                </a>
                <a
                  href={REPOS.browser}
                  target="_blank"
                  rel="noreferrer"
                  className="btn"
                >
                  <span>GitHub</span>
                  <NerdGlyph name="external" size="sm" />
                </a>
              </div>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Vapor Browser examples"
                items={[
                  {
                    id: "signin",
                    label: "Sign in once",
                    content: (
                      <TerminalFrame
                        title="You, one time per site"
                        commands={[
                          "vapor-browser login work https://console.example.com --message \"Sign in to the work console\"",
                          "# a window opens; sign in; press Return to agent",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "agent",
                    label: "What an agent runs",
                    content: (
                      <TerminalFrame
                        title="Any agent, any subscription"
                        commands={[
                          "vapor-browser open https://console.example.com --profile work",
                          "vapor-browser snapshot tab_1        # compact list of @e1, @e2 …",
                          "vapor-browser click tab_1 @e7 --epoch 1",
                          "vapor-browser screenshot tab_1 --out deploy.png",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "handoff",
                    label: "Ask for a human",
                    content: (
                      <TerminalFrame
                        title="The agent, when a site wants a code"
                        commands={[
                          'vapor-browser show tab_1 --wait --message "Enter the code from your authenticator"',
                          '# → { "status": "done", "url": "…", "title": "…" }',
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div style={{ paddingBottom: "var(--pad-y)" }}>
            <Suspense fallback={<p>Opening the example work profile…</p>}>
              <BrowserHandoffDemo />
            </Suspense>
            <p className="ps-note">
              Try a sign-in with Fernhill’s sample account, verify the example code, then return the window to the agent.{" "}
              <a href="#teach">Try recording a workflow in this workspace.</a>
            </p>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="teach">
        <div className="panel-inner">
          <div className="section-head">
            <h2 className="section-title">Show the browser a workflow.</h2>
            <p className="section-lead">
              Try the recorder on Fernhill, a sample deployment console. Choose Staging and open
              deployment #184 to see its checks. Save the demonstration, then run it again
              and review each click in the same work profile.
            </p>
          </div>
          <Suspense fallback={<p>Loading the example workspace…</p>}><WorkflowDemo /></Suspense>
        </div>
      </section>

      {/* 2. Why */}
      <section className="panel t-paper" id="why">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The usual way</div>
          <div className="section-head">
            <h2 className="section-title">
              Chrome profiles were not built for a room full of agents.
            </h2>
            <p className="section-lead">
              With one agent and one subscription you can get away with it.
              With several of each, every option leaks or multiplies.
            </p>
          </div>

          <div className="cols-4">
            {CHROME_PROBLEMS.map((item) => (
              <article key={item.title} className="col-card">
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <div className="col-meta">
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noreferrer"
                    className="sl-link"
                  >
                    {item.source} ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. What Vapor Browser does instead */}
      <section className="panel t-light" id="how">
        <div className="panel-inner">
          <div className="eyebrow-quiet">What Vapor Browser does instead</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Sign-ins belong to a profile. Agents come and go.
            </h2>
            <p className="section-lead">
              One small background app holds the profiles. Agents talk to it
              with a command or over MCP.
            </p>
          </div>

          <FeatureRow
            wide
            title="A sign-in outlives the agent that used it."
            figure={
              <BrowserShot
                name="returned"
                shot="browser-returned"
                alt="The same window after sign-in, showing a deployments dashboard. The footer now reads: Control returned. Page stays open."
              />
            }
          >
            <p>
              A profile is a name: <code>work</code>, <code>staging</code>,{" "}
              <code>personal</code>. Each has its own cookies and storage, kept
              by macOS apart from Safari, from Chrome and from each other.
            </p>
            <p>
              Claude Code on your first account, Claude Code on your third,
              Codex in another terminal: they all open tabs in{" "}
              <code>work</code> at the same time. When Vapor moves a session to
              another subscription, the new session is already signed in.
            </p>
          </FeatureRow>

          <FeatureRow
            wide
            flip
            title="When a human is needed, it says so."
            figure={
              <BrowserShot
                name="sign-in"
                shot="browser-sign-in"
                alt="A Vapor Browser window on a sign-in page. The footer reads: Sign in to Fernhill once. Agents reuse this profile afterwards."
              />
            }
          >
            <p>
              Passwords, one-time codes and CAPTCHAs are yours. The
              agent brings the window forward with a line saying what it needs.
              You do it and press <strong>Return to agent</strong>, or{" "}
              <strong>Cancel</strong>, and the agent gets a clear answer either
              way. <a href="/product/browser-two-factor.webp">View the native two-factor handoff.</a>
            </p>
            <p>
              The page stays open after you return control, so you can see what
              the agent does next.
            </p>
          </FeatureRow>

          <FeatureRow
            title="A tricked agent reaches less."
            figure={
              <PanelShot
                name="browser"
                alt="The Vapor menu showing Vapor Browser running with three open tabs across the work and staging profiles, each with a close button."
              />
            }
          >
            <p>
              The browser holds only the sites you signed in to there. Your
              mail, your bank and your password manager are in a different
              browser. That does not stop a hostile page from trying; it limits
              what trying can get.
            </p>
            <ul>
              <li>No debugging port and no extension.</li>
              <li>
                The control port listens on your Mac only and refuses requests
                that come from a web page. Other programs on your Mac can
                still call it, as they can call any local service.
              </li>
              <li>
                Open tabs show in the Vapor menu, where you can close them.
                Idle tabs close on their own after 30 minutes.
              </li>
            </ul>
          </FeatureRow>
        </div>
      </section>

      {/* 4. Comparison */}
      <section className="panel t-paper" id="compare">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Side by side</div>
          <div className="section-head">
            <h2 className="section-title">What you give up and what you get.</h2>
            <p className="section-lead">
              If you need Chrome extensions or performance traces, use Chrome
              DevTools MCP or Playwright for that job. They are better at it.
            </p>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th />
                  <th>Vapor Browser</th>
                  <th>Your own Chrome</th>
                  <th>A separate Chrome profile</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map(([label, vapor, own, perAgent]) => (
                  <tr key={label}>
                    <td>
                      <strong>{label}</strong>
                    </td>
                    <td data-label="Vapor Browser">{vapor}</td>
                    <td data-label="Your own Chrome">{own}</td>
                    <td data-label="A separate Chrome profile">{perAgent}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ps-note">
            Limits worth knowing: it is WebKit, so a site that only works in
            Chrome will not work here, and Google restricts sign-in inside
            embedded web views, so a Google sign-in may be refused. It runs on
            a Mac; agents on Linux reach it over a forwarded port.
          </p>
        </div>
      </section>

      {/* 5. For agents */}
      <section className="panel t-dark" id="agents">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Built for agents</div>
          <div className="section-head">
            <h2 className="section-title">
              Small answers, and no clicking on a page that has changed.
            </h2>
            <p className="section-lead">
              Agents can inspect and interact with tabs, ask for a handoff, and use
              teach, capabilities and run to work with a demonstrated workflow.
            </p>
          </div>

          <div className="sl-cli-layout">
            <div className="sl-cli-list">
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  A snapshot lists what can be clicked or typed into, each with
                  a short reference.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser snapshot</span>{" "}
                  <span className="sl-code-flag">tab_1</span>
                  {"\n"}
                  <span className="sl-code-out">
                    epoch 3 · @e1 link "Deployments" · @e2 button "Redeploy" …
                  </span>
                </pre>
              </div>
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  References expire when the page changes, so a stale click
                  fails instead of landing on the wrong button.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser click</span>{" "}
                  <span className="sl-code-flag">tab_1 @e2 --epoch 3</span>
                </pre>
              </div>
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Console messages, failed requests and dialogs are recorded
                  per tab.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser logs</span>{" "}
                  <span className="sl-code-flag">tab_1</span>
                </pre>
              </div>
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Teach a terminal agent the commands in one step.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor-browser skill</span>
                </pre>
              </div>
            </div>
            <div>
              <VaporDiagram
                diagram="vapor-browser"
                theme="dark"
                title="Vapor Browser: one daemon, named profiles, many agents"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 6. Install and connect */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Install</div>
          <div className="section-head">
            <h2 className="section-title">
              Works on its own. Better with Vapor.
            </h2>
            <p className="section-lead">
              You do not need the rest of Vapor to use the browser. Vapor.app
              already contains it, and its menu shows the browser's tabs and
              profiles.
            </p>
          </div>

          <TerminalFrame
            title="Apple silicon, macOS 14+"
            commands={[
              INSTALL.browser,
              "vapor-browser service install   # keep it running in the background",
              "vapor-browser login work https://your-site.example",
            ]}
          />

          <div className="doc-table-wrap" style={{ marginTop: 24 }}>
            <table className="doc-table cmp-table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>How it connects</th>
                  <th>Setup</th>
                </tr>
              </thead>
              <tbody>
                {SUPPORTED_AGENTS.map((row) => (
                  <tr key={row.agent}>
                    <td>
                      <strong>{row.agent}</strong>
                    </td>
                    <td data-label="How it connects">{row.transport}</td>
                    <td data-label="Setup">
                      <code>{row.cmd}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "vapor-browser" }}
              className="btn btn-primary"
            >
              <span>Vapor Browser guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/app" className="btn">
              <span>The Mac app</span>
            </Link>
            <Link to="/download" className="btn">
              <span>Download Vapor</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
