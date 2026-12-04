import { Link, useRouterState } from "@tanstack/react-router";
import { SITE_META } from "../data/docs";
import { Guides } from "./Guides";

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
          <span className="nav-mark">VT</span>
          <span>{SITE_META.name}</span>
        </Link>

        <nav className="nav-links" aria-label="Primary navigation">
          <Link to="/" className="nav-link" data-active={isHome}>
            00 / Index
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "getting-started" }}
            className="nav-link"
            data-active={isDocs}
          >
            01 / Docs
          </Link>
          <Link to="/auth" className="nav-link" data-active={isAuth}>
            02 / Auth
          </Link>
        </nav>

        <div className="nav-aux">
          <a href="/llms.txt" className="pill">
            /llms.txt
          </a>
          <a href="/api/health" className="pill">
            <span className="pill-dot" />
            Edge Live
          </a>
        </div>
      </div>
    </header>
  );
}
