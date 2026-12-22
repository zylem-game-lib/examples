# Recreating Zuchons in Zylem Creator

From the examples repository, run `pnpm run creator:zuchons-watch` with local Creator running. The command creates a new project, uploads the artwork and audio to your asset library, and prints its Game mode URL. Each run creates a separate copy. To use a different local address, pass it after the script name.

Creator 0.8.1 includes the stage level import endpoint. Run `pnpm install --frozen-lockfile` in both repositories and `pnpm dev` in Creator. Creator's local development sign-in (`DEV_AUTH_EMAIL`) works with the importer. For a server using session authentication, supply your session through the `CREATOR_COOKIE` environment variable.

## Stage order

Every stage shares the cursor defined by `questCursor` in `src/art.ts`. Its two glove poses and eight loading frames come from `quest-cursor.png` in the Asset Library.

The Workbench lists 5 stages. **Stage 1** is the dark blue `"Zuchons"` title screen and **Stage 2** is Character Select with three playable Zuchons (`Captain`, `Princess`, and `Zoot Suit Rival`). Start a run with three lives.

| Stage | Area | Course | Coins | Exit |
| --- | --- | --- | ---: | --- |
| 3 | Cove | Harbor Approach | 12 | Flag |

Click or tap the title screen or press Enter to open Character Select. Finish Harbor Approach to reach **Stage 4** (You Win). Choose **Back to title** or press Enter to return. After **Stage 5** (Game Over), **Play again** returns to Character Select. Collecting all 12 coins is optional.

The title plays **Beyond the Lighthouse**. If the browser blocks autoplay, press **→** to hear it without leaving the title. **Paws on Deck** plays while you browse the three characters. Starting a run switches to your Zuchon's theme. Press **M** to mute or resume the music and effects.

Press **Escape** or **Enter** during Harbor Approach, or tap **Pause**. Use the arrow keys and Enter, or tap a button, to resume, change sound settings, or quit to the title. The course clock stops during pauses and transitions. Starting a new run clears the time.

The title, character cards, course HUD, and results use the Harbor and Rally fonts. Edit `src/skin.ts` to change the button and window styles. The importer includes the UI images in the Asset Library and the web fonts in `src/resources.ts`.

## Using boxes and barrels

Stand beside or on a resting box and press **X** or tap **Box** to pick it up. Press again to throw it in the direction you face. All three Zuchons can jump while carrying a box, walk at 65% speed and resume sprinting after throwing. Captain can break blocks and push barrels, Princess floats while descending and bounces off crabs, and Zoot Suit Rival sprints faster with longer coyote time and immunity to coyote howls.

Hold **↓** or **S** on the ground to duck under a passing seagull. On touchscreens, pull the stick down. Release to stand up. A low-flying gull can still hit you. Taking damage drops the box and plays the hit animation before respawning. Losing the final life reveals the ghost as the screen closes.

Harbor Approach has one **life urn**. Stomp it or throw a box at it. Touch the green flame to gain one life, even if you already have three. The shards stay behind.

Walking raises small puffs of dust. The faster you move along the ground, the larger and more frequent the puffs become. A box that hits an enemy or an intact urn bursts into wood chips and smoke. A missed throw leaves the box available to use again.

Each Zuchon uses nine rows of six 64 × 64 frames. `src/characters.ts` defines the timings and crate grips. `src/runner.ts` attaches the separate 24 × 24 `zuchon-box.png` at 150 ms into pickup and releases it 240 ms into the throw. The original crate tile remains in `quest-props.png` for the level editor.

## Editing an imported course

Harbor Approach has a version 2 `LevelDocument` module under `src/generated/stage-3.level.ts`. It contains the tile grid, atlas and collision shapes under `tilemap`, and the actors, zones and spawns under `entities`.

Open **Stage 3** in Game mode, switch to **Level Builder**, select a coin and move it. Save, reopen the stage and start **Game Preview** to collect the coin at its new position. To paint a new tile layout, edit `examples/public/beacon-run/harbor-approach.tmj` with Tiled, then run the importer to create a fresh project.
