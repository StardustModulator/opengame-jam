# SUBMISSION DRAFT — OpenGame Game Jam #1 (draft only, Shiva submits)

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
| Pause / menu | Esc (or P) |
| Music on/off | M |
| Settings (volume, shake, reduced flashing) | title screen or pause menu |
| Menus | Mouse or keyboard |

## AI tools disclosure
Built with AI assistance: design, code and level layouts were produced with an AI coding agent under Shiva's direction, then tested with scripted solvers and a headless browser. No AI-generated images, audio or 3D models: all art and sound are procedural code. In the jam form, list the model(s) actually used (**Shiva to confirm the exact model list before publishing**; add `claude` if Claude Code is used for later polish).

## Credits
- Game: Shiva Karri (@StardustModulator)
- Engine: none — plain TypeScript + Canvas 2D + WebAudio, built with Vite
- All art, sound and music: procedural, original, made during the jam

## Technical notes for review
- Static build, `index.html` at root with relative asset paths, ~58 KB JS (~19 KB gzipped), no network calls, no login, no ads, no tracking, desktop keyboard + mouse.
- Declared engine: custom (TypeScript / Canvas 2D).
- Calls `OpenGame.og.ready()` after the first frame when the hosted SDK is injected, and follows host pause/mute; it does nothing when not hosted.
- Fills any window size and responds to resize (tested 1024×640 → 3440×1440).
- 20 levels, each verified solvable with 3 gears by a headless solver and replayed in the production build in headless Chrome; difficulty curve tuned by automated playtests (docs/PLAYTEST.md).

---

# SHIVA'S CHECKLIST (only you can do these)
1. [ ] Get an OpenGame handle at https://opengame.io (sign in, claim a handle) and read the rules: https://opengame.io/rules
2. [ ] Install the CLI: `npm i -g @opengamehq/cli`, then sign in with it (follow its prompt in your browser).
3. [ ] Clone the repo (`gh repo clone StardustModulator/opengame-jam`), then `npm install && npm run build`.
4. [ ] `cd dist && opengame deploy . --wait` — must **begin before Sat 19 Dec 2026, 1:29 PM IST** (Fri 18 Dec 11:59 pm PT). Aim for **Wed 16 Dec** to leave room for review fixes.
5. [ ] When review says *Ready to publish*: pick track **Platformer**, list the AI models used, then **Publish**.

Optional
- Gameplay clip for the game page: `docs/media/gameplay-clip.webm` (and `docs/media/gameplay-hold.gif`).
- Cross-submit to Chroma Awards S2 (submit.chromaawards.com) by 7 Jan 2027.
- If you win: reply within 14 days, fill W-8BEN, keep the game up for 1 year.
