import { APP_ICONS, type AppIconId, drawAppIcon } from "./app-icons.js";
import { type Ctx, fill, gradient, lettering, oval, rect } from "./icon-drawing.js";

export interface HomeScreenApp {
  readonly name: string;
  readonly symbol: string;
  readonly color: string;
}

export interface CatalogHomeScreenApp {
  readonly name: string;
  readonly icon: AppIconId;
}

export const HOME_SCREEN_DOCK = ["phone", "safari", "messages", "music"] as const;
export const HOME_SCREEN_PAGES = [
  [
    "facetime",
    "calendar",
    "photos",
    "camera",
    "mail",
    "clock",
    "maps",
    "weather",
    "reminders",
    "notes",
    "app-store",
    "books",
    "vapor",
    "settings",
    "health",
    "wallet",
  ],
  [
    "files",
    "find-my",
    "shortcuts",
    "contacts",
    "home",
    "fitness",
    "podcasts",
    "tv",
    "news",
    "stocks",
    "freeform",
    "journal",
    "tips",
    "watch",
    "translate",
    "passwords",
    "calculator",
    "voice-memos",
    "compass",
    "measure",
    "magnifier",
    "itunes-store",
    "games",
    "preview",
  ],
  ["playground", "pages", "numbers", "keynote", "imovie", "garageband"],
] as const satisfies readonly (readonly AppIconId[])[];

function wallpaper(c: Ctx) {
  c.fillStyle = gradient(c, ["#353a72", "#365e88", "#19384d", "#132b40"], 30, 0, 275, 874);
  c.fillRect(0, 0, 402, 874);

  // Three sheets of refracted colour sweep behind the dock. Each has its own
  // lit edge and falloff, so their folds remain legible between the icon rows.
  fill(
    c,
    "M-50 -75C198 78 83 268 279 352C380 396 429 434 454 532L463 707C373 462 214 535 117 368C41 237 93 120 -50 63Z",
    gradient(c, ["#859ce1", "#a6bbec", "#586fa0", "#283f67", "#142a42"], 30, 60, 310, 505),
  );
  fill(
    c,
    "M-25 498C95 367 128 449 232 376C323 313 301 210 443 120L453 359C352 453 350 515 217 562C92 608 76 597 -25 740Z",
    gradient(c, ["#c8e2e4", "#78b3c3", "#38758b", "#366a89", "#172f4c"], 110, 346, 283, 602),
  );
  fill(
    c,
    "M-31 742C61 607 101 608 213 565C350 513 353 426 453 358V485C335 576 381 656 222 744C122 801 85 838 62 901H-40Z",
    gradient(c, ["#e5d6c4", "#c3bbb8", "#8895b4", "#53638a", "#303652"], 90, 588, 293, 734),
  );
  fill(
    c,
    "M30 910C65 755 164 743 236 693C350 614 369 506 445 455V896Z",
    gradient(c, ["#657591", "#6a8b9e", "#364f6c", "#182e45"], 129, 704, 360, 856),
  );

  const glass = c.createLinearGradient(0, 0, 0, 874);
  glass.addColorStop(0, "#0d193e4d");
  glass.addColorStop(0.5, "#0f243000");
  glass.addColorStop(1, "#0a132241");
  c.fillStyle = glass;
  c.fillRect(0, 0, 402, 874);
}

function weatherWidget(c: Ctx) {
  const x = 25, y = 85;
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.roundRect(0, 0, 164, 164, 26);
  c.clip();
  c.fillStyle = gradient(c, ["#4285ba", "#75abc8", "#a3c4ce"], 0, 0, 124, 180);
  c.fillRect(0, 0, 164, 164);
  const haze = c.createRadialGradient(149, 35, 1, 149, 35, 99);
  haze.addColorStop(0, "#fff4ca83");
  haze.addColorStop(1, "#d6e8ff00");
  c.fillStyle = haze;
  c.fillRect(0, 0, 164, 164);
  c.fillStyle = "#fff";
  c.font = "600 15px system-ui";
  c.fillText("Monterey", 15, 29);
  fill(c, "M88 23L96 19L92 28L91 24Z", "#fff");
  c.font = "300 45px system-ui";
  c.fillText("62°", 13, 73);
  oval(c, 35, 104, 6.5, 6.5, "#ffd35e");
  fill(c, "M18 116C12 116 12 108 17 107C18 99 30 99 32 107C39 105 42 115 35 116Z", "#fff");
  c.font = "600 13px system-ui";
  c.fillText("Partly Cloudy", 15, 136);
  c.font = "500 12px system-ui";
  c.fillText("H: 65°  L: 51°", 15, 151);
  c.restore();
}

