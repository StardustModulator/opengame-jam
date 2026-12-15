# TEACH MODE — design

> *Record a run. It becomes your teammate.*

## Genre choice: Platformer
- **Least crowded track** (≈4% of entries vs 17–18% for Puzzle & casual) → genre prizes ($2.5K/$1.5K/$1K) have the best odds; a thin field also makes a polished entry stand out for the overall prizes.
- Platformers are instantly understandable (arrows + jump), which wins the "first minute" Fun criterion.
- Our twist adds the puzzle depth judges score under Depth, without leaving the platformer track.
- No theme is required, so we pick a robotics flavour that fits Shiva's brand.

## Concept (two sentences)
You are SERVO, a tiny factory robot in **teach mode**: every run you record can be committed as a "take", and from then on a holographic copy of you replays that exact motion while you play again. Your past selves hold pressure plates, become stepping stones and freeze into stacks, so every level is a small puzzle you solve by teaching yourself — just like real industrial robots learn from demonstrations.

## Why it can score
| Criterion | How we hit it |
|---|---|
| Creativity | Time-echo co-op with yourself, framed as real robot "teach pendant" programming (open-loop replay, demonstrations). Echoes replay *open-loop*: they do not react to the world, which is both the puzzle and the joke. |
| Depth | Take budget per level, par time and par takes → 3 gear rating; later levels combine plates, doors, lasers, stacking and moving-echo rides. |
| Fun | Level 1 is a 5-second run; level 2 teaches the core "aha" (record yourself on the plate) in under 30 s. Instant restart, no load. |
| Performance | Canvas 2D, pre-rendered tile layer, no assets to download (< 100 KB JS), fixed 60 Hz sim. |
| Visual fidelity | Cohesive "night shift factory / blueprint" look: dark navy, cyan player light, amber holographic echoes, additive glows, squash & stretch, particles, screen shake, scanlines. |

## 30-second hook
0–5 s title, SERVO blinks awake. 5–10 s level 1: run, jump, dock (satisfying charge-up chime). 10–30 s level 2: a door blocks the exit, the plate is behind you; the hint says "Stand on the plate, press R". Echo appears, holds the plate, door slides open, you walk through. Hook landed.

## Core rules
- Fixed timestep 60 Hz. Each attempt starts at t = 0 at the spawn pad.
- **R — commit take**: the current attempt's trajectory (position per tick) is stored as an echo; everyone restarts at t = 0; echoes replay in sync. When an echo's recording ends it powers down and **freezes** where it stopped, becoming a solid block.
- Echoes are solid from above (you can stand on and ride them), press plates, and are immune to hazards (they are recordings).
- **Z — undo last take** (refunds a tape). **Enter — restart attempt**. Death (spikes, lasers, falling) restarts the attempt; takes stay.
- Plates (lowercase channel) open matching doors and switch off matching lasers while anything stands on them.
- Each level has a tape budget (max takes), a par time and par takes. Gears: 1 for docking, 1 for ≤ par takes, 1 for ≤ par time.

## Mechanics added in v0.2
- **Conveyor belts** (`<` `>`): push the robot 1.5 px/tick; echoes ignore them (they replay positions).
- **Lifts**: either timed (ping-pong on a fixed period, so they rewind exactly with every take) or powered by a plate channel. You ride lifts; echoes that rode a lift replay that ride, so you can stand on an echo's head while it rides (PIGGYBACK).
- **One-shot timer buttons** (`c` `d`): a fresh press powers the channel for `timer` ticks (2.5 s; 3.5 s in RUSH HOUR since v1.0). A frozen echo sitting on one fires it only once, so timing the echo is the puzzle (ONE-SHOT, DOUBLE TAP, RUSH HOUR).
- **Horizontal lasers** across a shaft (SHAFT).

## Level list (20, difficulty curve)
Order and tuning come from the automated playtest in `docs/PLAYTEST.md` (score = load + execution precision; higher is harder).

