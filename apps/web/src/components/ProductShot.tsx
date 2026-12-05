import type { ReactNode } from "react";

/**
 * Product pictures on this site are screenshots of the shipping UI, not drawings.
 * `app-*.webp` come from Vapor.app's real SwiftUI views (`scripts/render-marketing.sh` in
 * hraness/vapor-mac) and `browser-*.webp` from Vapor Browser's real handoff window
 * (`scripts/render-marketing.sh` in hraness/vapor-browser), both rendered over synthetic state.
 */
export type AppShotName =
  | "dispatch"
  | "accounts"
  | "tasks"
  | "activity"
  | "account-menu"
  | "add-account"
  | "browser"
  | "settings"
  | "first-run";

export type BrowserShotName = "sign-in" | "two-factor" | "returned";

export function PanelShot({
  name,
  alt,
  eager = false,
}: {
  readonly name: AppShotName;
  readonly alt: string;
  readonly eager?: boolean;
}) {
  return (
    <img
      className="ps-panel"
      src={`/product/app-${name}.webp`}
      alt={alt}
      width={396}
      height={516}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}

/** A macOS menu bar with the Vapor item lit, as a caption for what hangs below it. */
export function MenuBar({ app = "Rex" }: { readonly app?: string }) {
  return (
    <div className="sl-menubar" aria-hidden="true">
      <div className="sl-menubar-left">
        <span></span>
        <span>{app}</span>
        <span className="sl-menubar-muted">Shell</span>
        <span className="sl-menubar-muted">Sessions</span>
        <span className="sl-menubar-muted">Window</span>
      </div>
      <div className="sl-menubar-right">
        <span className="ps-tray">vapor</span>
        <span>19:08</span>
      </div>
    </div>
  );
}

/** One panel hanging from the menu bar on a desktop wallpaper. */
export function MenuBarPanel({
  name,
  alt,
  shot,
  wallpaper = "indigo",
  eager = false,
}: {
  readonly name: AppShotName;
  readonly alt: string;
  readonly shot?: string;
  readonly wallpaper?: "indigo" | "sage" | "amber";
  readonly eager?: boolean;
}) {
  return (
    <figure className="sl-desktop ps-solo" data-wallpaper={wallpaper} data-shot={shot}>
      <MenuBar />
      <PanelShot name={name} alt={alt} eager={eager} />
    </figure>
  );
}

/** A Vapor Browser window: title bar drawn here, contents are the real page and footer. */
export function BrowserShot({
  name,
  alt,
  shot,
}: {
  readonly name: BrowserShotName;
  readonly alt: string;
  readonly shot?: string;
}) {
  return (
    <figure className="ps-win" data-shot={shot}>
      <div className="ps-win-bar" aria-hidden="true">
        <span className="ps-dots">
          <i />
          <i />
          <i />
        </span>
        <span>Vapor Browser · work</span>
      </div>
      <img
        src={`/product/browser-${name}.webp`}
        alt={alt}
        width={1040}
        height={700}
        loading="lazy"
        decoding="async"
      />
    </figure>
  );
}

/** Copy on one side, a product picture on the other. */
export function FeatureRow({
  title,
  children,
  figure,
  flip = false,
  wide = false,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly figure: ReactNode;
  readonly flip?: boolean;
  readonly wide?: boolean;
}) {
  return (
    <div className="ps-row" data-flip={flip || undefined} data-wide={wide || undefined}>
      <div className="ps-copy">
        <h3>{title}</h3>
        {children}
      </div>
      <div className="ps-fig">{figure}</div>
    </div>
  );
}
