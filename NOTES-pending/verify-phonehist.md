# Verify fixes: phone screens, the Mac test runner, history pages

Findings from the independent verifiers on `claude/all-ideas-tfnb1v` @ 0f78ea1, fixed in the worktree
`/home/user/wt/fix-phonehist` (branch `fix/phonehist`). One entry per finding: cause, fix, test, commit, numbers.

## phonehist-1 (P10): the offer stop's button left him at the top of Home

- Cause: `ACTS.phsimend` with `k = "home"` only set the tab. Home draws Trade offers after the team card, the Home
  cards, Last games and Team leaders: measured at y = 1,177 px on a 390x844 page (scrollY 0), so the offer was not
  on the first screen.
- Fix (phone.js): the stop keeps the offer itself (`S.why.o`). The button is now "Review the offer" and opens that
  offer on the trade screen, exactly as Home's Review button does (`act("offer", { i })`: the deal loaded, the offer
  taken off Home's list). If the offer is somehow gone by then, Home with "That offer is no longer on the table."
- Test: `tests/phone-sims.mjs` taps the button with a real touch tap (`page.tap`) and checks the trade screen holds
  that exact deal (team, players, picks), the offer left Home's list, and the sticky trade bar ("You send … · you get
  Stephen Curry … Make this trade") is inside the 390x844 screen. Also checked with an AI-made offer in a 2024
  league (probe): Moves > Trade, the bar on the first screen.

## phonehist-2 (B8): run.sh said "all passed" when one old-save check failed

- Cause: `run()` counted a failure only when the output had no `ERRORS []` line at all. `run oldsaves` ran both old
  versions as one check, and a failing make step also printed its own `ERRORS []` (tail -3), so any passing line hid a
  failure. Reproduced in a copy of the project with v20's make step making no save: `ERRORS ["old/v20 made no save"]`,
  then "all passed", exit 0.
- Fix (tests/jsc/run.sh): a check passes only with an `ERRORS []` line and no other ERRORS line; each old version is
  its own check (`oldsave v`); the make step's own lines are shown as "the make step said: …".
- Test: `tests/phone-jsc.mjs` now also runs run.sh in a temporary copy of the project (tests/jsc copied, the rest
  linked) with a stand-in old.js that makes no save for v20, then for v21: both must end "1 failed", exit 1. On the old
  run.sh both ended "all passed", exit 0. About 2.5 s each.

## phonehist-3 (B8): home and road balance was printed, never checked

- Cause: seasons.js printed " (uneven)" but never called `JSC_fail`.
- Fix (tests/jsc/seasons.js): every team's home and road games are counted; a team whose two counts differ by more
  than one fails the check (with B1 that holds for every games setting: 0 for an even number, 1 for an odd one), naming
  up to four teams ("BOS 53-29, …").
- Test: `tests/phone-jsc.mjs` runs `run.sh seasons n=1` with `homeAway` turned off (the schedule before B1): it must
  fail with "home and road games differ by more than one for N teams". Measured: 29 to 53 home games, 28 teams off,
  "1 failed", exit 1; the old seasons.js passed it. With B1: 41 to 41 (2016 and 1990 starts).

## phonehist-4 (P3): a long sim message went after 3.2 s

- Cause: `toast()` (app.js) cleared every message after 3,200 ms, whatever its length: the 22-word end-of-season
  summary with an injury got about 430 words a minute.
- Fix: `toastMs(t)` (app.js, next to `toast()`, the only change there): 1.2 s plus 0.3 s a word, at least 3.2 s, at
  most 10 s (about 200 words a minute after a moment to notice it). A 7-word message stays 3.3 s, the 22-word summary
  7.8 s, anything over 29 words 10 s. phone.css: `.toast { pointer-events: none }`, so a message that stays longer
  never blocks a tap on what is under it (it has nothing to tap).
- Test: `tests/phone-sims.mjs`: the 22-word summary is on screen at 3.6 s and 7 s and gone at 8.6 s; "Saved." is gone
  at 3.5 s; the message's pointer-events is none. On the old code the 7 s check fails (gone at 3.2 s).

## phonehist-5 (F3): the season under way read "Did not play in this league"

