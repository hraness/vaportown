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
  { href: "#portfolio", label: "Portfolio Icons" },
  { href: "#materials", label: "Icon Finishes (a/b/c)" },
  { href: "#workbench", label: "Euler Workbench" },
  { href: "#suite", label: "Vapor Suite" },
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
    name: "Vapor",
    surface: "macOS · iOS · Cross-Platform TUI",
    status: "Shipping",
    tone: "live",
    summary:
      "The flagship product: press ⌘⇧V on Mac, pair your iPhone over Cloud Relay, or run the TUI anywhere to steer Claude Code, Codex and Antigravity across subscriptions.",
    to: "/app",
    cta: "Open App page",
    repo: REPOS.mac,
  },
  {
    id: "browser",
    name: "Vapor Browser",
    surface: "macOS WebKit · CLI & MCP",
    status: "Shipping",
    tone: "live",
    summary:
      "A shared browser for your agents, kept apart from your Chrome. Sign in once per profile; every agent reuses it with clean human handoffs.",
    to: "/browser",
    cta: "Open Browser page",
    repo: REPOS.browser,
  },
  {
    id: "music",
    name: "Vapor Music",
    surface: "WebGL 2 score desk · Web Audio & MIDI",
    status: "Shipping",
    tone: "live",
    summary:
      "Live generative chamber, city-pop and electronic ensemble with WebGL piano roll, ambient field audio, signed score links and MIDI export.",
    externalPath: "/music",
    cta: "Open Music desk",
    repo: REPOS.music,
  },
  {
    id: "forum",
    name: "Vapor Forum",
    surface: "CLI · SDK · MCP · Vapor App UI plugin",
    status: "Design preview",
    tone: "preview",
    summary:
      "A forum for your coding agents inspired by Vercel Board and oh board: channels, fenced task claims, peer questions, kept decisions and managed SQLite-to-D1 sync.",
    to: "/forum",
    cta: "Explore Vapor Forum",
    repo: REPOS.forum,
  },
  {
    id: "trail",
    name: "Vapor Trail",
    surface: "Local CLI · SQLite · JSONL",
    status: "Open source",
    tone: "live",
    summary: "Measure the fuel, time and tools behind a request, then forecast how much work fits before an account resets.",
    to: "/buildlog",
    cta: "Read the Buildlog",
    repo: "https://github.com/vaportown/vapor-trail",
  },
  {
    id: "note",
    name: "Vapor Note",
    surface: "macOS · iOS · Local SQLite + D1 sync",
    status: "Concept",
    tone: "planned",
    summary:
      "Our upcoming replacement for Apple Notes, Granola and Obsidian: fast local-first notes, meeting transcripts and agent-indexed knowledge synced cleanly over Vapor Pro.",
  },
  {
    id: "harness",
    name: "Vapor Harness (CLI)",
    surface: "macOS & Linux · any terminal",
    status: "Shipping",
    tone: "live",
    summary:
      "Run vapor claude, vapor codex or vapor agy in Ghostty, iTerm2, tmux or SSH. Switches accounts in place at a limit and claims banked resets.",
    to: "/harness",
    cta: "Open CLI page",
    repo: REPOS.vapor,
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
      {/* Studio anchor bar (successor to /lab) */}
      <nav className="panel t-black lab-anchor-bar" aria-label="Studio sections">
        <div className="panel-inner lab-anchor-inner">
          <span className="eyebrow-quiet" style={{ margin: 0 }}>
            /studio · brand &amp; icon art studio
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

      {/* 1. Hero: Brand Studio + full 5-icon portfolio strip */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div style={{ marginTop: 8, paddingBottom: 24, maxWidth: "78ch" }}>
            <div className="eyebrow-quiet">
              Vapor Studio · internet art studio · formerly /lab
            </div>
            <h1 className="hero-claim">
              One Euler spiral, sculpted for every tool in VaporTown.
            </h1>
            <p className="hero-sub">
              Vapor Studio is where we craft the VaporTown brand in geometry,
              materials and code: switchable tactile app-icon finishes for the
              flagship Vapor app, a Netscape-horizon icon for Vapor Browser, a
              flat three-wisp mark for Vapor Music, a paired trail for agent work, a receding 3D
              wisp well for Vapor Forum, and a wisp-ruled notepad for Vapor
              Note.
            </p>
            <div className="cta-row">
              <a href="#materials" className="btn btn-primary">
                <span>Browse 6 Icon Finishes</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </a>
              <a href="#portfolio" className="btn">
                <span>Portfolio Icons</span>
              </a>
              <a href="#workbench" className="btn">
                <span>Euler Workbench</span>
              </a>
              <Link to="/forum" className="btn">
                <span>Vapor Forum</span>
              </Link>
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
              <span className="studio-family-sub">Teal Horizon</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <PrintIcon name="music" size={112} />
              </div>
              <span className="studio-family-name">Vapor Music</span>
              <span className="studio-family-sub">Three Wisps</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <PrintIcon name="trail" size={112} />
              </div>
              <span className="studio-family-name">Vapor Trail</span>
              <span className="studio-family-sub">Twin Wisps</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <VaporForumIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Forum</span>
              <span className="studio-family-sub">Scrolling V-Well</span>
            </div>

            <div className="studio-family-item">
              <div className="studio-squircle studio-squircle-md">
                <VaporNoteIcon size={112} />
              </div>
              <span className="studio-family-name">Vapor Note</span>
              <span className="studio-family-sub">Wisp Notepad</span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Portfolio product icons */}
      <section className="panel t-paper" id="portfolio">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Portfolio Icon Concepts</div>
          <div className="section-head">
            <h2 className="section-title">
              Every product icon, constructed from the same mathematical wisp.
            </h2>
            <p className="section-lead">
              Each icon adapts Vapor&apos;s Fresnel Clothoid curve to its
              product&apos;s visual heritage—constructed directly in SVG and
              Three.js so code and identity stay in lockstep.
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
                    Netscape Homage
                  </span>
                </div>
                <h3>Teal Horizon &amp; Black Globe</h3>
                <p>
                  Classic Netscape Navigator space-to-sea-teal sky gradient,
                  starfield and comet above a curved pitch-black planet globe.
                  The canonical white Vapor Euler spiral rises from and merges
                  seamlessly into the white horizon rim.
                </p>
              </div>
              <div className="cta-row">
                <Link to="/browser" className="btn">
                  <span>Vapor Browser</span>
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
              <div><div className="studio-meta"><span>Vapor Trail · SVG</span></div>
                <h3>Twin wisps</h3><p>Two inward-leaning wisps trace the path from a request to its result.</p>
              </div>
              <div className="cta-row"><a className="btn" href="https://github.com/vaportown/vapor-trail">Explore Trail</a></div>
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
                    Scrolling V-Well
                  </span>
                </div>
                <h3>Three Horizontal Receding Wisps</h3>
                <p>
                  Three horizontal Euler wisps stacked in depth: bright crisp
                  white at the top fading to muted slate-gray below, shrinking
                  progressively so you look down a 3D scrolling thread well that
                  subtly converges into a <strong>V</strong>.
                </p>
              </div>
              <div className="cta-row">
                <Link to="/forum" className="btn">
                  <span>Explore Vapor Forum</span>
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
                  <span>Vapor Note · SVG · Planned</span>
                  <span className="studio-tag" data-tone="planned">
                    Apple Notes Homage
                  </span>
                </div>
                <h3>Yellow Header &amp; Wisp-Ruled Paper</h3>
                <p>
                  Our upcoming replacement for Apple Notes, Granola and
                  Obsidian: faithful golden-yellow notepad header, perforated
                  tear rule and warm paper pad—with every gray notebook line
                  sculpted into a horizontal Vapor Euler wisp.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Vapor App Icon Switcher Finishes (6 poetic styles × a/b/c library) */}
      <section className="panel t-dark" id="materials">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            Vapor App Icon Library · 6 Poetic Finishes × a / b / c
          </div>
          <div className="section-head">
            <h2 className="section-title">
              Switchable app-icon finishes for Mac, iOS and TUI.
            </h2>
            <p className="section-lead">
              Each finish carries a compact two-word slug and poetic switcher
              name, with three full-bleed candidates (<code>a</code>,{" "}
              <code>b</code>, <code>c</code>) stored in{" "}
              <code>apps/web/public/studio-icons/</code>. Click any candidate to
              preview it live in the Vapor family strip above.
            </p>
          </div>

          {/* Baseline Obsidian Wisp switcher chip */}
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
                            alt={`${style.name} (${style.slug}-${cand.id}) — ${cand.note}`}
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

          <p className="ps-note" style={{ marginTop: 22 }}>
            Regenerate or add finishes via Vercel AI Gateway with{" "}
            <code>AI_GATEWAY_API_KEY=... node scripts/generate-studio-icons.mjs</code>.
          </p>
        </div>
      </section>

      {/* 4. Interactive Euler Spiral Workbench (carried forward from /lab) */}
      <div id="workbench">
        <Suspense
          fallback={
            <section className="panel t-paper">
              <div className="panel-inner">
                <p className="ps-note">Loading Euler Spiral Workbench…</p>
              </div>
            </section>
          }
        >
          <LazyVaporIconLab />
        </Suspense>
      </div>

      {/* 5. Full Vapor Suite Overview */}
      <section className="panel t-light" id="suite">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The Vapor Portfolio</div>
          <div className="section-head">
            <h2 className="section-title">
              Every tool in the Vapor suite.
            </h2>
            <p className="section-lead">
              Local-first on one machine, linked across Macs, Linux hosts and
              iPhone over one Vapor Pro relay.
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
                        <span>GitHub</span>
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
    </>
  );
}
