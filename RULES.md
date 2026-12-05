# OpenGame Game Jam #1 — rules digest

Fetched 5 Dec 2026 (IST). The official rules win over this summary.

Sources:
- Official rules: https://opengame.io/rules (last updated 16 Nov 2026)
- Jam page: https://opengame.io/jam
- How to enter (docs): https://docs.opengame.io/guides/jams
- Third-party trackers (not official, used only for genre crowding stats): https://vibeboardgames.com/jams/opengame-game-jam-1/ , https://togame.io/b/opengame/

## Dates
- Entries open: 18 Nov 2026 (kickoff 17 Nov 9:00 pm PT).
- **Entries close: 18 Dec 2026, 11:59 pm PT = Sat 19 Dec 2026, 1:29 PM IST.** The *deploy must begin* before close (server clock). An upload still running at close is late. There is 1 day after close to confirm/publish a deploy that began on time.
- Winners: 30 Dec 2026. Provisional winners have 14 days to reply with eligibility declaration, W-8BEN (non-US), payment details.
- Our internal target: submit by **Wed 16 Dec** to leave margin for review (5 reviews/UTC day, 5 deploys/24 h).

## Who
- Individuals 18+, one account, own name. No teams. Up to **two** entries (can be different genres). Worldwide except sanctioned regions — India is eligible.
- Using a VPN/false details is disqualifying.

## Theme
- **No required theme.**

## Genres (one primary genre per entry; can be reclassified)
1. Shooter & survival  2. Action & adventure  3. RPG  4. **Platformer** (2D/3D, precision, Metroidvanias, endless runners)  5. Strategy  6. Simulation & management  7. Racing & sports  8. Fighting  9. Puzzle & casual (puzzle, match-3, rhythm, idle, arcade, hypercasual)  10. Party, social & sandbox.

Crowding (third-party, 1–4 Dec): Puzzle & casual 17–18% (most crowded), Shooter 12%, Simulation 12%, Action 11%, Racing 10%, Fighting 5%, **Platformer 4% (least crowded)**.

## Prizes
- Overall: $25,000 / $17,500 / $7,500 (every entry considered).
- Each of 10 genres: $2,500 / $1,500 / $1,000. One cash award per entry. Unfilled genre prizes are not awarded.
- Sponsor tracks (credits, stack): ElevenLabs, fal, Meshy (Meshy needs an X post — we will not post). We use none of them in v0.1.
- Cash paid in USD/stablecoin via bank/PayPal; up to 30% withholding for non-US winners (treaty may lower).
- Partner: Chroma Awards S2 cross-submit by 7 Jan 2027 (separate, optional).

## Judging (equal weight, 29 judges + OpenGame team picks final)
1. Creativity & originality  2. Depth  3. Fun (first minute makes you want a second)  4. Performance (fast load, smooth on ordinary laptop)  5. Visual fidelity (art, animation, lighting, effects cohesive).
- Plays, likes and in-game scores are NOT inputs.
- Only a **complete game** can win: "short or simple" is OK but must be cohesive, polished, with a clear objective or replayable loop. Not a prototype/tech demo, "not one-shot generations".

## Submission format & technical requirements
- Static files only, `index.html` at the root of the build folder. Deployed with the OpenGame CLI (`npm i -g @opengamehq/cli`, `opengame deploy . --wait`, then publish on the deploy page or `opengame publish --track platformer --models <models>`).
- Desktop browser, fully playable with **mouse and keyboard**; no mobile/touch-only.
- No download, **no login**, no key/invite code, free to play, no payments/tips, no crypto, **no ads/tracking/session recording**.
- Must draw a frame within 30 s even with network unavailable (hard). Targets (warnings): <50 MB before first playable frame, <10 s to playable (`og:ready` or frame-stability), <1.2 GB peak memory, ≥45 fps median at 1080p.
- Must **fill** each window size and respond to resize: 1920×1080 (reference), 1366×768, 2560×1440, 3440×1440, 1024×640.
- ZIP limits: 4 GB packed, 5 GB unpacked, 25k files, ratio ≤200:1; no absolute paths, `../`, or symlinks.
- Must-pass checks: malware scan, safe archive, index.html at root, boots & renders, no disallowed origins, content & conduct, **declared engine matches bundle**, originality & IP, built after kickoff.

## Originality & asset licences
- Game must be **created during the jam** (18 Nov–18 Dec). Pre-existing game-specific gameplay/levels/systems not allowed; general libraries/engines/tools and asset packs allowed.
- Every asset (art, audio, models, fonts, code) must be yours or properly licensed for a browser game served by OpenGame; honour attribution licences.
- OpenGame may request development history / source as evidence → keep the git history (repo created 5 Dec 2026).

## AI rules / disclosure
- Any AI tools allowed, within each tool's terms; you must hold rights to the output.
- In the jam form you **list the models you made the game with** (e.g. `--models claude`). No other certification box.
- AI-generated assets fine if the tool's terms allow use.

## Rights
- Creator keeps ownership; grants OpenGame a non-exclusive licence to host/promote. A **winning game must stay on OpenGame for 1 year**.
- Entering publishes the game on OpenGame (public gallery) — this is Shiva's action, not ours.

## Conflicts with our plan
- None blocking. Note: the build must run with no network calls (ours makes none) and use no portal/ad SDK. The optional `@opengamehq/sdk` is not required.
