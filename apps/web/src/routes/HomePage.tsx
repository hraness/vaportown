import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Accordion, NerdGlyph, StatusBadge, Tabs } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { Guides } from "../components/Guides";
import { HatchBar } from "../components/HatchBar";
import { MarkdownView } from "../components/MarkdownView";
import { VaporDiagram } from "../components/VaporDiagram";
import { TerminalFrame } from "../components/TerminalFrame";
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

const DEFAULT_LAB_MARKDOWN = `# Vapor Monospace Markdown Lab

Edit this Markdown live to feel out **OpenMono Nerd** prose, **Shiki** syntax highlighting, and **vapor-diagrams** inline SVG rendering.

> Vapor swaps child PTYs **in-place** inside Rex — your scrollback, queued prompts, and mobile \`OSC 7501\` status stay intact.

## Safety Checklist

- [x] \`NoStaleOriginalStop\` — never kill a recovering agent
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

## Live Vapor Diagram

\`\`\`vapor-diagram Vapor Pool Architecture
vapor
\`\`\``;

const FAQ_ITEMS = [
  {
    id: "credentials",
    title: "Does Vapor ever read, store, or transmit my OAuth tokens or API keys?",
    tag: "SECURITY",
    content:
      "No. Vapor never reads, logs, or transmits raw credentials. Each account remains inside its native provider config directory (~/.claude, ~/.codex, ~/.gemini/antigravity-cli, or ~/.config/vapor/profiles/*), and Vapor only swaps profile environment paths and coordinates fencing leases.",
  },
  {
    id: "rex-required",
    title: "Do I have to use Rex, or does Vapor work in Ghostty, tmux, and plain terminals?",
    tag: "TERMINAL",
    content:
      "Vapor is designed to run natively inside Rex (with Kitty Graphics Protocol charts and OSC 7501 mobile status), and works cleanly in Ghostty and any standard terminal emulator with automatic Unicode fallback (--no-graphics).",
  },
  {
    id: "no-stale-stop",
    title: "What prevents Vapor from killing an agent that recovered right before a swap?",
    tag: "TLA+",
    content:
      "Before stopping the original child PTY, vapor-core enters the confirming_original phase and checks NoStaleOriginalStop: if the transcript advanced, the quota window renewed, or the account is no longer rate-limited, Vapor withdraws instead of stopping the original process.",
  },
  {
    id: "platforms",
    title: "Which platforms and Rust toolchains are supported?",
    tag: "BUILD",
    content:
      "Prebuilt release binaries ship for Linux x86_64, Linux ARM64, and macOS ARM64 via install.sh. Building from source requires only stable Rust (Edition 2024) — no nightly compiler plugins.",
  },
];

