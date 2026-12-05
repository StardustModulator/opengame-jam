# PROGRESS — TEACH MODE (OpenGame Game Jam #1)

Deadline: deploy must begin before **Sat 19 Dec 2026, 1:29 PM IST** (Fri 18 Dec 11:59 pm PT). Internal target: final build Wed 16 Dec.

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

## Next (v1.0)
- [ ] Human playtest pass by Shiva (feel of jump, par times, difficulty spikes at 12/16/17).
- [ ] Optional: 2 more levels (19–20) if playtest shows the curve needs a breather before Final Calibration.
- [ ] Optional: gamepad support.
- [ ] Final `npm run build`, `npm run solve`, `npm run smoke`, tag v1.0, Shiva deploys by Wed 16 Dec.
