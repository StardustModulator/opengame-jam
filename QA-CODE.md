# QA-CODE — TEACH MODE v1.0.1 code QA pass

Branch `qa/v1.0.1-code`, based on v1.0 (`aaf5361`). This pass is QA and bug fixing only: no new levels or features, no level layout or difficulty changes. `scripts/solutions.json` is byte-identical after the fixes; all 20 recorded solutions still dock with 3 gears, both in the sim and in the browser. Shiva's deploy steps are unchanged: `npm install && npm run build`, then `cd dist && opengame deploy . --wait`. The build is still a static `dist/` (59.9 KB JS, 19.8 KB gzipped).

## How to test

| Command | What it checks |
|---|---|
| `npm run build` | tsc + vite production build |
| `npm run solve` | Solver regenerates and verifies all 20 solutions (3 gears each). Also runs softlock checks, save-migration checks, and **new** checks for corrupt or foreign settings values |
| `npm run fuzz` (**new**, `scripts/fuzz.ts`) | 1.8 M random-input sim ticks across all levels (random moves, jumps, commits, undos, restarts, sometimes starting from deep in a real solution). Fails if the robot ever ends a tick inside a wall, belt or closed door, or if a position goes non-finite. Change the run with `FUZZ_SEED` / `FUZZ_RUNS` |
| `npm run smoke` | Existing Playwright smoke test on `dist/`: 20/20 solutions dock in the browser. It rewrites `docs/media` screenshots; do not commit those |
| `npm run qa` (**new**, `scripts/qa-browser.mjs`) | 18-phase browser regression suite on `dist/`, using real keyboard, mouse and touch events. Run one phase with `QA_ONLY=<name>`; save screenshots to /tmp with `QA_SHOTS=1` |

### Final results (all on the final commit)
- build: OK (59.92 KB JS / 19.78 KB gzip)
- solve: `all 20 levels: 3 gears; softlock + save-migration checks passed`
- fuzz: `1800000 random ticks over 20 levels, robot never inside a solid`. Seeds 777 and 4242 at 80 runs were also clean.
- smoke: `recorded solutions docked in browser: 20/20`, `errors: none`
- qa: `18 passed, 0 failed`. This includes no console errors or warnings, no failed requests and no 404s in any phase.

## Audit checklist

| # | Area | Result |
|---|---|---|
| 1 | Solvability | 20/20 solutions dock in the sim and in the browser, 3 gears each |
| 2 | Softlocks / edge cases | Z and ENTER recover from play, dead and docked in every level (replay-check). R is ignored while dead or docked. Z while dead undoes and recovers. Undo with no takes plays the deny sound. The out-of-tape toast and HUD point to Z and ENTER. Falling out of the world kills and respawns. No level can reach a state that ENTER cannot recover. **Bugs found and fixed:** echo carry clipping (F1, F2), Z/ENTER cancelling a dock (F6), frozen-timer buzz (F5) |
| 2 | Long sessions | Particles and debris are freed when their lifetime ends (peak about 270 over 25 deaths in a row, back to 0 afterwards). Recording is capped at 90 s. The JS heap stayed at about 2 MB over 3 full FINAL CALIBRATION playbacks, so no leak |
| 3 | Input | Tab and Cmd/Ctrl chords were broken (F3, F4), now fixed. Opposite keys together give no movement. Key repeat is ignored. Locked levels cannot be started by click or Enter. Keyboard menu wrap-around and mouse clicks work on title, select, pause, settings, won and end |
| 4 | Flow | Win → NEXT; last level → FINISH → end → LEVELS → select. Every pause item works. Pausing during the dock delay freezes it, and resuming still shows the result. Settings and the M toggle persist across reload (F8) |
| 5 | Save / load | v2 round trip works across reload. v1 migration works. Corrupt, partial or foreign values are filtered. Blocked localStorage (SecurityError) still lets you play and win. Best results never go down, and unlocks stay a prefix |
| 6 | Audio | No AudioContext exists before the first gesture (checked with a constructor spy), and only one is ever created. No console warnings. Mute, volume and host mute go through `applyVolumes`. Each one-shot node is stopped and released. Fixed: background tab and throttled scheduler (F9), corrupt settings breaking audio and keys (F7) |
| 7 | Performance | Headless software GL, so these numbers are indicative only: 1920×1080 median 16.7 ms (p95 33 ms); 3440×1440 median 33 ms. The tile cache is rebuilt when the level, scale or DPR changes. No unbounded arrays |
| 8 | Window sizes | 1920×1080, 1366×768, 2560×1440, 3440×1440, 1024×640, 800×600, 2560×1080 and portrait 720×1280. The canvas backing store equals window × DPR, and every button on title, select, play, pause, settings, won and end is fully on screen (automated check plus a visual check of screenshots). DPR changes to 2 and 1.5 resize correctly (F10). The title tagline was overlapped by the robot parade (F11), now fixed |
| 9 | Touch | Taps work like clicks on buttons and cards. No crash, and no key is left held. Portrait 720×1280 renders |
| 10 | Offline / network | All non-local requests blocked: the first frame rendered in about 0.1–1.6 s, and no external requests were attempted. No 404s (the favicon is inline) |
| 11 | Text | Level hints, HUD, toasts, menus and end credits checked against the SUBMISSION controls table. No typos found. Space on the title now does the same as PLAY (F12), and P now also resumes from pause, matching "Esc (or P)" (F6) |

