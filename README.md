# TEACH MODE

*Record a run. It becomes your teammate.* A robot puzzle-platformer for OpenGame Game Jam #1 (Platformer track). 20 levels, v1.0.

- `npm install` · `npm run dev` (play locally) · `npm run build` (static build in `dist/`, `index.html` at root, relative asset paths)
- `npm run solve` — re-solves every level headlessly, saves the exact inputs to `scripts/solutions.json`, then replays them and asserts dock + 3 gears, plus softlock and save-migration regression checks
- `node --experimental-strip-types scripts/difficulty.ts` — automated playtest: jitter robustness, input windows, par slack, difficulty score and spike detection per level (report: `docs/PLAYTEST.md`)
- `npm run build && npm run smoke` — Playwright smoke test on the production build (all recorded solutions dock in the browser, level select, 0 console errors); writes screenshots to `docs/media/`. Uses Playwright's Chromium if installed, else the system Chrome.
- `npm run build && node scripts/clip.mjs` — records `docs/media/gameplay-clip.webm`

See DESIGN.md, RULES.md, ASSETS.md, SUBMISSION.md, PROGRESS.md, docs/PLAYTEST.md.
