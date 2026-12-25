# Hardwood GM

Dustin's personal basketball GM game: run a franchise from any NBA season 1990–2026 with real players, rated from their real stats. Plain HTML/CSS/JS, no build step, no framework. Built over many sessions in Claude chat and published there as a private artifact (playable on his phone); this folder is the full source, moved here to keep developing in Claude Code.

## Hard rules

- **All code here is original.** Never copy Basketball GM (zengm) code, text, UI wording or assets into this project, even though the player data was originally sourced from its public real-player files. Reimplementing a feature idea with our own code is fine.
- Personal use only. Don't add analytics, accounts, or anything that sends data anywhere. The one exception, Dustin's call: the Claude features (game recaps, newsletter, scouting reports, agent, trade GM, assistant GM) send that feature's league facts to Claude through the site's own `/api/claude` function, and only when he taps for one.
- **Old saves must keep working.** Saves live in the browser (localStorage + IndexedDB). Any change to the save shape needs a step in `MIGRATIONS` (or `migrate()`) in app.js, and a test that loads a save from an older version (see Testing).
- Dustin mostly plays on his phone. Keep layouts working at 390px wide, tap targets big, and UI text in plain language (say what a setting does, not jargon).

## Files

- `index.html` – page shell and the base CSS.
- `app.js` – the game (~420 KB, one file, sections marked with `/* ---------- name ---------- */`): league setup, ratings, the possession-by-possession game engine (`makeGame`), coach mode, team strategy and player styles, schedule/playoffs, draft and lottery, free agency (30 days), re-signing, trades, finances, player development, awards, history, settings, UI views (`vHome`, `vRoster`, `vLeague`, `vMoves`, `vMore` (Office, seven pages), pop-up sheets in `vSheet`), the Menu and its search (`addNav`), actions (`act`), the extension points (`ACTS`, `SHEETS`, `slot`, `on`/`emit`, `MIGRATIONS`, `addHomeCard`, `addNav`), the `KEEP` store and season snapshot, the Claude client (`AIF`, `aiFetch`, `aiBox`), `migrate()`, and `window.HG` (test hooks).
- `archive.js` – the archive: everything the league keeps for good (every player who ever appeared, every season's tables, results, draft, transactions, notable games and kept box scores; KEEP kinds starting `ar-`) and `ARCH`, the one object pages read it through. Loaded right after `real-seasons.js`. Shapes, the read pattern and every `ARCH` call: `notes/stage-28-records-data.md`.
- `phone.js`, `office.js`, `history.js`, `ai-stories.js`, `ai-advisors.js` (and matching `.css`) – feature files, loaded after `app.js`; they plug in through the extension points and never reach into each other (`notes/stage-19-groundwork.md` lists every slot, event and rule). `real-seasons.js` – real champions, Finals and MVPs 1990–2026, written for this project. `boot.js` – loaded last: the page listeners, the `data.json` fetch, the first load, migrate and render.
- `pages.js`, `pages.css` – the shell (Stage 28b), loaded right after `app.js`: the page registry (`PAGES`, `addPage`; every screen has an address after `#`, so Back, the phone's back swipe and reload work), `go()`, the router (`PG_sync`, `PG_pop`), the drawer menu, the picker row and see-also line at the top of a page (`pickRow`, `seeAlso`), the table kit (`tbl`: sort, pages, search, sticky first column, tints), the link helpers (`plink`, `tlink`, `pglink`, `pname`) (League › Standings, first drawn here, moved to `pg-league.js` in Stage 31). Private names start `PG_` and `TB_`. Every function, with an example, and every rule of the router: `notes/stage-28-records-shell.md`.
- `pg-stats.js`, `pg-stats.css` – the Stats pages (Stage 29), loaded right after `archive.js`: Player stats (any season or whole careers, five views), Leaders, Team stats, Player ratings (any season), All-time leaders, Each season's leader, Records, Big games, League averages, Injuries, and the box score of any kept game (`spbox`). Private names start `SP_`. Every page, formula, minimum and callable function: `notes/stage-29-stats-pages.md`.
- `pg-players.js`, `pg-players.css` – the Players pages (Stage 30), loaded right after `archive.js`: the player's page for anyone who ever played (`SHEETS.player`: a top with the buttons that apply now, then five parts chosen by chips, kept in the address as `sec`: Overview, Stats, Ratings, Games, Moves), a box score of any kept game of another season (`ppbox`), All players, Hall of Fame, Watch list, Compare, the trade screen's team picker (`PP_tradeSync`, `PP_tradeHead`) and every free agent on the kit (`PP_faList`). Private names start `PP_`. Every page, where each number comes from, and what other files may call: `notes/stage-30-player-pages.md`.
- `pg-league.js`, `pg-league.css` – the League pages (Stage 31), loaded right after `pg-players.js`: Standings, Playoffs and Scores for any season (the day picker steps through the days that had games), Seasons (one row a season, and a page per season in cards that open: champion, standings, awards, All-Stars, leaders, your season, retirements and the Hall of Fame class, the draft, records, the stories), Awards, History (the ways into the league's past), Power rankings (`league/teams` is its old address), Transactions, Award history, Draft history, News, Head-to-head, League money; the season pop-up (`SHEETS.season`) draws the season page. Private names start `LP_`. Every page, where each number comes from, and what other files may call: `notes/stage-31-league-pages.md`.
- `pg-team.js`, `pg-team.css` – the Team pages (Stage 32), loaded right after `pg-players.js`: any team in any season, each with a team picker and (Roster, Games, Moves) a season picker: Roster (this season `vRoster` as before under a summary of the team; a past season from the archive), Games, History (season by season, with the franchise legends, playoff history and franchise story, slot `team-history`), Players (everyone who played for the franchise), Records (Stats › Records with the team fixed), Draft picks, Moves, Money; and the ranked numbers line on Home. `UI.viewTid` and `UI.teamS` say which team and season (`TP_sync` keeps the pickers in step). Private names start `TP_`. Every page, where each number comes from, and what other files may call: `notes/stage-32-team-pages.md`.
- `scouts.js`, `scouts.css` – the scouts of a league with hidden ratings (Stage 35), loaded right after `pg-team.js`: the Scouts part of a player's page, Players › Scouts, the Settings switch. Private names start `SC_`. The opinions are in app.js ("hidden ratings"): `notes/stage-35-hidden-ratings.md`.
- `sw.js`, `manifest.json`, `icons/`, `fonts/` – offline play and the Home Screen app. The service worker never caches a login page and never swaps versions in the middle of a visit (rules in `notes/stage-21-phone.md`); icons and fonts are original or openly licensed, no NBA or team logos.
- `data.json` – per-season rosters and ratings for 1990–2026 plus draft classes. Rebuilt by `tools/build_data.py` (source files are not in this folder; see the top of that script). Don't hand-edit.
- `hist.json` – real career stats for player pages.
- `NOTES.md` – the build log: one line per stage. Stages 19 on have their own file in `notes/` with the exact formulas, constants, save-shape changes and measurements. **Read the relevant stage file before changing the engine, ratings, development, free agency, finances, a Claude feature, the menu, the archive or the save shape**; add to it (or add a stage file and a line in NOTES.md) when you finish a change.
- `netlify/functions/claude/` – the one server function (see Claude features).
- `old/v20`, `old/v21` – two earlier published versions, used by the save-compatibility tests.
- `tests/` – headless-browser tests (Puppeteer), 173 in `tests/run-all.mjs`; shared helpers in `tests/lib.mjs`. `tests/jsc/` runs the engine with nothing installed on a Mac. `tests/stale/` holds three tests that no longer match the game; ignore them.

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
- The archive (`archive.js`): `node tests/rec-data-season.mjs`, `tests/rec-data-read.mjs`, `tests/rec-data-files.mjs`, and `tests/rec-data-old.mjs` and `tests/rec-data-edge.mjs` (saves from v20, v21 and from just before the archive; these two need the old versions served too: `npm run serve:all` instead of `npm start`).
- Full regression: `npm run test:all` (starts its own servers on `PORT`, `PORT+20` and `PORT+21`, and `phone-offline` uses `PORT+7`; `JOBS=4` runs four at a time, `ONLY=t5,t28` just those, `RETRY=1` runs a failure once more, `PORT=4400` other ports; every test also reads `PORT`). About 7 minutes with `JOBS=3`. A test that taps the Menu, or a link to another page, with real taps must wait 0.4 s after each (`notes/stage-26-navigation-and-verification.md`, `notes/stage-28-records-shell.md`). The Claude function on its own: `node tests/fn-claude.mjs` (no browser, no key).
- The shell (`pages.js`): `node tests/rec-shell-router.mjs` (addresses, Back, reload), `rec-shell-table.mjs` (the table kit, with timings), `rec-shell-pages.mjs` (Player stats, Standings, a page added with `addPage`), `rec-shell-links.mjs`, `rec-shell-bars.mjs`, `rec-shell-oldsave.mjs` (rebuilds the version before the shell from git history and serves it on `PORT+5`), and `rec-shell-recheck.mjs` (what the independent re-check fixed: auto-play and the browser history, divisions, the search box's keyboard, page turns, long names, double taps), and `rec-shell-lateback.mjs` (a pop-up opened while the browser is slow to answer the game's own step back stays open). In a test, go to any page with `window.HG.go("league/standings", { g: "all" })` or `location.hash = "#/league/standings?g=all"`; `tests/lib.mjs` has `menuGo`, `pickSet`, `tblSort` and `tblFind`.
- The Stats pages (`pg-stats.js`): `node tests/pg-stats-players.mjs` (Player stats and ratings), `pg-stats-leaders.mjs` (Leaders, Each season's leader, All-time leaders), `pg-stats-records.mjs` (Records, Big games, box scores), `pg-stats-teams.mjs` (Team stats, League averages, Injuries): each number recounted by another route; `pg-stats-edge.mjs` (every page in a new league, each phase, 320 px, no IndexedDB, a v20 save; needs the old versions served: `npm run serve:all`); `pg-stats-recheck.mjs` (what the independent re-check fixed: a team's playoff records, numbers that do not exist, past box scores, regulars of a past season, big games in time order, a double tap on Leaders).
- The Players pages (`pg-players.js`): `node tests/pg-players-page.mjs` (the player's page: parts, addresses, Back, every number recounted from the archive, a traded season, a retired player, no IndexedDB), `pg-players-pages.mjs` (All players, Hall of Fame, Watch list, Compare, the trade picker, every free agent), `pg-players-kit.mjs` (the two kit changes of Stage 30) and `pg-players-recheck.mjs` (what the independent re-check fixed: each player keeps his own playoffs and season choices, the game log's season arrows, real-life advanced rows, team sorting, the career line, Compare at 320 px, an older league's Hall of Fame). To open a player on a part in a test: `HG.UI.sheet = { k: "player", id, sec: "st" }; HG.render()`.
- The League pages (`pg-league.js`): `node tests/pg-league-seasons.mjs` (Seasons and a season's page, the season pop-up of before, History, Awards after a season), `pg-league-tables.mjs` (Standings, Playoffs, Scores and Power rankings of past seasons and this one), `pg-league-history.mjs` (Award history, Draft history, Transactions, News, Head-to-head against the team's results pop-up, League money): each number recounted another way; `pg-league-edge.mjs` (every page in a new league, the play-in, each offseason step, 320 px dark, no IndexedDB, a v20 save; needs the old versions served: `npm run serve:all`); `pg-league-recheck.mjs` (what the independent re-check fixed: Back from a season or an opponent returns to the list, the kit's `go(id, q, { push: true })`, bracket taps 44 px, headings said in words, blanks sort last).
- The Team pages (`pg-team.js`): `node tests/pg-team-kit.mjs` (the roster's address carries its pickers), `pg-team-roster.mjs` (this season's summary recounted, every roster tool as before, the first player row, a past season against the raw records and `p.h`, a traded player, season links, the address, the Team tab, Home's line), `pg-team-games.mjs` (every game against `G.sc` / `G.sched` and the raw results, box scores kept, the pop-ups), `pg-team-history.mjs` (History, Players, Records against raw records and `t.hist`), `pg-team-money.mjs` (Draft picks, Moves, Money against the pick list, raw drafts, moves, salaries and books), `pg-team-edge.mjs` (every page in a new league, each phase, 320 px, no IndexedDB, a v20 save; needs the old versions served: `npm run serve:all`), `pg-team-recheck.mjs` (what the independent re-check fixed: a story's team link after Back, an expansion team's first moves, the games choices of the season shown, playoff games by round, blanks last in a sort, labels that keep their words). In a test: `HG.go("team/games", { t: 5, s: 2031 })`, or `UI.viewTid` / `UI.teamS` and `HG.render()`.
- What the review of Stage 33 changed on the screens: `node tests/fx-screens-first.mjs` (the list or the controls before the advice cards), `fx-screens-prospects.mjs` (the draft class on the kit), `fx-screens-result.mjs` (the message after Play one day), `fx-screens-top.mjs` (where a table's first row sits, Find, Rows), `fx-screens-home.mjs`, `fx-screens-release.mjs`, `fx-screens-rating.mjs`, `fx-screens-small.mjs` (trade rows, the moving box, a trade as one row, lottery chances, pop-ups). In a test, a table's search box opens with a tap on `.tb-find` (typing into `.tb-q` from the page's own code works without it), and Release is on the player's Moves part (`sec: "mm"`).
- The league's own behaviour (Stage 33b): `node tests/fx-league-unsigned.mjs` (young unsigned players are not retired; a save from the version before, rebuilt from git and served on `PORT+4`), `fx-league-assists.mjs`, `fx-league-stars.mjs` (skills along the real curve, invented prospects, eight seasons), `fx-league-market.mjs` (swaps between computer teams), `fx-league-trends.mjs` (league trends and their setting; with a v21 save, so run it through `ONLY=fx-league-trends npm run test:all`), `fx-league-overtime.mjs`. For numbers over many seasons use a harness on `HG.on("gameBox")`, `"trade"`, `"drop"` and `"seasonEnd"` as described in `notes/stage-33-review-league.md`; one league swings a lot, so compare several runs.
- Trade values and the books (Stage 34): `node tests/tm-trades.mjs` (what veterans and prospects are worth, a one-for-one trading bot on Hard, young stars kept by computer teams) and `tm-money.mjs` (minimum payroll, luxury tax, building projects, saves without them).
- Hidden ratings (Stage 35): `node tests/hide-ratings.mjs`. **Run it after changing any screen**: it fails when a page shows a rating, or moves with the true ratings, in a league that hides them.
- Set `CHROME=/path/to/chrome` to use an installed Chrome instead of Puppeteer's.

Before calling a change done: run the tests that touch it, run a multi-season `test.mjs` if the engine, ratings or development changed (and `tests/office-age.mjs` if the aging table changed), and check the screens you changed at phone size. A new page is added with `addPage` (it gets its address, its chip and its Menu row from that one call) and its tables are drawn with `tbl`; a new sheet or feature needs a Menu row (`addNav`); `tests/fix-nav-menu.mjs` fails without one.

## Publishing

The game is hosted on Netlify at https://hardwoodgm-ug2o.netlify.app, linked to this repo: every push to `main` deploys
it (`netlify.toml`: the folder as is, no build step), and every pull request gets its own deploy preview address.
The site is private to Dustin's Netlify team, so it asks for a Netlify login. Saves stay in the browser per site, so leagues from the older Claude-artifact version (slug
`9e5b01fe-9189-4488-8d97-3f7ce24ec211`) move over with Export and Import a league file.

## Claude features

All go through one Netlify function, `netlify/functions/claude/claude.mjs`, served at `/api/claude`. It uses the
official SDK (`@anthropic-ai/sdk`) with `claude-opus-5-5`: adaptive thinking (never disabled, no `budget_tokens`, no
`temperature`; the one exception is `radiofast`, the late radio call, on the smaller model with thinking off), an
explicit `output_config.effort` per kind, a generous `max_tokens` (length is set in the prompt),
server-side fallbacks (`fallbacks: "default"`), and `stop_reason` checked before the text is trusted. The key is
`ANTHROPIC_API_KEY` in Netlify's environment, never in the repo. Calls need a signed-in Netlify user (`context.user`,
else 401) and the site's origin; `CLAUDE_DAILY_USD` (default 5) caps the day's spending, kept in Netlify Blobs (store
`claude-spend`, memory if Blobs is down), and refuses with 429 once reached. Environment changes need a redeploy.
The daily cap is the game's own guard; a monthly spend limit set in the Anthropic Console is the backstop.

Each kind has its own file in `netlify/functions/claude/kinds/` (prompt, facts formatter, settings) and one line in
`kinds/index.mjs`; shared cleaning, prompt rules, defaults and prices are in `claude/lib.mjs`. Prose kinds stream
newline-delimited JSON (`{"t":"text","x":…}`, then `{"t":"done","stop":…}` or `{"t":"error",…}`); a kind with a JSON
schema answers once with `{stop, data}`, which the game checks. There are 38 kinds: `kinds/index.mjs` is the list,
and `notes/stage-19-groundwork.md` has each one's settings. The originals are `recap`, `news`, `scout`, `agent`, `trade`
and `ask`; the story features (`notes/stage-24-claude-stories.md`) and the advisors
(`notes/stage-25-claude-advisors.md`) added the rest. Free text from the player goes to only three kinds, each cut to a
fixed length on the server: `ask` (300 characters), `counter` (200) and `offerwords` (200).

In app.js: `AIF[kind](key)` builds the facts, `aiFetch(key)` calls and streams the reply into its own box without a
full render, and `aiBox(key, …)` draws the button, waiting, writing, the reply (with `slot("ai-actions", key, r)` under
it) or a plain line for cut short, declined, budget used up, signed out (Reload), offline. Replies live in memory
(`AI`), never in the save. The prompts tell Claude the game decides prices and trade verdicts and that names shared
with real players get no real-life facts: keep that if you change them. Tests: `node tests/fn-claude.mjs` (the
function in Node against a local stand-in for the API), `node tests/t29.mjs` (recaps and every reply state) and
`node tests/t30.mjs` (the first six kinds) and the `stories-*` and `advisors-*` tests, all with no key. How to add a
kind: `notes/stage-19-groundwork.md`.

Rules every Claude feature keeps: it runs only on a tap; it sends only that feature's league facts; the game decides
every price, verdict and result, and checks any suggestion with its own rules before showing it; no real-life facts
unless the game supplies them.

## Where things stand

Recent work (newest first): the archive, so nothing the league does is deleted any more (Stage 28a,
`notes/stage-28-records-data.md`; the pages that show it come in the stages after); hot nights, so 60- and 70-point
games happen at a real rate (Stage 27, `notes/stage-27-hot-nights.md`); the "all ideas" build, Stages 19–26: 84 reviewed items (engine realism, phone and saving,
front office, history, Claude stories and advisors) plus a Menu with search and Office as pages; Claude features and
Netlify hosting (17–18); team strategy and player tendencies (16); development moved to after the offseason (15).
Known and left as is (details at the end of `notes/stage-26-navigation-and-verification.md`): a 70-win team in about 9%
of seasons against about 5% in real life; the top 100 players about a point strong; real seasons before 1990 are
named by the team's 1990 name.

Stage 28b (`notes/stage-28-records-shell.md`): the shell. One drawer menu lists every page under Home, Team, League,
Players, Stats and Office (features are found by typing); the bottom bar is the first five and Office sits in the top
bar; every page has an address, so Back and the back swipe work and a reload stays put; pages are registered with
`addPage` and their tables drawn with `tbl`. Stages 29 to 32 build the history and stats pages on it.

Stage 29 (`notes/stage-29-stats-pages.md`): the Stats pages, every number for any season and for all time, read from the
archive: Player stats (seasons, whole careers, best games), Leaders, Team stats (moved from League › Teams), ratings of
any season, All-time leaders (in this league, or whole careers with real seasons), Each season's leader, Records
(single game, season, career, teams; League › History links to it), Big games, League averages, Injuries.

Stage 31 (`notes/stage-31-league-pages.md`): the League pages, every season kept and shown: standings, playoffs and
scores of any season, a page per season (cards that open) and the list of every season, award history, draft history
with what became of each pick, transactions, news of any season, head-to-head, power rankings and every team's
payroll. League's chip row is the eight used most; the rest are in the drawer and on see-also lines.

Stage 32 (`notes/stage-32-team-pages.md`): the Team pages, any team in any season: Roster (with a summary of the team;
a past season's roster from the archive), Games, History (franchise legends, playoff history and the franchise story
moved here from the roster), Players, Records, Draft picks, Moves, Money, and one ranked line on Home.

Stage 33a (`notes/stage-33-review-screens.md`): what a fresh-eyes review found on the screens. A screen's list or
controls come first and the advice cards under them (one row at the top jumps there); the draft class is a kit table;
Play one day says how your game went and opens its box score; tables start about 100 px higher (Find in the first
heading, Rows and see-also under the table); Home is shorter; the team rating leads with full strength and says what
injuries do to it. A new card in the slots `fa-top`, `draft-top`, `trade-top` or `offsteps` is drawn under the list:
add its words to `LOW_NAMES` in app.js.

Stage 33b (`notes/stage-33-review-league.md`): a league that moves. Young unsigned players are no longer written down
as retired (they stay free agents or leave unsigned); assists go to the lead creators; a player's skills follow the
real players' curve as his overall changes, and invented prospects and an invented league's first rosters take real
players' skills, so stars, 25-point scorers and triple-doubles last past the real rosters; computer teams swap players with each other about twenty times
a season (`aiMarket`; the buyer and seller deals of before are unchanged); after real history the league's pace,
threes and scoring wander a few percent over ten years (`G.era`, setting "League trends"); about 6% of games reach
overtime. Knobs for a harness: `POOL`, `PASS`, `SKC`, `GEN`, `MKT`, `ERA`, `CARE.close`. The notes end with an
independent re-check: twenty-season numbers, what it fixed, and what is still open.

Stage 34 (`notes/stage-34-trades-money.md`): trades and money that matter. A player's trade value is the play to expect
from him over nine seasons (`playVal`, `TVAL`), measured from how this game's players really age; computer teams keep
their coming stars; pick values follow; Hard asks 30% more. The books: a minimum payroll (`FLOOR`), a smaller TV share,
dearer staff, and building projects paid from cash (`PROJ`, `G.fin.up`). If the aging table (`AGE`) changes, measure
again and refit `valStep` and `valStay`.

Stage 35 (`notes/stage-35-hidden-ratings.md`): Hide the ratings, a choice for a new league (`G.hr`; missing means shown). Screens draw inside `look("u", …)`, which swaps in your scouts' opinions; prices and computer teams use `ovrM`/`potM`; games use the truth. A screen that writes a rating uses `ovrTag`, `ovrIn`, `say` or `hrCol`, which give the number or the word.
