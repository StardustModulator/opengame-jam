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

Menus work with the mouse or the keyboard. The historical submission notes below refer to the original 20-room build.

## Build and test
Requirements: Node 18+ and npm to build. `npm run solve` and `npm run fuzz` need Node 22.6+ (they use `--experimental-strip-types`). The browser tests (`smoke`, `qa`) need Node 20+ and use Playwright's Chromium if it is installed, otherwise the system Google Chrome.

| Command | What it does |
|---|---|
| `npm install` | Install the dev tools (TypeScript, Vite, Playwright). The game itself has no runtime dependencies |
| `npm run dev` | Play locally with hot reload |
| `npm run build` | Type-check, then build the static game into `dist/` (`index.html` at the root, relative asset paths, no source maps) |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run solve` | Re-solve every level headlessly, save the exact inputs to `scripts/solutions.json`, then replay them and check dock + 3 gears, plus softlock, save-migration and settings checks |
| `npm run fuzz` | Random-input physics fuzz (3.24 M ticks over all levels): the robot must never end up inside a solid |
| `npm run build && npm run smoke` | Playwright smoke test on the production build: all 36 recorded solutions dock in the browser, level select, 0 console errors. Rewrites the screenshots in `docs/media/` |
| `npm run build && npm run qa` | Browser regression suite (input incl. keyboard layouts and mouse, menus, save/load incl. two tabs, audio, window sizes, touch, offline, low fps). QA_FULL=1 adds a full 36-level play-through |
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
# Frame pacing: Chrome with --disable-gpu, 1920x1080, target 45+ FPS; SAMPLES is an integer 60..150 (default 150)
SAMPLES=150 node scripts/frame-rate.mjs game.html
node scripts/ending.mjs game.html
node scripts/campaign.mjs game.html routes.json
```

`campaign.mjs` drives keyboard events on a controlled clock without level jumps or save injection. It checks all missions, every memory, four hostile echoes, eleven duets, the alternate ending and storage after reload. `ending.mjs` separately seeds partial and full memory sets for visual checks. Neither is a human difficulty study.

## Release hygiene
Use a clean, explicitly linked output folder with the built HTML and the single bundle it references. Check the owner, public ID, review status and dry-run package before any approved release. An upload can automatically publish an update to an already-live game. Never treat it as a private test.

## Historical docs and media (original campaign)
- [SUBMISSION.md](SUBMISSION.md): jam entry text, AI disclosure, deploy checklist
- [DESIGN.md](DESIGN.md): concept, rules, level list
- [RULES.md](RULES.md): jam rules digest
- [ASSETS.md](ASSETS.md): assets and licences (everything is procedural code)
- [PROGRESS.md](PROGRESS.md): dev log
- [docs/PLAYTEST.md](docs/PLAYTEST.md): automated difficulty playtest
- [QA-CODE.md](QA-CODE.md), [QA2-DOCS.md](QA2-DOCS.md): QA reports
- Media: [docs/media/](docs/media/) (screenshots, `gameplay-clip.webm`, `gameplay-hold.gif`)