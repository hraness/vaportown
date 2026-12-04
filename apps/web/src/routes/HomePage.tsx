import { Link } from "@tanstack/react-router";
import { Accordion, NerdGlyph, Tabs } from "@vaportown/ui";
import { MockupStage } from "@vaportown/mockups";
import { AnchorHeading } from "../components/AnchorHeading";
import { CodeBlock } from "../components/CodeBlock";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporWatermark } from "../components/VaporWatermark";
import { SITE_META } from "../data/docs";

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
    title: "Does Vapor require Rex, or does it work in Ghostty and other terminals?",
    tag: "Terminals",
    content:
      "Vapor works in any terminal emulator. In Rex and Ghostty you get high-resolution Kitty Graphics charts (and live desktop/iOS status in Rex); everywhere else it falls back automatically to crisp Unicode.",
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
      "Prebuilt binaries ship for macOS ARM64, Linux x86_64, and Linux ARM64 via install.sh. You can also build from source on any machine with stable Rust and Cargo.",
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
                hraness/vapor · MIT · macOS ARM64 &amp; Linux
              </div>
              <h1 className="hero-claim">
                Never lose a coding session to a quota wall.
              </h1>
              <p className="hero-sub">
                <strong>Vapor</strong> pools your local{" "}
                <code>Claude Code</code>, <code>Codex</code>, and{" "}
                <code>Antigravity</code> accounts behind one terminal wrapper.
                When an account hits a 5-hour or weekly cap mid-task, Vapor
                picks the next ready account, hands off your conversation and
                queued prompts, and resumes in the <strong>same pane</strong>.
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
                <a
                  href={SITE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn"
                >
                  <span>github.com/hraness/vapor</span>
                  <NerdGlyph name="external" size="sm" />
                </a>
              </div>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Install Vapor"
                items={[
                  {
                    id: "curl",
                    label: "Install Script",
                    content: (
                      <TerminalFrame
                        title="macOS ARM64 & Linux"
                        commands={[
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh",
                          "vapor pool import && vapor pool ls",
                          "vapor claude   # or vapor codex / vapor agy",
                          "vapor          # live Pool TUI",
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

      <section className="panel t-paper" id="demo">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            Interactive Demo · Rex + Claude Code + Codex + Antigravity + Vapor TUI
          </div>
          <div className="section-head">
            <AnchorHeading id="demo-title" as="h2" className="section-title">
              Watch in-place rotation live in 2D or WebGL 3D.
            </AnchorHeading>
            <p className="section-lead">
              Drag to orbit in WebGL 3D, switch across 12 dark &amp; light
              terminal themes, or scrub the deterministic timeline to inspect
              every <code>OSC 7501</code> transition.
            </p>
          </div>

          <MockupStage
            initialScenarioId="in-place-rotation"
            initialThemeId="vapor-dark"
            initialMode="3d"
            autoPlay
          />
        </div>
      </section>

      <section className="panel t-light" id="how-it-works">
        <div className="panel-inner">
          <div className="eyebrow-quiet">How It Works</div>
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
              params={{ slug: "verification" }}
              className="btn"
            >
              <span>How we verify these guarantees</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      <section className="panel t-light" id="capabilities">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Capabilities</div>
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
              <h3>In-Place Rotation</h3>
              <p>
                Swaps the underlying agent process inside the same terminal pane
                so your scrollback, layout, and mobile view never jump.
              </p>
              <div className="col-meta">vapor claude · codex · agy</div>
            </article>

            <article className="col-card">
              <h3>Live Quotas &amp; Resets</h3>
              <p>
                Reads real usage windows from Claude, Codex, and Antigravity—and
                redeems earned Codex resets inline before rotating away.
              </p>
              <div className="col-meta">vapor pool claim-reset &lt;id&gt;</div>
            </article>

            <article className="col-card">
              <h3>Interactive Pool TUI</h3>
              <p>
                Run bare <code>vapor</code> to inspect headroom, reset timers,
                and active leases—with crisp charts in Rex &amp; Ghostty and
                clean Unicode everywhere else.
              </p>
              <div className="col-meta">vapor · vapor tui</div>
            </article>

            <article className="col-card">
              <h3>Hooks &amp; Plugins</h3>
              <p>
                Drop a tiny <code>plugin.toml</code> into{" "}
                <code>~/.config/vapor/plugins/</code> to notify your phone, sync
                usage, or run custom reset handlers.
              </p>
              <div className="col-meta">vapor plugin ls · test</div>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-dark" id="architecture">
        <VaporWatermark variant="architecture" />
        <div className="panel-inner">
          <div className="eyebrow-quiet">Under the Hood</div>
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
        <VaporWatermark variant="faq" />
        <div className="panel-inner">
          <div className="eyebrow-quiet">FAQ</div>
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