export function HomePage() {
  const [labMarkdown, setLabMarkdown] = useState(DEFAULT_LAB_MARKDOWN);

  return (
    <>
      <section className="panel t-dark hero-panel">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="terminal" />{" "}
              <strong>00 // HRANESS/VAPOR</strong> — SUBSCRIPTION ROUTER
            </span>
            <span>
              <NerdGlyph name="linux" /> LINUX-FIRST · REX NATIVE
            </span>
            <span>CLAUDE CODE · CODEX · ANTIGRAVITY</span>
          </div>

          <div className="hero-grid">
            <div className="hero-claim-col">
              <div className="idx">
                <span className="idx-num">
                  <NerdGlyph name="sync" /> 01
                </span>
                <span>IN-PLACE PTY ACCOUNT ROTATION</span>
                <StatusBadge tone="ok" glyph="verified">
                  MIT
                </StatusBadge>
              </div>
              <h1 className="hero-claim">
                Never lose a terminal session to a quota wall.
              </h1>
              <p className="hero-sub">
                <strong>Vapor</strong> is an open-source, Linux-first
                subscription router and terminal session wrapper for{" "}
                <code>Claude Code</code>, <code>Codex</code>, and{" "}
                <code>Antigravity</code>, built natively for{" "}
                <strong>Rex</strong>. Hit a usage limit, stage the handoff,
                verify <code>NoStaleOriginalStop</code>, and swap the child PTY
                in-place without jumping panes or dropping queued prompts.
              </p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn btn-primary"
                >
                  <NerdGlyph name="book" />
                  <span>Read Docs</span>
                  <NerdGlyph name="arrowRight" />
                </Link>
                <Link to="/lab" className="btn">
                  <NerdGlyph name="sliders" />
                  <span>Component Lab</span>
                </Link>
                <a
                  href={SITE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn"
                >
                  <NerdGlyph name="repo" />
                  <span>hraness/vapor</span>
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
                    glyph: "octTerminal",
                    content: (
                      <TerminalFrame
                        title="Quickstart // macOS ARM64 & Linux"
                        commands={[
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh",
                          "vapor pool import && vapor pool ls",
                          "vapor claude   # or vapor codex / vapor agy",
                          "vapor          # live Pool TUI (Kitty Graphics)",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cargo",
                    label: "Cargo",
                    glyph: "rust",
                    content: (
                      <TerminalFrame
                        title="From Source // Stable Rust"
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
                    glyph: "server",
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

      <HatchBar
        theme="t-light"
        label="01 // CORE CAPABILITIES"
        leftGlyphs={["sync", "server"]}
        rightGlyph="zap"
      />

      <section className="panel t-paper">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="layers" />{" "}
              <strong>01 // WHAT VAPOR DOES</strong> — ZERO-JUMP SESSION WRAPPER
            </span>
            <span>RUST EDITION 2024 · STABLE ONLY</span>
          </div>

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
              <span className="idx">
                <span className="idx-num">01.1</span>
                <span>ROTATION</span>
              </span>
              <h3>
                <NerdGlyph name="sync" className="glyph-accent" />
                <span>In-Place Swap</span>
              </h3>
              <p>
                Verifies quota exhaustion, stages transcript handoff, checks
                NoStaleOriginalStop, and swaps child PTYs in-place so scrollback
                and mobile views never jump.
              </p>
              <div className="col-meta">vapor claude · vapor codex · vapor agy</div>
            </article>

            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.2</span>
                <span>PROBING</span>
              </span>
              <h3>
                <NerdGlyph name="pulse" className="glyph-accent" />
                <span>Quotas &amp; Resets</span>
              </h3>
              <p>
                Probes live windows via Claude /usage, Codex app-server, and agy
                usage --json. Redeems earned Codex resets inline or via
                claim-reset without rotating away.
              </p>
              <div className="col-meta">vapor pool claim-reset &lt;id&gt;</div>
            </article>

            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.3</span>
                <span>PLUGINS</span>
              </span>
              <h3>
                <NerdGlyph name="plug" className="glyph-accent" />
                <span>Lifecycle Seam</span>
              </h3>
              <p>
                Drop plugin.toml or plugin.json manifests into
                ~/.config/vapor/plugins/ to hook session_started, limit_hit,
                handoff_committed, or custom reset handlers.
              </p>
              <div className="col-meta">vapor plugin ls · vapor plugin test</div>
            </article>

            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.4</span>
                <span>TUI + REX</span>
              </span>
              <h3>
                <NerdGlyph name="cpu" className="glyph-accent" />
                <span>Kitty &amp; OSC 7501</span>
              </h3>
              <p>
                High-resolution Ratatui charts via Kitty Graphics Protocol in
                Rex &amp; Ghostty (Unicode fallback elsewhere) plus live OSC
                7501 agent status for Rex desktop &amp; iOS.
              </p>
              <div className="col-meta">vapor tui · vapord :7845</div>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-dark">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="graph" />{" "}
              <strong>02 // ARCHITECTURE &amp; PROTOCOL</strong> — VAPOR-DIAGRAMS
              + SHIKI
            </span>
            <span>OPENMONO NERD SVG · TEXTMATE HIGHLIGHTING</span>
          </div>

          <div className="section-head" style={{ marginBottom: 18 }}>
            <h2 className="section-title">
              Inspect the rotation protocol &amp; pool topology.
            </h2>
            <p className="section-lead">
              Switch diagrams with arrow keys (React Aria Tabs). Click{" "}
              <strong>Source</strong> on any diagram to inspect its declarative
              JSON spec.
            </p>
          </div>

          <div className="split-12">
            <div className="span-7">
              <Tabs
                ariaLabel="Vapor architecture diagrams"
                items={[
                  {
                    id: "vapor",
                    label: "Vapor Pool",
                    glyph: "sync",
                    content: (
                      <VaporDiagram
                        title="Vapor Architecture — PTY Wrapper, vapord & Plugins"
                        diagram="vapor"
                        theme="dark"
                      />
                    ),
                  },
                  {
                    id: "vapor-browser",
                    label: "vapor-browser",
                    glyph: "globe",
                    content: (
                      <VaporDiagram
                        title="vapor-browser — Native macOS WKWebView MCP"
                        diagram="vapor-browser"
                        theme="dark"
                      />
                    ),
                  },
                  {
                    id: "claude-reset",
                    label: "Claude Reset",
                    glyph: "server",
                    content: (
                      <VaporDiagram
                        title="vapor-plugin-claude-reset — TLA+ Verified Reset Claim"
                        diagram="claude-reset"
                        theme="dark"
                      />
                    ),
                  },
                  {
                    id: "vaportown-auth",
                    label: "Auth & Verify",
                    glyph: "shield",
                    content: (
                      <VaporDiagram
                        title="vapor.town — Formally Verified Auth & Edge Stack"
                        diagram="vaportown-auth"
                        theme="dark"
                      />
                    ),
                  },
                ]}
              />
            </div>

            <div
              className="span-5"
              style={{ display: "flex", flexDirection: "column", gap: 16 }}
            >
              <CodeBlock
                title="crates/vapor-core/src/contracts.rs"
                lang="rust"
                code={RUST_CORE_SAMPLE}
              />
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
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="verified" />{" "}
              <strong>03 // VERIFICATION PYRAMID</strong> — HIGH-ROI RIGOR
            </span>
            <span>TLA+ · LEAN 4 · KANI · VAPOR-SIM DST · PROPTEST</span>
          </div>

          <div className="section-head">
            <h2 className="section-title">
              Formally verified where bugs hide. Under 5s local test loop.
            </h2>
            <p className="section-lead">
              vapor-proto, vapor-core, and vapor-vt stay zero-I/O so incremental
              checks take under a second, while TLA+, Lean 4, and Kani run in
              parallel Linux CI jobs.
            </p>
          </div>

          <div className="pyramid-grid">
            <div className="pyramid-list">
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">03.1</span>
                </span>
                <span className="pyramid-name">
                  <NerdGlyph name="shield" className="glyph-accent" />
                  <span>TLA+ Specs</span>
                </span>
                <span className="pyramid-desc">
                  InPlaceRotation.tla &amp; PoolLease.tla exhaustively check
                  NoStaleOriginalStop, KeepTypedReplacement, NoDoubleLease, and
                  monotonic fencing tokens, plus JSONL trace validation.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">03.2</span>
                </span>
                <span className="pyramid-name">
                  <NerdGlyph name="verified" className="glyph-accent" />
                  <span>Lean 4 Proofs</span>
                </span>
                <span className="pyramid-desc">
                  Machine-checked proofs in proofs/VaporProofs/ covering pool
                  ranking total order, 5h-window demotion, frontier cap, and
                  lease conservation with zero sorry.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">03.3</span>
                </span>
                <span className="pyramid-name">
                  <NerdGlyph name="rust" className="glyph-accent" />
                  <span>Kani CBMC</span>
                </span>
                <span className="pyramid-desc">
                  Bounded memory, index safety, and panic-freedom proofs on
                  crates/vapor-vt when parsing arbitrary untrusted terminal byte
                  streams.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">03.4</span>
                </span>
                <span className="pyramid-name">
                  <NerdGlyph name="beaker" className="glyph-accent" />
                  <span>vapor-sim DST</span>
                </span>
                <span className="pyramid-desc">
                  Seeded deterministic simulation across simulated networks,
                  flaky CLIs, and race conditions with single-seed replay.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">03.5</span>
                </span>
                <span className="pyramid-name">
                  <NerdGlyph name="code" className="glyph-accent" />
                  <span>proptest PBT</span>
                </span>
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
                  <NerdGlyph name="verified" />
                  <span>Read Verification Matrix</span>
                  <NerdGlyph name="arrowRight" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <HatchBar
        theme="t-dark"
        label="04 // MONOSPACE MARKDOWN + VAPOR-DIAGRAMS LAB"
        leftGlyphs={["markdown", "code"]}
        rightGlyph="sparkle"
      />

      <section className="panel t-paper">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="markdown" />{" "}
              <strong>04 // INTERACTIVE RENDERER</strong> — OPENMONO NERD · SHIKI
              · VAPOR-DIAGRAMS
            </span>
            <span>LIVE EDIT · ZERO EXTERNAL ICON PACKS</span>
          </div>

          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="section-title">
              Test monospace Markdown &amp; diagrams live.
            </h2>
            <p className="section-lead">
              Every doc page on vapor.town ships as both monospace-rendered HTML
              and raw <code>/docs/:slug.md</code>. Edit the buffer below to test
              Shiki highlighting and vapor-diagrams synchronous OpenMono Nerd
              SVGs.
            </p>
          </div>

          <div className="lab-grid">
            <div className="lab-pane">
              <div className="lab-pane-head">
                <span>
                  <NerdGlyph name="fileCode" /> Markdown Source
                </span>
                <button
                  type="button"
                  className="frame-btn"
                  style={{ borderColor: "var(--rule)", color: "inherit" }}
                  onClick={() => setLabMarkdown(DEFAULT_LAB_MARKDOWN)}
                >
                  <NerdGlyph name="sync" />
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
                <span>
                  <NerdGlyph name="preview" /> Rendered Preview (OpenMono Nerd)
                </span>
                <span>SHIKI + VAPOR-DIAGRAMS</span>
              </div>
              <div className="lab-preview">
                <MarkdownView markdown={labMarkdown} />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-light">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="question" />{" "}
              <strong>05 // TECHNICAL FAQ</strong> — REACT ARIA DISCLOSURE GROUP
            </span>
            <span>SECURITY · TERMINALS · FORMAL INVARIANTS</span>
          </div>

          <div className="section-head" style={{ marginBottom: 18 }}>
            <h2 className="section-title">Common operational questions.</h2>
            <p className="section-lead">
              Keyboard-navigable disclosures built with{" "}
              <code>@vaportown/ui</code>. Press <NerdGlyph name="keyboard" />{" "}
              <code>?</code> anywhere to inspect all global shortcuts.
            </p>
          </div>

          <Accordion
            defaultExpandedKeys={["credentials"]}
            items={FAQ_ITEMS}
          />
        </div>
      </section>
    </>
  );
}
