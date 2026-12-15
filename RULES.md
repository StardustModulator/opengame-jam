# OpenGame Game Jam #1 — rules digest

Fetched 5 Dec 2026 (IST), re-checked 15 Dec 2026 (IST) twice (morning and the v1.0.2 docs QA pass: the rules page still says last updated 13 Dec 2026, no changes since). The official rules win over this summary and over the jam page / docs when they disagree.

Sources:
- Official rules: https://opengame.io/rules (last updated **13 Dec 2026**; was 16 Nov 2026 on 5 Dec. The rules version shown when you submit is recorded with the entry.)
- Jam page: https://opengame.io/jam
- How to enter (docs): https://docs.opengame.io/guides/jams
- Third-party trackers (not official, used only for genre crowding stats): https://vibeboardgames.com/jams/opengame-game-jam-1/ , https://togame.io/b/opengame/

## Dates
- Entries open: 18 Nov 2026 (jam page: kickoff 17 Nov 9:00 pm PT = Wed 18 Nov 10:30 AM IST).
- **Entries close: Fri 18 Dec 2026, 11:59 pm PT = Sat 19 Dec 2026, 1:29 PM IST** (server clock).
- Timing (the three pages disagree since the 13 Dec update — plan for the strictest):
  - Rules: an entry is on time only if its **upload finished** before close; an upload still running at close is late. The version judged must have gone live no later than 24 h after close.
  - Docs: the deploy must *begin* before close, and there is 1 day after close to confirm and publish it.
  - Jam page: no new versions or entries after close; the latest version published at the deadline is judged.
  - → **Have the deploy uploaded and published before close.** (Our upload is 2 files, ~61 KB, so it finishes in seconds.)
- Winners: announced **11 Jan 2027** (was 30 Dec 2026 on 5 Dec), subject to winner checks. Winners have 14 days to reply after being emailed (eligibility declaration, W-8BEN for non-US, payment details).
- Our internal target: submit by **Wed 16 Dec** to leave margin for review (limits: 5 reviews per UTC day, 5 deploys in any 24 h, 10 playtest runs in any 24 h).

## Who
- Individuals 13+ (under 18 needs parent/guardian consent; was 18+ on 5 Dec), one account, own name. Teams, companies and entries made on someone else's behalf are not eligible (helpers can be credited). Up to **two** live entries (can be different genres); a second account is disqualifying. Worldwide except sanctioned regions (Cuba, Iran, North Korea, Syria, Crimea, DPR/LPR, sanctioned persons) — India is eligible.
- Entries can be replaced until close; a replacement goes back through review and keeps its slot.
- Using a VPN/false details is disqualifying.

## Theme
- **No required theme.**

## Genres (one primary genre per entry; can be reclassified)
1. Shooter & survival  2. Action & adventure  3. RPG  4. **Platformer** (2D/3D, precision, Metroidvanias, endless runners)  5. Strategy  6. Simulation & management  7. Racing & sports  8. Fighting  9. Puzzle & casual (puzzle, match-3, rhythm, idle, arcade, hypercasual)  10. Party, social & sandbox.

Crowding (third-party, 1–4 Dec): Puzzle & casual 17–18% (most crowded), Shooter 12%, Simulation 12%, Action 11%, Racing 10%, Fighting 5%, **Platformer 4% (least crowded)**.

## Prizes
- Overall: $25,000 / $17,500 / $7,500 (every entry considered).
- Each of 10 genres: $2,500 / $1,500 / $1,000. One cash award per entry. Unfilled genre prizes are not awarded.
- Sponsor tracks (credits, stack): ElevenLabs, fal, Meshy (Meshy needs an X post — we will not post). Listing a sponsor's model (`meshy`, `fal`, `elevenlabs`) enters that sponsor track. We use none of them.
- Cash paid in USD/stablecoin via bank/PayPal; up to 30% withholding for non-US winners (treaty may lower).
- Partner: Chroma Awards S2 cross-submit by 7 Jan 2027 (separate, optional).

