import { Link } from "@tanstack/react-router";
import { Accordion, NerdGlyph, Tabs } from "@vaportown/ui";
import { AnchorHeading } from "../components/AnchorHeading";
import { CodeBlock } from "../components/CodeBlock";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporPlume } from "../components/VaporIconLab";
import { VaporWatermark } from "../components/VaporWatermark";
import { SITE_META, VAPOR_MAC_DOWNLOAD_URL } from "../data/docs";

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
    title: "Does Vapor require Rex, or does it work standalone in any terminal?",
    tag: "Terminals",
    content:
      "Vapor works completely standalone in any terminal emulator (Ghostty, iTerm, tmux, SSH) as a multi-account quota and in-place handoff router. Pairing it with Rex and Vapor.app unlocks ⌘⇧V Quick Dispatch into self-organizing Rex sessions, tabs, and panes, live OSC 7501 status, and 1-click jump.",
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
    title: "Which platforms and installers are supported?",
    tag: "Install",
    content:
      "On macOS, download the signed & notarized Vapor.app .dmg (with Sparkle 2 auto-updates, ⌘⇧V Quick Dispatch, and live Tasks/Pool menu bar). Prebuilt vapor/vapord CLI binaries also ship for macOS ARM64, Linux x86_64, and Linux ARM64 via curl | sh, or build from source with stable Rust and Cargo.",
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
                hraness/vapor · MIT · Signed macOS .dmg &amp; Linux CLI
              </div>
              <h1 className="hero-claim">
                The subscription &amp; task router for AI coding agents.
              </h1>
              <p className="hero-sub">
                <strong>Vapor</strong> routes your local{" "}
                <code>Claude Code</code>, <code>Codex</code>, and{" "}
                <code>Antigravity</code> accounts with automatic in-place
                handoffs in <strong>any terminal</strong>—and pairs tightly with{" "}
                <strong>Rex</strong> and <code>Vapor.app</code> (
                <code>⌘⇧V</code> Quick Dispatch) as a self-organizing
                multi-session workspace with live <code>OSC 7501</code> status
                and 1-click jump.
              </p>
              <div className="cta-row">
                <a
                  href={VAPOR_MAC_DOWNLOAD_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary"
                >
                  <span>Download Vapor.app (.dmg)</span>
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
                    id: "curl",
                    label: "CLI (curl | sh)",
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
                    id: "macos-dmg",
                    label: "macOS .dmg",
                    content: (
                      <TerminalFrame
                        title="Signed & Notarized Vapor.app · Sparkle 2 Auto-Updates"
                        commands={[
                          "# Download latest signed & notarized Vapor.app .dmg:",
                          "open https://github.com/hraness/vapor-mac/releases/latest",
                          "# Includes ⌘⇧V Quick Dispatch, live Tasks/Pool & Sparkle 2",
                          "# Pairs with Rex or runs standalone via vapord (:7845)",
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
              Standalone router in any terminal. Self-organizing workspace with Rex.
            </AnchorHeading>
            <p className="section-lead">
              Run <code>vapor claude</code>, <code>vapor codex</code>, or{" "}
              <code>vapor agy</code> directly in Ghostty, iTerm, or tmux—or hit{" "}
              <code>⌘⇧V</code> in <strong>Vapor.app</strong> to route tasks
              through <code>vapord</code> into live <strong>Rex</strong>{" "}
              sessions, tabs, and panes with automatic in-place handoffs.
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
              <h3>⌘⇧V Dispatch &amp; Rex</h3>
              <p>
                Press <code>⌘⇧V</code> in <strong>Vapor.app</strong> to route
                tasks via <code>vapord</code> into self-organizing Rex sessions,
                tabs, and panes—with live <code>OSC 7501</code> status and
                1-click jump.
              </p>
              <div className="col-meta">Vapor.app · Rex · OSC 7501</div>
            </article>

            <article className="col-card">
              <h3>Standalone In-Place Rotation</h3>
              <p>
                Works without Rex in Ghostty, iTerm, tmux, or SSH. Swaps the
                agent process inside the same pane so scrollback, queued
                prompts, and layout never jump.
              </p>
              <div className="col-meta">vapor claude · codex · agy</div>
            </article>

            <article className="col-card">
              <h3>Live Quotas &amp; Auto-Resets</h3>
              <p>
                Reads real usage windows from Claude, Codex, and Antigravity,
                redeems earned Codex resets inline, and tracks headroom in the
                menu bar and Pool TUI.
              </p>
              <div className="col-meta">vapor pool claim-reset &lt;id&gt;</div>
            </article>

            <article className="col-card">
              <h3>Signed .dmg &amp; Plugins</h3>
              <p>
                Signed, notarized <code>Vapor.app</code> ships with{" "}
                <strong>Sparkle 2</strong> auto-updates, plus drop-in{" "}
                <code>plugin.toml</code> hooks in{" "}
                <code>~/.config/vapor/plugins/</code>.
              </p>
              <div className="col-meta">Sparkle 2 · vapor plugin ls</div>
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
                id: "vapor-mac",
                label: "Vapor.app & Rex",
                content: (
                  <VaporDiagram
                    diagram="vapor-mac"
                    theme="dark"
                    title="Vapor.app ⌘⇧V Dispatch, vapord Router & Rex Pairing"
                  />
                ),
              },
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
