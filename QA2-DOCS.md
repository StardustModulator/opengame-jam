# QA2-DOCS — TEACH MODE v1.0.1, second docs / player-facing / submission-readiness pass

Branch `qa/v1.0.2-docs`, based on `main` = `e108b9f` (tag v1.0.1). Docs only: no file in `src/`, `scripts/`, `package.json`, `index.html` or the vite config was touched, and `scripts/solutions.json` and `src/levels.ts` are unchanged. A parallel code pass (`qa/v1.0.2-code`) owns the game code. The in-game issues found here are listed under *Reported src issues* for that pass. The QA-CODE.md fixes F1–F12 were checked and are not regressed, and its *Deliberately left* items are not re-reported unless there is new evidence.

Severity: **High** = can break play or the submission; **Med** = misleading or a real first-time-player stumble; **Low** = cosmetic or minor; **nit** = wording.

## 1. Docs findings and fixes

| # | Sev | File | Finding | Fix |
|---|---|---|---|---|
| D1 | Med | SUBMISSION.md | Controls table said pause is "Esc or P (Esc resumes)". Since v1.0.1 (F6), P also resumes | "Esc or P (either one resumes)" |
| D2 | Med | SUBMISSION.md | AI disclosure said only "this docs QA pass" was also done with Claude. It left out the v1.0.1 QA commits `a9f9221`, `c051e21` and `73cc550`, which carry `Co-Authored-By: Claude Opus 5.5` (checked with `git log`), and this pass | Lists all Claude-trailered commits plus this pass. The model list is still `claude` and no sponsor models. The open question about v0.1–v0.9 stays, because the repo really does not say which model did that work (the commits have no trailer, and PROGRESS only says "the agent", outside a Claude Code session) |
| D3 | Low | SUBMISSION.md | Build size said "~58 KB, ~19 KB gzipped". The real v1.0.1 build is 59.92 KB / 19.78 KB gzip, and 60,591 bytes in total | "~60 KB, ~20 KB gzipped; 2 files, ~61 KB in total" |
| D4 | Low | SUBMISSION.md | Controls table was missing keys the game accepts: Space = next and Backspace = retry after docking, the ending screen keys, ←/→ to change values in Settings, and that Space/Enter on the title continue at the furthest test for a returning player | Rows added or extended (checked against `src/main.ts` 71–123) |
| D5 | Med | SUBMISSION.md | Description: accurate, but it undersold the first minute, the gear and tape structure, and the performance (judging criteria 3 and 4). "How to play" did not mention Z/Enter recovery | Rewrote the description. It is truthful: 5 s level 1 (solver: 4.37 s), echo holds the door in level 2, three gears, ~60 KB, fixed 60 Hz, offline, fills any window. How-to-play now covers undo and restart, buttons and spikes |
| D6 | Med | README.md | No pitch, controls or picture for someone opening the repo. `npm run qa`, `npm run fuzz` and `npm run preview` were missing. It also did not say that smoke and qa use the fixed ports 4317 and 4318 | Rewritten: pitch, title screenshot, controls, a commands table that matches `package.json`, Node requirements, deploy pointer and doc links |
| D7 | Low | docs/media/title.png | It showed the pre-v1.0.1 title layout (parade over the tagline; QA-CODE "Deliberately left") and is now the README image | **Intentionally refreshed** with a 1920×1080 screenshot of the v1.0.1 build from this pass. No other media changed |
| D8 | Low | RULES.md | Said "Our upload is ~72 KB". It is 2 files, ~61 KB. The re-check of the rules was not recorded | Fixed. Recorded today's second re-check (no change) and that `opengame deploy --publish` exists but is not used |
| D9 | Low | SUBMISSION.md checklist | Step 3 did not say to pull the final `main` in an existing clone, or what a good build looks like. Step 4 did not mention `opengame status --watch`. Step 5 wording did not match the docs UI ("the deploy's page says **Ready to publish**", **Confirm details**, **Enter the jam**) | Clarified. The steps themselves are unchanged: `npm install && npm run build`, then `cd dist && opengame deploy . --wait`, pick Platformer, list `claude`, publish |

Checked and correct (no change): ASSETS.md (20 levels, no asset files), DESIGN.md level table (tapes and par takes match `src/levels.ts` for all 20), docs/PLAYTEST.md v1.0 par times (all 20 match `levels.ts`), version 1.0.1 in `package.json` and the docs, the media file names referenced in the docs all exist, and the Node requirements (`--experimental-strip-types` needs 22.6+).

