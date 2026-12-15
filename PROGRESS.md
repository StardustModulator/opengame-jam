# PROGRESS — TEACH MODE (OpenGame Game Jam #1)

Deadline: entries close **Sat 19 Dec 2026, 1:29 PM IST** (Fri 18 Dec 11:59 pm PT); since the 13 Dec rules update the upload must have *finished* by then (see RULES.md). Internal target: final build Wed 16 Dec.

## 2026-12-05 (IST) — v0.1 playable
- RULES.md from opengame.io/rules + docs.opengame.io/guides/jams.
- Genre: Platformer (least crowded, ~4% of entries). Design in DESIGN.md.
- Built engine (src/sim.ts — fixed 60 Hz, recorded takes, echoes, plates/doors/lasers/spikes, one-way, carry), renderer (src/draw.ts, src/main.ts), WebAudio sfx + music (src/audio.ts).
- 10 levels (src/levels.ts). All 10 verified solvable within tape budget by `scripts/solve.ts` (headless brute-force mounts).
- Screens: title, level select (5×2, gears, unlock), pause, docked (3 gears), ending. localStorage save.
- Smoke test `scripts/smoke.mjs` (Playwright, Chromium headless): title loads ~250 ms, level 2 completed via keyboard, 0 console errors, 5 window sizes screenshotted to docs/media/.
- Work done directly by the agent (no Claude Code session used: shared window reserved for Benchtop Lab / Sentinel-RT).

- Polish pass 1: back-wall machinery (pipes, cables, lamp cones, stencilled TEST nn), dock arch + label, freeze ring burst + chime when an echo actually freezes. Smoke test now completes level 1 and level 2 by keyboard. Pushed to private repo github.com/StardustModulator/opengame-jam.

## 2026-12-05 (IST) — v0.2 → v0.9 (all committed in small green steps, pushed to the private repo)
- **Mechanics:** lifts (timed ping-pong or plate-powered), conveyor belts, one-shot timer buttons with on-screen countdown, horizontal lasers.
- **Levels: 18** (was 10). New: Belt Drive, Power Lift, One-Shot, Piggyback (riding an echo on a lift), Beltway, Double Tap, Shaft, Rush Hour (timed door against a belt). Curve in DESIGN.md.
- **Solver:** `npm run solve` brute-forces each level's hops, saves exact inputs to `scripts/solutions.json`; `scripts/replay-check.ts` replays them in a fresh sim and asserts dock + 3 gears (par takes and par time) on all 18.
- **Art pass 2:** split back/front tile layers with a parallax middle layer (slow robot arms, drifting dust), door housings and caps, animated belts, lift platforms with rails, timer-button clock faces, horizontal laser emitters, SERVO breaks into tumbling parts on death (plus smoke, magenta flash), title screen factory scene (lamp cones, robot arms, belt, echo parade), take timeline bar above the level.
- **Settings:** volume, music volume, screen shake off/low/full, reduced flashing (kills laser flicker, commit flash, death flash). Saved in localStorage. From the title or pause menu.
- **OpenGame:** docs say `og.ready()` is how a game reports it is playable (otherwise a frame-stability heuristic is used; it is a warning, not a must-pass). We call `window.OpenGame.og.ready()` after the first frames only if the host injected the SDK, and follow host pause/mute. No SDK package bundled, no network calls.
- **Par times** tuned from the recorded solutions (each par is the solution time rounded up with a little slack).
- **Tests:** smoke test now runs each phase in a fresh page (the box is memory-starved by the Benchtop Lab lanes, so a renderer can be OOM-killed; phases retry). Result: 18/18 recorded solutions dock in the real browser build, 0 console errors.
- **Clip:** `scripts/clip.mjs` records the real game playing solutions to `docs/media/gameplay-clip.webm`.