| # | Name | Teaches / combines | Tapes | Par takes | Score |
|---|---|---|---|---|---|
| 1 | Boot Sequence | run, jump, dock | 0 | 0 | 1.2 |
| 2 | Hold | record a take on a plate | 1 | 1 | 2.9 |
| 3 | Step | frozen echo as a step | 1 | 1 | 2.2 |
| 4 | Stack | stack two echoes | 2 | 2 | 4.1 |
| 5 | Belt Drive | belts move you, not echoes | 1 | 1 | 4.4 |
| 6 | Relay | one echo per plate, undo | 2 | 2 | 5.0 |
| 7 | Freeze Frame | freeze a take in mid-air (falling) | 1 | 1 | 3.9 |
| 8 | Laser Ledge | echoes ignore lasers; step + plate | 2 | 2 | 4.8 |
| 9 | Power Lift | plate-powered lift, echo timing | 1 | 1 | 3.7 |
| 10 | One-Shot | timer button pressed by an echo | 1 | 1 | 3.4 |
| 11 | Double Tap | two timer doors, one clever echo | 2 | 1 | 2.9 |
| 12 | Piggyback | ride an echo riding a lift | 1 | 1 | 4.0 |
| 13 | Rush Hour | walk against a belt to a timed door | 1 | 1 | 4.7 |
| 14 | Upswing | freeze a take on the way up (new in v1.0) | 2 | 1 | 5.3 |
| 15 | Tower | mid-air staircase | 3 | 2 | 6.0 |
| 16 | Shaft | laser off + lift + mid-air step | 3 | 2 | 6.6 |
| 17 | Beltway | belts + pit + wall + door | 2 | 2 | 6.6 |
| 18 | Open Loop | door + mid-air bridge | 3 | 2 | 7.2 |
| 19 | Dry Run | door + step + laser rehearsal (new in v1.0) | 3 | 3 | 7.4 |
| 20 | Final Calibration | door, ledge, laser, wall | 5 | 4 | 9.9 |

Every level is checked by `npm run solve`: a scripted solver finishes it, its exact inputs are saved to `scripts/solutions.json`, and a replay check confirms the recording earns all 3 gears.

## Controls
- Move: A/D or ←/→. Jump: Space, W or ↑ (variable height, coyote time, jump buffer).
- R commit take · Z or Backspace undo take · Enter restart · Esc or P pause/menu · M music on/off.
- Title: Space/Enter start, L or Tab level select. After docking: Enter next, R retry, Esc level select.
- Mouse: click menus, level select, pause and settings.
- Settings: volume, music volume, screen shake (off/low/full), reduced flashing.

## Art direction
- Palette: night navy `#0a0f1e` / steel `#1b2440` / cyan light `#4ff3ff` / amber echo `#ffb547` / hazard magenta `#ff3d7f` / dock green `#7dff9b`.
- Procedural vector drawing only (no image files). Blueprint grid + parallax gear silhouettes behind, metal panels with bevels and bolts in front.
- SERVO: rounded body, one big eye that looks where it moves, antenna that wobbles, stubby legs that cycle.

## Sound
- All WebAudio synthesis at runtime: jump blip, land thud, record "tape click + rising chirp", door servo whirr, laser hum, death crunch, dock chime arpeggio; a procedural minor-key synth loop for music.

## Scope plan (original plan; v0.2–v0.9 shipped on 5 Dec, v1.0 on 11 Dec — see PROGRESS.md)
- v0.1 (this run): engine, 10 levels, title, level select, save, sound, juice, smoke test.
- v0.2: 16–20 levels, moving platforms/lifts, level intro cards, par polish, `og:ready` signal, settings.
- v0.3: playtest balancing, final art pass, trailer capture, submission.
- v1.0: automated playtest + difficulty tuning (docs/PLAYTEST.md), 2 bridge levels (20 total), name-keyed save.
