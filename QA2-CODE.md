# QA2-CODE — TEACH MODE v1.0.1, second gameplay bug hunt (code)

Branch `qa/v1.0.2-code`, based on v1.0.1 (`e108b9f`). This pass is QA and bug fixing only. It adds no features or levels and changes no level layouts, physics or difficulty. `src/levels.ts`, `src/sim.ts` and `scripts/solutions.json` are unchanged (`npm run solve` rewrites `solutions.json` byte-identically). None of the 12 v1.0.1 fixes in QA-CODE.md were changed, and their tests still pass. Shiva's deploy steps are unchanged: `npm install && npm run build`, then `cd dist && opengame deploy . --wait`. The output is still a static `dist/` (one JS file, about 60.2 KB, 19.9 KB gzipped).

## How to test

| Command | What it checks |
|---|---|
| `npm run build` | tsc + vite production build |
| `npm run solve` | All 20 solutions re-solved and replayed (3 gears each), plus the softlock, save and settings checks |
| `npm run fuzz` | 1.8 M random-input sim ticks. Fails if the robot ends a tick inside a solid |
| `npm run smoke` | 20/20 recorded solutions dock in the browser, with no console errors. It rewrites `docs/media`; do not commit those files |
| `npm run qa` | Browser regression suite. It now has **22 phases** (4 new: `keyboard-layouts`, `mouse-buttons`, `audio-nodes`, `low-fps`). `QA_FULL=1 npm run qa` also runs the opt-in **full-playthrough** phase (all 20 levels in one page, about 4–8 min) |

New in this pass:
- `QA_PORT` / `SMOKE_PORT` env overrides, so qa and smoke can run while another checkout on the same machine is using 4317/4318. The defaults are unchanged.
- New qa phases: `keyboard-layouts`, `mouse-buttons`, `audio-nodes`, `low-fps`, and `full-playthrough` (opt-in).

## Audit checklist (what was exercised)

| # | Area | How | Result |
|---|---|---|---|
| 1 | Play-logic edge cases | Code review of `sim.ts`/`main.ts`. R/Z/Enter/Esc while dead, docked, in the dock delay and during the intro. Undo with no takes, out of tape. Fuzz with 4 extra seeds at 40 runs (1, 99, 2024, 31337 → 9.6 M more ticks). Level sanity script: one S/E per level, rectangular maps, closed borders, no spawn on a plate | No new sim bugs. The fuzzer finds no embedding with any seed. Every level has a closed border, so a player cannot fall out of the world (the fall-kill path is still tested through the hook). Echo/door/lift/belt/laser boundaries behave as designed |
| 1 | Frame-rate independence | New `low-fps` phase: CPU throttled 6× plus a 150 ms main-thread stall every 400 ms, while ONE-SHOT (timer door) and PIGGYBACK (lift + echo ride) play back | The dock tick is identical to a synchronous replay of the same inputs. The sim is fixed-step at 60 Hz, and `dt` is capped at 0.1 s, so a long frame slows the game instead of skipping physics. Timers, dock delay and intro are tick-based |
| 2 | Completion / fail paths | Single page: Space → L1 → dock → result → real ENTER → L2 … L20 → FINISH → end → ESC → select. Reload in the middle of L8 (unlock kept, Space continues at L8). Resizes on the way | All 20 dock, and all 60/60 gears are saved. Gears = dock + par takes + par time. Best results never go down, unlocks stay a prefix, replaying completed levels works |
| 3 | Input | Every row of the SUBMISSION controls table on title, select, play, pause, won, end and settings. Mouse on every button. Right/middle click, double-click, QWERTZ/AZERTY/Russian layouts, Caps Lock, numpad Enter, key repeat, opposite keys, blur and hidden tab | **4 bugs, fixed** (B1–B4 below) |
| 4 | Performance | Audio node spy (created vs `ended`) over the 20-level play-through. Heap readings. Music on/off node rate. Build size | Live one-shot nodes stay at 2–5 for the whole session (no leak). Heap was 3–5.6 MB throughout. **1 waste bug, fixed** (B5). Bundle size 60.2 KB / 19.9 KB gzip |
| 5 | Console / network | The full play-through plus every qa phase listens for console errors/warnings, page errors, failed requests and HTTP ≥ 400. Tiny windows (300×80, 1×1, 50×400) in play, then back to normal size | No errors or warnings. 4 requests in total (HTML, JS, and a reload), all 200. The frame loop survives degenerate window sizes |
| 5 | OpenGame host hooks | Mock `window.OpenGame.og`: `init()` returns a rejected promise; `onPause` and `audio.onHostMute` callbacks are driven from the test | `init` is called once and its rejection is handled (no unhandled rejection). `ready` is called once after the first frames. Host pause opens the pause menu. Host unpause leaves it paused until the player resumes (by design). Mute/unmute raise no errors |
| 6 | Line-by-line review | `main.ts`, `sim.ts`, `audio.ts`, `save.ts`, `settings.ts`, `draw.ts`, `levels.ts` | Findings below. Nothing else rose above "deliberately left" |