- Cause: `HI_realPlayer` (history.js) drew the season in progress as "here, so far" only once he had played
  (`p.s[0] > 0`, on a team). Before that, the season under way had no line here and fell to the past-season gap text,
  so on opening day every player read "Did not play in this league", and so did a healthy bench player with no games
  yet, even on your own roster. Reproduced: 2016 GSW league after one auto-played season, 2016-17 day 0, Stephen Curry:
  "2016–17 here | Did not play in this league" above his real 2016-17 line.
- Fix: while the season is under way (regular season or playoffs, up to 2026) and he has no line for it yet, a player
  on a team or a free agent gets "here, so far" with "No games yet this season", or "Free agent now, after N games this
  season" when he was let go after playing. Past seasons keep "Did not play in this league".
- Test: `tests/history-real.mjs`, opening day of 1998-99 in the 1998 Bulls league: the best player with a 1997-98 line
  here and a real 1998-99 line reads "1998–99 here, so far No games yet this season" and no "Did not play in this
  league"; the same page drawn for him as a free agent with 12 games reads "Free agent now, after 12 games this season".
  Both fail on the old history.js.

## phonehist-6 (F3, older): the career table's real seasons showed hist.json's franchise codes

- Cause: the player sheet's season table (app.js) prints `realRows` rows with `x[1]` as is. hist.json names each real
  team by its franchise's code today, so a 2005 league showed Jason Kidd's 2001-04 seasons as "BKN" and Gary Payton's
  1990-2003 seasons as "OKC", while the new Real life table on the same sheet (history.js `HI_realAb`) said NJ / SEA.
- Fix: the mapping moved to one shared helper in app.js, next to `realRows`: `REAL_FR`, `realFr(code)` (franchise id)
  and `realAb(S, code)` (the abbreviation that season, from data.json's season table). Seasons before 1990 (data.json's
  first) use the 1990 table, so a 1990 league's 1980s Sonics read SEA too (teams that moved before 1990, the Kings,
  Clippers and Jazz, read their 1990 names, as their codes already did). The career table's real rows call `realAb`;
  history.js's real-life table calls `realAb` and `HI_realGp` calls `realFr` (`HI_realAb` and `HI_HFR` are gone).
  Checked over hist.json: every row 1990-2026 maps to a team that season; every pre-1990 code maps to a 1990 team.
- Test: `tests/history-real.mjs`: Gary Payton's career table in the 1998 league (1990-91 to 1996-97 all SEA); a 2005
  league, Jason Kidd: 2001-02 to 2003-04 NJ, 1996-97 PHO, no BKN; a 1990 league, Xavier McDaniel: 1985-86 to 1988-89
  SEA. On the old code the same pages read BKN and OKC (probe: "2003–04 BKN | 2002–03 BKN | 2001–02 BKN", Payton
  "2002–03 OKC … 1990–91 OKC").
- Not changed (not this group's code): ai-stories.js's career-story facts send real rows' `x[1]` to Claude as the team
  (C12, `t: x[1]` in the career facts), so a story could still name "OKC" for Payton's Sonics years. One call,
  `realAb(x[0], x[1])`, would fix it.

## phonehist-7 (P2): "N other players retired." with nobody listed

- Cause: `HI_review` wrote "other" whatever was listed above; only "And " depended on the list.
- Fix (history.js): "N players retired." when nobody is listed, "And N other players retired." otherwise.
- Test: `tests/history-review.mjs` changes the review's retirements in memory (nobody notable, then one) and puts them
  back: "43 players retired." with no rows, then one row and "And 42 other players retired.". The old code read "44
  other players retired." with no rows.

## phonehist-8 (P2): an old save's review showed a moved champion as a bare abbreviation

- Cause: for seasons from before season snapshots (old saves), `HI_review` looked the champion up with
  `G.teams.find((t) => t.ab === H.champ)`. A team that has moved since (SEA → OKC after 2007-08) wears another
  abbreviation now, so nothing matched and the card read "SEA" with no badge and no name.
- Fix (history.js): `HI_champOf(S, x, ab)`: the snapshot's champion, else the team that wore that abbreviation that
  season (`HI_tidOf`, which knows the real franchise of an abbreviation in a season and what this league recorded).
  Name and badge colours are the real team's that season when data.json has it and the abbreviation matches (Seattle
  SuperSonics, an SEA badge in Sonics colours), else the team's own. Also applies to the snapshot path: its badge now
  shows the abbreviation and colours of that season (it used the team's badge of today, e.g. OKC under "Seattle
  SuperSonics").
- Test: `tests/history-review.mjs`: old/v20 (PORT+20) makes a 2008 Seattle league, makes Seattle strong and
  auto-plays 2007-08 (Seattle champion, then OKC for 2008-09); the save loads here and the 2007-08 review (no
  snapshot) reads "Champions Seattle SuperSonics" with an SEA badge. The old code: "Champions SEA", no badge.
- No save-shape change.

## phonehist-9 (F3 with C13): the season sheet showed the real Finals twice

- Cause: two features draw the same real result on League > History > a season: F3's "In real life" block (history.js
  `HI_realHtml`: "the Miami Heat beat the San Antonio Spurs 4–3", MVP, Finals MVP) and, a few sections down, C13's
  "What really happened" (ai-stories.js), whose first line "The season" is "Real: Miami Heat beat San Antonio Spurs
  4-3. MVP LeBron James, Finals MVP LeBron James." next to "Here: …" for this league.
