#!/usr/bin/env node
/**
 * Seascape WebGL Performance, Telemetry & Visual Fidelity Benchmark Harness.
 *
 * Measures:
 *   - canvasReadyMs & sceneReadyMs (progressive Stage 0..3 assembly)
 *   - Frame-time p50 / p95 / avg across a live 90-frame render window
 *   - WebGL draw calls, triangle count, shader programs, geometries, textures
 *   - Diurnal & sea-state phase sweep (Dawn, Noon, Sunset, Dusk, Moon, Stars + Whitecap)
 *     with pixel luminance/contrast telemetry and PNG visual captures
 *
 * Run against a local server:
 *   VAPOR_URL=http://127.0.0.1:4173 OUT_DIR=/tmp/seascape-bench node scripts/bench-seascape.mjs [--software-webgl]
 */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser } from "@hraness/ra";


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

const base = process.env.VAPOR_URL || "http://vaportown.local";
const useLocalDiskRoute = !process.env.VAPOR_URL;
const origin = new URL(base).origin;
const outArg = process.argv.find((arg) => arg.startsWith("--out="))?.slice(6);
const outDir = outArg || process.env.OUT_DIR || "";
const softwareWebGL =
  process.platform === "linux" || process.argv.includes("--software-webgl");

const browserOptions = {
  args: softwareWebGL
    ? [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ]
    : [],
};

const dpr = softwareWebGL ? 0.5 : 1;
const timeoutMs = 45_000;

const owned = await openBrowser(browserOptions);
const errors = [];
const warnings = [];

try {
  const context = await owned.browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
    deviceScaleFactor: dpr,
  });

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
      return route.fulfill({
        status: 401,
        json: { ok: false, error: "UNAUTHORIZED" },
      });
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
      warnings.push(`${msg.type()}: ${msg.text().slice(0, 300)}`);
    }
  });

  const navStart = performance.now();
  await page.goto(origin);
  await revealShowcase(page, timeoutMs);

  await page.waitForFunction(
    () => {
      const c = document.querySelector(
        'canvas[aria-label^="3D MacBook Air terminal mockup"]',
      );
      return c && getComputedStyle(c).opacity === "1";
    },
    undefined,
    { timeout: timeoutMs },
  );
  const canvasReadyMs = +(performance.now() - navStart).toFixed(1);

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
  const sceneReadyMs = +(performance.now() - navStart).toFixed(1);

  // Measure 24 RAF frame intervals on the live scene
  const frameCount = softwareWebGL ? 16 : 45;
  const frameStats = await page.evaluate(async (nFrames) => {
    const deltas = [];
    let prev = performance.now();
    for (let i = 0; i < nFrames; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      if (i > 1) deltas.push(now - prev);
      prev = now;
    }
    deltas.sort((a, b) => a - b);
    const sum = deltas.reduce((acc, v) => acc + v, 0);
    const avg = sum / Math.max(1, deltas.length);
    const p50 = deltas[Math.floor(deltas.length * 0.5)] ?? 0;
    const p95 = deltas[Math.floor(deltas.length * 0.95)] ?? 0;
    const telemetry = window.__VAPOR_SEASCAPE_TELEMETRY__ ?? null;
    return {
      avgFrameMs: +avg.toFixed(2),
      p50FrameMs: +p50.toFixed(2),
      p95FrameMs: +p95.toFixed(2),
      approxFps: +(1000 / Math.max(0.1, avg)).toFixed(1),
      telemetry,
    };
  }, frameCount);

  const showcase = page.getByRole("region", {
    name: "Vapor 3D workstation showcase",
    exact: true,
  });

  const phaseCaptures = [];
  if (outDir) {
    await mkdir(outDir, { recursive: true });
    await showcase.screenshot({
      path: join(outDir, "00-default-hero.png"),
      animations: "disabled",
      timeout: timeoutMs,
    });
  }

  // If interactive seascape phase controls are mounted, sweep all presets & capture PNGs + telemetry
  const hasControls = await page.evaluate(
    () => typeof window.__VAPOR_SEASCAPE_SET__ === "function",
  );
  if (hasControls) {
    const sweeps = [
      { name: "01-dawn", hour: 6.15, sea: "calm" },
      { name: "02-solar-noon", hour: 13.15, sea: "moderate" },
      { name: "03-golden-sunset", hour: 19.95, sea: "moderate" },
      { name: "04-green-flash-horizon", hour: 20.26, sea: "moderate" },
      { name: "05-blue-hour-dusk", hour: 20.68, sea: "calm" },
      { name: "06-moonlit-bay", hour: 2.33, sea: "moderate" },
      { name: "07-milky-way-bioluminescence", hour: 4.22, sea: "fresh" },
      { name: "08-fog-bank", hour: 7.2, sea: "calm", sky: "fog" },
      { name: "09-night-squall", hour: 21.4, sea: "fresh", sky: "storm" },
    ];
    for (const s of sweeps) {
      const snap = await page.evaluate(async (cfg) => {
        window.__VAPOR_SEASCAPE_SET__(cfg.hour, cfg.sea, cfg.sky ?? "clear");
        for (let i = 0; i < 6; i++) {
          await new Promise((r) => requestAnimationFrame(r));
        }
        return window.__VAPOR_SEASCAPE_TELEMETRY__ ?? null;
      }, s);
      phaseCaptures.push({ name: s.name, ...snap });
      if (outDir) {
        await showcase.screenshot({
          path: join(outDir, `${s.name}.png`),
          animations: "disabled",
          timeout: timeoutMs,
        });
      }
    }
  }

  const report = {
    mode: softwareWebGL ? "swiftshader-software" : "hardware-gpu",
    dpr,
    canvasReadyMs,
    sceneReadyMs,
    ...frameStats,
    phaseCaptures,
    errors,
    warnings,
  };

  if (outDir) {
    await writeFile(join(outDir, "bench-report.json"), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  assert.equal(errors.length, 0, `Uncaught page errors: ${errors.join("; ")}`);
} finally {
  await owned.close();
}
