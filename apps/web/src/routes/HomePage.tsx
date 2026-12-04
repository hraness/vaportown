import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Accordion, NerdGlyph, Tabs } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { MarkdownView } from "../components/MarkdownView";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { SITE_META } from "../data/docs";

const PLUGIN_TOML_SAMPLE = `# ~/.config/vapor/plugins/tokscale/plugin.toml
name = "tokscale"
mode = "hook"
events = ["session_ended", "handoff_committed"]
command = ["tokscale", "sync"]`;

const RUST_CORE_SAMPLE = `// crates/vapor-core/src/contracts.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RotationPhase {
    Running,
    LookingForAccount,
    StagingReplacement,
    AwaitingAdmission,
    ConfirmingOriginal, // enforces NoStaleOriginalStop
    SwappingInPlace,
    Withdrawing,        // preserves KeepTypedReplacement
}`;

const DEFAULT_LAB_MARKDOWN = `# Monospace Markdown Lab

Edit this buffer live to test **OpenMono Nerd** prose, **Shiki** syntax highlighting, and \`vapor-diagram\` SVG embeds.

> Vapor swaps child PTYs **in-place** inside Rex — scrollback, queued prompts, and mobile \`OSC 7501\` status stay intact.

## Safety Invariants

- [x] \`NoStaleOriginalStop\` — never stop a recovering agent
- [x] \`KeepTypedReplacement\` — preserve operator keystrokes
- [x] \`NoLostQueuedPrompts\` — zero dropped prompts on swap
- [x] \`FencingMonotonic\` — stale lease tokens cannot mutate pool state

## Example Plugin Manifest

\`\`\`toml ~/.config/vapor/plugins/notify/plugin.toml
name = "notify"
mode = "hook"
events = ["limit_hit", "handoff_committed", "reset_eligible"]
command = ["vapor-notify", "--rex"]
\`\`\`

## Embedded Architecture Diagram

\`\`\`vapor-diagram
vapor
\`\`\``;

const FAQ_ITEMS = [
  {
    id: "credentials",
    title: "Does Vapor ever read, store, or transmit OAuth tokens or API keys?",
    tag: "Security",
    content:
      "No. Each account remains inside its native provider directory (~/.claude, ~/.codex, ~/.gemini/antigravity-cli, or ~/.config/vapor/profiles/*). Vapor only swaps profile environment paths and coordinates fencing leases.",
  },
  {
    id: "rex-required",
    title: "Does Vapor require Rex, or does it work in Ghostty and standard terminals?",
    tag: "Terminal",
    content:
      "Vapor is built natively for Rex (Kitty Graphics Protocol charts and OSC 7501 mobile status), and runs cleanly in Ghostty and any standard terminal emulator with automatic Unicode fallback (--no-graphics).",
  },
  {
    id: "no-stale-stop",
    title: "What prevents Vapor from killing an agent that recovered right before a swap?",
    tag: "TLA+",
    content:
      "Before stopping the original child PTY, vapor-core enters confirming_original and checks NoStaleOriginalStop: if the transcript advanced, the quota window renewed, or the account is no longer rate-limited, Vapor withdraws instead of stopping the original process.",
  },
  {
    id: "platforms",
    title: "Which platforms and Rust toolchains are supported?",
    tag: "Build",
    content:
      "Prebuilt release binaries ship for Linux x86_64, Linux ARM64, and macOS ARM64 via install.sh. Building from source requires only stable Rust (Edition 2024) — no nightly compiler plugins.",
  },
];

