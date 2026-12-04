import type { ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components";
import { Kbd } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

export interface FooterLinkItem {
  readonly label: string;
  readonly href: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly external?: boolean | undefined;
}

export interface FooterColumn {
  readonly title: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly links: readonly FooterLinkItem[];
}

export interface SiteFooterProps {
  readonly brandName: string;
  readonly domain: string;
  readonly licenseLabel: string;
  readonly description: string;
  readonly metaRight?: string | undefined;
  readonly badgeText?: string | undefined;
  readonly badgeSub?: string | undefined;
  readonly columns: readonly FooterColumn[];
  readonly onNavigate: (href: string) => void;
  readonly onOpenShortcuts?: (() => void) | undefined;
  readonly guides?: ReactNode | undefined;
}

export function SiteFooter({
  brandName,
  domain,
  licenseLabel,
  description,
  metaRight = "OPENMONO NERD · REACT ARIA · SHIKI · VAPOR-DIAGRAMS",
  badgeText = "LINUX-FIRST",
  badgeSub = "CLAUDE CODE · CODEX · ANTIGRAVITY · REX",
  columns,
  onNavigate,
  onOpenShortcuts,
  guides,
}: SiteFooterProps) {
  return (
    <footer className="panel t-black">
      {guides}
      <div className="panel-inner">
        <div className="meta bottom-rule">
          <span>
            <NerdGlyph name="terminal" /> <strong>{brandName}</strong> //{" "}
            {domain}
          </span>
          <span>
            <NerdGlyph name="rust" /> LICENSE: {licenseLabel}
          </span>
          <span>{metaRight}</span>
        </div>

        <div className="footer-grid">
          <div className="footer-col-6">
            <p className="hero-sub" style={{ marginBottom: 14 }}>
              {description}
            </p>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 10,
              }}
            >
              <div className="idx">
                <span className="idx-num">
                  <NerdGlyph name="linux" /> {badgeText}
                </span>
                <span>{badgeSub}</span>
              </div>
              {onOpenShortcuts && (
                <AriaButton
                  className="pill"
                  onPress={onOpenShortcuts}
                >
                  <NerdGlyph name="keyboard" />
                  <span>Shortcuts</span>
                  <Kbd>?</Kbd>
                </AriaButton>
              )}
            </div>
          </div>

          {columns.map((col) => (
            <div className="footer-col-3" key={col.title}>
              <div className="idx">
                {col.glyph && <NerdGlyph name={col.glyph} />}
                <span>{col.title}</span>
              </div>
              <ul className="footer-links">
                {col.links.map((link) => (
                  <li key={`${col.title}-${link.href}`}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noreferrer">
                        <NerdGlyph
                          name={link.glyph ?? "external"}
                          className="footer-arrow"
                        />
                        <span>{link.label}</span>
                      </a>
                    ) : link.href.endsWith(".txt") ||
                      link.href.endsWith(".xml") ||
                      link.href.endsWith(".md") ||
                      link.href.startsWith("/api/") ? (
                      <a href={link.href}>
                        <NerdGlyph
                          name={link.glyph ?? "arrowRight"}
                          className="footer-arrow"
                        />
                        <span>{link.label}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="ui-footer-link-btn"
                        onClick={() => onNavigate(link.href)}
                      >
                        <NerdGlyph
                          name={link.glyph ?? "arrowRight"}
                          className="footer-arrow"
                        />
                        <span>{link.label}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </footer>
  );
}
