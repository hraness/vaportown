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
  readonly backdrop?: ReactNode | undefined;
}

export function SiteFooter({
  brandName,
  domain,
  licenseLabel,
  description,
  metaRight = "OpenMono Nerd · React Aria · Shiki",
  badgeText,
  badgeSub,
  columns,
  onNavigate,
  onOpenShortcuts,
  guides,
  backdrop,
}: SiteFooterProps) {
  return (
    <footer className="panel t-black site-footer">
      {guides}
      {backdrop}
      <div className="panel-inner">
        <div className="footer-grid">
          <div className="footer-col-6">
            <div className="footer-brand-line">
              <strong>{brandName}</strong>
              <span className="footer-sep">·</span>
              <span>{domain}</span>
              <span className="footer-sep">·</span>
              <span>{licenseLabel}</span>
            </div>
            <p className="hero-sub" style={{ marginTop: 12, marginBottom: 18 }}>
              {description}
            </p>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 12,
              }}
            >
              {onOpenShortcuts && (
                <AriaButton className="pill" onPress={onOpenShortcuts}>
                  <NerdGlyph name="keyboard" size="sm" />
                  <span>Shortcuts</span>
                  <Kbd>?</Kbd>
                </AriaButton>
              )}
              {badgeText && (
                <span className="footer-meta-note">
                  {badgeText}
                  {badgeSub ? ` — ${badgeSub}` : ""}
                </span>
              )}
            </div>
          </div>

          {columns.map((col) => (
            <div className="footer-col-3" key={col.title}>
              <div className="eyebrow-quiet">{col.title}</div>
              <ul className="footer-links">
                {col.links.map((link) => (
                  <li key={`${col.title}-${link.href}`}>
                    {link.external ? (
                      <a href={link.href} target="_blank" rel="noreferrer">
                        <span>{link.label}</span>
                        <NerdGlyph
                          name="external"
                          size="sm"
                          className="footer-arrow"
                        />
                      </a>
                    ) : link.href.endsWith(".txt") ||
                      link.href.endsWith(".xml") ||
                      link.href.endsWith(".md") ||
                      link.href.startsWith("/api/") ? (
                      <a href={link.href}>
                        <span>{link.label}</span>
                      </a>
                    ) : (
                      <button
                        type="button"
                        className="ui-footer-link-btn"
                        onClick={() => onNavigate(link.href)}
                      >
                        <span>{link.label}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="meta top-rule" style={{ marginTop: 32 }}>
          <span>{metaRight}</span>
          <span>vapor.town</span>
        </div>
      </div>
    </footer>
  );
}
