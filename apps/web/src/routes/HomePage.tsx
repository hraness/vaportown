import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { SITE_META } from "../data/doc-nav";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const LazyHeroMockupStage = lazy(() =>
  import("@vaportown/mockups").then((m) => ({
    default: m.MockupStage,
  })),
);

function MockupFallback({
  wallpaper,
}: {
  readonly wallpaper: "indigo" | "sage" | "amber";
}) {
  return (
    <div
      className="sl-desktop"
      data-wallpaper={wallpaper}
      style={{ minHeight: 520 }}
      aria-hidden="true"
    />
  );
}

const COMPOSABLE_SURFACES = [
  {
    eyebrow: "01 · Subscription & Device Router",
    title: "Vapor Router",
    desc: "Meet you where you are—Ghostty, iTerm2, tmux, Linux, or CI. Zero-UI PTY rotation, earned resets, and shared fleet pools with zero lock-in.",
    meta: "vapor + vapord · macOS & Linux",
    to: "/router" as const,
    cta: "Explore Router →",
  },
  {
    eyebrow: "02 · Floating Calm Dispatch",
    title: "Vapor Dispatch",
    desc: "One input surface (⌘⇧V or vapor dispatch) into self-organizing Rex workspaces, programmable two-layer routing, and calm Blocked / Working / Done triage.",
    meta: "Rex + Vapor.app · OSC 7501",
    to: "/dispatch" as const,
    cta: "Explore Dispatch →",
  },
  {
    eyebrow: "03 · Shared Agent WebKit",
    title: "Vapor Browser",
    desc: "Persistent, isolated macOS WKWebView profiles with deterministic @eN snapshots and instant Human Handoff Footer—standalone or paired with Vapor.",
    meta: "vapor-browser · macOS 14+ / MCP",
    to: "/browser" as const,
    cta: "Explore Browser →",
  },
  {
    eyebrow: "04 · Native macOS Companion",
    title: "Vapor.app for macOS",
    desc: "Rex-native matte charcoal UI with OpenMono Nerd typography, live 5h/7d quota bars, storm-proof alerts, and Sparkle 2 auto-updates.",
    meta: "hraness/vapor-mac · macOS 14+",
    to: "/download" as const,
    cta: "Download Vapor.app →",
  },
] as const;

const SUITE_PROJECTS = [
  {
    name: "vapor & vapord",
    meta: "hraness/vapor · Rust",
    desc: "Self-organizing Rex task dispatcher, in-place PTY session rotator, Pool TUI, and shared multi-machine daemon.",
    href: "https://github.com/hraness/vapor",
    internalTo: "/router" as const,
  },
  {
    name: "Vapor.app",
    meta: "hraness/vapor-mac · Swift · Menu Bar",
    desc: "Native macOS 14+ menu bar companion with ⌘⇧V quick dispatch, live 5h/7d quota bars, one-click reset claims, and Vapor Browser status.",
    href: "https://github.com/hraness/vapor-mac",
    internalTo: "/dispatch" as const,
  },
  {
    name: "Vapor Browser",
    meta: "hraness/vapor-browser · Swift · MCP",
    desc: "The browser for agents. Persistent, isolated macOS WKWebView profiles shared across tools, rotations, and remote machines.",
    href: "https://github.com/hraness/vapor-browser",
    internalTo: "/browser" as const,
  },
  {
    name: "vapor-plugin-claude-reset",
    meta: "hraness/vapor-plugin-claude-reset · Swift",
    desc: "Optional macOS WebKit plugin that redeems earned Claude usage resets inside isolated per-account data stores.",
    href: "https://github.com/hraness/vapor-plugin-claude-reset",
    internalTo: null,
  },
] as const;

