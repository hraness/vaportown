import { Link, useRouterState } from "@tanstack/react-router";
import { SITE_META } from "../data/docs";
import { Guides } from "./Guides";
import { NerdGlyph } from "./NerdGlyph";

export function TopNav() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });

  const isHome = pathname === "/";
  const isDocs = pathname === "/docs" || pathname.startsWith("/docs/");

  return (
    <header className="panel t-black nav-panel">
      <Guides />
      <div className="panel-inner nav-bar">
        <Link to="/" className="nav-brand">
          <span className="nav-mark" aria-hidden="true">
            <NerdGlyph name="terminal" />
          </span>
          <span>{SITE_META.name}</span>
          <span className="nav-sub">vaportown/vapor</span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <Link to="/" className="nav-link" data-active={isHome}>
            <NerdGlyph name="layers" />
            <span>Overview</span>
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="nav-link"
            data-active={isDocs}
          >
            <NerdGlyph name="book" />
            <span>Docs</span>
          </Link>
        </nav>

        <div className="nav-aux">
          <a href="/llms.txt" className="pill">
            <NerdGlyph name="markdown" />
            <span>/llms.txt</span>
          </a>
          <a
            href={SITE_META.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="pill"
          >
            <NerdGlyph name="repo" />
            <span>GitHub</span>
          </a>
        </div>
      </div>
    </header>
  );
}