## Judging (equal weight, 29 judges + OpenGame team picks final)
1. Creativity & originality  2. Depth  3. Fun (first minute makes you want a second)  4. Performance (fast load, smooth on ordinary laptop)  5. Visual fidelity (art, animation, lighting, effects cohesive).
- Plays, likes and in-game scores are NOT inputs.
- Only a **complete game** can win: "short or simple" is OK but must be cohesive, polished, with a clear objective or replayable loop. Not a prototype/tech demo, "not one-shot generations".

## Submission format & technical requirements
- Static files only, `index.html` at the root of the build folder (keep `index.html` itself uncompressed). Deployed with the OpenGame CLI: `npm i -g @opengamehq/cli` (Node 18.17+), `opengame setup`, `opengame deploy . --wait` (`opengame status --watch` to follow review), then publish on the deploy page or `opengame publish --track <track> --models <models>`. Do **not** use `opengame submit` after a deploy was sent to review (prints `jam_answers_unused`, enters nothing). `opengame jams <slug>` lists the tracks, models and sponsor tracks. (`opengame deploy --publish` also exists and takes the same flags; we do not use it, Shiva publishes from the deploy page.)
- Desktop browser, fully playable with **mouse and keyboard**; no mobile/touch-only.
- No download, **no login**, no key/invite code, free to play, no payments/tips/donations, no crypto/mining, **no ads, portal SDKs (Poki, CrazyGames), ad pixels or session recording**; no API key inside the build, no encrypted packs.
- Network: external APIs, servers, scripts, fonts and media are allowed (plus `https://api.opengame.gg` for scores), but the game is reviewed offline and must still draw its first frame when they are out of reach. Ours makes no network requests at all.
- Must draw a frame within 30 s (hard). Targets (warnings): <50 MB before first playable frame, <10 s to playable (`og:ready` or frame-stability), <1.2 GB peak memory, ≥45 fps median at 1080p.
- Must **fill** each window size (not letterbox into a corner) and respond to resize while running: 1920×1080 (reference), 1366×768, 2560×1440, 3440×1440, 1024×640 (the size check itself is warn-only).
- ZIP limits: 4 GB packed, 5 GB unpacked, 25k files, ratio ≤200:1; no absolute paths, `../`, or symlinks.
- Must-pass checks: malware scan (ClamAV), safe archive, index.html at root, boots & renders (a frame within 30 s), no disallowed origins. Must pass at review: content & conduct, **declared engine matches what the bundle loads**, originality & IP, built after kickoff. Any engine with a web export is allowed; the pages do not document a form field or flag for the engine (the review agent appears to detect it).

## Originality & asset licences
- Game must be **created during the jam** (18 Nov–18 Dec). Pre-existing game-specific gameplay/levels/systems not allowed; general libraries/engines/tools and asset packs allowed.
- Every asset (art, audio, models, fonts, code) must be yours or properly licensed for a browser game served by OpenGame; honour attribution licences.
- OpenGame may request development history / source as evidence → keep the git history (repo created 5 Dec 2026).

## AI rules / disclosure
- Any AI tools allowed, within each tool's terms; you must hold rights to the output.
- In the jam form (or `--models`) you **list the models you made the game with**: comma-separated lowercase names, e.g. `--models claude` (docs examples: `claude,fal`, `claude,meshy`). Nothing else to tick or certify.
- AI-generated assets fine if the tool's terms allow use.

## Rights
- Creator keeps ownership; grants OpenGame a non-exclusive licence to host/promote. A **winning game must stay on OpenGame for 1 year**.
- Entering publishes the game on OpenGame (public gallery) — this is Shiva's action, not ours.

## Conflicts with our plan
- None blocking. The build makes no network calls and uses no portal/ad SDK; the optional `@opengamehq/sdk` is not bundled (we only call `window.OpenGame.og` if the host injects it).
- 13 Dec rules update: the stricter "upload must finish before close" wording is the only change that affects our plan — deploy early (target Wed 16 Dec stands).
