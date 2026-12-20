# TEACH MODE: deploy from this box

Status on Wed 16 Dec 2026, ~11:00 AM IST. Nothing has been signed in, deployed or published.
Deadline: the upload must finish and the game must be published before **Sat 19 Dec 2026, 1:29 PM IST**.

## What is ready
- Repo: `main` at `ccbcd09` (after `git pull`; v1.0.1 tag = `e108b9f`).
- `npm install && npm run build`: OK. `dist/index.html` (676 B) + `dist/assets/index-_izybyyX.js` (61,366 B).
- Production build served by `vite preview`: index and JS both HTTP 200.
- `npm run smoke` on the production build: PASS, 20/20 recorded solutions docked, level select 20/20, "errors: none".
  (Smoke rewrites the screenshots in `docs/media/`; those 22 files now show as modified locally. Not committed.)
- OpenGame CLI `@opengamehq/cli` **0.13.30** installed globally (`/home/box/.local/bin/opengame`). Not signed in (`opengame whoami` -> exit 3 `not_signed_in`).
- Pre-flight on a copy of `dist/` (`/workspace/teach-deploy-prep/dryrun`): `opengame deploy . --dry-run` and `opengame check .` both OK, "No blockers in 2 files", nothing uploaded.
  Deploying from inside `dist/` makes the CLI create `dist/opengame.json` (all fields "auto") and `dist/.opengame/`; `dist/` is gitignored.
- Side effect: the CLI auto-installed OpenGame skills for coding agents into ~/.claude/skills, ~/.agents/skills, ~/.cursor/skills and ~/.config/opencode/skills.

## What the sign-in needs (device-code approval in a browser)
`opengame setup` does NOT sign in. It only installs OpenGame skills for coding agents.
Sign-in is `opengame login`, a browser device-approval flow:
1. The CLI prints an approval link and a short code.
2. Shiva opens the link on his phone or any browser, signs in to OpenGame with Google or with the code OpenGame emails him, types the code, and presses **Allow access**. He needs an OpenGame account and handle (https://opengame.io).
3. The CLI keeps the login on the box afterwards.
Agent mode (how we run it) prints the link and code and exits 3 with `login_pending`; then `opengame login --continue --json` finishes it. No token needs to be pasted or shared.
Alternatively a token made in OpenGame settings could be set as `OPENGAME_TOKEN`, but the browser approval is simpler and needs no pasting.

## Deploy prompts
- With `--json` (agent mode) or no terminal there are **no prompts**. Genre, title and description default to "auto" (review writes them; confirmed at publish).
- Only a person at a terminal deploying a *new version* of an existing game is asked for the update kind and notes.
- Genre = Platformer (slug `platformer`) and AI model = `claude` are set at **publish** time, with `--genre platformer --track platformer --models claude` (the jam track is entered when publishing; do not use `opengame submit` for a release already in review). No sponsor tracks.

## Remaining sequence (after Shiva's one sign-in)
```bash
# 1. Start sign-in on the box, then give Shiva the link + code from the output
opengame login --json
# 2. After he says he pressed Allow access
opengame login --continue --json        # exit 0 + data.handle = signed in; if login_pending, run again
opengame whoami --json                  # confirm account/handle

# 3. Fresh build
cd /workspace/projects/opengame-jam && git checkout main && git pull && npm install && npm run build && npm run smoke

# 4. Deploy private preview from inside dist/ (needs Shiva's yes before deploying)
cd dist
opengame deploy . --dry-run --json      # local check, no upload
opengame deploy . --wait --json         # uploads; waits for checks (up to 300 s)
opengame status . --watch --json        # follow review

# 5. When review passes (data.review.state = awaiting_details), publish as a jam entry
#    (publishing is public: only with Shiva's explicit yes)
opengame jams --json                    # confirm jam slug + track slugs
opengame publish --wait --genre platformer --track platformer --models claude --json
opengame status . --json                # confirm live
```

Jam limits: 5 deploys per rolling 24 h, 5 reviews per UTC day, up to 2 jam entries per account.
