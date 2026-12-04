import { useState, type ReactNode } from "react";
import { Button as AriaButton } from "react-aria-components";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

export interface AnnouncementBannerProps {
  readonly id: string;
  readonly badge?: string | undefined;
  readonly message: string;
  readonly ctaLabel?: string | undefined;
  readonly ctaHref?: string | undefined;
  readonly onCtaClick?: (() => void) | undefined;
}

export function AnnouncementBanner({
  id,
  badge = "NEW",
  message,
  ctaLabel,
  ctaHref,
  onCtaClick,
}: AnnouncementBannerProps) {
  const storageKey = `vt_banner_dismissed_${id}`;
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  function handleDismiss() {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // ignore storage errors
    }
  }

  return (
    <div className="ui-banner" role="region" aria-label="Announcement">
      <div className="ui-banner-inner">
        <span className="ui-banner-badge">
          <NerdGlyph name="megaphone" />
          <span>{badge}</span>
        </span>
        <span className="ui-banner-msg">{message}</span>
        {ctaLabel &&
          (onCtaClick ? (
            <AriaButton className="ui-banner-cta" onPress={onCtaClick}>
              <span>{ctaLabel}</span>
              <NerdGlyph name="arrowRight" />
            </AriaButton>
          ) : ctaHref ? (
            <a className="ui-banner-cta" href={ctaHref}>
              <span>{ctaLabel}</span>
              <NerdGlyph name="arrowRight" />
            </a>
          ) : null)}
        <AriaButton
          className="ui-banner-close"
          aria-label="Dismiss announcement"
          onPress={handleDismiss}
        >
          <NerdGlyph name="close" />
        </AriaButton>
      </div>
    </div>
  );
}

export type CalloutTone = "info" | "tip" | "warn" | "danger";

export interface CalloutProps {
  readonly tone?: CalloutTone | undefined;
  readonly title?: string | undefined;
  readonly children: ReactNode;
}

function calloutGlyph(tone: CalloutTone): NerdGlyphName {
  switch (tone) {
    case "tip":
      return "sparkle";
    case "warn":
      return "warning";
    case "danger":
      return "error";
    case "info":
      return "info";
  }
}

export function Callout({ tone = "info", title, children }: CalloutProps) {
  return (
    <aside className="ui-callout" data-tone={tone}>
      <NerdGlyph name={calloutGlyph(tone)} size="lg" className="ui-callout-glyph" />
      <div className="ui-callout-content">
        {title && <div className="ui-callout-title">{title}</div>}
        <div className="ui-callout-body">{children}</div>
      </div>
    </aside>
  );
}

export type BadgeTone = "neutral" | "accent" | "ok" | "warn" | "err";

export interface StatusBadgeProps {
  readonly tone?: BadgeTone | undefined;
  readonly glyph?: NerdGlyphName | undefined;
  readonly children: ReactNode;
}

export function StatusBadge({
  tone = "neutral",
  glyph,
  children,
}: StatusBadgeProps) {
  return (
    <span className="ui-badge" data-tone={tone}>
      {glyph && <NerdGlyph name={glyph} />}
      <span>{children}</span>
    </span>
  );
}
