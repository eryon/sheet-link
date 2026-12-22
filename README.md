# PF2e Sheet Link

![Supported FVTT](https://img.shields.io/endpoint?url=https%3A%2F%2Ffoundryshields.com%2Fversion%3Fstyle%3Dflat%26url%3Dhttps%3A%2F%2Fgithub.com%2Feryon%2Fsheet-link%2Freleases%2Flatest%2Fdownload%2Fmodule.json)

This module offers gamemasters and players different ways to manage multiple actor sheets and get the most out of their
available screen real estate.

## Features

### Rolodex

The rolodex is a window that acts like a filing system or tab-based collection of other sheets. You can add sheets to
the rolodex by clicking the "Rolodex" option in the header of an actor sheet's window frame.

### Tablink

This feature provides a way to link two or more tab-based sheets together, causing all linked sheets to share the same
activate tab, regardless of which sheet you are interacting with. For example, a summoner with their character sheet and
their eidolon character sheet could use tablink to ensure both sheets track the same active tab.

## Roadmap

- (rolodex) add support for 5e

## Development

```sh
pnpm install
pnpm dev:setup     # writes .env, links dist/ into Data/modules, links Foundry source into foundry/
pnpm dev           # build + watch + launch Foundry with --hotReload
```

Set `FOUNDRY_WORLD` in `.env` to launch straight into a world.

| Script       | Purpose                                   |
| ------------ | ----------------------------------------- |
| `pnpm build` | Clean production build into `dist/`       |
| `pnpm watch` | Build and watch without launching Foundry |
| `pnpm lint`  | Biome check (`lint:fix` to apply fixes)   |

- `src/` — bundled by esbuild: `index.mjs` → `scripts/module.js`, `styles/module.css` → `styles/module.css`
- `static/` — copied verbatim into `dist/` (`module.json`, `lang/`, `templates/`)

## Releasing

1. Add a version section to `CHANGELOG.md`.
2. Publish a GitHub release tagged `vX.Y.Z`.

The `Publish Release` workflow stamps the version and download URLs into `module.json`, builds, attaches
`module.json` and `module.zip` to the release, and publishes to the Foundry package registry. Requires a
`PACKAGE_TOKEN` repository secret.
