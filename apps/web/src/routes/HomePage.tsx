import { Link } from "@tanstack/react-router";
import { Accordion, NerdGlyph, Tabs } from "@vaportown/ui";
import { AnchorHeading } from "../components/AnchorHeading";
import { CodeBlock } from "../components/CodeBlock";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporPlume } from "../components/VaporIconLab";
import { VaporWatermark } from "../components/VaporWatermark";
import { SITE_META } from "../data/doc-nav";

const PLUGIN_TOML_SAMPLE = `# ~/.config/vapor/plugins/notify/plugin.toml
name = "notify"
mode = "hook"
events = ["limit_hit", "handoff_committed", "reset_eligible"]
command = ["vapor-notify", "--rex"]`;

const FAQ_ITEMS = [
  {
    id: "credentials",
    title: "Does Vapor ever read, store, or transmit my OAuth tokens or API keys?",
    tag: "Privacy",
    content:
      "No. Your accounts stay inside their native local provider directories (~/.claude, ~/.codex, ~/.gemini/antigravity-cli, or ~/.config/vapor/profiles/*). Vapor only switches environment paths when launching or rotating a session.",
  },
  {
    id: "rex-required",
    title: "How does Vapor work with Rex—and do I need Rex to use it?",
    tag: "Rex & Terminals",
    content:
      "Vapor is designed first-class around Rex: `vapor dispatch` automatically organizes tasks into Rex sessions, windows, and calm 2-pane splits, while emitting live working/waiting/done status to Rex desktop and iOS. That said, the subscription router is loosely coupled—you can run `vapor claude`, `vapor codex`, `vapor agy`, the Pool TUI (`vapor`), and Vapor for macOS in Ghostty, Kitty, iTerm2, or any POSIX terminal without Rex.",
  },
  {
    id: "recovering-agent",
    title: "What happens if an account stops being rate-limited right before a switch?",
    tag: "Safety",
    content:
      "Right before swapping, Vapor re-checks whether the original session made progress or its quota window renewed. If it did, Vapor cancels the swap and leaves your running agent untouched—while preserving anything you typed.",
  },
  {
    id: "platforms",
    title: "Which platforms are supported?",
    tag: "Install",
    content:
      "Prebuilt CLI & daemon binaries ship for macOS ARM64, Linux x86_64, and Linux ARM64 via install.sh, plus a signed, notarized Vapor.app menu bar companion for macOS 14+ (with Sparkle 2 auto-updates). You can also build from source with stable Rust and Cargo.",
  },
];

