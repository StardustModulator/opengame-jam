# TEACH MODE

*Record a run. It becomes your teammate.*

A robot puzzle-platformer for **OpenGame Game Jam #1** (Platformer track) by Shiva Karri. **v1.0.1**, 20 levels, runs in any desktop browser with keyboard and mouse.

![Title screen](docs/media/title.png)

You are SERVO, a small factory robot stuck in teach mode. Press **R** and your run becomes a *take*: everything rewinds, and a holographic echo of you replays that exact motion while you play again. Echoes hold pressure plates, ignore lasers, let you stand on their heads, and freeze solid when their recording ends, even in mid-air. Reach the green charging dock in each of the 20 tests.

## Controls
| Action | Keys |
|---|---|
| Move | A / D or ← / → |
| Jump (hold for higher) | Space, W or ↑ |
| Commit take (record) | R |
| Undo last take | Z or Backspace |
| Restart run | Enter |
| Pause / menu | Esc or P |
| Music on/off | M |

Menus work with the mouse or the keyboard. The full controls table is in [SUBMISSION.md](SUBMISSION.md#controls).

## Build and test
Requirements: Node 18+ and npm to build. `npm run solve` and `npm run fuzz` need Node 22.6+ (they use `--experimental-strip-types`). The browser tests (`smoke`, `qa`) need Node 20+ and use Playwright's Chromium if it is installed, otherwise the system Google Chrome.

| Command | What it does |
|---|---|
| `npm install` | Install the dev tools (TypeScript, Vite, Playwright). The game itself has no runtime dependencies |
| `npm run dev` | Play locally with hot reload |
| `npm run build` | Type-check, then build the static game into `dist/` (`index.html` at the root, relative asset paths, no source maps) |
| `npm run preview` | Serve the production build at http://localhost:4173 |
| `npm run solve` | Re-solve every level headlessly, save the exact inputs to `scripts/solutions.json`, then replay them and check dock + 3 gears, plus softlock, save-migration and settings checks |
| `npm run fuzz` | Random-input physics fuzz (1.8 M ticks over all levels): the robot must never end up inside a solid |
| `npm run build && npm run smoke` | Playwright smoke test on the production build: all 20 recorded solutions dock in the browser, level select, 0 console errors. Rewrites the screenshots in `docs/media/` |
| `npm run build && npm run qa` | 24-phase browser regression suite (input incl. keyboard layouts and mouse, menus, save/load incl. two tabs, audio, window sizes, touch, offline, low fps). QA_FULL=1 adds an all-20-levels play-through |
| `node --experimental-strip-types scripts/difficulty.ts` | Automated playtest: jitter robustness, input windows, par slack and a difficulty score per level (report: [docs/PLAYTEST.md](docs/PLAYTEST.md)) |
| `npm run build && node scripts/clip.mjs` | Record `docs/media/gameplay-clip.webm` |

`smoke` uses local port 4317 and `qa` uses port 4318 (override with SMOKE_PORT / QA_PORT), so run only one copy of each at a time on the same ports.

## Deploy
`npm install && npm run build`, then `cd dist && opengame deploy . --wait`. See the checklist at the end of [SUBMISSION.md](SUBMISSION.md).

## Docs
- [SUBMISSION.md](SUBMISSION.md): jam entry text, AI disclosure, deploy checklist
- [DESIGN.md](DESIGN.md): concept, rules, level list
- [RULES.md](RULES.md): jam rules digest
- [ASSETS.md](ASSETS.md): assets and licences (everything is procedural code)
- [PROGRESS.md](PROGRESS.md): dev log
- [docs/PLAYTEST.md](docs/PLAYTEST.md): automated difficulty playtest
- [QA-CODE.md](QA-CODE.md), [QA2-DOCS.md](QA2-DOCS.md): QA reports
- Media: [docs/media/](docs/media/) (screenshots, `gameplay-clip.webm`, `gameplay-hold.gif`)
