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
