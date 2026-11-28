# Build plan: every reviewed idea (handoff)

Temporary folder. It carries the plan from a local session to whoever continues the build. **Delete `build-plan/` and `NOTES-pending/` in the last commit before the pull request is ready.**

## What Dustin asked for

"Do all 80 ideas and I'll try the new game like that." Two reviews of the game produced 84 checked items (`items.json`; some overlap, see `assignments.md`). Build all of them, tested, without breaking old saves, then give him a way to try the result on his phone **before** it replaces the live game.

## Where it stands (2026-11-28)

- Branch `claude/all-ideas`, cut from `main` at `114f30a`.
- One code commit so far: `2f05d81` "Tests on any port, in parallel: PORT, ONLY, JOBS and tests/lib.mjs". **It has not been verified with a full run.** Do that first: `JOBS=4 npm run test:all`.
- Baseline on `main@114f30a`: every test in `tests/run-all.mjs` passes. `t3` failed once while launching Chrome in a cold run and passes when run alone. A serial run took about 49 minutes on an older Intel Mac.
- Nothing else is built. The groundwork (feature files, registries, slots, hooks, keep store, season snapshot, Claude function overhaul) has not started in git.

## How Dustin tries it

Open a pull request from `claude/all-ideas` to `main` and **do not merge it**. Netlify builds a deploy preview for the pull request, behind the same Netlify team login as the live site. Saves are per site, so the preview starts with no leagues: he moves one over with Export and Import. Give him the preview link. Merge only when he says to.

## Rules on top of CLAUDE.md

- The game decides everything that changes the league: prices, trade verdicts, ratings, results. Claude features voice, explain or suggest, and the game checks any suggestion with its own rules before showing it.
- Claude features run only on a tap and send only that feature's league facts through `/api/claude`.
- No real-life facts about players unless the game supplies them (`hist.json`, `data.json`, or a table written for this project and checked row by row).
- Old saves keep working. A save-shape change needs a migration step and a test that loads an older save (`old/v20`, `old/v21`).
- Phone first: 390 px wide, big tap targets, plain-language text.
- Original code and wording only. Never copy Basketball GM (zengm) code, text, UI wording or assets. Several items note where that game has a similar feature: use our own words.
- Never handle Dustin's API key. He sets `ANTHROPIC_API_KEY` in Netlify himself (it may not be set yet). Environment changes need a redeploy.

## Decisions already made

**Claude features**
- Default model for every kind: `claude-opus-5-5`. Dustin has API credit set aside and chose quality over cost (about 1 to 7 cents a tap is fine). Set `output_config.effort` explicitly: `low` for writing, `medium` where reasoning matters. Opus 5.5 always thinks: never send disabled thinking or `budget_tokens` (both are 400 errors), and no `temperature` / `top_p` / `top_k`. `max_tokens` counts thinking plus text, so set it generously and control length in the prompt.
- Use the official SDK `@anthropic-ai/sdk`, not raw `fetch`. Include server-side fallbacks (beta `server-side-fallback-2026-07-01`, `fallbacks: "default"`). Always check `stop_reason` before reading content, and show a clear message for `refusal` and `max_tokens`.
- Known bug to fix first: today's function uses `claude-haiku-5-5` with small `max_tokens` and no thinking settings. Haiku 5.5 thinks by default and thinking counts against `max_tokens`, so replies can come back cut off or empty. `stop_reason` is never checked.
- Prose kinds stream to the browser as newline-delimited JSON events (`{"t":"text","x":"..."}`, `{"t":"done"}`, `{"t":"error","msg":"..."}`). Structured kinds return one JSON reply that the game validates.
- Lock: no `context.user` (the signed-in Netlify user) means 401. Keep the origin check. Daily spending cap in Netlify Blobs: env `CLAUDE_DAILY_USD`, default 5, refuse with 429 once reached.
- One file per kind under `netlify/functions/claude/kinds/`, registered in `kinds/index.mjs`.
- Kept pieces (scrapbook, yearbooks, season fact bundles) live in a separate IndexedDB database `hardwoodgm-keep`, never in the localStorage save. Leave the box-score database `hardwoodgm` (opened at version 1 by `BX`) alone: its upgrade handler creates the `box` store unconditionally and would throw on an upgrade.

