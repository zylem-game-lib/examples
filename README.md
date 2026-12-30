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

### In-game menus

Select **Menu** or press **Esc** inside a demo to pause. Use **↑** and **↓** to select an action and **Enter** to confirm. In **Options**, use **Tab** to move between controls. **OK** applies changes. **Cancel** or **Esc** discards them.

The shared menu can show control hints and a frame counter or resize the bottom bar. **Restart** starts a fresh demo. Pong has settings for effects, volume, key hints and court color. Zuchons keeps its own pause menu.

| Demo | Theme | Fonts |
| --- | --- | --- |
| Classic remakes (`pong`, `breakout`, `space-invaders`, `asteroids`, `robotron`) | Breeze | Breeze and Pop |
| FPS | Foundry | Foundry and Gauge |
| Every other demo | Orbit | Orbit and Comet |

The [gallery UI](src/demos/_shared/demo-ui.ts) selects the theme by demo id. FPS is the only Foundry demo. Zuchons keeps its own pause menu. Add a control hint there for a new example. Demos without a hint show their name.

### Mobile landscape play

On a phone or tablet, rotate an active demo into landscape to hide the bottom menu and build label. The game uses the available viewport height, and its touch controls no longer reserve space for the hidden menu.

Tap **Show menu** in the upper-right corner to access the demos or editor, then **Hide menu** to return to play. Rotating back to portrait restores the bottom bar. Rotation keeps the current game running; the home screen keeps its browsing controls in either orientation.

### Radio Dialog

Open **Game Demos → [Radio Dialog](http://localhost:9001/demos/radio-dialog)** to answer Nova's call. Click or tap a reply, or press Enter to reveal the message and again to advance. Use the left and right arrows to select a reply. Choose **Replay** to try the other ending.

The [demo source](src/demos/radio-dialog/radio-dialog.ts) uses `createDialog` from `@zylem/game-lib/cinematics`. The [panel tiles](src/demos/radio-dialog/panel.png) form a 3 × 3 sheet. The edges and center repeat while the four corners stay fixed. The portrait, animated signal icon, speaker, message and buttons each have their own entrance and exit transitions.

### Zuchons

Open **Game Demos → Zuchons**. Click or tap the title screen or press Enter, then choose Captain, Princess or Zoot Suit Rival and select **Start**. Move with ←/→ or A/D, hold Shift to run and hold ↑ or Space for a higher jump. On touchscreens, use the stick and **Jump**, **Run** and **Box** buttons. Press M to toggle sound, or use **Sound** from Character Select onward. [Play locally](http://localhost:9001/demos/zuchons-quest)

Land on a wooden box and press **X** or tap **Box** to lift it. Press again to throw it in the direction you're facing. All three Zuchons can jump while carrying a box, but they walk at 65% speed and can't sprint. Captain breaks blocks and pushes barrels, Princess floats while descending and bounces off crabs, and Zoot Suit Rival sprints faster with longer coyote time and immunity to coyote howls.

In Harbor Approach, throw boxes to defeat crabs, seagulls and coyotes, and break the life urn for an extra life. The course has three starting lives and 12 optional coins; reach the exit flag to win and see your completion time. Play again resets the run. [Course definition](src/demos/zuchons-watch/courses.ts)

During the course, choose **Level Mesh** to edit the current level. The toolbar keeps the side view, the live actors and collected coins in their current state. Use the camera menu to choose another view.

Harbor Approach uses [quest-props.png](public/beacon-run/quest-props.png) for boxes, barrels, spikes, blocks and planks. [cove-enemies.png](public/beacon-run/cove-enemies.png) contains the seagull and coyote animations. Crabs and coins use `sprites.png`. After editing `public/beacon-run/tiles.png`, run `pnpm run build:beacon-tiles` to regenerate the padded 160 × 160 tiles. [Sprite dimensions](src/demos/zuchons-watch/art.ts) · [Shared tileset](public/beacon-run/copper-coast.tsj) · [Tile packing script](repo-actions/build-beacon-tiles.mjs)

To import this simplified demo as an editable local Creator project, run `pnpm run creator:zuchons-watch`. [Creator setup and authoring notes](src/demos/zuchons-watch/CREATOR.md)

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
