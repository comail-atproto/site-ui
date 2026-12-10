# Comail site UI

`@comail-atproto/site-ui` provides Astro components, styles, fonts and product
artwork for Comail applications. Its only dependency is an Astro peer.

Version 0.0.8 updates the package repository and the layout's Source link to this
repository and makes that link configurable through `sourceHref`. It removes the
private registry setting and retains the existing artwork and licenses.

Version 0.0.9 uses the ordinary theme by default. Applications can still set
`PUBLIC_COMAIL_THEME=halloween` for the seasonal theme.

Version 0.0.10 adds the winter `mxmas` theme and its snowflake sprite artwork.
Applications select it with `PUBLIC_COMAIL_THEME=mxmas`.

Version 0.0.11 enlarges the mxmas mascot to 710 by 630 pixels, the same width
as the other mascots, so it stays sharp on high-density screens.

## Package

Run the pack command from the repository root. CI runs the same command to check
that the package builds.

```sh
mkdir -p dist
(cd packages/ui && npm pack --ignore-scripts --pack-destination ../../dist)
```

Install the release tarball as a direct dependency.

```json
{
  "dependencies": {
    "@comail/site-ui": "https://github.com/comail-atproto/site-ui/releases/download/v0.0.11/comail-atproto-site-ui-0.0.11.tgz"
  }
}
```

This direct tarball dependency works without registry authentication. Keep its
integrity in the consumer lockfile. Existing imports such as
`@comail/site-ui/theme` and `@comail/site-ui/layouts/Layout.astro` stay the same.

## Test the fixture

Run `npm ci --ignore-scripts --no-audit --no-fund` and `npm test`. The test builds
a fixture site and checks the theme registry. The fixture's `index.html` renders a
stand-in for the Comail marketing homepage — topbar, hero with the mascot and
tagline, relay band, letter features and footer — so a theme can be reviewed in a
browser. `source/` and `override/` check that the default Source link points here
and that `sourceHref` lets an application link to its own repository.

Themes are selected at build time, so review one by rebuilding the fixture with
the theme set and opening `tests/fixture/dist/index.html`:

```sh
PUBLIC_COMAIL_THEME=mxmas npm test
```

Applications can override the link without changing other layout options:

```astro
<Layout title="Inbox" sourceHref="https://github.com/comail-atproto/inbox">
  <slot />
</Layout>
```

## License and attribution

The package declares AGPL-3.0-or-later. The original [LICENSE](LICENSE) and
all source notices are preserved. This extraction does not change authorship.

Young Serif, Atkinson Hyperlegible and JetBrains Mono retain their SIL Open Font
License notices under `packages/ui/public/branding`. Their manifests preserve
upstream revisions, file hashes and font conversion details. The wordmark keeps
its Young Serif notice and generation manifest. These fonts and notices were
copied from Comail’s branding source.

Product artwork is retained unchanged. Comail has permission to redistribute the artwork in this package. The font notices remain separate from the artwork rights.
