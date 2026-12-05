#!/usr/bin/env node
/**
 * Captures the 3D seascape at chosen moments for visual review.
 *
 * Each shot holds the island at one hour of the reference day (first-quarter
 * moon), with a sea state and a sky preset, lets the scene run for a moment so
 * birds, cloth and water settle, and writes a PNG of the showcase.
 *
 *   node scripts/seascape-capture.mjs --out=DIR [--shots=SPECS] [--width=1440]
 *     [--height=900] [--dpr=1] [--clip=x,y,w,h] [--wait=1200] [--software-webgl]
 *     [--habitat-days=N] [--journal] [--touch] [--town]
 *
 * SPECS is a comma-separated list of name@hour[:sea[:sky]], for example
 *   --shots=sunset@19.68:moderate:clear,fog@7.2:calm:fog
 * or name@+DAYS/hour to move the lunar phase, for example full@+7/3.5.
 * A shot whose name starts with "flash" holds a lightning stroke for the picture.
 * Without --shots it captures the six presets plus fog and storm.
 * --habitat-days=N seeds the browser's habitat record as a visitor who has come
 * by on N earlier days, so the island's accumulated things show; --journal
 * opens the island journal before each shot; --touch emulates a phone;
 * --town takes the closer view of Vapor Town.
 * Serves apps/web/dist/client itself unless VAPOR_URL names a running server.
 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser } from "@hraness/ra";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const CLIENT_DIST = resolve(ROOT, "apps/web/dist/client");
const MIME_TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".json": "application/json",
};

/** The showcase sits below the fold and starts only once it is on screen. */
async function revealShowcase(page, timeout) {
  const stage = page.getByRole("region", { name: "Vapor 3D workstation showcase", exact: true });
  await stage.waitFor({ state: "attached", timeout });
  // Sections above load lazily and can move the stage: wait for their placeholders to go.
  await page.waitForFunction(
    () => !document.querySelector('.sl-desktop[aria-hidden="true"]'),
    undefined,
    { timeout },
  );
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await stage.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const settled = await stage.evaluate(async (element) => {
      const before = element.getBoundingClientRect().top;
      await new Promise((resolve) => setTimeout(resolve, 500));
      const after = element.getBoundingClientRect();
      return Math.abs(after.top - before) < 1 && after.top < innerHeight && after.bottom > 0;
    });
    if (settled) return;
  }
  assert.fail("The 3D showcase never settled inside the viewport.");
}

const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ??
  fallback;

const base = process.env.VAPOR_URL || "http://vaportown.local";
const useLocalDiskRoute = !process.env.VAPOR_URL;
const origin = new URL(base).origin;
const outDir = arg("out", process.env.OUT_DIR || "");
assert.ok(outDir, "Pass --out=DIR (or OUT_DIR) for the captured PNGs.");

const width = Number(arg("width", "1440"));
const height = Number(arg("height", "900"));
const softwareWebGL =
  process.platform === "linux" || process.argv.includes("--software-webgl");
const dpr = Number(arg("dpr", softwareWebGL ? "0.5" : "1"));
const waitMs = Number(arg("wait", "1200"));
const habitatDays = Number(arg("habitat-days", "0"));
const openJournal = process.argv.includes("--journal");
const townView = process.argv.includes("--town");
const touch = process.argv.includes("--touch");
const clipArg = arg("clip", "");
const clip = clipArg
  ? (() => {
      const [x, y, w, h] = clipArg.split(",").map(Number);
      return { x, y, width: w, height: h };
    })()
  : null;

const DEFAULT_SHOTS =
  "dawn@6.15:calm:clear,noon@13.15:moderate:clear,sunset@19.95:moderate:clear," +
  "dusk@20.68:calm:clear,moon@2.33:moderate:clear,stars@1.4:calm:clear," +
  "fog@7.2:calm:fog,storm@21.4:fresh:storm";

const REFERENCE_WORLD_DAY_MS = Date.UTC(2026, 6, 23);
const shots = arg("shots", DEFAULT_SHOTS)
  .split(",")
  .filter(Boolean)
  .map((spec) => {
    const [name, rest = ""] = spec.split("@");
    const [when = "12", sea = "moderate", sky = "clear"] = rest.split(":");
    const dayMatch = /^\+(\d+(?:\.\d+)?)\/(.+)$/.exec(when);
    const days = dayMatch ? Number(dayMatch[1]) : 0;
    const hour = Number(dayMatch ? dayMatch[2] : when);
    return { name, hour, days, sea, sky };
  });

const timeoutMs = softwareWebGL ? 90_000 : 45_000;
const owned = await openBrowser({
  args: softwareWebGL
    ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
    : [],
});
const errors = [];
const warnings = [];
console.log(JSON.stringify({ browser: owned.receipt, softwareWebGL }));

