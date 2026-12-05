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

## Next (v0.2 → v0.3)
- [ ] Art pass 2: door frames, level-specific accent props, nicer death (robot parts flying), parallax depth, title screen scene.
- [ ] Ghost preview: faint line of each echo's path (exists) + timeline scrubber at bottom showing each take's length.
- [ ] More levels to 16–20: moving lifts, conveyor belts, a "rideable echo" level, a timing door level, a bonus "speedrun" level.
- [ ] Settings: volume, screen shake toggle, reduced flashing.
- [ ] Signal `og:ready` (check OpenGame SDK docs) for time-to-playable; optional SDK leaderboard (must still work offline).
- [ ] Playtest balancing of par times; gamepad support (optional).
- [ ] Capture a short gameplay clip for Shiva.
- [ ] Final: `npm run build`, smoke test, tag v1.0, hand the checklist in SUBMISSION.md to Shiva.
