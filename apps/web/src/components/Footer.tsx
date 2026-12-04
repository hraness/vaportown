import { Link } from "@tanstack/react-router";
import { DOC_PAGES, SITE_META } from "../data/docs";
import { Guides } from "./Guides";

export function Footer() {
  return (
    <footer className="panel t-black">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <strong>{SITE_META.name}</strong> // {SITE_META.domain}
          </span>
          <span>LICENSE: {SITE_META.licenseLabel}</span>
          <span>CLOUDFLARE WORKERS + STATIC ASSETS</span>
        </div>

        <div className="footer-grid">
          <div className="footer-col-6">
            <p className="hero-sub" style={{ marginBottom: 12 }}>
              {SITE_META.description}
            </p>
            <div className="idx">
              <span className="idx-num">SWARM-SAFE</span>
              <span>FUNCTIONAL CORE // IMPERATIVE SHELL</span>
            </div>
          </div>

          <div className="footer-col-3">
            <div className="idx">Documentation</div>
            <ul className="footer-links">
              {DOC_PAGES.map((doc) => (
                <li key={doc.slug}>
                  <Link to="/docs/$slug" params={{ slug: doc.slug }}>
                    {doc.navLabel}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer-col-3">
            <div className="idx">Machine Endpoints</div>
            <ul className="footer-links">
              <li>
                <a href="/llms.txt">/llms.txt</a>
              </li>
              <li>
                <a href="/sitemap.xml">/sitemap.xml</a>
              </li>
              <li>
                <a href="/api/health">/api/health</a>
              </li>
              <li>
                <a href={SITE_META.repoUrl} target="_blank" rel="noreferrer">
                  github.com/hraness/vaportown
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