try {
  const context = await owned.browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: touch,
    isMobile: touch,
  });
  if (habitatDays > 0) {
    await context.addInitScript((days) => {
      // Island time is the visitor's wall clock read as UTC.
      const now = Date.now() - new Date().getTimezoneOffset() * 60_000;
      const day = 86_400_000;
      localStorage.setItem(
        "vapor.habitat",
        JSON.stringify({
          v: 1,
          createdMs: now - days * day,
          lastSeenMs: now - day,
          visits: days * 2,
          daysSeen: days,
          lastDay: Math.floor((now - day) / day),
          traits: {},
          sightings: {
            whale: { count: 2, firstMs: now - 3 * day, lastMs: now - day },
            aurora: { count: 1, firstMs: now - 2 * day, lastMs: now - 2 * day },
          },
          log: [],
        }),
      );
    }, habitatDays);
  }

  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/session") {
      return route.fulfill({
        json: {
          authenticated: false,
          authMode: "live",
          user: null,
          session: null,
          passkeys: [],
        },
      });
    }
    if (url.pathname === "/api/analytics/config") {
      return route.fulfill({ json: { enabled: false } });
    }
    if (url.pathname.startsWith("/api/")) {
      return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    }
    if (useLocalDiskRoute) {
      let file = resolve(CLIENT_DIST, `.${decodeURIComponent(url.pathname)}`);
      if (file !== CLIENT_DIST && !file.startsWith(CLIENT_DIST + sep)) {
        return route.fulfill({ status: 403, body: "Forbidden" });
      }
      let body;
      try {
        body = await readFile(file);
      } catch {
        file = resolve(CLIENT_DIST, "index.html");
        body = await readFile(file);
      }
      return route.fulfill({
        status: 200,
        contentType: MIME_TYPES[extname(file)] ?? "application/octet-stream",
        body,
      });
    }
    return route.continue();
  });

  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      warnings.push(`${msg.type()}: ${msg.text().slice(0, 400)}`);
    }
  });

  await page.goto(origin);
  await revealShowcase(page, timeoutMs);
  try {
    await page.waitForFunction(
      () => {
        const c = document.querySelector(
          'canvas[aria-label^="3D MacBook Air terminal mockup"]',
        );
        return c?.closest("[aria-busy]")?.getAttribute("aria-busy") === "false";
      },
      undefined,
      { timeout: timeoutMs },
    );
  } catch (error) {
    // Say what the page reported before giving up: a scene that never draws has usually thrown.
    console.error(`The scene never finished its first frame.\nerrors:\n  ${errors.join("\n  ")}\nwarnings:\n  ${warnings.slice(0, 12).join("\n  ")}`);
    throw error;
  }

  const showcase = page.getByRole("region", {
    name: "Vapor 3D workstation showcase",
    exact: true,
  });
  await mkdir(outDir, { recursive: true });

  if (openJournal) {
    await showcase.getByRole("button", { name: /^Island journal/ }).click();
  }

  if (townView) {
    await page.waitForFunction(() => window.__VAPOR_SEASCAPE_DEBUG__?.town?.() !== null, null, {
      timeout: timeoutMs,
    });
    await page.evaluate(() => window.__VAPOR_SEASCAPE_DEBUG__.setSpyglass(true));
  }

  const report = [];
  for (const shot of shots) {
    const telemetry = await page.evaluate(
      async ({ cfg, refMs, settleMs }) => {
        if (cfg.days > 0) {
          window.__VAPOR_SEASCAPE_SET__(cfg.hour, cfg.sea, cfg.sky);
          window.__VAPOR_SEASCAPE_DEBUG__.setWorldMs(
            refMs + cfg.days * 86_400_000 + cfg.hour * 3_600_000,
            true,
          );
        } else {
          window.__VAPOR_SEASCAPE_SET__(cfg.hour, cfg.sea, cfg.sky);
        }
        await new Promise((r) => setTimeout(r, settleMs));
        for (let i = 0; i < 4; i++) {
          await new Promise((r) => requestAnimationFrame(r));
        }
        // A shot whose name starts with "flash" holds a lightning stroke.
        window.__VAPOR_SEASCAPE_DEBUG__.holdLightning(cfg.name.startsWith("flash") ? 0.9 : null, -0.45);
        for (let i = 0; i < 3; i++) {
          await new Promise((r) => requestAnimationFrame(r));
        }
        const telemetry = window.__VAPOR_SEASCAPE_TELEMETRY__ ?? null;
        return telemetry && { ...telemetry, town: window.__VAPOR_SEASCAPE_DEBUG__.town?.() ?? null };
      },
      { cfg: shot, refMs: REFERENCE_WORLD_DAY_MS, settleMs: waitMs },
    );
    report.push({ ...shot, telemetry });
    const file = join(outDir, `${shot.name}.png`);
    if (clip) {
      const box = await showcase.boundingBox();
      await page.screenshot({
        path: file,
        clip: {
          x: (box?.x ?? 0) + clip.x,
          y: (box?.y ?? 0) + clip.y,
          width: clip.width,
          height: clip.height,
        },
        animations: "disabled",
        timeout: timeoutMs,
      });
    } else {
      await showcase.screenshot({ path: file, animations: "disabled", timeout: timeoutMs });
    }
  }

  await writeFile(
    join(outDir, "capture-report.json"),
    JSON.stringify({ width, height, dpr, softwareWebGL, shots: report, errors, warnings }, null, 2),
  );
  for (const r of report) {
    const t = r.telemetry;
    console.log(
      `${r.name.padEnd(14)} ${t?.formattedClock ?? "--:--"} ${String(t?.phaseLabel ?? "").padEnd(18)} ` +
        `frame ${t?.emaFrameMs ?? "?"}ms calls ${t?.drawCalls ?? "?"} tris ${t?.triangles ?? "?"}` +
        (t?.town
          ? ` · town ${t.town.outdoors}/${t.town.villagers} out, ${t.town.boatsOut} boats, ` +
            `${t.town.lampsLit} lamps, ${t.town.windowsLit} lit houses` +
            `${t.town.marketDay ? ", market" : ""}${t.town.festival ? ", festival" : ""}`
          : ""),
    );
  }
  if (warnings.length) console.log(`warnings:\n  ${warnings.slice(0, 12).join("\n  ")}`);
  assert.equal(errors.length, 0, `Uncaught page errors: ${errors.join("; ")}`);
} finally {
  await owned.close();
}
