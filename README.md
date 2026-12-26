# Comail site UI

`@comail-atproto/site-ui` packages shared Astro layouts (`Layout.astro`, `MarketingLayout.astro`), components (`Wordmark`, `EnvelopeSwarm`, `RuntimeVersion`, `DeletionBanner`, `PendingApprovalBanner`), themes (`default`, `halloween`, `mxmas`), API types (`lib/api.ts`), handle typeahead, styles, self-hosted fonts, and brand artwork. Its only dependency is an Astro peer (`^7.2.8`).

## Local tests and theme preview

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
PUBLIC_COMAIL_THEME=mxmas npm test # preview a seasonal theme in tests/fixture/dist/index.html
```

## Packaging and installation

```sh
mkdir -p dist
(cd packages/ui && npm pack --ignore-scripts --pack-destination ../../dist)
```

Pin a release tarball under `@comail/site-ui` to install without private registry authentication.

```json
{
  "dependencies": {
    "@comail/site-ui": "https://github.com/comail-atproto/site-ui/releases/download/v0.0.12/comail-atproto-site-ui-0.0.12.tgz"
  }
}
```

Set `Layout.astro`’s `sourceHref` to override the footer’s Source link. If your app runs on a different host, set `publicOrigin` to the public site’s origin without a trailing slash. This points the home, Terms, Privacy, Acceptable use, FAQ, and About links to the public site.

## License

Source is [AGPL-3.0-or-later](LICENSE). Young Serif, Atkinson Hyperlegible, and JetBrains Mono keep their SIL Open Font License notices and provenance manifests under `packages/ui/public/branding/` (from `comail-atproto/branding`). Artwork is redistributed with Comail's permission.

## Credits

The mxmas theme was contributed by shh.
