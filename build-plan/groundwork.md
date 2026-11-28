# Groundwork specs

Three jobs, in order, one agent each. Six parallel builders rely on the result, so the goal is: (a) builders can run tests at the same time without port clashes, (b) most new features live in their own files and plug into existing screens without editing the same lines of `app.js`, (c) no behaviour change for the player.

Every agent: read CLAUDE.md and the relevant parts of NOTES.md first, commit after each logical piece, and write what you built (functions, constants, extension points, measurements, tests) to `NOTES-pending/<area>.md`.

`app.js` has very long lines. Search it with `grep -n -o '.\{0,160\}PATTERN.\{0,160\}'` or `sed -n 'X,Yp' | cut -c1-300`.

## 1. Architecture

1. **Tests on any port, and parallel runs.** Committed as `2f05d81` but not verified: every test uses `PORT` (default 3400) for the game and `PORT+20` / `PORT+21` for `old/v20` and `old/v21`; `run-all.mjs` accepts `ONLY=t5,t28` and `JOBS=n`; shared helpers in `tests/lib.mjs`, including a `stubClaude(page, handler)` that intercepts `POST /api/claude` and can answer in the streamed newline-delimited JSON format. Check that a `JOBS=4` run matches the baseline and note how long it takes.
2. **Feature files.** Add `phone.js`, `office.js`, `history.js`, `ai-stories.js`, `ai-advisors.js`, loaded in that order after `app.js`, and `boot.js` last. Add matching stylesheets linked after the existing styles. Each starts with a one-line comment naming the area that owns it. Move the game's startup (data fetch, loading the save, migrate, first render, the listeners that must see every feature) into `boot.js`. Nothing else moves out of `app.js`.
3. **Extension points in `app.js`**, each failure-isolated (a throwing feature logs `console.error` and never breaks a screen or a sim):
   - `ACTS`: `act(a, d, el)` checks `ACTS[a]` first.
   - `SHEETS`: `vSheet` uses `SHEETS[k]` when present.
   - `SLOTS` and `slot(name, ...args)`, returning the joined HTML of registered functions. Put slot calls where features will need them, for example: `home-top`, `home-bottom`, `roster-mine`, `roster-team`, `player-top`, `player-stats`, `player-bottom`, `trade-top`, `trade-bottom`, `draft-top`, `draft-bottom`, `resign-top`, `fa-top`, `box-bottom`, `coach-side`, `standings-bottom`, `history-season`, `league-bottom`, `office-top`, `office-bottom`, `leagues-box`, `prog-bottom`, `compare-bottom`, `cap-bottom`, `offsteps`, `awards-bottom`, `play-sheet`. Document each with its arguments.
   - `HOOKS`: `on(evt, fn)` and `emit(evt, ...args)`. Emit at least: `seasonEnd` (inside `endSeason`, after awards and history are recorded and before retirees are removed), `seasonStart`, `dayEnd`, `gameEnd` (with ids and score), `seriesEnd`, `playoffsEnd`, `draftStart`, `draftPick`, `draftEnd`, `faDay`, `trade`, `sign`, `release`, `save`, `load` (after migrate), `leagueDelete`. Emitting with no listeners must cost almost nothing: `gameEnd` fires for every game.
   - `MIGRATIONS`: an array of idempotent functions run in order at the end of `migrate(g)`.
   - Expose the registries on `window.HG` for tests.
