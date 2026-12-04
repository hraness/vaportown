import { Link } from "@tanstack/react-router";
import { NoiseGradient } from "../components/NoiseGradient";

const RELEASES = [
  {
    version: "v0.2.0",
    date: "4 Dec 2026",
    title: "Self-organizing Rex dispatch, Vapor.app, and Superlogical design language",
    items: [
      "Added deterministic Rex task dispatch (`vapor dispatch`) with repository resolution, window bucketing (`ci`, `ui`, `auth`, `main`), and a calm `max_panes_per_window = 2` split cap.",
      "Shipped `Vapor.app` (`hraness/vapor-mac`), a native macOS 14+ menu bar companion with live 5h/weekly quota bars, reset countdowns, and handoff notifications.",
      "Shipped `vapor-browser`, a standalone macOS WKWebView browser daemon and MCP server with persistent, isolated profiles shared across coding agents.",
      "Added live 2D deterministic Rex & TUI mockups across vapor.town, plus dedicated Updates, Vision, Changelog, and Download surfaces.",
    ],
  },
  {
    version: "v0.1.0",
    date: "18 Nov 2026",
    title: "In-place PTY rotation, native quota probing, and formal verification core",
    items: [
      "Initial release of `vapor` and `vapord` in Rust with in-place PTY handoffs for Claude Code, Codex, and Antigravity.",
      "Added `NoStaleOriginalStop` confirmation guard and queued keystroke preservation across swaps.",
      "Implemented native zero-browser quota probing (`claude -p /usage`, `codex app-server`, `agy usage --json`) and inline Codex reset claims.",
      "Published `OSC 7501` status integration for Rex and Kitty Graphics / Unicode Pool TUI telemetry.",
      "Verified pool ranking, lease conservation, and VT bounds with Lean 4, TLA+, Kani, and seeded DST.",
    ],
  },
] as const;

export function ChangelogPage() {
  return (
    <div className="sl-page">
      <section className="sl-pane">
        <NoiseGradient variant="day" />
        <div className="sl-pane-inner sl-article" style={{ maxWidth: "52rem" }}>
          <div className="sl-eyebrow">Changelog</div>
          <h1>What’s new in Vapor.</h1>
          <p className="sl-lead" style={{ marginBottom: 32 }}>
            Release notes across <code>vapor</code>, <code>Vapor.app</code>,{" "}
            <code>vapor-browser</code>, and <code>vapor.town</code>.
          </p>

          {RELEASES.map((release) => (
            <article key={release.version} className="sl-changelog-entry">
              <div className="sl-changelog-date">
                <strong style={{ color: "var(--color-ink)", display: "block" }}>
                  {release.version}
                </strong>
                <span>{release.date}</span>
              </div>
              <div>
                <h2 style={{ marginTop: 0 }}>{release.title}</h2>
                <ul>
                  {release.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}

          <div className="sl-hero-actions" style={{ justifyContent: "flex-start", marginTop: 20 }}>
            <Link to="/download" className="sl-pill-cta">
              Download latest
            </Link>
            <a
              href="https://github.com/hraness/vapor/releases"
              target="_blank"
              rel="noreferrer"
              className="sl-pill-secondary"
              style={{ padding: "6px 16px", fontSize: 14 }}
            >
              GitHub Releases ↗
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
