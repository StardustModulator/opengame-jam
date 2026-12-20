# TEACH MODE / BLACKOUT

*Record a run. Your echo may turn on you.*

A robot puzzle-platformer for **OpenGame Game Jam #1** (Platformer track) by Shiva Karri. 36 missions across six sectors. Designed for a desktop browser and keyboard.

**Space** starts the campaign. **B** opens rehearsal: play any mission without writing campaign records. Hold **H** in a room to freeze the clock and inspect its circuit.

You are SERVO, a small factory robot stuck in teach mode. Press **R** and your run becomes a *take*: everything rewinds, and a holographic echo of you replays that exact motion while you play again. Echoes hold pressure plates, ignore lasers, let you stand on their heads, and freeze solid when their recording ends, even in mid-air. Reach the iris and tap **E** or **↓** on the green band. Three gears reward a clear, a fast final run and economical use of tape.

- A duet needs two versions of you: put the amber note on tape, then meet it at cyan. If you miss, press Enter to rewind with your takes intact.
- In four separated missions a recording turns hostile when you commit your second take. Counter twice on cyan. The tape remains a platform; after a purge you can rewind without fighting it again.
- Take the violet diamond to the iris or store it in a committed take. Collect all 36 for the second ending. Records are stored locally. A returning player keeps old unlocks and starts at the first unfinished room.

## Controls
| Action | Keys |
|---|---|
| Move | A / D or ← / → |
| Jump (hold for higher) | Space, W or ↑ |
| Commit take (record) | R |
| Dash through mesh, where equipped | Shift |
| Pulse / counter | E or ↓ |
| Scan while held | H |
| Undo last take | Z or Backspace |
| Restart run | Enter |
| Pause / menu | Esc or P |
| Music on/off | M |

Menus work with the mouse, touch or the keyboard, and fit phones in either orientation. Playing a room still needs a keyboard. The historical submission notes below refer to the original 20-room build.

