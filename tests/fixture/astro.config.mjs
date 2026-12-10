import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";

// The marketing fixture renders the theme's mascot, sprites and favicons,
// which the package serves from packages/ui/public. Consumers point
// `publicDir` at the same directory (see comail-web's astro.config.mjs), so
// the fixture does too — without it the built page's images 404 and the
// visual review is meaningless.
export default defineConfig({
  publicDir: fileURLToPath(new URL("../../packages/ui/public/", import.meta.url)),
  // Astro 7 defaults `compressHTML` to "jsx", which strips the whitespace
  // between inline elements and glues words to links ("waitlist.Help").
  // comail-web pins the v6 HTML-aware behavior; mirror it so the fixture's
  // text layout matches the page it stands in for.
  compressHTML: true,
});
