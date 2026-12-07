# Zylem Examples

Example applications and playground for the [Zylem](https://github.com/zylem-game-lib/zylem) game framework.

Live demos: [https://zylem-examples.onrender.com/](https://zylem-examples.onrender.com/)

This repository replaces the older showcase that was pinned to `@zylem/game-lib@0.3.16`. It now ships the current demos suite plus the SpacetimeDB multiplayer server used by the multiplayer lobby example.

## Requirements

- Node >= 22.12.0
- pnpm >= 10.32.1
- A WebGPU-capable browser
- [SpacetimeDB CLI](https://spacetimedb.com/install) for multiplayer demos

## Quick start

```bash
pnpm install
pnpm dev
```

Vite serves the app on [http://localhost:9001](http://localhost:9001) by default.

Run `pnpm build` followed by `pnpm preview` to try the production bundle locally. On localhost, Vite proxies demo assets through `/cdn`. The deployed gallery loads them directly from the CDN.

### Zuchon's Watch

Open **Game Demos → Zuchon's Watch** and choose **New game** or press Enter. Move with ←/→ or A/D and hold ↑ or Space for a higher jump. On touchscreens, use the stick and A. Click **Sound** or press M to toggle music and effects. [Play locally](http://localhost:9001/demos/zuchons-watch)

During either course, choose **Level Mesh** to edit the current level. The toolbar keeps the side view, the live actors and collected coins in their current state. Use the camera menu to choose another view.

Harbor Approach runs for 48 tiles and holds 12 coins. Near the flag, the game prefetches the 96-tile Copper Coast and its 24 coins. At the gate, gameplay pauses and the Zuchon idles as a black iris closes around it. The iris opens on the next spawn once the course is ready. Reach the lighthouse door for **You Win**. Both courses share three lives. Spikes, crabs and pits cost a life, and Copper Coast has a checkpoint. Losing the last life opens **Game Over**. Play again resets both courses. [Harbor Approach map](public/beacon-run/harbor-approach.tmj) · [Copper Coast map](public/beacon-run/copper-coast.tmj)

`sprites.png` has eight columns and two rows. The two HUD portraits preserve the frame proportions. After editing `public/beacon-run/tiles.png`, run `pnpm run build:beacon-tiles` to regenerate the padded 160 × 160 tiles both maps use. [Sprite dimensions](src/demos/zuchons-watch/art.ts) · [Shared tileset](public/beacon-run/copper-coast.tsj) · [Tile packing script](repo-actions/build-beacon-tiles.mjs)

To recreate Zuchon's Watch as an editable local Creator project, run `pnpm run creator:zuchons-watch`. The importer converts both Tiled courses into native stage modules that you can edit, save and play in Level Builder. [Creator setup and authoring notes](src/demos/zuchons-watch/CREATOR.md)

### Multiplayer (optional)

```bash
pnpm server:start          # terminal A — SpacetimeDB on 127.0.0.1:2001
pnpm server:dev            # terminal B — build + publish local DBs
pnpm dev                   # terminal C — Vite client
```

Regenerate client bindings after schema changes:

```bash
pnpm server:generate:bindings
```

## Dependencies

Published `@zylem/*` packages:

- `@zylem/game-lib`
- `@zylem/behaviors` (used by the destructible geometry worker)
- `@zylem/editor`
- `@zylem/ui`
- `@zylem/shaders`
- `@zylem/assets`
- `@zylem/bridge` (direct for Vite/pnpm resolution; also used transitively by game-lib/editor)

The gallery uses `@zylem/game-lib@0.12.6` and `@zylem/editor@0.10.2` for native Tiled level import and editing. Its Tiled map types come from `@zylem/bridge@0.10.2`. Jump-through platforms and ledge jump timing use `@zylem/behaviors@0.9.5` and `@zylem/runtime@0.9.2`. The patch for `@zylem/ui@0.9.12` guards empty slider values.

Local engine iteration uses the polyrepo manager (`zw link`) against sibling checkouts under `zylem-projects/`.

## Scripts

| Script                               | Description                    |
| ------------------------------------ | ------------------------------ |
| `pnpm dev`                           | Vite playground                |
| `pnpm build`                         | Production SPA → `dist/`       |
| `pnpm test:e2e`                      | Playwright e2e                 |
| `pnpm screenshot:local`              | Capture every demo screenshot  |
| `pnpm screenshot:local -- --missing` | Capture demos that have no PNG |
| `pnpm screenshot:local -- <id>`      | Capture one demo               |
| `pnpm server:start`                  | Start SpacetimeDB              |
| `pnpm server:dev`                    | Build + publish local modules  |
| `pnpm render:build`                  | Render static-site build       |

## Screenshots

`pnpm screenshot:local` starts the Vite app when it is not already running and writes `screenshots/<id>.png`. Pass `--missing` to skip demos that already have a file, or a demo id to capture just that one.

Pushing to `main` runs `.github/workflows/screenshots.yml`, which captures every demo and uploads the PNGs to the R2 bucket behind `assets.zylem.cloud` at `examples/previews/<id>.png`. The job does not commit the files. It needs these Actions secrets:

- `CLOUDFLARE_API_TOKEN` — account token with R2 edit on the bucket
- `CLOUDFLARE_ACCOUNT_ID`
- `R2_BUCKET` — the bucket name behind `assets.zylem.cloud`

The Render static site reads them from `https://assets.zylem.cloud/examples/previews` (`VITE_EXAMPLES_PREVIEW_CDN_BASE_URL` in `render.yaml`). A local `pnpm dev` keeps using the PNGs in `screenshots/`.

## Deploy (Render)

`render.yaml` defines a split deploy:

1. **zylem-spacetimedb-api** — Docker SpacetimeDB API (`server/render/Dockerfile.api`)
2. **zylem-examples** — static site from `dist/` with `VITE_STDB_URI` pointing at the API

Build command: `sh ./scripts/render-build.sh`
