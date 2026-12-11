# PLAYTEST — automated difficulty pass (v1.0)

No human playtester was available, so the difficulty curve was tuned with automated playtests on the
real simulation (`src/sim.ts`). Reproduce with:

```
npm run solve                                             # re-solve every level, save inputs, replay-check 3 gears
node --experimental-strip-types scripts/difficulty.ts --seeds 200          # prints the table below (--md FILE writes it)
```

## Method
`scripts/difficulty.ts` replays the recorded solutions (`scripts/solutions.json`) and measures per level:

| Metric | Meaning |
|---|---|
| Takes/Tapes | takes the 3-gear solution needs vs the tape budget |
| Final s / Par s (slack) | final-run time of the solution vs the par time (third gear) |
| Total s | all recorded play including every take (how long the full solution takes) |
| Actions | key presses (left/right/jump down) + commits |
| Mech | distinct element types combined (plate, timer, door, laser, spikes, belt, one-way, lift) |
| Jitter ±1/±2/±3 | every input boundary (key down/up, jump press, commit) shifted by a random -J..+J ticks, 200 seeds; % that still dock. Open-loop, so it is a pessimistic proxy for human precision (a human reacts; a replay does not) |
| Final-run ±2 | only the last run jittered (takes recorded exactly): the "execute the plan" part |
| Tight inputs / precise jumps | inputs whose success window (shifting that input alone) is < 8 ticks (~130 ms) |
| Min window | narrowest such window in ticks |
| **Score** | `1.2·takes + 0.6·mech + 0.05·actions + 0.08·total s + 6·(1 − mean jitter dock rate) + 0.6·tight` |
| vs prev3 | score / mean score of the previous 3 levels; a **spike** is > 1.35x (and > 1.5 points, so the tiny tutorial scores do not flag the normal ramp) |

Limits: the score measures load and execution precision, not how long it takes to have the idea.
New-mechanic levels (ONE-SHOT, DOUBLE TAP) score low on purpose: they are short "aha" rooms.