## Run review
After a clear, press **C** (or choose Review run). The review is drawn by [OpenUI](https://github.com/thesysdev/openui) from a program that `src/review.ts` writes locally. It uses no model and no network, saves nothing, and never replays or changes the run.

**Route and faults** shows your final route with a cross for each fault since you opened the mission. One fault is highlighted on the map, with its cause, the time into its attempt, and its column and row. All of these come from the log the game kept as you played.

- **Previous fault** and **Next fault** move the highlight. With either button focused, ← and → do the same, and Home and End jump to the first and last. The ends do not wrap.
- The map shows the last 40 faults. If there were more, it says so and keeps their original numbers. Results always counts every fault.
- With one fault there are no step buttons. With none, the map says there is nothing to inspect.
- A review always opens on the latest fault. The choice is not remembered between reviews or missions.

Esc closes the review. A fault log covers one visit to a mission: Try again, Restart level or opening another mission starts a new one.

## Build and test
Requirements: Node 18+ and npm to build. `npm run solve` and `npm run fuzz` need Node 22.6+ (they use `--experimental-strip-types`). The browser tests (`smoke`, `qa`) need Node 20+ and use Playwright's Chromium if it is installed, otherwise the system Google Chrome.

| Command | What it does |
|---|---|
| `npm install` | Install the dev tools (TypeScript, Vite, Playwright) and the review's libraries (React, OpenUI, Zod), which are bundled into the build |
| `npm run dev` | Play locally with hot reload |
| `npm run build` | Type-check, then build the static game into `dist/` (`index.html` at the root, relative asset paths, no source maps) |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run solve` | Re-solve every level headlessly, save the exact inputs to `scripts/solutions.json`, then replay them and check dock + 3 gears, plus softlock, save-migration and settings checks |
| `npm run fuzz` | Random-input physics fuzz (3.24 M ticks over all levels): the robot must never end up inside a solid |
| `npm run build && npm run smoke` | Playwright smoke test on the production build: all 36 recorded solutions dock in the browser, level select, 0 console errors. Rewrites the screenshots in `docs/media/` |
| `npm run build && npm run qa` | Browser regression suite (input incl. keyboard layouts and mouse, menus, save/load incl. two tabs, audio, window sizes, touch, offline, low fps). QA_FULL=1 adds a full 36-level play-through |
| `npm run check:ui` | Node 24+, no browser: menu geometry from 320x568 to 3440x1440, the level board, and the run review on real simulated runs with 0 to 55 faults |
| `npm run build && npm run review` | Node 24+: drives the review in a browser with real clicks and keys. Add `-- game.html` to test a portable file offline |
| `node --experimental-strip-types scripts/difficulty.ts` | Automated playtest: jitter robustness, input windows, par slack and a difficulty score per level (report: [docs/PLAYTEST.md](docs/PLAYTEST.md)) |
| `npm run build && node scripts/clip.mjs` | Record `docs/media/gameplay-clip.webm` |

`smoke` uses local port 4317 and `qa` uses port 4318 (override with SMOKE_PORT / QA_PORT), so run only one copy of each at a time on the same ports.

## Offline acceptance (Node 24+ and Chrome)

After a production build, use new output paths outside `dist`:

```sh
node scripts/returning.ts
node scripts/blackout-test.ts
node scripts/duet.ts
node scripts/encounter.ts
for check in scripts/check-*.ts; do node "$check" || exit 1; done
AUDIT=routes.json node scripts/mastery.ts
node scripts/portable.mjs game.html
node scripts/check-portable.mjs game.html
node scripts/review-browser.mjs game.html
# Frame pacing: Chrome with --disable-gpu, 1920x1080, target 45+ FPS; SAMPLES is an integer 60..150 (default 150)
SAMPLES=150 node scripts/frame-rate.mjs game.html
node scripts/ending.mjs game.html
node scripts/campaign.mjs game.html routes.json
```

`campaign.mjs` drives keyboard events on a controlled clock without level jumps or save injection. It checks all missions, every memory, four hostile echoes, eleven duets, the alternate ending and storage after reload. `ending.mjs` separately seeds partial and full memory sets for visual checks. Neither is a human difficulty study.

### Portable file
`portable.mjs` takes one argument, the output path, and packs `dist/` into a single HTML file. The script, Dune Rise, both Roboto weights, the menu artwork and its credits are embedded, and the font and icon licences are included as comments. It stops if anything would still load from outside. Browsers do not open embedded text in a tab, so Credits downloads the file in this build.

The normal build uses relative paths, so `dist/` also works from a subfolder.

### Interface source
| File | Role |
|---|---|
| `src/review.ts` | Reads a finished run and writes the OpenUI program, including the fault trail |
| `src/coach.ts` | OpenUI components (`RouteMap`, `Fault`, `NextStep`, ...) and the dialog |
| `src/menu.ts` | Geometry of the canvas menus |
| `src/type.ts`, `src/instruments.ts` | Fonts and bundled artwork on the canvas |
| `index.html` | Colours, review styles, and every font and artwork URL |

Dune Rise is for names, titles and buttons. Roboto is for sentences, numbers and small HUD text. Sources and licences are in [ASSETS.md](ASSETS.md).

## Release hygiene
Use a clean, explicitly linked output folder with the built HTML and the single bundle it references. Check the owner, public ID, review status and dry-run package before any approved release. An upload can automatically publish an update to an already-live game. Never treat it as a private test.

## Historical docs and media (original campaign)
- [SUBMISSION.md](SUBMISSION.md): jam entry text, AI disclosure, deploy checklist
- [DESIGN.md](DESIGN.md): concept, rules, level list
- [RULES.md](RULES.md): jam rules digest
- [ASSETS.md](ASSETS.md): assets and licences, for the current build and the original one
- [PROGRESS.md](PROGRESS.md): dev log
- [docs/PLAYTEST.md](docs/PLAYTEST.md): automated difficulty playtest
- [QA-CODE.md](QA-CODE.md), [QA2-DOCS.md](QA2-DOCS.md): QA reports
- Media: [docs/media/](docs/media/) (screenshots, `gameplay-clip.webm`, `gameplay-hold.gif`)