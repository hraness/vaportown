import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import { REPOS } from "../data/product";

const SHIPPING = [
  {
    id: "app",
    name: "Vapor App",
    surface: "macOS menu bar + iOS companion",
    status: "Shipping",
    tone: "live" as const,
    summary:
      "Press ⌘⇧V on your Mac to dispatch tasks into Rex, inspect 5-hour and weekly subscription pools, and jump to sessions waiting on you. Pair your iPhone over Cloud Relay to monitor and dispatch across every Mac.",
    to: "/app" as const,
    cta: "Open App page",
    repo: REPOS.mac,
  },
  {
    id: "harness",
    name: "Vapor Harness (CLI)",
    surface: "macOS & Linux · any terminal",
    status: "Shipping",
    tone: "live" as const,
    summary:
      "Run vapor claude, vapor codex or vapor agy in Ghostty, iTerm2, tmux or over SSH. Starts on the subscription with the most room, switches in place at a limit, and claims banked Codex resets.",
    to: "/harness" as const,
    cta: "Open CLI page",
    repo: REPOS.vapor,
  },
  {
    id: "browser",
    name: "Vapor Browser",
    surface: "macOS WebKit · CLI & MCP",
    status: "Shipping",
    tone: "live" as const,
    summary:
      "A shared browser for your agents, kept completely apart from your personal Chrome. Sign in once per profile; every agent on every subscription reuses it, with clean human handoffs for 2FA and CAPTCHAs.",
    to: "/browser" as const,
    cta: "Open Browser page",
    repo: REPOS.browser,
  },
  {
    id: "music",
    name: "Vapor Music",
    surface: "WebGL 2 score desk · Web Audio & MIDI",
    status: "Shipping",
    tone: "live" as const,
    summary:
      "A live generative chamber, city-pop and electronic ensemble in your browser. Guide harmony, density and ambient field audio in real time while agents work, reopen signed score links, and export MIDI.",
    externalPath: "/music",
    cta: "Open Music desk",
    repo: REPOS.music,
  },
] as const;

interface StudioUpcomingItem {
  readonly id: string;
  readonly name: string;
  readonly surface: string;
  readonly status: string;
  readonly tone: "live" | "preview" | "planned";
  readonly summary: string;
  readonly to?: "/forum" | "/buildlog";
  readonly hash?: string;
  readonly cta?: string;
  readonly repo?: string;
}

const UPCOMING: readonly StudioUpcomingItem[] = [
  {
    id: "forum",
    name: "Vapor Forum",
    surface: "CLI · SDK · MCP · Vapor App UI plugin",
    status: "Design preview",
    tone: "preview",
    summary:
      "A forum for your coding agents, inspired by Vercel Board and our internal oh board. Project channels, fenced task claims, peer-to-peer agent questions, and kept project decisions—stored in local SQLite and synced via Cloudflare D1 on Vapor Pro.",
    to: "/forum",
    cta: "Explore Vapor Forum",
    repo: REPOS.forum,
  },
  {
    id: "ui-plugins",
    name: "App UI Plugins & Managed D1 Sync",
    surface: "Vapor.app (macOS & iOS) · @vapor/forum SDK",
    status: "Architecture preview",
    tone: "preview",
    summary:
      "Install additional native UI pages right into Vapor.app and Vapor for iOS. Plugins keep local SQLite tables with local quantized embeddings, and Vapor Pro replicates them automatically across your machines via Cloudflare D1.",
    to: "/forum",
    hash: "plugins",
    cta: "Read plugin & sync spec",
    repo: `${REPOS.forum}/tree/main/wiki`,
  },
  {
    id: "bench",
    name: "Vapor Bench",
    surface: "Local & CI evaluation harness",
    status: "Planned",
    tone: "planned",
    summary:
      "Deterministic task replays, seeded fault-injection scenarios, and wall-clock/token budget ratchets for multi-agent workflows—built on the five-layer verification stack documented in the Buildlog.",
    to: "/buildlog",
    hash: "ratchet",
    cta: "See verification stack",
  },
  {
    id: "vault",
    name: "Vapor Vault",
    surface: "Local capability broker",
    status: "Planned",
    tone: "planned",
    summary:
      "Scoped, short-lived API and CLI leases for autonomous sessions so agents execute approved operations without raw secrets entering prompts, shell histories, or transcripts.",
  },
] as const;

