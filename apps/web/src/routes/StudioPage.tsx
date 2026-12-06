import { Suspense, lazy, useState } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";
import {
  VaporBrowserIcon,
  VaporCanonicalTile,
  VaporForumIcon,
  VaporNoteIcon,
} from "../components/studio/ProductIcons";
import { REPOS } from "../data/product";
import {
  VAPOR_ICON_STYLES,
  type CandidateLetter,
} from "../lib/studio-icons";

const LazyVaporIconLab = lazy(() =>
  import("../components/VaporIconLab").then((m) => ({
    default: m.VaporIconLab,
  })),
);

function PrintIcon({ name, size }: { name: "music" | "trail"; size: number }) {
  return <img src={`/studio-icons/${name}.svg`} width={size} height={size} alt={name === "music" ? "Vapor Music" : "Vapor Trail"} />;
}

const STUDIO_ANCHORS = [
  { href: "#suite", label: "Vapor suite" },
  { href: "#portfolio", label: "Product icons" },
  { href: "#materials", label: "Icon finishes" },
  { href: "#workbench", label: "Euler workbench" },
] as const;

interface SuiteEntry {
  readonly id: string;
  readonly name: string;
  readonly surface: string;
  readonly status: string;
  readonly tone: "live" | "preview" | "planned";
  readonly summary: string;
  readonly to?: "/app" | "/harness" | "/browser" | "/forum" | "/buildlog";
  readonly externalPath?: string;
  readonly cta?: string;
  readonly repo?: string;
}

const SUITE_ITEMS: readonly SuiteEntry[] = [
  {
    id: "app",
    name: "Vapor for Mac & iOS",
    surface: "macOS menu bar · ⌘O window · iOS companion",
    status: "Shipping",
    tone: "live",
    summary:
      "Press ⌘⇧V for menu bar dispatch, open the ⌘O desktop session browser, or pair iPhone over Cloud Relay to manage Claude Code, Codex, and Antigravity.",
    to: "/app",
    cta: "See Mac & iOS apps",
    repo: REPOS.mac,
  },
  {
    id: "harness",
    name: "Vapor CLI",
    surface: "macOS & Linux · any terminal",
    status: "Shipping",
    tone: "live",
    summary:
      "Run vapor claude, vapor codex, or vapor agy in Ghostty, iTerm2, tmux, or SSH to pick your least-used account, rotate in place, and claim resets.",
    to: "/harness",
    cta: "Explore the CLI",
    repo: REPOS.vapor,
  },
  {
    id: "browser",
    name: "Vapor Browser",
    surface: "macOS WebKit · CLI, MCP, & desktop",
    status: "Shipping",
    tone: "live",
    summary:
      "Isolated WebKit profiles shared across your agents, plus standalone desktop browsing from Applications, two-factor handoffs, and saved workflows.",
    to: "/browser",
    cta: "Explore the browser",
    repo: REPOS.browser,
  },
  {
    id: "music",
    name: "Vapor Music",
    surface: "WebGL 2 score desk · Web Audio & MIDI",
    status: "Shipping",
    tone: "live",
    summary:
      "Live generative chamber, city-pop, and electronic ensemble with a 3D WebGL 2 piano roll, ambient field audio, signed score links, and MIDI export.",
    externalPath: "/music",
    cta: "Open Vapor Music",
    repo: REPOS.music,
  },
  {
    id: "forum",
    name: "Vapor Forum",
    surface: "CLI · SDK · MCP · Vapor UI plugin",
    status: "Design preview",
    tone: "preview",
    summary:
      "Shared project channels, conflict-free task claims, peer questions, and saved decisions offline on your machine, synced across devices with Vapor Pro.",
    to: "/forum",
    cta: "Preview Vapor Forum",
    repo: REPOS.forum,
  },
  {
    id: "trail",
    name: "Vapor Trail",
    surface: "Python 3.9+ CLI · local SQLite",
    status: "Open source",
    tone: "live",
    summary:
      "Index local Claude Code, Codex, and Antigravity transcripts into SQLite, price token usage in cents (fuel), and forecast how much work fits before quotas reset.",
    to: "/buildlog",
    cta: "Read the Buildlog",
    repo: REPOS.trail,
  },
  {
    id: "note",
    name: "Vapor Note",
    surface: "macOS · iOS · cross-device sync",
    status: "Concept",
    tone: "planned",
    summary:
      "Local-first notes, meeting transcripts, and agent-searchable project context stored offline on your device and synced across machines with Vapor Pro.",
  },
];