## 2. Jam rules re-check (15 Dec 2026, this pass)
https://opengame.io/rules, https://docs.opengame.io/guides/jams and https://opengame.io/jam were all reachable. The rules page still says **"Last updated 13 December 2026"**, so nothing has changed since the RULES.md digest. These points were confirmed:
- The upload must have *finished* before 18 Dec 11:59 pm PT (Sat 19 Dec, 1:29 PM IST).
- The docs still say "deploy has to begin before" close, with 1 day to confirm and publish.
- The jam page judges "the latest version you have published at the deadline", with no grace period.
- The plan is unchanged: deploy and publish before the close, aiming for Wed 16 Dec.
- Other details: winners 11 Jan 2027; age 13+; `npm i -g @opengamehq/cli` (Node 18.17+) then `opengame setup`; models comma-separated lowercase (`claude`, `claude,fal`); listing `meshy`, `fal` or `elevenlabs` enters that sponsor track; `opengame submit` after a deploy prints `jam_answers_unused`; 5 reviews per UTC day, 5 deploys per 24 h.
- Technical requirements: first frame within 30 s while offline, the five window sizes, and the declared engine must match what the bundle loads.

New details noted (none needs action):
- `opengame deploy --publish` exists.
- Sponsor tracks need `--sponsor-email`.
- Some sponsor participant offers are "All claimed".
- The track slug for Platformer is not printed on any page. Picking the track on the deploy page avoids needing it, and `opengame jams <slug>` lists it.

## 3. First-time and returning player walkthrough (headless Chrome, built game)
Script: `/tmp/teach-qa2-docs/fte.mjs`. Screenshots: `/tmp/teach-qa2-docs/shots/<size>-NN-*.png` (18 per size).

The run used a fresh profile (empty localStorage) at 1920×1080, 1366×768, 2560×1440, 3440×1440 and 1024×640:
1. Title, then Space, then the level 1 intro, then play.
2. R in level 1, then the dock and result panel, then Enter to level 2.
3. R, commit, out of tape.
4. Pause, Settings, back, Level select.
5. The PIGGYBACK, UPSWING and FINAL CALIBRATION hints.
6. The final level, then FINISH, then the ending screen.
7. Reload as a returning player: title, then L to level select, then Space.

Result: **0 console errors or warnings and 0 failed requests at all 5 sizes.** Every screen fills the window. No text is clipped or overlapping, including the longest hint (PIGGYBACK, 99 characters) at 1024×640. There is no dead end in the menus: Esc goes back from select, settings, pause, won and end, and the end screen leads to LEVELS. No misspellings were found in the hints, HUD, toasts, menus or end credits.
- The goal is clear: the level 1 hint says "reach the charging dock", and the dock is labelled DOCK.
- The controls are discoverable: the hint line and the permanent controls line are visible on every level.
- Recording is taught step by step: HOLD → STEP → STACK → FREEZE FRAME → UPSWING, each with a one-line hint.
- A returning player's Space continues at the furthest unlocked test (FINAL CALIBRATION with all 20 unlocked). This matches the docs.

## 4. Reported src issues (for the code pass; src/ not changed here)

