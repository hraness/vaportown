import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cloudflare } from "@cloudflare/vite-plugin";
import { prepareMusic } from "./music/build.mjs";

export default defineConfig(async () => {
  await prepareMusic();
  return {
    plugins: [react(), cloudflare()],
    // The standalone music templates have their own hashed module graph.
    optimizeDeps: { entries: ["index.html"] },
  };
});