const QUIET_FEATURES = [
  {
    icon: "shield" as const,
    title: "Local-first",
    desc: "Credentials never leave their native ~/.claude, ~/.codex, or ~/.gemini directories.",
  },
  {
    icon: "branch" as const,
    title: "In-place",
    desc: "Child processes swap inside the same PTY so scrollback, splits, and mobile views never jump.",
  },
  {
    icon: "pulse" as const,
    title: "Native probing",
    desc: "Reads live quota windows from claude -p /usage, codex app-server, and agy usage --json.",
  },
  {
    icon: "layers" as const,
    title: "Rex native",
    desc: "Dispatches into calm 2-pane splits and publishes live OSC 7501 status to Mac and iOS.",
  },
  {
    icon: "terminal" as const,
    title: "Standalone",
    desc: "Works in Ghostty, Kitty, iTerm2, or any POSIX terminal with zero multiplexer lock-in.",
  },
  {
    icon: "lock" as const,
    title: "Zero telemetry",
    desc: "No account required, no cloud proxy, no tracking of your sessions or prompts.",
  },
  {
    icon: "check" as const,
    title: "Formally verified",
    desc: "Pool ranking, lease conservation, and NoStaleOriginalStop checked in Lean 4, TLA+, and Kani.",
  },
  {
    icon: "plug" as const,
    title: "Extensible",
    desc: "Subscribe to limit_hit, handoff_committed, and reset_eligible via plugin.toml hooks.",
  },
] as const;