| # | Sev | Where | Current | Suggested fix |
|---|---|---|---|---|
| S1 | Med (first-time UX) | `src/main.ts` 118 (`'MOVE FIRST, THEN RECORD'` only when `t == 0`); `src/levels.ts` 34 (HOLD hint) | In HOLD a new player reads "…press R to commit a TAKE" during the 2.2 s intro and presses R while still at spawn. That records an idle echo at spawn and uses the level's only tape; the toast then says "OUT OF TAPE — Z TO UNDO" (reproduced: `1920x1080-07/08-*.png`). QA-CODE left this as "harmless". It is recoverable with Z, but it is the very first record action a new player tries | Treat "has not left the spawn position" (not only `t == 0`) as "MOVE FIRST, THEN RECORD", or ignore R while `levelIntro > 0`. Copy-only alternative: HOLD hint "Walk onto the plate, then press R to commit a TAKE. Your echo will hold it." |
| S2 | Low | `src/main.ts` 160 / 253 | The run clock runs under the 2.2 s "LEVEL n / NAME" intro card (L1 HUD shows 3.42 s before the player moves, `1920x1080-03-l1-play.png`). A first-timer who waits for the card to fade loses about 2 s of the par time on short rooms (L1 par 6 s, solution 4.37 s; DOUBLE TAP par 4 s) | Either hold `sim` time until the first input or the card's end, or shorten or fade the card on the first key. Changing par is not needed. Do not change it in a QA pass unless the code owner agrees |
| S3 | Low | `src/main.ts` 497, 493 (font `12*ui` / `13*ui`, `ui` clamps at 0.7) | At 1024×640 the controls line "R record take · Z undo · ENTER restart · ESC menu · M music" and the HUD "OUT OF TAPE · Z undo · ENTER retry" are about 8.4–9 px tall and dim grey (`1024x640-12-hint-piggyback.png`, `1024x640-09-pause.png`). Readable, but only just | Floor the hint fonts at about 11 px (`Math.max(11, 12*ui)`), or use `C.white` at 70% for the controls line |
| S4 | Low | `src/main.ts` 617–632 (won panel), 636–642 (end screen) | The result panel and the ending show no keyboard hints, although the settings panel does ("←/→ change · ↑/↓ select · ESC back"). Enter/Space next, R retry and Esc select are only discoverable by mouse or by guessing | Add a dim line under the buttons: "ENTER next · R retry · ESC levels" on the won panel, and "ENTER levels" on the end screen |
| S5 | Low | `src/main.ts` 617–630 | The result panel shows the three gears but not what each gear is for. The time and takes lines turn amber when par is met, which is the only clue, and nothing in the game says "dock / par takes / par time" | Label the gears ("DOCK", "TAKES", "TIME"), or add a one-line legend |
| S6 | nit | `src/levels.ts` 34 (HOLD) | The plate is a thin, dark bar that is hard to see against the floor in the first screen where it matters (`1920x1080-06-l2-hold.png`, x≈445) | Brighter idle colour or an outline for unpressed plates (draw only, no layout change) |
| S7 | nit | `src/main.ts` 493 vs 118 vs 497 | Still mixed wording (already reported in PROGRESS 15 Dec): HUD "ENTER restart" / "ENTER retry", toast "OUT OF TAPE — Z TO UNDO" | Use "ENTER restart" everywhere |
| S8 | Low (test infra) | `scripts/smoke.mjs` (port 4317), `scripts/qa-browser.mjs` 10 (port 4318) | Fixed ports. Two worktrees running smoke or qa at the same time on this shared box collide (EADDRINUSE). This pass avoided it by running them one at a time | Use `PORT ?? 4317` from the environment, or listen on port 0 and read the assigned port |

Not issues: the `npm install` warning "esbuild@0.25.12 install scripts not yet covered by allowScripts" (npm 11). The build works without the postinstall, because the platform binary package `@esbuild/linux-x64` is installed. Shiva can ignore it.

## 5. Clean-checkout build and tests
`git clone /workspace/projects/opengame-jam /tmp/teach-clean-qa2docs` (`main` = `e108b9f`; this branch changes only docs and title.png). Node v24.22.3, npm 11.21.1, system Chrome.

| Step | Result |
|---|---|
| `npm install` | added 16 packages, 0 vulnerabilities (esbuild allowScripts warning only, see above) |
| `npm run build` | `dist/index.html 0.68 kB`, `dist/assets/index-DdVrXzsY.js 59.92 kB │ gzip: 19.78 kB` |
| dist/ inspection | 2 files, 60,591 bytes; `index.html` at the root; `./assets/` relative path; 0 `.map` files, no `sourceMappingURL`; 0 symlinks; 0 `http(s)://` URLs; the one `fetch` is Vite's unused module-preload polyfill |
| `npm run solve` | `all 20 levels: 3 gears; softlock + save-migration checks passed`, and `scripts/solutions.json` was unchanged afterwards |
| `npm run fuzz` | `fuzz: 1800000 random ticks over 20 levels, robot never inside a solid` |
| `npm run smoke` | `recorded solutions docked in browser: 20/20`, `level select cards: 20/20`, headless 60.5 fps, `errors: none` |
| `npm run qa` | `18 passed, 0 failed` (offline first frame 111 ms; frame 16.7 ms median at 1920×1080) |

The branch commit `cc8c152` was also fetched into the clean clone and built there. The output was identical: the same `index-DdVrXzsY.js` hash, 2 files, 0 symlinks, clean `git status`.

## 6. Deliberately left
- The in-game issues S1–S8 are reported only; `src/` and `scripts/` belong to the code pass.
- The open question about which model made v0.1–v0.9 (5 Dec 2026) is kept. The repo truly does not record it, and inventing an answer would be worse than asking Shiva.
- The incidental `docs/media` changes from the smoke run in the clean clone were not copied over. Only `title.png` was refreshed on purpose (D7).
