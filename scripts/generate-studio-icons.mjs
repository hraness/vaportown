#!/usr/bin/env node
/**
 * Generate or refresh Vapor Studio app-icon material candidates (`a`, `b`, `c`)
 * via Vercel AI Gateway (`AI_GATEWAY_API_KEY` -> https://ai-gateway.vercel.sh/v1).
 *
 * Usage:
 *   AI_GATEWAY_API_KEY=... node scripts/generate-studio-icons.mjs [--style liquid-chrome]
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const API_KEY = process.env.AI_GATEWAY_API_KEY ?? process.env.VERCEL_AI_GATEWAY_API_KEY;
const GATEWAY_URL = process.env.AI_GATEWAY_URL ?? "https://ai-gateway.vercel.sh/v1/images/edits";
const MODEL = process.env.AI_GATEWAY_IMAGE_MODEL ?? "google/imagen-3.0-generate-002";
const OUT_DIR = resolve("apps/web/public/studio-icons");
const REF_IMAGE = resolve("apps/web/public/brand/vapor-mark-tile.svg");

const STYLES = [
  {
    slug: "liquid-chrome",
    name: "Liquid Chrome",
    prompts: {
      a: "Polished mirror-finish liquid silver chrome 3-wisp Euler spiral with rounded pillowed 3D bevels raised over deep satin black obsidian.",
      b: "Sculpted mercury-silver rounded chrome wisps with higher dome relief and cool-steel specular highlights over matte jet-black.",
      c: "High-contrast dark-studio chrome extrusion with sleek rounded edges over rich carbon-black.",
    },
  },
  {
    slug: "vellum-scribe",
    name: "Vellum Scribe",
    prompts: {
      a: "Deep iron-gall black ink engraved medieval manuscript woodcut with fine crosshatched burin lines on warm antique calfskin parchment.",
      b: "Illuminated medieval engraving in sepia-black ink with subtle antique gold-leaf edge glint on aged vellum parchment.",
      c: "Copperplate-engraved medieval manuscript emblem in charcoal ink pressed into handmade ivory rag parchment.",
    },
  },
  {
    slug: "vesper-glass",
    name: "Vesper Glass",
    prompts: {
      a: "Luminous cathedral stained-glass lancet (amber, cobalt, opal glass) leaded into a carved dark Gothic limestone wall.",
      b: "Frosted alabaster and sea-glass stained-glass wisps leaded into weathered charcoal ashlar stone masonry.",
      c: "Medieval rose-window stained glass (sapphire, ruby-amber, ivory) set deeply into textured dark cathedral stone.",
    },
  },
  {
    slug: "morning-canopy",
    name: "Morning Canopy",
    prompts: {
      a: "Sunlit cream plaster studio wall washed in warm morning sunlight dappled through tree leaves and a window, framing the sculpted Vapor wisps.",
      b: "Warm-cream limewash wall bathed in golden-hour window light and delicate olive-leaf shadows with luminous relief wisps.",
      c: "Soft cream architectural studio wall with diagonal window-mullion and botanical leaf dappling over embossed plaster wisps.",
    },
  },
  {
    slug: "silver-nacre",
    name: "Silver Nacre",
    prompts: {
      a: "Iridescent white-and-pastel mother-of-pearl (nacre) flush-inlaid into satin-brushed sterling silver with crisp chased edges.",
      b: "Opalescent pearl nacre inlaid into dark-patinated brushed sterling silver plate.",
      c: "Japanese raden ivory mother-of-pearl seamlessly inlaid into gleaming satin-finish sterling silver.",
    },
  },
  {
    slug: "black-brilliant",
    name: "Black Brilliant",
    prompts: {
      a: "Precision-cut faceted white diamond sculpting the 3 Vapor wisps with crisp optical fire on velvet obsidian black.",
      b: "Architectural baguette-cut translucent diamond crystal wisps with icy refractions on matte pitch-black stone.",
      c: "Luxury horology macro photograph of clear faceted diamond carving the 3 Vapor wisps against deep obsidian black.",
    },
  },
];

const filterIdx = process.argv.indexOf("--style");
const onlySlug = filterIdx >= 0 ? process.argv[filterIdx + 1] : null;
const selected = onlySlug ? STYLES.filter((s) => s.slug === onlySlug) : STYLES;

if (!API_KEY) {
  console.error("Set AI_GATEWAY_API_KEY (or VERCEL_AI_GATEWAY_API_KEY) to generate via Vercel AI Gateway.");
  process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });
const refBytes = await readFile(REF_IMAGE);

for (const style of selected) {
  for (const [variant, prompt] of Object.entries(style.prompts)) {
    const form = new FormData();
    form.set("model", MODEL);
    form.set(
      "prompt",
      `Preserve the exact 3-wisp Euler spiral silhouette from the reference image. Full-bleed 1:1 square app icon, no text, no rounded border mask. ${prompt}`,
    );
    form.set("image", new Blob([refBytes], { type: "image/svg+xml" }), "vapor-mark.svg");
    form.set("size", "1024x1024");
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${API_KEY}` },
      body: form,
    });
    if (!res.ok) {
      throw new Error(`Vercel AI Gateway returned HTTP ${res.status}: ${await res.text()}`);
    }
    const payload = await res.json();
    const b64 = payload?.data?.[0]?.b64_json;
    if (!b64) throw new Error(`Missing image payload for ${style.slug}-${variant}`);
    const outPath = resolve(OUT_DIR, `${style.slug}-${variant}.png`);
    await writeFile(outPath, Buffer.from(b64, "base64"));
    console.log(`wrote ${outPath}`);
  }
}