**Code layout**
- Feature files loaded after `app.js`: `phone.js`, `office.js`, `history.js`, `ai-stories.js`, `ai-advisors.js`, then `boot.js` last (startup moves there so every feature registers before the first migrate and render). Matching `.css` files.
- Extension points in `app.js`, each failure-isolated: `ACTS`, `SHEETS`, `SLOTS` with `slot(name, ...)`, `HOOKS` with `on` / `emit`, `MIGRATIONS`.

**Netlify (checked through the Netlify connector on 2026-11-27)**
- Site `hardwoodgm-ug2o`, Pro plan, deploys every push to `main`.
- Team login now covers **all** deploys. Before 2026-11-27 it covered only previews and production was public. Anonymous requests to the site and to `/api/claude` now get 401. Login tokens last about an hour: on a 401, tell the player to reload.
- Function limits: 60 s for synchronous and streamed replies, 15 minutes for background functions (the client gets a 202, so store results in Blobs), 30 s for scheduled functions.

## Stages

0. Verify `2f05d81` with a full parallel run.
1. **Groundwork**, in order, one agent each: architecture, Claude function, independent check. Specs in `groundwork.md`.
2. **Six builders in parallel**, each in its own git worktree and branch cut from the checked groundwork, each owning the files and code regions listed in `assignments.md`. Every builder reads its items in `items.json` (evidence, measurements, `must_fix` notes), tests each change, commits per item, and writes `NOTES-pending/<area>.md`.
3. **Merge and check.** Merge the six branches, then run: the full regression; the old-save tests; a realism run (`node tests/test.mjs 2016 2`, plus a 25-season run from 2024) compared with the numbers in NOTES.md; coaching balance (`node tests/mc.mjs 2024 1500`); `node tests/fn-claude.mjs`; and 390x844 screenshots of every changed screen, looked at. Fix what fails. An independent reviewer per area checks the result against the item list.
4. Fold `NOTES-pending/*.md` into NOTES.md as new stage entries, update CLAUDE.md, delete this folder, open the pull request.

## Cautions that cut across items

- **R1 with R3.** Stopping AI teams from signing stars for the minimum (R1, B5) leaves 40 to 58 free agents rated 85+ unsigned each season unless the free-agent market fix (R3) lands with it.
- **R4, P1, R5, R6 change calibration.** After the aging, retirement, margin-ceiling and 90+ fixes, re-measure with `test.mjs` and `mc.mjs` and record the new numbers.
- **Who edits what in app.js.** Builder 1 owns the sim, schedule, development, retirement, AI free agency and auto-play code. Builder 3 owns trades, draft-pick values, contracts and the owner. Everyone else plugs in through slots, hooks and registries, and asks for a new slot rather than editing those regions.
- **F3 and C13 need real results** (champion, Finals opponent and score, MVP for 1990 to 2026). `data.json` has none. Write a small table for this project from reliable knowledge and check every row against a reliable source. Never take it from a zengm file.
- **H5 (offline).** A service worker must never cache Netlify's login-redirect pages (401), must respect the site's no-cache headers for `app.js` and the data files, and must never swap versions in the middle of a game.
- **H2 (Home Screen app).** Icons must be original: no NBA or team logos.
- **B8 (test runner with nothing installed)** matters less now that Node works. Keep it small: macOS's JavaScriptCore (`/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`) can run `app.js` and `data.json` headless with stubbed page globals. That is how the long-league measurements in `items.json` were taken.
- **Duplicates to build once:** R7 and F9 (unique names), R9 and F6 (pick values by owner), R8 and F10 (released players stay on the payroll, as an optional rule), R1 and B5 (minimum signings), P1 and R4 (retirement and aging), H1, F1 and H4 (export and backups), B7 and P10 (sim progress).

## Talking to Dustin

He is not technical and plays on his iPhone. Keep replies short and plain: lead with the one thing he needs to do or decide, one decision at a time, with click-by-click steps. He follows along from his phone.

## Files here

- `items.json`: all 84 items by id. Review items carry the original idea, the evidence and the skeptic's check. Claude-feature items carry the full proposals and both judges' notes (`must_fix`, costs).
- `assignments.md`: which builder owns which items.
- `groundwork.md`: the three groundwork specs.
