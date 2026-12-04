import { useState } from "react";
import { Link } from "@tanstack/react-router";

export function UpdatesPage() {
  const [activeId, setActiveId] = useState<"vapor-0-2" | "in-place-pty-router">(
    "vapor-0-2",
  );

  return (
    <>
      <section className="panel t-paper">
        <div className="panel-inner sl-article">
          <div className="eyebrow-quiet">Updates · vapor.town</div>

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

              <h2>What is available</h2>
              <p>
                <strong>vapor &amp; vapord (v0.2).</strong> Throw a prompt at{" "}
                <code>vapor dispatch @project &quot;fix flaky CI&quot;</code>{" "}
                and Vapor’s deterministic router resolves the repository,
                classifies the window bucket (<code>ci</code>, <code>ui</code>,{" "}
                <code>auth</code>, <code>main</code>), respects a calm{" "}
                <code>max_panes_per_window = 2</code> split cap, and spawns your
                agent inside Rex—while keeping subscription routing standalone
                for Ghostty, Kitty, iTerm2, or any POSIX terminal.
              </p>
              <p>
                <strong>Vapor.app for macOS.</strong> Our native Swift menu bar
                companion shows live 5-hour and weekly quota bars, reset
                countdowns, and handoff notifications at a glance.
              </p>
              <p>
                <strong>vapor-browser.</strong> A standalone macOS{" "}
                <code>WKWebView</code> browser daemon and MCP server that lets
                all of your coding agents share persistent, isolated browser
                profiles across tools, sessions, and account rotations.
              </p>

              <h2>What it costs</h2>
              <p>
                Nothing. The entire Vapor suite is free, MIT-licensed open
                source. You do not need an account, there is no cloud proxy, and
                there is zero telemetry.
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
              <p>
                Instead, Vapor wraps the CLI inside a lightweight Rust PTY
                supervisor (<code>vapor-pty</code>) and sets only the native
                profile directory environment variable when spawning a child
                process. Vapor never reads, logs, or transmits your tokens—and
                before swapping, verifies <code>NoStaleOriginalStop</code> so
                live work is never interrupted.
              </p>
            </>
          )}

          <div
            style={{
              marginTop: 32,
              paddingTop: 20,
              borderTop: "1px solid var(--rule)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
            }}
          >
            <span style={{ fontSize: 12, color: "var(--muted)" }}>
              {activeId === "vapor-0-2" ? "Previous article" : "Latest article"}
            </span>
            <button
              type="button"
              className="btn"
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
    </>
  );
}
