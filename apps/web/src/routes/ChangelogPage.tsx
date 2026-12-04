import { Link } from "@tanstack/react-router";

const RELEASES = [
  {
    version: "v0.2.0",
    date: "4 Dec 2026",
    title: "Self-organizing Rex dispatch, Vapor.app, and live 2D landing mockups",
    items: [
      "Deterministic Rex task dispatch (`vapor dispatch`) with repository resolution, window bucketing (`ci`, `ui`, `auth`, `main`), and a calm `max_panes_per_window = 2` split cap.",
      "Shipped `Vapor.app` (`hraness/vapor-mac`), a native macOS 14+ menu bar companion with live 5h/weekly quota bars, reset countdowns, and handoff notifications.",
      "Shipped `vapor-browser`, a standalone macOS WKWebView browser daemon and MCP server with persistent, isolated profiles shared across coding agents.",
      "Embedded live deterministic 2D Rex & TUI mockups on vapor.town alongside `/updates`, `/vision`, `/changelog`, `/download`, and `/buildlog`.",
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
      "Verified pool ranking, lease conservation, and VT bounds with Lean 4, TLA+, Kani, and seeded DST.",
    ],
  },
] as const;

export function ChangelogPage() {
  return (
    <section className="panel t-paper">
      <div className="panel-inner sl-article" style={{ maxWidth: "78ch" }}>
        <div className="eyebrow-quiet">Changelog · Vapor Suite</div>
        <h1>What’s new in Vapor.</h1>

        {RELEASES.map((release) => (
          <article key={release.version} className="sl-changelog-entry">
            <div className="sl-changelog-date">
              <strong style={{ display: "block", color: "inherit" }}>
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

        <div className="cta-row" style={{ marginTop: 20 }}>
          <Link to="/download" className="btn btn-primary">
            Download latest
          </Link>
          <a
            href="https://github.com/hraness/vapor/releases"
            target="_blank"
            rel="noreferrer"
            className="btn"
          >
            GitHub Releases ↗
          </a>
        </div>
      </div>
    </section>
  );
}