- Fix (history.js only): on the season sheet, F3's block steps aside while C13's lines are on the sheet
  (`HI_c13Lines(S)`: hist.json loaded and `STORIES.stRealItems(S)` gives lines; their first line is always "The season").
  While those lines are still loading, or if they cannot be drawn, F3's block shows. The season review (P2) keeps F3's
  block (it has no C13 lines). So the real result shows once, and with it one dash style.
- Why not in `stRealItems` (where the merge plan pointed): the season line is C13's comparison (real next to this
  league's), its card always prints "Real:", the same items go to Claude as facts and into kept scrapbook pieces, and
  tests/stories-real.mjs checks its exact text. Trimming its real side would still repeat the champion, and dropping
  the line would take this league's result out of Claude's facts. ai-stories.js is unchanged.
- Not changed: C13's lines write series scores with a hyphen ("4-3", both sides; the stories' facts use hyphens
  throughout), and the player page's F3 chip keeps the label "What really happened" (a different screen).
- Test: `tests/history-real.mjs`: the 1998 Bulls league's 1997-98 season sheet, once C13's lines are on it, names
  "Chicago Bulls beat Utah Jazz" once, in What really happened, with no "In real life"; with hist.json not loaded yet
  (HIST set aside for a moment) the In real life block shows, once. The old code: twice. `tests/history-review.mjs`:
  the 2015-16 season sheet shows the real season once and the review button. stories-real still passes.

## For the merge

- app.js lines touched (outside phone/history code): `toast()` plus the new `toastMs` line above it (duration only);
  `realRows`'s neighbourhood: new `REAL_FR`, `realFr`, `realAb` (shared real-team helpers) right after `realRows`; the
  player sheet's season table: the real rows' team cell is `esc(realAb(x[0], x[1]))` (was `esc(x[1])`). Nothing else in
  app.js; no change to `migrate()`, `MIGRATIONS`, index.html, run-all's LIST, kinds/index.mjs or fn-claude.mjs.
- Names gone from history.js: `HI_realAb`, `HI_HFR` (use `realAb`, `realFr`). No other file used them.
- ai-stories.js: unchanged. Follow-up for its owner: the career-story facts (C12) still send real rows' `x[1]` as the
  team (franchise codes such as "OKC" for the 1990s Sonics); `realAb(x[0], x[1])` there would match the screens.
- No save-shape change, no new saved values, no migration needed.

## Checks run (after the last code commit, a85ed6c)