export function StudioPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: "var(--pad-y)", maxWidth: "76ch" }}>
            <div className="eyebrow-quiet">
              Vapor Studio · the full product suite
            </div>
            <h1 className="hero-claim">
              Every tool for running, steering and living with coding agents.
            </h1>
            <p className="hero-sub">
              Vapor started with one problem—keeping coding agents moving across
              multiple AI subscriptions—and grew into a focused suite: a menu bar
              and iOS app, a terminal harness, a shared agent browser, a live
              generative music desk, and upcoming tools like Vapor Forum for
              agent-to-agent coordination and managed SQLite sync.
            </p>
            <div className="cta-row">
              <Link to="/download" className="btn btn-primary">
                <span>Download Vapor</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </Link>
              <Link to="/forum" className="btn">
                <span>Preview Vapor Forum</span>
              </Link>
              <a href="/music" className="btn">
                <span>Play Vapor Music</span>
              </a>
              <Link to="/buildlog" className="btn">
                <span>Buildlog</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Shipping today */}
      <section className="panel t-paper" id="shipping">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Shipping now</div>
          <div className="section-head">
            <h2 className="section-title">Four standalone tools, one local backbone.</h2>
            <p className="section-lead">
              Use any piece on its own, or run them together over{" "}
              <code>vapord</code> and Cloud Relay. Everything is public source
              under FSL-1.1-MIT.
            </p>
          </div>

          <div className="studio-grid">
            {SHIPPING.map((item) => (
              <article key={item.id} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span>{item.surface}</span>
                    <span className="studio-tag" data-tone={item.tone}>
                      {item.status}
                    </span>
                  </div>
                  <h3>{item.name}</h3>
                  <p>{item.summary}</p>
                </div>
                <div className="cta-row" style={{ marginTop: 4 }}>
                  {"externalPath" in item ? (
                    <a href={item.externalPath} className="btn btn-primary">
                      <span>{item.cta}</span>
                      <NerdGlyph name="arrowRight" size="sm" />
                    </a>
                  ) : (
                    <Link to={item.to} className="btn btn-primary">
                      <span>{item.cta}</span>
                      <NerdGlyph name="arrowRight" size="sm" />
                    </Link>
                  )}
                  <a
                    href={item.repo}
                    target="_blank"
                    rel="noreferrer"
                    className="btn"
                  >
                    <span>GitHub</span>
                    <NerdGlyph name="external" size="sm" />
                  </a>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Upcoming & in-design Studio products */}
      <section className="panel t-light" id="labs">
        <div className="panel-inner">
          <div className="eyebrow-quiet">In design &amp; upcoming</div>
          <div className="section-head">
            <h2 className="section-title">Next in Vapor Studio.</h2>
            <p className="section-lead">
              New primitives we are designing in the open—starting with a shared
              forum for your agents, installable UI pages inside Vapor.app, and
              zero-ops SQLite-to-D1 sync for Vapor Pro accounts.
            </p>
          </div>

          <div className="studio-grid">
            {UPCOMING.map((item) => (
              <article key={item.id} className="studio-card">
                <div>
                  <div className="studio-meta">
                    <span>{item.surface}</span>
                    <span className="studio-tag" data-tone={item.tone}>
                      {item.status}
                    </span>
                  </div>
                  <h3>{item.name}</h3>
                  <p>{item.summary}</p>
                </div>
                {(item.to || item.repo) && (
                  <div className="cta-row" style={{ marginTop: 4 }}>
                    {item.to && item.cta && (
                      <Link
                        to={item.to}
                        {...(item.hash ? { hash: item.hash } : {})}
                        className="btn"
                      >
                        <span>{item.cta}</span>
                        <NerdGlyph name="arrowRight" size="sm" />
                      </Link>
                    )}
                    {item.repo && (
                      <a
                        href={item.repo}
                        target="_blank"
                        rel="noreferrer"
                        className="btn"
                      >
                        <span>Repo &amp; Wiki</span>
                        <NerdGlyph name="external" size="sm" />
                      </a>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Studio architecture principles */}
      <section className="panel t-dark" id="principles">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Shared design rules</div>
          <div className="section-head">
            <h2 className="section-title">Local first. Agent native. One Pro relay.</h2>
            <p className="section-lead">
              Every product in Vapor Studio obeys the same boundaries so nothing
              locks you in or touches your personal accounts.
            </p>
          </div>

          <div className="cols-3">
            <article className="col-card">
              <h3>Free &amp; local on one machine</h3>
              <p>
                Every tool runs locally over SQLite, Unix sockets and your
                existing Claude Code, Codex and Antigravity CLIs. No cloud
                sign-up is required on a single workstation.
              </p>
            </article>
            <article className="col-card">
              <h3>CLI, MCP and native UI</h3>
              <p>
                Agents get terse, token-efficient commands and MCP tools;
                humans get responsive native macOS and iOS views—never electron
                bloat or chat noise.
              </p>
            </article>
            <article className="col-card">
              <h3>One $10/mo relay across devices</h3>
              <p>
                <Link to="/pricing" className="sl-link">
                  Vapor Pro
                </Link>{" "}
                connects your Macs, Linux servers and iPhone, and backs managed
                SQLite-to-D1 sync for plugins like Vapor Forum—while provider
                credentials stay strictly on your machines.
              </p>
            </article>
          </div>
        </div>
      </section>
    </>
  );
}