## 1. v0.9 as shipped (18 levels, v0.9 recorded solutions)
| # | Level | Takes/Tapes | Final s | Par s (slack) | Total s | Actions | Mech | Jitter ±1/±2/±3 dock | Final-run ±2 | Tight inputs | Precise jumps | Min window | Score | vs prev3 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | BOOT SEQUENCE | 0/0 | 4.37 | 5 (+0.63) | 4.4 | 4 | 1 | 100% / 100% / 99% | 100% | 0 | 0/3 | 12 | **1.2** | – |
| 2 | HOLD | 1/1 | 3.97 | 5 (+1.03) | 4.7 | 3 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 16 | **2.9** | – |
| 3 | STEP | 1/1 | 6.57 | 7 (+0.43) | 8.6 | 8 | 0 | 74% / 66% / 61% | 60% | 0 | 0/2 | 17 | **4.3** | – |
| 4 | STACK | 2/2 | 9.00 | 10 (+1.00) | 15.7 | 12 | 0 | 33% / 34% / 28% | 35% | 7 | 3/3 | 1 | **12.5** | 4.49x |
| 5 | RELAY | 2/2 | 3.80 | 5 (+1.20) | 6.4 | 6 | 3 | 100% / 100% / 100% | 100% | 0 | 0/1 | 12 | **5.0** | 0.76x |
| 6 | BELT DRIVE | 1/1 | 4.78 | 6 (+1.22) | 6.5 | 5 | 4 | 100% / 100% / 100% | 100% | 0 | 0/2 | 12 | **4.4** | 0.60x |
| 7 | FREEZE FRAME | 1/1 | 5.28 | 6 (+0.72) | 7.1 | 10 | 1 | 78% / 62% / 59% | 67% | 0 | 0/3 | 9 | **4.9** | 0.67x |
| 8 | LASER LEDGE | 2/2 | 6.22 | 7 (+0.78) | 8.4 | 13 | 2 | 56% / 38% / 36% | 63% | 1 | 0/4 | 5 | **8.9** | 1.88x |
| 9 | POWER LIFT | 1/1 | 7.68 | 9 (+1.32) | 11.7 | 8 | 2 | 62% / 58% / 51% | 55% | 0 | 0/2 | 14 | **6.3** | 1.04x |
| 10 | TOWER | 2/3 | 10.13 | 11 (+0.87) | 18.9 | 16 | 0 | 7% / 1% / 2% | 16% | 9 | 4/6 | 1 | **15.9** | 2.37x |
| 11 | ONE-SHOT | 1/1 | 5.35 | 6 (+0.65) | 10.5 | 4 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 37 | **3.4** | 0.33x |
| 12 | PIGGYBACK | 1/1 | 8.98 | 10 (+1.02) | 16.3 | 12 | 1 | 34% / 24% / 27% | 13% | 4 | 3/4 | 1 | **10.4** | 1.22x |
| 13 | OPEN LOOP | 2/3 | 6.15 | 7 (+0.85) | 8.8 | 12 | 3 | 70% / 71% / 54% | 55% | 0 | 0/3 | 8 | **7.6** | 0.77x |
| 14 | BELTWAY | 2/2 | 9.13 | 10 (+0.87) | 15.5 | 12 | 4 | 75% / 63% / 56% | 68% | 2 | 1/5 | 2 | **10.0** | 1.39x |
| 15 | DOUBLE TAP | 1/2 | 2.63 | 4 (+1.37) | 4.3 | 4 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 37 | **2.9** | 0.32x |
| 16 | SHAFT | 2/3 | 9.18 | 10 (+0.82) | 17.5 | 15 | 3 | 23% / 8% / 7% | 22% | 8 | 5/5 | 1 | **16.4** | 2.40x |
| 17 | RUSH HOUR | 1/1 | 5.37 | 6 (+0.63) | 9.7 | 6 | 4 | 100% / 100% / 99% | 100% | 0 | 0/2 | 36 | **4.7** | 0.48x |
| 18 | FINAL CALIBRATION | 4/5 | 13.60 | 15 (+1.40) | 27.7 | 27 | 3 | 39% / 25% / 17% | 39% | 8 | 2/9 | 1 | **19.4** | 2.41x |

- spikes (>1.35x prev-3 average and >1.5 pts above it): L4 STACK (4.49x), L8 LASER LEDGE (1.88x), L10 TOWER (2.37x), L14 BELTWAY (1.39x), L16 SHAFT (2.40x), L18 FINAL CALIBRATION (2.41x)
- hardest: L18 FINAL CALIBRATION (19.4)
- not docked: none

## 2. Same levels, robust solver
The first finding was a solver artifact: the brute-force hop search took the *first* release tick that worked,
i.e. the knife-edge one, so STACK, LASER LEDGE, PIGGYBACK looked brutal. The solver now keeps the middle of the
widest working range, tries a straight-up jump first and prefers landing near the middle of a lift or echo.
Re-measured on the unchanged v0.9 levels — the real spikes are TOWER, SHAFT and FINAL CALIBRATION:

