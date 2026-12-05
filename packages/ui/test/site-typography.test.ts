import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import postcss from "postcss";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

const root = new URL("../../../", import.meta.url);
const sharedSheet = "apps/web/public/styles/vapor-foundation.css";
const fontDirectory = "apps/web/public/fonts/";
const glyphDirectory = "apps/web/music/musicbox/";
const generated = [
  "**/node_modules/**", "**/dist/**", "**/.wrangler/**",
  "apps/web/public/music/**", "apps/web/public/music-assets/**",
];
const files = (...patterns: string[]) =>
  globSync(patterns, { cwd: fileURLToPath(root), exclude: generated }).sort();
const read = (path: string) => readFileSync(new URL(path, root));
const sheet = postcss.parse(read(sharedSheet).toString());

const foundationTokens = new Set([
  "--page", "--dark", "--black", "--paper", "--light", "--ink-light", "--ink-dark",
  "--ink-light-muted", "--ink-dark-muted", "--rule-on-dark", "--rule-on-light",
  "--guide-on-dark", "--guide-on-light", "--accent", "--accent-ink", "--ok", "--warn",
  "--err", "--radius", "--gutter",
]);

function checkFoundation(css: string, path: string): string[] {
  const violations: string[] = [];
  postcss.parse(css, { from: path }).walkDecls(declaration => {
    const prop = declaration.prop.toLowerCase();
    const value = declaration.value;
    const face = declaration.parent;
    let allowed = true;
    if (prop === "--font-mono") {
      allowed = path === sharedSheet && value === VAPOR_FONT_FAMILY;
    } else if (foundationTokens.has(prop)) {
      allowed = path === sharedSheet;
    } else if (prop === "font-family" && face?.type === "atrule" && face.name === "font-face") {
      allowed = path === sharedSheet && value === '"OpenMono Nerd"';
    } else if (prop === "font-family") {
      allowed = value === "inherit" || value === "var(--font-mono)";
    } else if (prop === "font") {
      allowed = value === "inherit" ||
        (postcss.list.comma(value).length === 1 && postcss.list.space(value).at(-1) === "var(--font-mono)");
    }
    if (!allowed) violations.push(`${path}:${declaration.source?.start?.line} ${prop}: ${value}`);
  });
  return violations;
}

test("site styles share the foundation palette, spacing and OpenMono family", () => {
  const paths = files("apps/web/**/*.css", "packages/*/src/**/*.css");
  assert.ok(paths.includes(sharedSheet));
  const published = new Set<string>();
  sheet.walkRules(":root", rule => { rule.walkDecls(decl => { published.add(decl.prop); }); });
  for (const token of foundationTokens) assert.ok(published.has(token), token);
  assert.deepEqual(paths.flatMap(path => checkFoundation(read(path).toString(), path)), []);
  assert.equal(checkFoundation("h1 { font: 700 20px Georgia, var(--font-mono) }", "drift.css").length, 1);
  assert.equal(checkFoundation(":root { --font-mono: Arial }", "drift.css").length, 1);
  assert.equal(checkFoundation("button { font-family: system-ui }", "drift.css").length, 1);
  assert.equal(checkFoundation(".dark { --paper: navy }", "drift.css").length, 1);
});

test("every HTML entry loads the shared foundation and all four local faces resolve", () => {
  const documents = files("apps/web/**/*.html");
  assert.ok(documents.includes("apps/web/index.html"));
  for (const path of documents) {
    assert.match(read(path).toString(), /<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="\/styles\/vapor-foundation\.css")[^>]*>/, path);
  }
  assert.equal(postcss.list.comma(VAPOR_FONT_FAMILY)[0], '"OpenMono Nerd"');
  const sources: string[] = [];
  sheet.walkAtRules("font-face", face => {
    face.walkDecls("src", declaration => {
      const match = /^url\("\/fonts\/(OpenMonoNerd-[A-Za-z]+\.woff2)"\) format\("woff2"\)$/.exec(declaration.value);
      assert.ok(match, declaration.value);
      const filename = match[1]!;
      assert.equal(read(fontDirectory + filename).subarray(0, 4).toString(), "wOF2");
      sources.push(filename);
    });
  });
  assert.deepEqual(sources.sort(), ["Bold", "BoldItalic", "Italic", "Regular"].map(style => `OpenMonoNerd-${style}.woff2`));
  assert.match(read(sharedSheet).toString(), /:root\s*{[^}]*--font-mono:[^}]*font-family:\s*var\(--font-mono\)/);
});

test("the music GPU atlas and metrics use the site's bundled regular and bold fonts", () => {
  const metrics = JSON.parse(read(glyphDirectory + "type.json").toString());
  const image = read(glyphDirectory + "type.png");
  assert.deepEqual(metrics.map((face: { source: string }) => face.source),
    ["OpenMonoNerd-Regular.woff2", "OpenMonoNerd-Bold.woff2"]);
  for (const face of metrics) {
    const digest = createHash("sha256").update(read(fontDirectory + face.source)).digest("hex");
    assert.equal(face.sha256, digest);
    assert.ok(image.includes(Buffer.from(`${face.source}\0${digest}`)), "Rebuild the music glyph atlas with scripts/build-music-type.py");
    assert.equal(face.glyphs.W[6], face.glyphs.i[6], "Wide and narrow glyphs must advance by one cell");
    for (const symbol of ["♯", "♭", "ø"]) {
      assert.ok(face.glyphs[symbol], `${face.source} must draw the chord symbol ${symbol}`);
      assert.notDeepEqual(face.glyphs[symbol].slice(0, 2), face.glyphs["?"].slice(0, 2));
    }
  }
});
