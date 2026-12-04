import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { LiveMockupFrame } from "../components/LiveMockupFrame";
import { NoiseGradient } from "../components/NoiseGradient";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporIconMark } from "../components/VaporMark";
import { CANONICAL_VAPOR_ICON_PARAMS } from "../lib/vapor-icon";

const SUITE_PROJECTS = [
  {
    name: "vapor & vapord",
    tag: "hraness/vapor · Rust",
    desc: "Self-organizing Rex task dispatcher, in-place PTY session rotator, Pool TUI, and shared multi-machine daemon.",
    href: "https://github.com/hraness/vapor",
  },
  {
    name: "Vapor.app",
    tag: "hraness/vapor-mac · Swift",
    desc: "Native macOS 14+ menu bar companion for live quota bars, reset countdowns, and handoff notifications.",
    href: "https://github.com/hraness/vapor-mac",
  },
  {
    name: "vapor-browser",
    tag: "hraness/vapor-browser · Swift",
    desc: "Agent-agnostic macOS WKWebView browser daemon and MCP server with persistent, isolated profiles across rotations.",
    href: "https://github.com/hraness/vapor-browser",
  },
  {
    name: "vapor-plugin-claude-reset",
    tag: "hraness/vapor-plugin-claude-reset · Swift",
    desc: "Optional macOS WebKit plugin that redeems earned Claude usage resets inside isolated per-account data stores.",
    href: "https://github.com/hraness/vapor-plugin-claude-reset",
  },
  {
    name: "vapor-diagrams",
    tag: "hraness/vapor-diagrams · TypeScript",
    desc: "Zero-dependency inline SVG diagram engine built on OpenMono Nerd metrics for docs, READMEs, and technical writing.",
    href: "https://github.com/hraness/vapor-diagrams",
  },
  {
    name: "vapor.town",
    tag: "hraness/vaportown · Cloudflare Workers",
    desc: "Documentation, updates, raw Markdown endpoints (/docs/*.md, /llms.txt), and the deterministic 2D/3D mockup studio.",
    href: "https://github.com/hraness/vaportown",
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
    desc: "Reads real quota windows from claude -p /usage, codex app-server, and agy usage --json.",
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
    desc: "Subscribe to limit_hit, handoff_committed, and reset_eligible via simple plugin.toml hooks.",
  },
] as const;