export function HomePage() {
  const [labMarkdown, setLabMarkdown] = useState(DEFAULT_LAB_MARKDOWN);

  return (
    <>
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                hraness/vapor · MIT · Linux &amp; macOS ARM64
              </div>
              <h1 className="hero-claim">
                Never lose a terminal session to a quota wall.
              </h1>
              <p className="hero-sub">
                <strong>Vapor</strong> is an open-source subscription router and
                in-place PTY wrapper for <code>Claude Code</code>,{" "}
                <code>Codex</code>, and <code>Antigravity</code>, built natively
                for <strong>Rex</strong>. When an account hits a usage limit,
                Vapor stages the handoff, verifies{" "}
                <code>NoStaleOriginalStop</code>, and swaps the child PTY
                in-place without jumping panes or dropping queued prompts.
              </p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn btn-primary"
                >
                  <span>Read Docs</span>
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
                    label: "Rex Home",
                    content: (
                      <TerminalFrame
                        title="Shared Pool Daemon (vapord)"
                        commands={[
                          "# On your Rex home server:",
                          "vapord",
                          "# On remote workstations:",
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

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Capabilities</div>
          <div className="section-head">
            <h2 className="section-title">
              Built for continuous multi-account agent runs inside Rex.
            </h2>
            <p className="section-lead">
              One daemon coordinates leases across your fleet while each wrapped
              pane handles PTY handoffs, native quota probing, and mobile status
              transitions automatically.
            </p>
          </div>

          <div className="cols-4">
            <article className="col-card">
              <h3>In-Place Swap</h3>
              <p>
                Verifies quota exhaustion, stages transcript handoff, checks
                NoStaleOriginalStop, and swaps child PTYs in-place so scrollback
                and mobile views never jump.
              </p>
              <div className="col-meta">vapor claude · codex · agy</div>
            </article>

            <article className="col-card">
              <h3>Quotas &amp; Resets</h3>
              <p>
                Probes live windows via Claude /usage, Codex app-server, and agy
                usage --json. Redeems earned Codex resets inline or on demand
                without rotating away.
              </p>
              <div className="col-meta">vapor pool claim-reset &lt;id&gt;</div>
            </article>

            <article className="col-card">
              <h3>Lifecycle Plugins</h3>
              <p>
                Drop plugin.toml or plugin.json manifests into
                ~/.config/vapor/plugins/ to hook session_started, limit_hit,
                handoff_committed, or custom reset handlers.
              </p>
              <div className="col-meta">vapor plugin ls · test</div>
            </article>

            <article className="col-card">
              <h3>Kitty TUI &amp; OSC 7501</h3>
              <p>
                High-resolution Ratatui charts via Kitty Graphics Protocol in
                Rex &amp; Ghostty (Unicode fallback elsewhere) plus live OSC
                7501 status for Rex desktop &amp; iOS.
              </p>
              <div className="col-meta">vapor tui · vapord :7845</div>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Architecture</div>
          <div className="section-head">
            <h2 className="section-title">
              System topology, lease coordination, and plugin boundaries.
            </h2>
            <p className="section-lead">
              Switch views with arrow keys. Diagrams are rendered as standalone
              SVGs from shared <code>vapor-diagrams</code> specs.
            </p>
          </div>

          <Tabs
            ariaLabel="Vapor architecture diagrams"
            items={[
              {
                id: "vapor",
                label: "Vapor Pool",
                content: (
                  <VaporDiagram
                    diagram="vapor"
                    theme="dark"
                    title="Vapor Pool Engine"
                  />
                ),
              },
              {
                id: "claude-reset",
                label: "Claude Reset",
                content: (
                  <VaporDiagram
                    diagram="claude-reset"
                    theme="dark"
                    title="Claude Reset Plugin"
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
                    title="Vapor Browser WKWebView"
                  />
                ),
              },
              {
                id: "vaportown-auth",
                label: "Auth Machine",
                content: (
                  <VaporDiagram
                    diagram="vaportown-auth"
                    theme="dark"
                    title="Vapor Town Auth Pipeline"
                  />
                ),
              },
            ]}
          />

          <div className="split-12" style={{ marginTop: 28 }}>
            <div className="span-6">
              <CodeBlock
                title="crates/vapor-core/src/contracts.rs"
                lang="rust"
                code={RUST_CORE_SAMPLE}
              />
            </div>
            <div className="span-6">
              <CodeBlock
                title="~/.config/vapor/plugins/tokscale/plugin.toml"
                lang="toml"
                code={PLUGIN_TOML_SAMPLE}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Verification</div>
          <div className="section-head">
            <h2 className="section-title">
              Formally verified where bugs hide. Under 5s local test loop.
            </h2>
            <p className="section-lead">
              vapor-proto, vapor-core, and vapor-vt stay zero-I/O so incremental
              checks finish in under a second, while TLA+, Lean 4, and Kani run
              in parallel Linux CI jobs.
            </p>
          </div>

          <div className="pyramid-grid">
            <div className="pyramid-list">
              <div className="pyramid-row">
                <span className="pyramid-name">TLA+ Specs</span>
                <span className="pyramid-desc">
                  InPlaceRotation.tla &amp; PoolLease.tla exhaustively check
                  NoStaleOriginalStop, KeepTypedReplacement, NoDoubleLease, and
                  monotonic fencing tokens, plus JSONL trace validation.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="pyramid-name">Lean 4 Proofs</span>
                <span className="pyramid-desc">
                  Machine-checked proofs in proofs/VaporProofs/ covering pool
                  ranking total order, 5h-window demotion, frontier cap, and
                  lease conservation with zero sorry.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="pyramid-name">Kani CBMC</span>
                <span className="pyramid-desc">
                  Bounded memory, index safety, and panic-freedom proofs on
                  crates/vapor-vt when parsing arbitrary untrusted terminal byte
                  streams.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="pyramid-name">vapor-sim DST</span>
                <span className="pyramid-desc">
                  Seeded deterministic simulation across simulated networks,
                  flaky CLIs, and race conditions with single-seed replay.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="pyramid-name">proptest PBT</span>
                <span className="pyramid-desc">
                  Property-based testing on state transitions, arbitrary ANSI
                  byte chunking, Kitty APC framing, and provider transcript
                  parsers.
                </span>
              </div>
            </div>

            <div className="pyramid-aside">
              <TerminalFrame
                title="Local Inner Loop & Formal Specs"
                commands={[
                  "cargo fmt --all -- --check",
                  "cargo clippy --workspace --all-targets -- -D warnings",
                  "cargo test --workspace",
                  "bash specs/check.sh",
                  "cd proofs && lake build",
                ]}
              />
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "verification" }}
                  className="btn btn-primary"
                >
                  <span>Read Verification Matrix</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Interactive Renderer</div>
          <div className="section-head">
            <h2 className="section-title">
              Test monospace Markdown &amp; diagrams live.
            </h2>
            <p className="section-lead">
              Every doc page on vapor.town ships as both monospace-rendered HTML
              and raw <code>/docs/:slug.md</code>. Edit the buffer below to test
              Shiki highlighting and <code>vapor-diagram</code> embeds.
            </p>
          </div>

          <div className="lab-grid">
            <div className="lab-pane">
              <div className="lab-pane-head">
                <span>Markdown Source</span>
                <button
                  type="button"
                  className="frame-btn"
                  style={{ borderColor: "var(--rule)", color: "inherit" }}
                  onClick={() => setLabMarkdown(DEFAULT_LAB_MARKDOWN)}
                >
                  <span>Reset</span>
                </button>
              </div>
              <textarea
                aria-label="Live Markdown editor"
                className="lab-editor"
                value={labMarkdown}
                onChange={(e) => setLabMarkdown(e.target.value)}
                spellCheck={false}
              />
            </div>

            <div className="lab-pane">
              <div className="lab-pane-head">
                <span>Rendered Preview</span>
                <span>OpenMono Nerd · Shiki</span>
              </div>
              <div className="lab-preview">
                <MarkdownView markdown={labMarkdown} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">FAQ</div>
          <div className="section-head">
            <h2 className="section-title">Common operational questions.</h2>
            <p className="section-lead">
              Keyboard-navigable disclosures built with{" "}
              <code>@vaportown/ui</code>. Press <code>?</code> anywhere to
              inspect global shortcuts.
            </p>
          </div>

          <Accordion defaultExpandedKeys={["credentials"]} items={FAQ_ITEMS} />
        </div>
      </section>
    </>
  );
}
