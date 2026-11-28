# Hardwood GM

Dustin's personal basketball GM game: run a franchise from any NBA season 1990–2026 with real players, rated from their real stats. Plain HTML/CSS/JS, no build step, no framework. Built over many sessions in Claude chat and published there as a private artifact (playable on his phone); this folder is the full source, moved here to keep developing in Claude Code.

## Hard rules

- **All code here is original.** Never copy Basketball GM (zengm) code, text, UI wording or assets into this project, even though the player data was originally sourced from its public real-player files. Reimplementing a feature idea with our own code is fine.
- Personal use only. Don't add analytics, accounts, or anything that sends data anywhere. The one exception, Dustin's call: the Claude features (game recaps, newsletter, scouting reports, agent, trade GM, assistant GM) send that feature's league facts to Claude through the site's own `/api/claude` function, and only when he taps for one.
- **Old saves must keep working.** Saves live in the browser (localStorage + IndexedDB). Any change to the save shape needs a step in `migrate()` in app.js, and a test that loads a save from an older version (see Testing).
- Dustin mostly plays on his phone. Keep layouts working at 390px wide, tap targets big, and UI text in plain language (say what a setting does, not jargon).

## Files

- `index.html` – page shell and all CSS.
- `app.js` – everything else (~240 KB, one file, sections marked with `/* ---------- name ---------- */`): league setup, ratings, the possession-by-possession game engine (`makeGame`), coach mode, team strategy and player styles, schedule/playoffs, draft and lottery, free agency (30 days), re-signing, trades, finances, player development, awards, history, settings, UI views (`vHome`, `vRoster`, `vLeague`, `vMoves`, `vMore`, pop-up sheets in `vSheet`), actions (`act`), the extension points (`ACTS`, `SHEETS`, `slot`, `on`/`emit`, `MIGRATIONS`), the `KEEP` store and season snapshot, `migrate()`, and `window.HG` (test hooks).
- `phone.js`, `office.js`, `history.js`, `ai-stories.js`, `ai-advisors.js` (and matching `.css`) – feature files, loaded after `app.js`; they plug in through the extension points (NOTES-pending/foundation.md lists every slot, event and rule). `boot.js` – loaded last: the page listeners, the `data.json` fetch, the first load, migrate and render.
- `data.json` – per-season rosters and ratings for 1990–2026 plus draft classes. Rebuilt by `tools/build_data.py` (source files are not in this folder; see the top of that script). Don't hand-edit.
- `hist.json` – real career stats for player pages.
- `NOTES.md` – the build log, stage by stage, with the exact formulas, constants and measurements. **Read the relevant part before changing the engine, ratings, development, free agency or finances**; append a new stage entry when you finish a change.
- `old/v20`, `old/v21` – two earlier published versions, used by the save-compatibility tests.
- `tests/` – headless-browser tests (Puppeteer). `tests/stale/` holds three tests that no longer match the game; ignore them.

## Running

```
npm install          # once; installs Puppeteer (it downloads its own Chrome)
npm start            # serves the game at http://localhost:3400
```

Open http://localhost:3400 in a browser. To check the phone layout, use the browser's device mode at 390×844.

## Testing

Start the server first (`npm start` in another terminal). Tests assume port 3400 and print `ERRORS []` when the page had no errors.

- One test: `node tests/t28.mjs` (strategy screen, roster style line, player page, box score plans, coached game).
- Season realism: `node tests/test.mjs 2016 2` (season, number of seasons). Compare league stats and leaders with real NBA numbers for that era; NOTES.md has the last measured values.
- Coaching balance: `node tests/mc.mjs 2024 1500` (effect of each tactic, in points per game).
- Old saves: `npm run serve:old` (serves old/v20 on 3420 and old/v21 on 3421), then `node tests/t26.mjs`, `node tests/t27.mjs` and `node tests/mig.mjs` (saves made on v20; `node tests/mig.mjs 3421` for v21).
- Full regression: `npm run test:all` (starts its own servers; `JOBS=4` runs four at a time, `ONLY=t5,t28` just those, `PORT=4400` other ports; every test also reads `PORT`). The Claude function on its own: `node tests/fn-claude.mjs` (no browser, no key).
- Set `CHROME=/path/to/chrome` to use an installed Chrome instead of Puppeteer's.

Before calling a change done: run the tests that touch it, run a multi-season `test.mjs` if the engine, ratings or development changed, and check the screens you changed at phone size.

## Publishing

The game is hosted on Netlify at https://hardwoodgm-ug2o.netlify.app, linked to this repo: every push to `main` deploys
it (`netlify.toml`: the folder as is, no build step). The site is private to Dustin's Netlify team, so it asks for a
Netlify login. Saves stay in the browser per site, so leagues from the older Claude-artifact version (slug
`9e5b01fe-9189-4488-8d97-3f7ce24ec211`) move over with Export and Import a league file.

## Claude features

All go through one Netlify function, `netlify/functions/claude/claude.mjs`, served at `/api/claude`. It uses the
official SDK (`@anthropic-ai/sdk`) with `claude-opus-5-5`: adaptive thinking (never disabled, no `budget_tokens`, no
`temperature`), an explicit `output_config.effort` per kind, a generous `max_tokens` (length is set in the prompt),
server-side fallbacks (`fallbacks: "default"`), and `stop_reason` checked before the text is trusted. The key is
`ANTHROPIC_API_KEY` in Netlify's environment, never in the repo. Calls need a signed-in Netlify user (`context.user`,
else 401) and the site's origin; `CLAUDE_DAILY_USD` (default 5) caps the day's spending, kept in Netlify Blobs (store
`claude-spend`, memory if Blobs is down), and refuses with 429 once reached. Environment changes need a redeploy.

Each kind has its own file in `netlify/functions/claude/kinds/` (prompt, facts formatter, settings) and one line in
`kinds/index.mjs`; shared cleaning, prompt rules, defaults and prices are in `claude/lib.mjs`. Prose kinds stream
newline-delimited JSON (`{"t":"text","x":…}`, then `{"t":"done","stop":…}` or `{"t":"error",…}`); a kind with a JSON
schema answers once with `{stop, data}`, which the game checks. Kinds: `recap` (box score sheet), `news` (Around the
League on Home), `scout` (prospect pages), `agent` (contract box on free agents and re-signings), `trade` (trade screen,
only when their side judged the value), `ask` (assistant GM on Home; the only free text, 300 characters).

In app.js: `AIF[kind](key)` builds the facts, `aiFetch(key)` calls and streams the reply into its own box without a
full render, and `aiBox(key, …)` draws the button, waiting, writing, the reply (with `slot("ai-actions", key, r)` under
it) or a plain line for cut short, declined, budget used up, signed out (Reload), offline. Replies live in memory
(`AI`), never in the save. The prompts tell Claude the game decides prices and trade verdicts and that names shared
with real players get no real-life facts: keep that if you change them. Tests: `node tests/fn-claude.mjs` (the
function in Node against a local stand-in for the API), `node tests/t29.mjs` (recaps and every reply state) and
`node tests/t30.mjs` (the rest), all with no key. How to add a kind: NOTES (Claude plumbing).

## Where things stand

Recent work (newest first): Claude features and Netlify hosting (Stages 17–18), team strategy and player tendencies (Stage 16), development moved to after the offseason with bigger swings (15), sortable lists and a clearer draft (14), development report, contract details, free agency over 30 days, coach mode, box scores and game logs, league settings. Not built yet: a team stats page (pace, efficiency, how often each team uses each game plan).
