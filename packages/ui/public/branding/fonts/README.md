# Comail UI fonts

Young Serif Regular sets display headings, Atkinson Hyperlegible sets body text and controls, and JetBrains Mono sets code. Serving these WOFF2 files locally avoids external Google Fonts requests.

Copy this directory from one reviewed `branding` revision and import `fonts.css` before application styles. Keep all three SIL Open Font License notices with the font files. `@comail/branding/fonts/*` exports the same files for npm consumers.

`manifest.json` pins the Google Fonts revision, source paths, SHA-256 hashes, and FontTools version for the unsubsetted WOFF2 files. Rebuild a file from its pinned TTF with:

```sh
uv run --with 'fonttools[woff]' fonttools ttLib.woff2 compress source.ttf -o output.woff2
```

Young Serif ships Regular (400) only; do not synthesize bold or italic wordmarks. Application tests should block external font hosts and verify local font loading under the page content security policy.

Copied from `comail-atproto/branding` revision `2ddfc38b08b11c7f77fe032224fa81b5cf96aad6` (`@comail/branding` 0.2.0).
