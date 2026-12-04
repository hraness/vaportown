import { Link } from "@tanstack/react-router";
import { DOC_PAGES, SITE_META, VAPOR_MAC_DOWNLOAD_URL } from "../data/docs";
import { Guides } from "./Guides";
import { NerdGlyph } from "./NerdGlyph";

export function Footer() {
  return (
    <footer className="panel t-black">
      <Guides />
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <NerdGlyph name="terminal" />{" "}
            <strong>{SITE_META.name}</strong> // {SITE_META.domain}
          </span>
          <span>
            <NerdGlyph name="rust" /> HRANESS/VAPOR ({SITE_META.licenseLabel})
          </span>
          <span>CLAUDE CODE · CODEX · ANTIGRAVITY · REX</span>
        </div>

        <div className="footer-grid">
          <div className="footer-col-6">
            <p className="hero-sub" style={{ marginBottom: 14 }}>
              {SITE_META.description}
            </p>
            <div className="idx">
              <span className="idx-num">
                <NerdGlyph name="terminal" /> MACOS .DMG · LINUX CLI
              </span>
              <span>CLAUDE CODE · CODEX · ANTIGRAVITY · REX</span>
            </div>
          </div>

          <div className="footer-col-3">
            <div className="idx">
              <NerdGlyph name="book" />
              <span>Documentation</span>
            </div>
            <ul className="footer-links">
              {DOC_PAGES.map((doc) => (
                <li key={doc.slug}>
                  <Link to="/docs/$slug" params={{ slug: doc.slug }}>
                    <NerdGlyph name="arrowRight" className="footer-arrow" />{" "}
                    {doc.navLabel}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="footer-col-3">
            <div className="idx">
              <NerdGlyph name="globe" />
              <span>Endpoints &amp; Source</span>
            </div>
            <ul className="footer-links">
              <li>
                <a href="/llms.txt">
                  <NerdGlyph name="markdown" /> /llms.txt
                </a>
              </li>
              <li>
                <a href="/sitemap.xml">
                  <NerdGlyph name="fileCode" /> /sitemap.xml
                </a>
              </li>
              <li>
                <a href="/api/health">
                  <NerdGlyph name="pulse" /> /api/health
                </a>
              </li>
              <li>
                <a
                  href={VAPOR_MAC_DOWNLOAD_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  <NerdGlyph name="external" /> Vapor.app (.dmg)
                </a>
              </li>
              <li>
                <a href={SITE_META.repoUrl} target="_blank" rel="noreferrer">
                  <NerdGlyph name="repo" /> github.com/hraness/vapor
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/hraness/vaportown"
                  target="_blank"
                  rel="noreferrer"
                >
                  <NerdGlyph name="external" /> github.com/hraness/vaportown
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