## Findings and fixes

Severity: **Med** = a documented control fails for a real group of players, or visible misbehaviour; **Low** = rare, or needs unusual input or a slow machine.

| ID | Sev | Finding | Fix | Test |
|---|---|---|---|---|
| B1 | Med | **Letter commands were bound to the physical US key position (`e.code`).** On a German/Swiss/Austrian **QWERTZ** keyboard the key printed Z is `KeyY`, so "Z undo" (HUD, hint, toast, SUBMISSION) did nothing. On French/Belgian **AZERTY** the printed M is `Semicolon`, so "M music" did nothing. | `main.ts` `commandCode()`: movement and jump still use the physical position (WASD/ZQSD keep working on every layout). The letter commands R, Z, M, P and L follow the printed key (`e.key`). Keys on the movement positions keep their movement role (AZERTY's printed Z is the jump key, as ZQSD players expect). Non-Latin layouts (`e.key` = 'я') fall back to the physical code, as before. | qa `keyboard-layouts` (fails on v1.0.1, passes now) |
| B2 | Low | **Numpad Enter did nothing.** Its `code` is `NumpadEnter`, so "Enter restart / next / start" did not work from the numpad. | `commandCode()` maps it to Enter | qa `keyboard-layouts` |
| B3 | Low | **Right-click and middle-click pressed buttons.** A right-click on SETTINGS opened settings, and the context menu appeared on top. Any right-click on the title went to level select. | `mousedown` ignores every button except the primary one. Touch taps are still primary clicks (qa `touch` passes) | qa `mouse-buttons` |
| B4 | Low | **A double-click could skip a level.** The button list is rebuilt only when a frame is drawn. If both presses of a double-click on NEXT ▶ arrive before the next frame (a slow or loaded machine, or a throttled tab), the second press hit the stale NEXT button of the result screen, so level N+2 started. This was reproduced in headless Chrome at every window size. | Each button list records the screen it was drawn for. A press is ignored if the screen has changed since that frame | qa `mouse-buttons` (synthetic same-frame double press, plus real `dblclick` on NEXT and on pause LEVEL SELECT) |
| B5 | Low | **Music off still built about 10 silent audio nodes a second** (oscillators and noise sources at 0 gain), for as long as the game was open. This was not a leak, but it was wasted work: 22 nodes per 3 s measured with music off. | `scheduleMusic()` returns early while music is off or the music volume is 0. Notes already queued fade out on the existing gain ramp, and the loop resumes on M | qa `audio-nodes` (off: 0 nodes per 1.5 s, on: about 10; also 20 deaths with sound leave < 12 live nodes) |

Test infrastructure only: `QA_PORT` / `SMOKE_PORT` overrides. The fixed ports clashed with other processes on this shared box (a port in use crashes the runner with `EADDRINUSE`).

## Test results (final code, 15 Dec 2026)
- build: OK (`dist/assets/index-*.js` 60.19 KB / 19.91 KB gzip; v1.0.1 was 59.92 / 19.78)
- solve: `all 20 levels: 3 gears; softlock + save-migration checks passed`. `solutions.json` is byte-identical
- fuzz: `1800000 random ticks over 20 levels, robot never inside a solid`. Seeds 1, 99, 2024 and 31337 at 40 runs were also clean
- smoke: `recorded solutions docked in browser: 20/20`, `errors: none`
- qa: `22 passed, 0 failed`. Audio nodes over 1.5 s on the title: 0 with music off, 10 with music on. Particle peak over 25 deaths: 251. Frame ms (software GL): 16.7 / 33.4 at 1920×1080
- qa `QA_FULL=1` full-playthrough: PASS. All 20 levels docked in one page, then end → select, 60/60 gears saved, 2–4 live audio nodes, heap 3–5 MB, no console errors. The first attempt was lost to a renderer crash: the box had 1.5 GB free and a load average of 24. This is the known memory-pressure crash, not the game. The retry passed.
- The new phases were checked against the v1.0.1 build and fail there: `keyboard-layouts` ("QWERTZ: the Z key (code KeyY) did not undo"), `mouse-buttons` ("right-click pressed SETTINGS"), `audio-nodes` ("music off still built 4 audio nodes in 1.5 s"). `low-fps` and `full-playthrough` are coverage tests and pass on both builds.

## Deliberately left (not bugs, or too risky for a QA pass)
- **On AZERTY, the printed Z jumps instead of undoing.** It sits on the physical W position, and ZQSD movement matters more. Backspace (shown in the controls table) and the printed W undo. This is a layout conflict, not a bug in the binding.
- **No keyboard path to SETTINGS from the title,** and no arrow-key focus on the title and result buttons. Settings can be reached from the pause menu with the keyboard, and the title/result screens have direct keys (Space/Enter/L/Tab, Enter/R/Esc). Arrow-key focus would be a new feature. Suggestion for the docs pass: the "Menus" row could say that the arrows move through the pause, settings and level-select menus.
- **Particles, debris and screen shake keep moving under the pause panel** (only the sim is frozen). This is cosmetic, and it all fades within about 1.5 s.
- **The game keeps running when the window loses focus but stays visible** (held keys are released, so the robot just stands). Hidden tabs stop completely (rAF). Auto-pause on blur would change behaviour inside host iframes.
- **A double-click whose second press lands on the next screen after a frame has been drawn** is treated as a normal click there. No button lines up with NEXT, LEVELS, LEVEL SELECT or BACK at 800×600–2560×1440 (checked), so nothing happens today.
- The v1.0.1 "Deliberately left" list still applies (best-result fields from different runs, lift riders vs ceilings, no focus grab in iframes, and so on).

## Third pass (15 Dec 2026)

Same branch, on top of `bd82cc6`. This pass covers the first-time-player items S1–S8 from the docs pass (`QA2-DOCS.md` §4), plus a further bug hunt. Again: no features, no new levels, no layout, physics, difficulty or par changes. `src/sim.ts` and `scripts/solutions.json` are unchanged (`npm run solve` leaves `solutions.json` byte-identical, sha1 `2b63d4bc…`). In `src/levels.ts` only the HOLD hint text changed. The QA-CODE (F1–F12) and QA2 (B1–B5) fixes are untouched, and their tests still pass.

### S1–S8 (docs-pass UX items)

| ID | Decision | What changed | Test |
|---|---|---|---|
| S1 | **Fixed** | R while the robot has not left the spawn point during this attempt is refused. The game shows "MOVE FIRST, THEN RECORD", plays the deny sound, and keeps the tape. This is UI-only (`main.ts` `leftSpawn()`); `Sim.commitTake` is unchanged, so the solver, fuzz and replays are not affected. Safety checks: none of the 52 commits in `solutions.json` happens before the robot moves. No level has its spawn on a plate, so an echo standing still at spawn can never hold a plate. No level moves the robot while idle at spawn (no belt or lift there). A stationary echo would only have been a solid block at the spawn point, and one step to the side still gives that. Takes that move away and come back still record. "NO TAPE" and "OUT OF TAPE" still win over "MOVE FIRST". The HOLD hint now reads "Walk onto the plate, then press R to commit a TAKE. Your echo will hold it." | qa `first-time-ux` (fails on the previous build: "R at spawn before moving recorded an idle take") |
| S2 | **Visual mitigation only** | The run clock still runs under the 2.2 s LEVEL card. Holding the sim until the first input would make par time easier for players who wait, which is a difficulty change, so it was not done. Instead, the card now fades out (0.3 s) as soon as the player moves or jumps, so it no longer covers the room while they play. The card shows only on a level's first attempt, and ENTER restarts without it, so a player who waited can still get the time gear on the next attempt. | qa `first-time-ux` (`__teach.intro` ≤ 0.3 right after the first move) |
| S3 | **Fixed** | `small(size, min = 11)` sets a floor on the pixel size of hint and legend text: the level hint is at least 12 px; the controls line, TAPE/REC/OUT OF TAPE, the title footer, the settings legend and the new hint lines are at least 11 px. At 1024×640 they were 8.4–10.5 px. The longest hint (PIGGYBACK) is 550 px wide at 800×600 and 1024×640. The hint and controls lines do not overlap. At 800×600 the HUD top row does not collide with the level name (checked on screenshots) | qa `first-time-ux` (font size, overlap and width read back through a `fillText` spy); screenshots at all 5 judged sizes |
| S4 | **Fixed** | Result panel: "ENTER next · R retry · ESC levels" (on the last level, "ENTER finish · …") under the buttons. End screen: "ENTER levels" under LEVELS. The panel grew from 330 to 356 ×ui | qa `first-time-ux` (the lines are drawn inside the panel, below the buttons; R and ESC do what they say) |
| S5 | **Fixed (legend)** | The result panel now has a legend line under the gears: "gears: dock · par time · par takes". The gears fill from the left by count, not by rule, so each gear cannot be labelled with one rule. The time and takes lines still turn amber when their gear is earned | qa `first-time-ux` (fits in the 322 px panel at 1024×640) |
| S6 | **Fixed (draw only)** | An unpressed plate is drawn at 0.9 alpha (was 0.55), with a 1 px light top edge and a soft, slow pulsing glow. The plate size and its pressed look are unchanged | before/after screenshots |
| S7 | **Fixed** | The HUD now says "OUT OF TAPE · Z undo · ENTER restart" (was "ENTER retry"), the same as the controls line. "RETRY" stays as the result-panel button: retrying a docked level is a different action from restarting the attempt | qa `first-time-ux` (no "ENTER retry" is drawn) |
| S8 | Already done | `QA_PORT` / `SMOKE_PORT` (second pass) | — |

Before/after screenshots at 1920×1080, 1366×768, 2560×1440, 3440×1440 and 1024×640 were checked by eye. They are in `/tmp/qa3/shots` and are not committed.

### New bugs found in the third pass

| ID | Sev | Finding | Fix | Test |
|---|---|---|---|---|
| C1 | Med | **Two open tabs lost progress.** Each tab wrote its own in-memory save on a win. If tab A docked HOLD and tab B (loaded earlier) then docked BOOT SEQUENCE, the HOLD result and unlock were lost. This was reproduced in Chrome with two pages | `persist()` merges what is stored before writing (`save.ts` `mergeSave`: highest unlock, best gears, and lowest time and takes per level). A `storage` listener keeps an open tab's level select up to date | replay-check (merge in both orders; merging an empty save changes nothing); qa `tabs-toast-select` |
| C2 | Low | **A toast carried over into the next level.** For example, "TAKE 1 RECORDED" or "OUT OF TAPE" showed on BOOT SEQUENCE (which has no tape) after pause → LEVEL SELECT → Enter | `startLevel` clears the toast | qa `tabs-toast-select` (fails on the previous build) |
| C3 | Low | **The level-select keyboard cursor disappeared on locked cards.** Arrow keys can move the cursor onto a locked card, but only unlocked cards were highlighted, so no card looked selected | A locked card that has the cursor gets a grey outline (Enter still plays the deny sound) | qa `tabs-toast-select` (`stroke` spy) |

### Explored with no new bug
- 400 random presses of R, Z, Enter, Space, Backspace and the arrows in FINAL CALIBRATION, with no errors. The take count stays within the tape limit, and no keys are left held.
- Pause during the intro (the card stays frozen while paused), during death (the respawn waits for resume) and during the dock delay (covered by QA-CODE F6). Host pause in play. Undo while dead.
- Resizing to 400×300, then 1920×1080, then 1024×640 on the title, select, pause and settings screens keeps the screen and its state.
- Settings edge cases: ← on MUSIC "OFF" turns music on at 50%; 15 presses of ← clamp at 0%; M inside settings. Replaying a completed level slowly does not lower the best result.
- Escape as the very first key: in headless Chrome the AudioContext still starts running, and there is no autoplay warning. This could not be reproduced as a problem.
- Console and network: no errors, warnings, failed requests or HTTP ≥ 400 in any phase or exploration run.

### Deliberately left
- **S2 timing.** Explained above. Changing when the clock starts would change par outcomes for players who wait.
- **Pause RESTART LEVEL clears takes, but ENTER keeps them.** This is documented design: DESIGN.md calls ENTER "restart attempt", while the pause item resets the whole level.
- **MUSIC at 0% while "on":** M then toggles between silent and silent. The settings row shows 0%, so this is visible to the player.
- **Safari's `interrupted` AudioContext state** is not resumed explicitly, because it cannot be tested on this box. Chrome and Firefox only use `suspended`, which is handled.

### Test results (third pass, final code)
- build: OK (`dist/assets/index-*.js` 61.37 KB / 20.31 KB gzip; the second pass was 60.19 / 19.91)
- solve: `all 20 levels: 3 gears; softlock + save-migration checks passed` (now also checks the save merge). `solutions.json` is byte-identical
- fuzz: `1800000 random ticks over 20 levels, robot never inside a solid`
- smoke (`SMOKE_PORT=47317`): `recorded solutions docked in browser: 20/20`, `level 2 by keyboard: won`, `errors: none`. The `docs/media` changes were reverted
- qa (`QA_PORT=47318`): `24 passed, 0 failed`. 2 new phases: `first-time-ux`, `tabs-toast-select`. Audio nodes off/on 0/10, particle peak 258, frame time 16.7 / 33.4 ms at 1920×1080
- qa `QA_FULL=1` full-playthrough: PASS. All 20 levels docked in one page with real ENTER between levels, 2–5 live audio nodes, heap 3.0–4.3 MB, no console errors

## Fourth pass: code-quality burst (15 Dec 2026, branch `qa/burst-teach`)
This was a short review of `src/*.ts`, based on `origin/main` `247718c`. It looked at keyboard and mouse input (modifier keys, repeat, blur and visibility, layout-mapped commands), the R and Z/Backspace paths in play, won, pause and settings, and save, merge and settings loading (`save.ts`, `settings.ts`, the `persist`/`storage` paths in `main.ts`). It found no new real bug, so no game code changed. Gameplay, levels and `solutions.json` are unchanged.

Noted, deliberately left:
- **On the settings BACK row, ←/A also leaves the menu,** because every row's `adj(±1)` activates BACK. This is harmless and matches what a player expects of "back".
- **`onWin` only rewrites a level's best entry when gears go up or time goes down,** so a slower run with fewer takes does not lower the stored `takes`. This is the known "best-result fields" item in QA-CODE.md. Only gears are shown in the UI.