## Findings and fixes

Severity: **High** = can break play or input for a real player; **Med** = visible bug or annoyance; **Low** = cosmetic or rare.

| ID | Sev | Finding | Fix | Test |
|---|---|---|---|---|
| F1 | Med | Standing on a moving echo carried the robot into walls. The rider was moved by the echo's delta with no collision, so it ended up to about 20 px inside a wall (found by the fuzzer in 10 of 20 levels). | `sim.ts`: after the echo carry, call `collideX(dx)` | `npm run fuzz` |
| F2 | Low | An echo rising under a ceiling or closed door pushed the rider's head into it, through both the carry and the 4 px landing snap (FINAL CALIBRATION, door at 7,12). | `sim.ts`: new `ceilingAt()`. The echo slides through the rider instead (no snap or carry into a solid) | `npm run fuzz` |
| F3 | High | Tab (also bound to "levels" on the title) moved focus off the canvas to the browser UI, and after that no key reached the game. | `preventDefault` for Tab and Backspace too | qa `tab-focus` |
| F4 | High | Stuck keys. Ctrl/Cmd/Alt chords (Cmd+D, Ctrl+R…) were treated as game input, and on macOS the letter's keyup never arrives while Cmd is held, so the robot kept running. Hidden tabs did not release keys. | Ignore keydown with Ctrl, Meta or Alt. Releasing Meta, window blur and `visibilitychange` (hidden) release all keys | qa `stuck-keys`, `menus-keyboard-mouse` (Ctrl+Z is not undo) |
| F5 | Med | The timer "tick" sound fired every tick (60 Hz buzz) while dead or docked if the frozen timer value was a multiple of 10 under 60. | Only tick while `sim.status === 'play'` | qa `timer-tick-frozen` (exposes `__teach.timerTicks`) |
| F6 | Low | Z or ENTER during the 0.7 s dock delay erased a take or restarted the run after the result was already saved, so the result screen never appeared. P paused but did not resume. | Z and ENTER are ignored while docked (ESC still pauses). P also resumes | qa `docked-and-dead-keys`, `pause-menu` |
| F7 | High (rare) | Corrupt or foreign settings in localStorage (e.g. a non-finite volume) made `initAudio` throw inside the keydown handler, so keys or all sound stopped working. A volume such as 5 played at 5× gain. | `cleanSettings()` validates every field on load. `initAudio` never throws (it disables audio instead) | replay-check settings checks; qa `corrupt-storage` |
| F8 | Low | The M music toggle was not saved, so music came back on after reload. | Stored as `settings.musicOn` (the M key and the MUSIC row both save) | qa `settings-persist` |
| F9 | Med | In a background tab the throttled music `setInterval` fell behind and then scheduled every missed note at once, with audio still playing in the hidden tab. | Suspend the AudioContext while the tab is hidden and resume on return. The scheduler skips ahead when it is late | qa phases cover no regressions; checked by code review (audio output is not observable headless) |
| F10 | Low | A devicePixelRatio change without a resize event (moving the window to another monitor) left the canvas blurry. | The frame loop checks DPR and window size and calls `resize()` | qa `dpr-change` |
| F11 | Low | Title: the jumping robot parade and its T labels overlapped the tagline (slightly at 1080p, clearly at 800×600 and 1024×640). | Factory scene moved down (`cy + 232*ui`, was 190). Still above the buttons at every size | qa `window-sizes` (buttons on screen) and screenshots |
| F12 | Low | SPACE/ENTER on the title went to level select for a returning player, while the PLAY button continued at the furthest test. | Both call `playFromTitle()` | qa `flow-and-save` |

Test hooks added to `window.__teach` (read-only): `held`, `timerTicks`, `toast`, `buttons` (with labels), `settings`, `best`, `counts`, `canvas`.

## Deliberately left (not bugs, or too risky for a QA pass)
- **Best result fields** (`time`, `takes`) can come from different runs (each is the best ever seen). Only gears are shown in the UI, so there is no visible effect.
- **"MOVE FIRST, THEN RECORD"** only appears at t = 0 (one tick of standing still counts as a recording). This is harmless.
- **The game does not grab focus on load** inside a host iframe (the player clicks once, as is standard). Stealing focus from the host page could be worse.
- **Pressing Space or Enter at the moment the result panel opens** skips it. The 0.7 s dock delay already guards against this.
- **Lift riders** are not collision-checked against ceilings either. No current lift reaches a ceiling, and the fuzzer finds no case.
- **The headless renderer crashes** seen on this box are memory pressure, not the game (JS heap stays at about 2 MB). The test runners retry phases that crash.
- **The incidental `docs/media` screenshot changes** from the smoke run were not committed. title.png shows the old title layout until the next intentional screenshot refresh.
