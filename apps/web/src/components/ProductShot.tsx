import type { ReactNode } from "react";
import "@vaportown/phonemock/frame.css";

/**
 * Product pictures on this site are screenshots of the shipping UI, not drawings.
 * `app-*.webp` come from Vapor.app's real SwiftUI views (`scripts/render-marketing.sh` in
 * vaportown/vapor-mac) and `browser-*.webp` from Vapor Browser's real handoff window
 * (`scripts/render-marketing.sh` in vaportown/vapor-browser), both rendered over synthetic state.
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
export type PhoneShotName = "tasks" | "pool";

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

/** Real Vapor for iOS simulator capture inside the Phonemock phone frame. */
export function PhoneShot({
  name,
  alt,
  eager = false,
}: {
  readonly name: PhoneShotName;
  readonly alt: string;
  readonly eager?: boolean;
}) {
  return (
    <div className="ps-phone phonemock-frame">
      <div className="phonemock-frame-body">
        <img
          className="ps-phone-img"
          src={`/product/ios-${name}.webp`}
          srcSet={`/product/ios-${name}.webp 520w, /product/ios-${name}-native.webp 1179w`}
          sizes="(max-width: 720px) 224px, 248px"
          alt={alt}
          width={260}
          height={564}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
        />
      </div>
    </div>
  );
}

/** Mac menu bar panel beside the iOS companion app, rendered from both real apps' views. */
export function AppDevicesHero({
  shot,
  wallpaper = "indigo",
}: {
  readonly shot?: string;
  readonly wallpaper?: "indigo" | "sage" | "amber";
}) {
  return (
    <figure className="sl-desktop ps-duo" data-wallpaper={wallpaper} data-shot={shot}>
      <MenuBar />
      <div className="ps-duo-stage">
        <PanelShot
          name="dispatch"
          eager
          alt="The Vapor macOS menu hanging from the menu bar: a task typed into the prompt, project and agent pickers, one session under Needs you asking for a permission, three under Working, and four subscriptions with usage meters."
        />
        <PhoneShot
          name="tasks"
          eager
          alt="Vapor for iOS showing live multi-Mac Tasks across Mac Studio and MacBook: one blocked session waiting for input and one working session, above the Tasks, Pool, Hosts and Settings tab bar."
        />
      </div>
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