| # | Level | Takes/Tapes | Final s | Par s (slack) | Total s | Actions | Mech | Jitter ±1/±2/±3 dock | Final-run ±2 | Tight inputs | Precise jumps | Min window | Score | vs prev3 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | BOOT SEQUENCE | 0/0 | 4.37 | 5 (+0.63) | 4.4 | 4 | 1 | 100% / 100% / 99% | 100% | 0 | 0/3 | 12 | **1.2** | – |
| 2 | HOLD | 1/1 | 3.97 | 5 (+1.03) | 4.7 | 3 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 16 | **2.9** | – |
| 3 | STEP | 1/1 | 6.37 | 7 (+0.63) | 8.4 | 7 | 0 | 100% / 100% / 100% | 100% | 0 | 0/2 | 32 | **2.2** | – |
| 4 | STACK | 2/2 | 8.87 | 10 (+1.13) | 15.6 | 10 | 0 | 100% / 100% / 100% | 100% | 0 | 0/3 | 21 | **4.1** | 1.97x |
| 5 | RELAY | 2/2 | 3.80 | 5 (+1.20) | 6.4 | 6 | 3 | 100% / 100% / 100% | 100% | 0 | 0/1 | 12 | **5.0** | 1.62x |
| 6 | BELT DRIVE | 1/1 | 4.78 | 6 (+1.22) | 6.5 | 5 | 4 | 100% / 100% / 100% | 100% | 0 | 0/2 | 12 | **4.4** | 1.15x |
| 7 | FREEZE FRAME | 1/1 | 5.25 | 6 (+0.75) | 7.1 | 9 | 1 | 94% / 84% / 68% | 84% | 0 | 0/3 | 11 | **3.9** | 0.86x |
| 8 | LASER LEDGE | 2/2 | 5.82 | 7 (+1.18) | 7.8 | 11 | 2 | 100% / 100% / 100% | 100% | 0 | 0/4 | 28 | **4.8** | 1.08x |
| 9 | POWER LIFT | 1/1 | 7.30 | 9 (+1.70) | 11.3 | 8 | 2 | 88% / 82% / 70% | 85% | 0 | 0/2 | 14 | **4.9** | 1.13x |
| 10 | TOWER | 2/3 | 10.03 | 11 (+0.97) | 18.8 | 17 | 0 | 25% / 14% / 6% | 55% | 7 | 1/6 | 1 | **14.1** | 3.10x |
| 11 | ONE-SHOT | 1/1 | 5.35 | 6 (+0.65) | 10.5 | 4 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 37 | **3.4** | 0.43x |
| 12 | PIGGYBACK | 1/1 | 8.75 | 10 (+1.25) | 16.1 | 10 | 1 | 100% / 99% / 81% | 100% | 0 | 0/4 | 12 | **4.0** | 0.54x |
| 13 | OPEN LOOP | 2/3 | 6.13 | 7 (+0.87) | 8.8 | 11 | 3 | 85% / 79% / 60% | 66% | 0 | 0/3 | 8 | **7.0** | 0.98x |
| 14 | BELTWAY | 2/2 | 8.90 | 10 (+1.10) | 15.2 | 11 | 4 | 100% / 100% / 100% | 100% | 0 | 0/5 | 21 | **6.6** | 1.36x |
| 15 | DOUBLE TAP | 1/2 | 2.63 | 4 (+1.37) | 4.3 | 4 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 37 | **2.9** | 0.50x |
| 16 | SHAFT | 2/3 | 8.85 | 10 (+1.15) | 17.2 | 14 | 3 | 55% / 20% / 12% | 71% | 7 | 4/5 | 2 | **14.7** | 2.68x |
| 17 | RUSH HOUR | 1/1 | 5.37 | 6 (+0.63) | 9.7 | 6 | 4 | 100% / 100% / 99% | 100% | 0 | 0/2 | 36 | **4.7** | 0.58x |
| 18 | FINAL CALIBRATION | 4/5 | 12.92 | 15 (+2.08) | 26.6 | 23 | 3 | 93% / 66% / 62% | 100% | 2 | 1/9 | 5 | **12.7** | 1.70x |

- spikes (>1.35x prev-3 average and >1.5 pts above it): L4 STACK (1.97x), L5 RELAY (1.62x), L10 TOWER (3.10x), L14 BELTWAY (1.36x), L16 SHAFT (2.68x), L18 FINAL CALIBRATION (1.70x)
- hardest: L16 SHAFT (14.7)
- not docked: none