export function HomePage() {
  return (
    <div className="sl-page">
      {/* 1. Hero Pane */}
      <section className="sl-pane sl-hero">
        <NoiseGradient variant="day" />
        <div className="sl-pane-inner">
          <div className="sl-hero-head">
            <div className="sl-hero-badge">
              <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={26} />
              <span>Vapor</span>
            </div>

            <h1 className="sl-display">
              Meet Vapor. The calm, continuous layer for coding agents.
            </h1>

            <div className="sl-hero-actions">
              <Link to="/download" className="sl-pill-cta sl-pill-cta-lg">
                <span>Download</span>
              </Link>
              <Link
                to="/docs/$slug"
                params={{ slug: "getting-started" }}
                className="sl-pill-secondary"
              >
                <span>Docs</span>
              </Link>
            </div>

            <div className="sl-platform-strip">
              <span className="sl-platform-item">
                <NerdGlyph name="terminal" size="sm" />
                <span>macOS 14+</span>
              </span>
              <span className="sl-platform-item">
                <NerdGlyph name="linux" size="sm" />
                <span>Linux x86_64 &amp; ARM64</span>
              </span>
              <span className="sl-platform-item">
                <NerdGlyph name="layers" size="sm" />
                <span>Built for Rex</span>
              </span>
              <span className="sl-platform-item">
                <NerdGlyph name="rust" size="sm" />
                <span>MIT Open Source</span>
              </span>
            </div>
          </div>

          <LiveMockupFrame
            scenarioId="multi-agent-fleet"
            initialThemeId="tokyo-night"
            wallpaper="indigo"
            menuBarStatus="vapor · 4 accounts ready"
          />
        </div>
      </section>

      {/* 2. Editorial Statement Pane */}
      <section className="sl-pane">
        <div className="sl-pane-inner sl-pane-narrow">
          <p className="sl-statement">
            Vapor is a self-organizing Rex task dispatcher and in-place
            subscription router built for long, uninterrupted agent runs.
          </p>
          <p className="sl-statement sl-statement-muted">
            Pool your local Claude Code, Codex, and Antigravity accounts behind
            one command. Throw prompts into calm split panes, redeem earned
            resets automatically, and swap across quota walls without ever
            losing your place.
          </p>
        </div>
      </section>

      {/* 3. Every Machine, One Pool */}
      <section className="sl-pane">
        <div className="sl-pane-inner">
          <h2 className="sl-h2">
            Every machine in your fleet, sharing one pool.
          </h2>
          <p className="sl-lead">
            Your agents run across laptops, build boxes, and remote dev hosts.
            Vapor coordinates leases, quota windows, and handoffs through one
            lightweight daemon so no two machines collide on the same account.
          </p>

          <div className="sl-two-col">
            <div>
              <h3 className="sl-h3">In-Place Router</h3>
              <p className="sl-body">
                Start any session with <code>vapor claude</code>,{" "}
                <code>vapor codex</code>, or <code>vapor agy</code>. When a
                5-hour or weekly cap hits, Vapor stages the transcript and
                queued input, verifies the original process has not recovered,
                and swaps the replacement child into the exact same pane.
              </p>
            </div>
            <div>
              <h3 className="sl-h3">Shared Pool Daemon</h3>
              <p className="sl-body">
                Run <code>vapord</code> locally or on a home server over HTTP,
                WebSocket (<code>/v1/events</code>), or Unix socket. Every lease
                carries a monotonic fencing token so concurrent agents pick the
                freshest ready account cleanly.
              </p>
            </div>
          </div>

          <p className="sl-body" style={{ marginTop: 28 }}>
            Subscription routing is the first layer of a calmer agent workspace.
            Read about why, and what is coming next, in our{" "}
            <Link to="/vision" className="sl-link">
              vision for the future
            </Link>
            .
          </p>
        </div>
      </section>

      {/* 4. A Router Your Agents and Scripts Can Drive */}
      <section className="sl-pane">
        <div className="sl-pane-inner">
          <h2 className="sl-h2">
            A router your agents and scripts can drive.
          </h2>
          <p className="sl-lead">
            Dispatch tasks into organized Rex windows, inspect live quota
            windows, redeem resets, and stream lifecycle events from any shell
            or agent.
          </p>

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

              <div className="sl-hero-actions" style={{ justifyContent: "flex-start", marginTop: 6 }}>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "rex-task-dispatch" }}
                  className="sl-link"
                  style={{ fontSize: 14, fontWeight: 500 }}
                >
                  Rex Task Dispatch →
                </Link>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "plugins" }}
                  className="sl-link"
                  style={{ fontSize: 14, fontWeight: 500 }}
                >
                  Plugins &amp; Hooks →
                </Link>
              </div>
            </div>

            <div>
              <VaporDiagram
                diagram="how-vapor-works"
                theme="light"
                title="How Vapor routes tasks and swaps sessions in place"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. In-Place Rotation 2D Mockup Showcase */}
      <section className="sl-pane">
        <div className="sl-pane-inner">
          <h2 className="sl-h2">
            Never lose a coding session to a quota wall.
          </h2>
          <p className="sl-lead">
            Watch a live deterministic trace of <code>vapor-pty</code> handling
            a mid-turn rate limit inside Rex—preserving your pane, cursor row,
            scrollback, and anything you typed mid-swap.
          </p>

          <div style={{ marginTop: 28 }}>
            <LiveMockupFrame
              scenarioId="in-place-rotation"
              initialThemeId="tokyo-night"
              wallpaper="sage"
              startMs={3200}
              menuBarStatus="vapor · rotating pro-1 → pro-2"
            />
          </div>

          <div className="sl-two-col">
            <div>
              <h3 className="sl-h3">Never interrupts live work</h3>
              <p className="sl-body">
                Before swapping, Vapor enters <code>confirming_original</code>{" "}
                and checks whether the original account made progress or renewed
                its window (<code>NoStaleOriginalStop</code>). If it did, Vapor
                cancels the rotation and leaves your running agent untouched.
              </p>
            </div>
            <div>
              <h3 className="sl-h3">Never drops what you typed</h3>
              <p className="sl-body">
                Prompts queued during a handoff—and keystrokes typed while the
                replacement process boots—are drained directly into the active
                successor so your conversation stays continuous.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Earned Reset Claim 2D Mockup Showcase */}
      <section className="sl-pane">
        <div className="sl-pane-inner">
          <h2 className="sl-h2">
            Claim earned resets before rotating away.
          </h2>
          <p className="sl-lead">
            <code>vapord</code> probes live usage windows natively without
            scraping a browser. When an account has an earned reset credit,
            Vapor claims it inline so your current agent keeps going.
          </p>

          <div style={{ marginTop: 28 }}>
            <LiveMockupFrame
              scenarioId="codex-reset-claim"
              initialThemeId="tokyo-night"
              wallpaper="amber"
              startMs={2400}
              menuBarStatus="vapor · codex reset credit ready"
            />
          </div>
        </div>
      </section>

      {/* 7. The Vapor Suite */}
      <section className="sl-pane">
        <div className="sl-pane-inner">
          <h2 className="sl-h2">Made for the whole Vapor suite.</h2>
          <p className="sl-lead">
            Small, sharp, local-first tools that work on their own and fit
            together cleanly over plain CLI commands, HTTP, and MCP.
          </p>

          <div className="sl-two-col" style={{ gap: 12 }}>
            {SUITE_PROJECTS.map((project) => (
              <a
                key={project.name}
                href={project.href}
                target="_blank"
                rel="noreferrer"
                className="sl-suite-card"
              >
                <span className="sl-suite-tag">{project.tag}</span>
                <span className="sl-h3" style={{ margin: 0 }}>
                  {project.name}
                </span>
                <span className="sl-body">{project.desc}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Deep Process Integration + 4x2 Quiet Grid */}
      <section className="sl-pane">
        <div className="sl-pane-inner">
          <h2 className="sl-h2">Deep process integration.</h2>
          <p className="sl-lead">
            Open terminal protocols, deterministic state machines, and zero
            fragile screen-scraping heuristics.
          </p>

          <div className="sl-two-col">
            <div>
              <h3 className="sl-h3">Native Program Status (OSC 7501)</h3>
              <p className="sl-body">
                Vapor emits structured working, waiting, blocked, and done
                states directly to Rex tabs, session pickers, and mobile
                notifications so blocked agents surface immediately.
              </p>
            </div>
            <div>
              <h3 className="sl-h3">Formally Verified Core</h3>
              <p className="sl-body">
                Pool selection, fencing-token lease conservation, and PTY grid
                bounds are verified with Lean 4 proofs, TLA+ models, Kani, and
                seeded deterministic simulation tests.{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "verification" }}
                  className="sl-link"
                >
                  Read the verification guide
                </Link>
                .
              </p>
            </div>
          </div>

          <div className="sl-four-grid">
            {QUIET_FEATURES.map((item) => (
              <div key={item.title} className="sl-feature-tile">
                <div className="sl-feature-icon">
                  <NerdGlyph name={item.icon} size="md" />
                </div>
                <div className="sl-feature-title">{item.title}</div>
                <div className="sl-feature-desc">{item.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Closing CTA Pane */}
      <section className="sl-pane" style={{ textAlign: "center" }}>
        <NoiseGradient variant="warm" />
        <div className="sl-pane-inner sl-hero-head" style={{ marginBottom: 0 }}>
          <h2 className="sl-h2" style={{ maxWidth: "18ch" }}>
            Get Vapor running in thirty seconds.
          </h2>
          <p className="sl-lead" style={{ marginTop: 0 }}>
            Free, open source, and local-first. No account required.
          </p>
          <div className="sl-hero-actions">
            <Link
              to="/docs/$slug"
              params={{ slug: "getting-started" }}
              className="sl-pill-secondary"
            >
              <span>Docs</span>
            </Link>
            <Link to="/download" className="sl-pill-cta sl-pill-cta-lg">
              <span>Download</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
