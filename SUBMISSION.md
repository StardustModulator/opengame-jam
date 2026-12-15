# SUBMISSION DRAFT — OpenGame Game Jam #1 (draft only, Shiva submits)

**Build:** v1.0.1 (15 Dec 2026 QA/polish of v1.0; same 20 levels, same deploy steps).

**Title:** TEACH MODE
**Genre track:** Platformer
**Sponsor tracks:** none (we use no ElevenLabs / fal / Meshy output)
**Tagline:** Record a run. It becomes your teammate.

## Description (for the entry page)
You are SERVO, a tiny factory robot stuck in teach mode. Every run you record becomes a "take": a holographic copy of you that replays your exact motion, open-loop, while you play again. Echoes hold pressure plates, shut off lasers, carry you on their heads — and when a recording ends, the echo freezes solid right where it stopped, even in mid-air. Twenty hand-built calibration tests (conveyor belts, lifts, lasers, timed doors) turn a simple jump-and-run into a puzzle about teaching yourself.

Real industrial robots are programmed the same way: an operator drives the arm through a motion on a "teach pendant", and the robot replays it blindly forever. TEACH MODE turns that idea into a platformer.

## How to play
- Reach the green charging dock in each test.
- Press **R** to commit the current run as a take (limited tape per level). Everything rewinds; your echo replays what you did.
- Echoes are solid from above, press plates, and ignore hazards. A finished echo freezes in place.
- Earn up to 3 gears per level: dock, finish within par takes, finish the final run within par time.

## Controls
| Action | Keys |
|---|---|
| Move | A / D or ← / → |
| Jump (hold for higher) | Space, W or ↑ |
| Commit take | R |
| Undo last take | Z or Backspace |
| Restart run | Enter |
| Pause / menu | Esc or P (Esc resumes) |
| Music on/off | M |
| Settings (volume, music volume, screen shake, reduced flashing) | title screen or pause menu |
| Title screen | Space / Enter start · L or Tab level select |
| After docking | Enter next · R retry · Esc level select |
| Menus | Mouse (click) or keyboard (arrows / WASD, Enter / Space, Esc back) |

## AI tools disclosure
Built with AI assistance: design, code and level layouts were produced with an AI coding agent under Shiva's direction, then tested with scripted solvers and a headless browser. No AI-generated images, audio or 3D models: all art and sound are procedural code.

**Models to list in the jam form** (`--models`, comma-separated, lowercase; the jam has no other AI certification):
- **`claude` — required.** All eight v1.0 commits (`28b87dd` … `231bb34`, 11 Dec 2026) carry `Co-Authored-By: Claude Opus 5.5`, and this docs QA pass (15 Dec 2026) was also done with Claude Opus 5.5.
- **v0.1 – v0.9 (5 Dec 2026, `fbe481f` … `bc44403`)** carry no model trailer; PROGRESS.md only records that "the agent" did this work outside a Claude Code session. The repo does not say which model that was. **Shiva: if it was not a Claude model, add its name too** (e.g. `claude,<other>`; `opengame jams <slug>` lists the accepted names). If it was Claude, `claude` alone is complete.
- Do **not** list `meshy`, `fal` or `elevenlabs`: listing a sponsor's model enters that sponsor track, and we used none.

## Credits
- Game: Shiva Karri (@StardustModulator)
- Engine: none — plain TypeScript + Canvas 2D + WebAudio, built with Vite
- All art, sound and music: procedural, original, made during the jam

## v1.0.1 changes (15 Dec 2026)
QA and polish only: no new levels, no layout or difficulty changes, all 20 recorded solutions still dock with 3 gears.
- Input: Tab no longer moves keyboard focus off the game; Ctrl/Cmd/Alt shortcuts are not treated as game input; held keys are released when Cmd is released, the window loses focus or the tab is hidden. P now also resumes from pause.
- Docking: Z / Enter pressed in the 0.7 s after docking no longer cancels the result screen.
- Physics: standing on a moving echo can no longer push SERVO into a wall; an echo rising under a ceiling or closed door no longer pushes SERVO's head into it.
- Audio: the countdown tick no longer buzzes while dead or docked; music pauses in background tabs and no longer fires missed notes at once on return; the M music toggle is remembered; corrupt saved settings can no longer break sound or keys.
- Display: the canvas re-sizes if the pixel density changes without a resize event (moving to another monitor); on the title screen the robot parade no longer overlaps the tagline; Space on the title now does the same as PLAY.
- Docs: synced with the jam rules updated 13 Dec 2026 (upload must have finished before close; `opengame setup`; models listed lowercase, `claude`); controls table completed.
- New checks: `npm run qa` (browser regression suite) and `npm run fuzz` (random-input physics fuzz).

## Technical notes for review
- Static build: `index.html` at root + one JS file (`assets/index-<hash>.js`, ~58 KB, ~19 KB gzipped) with relative paths; no source maps, symlinks, images, audio or fonts. No network requests (works fully offline), no login, no ads, no tracking, desktop keyboard + mouse.
- Declared engine: none / custom — plain TypeScript + Canvas 2D + WebAudio, bundled with Vite; no third-party runtime in the bundle.
- When the host injects the OpenGame SDK it calls `og.init()`, then `og.ready()` after the first frames, and follows host pause/mute; it does nothing when not hosted.
- Fills the window at every size and responds to live resize (smoke test: 1920×1080, 1366×768, 2560×1440, 3440×1440, 1024×640).
- 20 levels, each verified solvable with 3 gears by a headless solver and replayed in the production build in headless Chrome; difficulty curve tuned by automated playtests (docs/PLAYTEST.md).

---

# SHIVA'S CHECKLIST (only you can do these)
1. [ ] Get an OpenGame handle at https://opengame.io (sign in, claim a handle) and read the rules: https://opengame.io/rules (updated 13 Dec 2026; see RULES.md)
2. [ ] Install the CLI (Node 18.17+): `npm i -g @opengamehq/cli`, then run `opengame setup` and follow its prompts.
3. [ ] Clone the repo (`gh repo clone StardustModulator/opengame-jam`), then `npm install && npm run build`.
4. [ ] `cd dist && opengame deploy . --wait` — the upload must have **finished before Sat 19 Dec 2026, 1:29 PM IST** (Fri 18 Dec 11:59 pm PT; the 13 Dec rules are stricter than the docs' "begin before"). Aim for **Wed 16 Dec** to leave room for review fixes (5 reviews per UTC day, 5 deploys per 24 h).
5. [ ] When review says *Ready to publish*: pick track **Platformer**, list the AI models (`claude`, see *AI tools disclosure* above), then **Publish** — before the close too. (Don't use `opengame submit` for this.)

Optional
- Gameplay clip for the game page: `docs/media/gameplay-clip.webm` (and `docs/media/gameplay-hold.gif`).
- Cross-submit to Chroma Awards S2 (submit.chromaawards.com) by 7 Jan 2027.
- Winners are announced 11 Jan 2027. If you win: reply within 14 days, fill W-8BEN, keep the game up for 1 year.
