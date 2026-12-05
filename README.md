# Comail site UI

`@comail-atproto/site-ui` provides Astro components, styles, fonts and product
artwork for Comail applications. Its only dependency is an Astro peer.

Version 0.0.8 updates the package repository and the layout's Source link to this
repository and makes that link configurable through `sourceHref`. It removes the
private registry setting and retains the existing artwork and licenses.

## Package

Use Node 26.12.1 with its bundled npm 11.19.1 to reproduce the archive.
Run the pack command from the repository root.

```sh
mkdir -p dist
(cd packages/ui && npm pack --ignore-scripts --pack-destination ../../dist)
shasum -a 256 --check SHA256SUMS
```

The GitHub-hosted check runs the same pack command and verifies `SHA256SUMS`
with read-only permissions and no configured secrets. No install, build,
registry token or Branding checkout is needed to create the archive.

Expected SHA-256: `fd52059acff7f08b3bb2975992d97c4a453f709d7e8da9360e90198b8740f082`.

Expected npm integrity:
`sha512-EOwTu9HApzqz02lPCW1clspgDGrNcAcj4GdoltmPDkNyqEOQj3/psnBbDAaFrmRZwffJG7b3y3T/dECAcBkVuQ==`.

Install the release tarball as a direct dependency.

```json
{
  "dependencies": {
    "@comail/site-ui": "https://github.com/comail-atproto/site-ui/releases/download/v0.0.8/comail-atproto-site-ui-0.0.8.tgz"
  }
}
```

This direct tarball dependency works without registry authentication. Keep its
integrity in the consumer lockfile. Existing imports such as
`@comail/site-ui/theme` and `@comail/site-ui/layouts/Layout.astro` stay the same.

## Test the source link

Run `npm ci --ignore-scripts --no-audit --no-fund` and `npm test`. The test builds
two Astro pages. It checks that the default Source link points here and that
`sourceHref` lets an application link to its own repository.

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