function calendarWidget(c: Ctx) {
  const x = 213, y = 85;
  c.save();
  c.translate(x, y);
  rect(c, 0, 0, 164, 164, 26, gradient(c, ["#fffefd", "#f4f3f3"], 0, 0, 150, 164));
  c.fillStyle = "#da3844";
  c.font = "650 14px system-ui";
  c.fillText("DECEMBER", 15, 28);
  const days = ["S", "M", "T", "W", "T", "F", "S"];
  days.forEach((day, col) => lettering(c, day, 19 + col * 21, 50, "600 9px", "#88888d"));
  for (let date = 1; date <= 31; date++) {
    const col = (date + 1) % 7, row = Math.floor((date + 1) / 7);
    const cx = 19 + col * 21, baseline = 70 + row * 19;
    if (date === 4) oval(c, cx, baseline - 3.4, 8.4, 8.4, "#ee4254");
    lettering(c, String(date), cx, baseline, "550 11px", date === 4 ? "#fff" : "#23232a");
  }
  c.restore();
}

const HOME_SCREEN_WIDTH = 402;
const HOME_SCREEN_HEIGHT = 874;
const HOME_SCREEN_CACHE_SCALE = 2;
const homePageCache = new Map<number, HTMLCanvasElement>();

function appLabel(c: Ctx, text: string, x: number, y: number) {
  c.save();
  lettering(c, text, x, y + 1, "500 12px", "#071324b8", 85);
  lettering(c, text, x, y, "500 12px", "#fff", 85);
  c.restore();
}

function catalogTile(c: Ctx, id: AppIconId, col: number, row: number, yStart: number) {
  const x = 30 + col * 94, y = yStart + row * 108;
  drawAppIcon(c, id, x, y, 64);
  appLabel(c, APP_ICONS[id].label, x + 32, y + 81);
}

function dock(c: Ctx, page: number) {
  const width = HOME_SCREEN_PAGES.length * 13 + 9;
  rect(c, (402 - width) / 2, 722, width, 20, 10, "#1c2c405c");
  HOME_SCREEN_PAGES.forEach((_, i) =>
    oval(
      c,
      201 + (i - (HOME_SCREEN_PAGES.length - 1) / 2) * 13,
      732,
      3.1,
      3.1,
      i === page ? "#fff" : "#ffffff72",
    )
  );
  rect(c, 12, 761, 378, 92, 35, gradient(c, ["#e3eaf363", "#c7d0df40"], 0, 761, 0, 853));
  c.beginPath();
  c.roundRect(12.5, 761.5, 377, 91, 35);
  c.strokeStyle = "#f1f5ff3d";
  c.lineWidth = 1;
  c.stroke();
  HOME_SCREEN_DOCK.forEach((id, index) => drawAppIcon(c, id, 30 + index * 94, 775, 64));
}

function paintStockHomeScreenPage(c: Ctx, page: number): void {
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  wallpaper(c);
  if (page === 0) {
    weatherWidget(c);
    calendarWidget(c);
    appLabel(c, "Weather", 107, 266);
    appLabel(c, "Calendar", 295, 266);
  }
  HOME_SCREEN_PAGES[page]!.forEach((id, i) =>
    catalogTile(c, id, i % 4, Math.floor(i / 4), page === 0 ? 301 : 86)
  );
  dock(c, page);
  c.restore();
}

function getCachedStockHomeScreenPage(page: number): HTMLCanvasElement | undefined {
  if (typeof document === "undefined") return undefined;
  let cached = homePageCache.get(page);
  if (cached) return cached;
  const offscreen = document.createElement("canvas");
  offscreen.width = HOME_SCREEN_WIDTH * HOME_SCREEN_CACHE_SCALE;
  offscreen.height = HOME_SCREEN_HEIGHT * HOME_SCREEN_CACHE_SCALE;
  const offCtx = offscreen.getContext("2d");
  if (!offCtx) return undefined;
  offCtx.setTransform(HOME_SCREEN_CACHE_SCALE, 0, 0, HOME_SCREEN_CACHE_SCALE, 0, 0);
  paintStockHomeScreenPage(offCtx, page);
  homePageCache.set(page, offscreen);
  return offscreen;
}

export function drawHomeScreen(
  c: Ctx,
  apps?: readonly (HomeScreenApp | CatalogHomeScreenApp)[],
  homePage = 0,
): void {
  const requestedPage = Number.isFinite(homePage) ? Math.trunc(homePage) : 0;
  const page = Math.max(0, Math.min(requestedPage, HOME_SCREEN_PAGES.length - 1));
  if (!apps) {
    const cached = typeof c.drawImage === "function" ? getCachedStockHomeScreenPage(page) : undefined;
    if (cached) {
      c.drawImage(cached, 0, 0, HOME_SCREEN_WIDTH, HOME_SCREEN_HEIGHT);
      return;
    }
    paintStockHomeScreenPage(c, page);
    return;
  }
  c.save();
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  wallpaper(c);
  apps.slice(0, 24).forEach((app, index) => {
    const x = 30 + (index % 4) * 94, y = 86 + Math.floor(index / 4) * 108;
    if ("icon" in app) drawAppIcon(c, app.icon, x, y, 64);
    else {
      rect(c, x, y, 64, 64, 15, app.color);
      lettering(c, app.symbol, x + 32, y + 43, "600 28px", "#fff", 54);
    }
    appLabel(c, app.name, x + 32, y + 81);
  });
  c.restore();
}