## 3. v1.0 (20 levels, after easing + 2 bridge levels + reorder)
| # | Level | Takes/Tapes | Final s | Par s (slack) | Total s | Actions | Mech | Jitter ±1/±2/±3 dock | Final-run ±2 | Tight inputs | Precise jumps | Min window | Score | vs prev3 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | BOOT SEQUENCE | 0/0 | 4.37 | 6 (+1.63) | 4.4 | 4 | 1 | 100% / 100% / 99% | 100% | 0 | 0/3 | 12 | **1.2** | – |
| 2 | HOLD | 1/1 | 3.97 | 6 (+2.03) | 4.7 | 3 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 16 | **2.9** | – |
| 3 | STEP | 1/1 | 6.37 | 9 (+2.63) | 8.4 | 7 | 0 | 100% / 100% / 100% | 100% | 0 | 0/2 | 32 | **2.2** | – |
| 4 | STACK | 2/2 | 8.87 | 12 (+3.13) | 15.6 | 10 | 0 | 100% / 100% / 100% | 100% | 0 | 0/3 | 21 | **4.1** | 1.97x |
| 5 | BELT DRIVE | 1/1 | 4.78 | 7 (+2.22) | 6.5 | 5 | 4 | 100% / 100% / 100% | 100% | 0 | 0/2 | 12 | **4.4** | 1.41x |
| 6 | RELAY | 2/2 | 3.80 | 6 (+2.20) | 6.4 | 6 | 3 | 100% / 100% / 100% | 100% | 0 | 0/1 | 12 | **5.0** | 1.40x |
| 7 | FREEZE FRAME | 1/1 | 5.25 | 7 (+1.75) | 7.1 | 9 | 1 | 94% / 84% / 68% | 84% | 0 | 0/3 | 11 | **3.9** | 0.86x |
| 8 | LASER LEDGE | 2/2 | 5.82 | 8 (+2.18) | 7.8 | 11 | 2 | 100% / 100% / 100% | 100% | 0 | 0/4 | 28 | **4.8** | 1.08x |
| 9 | POWER LIFT | 1/1 | 7.48 | 10 (+2.52) | 11.5 | 8 | 2 | 100% / 100% / 100% | 100% | 0 | 0/2 | 14 | **3.7** | 0.82x |
| 10 | ONE-SHOT | 1/1 | 5.35 | 7 (+1.65) | 10.5 | 4 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 37 | **3.4** | 0.83x |
| 11 | DOUBLE TAP | 1/2 | 2.63 | 4 (+1.37) | 4.3 | 4 | 2 | 100% / 100% / 100% | 100% | 0 | 0/0 | 37 | **2.9** | 0.74x |
| 12 | PIGGYBACK | 1/1 | 7.33 | 10 (+2.67) | 13.2 | 10 | 1 | 100% / 93% / 74% | 96% | 0 | 0/4 | 11 | **4.0** | 1.19x |
| 13 | RUSH HOUR | 1/1 | 5.37 | 7 (+1.63) | 9.7 | 6 | 4 | 100% / 100% / 100% | 100% | 0 | 0/2 | 36 | **4.7** | 1.35x |
| 14 | UPSWING | 1/2 | 6.93 | 9 (+2.07) | 9.7 | 7 | 1 | 100% / 83% / 57% | 98% | 2 | 1/3 | 6 | **5.3** | 1.37x |
| 15 | TOWER | 2/3 | 10.75 | 14 (+3.25) | 19.8 | 12 | 0 | 93% / 79% / 56% | 100% | 0 | 0/6 | 9 | **6.0** | 1.29x |
| 16 | SHAFT | 2/3 | 9.03 | 12 (+2.97) | 17.3 | 13 | 3 | 100% / 97% / 86% | 100% | 0 | 0/5 | 12 | **6.6** | 1.23x |
| 17 | BELTWAY | 2/2 | 8.90 | 12 (+3.10) | 15.2 | 11 | 4 | 100% / 100% / 99% | 100% | 0 | 0/5 | 21 | **6.6** | 1.10x |
| 18 | OPEN LOOP | 2/3 | 6.13 | 8 (+1.87) | 8.8 | 11 | 3 | 83% / 70% / 59% | 74% | 0 | 0/3 | 8 | **7.2** | 1.13x |
| 19 | DRY RUN | 3/3 | 9.07 | 12 (+2.93) | 16.2 | 15 | 3 | 100% / 100% / 100% | 100% | 0 | 0/4 | 16 | **7.4** | 1.10x |
| 20 | FINAL CALIBRATION | 4/5 | 13.00 | 17 (+4.00) | 26.6 | 23 | 3 | 100% / 100% / 97% | 100% | 0 | 0/8 | 11 | **9.9** | 1.40x |