- Full regression: `PORT=3800 JOBS=2 RETRY=1 node tests/run-all.mjs`: 97 of 97 passed in 6.8 min. office-teams failed
  once ("offers come from teams that value the player highly (average rank of 29)", not this group's code) and passed on
  the retry and twice more when run alone.
- Old saves: `ONLY=mig,t26,t27`: 3 of 3 passed; `node tests/mig.mjs 3821` (v21 saves): ERRORS [].
- `sh tests/jsc/run.sh` (Node stand-in for jsc): all passed, 41 to 41 home games; `run.sh old` with each old version's
  make step broken: "1 failed", exit 1.
- 390x844 screenshots looked at: the stop-for-news sheet with Review the offer, the trade screen it opens (deal on the
  first screen), a 22-word message at 5 s, Curry's real-life table on opening day, Jason Kidd's career table (NJ), an
  old save's 2007-08 review (Seattle SuperSonics, SEA badge), the review's "3 players retired.", the 2012-13 season sheet
  with the real Finals once.
- Not verified: jsc itself (no Mac here; run.sh ran with its Node stand-in), a real iPhone.

## Re-check (a second pair of eyes, after 93d4110)

Each finding's repro was run again against the fixed game, the diff read, and the new checks run against the code
before the fixes (a copy of the project with the old app.js, history.js, ai-stories.js, phone.js, phone.css, and with
the old tests/jsc/run.sh and seasons.js).

- phonehist-1 (P10): fixed. A natural AI offer in a 2024 league (iPhone UA, Home Screen tip showing): a real touch tap,
  and a double tap, on Review the offer open that exact deal on Moves > Trade with the trade bar at y = 700-789 of 844;
  the offer leaves Home's list once. The fallback ("That offer is no longer on the table.", Home, top of the page) had
  no test: `phone-sims` now taps the same stop again after its offer was taken (4598810). Old code: the new checks fail
  ("See the offer on Home", then no `why.o`).
- phonehist-2 (B8): fixed. The new phone-jsc cases fail on the old run.sh ("all passed", exit 0) and pass now ("1
  failed", exit 1). One more hole, closed in 23a4f93: the make step's own output was read only when it made no save, so
  an old version that made its save with errors on the way passed. It now fails ("old/v20 made its save with errors",
  with the make step's ERRORS line shown); phone-jsc checks it (the fixer's run.sh: "all passed", exit 0). run() prints
  with printf (dash's echo, /bin/sh here, reads backslashes as escapes). Also run under `bash --posix` (the Mac's sh):
  all passed.
- phonehist-3 (B8): fixed. `run.sh seasons`: 41 to 41 from 1990 (two seasons), 2016 and 2026 starts; with `homeAway`
  off, 29 to 53 and "1 failed" (the old seasons.js passed it).
- phonehist-4 (P3): fixed, plus one more change (d9acb43). The message stayed long enough but, centred at left: 50%,
  wrapped at half the screen: the 22-word summary in six lines, 195 x 138 px, over the middle of the screen for 7.8 s.
  phone.css gives it `width: max-content` (the existing `max-width: 92%` holds it inside the screen): three lines, 359 x
  79 px, 16 px each side; "Saved." stays 77 px wide. `phone-sims` checks the width (fails on the fixer's phone.css:
  195 px). Light and dark, Home and the trade screen (where it sits above the trade bar) looked at.
- phonehist-5 (F3): fixed. Curry on 2016-17 opening day: "2016–17 here, so far | No games yet this season" above his real
  line; a player on a team with no games all season (during the playoffs) and a free agent with none read the same;
  past seasons keep "Did not play in this league". Old code: the history-real checks fail.
- phonehist-6 (F3): fixed. Career tables: a 2005 league, Kidd NJ 2001-04 and PHO, Payton SEA 1990-91 to 2002-03, Gasol
  MEM; a 1990 league, McDaniel and Ellis SEA in the 1980s; a 2026 league, Durant SEA 2007-08 and OKC after, Paul NOL and
  SA (data.json's own abbreviations for the Hornets/Pelicans and the Spurs, as on every other screen). Old code: the
  career-table checks cannot pass (`esc(x[1])`); history-real stops at the first `realAb` call.
- phonehist-7 (P2): fixed. A fresh invented-player league's review: "10 players retired." Old code: "45 other players
  retired." in history-review.
- phonehist-8 (P2): fixed. Saves from old/v20, old/v21 and main (114f30a, no snapshots): Seattle wins 2007-08, moves to
  OKC; the review reads "Champions Seattle SuperSonics" with a green SEA badge, light and dark. A 1990 league's review
  shows its own champion and the real Pistons-Blazers Finals.
- phonehist-9 (F3 + C13): fixed (in history.js, which is fine: it removes the duplicate without touching ai-stories.js,
  and the real result shows in every state: F3's block while hist.json or the season snapshot is still being read, C13's
  line once it is drawn). Right after a page load the F3 block shows for about 20 ms, until the season snapshot is read,
  then gives way: measured 1998 and 1999 sheets, 16-25 ms. `stRealItems` costs about 1 ms a call, now twice a draw of
  that sheet. A 1990 league's and the main save's sheets name the real Finals once.
  The fixer's two new checks were flaky (0d3233a): they counted the real matchup anywhere on the sheet, and when this
  league's own Finals repeat the real ones (the Bulls over the Jazz: 2 leagues in 21, then 2 in 49), C13's "Here:"
  line names it too. The first full regression after the fix failed history-real twice that way (and history-review
  once, passed on retry). They count it without the "Here:" lines now: 1 in those repeat leagues, still 2 on the code
  before the fix.
- history-playoffs (F8, not a finding; it failed once in a group run and once in six runs alone): season two's opponent
  could be the playoff rival the test gives 2014 and 2015 meetings ("the fourth year running" instead of "second"), and
  +8 overall did not always get a team whose stars had left in the offseason into the playoffs (28-54, 1 run in 12). The
  test clears earlier meetings with that opponent and raises ratings by 20 (0d3233a); ten runs in a row passed.
- No check was weakened: the season-sheet checks that used to look for "In real life" now count the real Finals (once)
  and still check F3's block word for word in the state where it shows; history-review still checks the review's "In
  real life" block.
- Seen in passing, not this group's code (for the merge): in a save from before season snapshots, C13's "The season"
  line names this league's champion by today's name ("Here: Oklahoma City Thunder beat Boston Celtics" for Seattle's
  2007-08 title; stRealItems uses `stFull(c.tid)`), while the review now says Seattle SuperSonics. C10's compare facts
  (ai-advisors.js `AD_cmpP`, `realRows(p).slice(-5)`) send hist.json's franchise codes as the team, like C12's career
  facts; `realAb(x[0], x[1])` fixes both.

### Re-check: commits, checks, what the merge must watch

- Commits: 23a4f93 (run.sh: a save made with errors fails; printf), 4598810 (phone-sims: the gone offer), d9acb43 (the
  message uses the screen's width), 0d3233a (history-real, history-review and history-playoffs: no failure when a
  league repeats real life), and these notes.
- Full regression (`PORT=3800 JOBS=2 RETRY=1`): 97 of 97 passed in 7.3 min, none on a retry (the run before 0d3233a:
  history-real failed twice, history-review once, as above). Old saves `ONLY=mig,t26,t27`: 3 of 3;
  `node tests/mig.mjs 3821` (v21): ERRORS []. `sh tests/jsc/run.sh`: all passed (also seasons from 1990 and 2026, and
  `run.sh old` under `bash --posix`).
- 390x844 screenshots looked at (light and dark): the stop sheet and the trade screen Review the offer opens, the gone
  offer's line on Home, the 22-word message on Home and over the trade bar, Curry's opening-day table, Chris Paul's
  career table in a 2026 league, the 2007-08 review from v21 and main saves (Seattle SuperSonics, SEA badge), the main
  save's season sheet, a 1990 league's review, an invented league's "10 players retired.".
- Shared lines for the merge (unchanged by the re-check): app.js `toastMs` + `toast()`; `REAL_FR`, `realFr`, `realAb`
  after `realRows`; the career table's real team cell `esc(realAb(x[0], x[1]))`. history.js reads
  `window.STORIES.stRealItems` (ai-stories.js) to know whether C13's lines are on the season sheet: if that name or its
  "null / undefined / object" answers change, the real Finals shows twice again (never zero: it is in a try/catch and
  falls back to showing F3's block). fix-engine also edits vSheet in app.js, 30 lines below the career-table line: no
  overlap. fix-aiplumb's ai-stories.js hunk at `stCareerFacts` sits next to C12's `t: x[1]` (the place for
  `realAb(x[0], x[1])`).