## 2026-12-11 (IST) — v1.0: automated playtest + difficulty tuning (branch v1.0-polish)
No human playtester was available, so the curve was tuned with automated playtests (full report: `docs/PLAYTEST.md`).
- **Tool:** `scripts/difficulty.ts` replays the recorded solutions with input jitter (±1/±2/±3 ticks, 200 seeds; whole run and final run only), measures each input's success window, par slack, actions, takes and mechanics, and gives every level a difficulty score + spike flag (> 1.35x the previous 3).
- **Solver:** hops now record the middle of the widest working range (straight-up first, nearest the middle of a lift/echo) instead of the first knife-edge value — v0.9's STACK / LASER LEDGE / PIGGYBACK "spikes" were mostly this artifact.
- **Real spikes found (v0.9, robust solver):** TOWER 3.1x, SHAFT 2.7x, FINAL CALIBRATION 1.7x.
- **Eased:** TOWER and SHAFT ledges one row lower (wider freeze bands); PIGGYBACK and SHAFT lifts 3 tiles wide, PIGGYBACK lift cycle 5 s → 4 s with a clearer hint; RUSH HOUR door timer 2.5 s → 3.5 s; FINAL CALIBRATION wall 4 → 3 tiles (still 4 takes); par times loosened to ≥ 1.2 × solver time + 0.5 s (never tightened).
- **New bridge levels:** UPSWING (L14, freeze on the way up, before TOWER) and DRY RUN (L19, 3-take rehearsal before FINAL CALIBRATION). **20 levels.**
- **Reordered** for a monotonic curve: timer rooms grouped (ONE-SHOT → DOUBLE TAP → RUSH HOUR), freeze rooms build up (UPSWING → TOWER → SHAFT), BELTWAY / OPEN LOOP → DRY RUN → FINAL.
- **Result:** scores v0.9 → v1.0: max 19.4 → 9.9; spikes 6 → 2 (L4 STACK = tutorial ramp at a low absolute score; L20 FINAL CALIBRATION = intended peak at 1.40x, 97–100% jitter-robust). FINAL CALIBRATION is the hardest level.
- **Fixes:** save is now v2, keyed by level name, with v1 migration (old progress and unlocks survive the reorder); level select grid fits 20 levels at any window size (the old layout overflowed below BACK with 18); win screen no longer lost when pausing during the dock delay; R ignored while dead/docked; HUD shows "OUT OF TAPE · Z undo · ENTER retry".
- **Regression checks** in `scripts/replay-check.ts` (part of `npm run solve`): idle at spawn is safe, Z/ENTER recover from play/death/dock with the budget used up, save migration.
- **Smoke:** extended — all 20 recorded solutions dock in the production build, level select shows 20 cards inside the window (1920×1080, 1366×768, 1024×640), v1 save migrates in the browser, 0 console errors. Falls back to the system Chrome when Playwright's Chromium is not installed.
- **Clip:** `docs/media/gameplay-clip.webm` re-recorded (70 s, 960×540): HOLD, UPSWING (new), PIGGYBACK, RUSH HOUR, SHAFT (eased). `scripts/clip.mjs` now records at 960×540 by default (the 1280×720 recording was 23 MB).
- Version 1.0.0.

## 2026-12-15 (IST) — docs / submission / deploy-readiness QA (branch qa/v1.0.1-docs)
Docs-only pass; no code, levels or version changed.
- **Rules re-fetched:** opengame.io/rules now says *last updated 13 Dec 2026*. Changes that matter: the upload must have **finished** before close (docs page still says "begin"); winners 11 Jan 2027 (was 30 Dec); age 13+ with consent (was 18+); CLI setup is `opengame setup`; models are listed comma-separated lowercase (`claude`); network use is allowed but the game must render offline. RULES.md and SUBMISSION.md updated.
- **Deploy readiness:** `npm run build` → `dist/index.html` + `dist/assets/index-<hash>.js` (57,968 B, 19.1 KB gzipped), 72 KB total, relative `./assets/` path, no source maps, no symlinks, no external URLs. The only `fetch` in the bundle is Vite's module-preload polyfill, which never runs (no `modulepreload` links).
- **AI model list:** `claude` is backed by the `Co-Authored-By: Claude Opus 5.5` trailers on all eight v1.0 commits. The model behind v0.1–v0.9 (5 Dec) is not recorded in the repo; Shiva must add it if it was not Claude (SUBMISSION.md).
- **Fixed in docs:** ASSETS said 10 levels; the controls table was missing title/win-screen keys and said "P" toggles pause (it only opens it); "deploy must begin" deadline wording; "sign in with the CLI" → `opengame setup`; resize claim now lists the five judged sizes; RULES "none of them in v0.1"; DESIGN timer length (RUSH HOUR 3.5 s); Node version requirements in README.

