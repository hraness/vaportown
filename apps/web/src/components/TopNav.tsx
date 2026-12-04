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
  const isAuth = pathname === "/auth";

  return (
    <header className="panel t-black nav-panel">
      <Guides />
      <div className="panel-inner nav-bar">
        <Link to="/" className="nav-brand">
          <span className="nav-mark" aria-hidden="true">
            <NerdGlyph name="terminal" />
          </span>
          <span>{SITE_META.name}</span>
          <span className="nav-sub">hraness/vapor</span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <Link to="/" className="nav-link" data-active={isHome}>
            <NerdGlyph name="layers" />
            <span>00 / Index</span>
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="nav-link"
            data-active={isDocs}
          >
            <NerdGlyph name="book" />
            <span>01 / Docs</span>
          </Link>
          <Link to="/auth" className="nav-link" data-active={isAuth}>
            <NerdGlyph name="lock" />
            <span>02 / Auth</span>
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
          <a href="/api/health" className="pill">
            <NerdGlyph name="pulse" className="glyph-ok" />
            <span>Edge</span>
          </a>
        </div>
      </div>
    </header>
  );
}