- spikes (>1.35x prev-3 average and >1.5 pts above it): L4 STACK (1.97x), L20 FINAL CALIBRATION (1.40x)
- hardest: L20 FINAL CALIBRATION (9.9)
- not docked: none

## Changes made
| Level | Problem found | Change |
|---|---|---|
| TOWER | 2 echoes had to be frozen with ~6 px to spare (jump height 86 px, ledge 192 px up); 2.4–3.1x spike | ledge one row lower (160 px): each step ~53 px, still needs two mid-air freezes; par 11→14 s; solver/human route is "stand under the tower, jump straight up" |
| SHAFT | mid-air step above the lift had a 32 px usable band; 2.7x spike | ledge one row lower (band doubles), lift 3 tiles wide; par 10→12 s |
| PIGGYBACK | (flagged by Shiva's notes) long 5 s lift cycle, narrow lift | lift 3 tiles wide, cycle 5 s→4 s, clearer hint ("press R at the top, ride again, hop onto your echo") |
| RUSH HOUR | (flagged by Shiva's notes) door window 2.5 s against the belt | timer 150→210 ticks (3.5 s): the echo's button-press window grows by 60 ticks |
| FINAL CALIBRATION | needed a mid-air freeze at a 4-tall wall on top of 4 takes; 1.7–2.4x | wall 3 tall: a standing echo is the step, 4 takes of planning remain; par 15→17 s |
| all | par times were 0.4–1.4 s above a frame-perfect bot | par = max(old, ceil(1.2 × solver time + 0.5 s)); never tightened |
| **UPSWING** (new, L14) | gap between FREEZE FRAME (freeze falling) and TOWER (freeze rising, twice) | one rising mid-air freeze over a spike strip to reach a 4-tile ledge; 2 tapes, par 1 take |
| **DRY RUN** (new, L19) | 1.7x jump into the 4-take finale | 3-take rehearsal: hold the door, build a step, switch off the laser from a plate on a block |
| order | dips/spikes from mixing intro rooms with combo rooms | timer rooms grouped (ONE-SHOT → DOUBLE TAP → RUSH HOUR), freeze rooms build up (UPSWING → TOWER → SHAFT), combo rooms (BELTWAY, OPEN LOOP) moved before DRY RUN → FINAL |

## Conclusions
- **Every level is beatable**: all 20 recorded solutions dock with 3 gears in the sim (`npm run solve`) and in the
  production build in headless Chrome (`npm run smoke`).
- **Curve**: v0.9 had six spikes, the worst 2.4–4.5x; v1.0 has none from level 5 onward except the
  finale (FINAL CALIBRATION, 1.40x), which is the intended peak and the **hardest level** (9.9). Its difficulty is
  planning (4 takes), not execution: 97–100% of jittered replays still dock. STACK (L4, 1.97x) is the tutorial
  ramp: its absolute score (4.1) is low and 100% of jittered replays dock.
- **Precision**: in v1.0 only UPSWING has inputs with a window under 130 ms (the mid-air freeze, which has a
  tape to spare); no level needs a frame-perfect jump in the final run (final-run ±2 jitter ≥ 74% everywhere,
  100% on 15 of 20 levels).
- **Escape hatches**: with the tape budget used up, Z (undo) and ENTER (restart) always recover, from play,
  death and a docked sim; checked for every level in `scripts/replay-check.ts`. The HUD now says
  "OUT OF TAPE · Z undo · ENTER retry".
