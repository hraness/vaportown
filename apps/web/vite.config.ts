import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { emitStaticBlogHtmlPlugin, prepareBlog } from "./blog/build.mjs";
import { prepareMusic } from "./music/build.mjs";

/**
 * Strips comments (whole-line and trailing) and leading indentation inside @vaportown/mockups
 * GLSL shader template strings while preserving preprocessor directives intact.
 */
function compactGlslShaders(): Plugin {
  const cleanGlslBody = (glsl: string): string =>
    glsl
      .replace(/^[ \t]*\/\/.*$/gm, "")
      .replace(/[ \t]+\/\/ .*$/gm, "")
      .replace(/^[ \t]+/gm, "")
      .replace(/[ \t]+$/gm, "")
      .replace(/\n{2,}/g, "\n");

  return {
    name: "vaportown:compact-glsl",
    apply: "build",
    transform(code, id) {
      if (id.includes("/packages/mockups/src/webgl/") && code.includes("/* glsl */")) {
        const next = code.replace(
          /\/\* glsl \*\/\s*`([\s\S]*?)`/g,
          (_match, body: string) => `\`${cleanGlslBody(body)}\``,
        );
        return next === code ? null : { code: next, map: null };
      }
      return null;
    },
  };
}

export default defineConfig(async () => {
  await Promise.all([prepareMusic(), prepareBlog()]);
  return {
    plugins: [compactGlslShaders(), react(), cloudflare(), emitStaticBlogHtmlPlugin()],
    // The Worker is a deployed ES module. Vite otherwise leaves SSR output uncompressed.
    environments: { vaportown: { build: { minify: true } } },
    // The standalone music templates have their own hashed module graph.
    optimizeDeps: { entries: ["index.html"] },
  };
});
