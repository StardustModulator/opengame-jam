# Assets and licences

## Current build
The world, robots, effects, sound and music are still drawn or synthesised by the game's own code. The menus and the run review also bundle these files, all served locally:

| Asset | Used for | Source | Licence |
|---|---|---|---|
| `public/fonts/Dune_Rise.woff2` | Names, titles, buttons | Dune Rise by Fontswan | SIL OFL 1.1, `public/fonts/License.txt` |
| `public/fonts/Roboto-Regular.woff2`, `Roboto-Bold.woff2` | Sentences, numbers, small HUD text | Roboto | Apache 2.0, `public/fonts/Roboto-LICENSE.txt` |
| `public/instruments/mission-data-symbol.png` | Play, Review run, review header | Mission Data Symbol, FreeGameAssets Sci-Fi Icons (resized) | CC0 1.0 |
| `public/instruments/*.svg` (`play`, `pause`, `rotate-ccw`, `step-forward`, `route`) | Menu and review controls | Lucide | ISC |

Links and full icon notices are in `public/instruments/CREDITS.txt`, which Credits opens in the game. The review bundles OpenUI (`@openuidev/react-lang`), React and Zod as compiled code, all MIT.

## Original 20-room build (historical)
TEACH MODE ships **no image, audio, font or model files**. Everything is drawn or synthesised at runtime by code written for this game during the jam (repo started 5 Dec 2026).

| Asset | What it is | Source | Licence |
|---|---|---|---|
| Robot (SERVO), echoes | Canvas 2D vector drawing in `src/draw.ts` (`drawBot`) | Original code | Owned by Shiva Karri (all rights reserved unless he picks a licence) |
| Tiles, spikes, doors, plates, lasers, belts, lifts, timer buttons, dock, robot arms, title scene, death debris | Canvas 2D drawing in `src/draw.ts` / `src/main.ts` | Original code | Same |
| Background grid and gears | Procedural drawing (`gear()` in `src/draw.ts`) | Original code | Same |
| Sound effects | WebAudio oscillators + generated white noise in `src/audio.ts` | Original code | Same |
| Music | Procedural A-minor sequence in `src/audio.ts` (bass, arpeggio, hats) | Original code | Same |
| Fonts | The player's own system fonts (`system-ui`, `ui-monospace`, Menlo, Consolas…), nothing bundled | OS | n/a (not distributed) |
| Level designs | `src/levels.ts` (20 levels) | Original | Same |

Build tooling (not shipped in the game, or shipped only as compiled code):
| Tool | Licence |
|---|---|
| Vite (bundler; only its tiny module-preload helper ends up in the build) | MIT |
| TypeScript | Apache-2.0 |
| Playwright (tests only) | Apache-2.0 |

AI tools: the code was written with AI coding assistance (see SUBMISSION.md for the disclosure and the model list). No AI-generated images, audio or 3D models are used.