export function HomePage() {
  return (
    <>
      {/* 0. Full-Width 3D Sunset Island Hero Stage above Meet Vapor */}
      <section
        aria-label="Vapor 3D workstation showcase"
        style={{
          position: "relative",
          width: "100%",
          overflow: "hidden",
          background: "#e6b88e",
          borderBottom: "1px solid var(--border-dark, rgba(255,255,255,0.08))",
        }}
      >
        <Suspense
          fallback={
            <div
              style={{
                width: "100%",
                height: "clamp(340px, 66vh, 680px)",
                background:
                  "linear-gradient(180deg, #b88b76 0%, #e6b88e 58%, #c79a74 100%)",
              }}
              aria-hidden="true"
            />
          }
        >
          <LazyHeroMockupStage
            variant="hero"
            initialScenarioId="multi-agent-fleet"
            initialThemeId="tokyo-night"
            initialMode="3d"
            autoPlay
            requireDragToggle
          />
        </Suspense>
      </section>

      {/* 1. Classic Vapor Dark Swiss-Grid Hero + Live 2D Multi-Agent Fleet Mockup */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                hraness/vapor · MIT · macOS 14+ &amp; Linux
              </div>
              <h1 className="hero-claim">
                Meet Vapor. The calm, continuous layer for coding agents.
              </h1>
              <p className="hero-sub">
                One continuous architecture for <code>Claude Code</code>,{" "}
                <code>Codex</code>, and <code>Antigravity</code>. Start with the
                zero-UI <Link to="/router" className="sl-link">Subscription &amp; Device Router</Link>{" "}
                in any terminal, layer on{" "}
                <Link to="/dispatch" className="sl-link">Floating Calm Dispatch</Link>{" "}
                in <strong>Rex</strong> and <code>Vapor.app</code>, and keep
                logins alive with{" "}
                <Link to="/browser" className="sl-link">Vapor Browser</Link>.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/router" className="btn">
                  <span>Router</span>
                </Link>
                <Link to="/dispatch" className="btn">
                  <span>Dispatch</span>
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
                    id: "mac",
                    label: "macOS + App",
                    content: (
                      <TerminalFrame
                        title="macOS 14+ (Vapor.app + CLI)"
                        commands={[
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor",
                          "vapor pool import && vapor pool status",
                          "vapor dispatch @api \"fix flaky sync test\"",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "curl",
                    label: "CLI Only",
                    content: (
                      <TerminalFrame
                        title="macOS ARM64 & Linux"
                        commands={[
                          "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh",
                          "vapor pool import && vapor pool ls",
                          "vapor claude   # or vapor codex / vapor agy",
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
                          "vapor",
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div style={{ paddingBottom: "var(--pad-y)" }}>
            <Suspense fallback={<MockupFallback wallpaper="indigo" />}>
              <LiveMockupFrame
                scenarioId="multi-agent-fleet"
                initialThemeId="tokyo-night"
                wallpaper="indigo"
                menuBarStatus="vapor · 4 accounts ready"
              />
            </Suspense>
          </div>
        </div>
      </section>

      {/* 2. CLI Stepper + Architecture Diagram */}
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">How It Works</div>
          <div className="section-head">
            <h2 className="section-title">
              A router your agents and scripts can drive.
            </h2>
            <p className="section-lead">
              Every machine in your fleet can share one <code>vapord</code>{" "}
              pool. Dispatch prompts into organized Rex windows, inspect live
              headroom, redeem resets, and stream structured events. Read our{" "}
              <Link to="/vision" className="sl-link">
                vision for the future
              </Link>
              .
            </p>
          </div>

          <div className="sl-cli-layout">
            <div className="sl-cli-list">
              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Route a prompt into the right project, bucket, and 2-pane split.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor dispatch</span>{" "}
                  <span className="sl-code-flag">@api</span>{" "}
                  <span className="sl-code-str">&quot;fix flaky sync test&quot;</span>
                  {"\n"}
                  <span className="sl-code-out">
                    dispatched task-042 → rex:api/ci (pane 2/2 · claude:max-3)
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Inspect live pool health and 5-hour / weekly headroom.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor pool status</span>
                  {"\n"}
                  <span className="sl-code-ok">● claude:max-3</span>
                  <span className="sl-code-out">   18% 5h · 41% 7d · leased</span>
                  {"\n"}
                  <span className="sl-code-ok">● codex:work</span>
                  <span className="sl-code-out">     12% 5h · reset credit ready</span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Claim an earned reset inline before rotating away.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor pool claim-reset</span>{" "}
                  <span className="sl-code-flag">codex:work</span>
                  {"\n"}
                  <span className="sl-code-ok">✓</span>{" "}
                  <span className="sl-code-out">
                    window restored (0% used · 5h00m remaining)
                  </span>
                </pre>
              </div>

              <div className="sl-cli-item">
                <div className="sl-cli-caption">
                  Stream every handoff and task transition as structured JSON.
                </div>
                <pre className="sl-code-surface">
                  <span className="sl-code-prompt">$ </span>
                  <span className="sl-code-cmd">vapor events</span>{" "}
                  <span className="sl-code-flag">--follow</span>
                  {"\n"}
                  <span className="sl-code-out">
                    19:04:12 task.state_changed {`{"id":"task-042","state":"working"}`}
                  </span>
                  {"\n"}
                  <span className="sl-code-out">
                    19:06:48 handoff.committed {`{"from":"pro-1","to":"pro-2","epoch":4}`}
                  </span>
                </pre>
              </div>

              <div className="cta-row" style={{ marginTop: 6 }}>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "rex-task-dispatch" }}
                  className="btn"
                >
                  <span>Rex Task Dispatch</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "plugins" }}
                  className="btn"
                >
                  <span>Plugins &amp; Hooks</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </div>

            <div>
              <VaporDiagram
                diagram="how-vapor-works"
                theme="light"
                title="How Vapor Works"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3. In-Place Rotation 2D Mockup Showcase */}
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">In-Place PTY Rotation</div>
          <div className="section-head">
            <h2 className="section-title">
              Never lose a coding session to a quota wall.
            </h2>
            <p className="section-lead">
              Live deterministic trace of <code>vapor-pty</code> handling a
              mid-turn 5-hour cap inside Rex—preserving your pane, cursor row,
              scrollback, and anything you typed mid-swap.
            </p>
          </div>

          <Suspense fallback={<MockupFallback wallpaper="sage" />}>
            <LiveMockupFrame
              scenarioId="in-place-rotation"
              initialThemeId="tokyo-night"
              wallpaper="sage"
              startMs={3200}
              menuBarStatus="vapor · rotating pro-1 → pro-2"
            />
          </Suspense>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Never interrupts live work</h3>
              <p>
                Before swapping, Vapor verifies{" "}
                <code>NoStaleOriginalStop</code>. If the original account makes
                progress or renews its window, Vapor cancels the rotation.
              </p>
            </article>
            <article className="col-card">
              <h3>Never drops what you typed</h3>
              <p>
                Prompts queued during a handoff and keystrokes typed while the
                successor boots are drained directly into the active session.
              </p>
            </article>
            <article className="col-card">
              <h3>Credentials stay local</h3>
              <p>
                Vapor never reads, logs, or uploads OAuth tokens. Every account
                stays inside its own native profile directory on your machine.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 4. Earned Reset Claim 2D Mockup Showcase */}
      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Native Zero-Browser Probing</div>
          <div className="section-head">
            <h2 className="section-title">
              Claim earned resets before rotating away.
            </h2>
            <p className="section-lead">
              <code>vapord</code> reads real quota windows via{" "}
              <code>claude -p /usage</code>, <code>codex app-server</code>, and{" "}
              <code>agy usage --json</code>. When an account has an earned reset
              credit, Vapor redeems it inline so your current agent keeps going.
            </p>
          </div>

          <Suspense fallback={<MockupFallback wallpaper="amber" />}>
            <LiveMockupFrame
              scenarioId="codex-reset-claim"
              initialThemeId="tokyo-night"
              wallpaper="amber"
              startMs={2400}
              menuBarStatus="vapor · codex reset credit ready"
            />
          </Suspense>
        </div>
      </section>

      {/* 5. One Architecture. Four Composable Surfaces. */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Composable by Design · Use One Surface or All Four</div>
          <div className="section-head">
            <h2 className="section-title">
              One Architecture. Four Composable Surfaces.
            </h2>
            <p className="section-lead">
              Every layer of Vapor stands on its own and composes cleanly when
              you want the full workflow—from the zero-UI{" "}
              <Link to="/router" className="sl-link">
                Subscription &amp; Device Router
              </Link>{" "}
              and{" "}
              <Link to="/dispatch" className="sl-link">
                Floating Calm Dispatch
              </Link>{" "}
              to{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>{" "}
              and native{" "}
              <Link to="/download" className="sl-link">
                Vapor.app
              </Link>
              .
            </p>
          </div>

          <div className="cols-4">
            {COMPOSABLE_SURFACES.map((surface) => (
              <article key={surface.title} className="col-card">
                <div className="eyebrow-quiet" style={{ marginBottom: 8 }}>
                  {surface.eyebrow}
                </div>
                <h3>
                  <Link to={surface.to} className="sl-link">
                    {surface.title}
                  </Link>
                </h3>
                <p>{surface.desc}</p>
                <div className="col-meta" style={{ marginTop: "auto", paddingTop: 12 }}>
                  <Link to={surface.to} className="sl-link">
                    {surface.cta}
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="cols-4" style={{ marginTop: 28 }}>
            {SUITE_PROJECTS.map((project) => (
              <article key={project.name} className="col-card">
                <h3>
                  {project.internalTo ? (
                    <Link to={project.internalTo} className="sl-link">
                      {project.name}
                    </Link>
                  ) : (
                    <a
                      href={project.href}
                      target="_blank"
                      rel="noreferrer"
                      className="sl-link"
                    >
                      {project.name}
                    </a>
                  )}
                </h3>
                <p>{project.desc}</p>
                <div className="col-meta">{project.meta}</div>
              </article>
            ))}
          </div>

          <div className="cols-4" style={{ marginTop: 28 }}>
            {QUIET_FEATURES.map((item) => (
              <article key={item.title} className="col-card">
                <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <NerdGlyph name={item.icon} size="sm" />
                  <span>{item.title}</span>
                </h3>
                <p>{item.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Closing CTA */}
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Open Source · MIT · Zero Telemetry</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Get Vapor running in thirty seconds.
            </h2>
            <p className="section-lead">
              Free, local-first, and built for long agent runs. Explore{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>
              , read the latest{" "}
              <Link to="/updates" className="sl-link">
                updates
              </Link>
              , or browse the{" "}
              <Link to="/buildlog" className="sl-link">
                buildlog
              </Link>
              .
            </p>
          </div>
          <div className="cta-row">
            <Link to="/download" className="btn btn-primary">
              <span>Download</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/router" className="btn">
              <span>Vapor Router</span>
            </Link>
            <Link to="/dispatch" className="btn">
              <span>Vapor Dispatch</span>
            </Link>
            <Link to="/browser" className="btn">
              <span>Vapor Browser</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
