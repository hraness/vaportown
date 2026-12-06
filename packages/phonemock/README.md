# Phonemock

Phonemock draws iPhone hardware, a status bar and home indicator, a configurable Home Screen, and notifications with app artwork. It also frames real simulator captures in CSS. It has no runtime dependencies.

The frame, display, and status bar proportions follow the iPhone 17 Pro measurements used in Textmock. The home screen and notification artwork are original mock surfaces. Controls and app events remain the caller's responsibility.

## Use it in another project

Build a tarball with `npm ci && npm run build && npm pack` from the standalone repository, then install it with `npm install /path/to/vaportown-phonemock-0.2.0.tgz`. Vapor Town keeps a copy of the source in its npm workspace so public builds can run without private repository credentials.

## Draw a phone

Size the canvas to `PHONE_WIDTH` by `PHONE_HEIGHT` and let CSS scale it to fit. For high-density export, multiply the backing dimensions and scale the drawing context by the same factor.

```ts
import { drawIPhone, PHONE_HEIGHT, PHONE_WIDTH } from "@vaportown/phonemock";

const canvas = document.querySelector("canvas")!;
canvas.width = PHONE_WIDTH;
canvas.height = PHONE_HEIGHT;
const ctx = canvas.getContext("2d")!;

drawIPhone(ctx, {
  time: "9:41",
  homePage: 0,
  notification: {
    app: "Vapor",
    title: "Your task needs you",
    body: "Sign in on your Mac to continue.",
  },
});
```

The default Home Screen includes Weather and Calendar widgets, a dock with Phone, Safari, Messages and Music, and the Vapor app alongside iPhone apps. `homePage` selects a zero-based page. Iterate over `HOME_SCREEN_PAGES` to show all 50 illustrated apps, including the optional Apple productivity apps. The artwork scales with the canvas and loads synchronously.

Use `drawAppIcon(ctx, "vapor", x, y, size)` to draw Vapor’s Euler spiral app tile by itself. The package includes the full-bleed 1024 × 1024 RGB artwork at `@vaportown/phonemock/vapor-app-icon.png`. To render a different export size, pass `{ mask: false }` as the sixth argument. Every icon ID and display name is available in `APP_ICONS`. Supply `homeApps` to arrange a custom grid. Use `{ name: "Vapor", icon: "vapor" }` for catalog art or `{ name, symbol, color }` for a custom tile.

Pass `drawApp(ctx)` for custom content in the 402 × 874 point display. Keep content below the 62-point status area and above the bottom gesture indicator. Clear the canvas before drawing the next state so transparent space around the outer frame stays clear.

Use `drawNotification(ctx, message, x, y, width)` to reuse the notification on a Mac desktop or other canvas. Pass an optional `icon` ID on the message to add the corresponding artwork. Vapor notifications use the Vapor icon automatically. The optional final scale adjusts text and height for the target display.

## Frame a screenshot

Import `@vaportown/phonemock/frame.css`. Put the screenshot in `.phonemock-frame-body`, inside `.phonemock-frame`. Use a full-screen simulator capture with system chrome already shown and describe the app in the image's alt text.

```html
<div class="phonemock-frame">
  <div class="phonemock-frame-body">
    <img src="tasks.webp" alt="Vapor for iPhone showing tasks across two Macs">
  </div>
</div>
```