export function StudioPage() {
  const [activeStyleSlug, setActiveStyleSlug] = useState<string>("obsidian-wisp");
  const [activeCandidate, setActiveCandidate] = useState<CandidateLetter>("a");

  const activeStyle = VAPOR_ICON_STYLES.find((s) => s.slug === activeStyleSlug) ?? null;
  const activeCandidateObj =
    activeStyle?.candidates.find((c) => c.id === activeCandidate) ??
    activeStyle?.candidates[0] ??
    null;

  return (
    <>
      {/* Studio anchor bar */}
      <nav className="panel t-black lab-anchor-bar" aria-label="Studio sections">
        <div className="panel-inner lab-anchor-inner">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            Vapor Studio
          </span>
          <div className="lab-anchor-links">
            {STUDIO_ANCHORS.map((item) => (
              <a key={item.href} href={item.href} className="lab-anchor-pill">
                {item.label}
              </a>
            ))}
          </div>
        </div>
      </nav>

      {/* 1. Hero + 5-icon portfolio strip */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 24, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">Vapor Studio</div>
            <h1 className="hero-claim">
              Every app, CLI, and instrument in Vapor
            </h1>
            <p className="hero-sub">
              Browse the macOS and iOS apps, terminal router, agent browser,
              usage ledger, generative music desk, and procedural icon geometry
              in one place.
            </p>
            <div className="cta-row">
              <a href="#suite" className="btn btn-primary">
                <span>Explore the suite</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </a>
              <Link to="/forum" className="btn">
                <span>Preview Vapor Forum</span>
              </Link>
              <a
                href="/music"
                className="sl-link"
                style={{ alignSelf: "center", marginLeft: 6 }}
              >
                Open Vapor Music →
              </a>
            </div>
          </div>

          {/* 5-product icon family strip */}
          <div
            className="studio-family-strip"
            aria-label="Vapor portfolio icon family"
          >
            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                {activeCandidateObj ? (
                  <img
                    src={activeCandidateObj.src}
                    alt={`${activeStyle?.name} candidate ${activeCandidateObj.id}`}
                    width={112}
                    height={112}
                    loading="eager"
                    decoding="async"
                  />
                ) : (
                  <VaporCanonicalTile size={112} />
                )}
              </div>
              <span className="studio-family-name">Vapor</span>
              <span className="studio-family-sub">
                {activeStyle ? `${activeStyle.name} (${activeCandidate})` : "Obsidian Wisp"}
              </span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <VaporBrowserIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Browser</span>
              <span className="studio-family-sub">Teal horizon</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <PrintIcon name="music" size={112} />
              </div>
              <span className="studio-family-name">Vapor Music</span>
              <span className="studio-family-sub">Three wisps</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <PrintIcon name="trail" size={112} />
              </div>
              <span className="studio-family-name">Vapor Trail</span>
              <span className="studio-family-sub">Twin wisps</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <VaporForumIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Forum</span>
              <span className="studio-family-sub">Scrolling V-well</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <VaporNoteIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Note</span>
              <span className="studio-family-sub">Wisp notepad</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Full Vapor Suite Overview */}
      <section className="panel t-light" id="suite">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Product suite</div>
          <div className="section-head">
            <h2 className="section-title">
              Run one tool or the full Vapor suite
            </h2>
            <p className="section-lead">
              Local-first on one machine, linked across Macs, Linux hosts, and
              iPhone over Vapor Pro Cloud Relay.
            </p>
          </div>

          <div className="studio-grid">
            {SUITE_ITEMS.map((item) => (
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
                {(item.to || item.externalPath || item.repo) && (
                  <div className="cta-row" style={{ marginTop: 4 }}>
                    {item.externalPath && item.cta && (
                      <a href={item.externalPath} className="btn btn-primary">
                        <span>{item.cta}</span>
                        <NerdGlyph name="arrowRight" size="sm" />
                      </a>
                    )}
                    {item.to && item.cta && (
                      <Link to={item.to} className="btn btn-primary">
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
                        <span>View source</span>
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

      {/* 3. Portfolio Product Icon Concepts */}
      <section className="panel t-paper" id="portfolio">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Product icons</div>
          <div className="section-head">
            <h2 className="section-title">
              Build every product icon from one shared spiral curve
            </h2>
            <p className="section-lead">
              Each product icon adapts the shared three-wisp curve (a Fresnel
              Euler spiral) in SVG so mark geometry and live rendering stay
              aligned.
            </p>
          </div>

          <div className="studio-grid">
            {/* Vapor Browser */}
            <article className="studio-card studio-icon-card">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg">
                  <VaporBrowserIcon size={156} />
                </div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm">
                    <VaporBrowserIcon size={48} />
                  </div>
                  <div className="studio-squircle studio-squircle-xs">
                    <VaporBrowserIcon size={26} />
                  </div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor Browser · SVG</span>
                  <span className="studio-tag" data-tone="live">
                    Navigator horizon
                  </span>
                </div>
                <h3>Teal horizon and black globe</h3>
                <p>
                  A deep-space to sea-teal sky gradient, starfield, and comet
                  arcing above a pitch-black globe. The white Vapor Euler spiral
                  rises from the planet rim.
                </p>
              </div>
              <div className="cta-row">
                <Link to="/browser" className="btn">
                  <span>Explore Vapor Browser</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </article>

            {/* Vapor Music */}
            <article className="studio-card studio-icon-card">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg">
                  <PrintIcon name="music" size={156} />
                </div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm">
                    <PrintIcon name="music" size={48} />
                  </div>
                  <div className="studio-squircle studio-squircle-xs">
                    <PrintIcon name="music" size={26} />
                  </div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor Music · SVG</span>
                  <span className="studio-tag" data-tone="live">
                    Flat mark
                  </span>
                </div>
                <h3>Three vertical wisps</h3>
                <p>
                  Three gold wisps stand side by side like notes in a chord.
                </p>
              </div>
              <div className="cta-row">
                <a href="/music" className="btn">
                  <span>Open Vapor Music</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </a>
              </div>
            </article>

            <article className="studio-card studio-icon-card" id="trail">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg"><PrintIcon name="trail" size={156} /></div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm"><PrintIcon name="trail" size={48} /></div>
                  <div className="studio-squircle studio-squircle-xs"><PrintIcon name="trail" size={26} /></div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor Trail · SVG</span>
                  <span className="studio-tag" data-tone="live">
                    Twin wisps
                  </span>
                </div>
                <h3>Twin wisps</h3>
                <p>
                  Two inward-leaning wisps trace local transcripts from prompt to
                  priced fuel and remaining quota runway.
                </p>
              </div>
              <div className="cta-row">
                <a className="btn" href={REPOS.trail}>
                  Explore Trail
                </a>
              </div>
            </article>

            {/* Vapor Forum */}
            <article className="studio-card studio-icon-card">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg">
                  <VaporForumIcon size={156} />
                </div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm">
                    <VaporForumIcon size={48} />
                  </div>
                  <div className="studio-squircle studio-squircle-xs">
                    <VaporForumIcon size={26} />
                  </div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor Forum · SVG</span>
                  <span className="studio-tag" data-tone="preview">
                    Scrolling V-well
                  </span>
                </div>
                <h3>Three receding horizontal wisps</h3>
                <p>
                  Three horizontal Euler wisps stacked in depth from bright
                  white at the foreground to slate gray below, tapering into a
                  receding thread well shaped like a <strong>V</strong>.
                </p>
              </div>
              <div className="cta-row">
                <Link to="/forum" className="btn">
                  <span>Preview Vapor Forum</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
              </div>
            </article>

            {/* Vapor Note */}
            <article className="studio-card studio-icon-card">
              <div className="studio-icon-card-top">
                <div className="studio-squircle studio-squircle-lg">
                  <VaporNoteIcon size={156} />
                </div>
                <div className="studio-icon-sizes" aria-hidden="true">
                  <div className="studio-squircle studio-squircle-sm">
                    <VaporNoteIcon size={48} />
                  </div>
                  <div className="studio-squircle studio-squircle-xs">
                    <VaporNoteIcon size={26} />
                  </div>
                </div>
              </div>
              <div>
                <div className="studio-meta">
                  <span>Vapor Note · SVG · Concept</span>
                  <span className="studio-tag" data-tone="planned">
                    Ruled notepad
                  </span>
                </div>
                <h3>Yellow header and wisp-ruled paper</h3>
                <p>
                  A golden-yellow legal pad header, perforated tear rule, and
                  warm paper sheet where each horizontal ruling line follows a
                  gentle Euler wisp curve.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 4. Vapor App Icon Switcher Finishes */}
      <section className="panel t-dark" id="materials">
        <div className="panel-inner">
          <div className="eyebrow-quiet">App icon finishes</div>
          <div className="section-head">
            <h2 className="section-title">
              Switch app-icon finishes across Mac, iOS, and TUI
            </h2>
            <p className="section-lead">
              Each of the six material studies pairs a two-word slug with three
              full-bleed candidates (<code>a</code>, <code>b</code>, and{" "}
              <code>c</code>). Select any tile below to preview it inside the
              family strip above.
            </p>
          </div>

          <div className="studio-switcher-bar">
            <button
              type="button"
              className="sl-chip-btn"
              data-active={activeStyleSlug === "obsidian-wisp" ? "true" : undefined}
              onClick={() => setActiveStyleSlug("obsidian-wisp")}
            >
              <span>Obsidian Wisp</span>
              <code>obsidian-wisp</code>
            </button>
            {VAPOR_ICON_STYLES.map((style) => (
              <button
                key={style.slug}
                type="button"
                className="sl-chip-btn"
                data-active={activeStyleSlug === style.slug ? "true" : undefined}
                onClick={() => {
                  setActiveStyleSlug(style.slug);
                  setActiveCandidate("a");
                }}
              >
                <span>{style.name}</span>
                <code>{style.slug}</code>
              </button>
            ))}
          </div>

          <div className="studio-materials-grid">
            {VAPOR_ICON_STYLES.map((style) => (
              <article key={style.slug} className="studio-material-card">
                <div className="studio-material-head">
                  <div>
                    <div className="studio-meta">
                      <code>{style.slug}</code>
                      <span>{style.technique}</span>
                    </div>
                    <h3>{style.name}</h3>
                  </div>
                </div>

                <div className="studio-abc-row">
                  {style.candidates.map((cand) => {
                    const isSelected =
                      activeStyleSlug === style.slug && activeCandidate === cand.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        className="studio-abc-btn"
                        data-selected={isSelected ? "true" : undefined}
                        aria-label={`Preview ${style.name} candidate ${cand.id}: ${cand.note}`}
                        onClick={() => {
                          setActiveStyleSlug(style.slug);
                          setActiveCandidate(cand.id);
                        }}
                      >
                        <span className="studio-squircle studio-squircle-cand">
                          <img
                            src={cand.src}
                            alt={`${style.name} (${style.slug}-${cand.id}): ${cand.note}`}
                            width={148}
                            height={148}
                            loading="lazy"
                            decoding="async"
                          />
                        </span>
                        <span className="studio-abc-meta">
                          <strong>{cand.id}</strong>
                          <span>{cand.note}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Interactive Euler Spiral Workbench */}
      <Suspense
        fallback={
          <section className="panel t-dark" id="workbench">
            <div className="panel-inner">
              <p className="ps-note">Loading Euler workbench…</p>
            </div>
          </section>
        }
      >
        <LazyVaporIconLab />
      </Suspense>
    </>
  );
}
