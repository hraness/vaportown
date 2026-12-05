import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import type { DiagramSpec } from "../lib/vapor-diagrams";

const DISPATCH_DIAGRAM_SPEC: DiagramSpec = {
  id: "vapor-mac",
  eyebrow: "VAPOR DISPATCH  ·  FLOATING CALM",
  headerBadge: "REX + VAPOR.APP",
  ariaLabel:
    "Vapor Dispatch architecture showing Vapor.app ⌘⇧V and CLI sending prompts to vapord routing rules and bounded hooks, then handing task IDs to Rex workspaces with live OSC 7501 status.",
  width: 960,
  height: 440,
  columns: [
    {
      id: "col-input",
      flex: 0.95,
      cards: [
        {
          id: "dispatch-input",
          eyebrow: "01 · ONE INPUT",
          title: "Vapor.app / CLI",
          subtitle: "⌘⇧V quick prompt or vapor dispatch",
          icon: "terminal",
          subcards: [
            {
              tone: "accent",
              icon: "zap",
              badge: "⌘⇧V",
              title: "Floating Prompt Bar",
              lines: [
                "Fire prompts from any macOS app",
                "Zero tab hunting or pane setup",
              ],
            },
            {
              tone: "ok",
              icon: "eye",
              badge: "CALM",
              title: "Ambient Oversight",
              lines: [
                "Blocked • / Working / Done triage",
                "1-click jump to exact Rex pane",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-router",
      flex: 1.15,
      cards: [
        {
          id: "dispatch-router",
          eyebrow: "02 · TWO-LAYER ROUTER",
          title: "vapord Dispatch",
          subtitle: "Local rules + bounded routing hooks",
          icon: "server",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "layers",
              badge: "RULES",
              title: "routing.toml Buckets",
              lines: [
                "Deterministic [[rules]] & [buckets]",
                "Project, directory, prompt, provider",
              ],
            },
            {
              tone: "warn",
              icon: "plug",
              badge: "HOOK",
              title: "route_dispatch Plugin",
              lines: [
                "Custom heuristics or LLM classifier",
                "Fail-open 1500ms timeout guard",
              ],
            },
            {
              tone: "ok",
              icon: "lock",
              badge: "OPAQUE",
              title: "Opaque --task <id>",
              lines: [
                "Task ID in the Rex launch command",
                "Wrapper fetches the saved prompt",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-rex",
      flex: 1.05,
      cards: [
        {
          id: "rex-workspace",
          eyebrow: "03 · SELF-ORGANIZING",
          title: "Rex Workspace",
          subtitle: "Session → Window → Block",
          icon: "layers",
          rows: [
            { icon: "verified", tone: "ok", label: "Session (Project)", meta: "@vapor-mac" },
            { icon: "verified", tone: "accent", label: "Window (Area)", meta: "ws / ci / ui" },
            { icon: "verified", tone: "ok", label: "Block (Pane)", meta: "capped at 2/2" },
          ],
        },
        {
          id: "rex-telemetry",
          eyebrow: "04 · LIVE STATUS",
          title: "OSC 7501 & Flight Log",
          subtitle: "Deterministic status & doctor",
          icon: "eye",
          rows: [
            { icon: "sync", tone: "accent", label: "OSC 7501 transitions", meta: "Mac + iOS" },
            { icon: "check", tone: "ok", label: "vapor doctor", meta: "stack health" },
            { icon: "code", tone: "warn", label: "SIGUSR1 state dump", meta: "recent events" },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "dispatch-input",
      to: "dispatch-router",
      label: "dispatch",
      sublabel: "prompt",
      tone: "accent",
    },
    {
      from: "dispatch-router",
      to: "rex-workspace",
      label: "--task <id>",
      sublabel: "opaque",
      tone: "ok",
    },
    {
      from: "rex-telemetry",
      to: "dispatch-input",
      label: "OSC 7501",
      sublabel: "status",
      tone: "warn",
    },
  ],
  footer: {
    eyebrow: "DISPATCH GUARANTEES",
    items: [
      { icon: "layers", tone: "accent", label: "Pane Caps", detail: "No 6-pane split soup" },
      { icon: "lock", tone: "ok", label: "Task IDs", detail: "Opaque launch handoff" },
      { icon: "plug", tone: "warn", label: "Fail-Open", detail: "1500ms plugin budget" },
      { icon: "verified", tone: "ok", label: "Calm Triage", detail: "Deduped native alerts" },
    ],
  },
};

export function DispatchPage() {
  return (
    <>
      {/* 1. Dark Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8, paddingBottom: "var(--pad-y)" }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                VAPOR DISPATCH · FLOATING CALM · REX + VAPOR.APP
              </div>
              <h1 className="hero-claim">
                Floating calm across every coding agent you run.
              </h1>
              <p className="hero-sub">
                Fire off prompts freely from one input surface—press{" "}
                <code>⌘⇧V</code> in <code>Vapor.app</code> or run{" "}
                <code>vapor dispatch</code>. Vapor picks the healthiest
                subscription, organizes tabs and panes automatically in{" "}
                <strong>Rex</strong>, streams live status, and lets you drop
                into any session with one click.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download Vapor.app</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/router" className="btn">
                  <span>Explore Router</span>
                </Link>
              </div>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Vapor Dispatch examples"
                items={[
                  {
                    id: "quick",
                    label: "Quick Dispatch",
                    content: (
                      <TerminalFrame
                        title="One Prompt -> Self-Organizing Rex Pane"
                        commands={[
                          "vapor dispatch @vapor-mac \"audit WS backoff\"",
                          "# -> rex:vapor-mac/network (pane 2/2 · claude:max-2)",
                          "vapor tasks",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "routing",
                    label: "routing.toml",
                    content: (
                      <TerminalFrame
                        title="Declarative Rules & Window Buckets"
                        prompt=""
                        commands={[
                          "max_panes_per_window = 2",
                          "[buckets]",
                          'network = ["WS", "backoff", "socket"]',
                          "[[rules]]",
                          'project = "vapor-mac"',
                          'prompt_contains = ["socket"]',
                          'set_window = "network"',
                          'set_provider = "claude"',
                        ]}
                      />
                    ),
                  },
                  {
                    id: "plugin",
                    label: "Custom Router Plugin",
                    content: (
                      <TerminalFrame
                        title="router.mjs · route_dispatch Hook (1500ms Budget)"
                        prompt=""
                        commands={[
                          "#!/usr/bin/env node",
                          'import { readFileSync } from "node:fs";',
                          'const { prompt } = JSON.parse(readFileSync(0, "utf8"));',
                          'const window_label = /ui/i.test(prompt) ? "ui" : "core";',
                          'console.log(JSON.stringify({ window_label, provider: "codex" }));',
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

      {/* 2. Paper Self-Organizing Workspace Section */}
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Self-Organizing Workspaces · Two-Layer Routing</div>
          <div className="section-head">
            <h2 className="section-title">
              Dispatch freely. Never curate panes by hand.
            </h2>
            <p className="section-lead">
              Stop manually opening tabs, naming windows, and squinting at
              six-way splits. Vapor maps every task into a predictable Rex
              hierarchy. The Rex launch command contains an opaque task ID;
              the wrapper retrieves the prompt from the configured daemon.
            </p>
          </div>

          <div className="sl-cli-layout">
            <div className="sl-cli-list">
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Session (Project) → Window (Area) → Block (Pane) with strict pane density caps (never 6-pane split soup).
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor dispatch</span>{" "}
                  <span className="sl-code-flag">@vapor-mac</span>{" "}
                  <span className="sl-code-str">&quot;audit WS backoff&quot;</span>
                  {"\n"}
                  <span className="sl-code-ok">✓</span>{" "}
                  <span className="sl-code-out">
                    Project session → matching area window → a new window when its pane cap is reached
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Opaque <code>--task &lt;id&gt;</code> handoff — the Rex launch command carries the ID instead of your prompt.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-out"># Spawned by vapord with a real task ID</span>
                  {"\n"}
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor claude</span>{" "}
                  <span className="sl-code-flag">--task task-042</span>
                  {"\n"}
                  <span className="sl-code-out">
                    The wrapper fetches the saved task from its configured vapord endpoint
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Programmable routing — local <code>routing.toml</code> rules plus a bounded <code>route_dispatch</code> capability hook. Failed hooks use the default plan.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">curl -fsS</span>{" "}
                  <span className="sl-code-flag">http://127.0.0.1:7845/v1/routing</span>
                  {"\n"}
                  <span className="sl-code-ok">✓</span>{" "}
                  <span className="sl-code-out">
                    Inspect the config path, rule and bucket counts, and active routing hooks
                  </span>
                </pre>
              </div>
            </div>

            <div>
              <VaporDiagram
                diagram={DISPATCH_DIAGRAM_SPEC}
                theme="light"
                title="Vapor Dispatch & Rex Workspace"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. Light Ambient Monitoring & Calm Oversight Section */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Ambient Monitoring · Calm Oversight</div>
          <div className="section-head">
            <h2 className="section-title">
              Know what needs you. Ignore the noise.
            </h2>
            <p className="section-lead">
              Run a dozen parallel agent tasks without tab-switching anxiety.
              Vapor surfaces only the state transitions that matter and keeps
              deep diagnostics one keystroke away.
            </p>
          </div>

          <div className="cols-3">
            <article className="col-card">
              <h3>Live Blocked • / Working / Done Triage</h3>
              <p>
                Every wrapped pane emits structured <code>OSC 7501</code> state
                transitions to <code>Vapor.app</code> and Rex. Spot blocked
                agents instantly and click once to jump straight into the exact
                Rex pane waiting on your input.
              </p>
            </article>
            <article className="col-card">
              <h3>Storm-Proof Notifications &amp; Activity Audit</h3>
              <p>
                Deduped native macOS notifications alert you on account
                handoffs, limit hits, and earned resets. Review task and pool
                changes in the chronological{" "}
                <code>Activity</code> timeline for review.
              </p>
            </article>
            <article className="col-card">
              <h3>Instant Observability (vapor doctor &amp; SIGUSR1)</h3>
              <p>
                Run <code>vapor doctor</code> for a full-stack health check
                across sockets, Rex, accounts, and plugins—or send{" "}
                <code>SIGUSR1</code> to Vapor.app to capture its in-memory
                state and recent flight-recorder events.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 4. Dark Closing CTA */}
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Start with Floating Calm</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Bring Vapor.app, Rex dispatch, and continuous routing together.
            </h2>
            <p className="section-lead">
              Install <code>Vapor.app</code> for macOS, inspect the underlying{" "}
              <Link to="/router" className="sl-link">
                Subscription &amp; Device Router
              </Link>
              , add{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>
              , or read the full dispatch architecture guide.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/download" className="btn btn-primary">
              <span>Download Vapor.app</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/router" className="btn">
              <span>Vapor Router</span>
            </Link>
            <Link to="/browser" className="btn">
              <span>Vapor Browser</span>
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "rex-task-dispatch" }}
              className="btn"
            >
              <span>Rex Task Dispatch Docs</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
