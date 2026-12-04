import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { NoiseGradient } from "../components/NoiseGradient";

const ARTICLES = [
  {
    id: "vapor-0-2",
    title: "Vapor 0.2: Self-organizing Rex dispatch and the whole suite",
    author: "hraness",
    date: "4 December 2026",
  },
  {
    id: "in-place-pty-router",
    title: "Why we built an in-place PTY router instead of an HTTP proxy",
    author: "hraness",
    date: "18 November 2026",
  },
] as const;

export function UpdatesPage() {
  const [activeId, setActiveId] = useState<(typeof ARTICLES)[number]["id"]>(
    "vapor-0-2",
  );

  return (
    <div className="sl-page">
      <section className="sl-pane">
        <NoiseGradient variant="day" />
        <div className="sl-pane-inner sl-article">
          <div className="sl-eyebrow">Updates</div>

          {activeId === "vapor-0-2" ? (
            <>
              <h1>
                Vapor 0.2: Self-organizing Rex dispatch and the whole suite
              </h1>
              <div className="sl-byline">
                <span>hraness</span>
                <span>·</span>
                <span>4 December 2026</span>
              </div>

              <p>
                Today we are releasing Vapor 0.2, bringing self-organizing{" "}
                <a
                  href="https://www.superlogical.com/rex"
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                >
                  Rex
                </a>{" "}
                task dispatch, our native macOS menu bar companion{" "}
                <code>Vapor.app</code>, and a unified local-first suite for
                running Claude Code, Codex, and Antigravity across long coding
                sessions. You can{" "}
                <Link to="/download" className="sl-link">
                  install it now
                </Link>
                .
              </p>

              <p>
                We built Vapor because long-running coding agents kept hitting
                the same two walls: 5-hour and weekly quota caps that broke
                momentum mid-task, and terminal sprawl across half a dozen
                panes, machines, and browser profiles.
              </p>

              <h2>What is available</h2>
              <p>
                <strong>vapor &amp; vapord (v0.2).</strong> Throw a prompt at{" "}
                <code>vapor dispatch @project &quot;fix flaky CI&quot;</code>{" "}
                and Vapor’s deterministic router resolves the repository,
                classifies the window bucket (<code>ci</code>, <code>ui</code>,{" "}
                <code>auth</code>, <code>main</code>), respects a calm{" "}
                <code>max_panes_per_window = 2</code> split cap, and spawns your
                agent inside Rex—while keeping subscription routing completely
                independent for Ghostty, Kitty, iTerm2, or any POSIX terminal.
              </p>
              <p>
                <strong>Vapor.app for macOS.</strong> Our native Swift menu bar
                companion shows live 5-hour and weekly quota bars, reset
                countdowns, and handoff notifications at a glance, without
                opening a terminal window.
              </p>
              <p>
                <strong>vapor-browser.</strong> A standalone macOS{" "}
                <code>WKWebView</code> browser daemon and MCP server that lets
                all of your coding agents share persistent, isolated browser
                profiles across tools, sessions, and account rotations.
              </p>
              <p>
                <strong>vapor-plugin-claude-reset &amp; vapor-diagrams.</strong>{" "}
                Optional companions for redeeming earned Claude usage resets in
                isolated WebKit data stores and rendering zero-dependency inline
                SVG diagrams for technical docs and READMEs.
              </p>

              <h2>Built to be driven by agents and scripts</h2>
              <p>
                Every action in Vapor is available from the command line and
                emits structured JSON events. Agents can dispatch sibling tasks,
                query pool headroom, claim earned Codex resets inline, and
                publish live status via <code>OSC 7501</code>.
              </p>

              <pre className="sl-code-surface" style={{ margin: "20px 0" }}>
                <span className="sl-code-prompt">$ </span>
                <span className="sl-code-cmd">vapor dispatch</span>{" "}
                <span className="sl-code-flag">@api</span>{" "}
                <span className="sl-code-str">&quot;fix flaky sync test&quot;</span>
                {"\n"}
                <span className="sl-code-prompt">$ </span>
                <span className="sl-code-cmd">vapor pool status</span>
                {"\n"}
                <span className="sl-code-prompt">$ </span>
                <span className="sl-code-cmd">vapor pool claim-reset</span>{" "}
                <span className="sl-code-flag">codex:work</span>
              </pre>

              <h2>What it costs</h2>
              <p>
                Nothing. The entire Vapor suite is free, MIT-licensed open
                source. You do not need an account. There is no cloud proxy, no
                telemetry, and no tracking of your sessions, prompts, or OAuth
                tokens. Your accounts stay in their native directories on your
                own machines.
              </p>

              <h2>What is next</h2>
              <p>
                Next we are expanding cross-host dispatch over Tailscale and
                SSH, tightening deterministic simulation coverage across every
                provider transition, and continuing to refine the Rex + Vapor
                workflow so managing ten parallel agents feels as calm as
                editing one file.
              </p>
            </>
          ) : (
            <>
              <h1>
                Why we built an in-place PTY router instead of an HTTP proxy
              </h1>
              <div className="sl-byline">
                <span>hraness</span>
                <span>·</span>
                <span>18 November 2026</span>
              </div>

              <p>
                When people first hear about subscription pooling for coding
                agents, the obvious architecture is an HTTP reverse proxy that
                intercepts API traffic and swaps bearer tokens on 429 responses.
                We intentionally did not build that.
              </p>

              <h2>Credentials should never leave their native directories</h2>
              <p>
                Claude Code, Codex, and Antigravity each manage their own local
                session state, OAuth refresh flows, and workspace metadata.
                Parsing or proxying those tokens creates a fragile security
                surface and breaks whenever a provider updates its wire format.
              </p>
              <p>
                Instead, Vapor wraps the CLI inside a lightweight Rust PTY
                supervisor (<code>vapor-pty</code>) and sets only the native
                profile directory environment variable when spawning a child
                process. Vapor never reads, logs, or transmits your tokens.
              </p>

              <h2>Calm panes and verified handoffs</h2>
              <p>
                When a rate limit hits, <code>vapor-pty</code> enters{" "}
                <code>confirming_original</code> and verifies{" "}
                <code>NoStaleOriginalStop</code>—making sure the running agent
                did not finish its turn or renew its window before swapping.
                Once confirmed, it drains any keystrokes you typed mid-swap and
                replaces the child inside the exact same pane so your
                scrollback, split layout, and Rex mobile view never jump.
              </p>
            </>
          )}

          <div
            style={{
              marginTop: 40,
              paddingTop: 24,
              borderTop: "0.5px solid var(--color-rule)",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span className="sl-body" style={{ fontSize: 13.5 }}>
              {activeId === "vapor-0-2" ? "Previous article" : "Latest article"}
            </span>
            <button
              type="button"
              className="sl-chip-btn"
              onClick={() =>
                setActiveId(
                  activeId === "vapor-0-2"
                    ? "in-place-pty-router"
                    : "vapor-0-2",
                )
              }
            >
              {activeId === "vapor-0-2"
                ? "Why we built an in-place PTY router →"
                : "← Vapor 0.2: Self-organizing Rex dispatch"}
            </button>
          </div>
        </div>
      </section>

      <section className="sl-pane sl-pane-tight">
        <div className="sl-pane-inner">
          <div className="sl-download-grid">
            <div className="sl-download-card">
              <div className="sl-h3" style={{ margin: 0 }}>
                macOS
              </div>
              <p className="sl-body">
                Vapor.app menu bar companion + CLI. Requires macOS 14 or later.
              </p>
              <div>
                <Link to="/download" className="sl-pill-cta">
                  Download
                </Link>
              </div>
            </div>
            <div className="sl-download-card">
              <div className="sl-h3" style={{ margin: 0 }}>
                Linux &amp; Cargo
              </div>
              <p className="sl-body">
                Prebuilt binaries for Linux x86_64 &amp; ARM64, or build from
                source with Cargo.
              </p>
              <div>
                <Link to="/download" className="sl-pill-secondary" style={{ padding: "6px 16px", fontSize: 14 }}>
                  Install CLI
                </Link>
              </div>
            </div>
            <div className="sl-download-card">
              <div className="sl-h3" style={{ margin: 0 }}>
                Shared Pool
              </div>
              <p className="sl-body">
                Run <code>vapord</code> on a home server or dev box to share one
                pool across machines.
              </p>
              <div>
                <Link
                  to="/docs/$slug"
                  params={{ slug: "architecture" }}
                  className="sl-pill-secondary"
                  style={{ padding: "6px 16px", fontSize: 14 }}
                >
                  Read Docs
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
