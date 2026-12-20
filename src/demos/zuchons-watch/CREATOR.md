# Recreating Zuchons Quest in Zylem Creator

From the examples repository, run `pnpm run creator:zuchons-watch` with local Creator running. The command creates a new project, uploads the artwork and audio to your asset library, and prints its Game mode URL. Each run creates a separate copy. To use a different local address, pass it after the script name.

Creator 0.8.1 includes the stage level import endpoint. Run `pnpm install --frozen-lockfile` in both repositories and `pnpm dev` in Creator. Creator's local development sign-in (`DEV_AUTH_EMAIL`) works with the importer. For a server using session authentication, supply your session through the `CREATOR_COOKIE` environment variable.

## Stage order

Every stage shares the cursor defined by `questCursor` in `src/art.ts`. Its two glove poses and eight loading frames come from `quest-cursor.png` in the Asset Library.

The Workbench lists 14 stages. **Stage 1** is the title and **Stage 2** is Character Select. Start a run with three lives. Coins, remaining lives and the selected Zuchon carry across all ten courses.

| Stage | Area | Course | Coins | Exit |
| --- | --- | --- | ---: | --- |
| 3 | Cove | Harbor Approach | 12 | Flag |
| 4 | Cove | Copper Coast | 24 | Lighthouse door |
| 5 | Cove | Captain's Cove | 7 | Red flag |
| 6 | Cove | Lighthouse Pier | 7 | Lighthouse door |
| 7 | Streets | Swing Street | 7 | Teal doors |
| 8 | Streets | Jazz Row | 7 | Jazz hall doors |
| 9 | Garden | Crown Gardens | 7 | Rose arch |
| 10 | Garden | Rose Terrace | 7 | Hedge arch |
| 11 | Lunar Lookout | Lunar Lookout (outside) | 7 | Station airlock |
| 12 | Lunar Lookout | Station Deck (inside) | 7 | Final airlock |

Click or tap the title screen or press Enter to open Character Select. Finish Station Deck to reach **Stage 13** (You Win). Choose **Back to title** or press Enter to return. After **Stage 14** (Game Over), **Play again** returns to Character Select. Collecting all 92 coins is optional.

All six Zuchons and the landscape start in grayscale. The logo stays in color. Each victory restores the winning Zuchon's colors on the title screen. Win with all six Zuchons to restore the landscape. The title remembers each winner for the browser tab session, including reloads.

The title plays **Beyond the Lighthouse**. If the browser blocks autoplay, press **→** to hear it without leaving the title. **Paws on Deck** plays while you browse the six characters. Starting a run switches to your Zuchon's theme. Press **M** to mute or resume the music and effects.

Each course has its own clock. The win screen adds the ten times to the hundredth of a second. Pauses and transitions are excluded. Starting a new run clears the times.

## Title artwork

Open **Stage 1 → UI & HUD** in the Workbench, or choose **Arrange and animate** in HUD Creator. Select the background, a character or the logo. Drag to move it, enter X and Y, or use the arrow keys. Hold Shift for 10-pixel steps. **Full color** previews all six wins without changing progress.

Choose **Float vertically**, **Sway horizontally** or **Pulse**. Set the cycle in seconds and the travel in pixels or pulse in percent. **Save layout** writes the positions and animations to `src/title.hud.ts` and restarts the preview. **HUD elements** opens the same animation controls for text, rectangles, ovals and pictures.

## Using boxes and barrels

Stand beside or on a resting box and press **X** or tap **Box** to pick it up. Press again to throw it in the direction you face. All six Zuchons can jump while carrying a box, walk at 65% speed and resume sprinting after throwing. Only Captain and Green Astronaut can push barrels.

Hold **↓** or **S** on the ground to duck under a passing seagull. On touchscreens, pull the stick down. Release to stand up. A low-flying gull can still hit you. Taking damage drops the box and plays the hit animation before respawning. Losing the final life reveals the ghost as the screen closes.

Each course has one **life urn**. Stomp it or throw a box at it. Touch the green flame to gain one life, even if you already have three. The shards stay behind. Move the **Life urn** in Level Builder or add another with a unique name. Its center sits 0.375 units above the floor.

Running on the ground leaves a short dust trail. A box that hits an enemy or an intact urn bursts into wood chips and smoke. A missed throw leaves the box available to use again.

Each Zuchon uses nine rows of six 64 × 64 frames. `src/characters.ts` defines the timings and crate grips. `src/runner.ts` attaches the separate 24 × 24 `zuchon-box.png` at 150 ms into pickup and releases it 240 ms into the throw. The original crate tile remains in `quest-props.png` for the level editor.

A thrown box defeats the first enemy it hits. Boxes pass through planks from below or from the side. While carrying a box, the Zuchon's feet determine where you land.

The Cove has crabs, seagulls and coyotes. A nearby coyote's howl stuns you for 0.75 seconds. Zoot Suit Rival and Pachuca have `immuneToHowl` in `src/characters.ts` and can keep moving. Touching a coyote costs any character a life. Leave its range before it can howl again.

When replacing artwork, keep four pixels of padding around each 160 × 160 frame in `quest-props.png` and one around each 32 × 32 frame in `cove-enemies.png`. Keep the padding transparent except along the plank's sides. Repeat the plank's edge color through the inner three pixels there to keep adjoining tiles seamless.

## Editing an imported course

