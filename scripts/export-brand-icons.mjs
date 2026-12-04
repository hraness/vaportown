#!/usr/bin/env node
/**
 * Deterministically exports Vapor's canonical Euler Spiral (欧拉烟 · Fresnel Clothoid)
 * brand assets from `apps/web/src/lib/vapor-icon.ts` into `apps/web/public/`.
 *
 * Run: `npm run brand:export`
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from "../apps/web/src/lib/vapor-icon.ts";

const publicDir = resolve(import.meta.dirname, "../apps/web/public");
const brandDir = resolve(publicDir, "brand");
mkdirSync(brandDir, { recursive: true });

const base = renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, "vapor-euler");

function injectInner(svg, extra) {
  return svg.replace(
    /(<svg[^>]*>\n)/,
    `$1${extra}\n`,
  );
}

// 1. Pure currentColor template SVG (web inline, SwiftUI template, Figma/Illustrator)
writeFileSync(resolve(brandDir, "vapor-mark.svg"), `${base.svg}\n`, "utf8");

// 2. Dark-background variant (#f2f2f0 ink — GitHub dark mode, dark READMEs)
const darkSvg = base.svg.replaceAll('fill="currentColor"', 'fill="#f2f2f0"');
writeFileSync(resolve(brandDir, "vapor-mark-dark.svg"), `${darkSvg}\n`, "utf8");

// 3. Light-background variant (#141414 ink — GitHub light mode, light READMEs)
const lightSvg = base.svg.replaceAll('fill="currentColor"', 'fill="#141414"');
writeFileSync(resolve(brandDir, "vapor-mark-light.svg"), `${lightSvg}\n`, "utf8");

// 4. Adaptive browser favicon (auto-switches between #141414 and #f2f2f0 by OS theme)
const faviconSvg = injectInner(
  base.svg,
  `  <style>
    svg { color: #141414; }
    @media (prefers-color-scheme: dark) {
      svg { color: #f2f2f0; }
    }
  </style>`,
);
writeFileSync(resolve(publicDir, "favicon.svg"), `${faviconSvg}\n`, "utf8");

// 5. Rounded-square app icon tile (#121212 obsidian plate + #f2f2f0 Euler Spiral)
const tileInner = base.svg
  .replace(/^<svg[^>]*>\n/, "")
  .replace(/\n<\/svg>$/, "")
  .replaceAll('fill="currentColor"', 'fill="#f2f2f0"');

const tileSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" role="img" aria-label="Vapor app icon tile (Euler Spiral)">
  <rect x="0" y="0" width="100" height="100" rx="22" fill="#121212" />
  <g transform="translate(12 12) scale(0.76)">
${tileInner}
  </g>
</svg>
`;
writeFileSync(resolve(brandDir, "vapor-mark-tile.svg"), tileSvg, "utf8");

console.log("Exported canonical Vapor Euler Spiral brand icons:");
console.log("  - apps/web/public/favicon.svg");
console.log("  - apps/web/public/brand/vapor-mark.svg");
console.log("  - apps/web/public/brand/vapor-mark-dark.svg");
console.log("  - apps/web/public/brand/vapor-mark-light.svg");
console.log("  - apps/web/public/brand/vapor-mark-tile.svg");
