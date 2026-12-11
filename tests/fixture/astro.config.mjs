import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";

// Serve shared package assets from packages/ui/public, matching consumer apps.
export default defineConfig({
  publicDir: fileURLToPath(new URL("../../packages/ui/public/", import.meta.url)),
  // Match comail-web HTML whitespace compression.
  compressHTML: true,
});