Each course has a version 2 `LevelDocument` module under `src/generated/`, from `stage-3.level.ts` through `stage-12.level.ts`. Each contains the tile grid, atlas and collision shapes under `tilemap`, and the actors, zones and spawns under `entities`. The atlas points to an image in your Creator asset library. The names and backgrounds are in `src/courses.ts`.

Open **Stage 3** in Game mode, switch to **Level Builder**, select a coin and move it. Save, reopen the stage and start **Game Preview** to collect the coin at its new position. Game Preview and the coin counter read the saved stage modules. To paint a new tile layout, edit the original `.tmj` and `.tsj` in `examples/public/beacon-run/` with Tiled, then run the importer to create a fresh project.

## Authoring the game

1. Keep the 14 stage calls in the order above so the Workbench can identify each course. The title uses eight separate sprites from `zuchons-quest-layers.psd`. The 1448 × 1086 composition fits inside the playfield with a soft backdrop on wide screens. Replace `quest-logo.png` to change the lettering. Counters, notices and buttons use native text in `src/interface.ts`.
2. Open **Variables** to inspect the game globals. `lives` starts at 3 and `coins` at 0. `coinTotal` comes from the coin placements in all ten courses. Saving an added or removed coin updates the total when the preview rebuilds. The gallery calculates it at build time, so the title needs only Harbor Approach. `level` holds the last course entered (0 at the title), `muted` controls effects and music, and `notice` supplies the transient HUD message.
3. Edit placed objects in Level Builder or the generated level module in Code mode. A Tiled point of class `Entity` selects its sprite factory with `entityType`, which becomes the native placement's `catalog.typeId`. Place `beacon-box` for a throwable box and `beacon-barrel` for a barrel. All courses use `quest-props.png`. In the first two maps, local tile ID 4 in `quest-props.tsj` is a one-way plank and ID 2 marks spikes over a hurt zone. Later courses use `beacon-spikes` sensors. A `Zone` rectangle selects `hurt`, `checkpoint`, `preload` or `finish` with its `action` property. The `beacon-runner` point places the hero and defines the initial respawn. The `trail-respawn` point marks Copper Coast’s checkpoint respawn.
4. Use the Platformer 2D behavior and a sprite sheet for the Zuchon. Set `maxJumps` to 1 and `coyoteTime` to 0.25 for a quarter-second grace period after running off a ledge. In `src/actors.ts`, each actor names its own cells in the shared sheet. Zylem displays the first named cell during the iris reveal. Gameplay then advances the Zuchon's idle and run animations, the crab's scuttle and the coin's spin. `src/level.ts` connects contacts, checkpoints, camera targets and touch input. Each entry in `src/characters.ts` assigns a FLAC theme to a Zuchon. `src/sound.ts` starts the selected theme in Harbor Approach, keeps it playing through Station Deck and stops it on the result screen.
5. In the gallery the title prefetches Harbor Approach, then each course prefetches the next map, tileset and backdrop about 12 tiles before its exit. Creator bundles all ten native documents with the project. The last preload zone warms the result screen. Move a preload zone in Level Builder to adjust the distance.
6. In Game Preview, collect a coin and cross the flag. The Zuchon idles in place and the patrol freezes as the black iris closes. Zylem installs the next course under black, then opens the iris around the Zuchon’s spawn. Closing and opening each take 0.6 seconds. Menu screens dissolve through black. Coins and remaining lives carry across the gate.

## Where Creator needs Code or an external tool

| Task | Current workflow |
| --- | --- |
| Paint individual tiles and define tile collision classes | Use Tiled for the orthogonal grid and tileset collision metadata. The importer converts both to native level data. Creator can edit placements visually and exposes the tile cells and collisions in Code mode. |
| Connect a HUD button or bind a counter | The HUD tool places Text and Rect. Code connects `hoverArea({ onClick })`, keyboard input and `globalChange` or `globalChanges`. Edit this project's shared HUD factories in Code. Canvas text and buttons have no browser heading, tab stop or screen-reader button role. Enter and M are direct shortcuts. |
| Branch to a stage and configure the black iris | Stages and shader transitions have visual tools. In Code, `changeStage` calls `game.goToStage(destination, { transition })`. The engine’s `transition.cover` handles freezing gameplay, idling the named sprite, holding black during preparation and reopening. Use Code to configure its iris, dissolve and readiness callback. |
| Preload a course as the runner approaches a gate | Position a `preload` zone in Level Builder or Tiled. In gallery code the zone calls `preloadTiledLevel`. Both versions mount the destination with `stage.playLevel` behind the closed iris. |
| Adjust enemy patrols | Set `radius` and `speed` on `beacon-crab`, `beacon-seagull` and `beacon-coyote` points. Edit `src/actors.ts` for animations, flight and howl range. Edit `src/level.ts` for stun duration, collisions and timing. |
| Follow the runner within the current map boundaries | Code configures the Fixed2D camera's follow target, horizontal lead and bounds. |
| Play event sounds and carry music between courses | Creator Music mode authors songs. Code connects the WAV cues and the selected character’s FLAC loop to collisions, stage changes, visibility and mute. |

The imported project keeps these rules in ordinary TypeScript. Its `src/resources.ts` imports all ten native level modules and resolves media from Creator's asset library. The gallery uses `loadTiledLevel` at runtime and the importer uses `parseTiledLevel` on the same source files. Both go through the engine's Tiled converter.
