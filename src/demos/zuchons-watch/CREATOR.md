# Recreating Zuchon's Watch in Zylem Creator

From the examples repository, run `pnpm run creator:zuchons-watch` with local Creator running. The command creates a new project, uploads the artwork and audio to your asset library, and prints its Game mode URL. Each run creates a separate copy. To use a different local address, pass it after the script name.

Creator 0.8.1 includes the stage level import endpoint. Run `pnpm install --frozen-lockfile` in both repositories and `pnpm dev` in Creator. Creator's local development sign-in (`DEV_AUTH_EMAIL`) works with the importer. For a server using session authentication, supply your session through the `CREATOR_COOKIE` environment variable.

## The six stages

The six `createStage` calls in `src/game.ts` correspond to Workbench thumbnails **Stage 1** through **Stage 6** in the order below. Open a thumbnail to work on one scene, or start Game Preview from the title for a full run.

| Stage | Contents | Exit |
| --- | --- | --- |
| 1. Title | Coastal cover, game title, New game, controls and sound | New game or Enter opens Character Select. |
| 2. Character Select | 3×2 animated Zuchon roster, Start button, controls and sound | Select a Zuchon and click Start or press Enter to start Harbor Approach with three lives and zero coins. |
| 3. Harbor Approach | 48 tiles wide, 12 coins, jump-through ledges, spikes, two pits and one crab | Reach the flag to enter Copper Coast. |
| 4. Copper Coast | 96 tiles wide, 24 coins, three crabs, four pits, spikes, a checkpoint and the lighthouse | Reach the lighthouse door to win. |
| 5. You Win | Final coin count and Play again | Return to Character Select for a fresh run. |
| 6. Game Over | Final coin count and Play again | Return to Character Select for a fresh run. Losing the last life in either course leads here. |

## Editing an imported course

Harbor Approach lives in `src/generated/stage-3.level.ts` and Copper Coast in `src/generated/stage-4.level.ts`. These are the same version 2 `LevelDocument` modules that Creator writes when you save a level made in Level Builder. Each contains the tile grid, atlas and collision shapes under `tilemap`, and the actors, zones and spawns under `entities`. The atlas points to the image in your Creator asset library.

Open **Stage 3** in Game mode, switch to **Level Builder**, select a coin and move it. Save, reopen the stage and start **Game Preview** to collect the coin at its new position. Game Preview and the coin counter read the saved stage modules. To paint a new tile layout, edit the original `.tmj` and `.tsj` in `examples/public/beacon-run/` with Tiled, then run the importer to create a fresh project.

## Authoring the game

1. Use Game mode's **Stages** tool to create five stages in the order above. Use **HUD** to add anchored Text and Image elements. The title, counters, notices and buttons are native text. The HUD icons are image rectangles. Edit the title in `src/names.ts` and its font, color and placement in `src/interface.ts`.
2. Open **Variables** to inspect the game globals. `lives` starts at 3 and `coins` at 0. `coinTotal` comes from the coin placements in both courses. Saving an added or removed coin updates the total when the preview rebuilds. The gallery calculates it at build time, so the title needs only Harbor Approach. `level` holds the last course entered (0 at the title), `muted` controls effects and music, and `notice` supplies the transient HUD message.
3. Edit placed objects in Level Builder or the generated level module in Code mode. In Tiled, tile ID 6 is the jump-through crate. A point of class `Entity` selects its sprite factory with `entityType`, which becomes the native placement's `catalog.typeId`. A `Zone` rectangle selects `hurt`, `checkpoint`, `preload` or `finish` with its `action` property. The `beacon-runner` point places the hero and defines the initial respawn. The `trail-respawn` point marks Copper Coast’s checkpoint respawn.
4. Use the Platformer 2D behavior and a sprite sheet for the Zuchon. Set `maxJumps` to 1 and `coyoteTime` to 0.25 for a quarter-second grace period after running off a ledge. In `src/actors.ts`, each actor names its own cells in the shared sheet. Zylem displays the first named cell during the iris reveal. Gameplay then advances the Zuchon's idle and run animations, the crab's scuttle and the coin's spin. `src/level.ts` connects contacts, checkpoints, camera targets and touch input. Each entry in `src/characters.ts` assigns a FLAC theme to a Zuchon. `src/sound.ts` starts the selected theme in Harbor Approach, keeps it playing through Copper Coast and stops it on the result screen.
5. In the gallery, the title prefetches Harbor Approach and Harbor’s `coast-ahead` zone fetches Copper Coast’s map and tileset 12 tiles before the flag. Creator bundles the two native documents with the project. Copper Coast’s `beacon-ahead` zone warms the result screen’s artwork about 12 tiles before the door. Move either zone in Level Builder to adjust the distance.
6. In Game Preview, collect a coin and cross the flag. The Zuchon idles in place and the patrol freezes as the black iris closes. Zylem installs the next course under black, then opens the iris around the Zuchon’s spawn. Closing and opening each take 0.6 seconds. Menu screens dissolve through black. Coins and remaining lives carry across the gate.

## Where Creator needs Code or an external tool

| Task | Current workflow |
| --- | --- |
| Paint individual tiles and define tile collision classes | Use Tiled for the orthogonal grid and tileset collision metadata. The importer converts both to native level data. Creator can edit placements visually and exposes the tile cells and collisions in Code mode. |
| Connect a HUD button or bind a counter | The HUD tool places Text and Rect. Code connects `hoverArea({ onClick })`, keyboard input and `globalChange` or `globalChanges`. Edit this project's shared HUD factories in Code. Canvas text and buttons have no browser heading, tab stop or screen-reader button role. Enter and M are direct shortcuts. |
| Branch to a stage and configure the black iris | Stages and shader transitions have visual tools. In Code, `changeStage` calls `game.goToStage(destination, { transition })`. The engine’s `transition.cover` handles freezing gameplay, idling the named sprite, holding black during preparation and reopening. Use Code to configure its iris, dissolve and readiness callback. |
| Preload a course as the runner approaches a gate | Position a `preload` zone in Level Builder or Tiled. In gallery code the zone calls `preloadTiledLevel`. Both versions mount the destination with `stage.playLevel` behind the closed iris. |
| Turn Tiled markers into animated actors | Code registers the runner, coin and crab factories, supplies their frame sequences, selects runner animations, and implements patrol movement and damage rules. |
| Follow the runner within the two map boundaries | Code configures the Fixed2D camera's follow target, horizontal lead and bounds. |
| Play event sounds and carry music between courses | Creator Music mode authors songs. Code connects the WAV cues and the selected character’s FLAC loop to collisions, stage changes, visibility and mute. |

The imported project keeps these rules in ordinary TypeScript. Its `src/resources.ts` imports both native level modules and resolves media from Creator's asset library. The gallery uses `loadTiledLevel` at runtime and the importer uses `parseTiledLevel` on the same source files. Both go through the engine's Tiled converter.