4. **KEEP store.** A small IndexedDB store for things kept between visits but outside the localStorage save. Its own database `hardwoodgm-keep` (do not change `BX`'s `hardwoodgm`), keyed by league id + kind + key, with `put` / `get` / `list` / `del`, `dropLeague(id)` called when a league is deleted, and a memory fallback after 2 s if IndexedDB fails, as `BX` does. Export and backups include it later (builder 2).
5. **Season snapshot.** On `seasonEnd`, store that season's facts in KEEP (kind `season`): champion and Finals result, every series with scores (`G.po.done`, before `startSeason` wipes it), each team's record and round reached, awards and All-League teams, stat leaders (from `p.h`), records set, retirements (before retirees are removed), notable news lines (before the 150-line cap loses them), lottery and draft order if known, the user's finances row and the owner's mood. Take titles from the `t.hist` round codes, not from `G.history`'s champion abbreviation, which changes when a team moves. Document the exact shape: Season in review, the yearbook, the preseason preview and the history pages read it.
6. Write `NOTES-pending/foundation.md`: every extension point, slot and hook with arguments, the KEEP API, the snapshot shape, the test commands and the rules for feature files.
7. Run the full regression in parallel. Everything that passed at baseline must pass.

## 2. Claude function

Covers items C0 and C2. Read `NOTES-pending/foundation.md` first. Before writing API code, read the Claude API reference for the TypeScript SDK (basic requests, streaming, structured outputs, refusals and fallbacks for Claude Opus 5.5) and Netlify's guidance for functions and Blobs. Never guess SDK calls.

1. Move the function to `netlify/functions/claude/claude.mjs` (same path `/api/claude`; delete the old file so two functions don't claim it), with shared helpers in `lib.mjs` and one file per kind in `kinds/<kind>.mjs`, registered in `kinds/index.mjs` (one sorted import line per kind, so builders only add lines). A kind exports its system prompt, facts formatter and settings: model, effort, maxTokens, timeoutMs, maxChars, stream, and optionally a JSON schema. Keep every existing rule in the prompts.
2. Apply the decisions in README.md: SDK, `claude-opus-5-5`, explicit effort, fallbacks, `stop_reason` handling, the `context.user` lock, the origin check, and the daily cap in Netlify Blobs (per-model price table: Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50 per million input / output tokens; memory fallback when Blobs is unavailable).
3. Streaming protocol as in README.md. Partial text is kept if the stream breaks.
4. In the game: `aiFetch` streams into the reply's own box (`[data-aikey]`) a few times a second without a full render (a full render jumps the scroll and wipes the ask box), then renders once at the end. Clear states for waiting, writing, cut short (with Try again), declined, budget used up, signed out (401, with a Reload button) and offline. Leave `slot('ai-actions', key)` under each finished reply for the scrapbook's Keep button. Document the client API for the builders.
5. Tests: update `t29` and `t30` to the new stub format, and add `tests/fn-claude.mjs`: a Node test that imports the function with a local mock of the Anthropic API (the SDK's base URL option) and checks a streamed kind, a structured kind, `max_tokens`, a refusal, 401 without `context.user`, the daily cap and the origin check. Add it to `run-all.mjs`.
6. `netlify.toml`: add `[build.environment] PUPPETEER_SKIP_DOWNLOAD = "true"`, so Netlify builds don't download Chrome now that `package.json` has real dependencies.
7. Update the "Claude features" section of CLAUDE.md and write `NOTES-pending/claude-plumbing.md`, including how to add a kind end to end (kind file, index line, facts builder, button in a slot, test stub, case in `fn-claude.mjs`).
8. Run `fn-claude`, `t29`, `t30` and the full regression.

## 3. Independent check

A fresh agent reviews the groundwork (`git diff main...HEAD`):

- Full regression in parallel, plus `node tests/fn-claude.mjs`.
- Boot order: features register before the first migrate and render; old saves still load (`t26`, `t27`, `mig`); a new league still starts; no console errors.
- Registries, slots and hooks are failure-isolated, documented with their real names and arguments, and called where the notes say. Time a full regular season on `main` and on the branch: `gameEnd` and `dayEnd` must not slow it noticeably.
- KEEP store and snapshot work, fall back to memory, and are deleted with their league.
- The Claude function matches the API reference: correct SDK calls, Opus 5.5 settings, fallbacks, `stop_reason`, the lock, the cap, the protocol, and every client state. No secret in the repo.
- 390x844 screenshots of Home, the roster, a player page and a box score show nothing visibly changed.

Fix small problems and commit; report anything bigger.