export function HomePage() {
  return (
    <>
      <section className="panel t-dark hero-panel">
        <VaporWatermark variant="hero" />
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                hraness/vapor · MIT · Built for Rex · macOS &amp; Linux
              </div>
              <h1 className="hero-claim">
                Dispatch coding agents. Never stall on a quota wall.
              </h1>
              <p className="hero-sub">
                <strong>Vapor</strong> pairs self-organizing{" "}
                <strong>Rex</strong> task dispatch with an in-place subscription
                router for <code>Claude Code</code>, <code>Codex</code>, and{" "}
                <code>Antigravity</code>. Throw a prompt at{" "}
                <code>vapor dispatch</code> to route it into the right Rex
                session and pane—or use Vapor standalone in any terminal to
                rotate accounts mid-task without losing your place.
              </p>
              <div className="cta-row">
                <a
                  href="https://github.com/hraness/vapor-mac/releases/latest"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                >
                  <span>Download for macOS</span>
                  <NerdGlyph name="external" size="sm" />
                </a>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn"
                >
                  <span>Get Started</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <a
                  href={SITE_META.repoUrl}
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
                ariaLabel="Install Vapor"
                items={[
                  {
                    id: "macos",
                    label: "macOS App",
                    content: (
                      <TerminalFrame
                        title="Vapor.app (macOS 14+) + CLI"
                        commands={[
                          "# Install Vapor.app menu bar companion + vapor/vapord CLI:",
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor",
                          "vapor pool import && vapor pool ls",
                          'vapor dispatch @myrepo "fix flaky CI check"',
                        ]}
                      />
                    ),
                  },
                  {
                    id: "curl",
                    label: "CLI / Linux",
                    content: (
                      <TerminalFrame
                        title="macOS ARM64 & Linux x86_64 / ARM64"
                        commands={[
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh",
                          "vapor pool import && vapor pool ls",
                          "vapor claude   # or vapor codex / vapor agy",
                          "vapor tasks    # inspect active dispatched tasks",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cargo",
                    label: "Cargo",
                    content: (
                      <TerminalFrame
                        title="From Source (Stable Rust)"
                        commands={[
                          "cargo install --git https://github.com/hraness/vapor.git vapor vapord",
                          "vapor pool import",
                          "vapor claude",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "daemon",
                    label: "Shared Pool",
                    content: (
                      <TerminalFrame
                        title="Share One Pool Across Machines"
                        commands={[
                          "# On your home server:",
                          "vapord",
                          "# On any workstation:",
                          "export VAPOR_DAEMON_URL=http://127.0.0.1:7845",
                          "vapor pool status",
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div className="wordmark-wrap" aria-hidden="true">
            <svg
              className="wordmark-svg"
              viewBox="0 0 1200 185"
              preserveAspectRatio="xMidYMax meet"
              role="img"
            >
              <text
                x="600"
                y="168"
                textAnchor="middle"
                fill="currentColor"
                fontFamily="OpenMono Nerd, ui-monospace, monospace"
                fontWeight="700"
                fontSize="190"
                letterSpacing="14"
              >
                VAPOR
              </text>
            </svg>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="how-it-works">
        <div className="panel-inner">
          <div className="eyebrow-quiet eyebrow-plume">
            <VaporPlume size={13} className="vapor-plume-accent" />
            <span>How It Works</span>
          </div>
          <div className="section-head">
            <AnchorHeading id="how-it-works-title" as="h2" className="section-title">
              One command up front. Automatic handoffs behind the scenes.
            </AnchorHeading>
            <p className="section-lead">
              Start your agent with <code>vapor claude</code>,{" "}
              <code>vapor codex</code>, or <code>vapor agy</code>. When a quota
              limit hits, Vapor handles account selection, context handoff, and
              resuming in place—without opening a new tab or losing your place.
            </p>
          </div>

          <VaporDiagram
            diagram="how-vapor-works"
            theme="light"
            title="How Vapor Works"
          />

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Never interrupts live work</h3>
              <p>
                If the original account recovers or finishes its turn while a
                replacement is staging, Vapor backs off instead of killing a
                working agent.
              </p>
            </article>

            <article className="col-card">
              <h3>Never drops what you typed</h3>
              <p>
                Prompts queued during a rotation—and anything you type mid-swap—
                are carried straight into the active session.
              </p>
            </article>

            <article className="col-card">
              <h3>Credentials stay local</h3>
              <p>
                Vapor never reads, logs, or uploads OAuth tokens. Every account
                lives in its own native profile directory on your machine.
              </p>
            </article>
          </div>

          <div className="cta-row" style={{ marginTop: 20 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "rex-task-dispatch" }}
              className="btn"
            >
              <span>How Rex task dispatch &amp; rotation work</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="capabilities">
        <div className="panel-inner">
          <div className="eyebrow-quiet eyebrow-plume">
            <VaporPlume size={13} className="vapor-plume-accent" />
            <span>Capabilities</span>
          </div>
          <div className="section-head">
            <AnchorHeading id="capabilities-title" as="h2" className="section-title">
              Built for long, uninterrupted agent runs.
            </AnchorHeading>
            <p className="section-lead">
              Whether you work on one laptop or across a fleet of machines,
              Vapor keeps your subscriptions balanced and your panes calm.
            </p>
          </div>

          <div className="cols-4">
            <article className="col-card">
              <h3>Self-Organizing Rex Dispatch</h3>
              <p>
                Run <code>vapor dispatch @repo &quot;...&quot;</code> and Vapor
                routes the task into the right Rex session, window bucket, and a
                calm 2-pane split—tracking live status in{" "}
                <code>vapor tasks</code>.
              </p>
              <div className="col-meta">vapor dispatch · vapor tasks</div>
            </article>

            <article className="col-card">
              <h3>In-Place Subscription Routing</h3>
              <p>
                Works inside Rex or standalone in any terminal. Swaps accounts
                in place when a 5h or weekly cap hits, and claims earned Codex
                resets inline before rotating.
              </p>
              <div className="col-meta">vapor claude · codex · agy</div>
            </article>

            <article className="col-card">
              <h3>Vapor for macOS</h3>
              <p>
                Native menu bar companion with live quota bars, reset
                countdowns, one-click reset claims, isolated profile enrollment,
                and Sparkle 2 updates.
              </p>
              <div className="col-meta">Vapor.app · macOS 14+</div>
            </article>

            <article className="col-card">
              <h3>Pool TUI &amp; Plugins</h3>
              <p>
                Run bare <code>vapor</code> for Kitty Graphics / Unicode pool
                telemetry, or drop a <code>plugin.toml</code> into{" "}
                <code>~/.config/vapor/plugins/</code> for custom hooks.
              </p>
              <div className="col-meta">vapor · vapor plugin ls</div>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-dark" id="architecture">
        <VaporWatermark variant="architecture" />
        <div className="panel-inner">
          <div className="eyebrow-quiet eyebrow-plume">
            <VaporPlume size={13} className="vapor-plume-accent" />
            <span>Under the Hood</span>
          </div>
          <div className="section-head">
            <AnchorHeading id="architecture-title" as="h2" className="section-title">
              Architecture &amp; extension boundaries.
            </AnchorHeading>
            <p className="section-lead">
              For operators running shared pools across machines or building
              custom lifecycle plugins.
            </p>
          </div>

          <Tabs
            ariaLabel="Secondary architecture diagrams"
            items={[
              {
                id: "vapor",
                label: "Pool Daemon",
                content: (
                  <VaporDiagram
                    diagram="vapor"
                    theme="dark"
                    title="Pool Daemon & PTY Topology"
                  />
                ),
              },
              {
                id: "claude-reset",
                label: "Claude Reset Plugin",
                content: (
                  <VaporDiagram
                    diagram="claude-reset"
                    theme="dark"
                    title="Claude Reset Plugin Flow"
                  />
                ),
              },
              {
                id: "vapor-browser",
                label: "Vapor Browser",
                content: (
                  <VaporDiagram
                    diagram="vapor-browser"
                    theme="dark"
                    title="Isolated Account Browser"
                  />
                ),
              },
            ]}
          />

          <div style={{ marginTop: 24 }}>
            <CodeBlock
              title="~/.config/vapor/plugins/notify/plugin.toml"
              lang="toml"
              code={PLUGIN_TOML_SAMPLE}
            />
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="faq">
        <div className="panel-inner">
          <div className="eyebrow-quiet eyebrow-plume">
            <VaporPlume size={13} className="vapor-plume-accent" />
            <span>FAQ</span>
          </div>
          <div className="section-head">
            <AnchorHeading id="faq-title" as="h2" className="section-title">
              Common questions.
            </AnchorHeading>
            <p className="section-lead">
              Answers on credentials, terminal support, safety, and platforms.
            </p>
          </div>

          <Accordion defaultExpandedKeys={["credentials"]} items={FAQ_ITEMS} />
        </div>
      </section>
    </>
  );
}