### In-game text / code findings (for the code pass; src/ not touched here)
No spelling or grammar errors in the in-game strings (level names, hints, HUD, menus, end screen). Minor items:
- nit — Mixed wording for the same keys: HUD `ENTER restart` vs out-of-tape HUD `OUT OF TAPE · Z undo · ENTER retry` vs toast `OUT OF TAPE — Z TO UNDO` (`src/main.ts` ~108, 475, 479).
- nit — Title prompt says `SPACE to start`, but Enter also works. Also, after level 1 is cleared Space/Enter opens level select while the PLAY button starts the highest unlocked level (`src/main.ts` ~63 vs ~546).
- nit — P opens the pause menu but does not close it (only Esc resumes) (`src/main.ts` ~90 vs ~111).
- low — The `window.__teach` smoke-test hook ships in the production build (`src/main.ts` ~814); from the browser console it can start locked levels. Not a rule issue; could be gated to dev/test builds.
- low — `vite.config.ts` could set `build.modulePreload: { polyfill: false }` so the bundle contains no `fetch` at all (cosmetic; it is dead code today).

Suggested v1.0.1 PROGRESS line for the caller: *"v1.0.1: docs synced with the 13 Dec 2026 jam rules (upload must finish before close, `opengame setup`, model list `claude`), controls table matches the game, ASSETS level count."*

## 2026-12-15 (IST) — v1.0.1: code QA pass (branch qa/v1.0.1-code) + merge
- Full audit of the production build (all 20 levels, input, menus, save/load, audio, resize/DPR, touch, offline, console). 12 bugs fixed, see QA-CODE.md: echo-carry wall/ceiling clipping, Tab focus loss, stuck keys after shortcuts/hidden tab, frozen-timer tick buzz, Z/ENTER cancelling the dock result, corrupt settings breaking audio/keys, background-tab music, M toggle not saved, DPR change, title parade overlapping the tagline, Space vs PLAY on title, P not resuming.
- New tests: `npm run qa` (18 browser phases), `npm run fuzz` (1.8 M random ticks), settings checks in replay-check.
- Merged with the docs QA branch on `release/v1.0.1`; version 1.0.1. `scripts/solutions.json` unchanged.

## 2026-12-15 (IST) — v1.0.2 docs QA: second player-facing / submission-readiness pass (branch qa/v1.0.2-docs)
Docs only (src/, scripts/, levels and solutions untouched). Full report: QA2-DOCS.md.
- **Rules re-fetched again:** still "last updated 13 Dec 2026", no changes; plan unchanged (deploy and publish before close, aim Wed 16 Dec).
- **Fixed in docs:** pause "Esc or P" (P resumes since v1.0.1); AI disclosure now cites the v1.0.1 Claude-trailered QA commits too (model list still `claude`); build size ~60 KB / ~20 KB gzip (2 files, ~61 KB); controls table completed (won/end screens, settings); judge-facing description and how-to-play rewritten (truthful); README rewritten (pitch, controls, all npm scripts incl. `qa`, `fuzz`, `preview`); checklist wording matches the docs UI (*Ready to publish*, Confirm details, Enter the jam); `docs/media/title.png` intentionally refreshed to the v1.0.1 title layout.
- **First-time / returning player walkthrough** in headless Chrome at the 5 judged sizes: 0 console errors, nothing clipped or overlapping, no menu dead ends. In-game UX items S1–S8 reported for the code pass (biggest: an idle R press in HOLD wastes the only tape; run clock runs under the intro card; hint text ~8.5 px at 1024×640; no key hints on the result/end screens).
- **Clean clone:** npm install, build (59.92 KB JS / 19.78 KB gzip, no maps/symlinks/URLs), solve (20/20, 3 gears), fuzz (1.8 M ticks clean), smoke (20/20 dock, 0 errors), qa (18/18) all green.

## Next
- [ ] Shiva: optional quick human sanity play of L12–L20.
- [ ] Optional: gamepad support.
- [ ] Shiva: confirm which model did the 5 Dec v0.1–v0.9 work and add it to the `--models` list if it was not Claude (SUBMISSION.md).
- [ ] Shiva deploys (see SUBMISSION.md checklist), aim Wed 16 Dec.
