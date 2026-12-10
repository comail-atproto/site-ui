# Comail site UI

`@comail-atproto/site-ui` packages shared Astro layouts, components, themes, API types, styles, UI fonts, and brand artwork for Comail web applications. Its only dependency is an Astro peer (`^7.2.8`).

## What it provides

- **Layouts**: `Layout.astro` (public legal/info pages and account navigation shell, with configurable `sourceHref` and `publicOrigin`) and `MarketingLayout.astro` (full-bleed landing pages).
- **Components & scripts**: `Wordmark.astro`, `EnvelopeSwarm.astro`, `RuntimeVersion.astro`, `DeletionBanner.astro`, `PendingApprovalBanner.astro`, `lib/api.ts`, and `scripts/handle-typeahead.ts`.
- **Themes & styles**: `styles/globals.css`, `theme/ThemeStyles.astro`, and build-time themes (`default`, `halloween`, and `mxmas`) selected via `PUBLIC_COMAIL_THEME`.
- **Static assets**: `packages/ui/public/` serves self-hosted Young Serif, Atkinson Hyperlegible, and JetBrains Mono fonts, outlined wordmarks, Cammie artwork, background sprites, and OpenGraph images.

## Local development and tests

Install the test dependencies and run the fixture build and test suite (Node 26):

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
```

`npm test` builds `tests/fixture` into `tests/fixture/dist/` and runs `tests/*.test.mjs` to check theme selection (`default`, `halloween`, `mxmas`) and the `Layout.astro` `Source` link contract.

To preview a seasonal theme locally, rebuild the fixture with `PUBLIC_COMAIL_THEME` set and open `tests/fixture/dist/index.html`:

```sh
PUBLIC_COMAIL_THEME=mxmas npm test
```

## Packaging and consumer installation

Build the release tarball from the repository root (CI runs the same command):

```sh
mkdir -p dist
(cd packages/ui && npm pack --ignore-scripts --pack-destination ../../dist)
```

Consumers pin a release tarball URL under the `@comail/site-ui` alias so builds need no private registry authentication while keeping integrity hashes in `package-lock.json`:

```json
{
  "dependencies": {
    "@comail/site-ui": "https://github.com/comail-atproto/site-ui/releases/download/v0.0.11/comail-atproto-site-ui-0.0.11.tgz"
  }
}
```

Applications override the footer's `Source` link via `sourceHref`:

```astro
<Layout title="Inbox" sourceHref="https://github.com/comail-atproto/inbox">
  <slot />
</Layout>
```

## License and attribution

Source code is licensed under [AGPL-3.0-or-later](LICENSE).

Young Serif, Atkinson Hyperlegible, and JetBrains Mono keep their SIL Open Font License notices and provenance manifests under `packages/ui/public/branding/fonts` and `packages/ui/public/branding/wordmark`, copied from `comail-atproto/branding`. Product artwork is redistributed with Comail's permission; font licenses apply separately from artwork rights.
