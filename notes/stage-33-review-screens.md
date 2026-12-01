## Stage 33a: what a fresh-eyes review found, the screens (the main thing first, clearer feedback)

A review walked every screen at 390 x 844 as a new player would, played a season and auto-played ten. This file is
the record of its Group A (screens; no engine number changed, `teamRating` unchanged). Group B (the league itself:
retirements, computer teams' trades, assists, generated players, drift) was built at the same time on another branch
and has its own notes.
Branch `fx/screens`, cut from the tag `fx-base`; one commit an item, each with a test `tests/fx-screens-*.mjs` that
fails on the code before.

All positions below are px from the top of the page at 390 x 844 (the bottom bar covers the last 54), measured by one
script on the code before and after (a 2026 Lakers league); "screens" is page height / 844.

### A1. The main thing first (`5642e05`)

Advice cards and long explanations sat above the list or the controls of a screen. They are now drawn under it.

- **`offSteps()`** (app.js) draws the steps and what to do now only. What features add through the slot `offsteps`
  (the season-in-review chip, history.js; Plan my summer, ai-advisors.js) is drawn by **`offExtras()`**, a section of
  class `off-extras`, at the bottom of Draft, Re-sign and Free agents.
- **`lowHelp(html, where)`** returns `[row, cards]`: the cards wrapped in `<div id="lowhelp" class="lowhelp">`, and one
  44 px row (`button.lowjump`, action `lowjump`: scrolls `#lowhelp` into view; `scroll-margin-top: 150px`) that names
  them: "Under the list: summer plan, shopping list and season in review". The names come from `LOW_NAMES`, a list of
  `[pattern in the cards' HTML, words]`; add a line there when a new card lands in one of these slots.
- Where each slot is drawn now (vMoves, draftView, tradeView):
  - Free agents: steps, the row, heading and the three figures, (the roster warning), the list, then the rules note
    and Your cap and contracts, then `fa-top` (over-the-cap note, Make me a shopping list), then `offExtras()`.
  - Draft: steps, the row, the clock and its three buttons, the prospects, `draft-top` (Trade a pick, Build my draft
    board), the picks board, the lottery, `draft-bottom`, `offExtras()`. `draftView(jump, low)` takes the row and the
    wrapped `draft-top`.
  - Scouting (in season): the class, then `draft-top` and `draft-bottom`.
  - Re-sign: steps, the row, the players, `offExtras()`.
  - Trade: head, verdict, buttons, the row, the two lists, then the tool row (`trade-top`: Who's selling, Find me a
    trade; they open in place), `trade-bottom`. With trading shut the tool row stays on top (nothing is under it).
  - Live game: the radio call before it is asked for is one row (a 44 px button and one short line, "Claude calls the
    finish from this game's plays, as they come up."; CSS in ai-stories.css). The long explanation went.
- Nothing was removed; every Claude button keeps its line saying what it sends and sends what it sent.

| | before | after |
|---|---|---|
| Free agents, day 0: heading row of the list | 1145 | 550 to 583 (the first free agent is on the first screen) |
| Draft: the clock / Next pick / Finish | 744 / 922 / 976 | 280 / 457 / 511 |
| Scouting: first prospect | 595 | 345 to 397 |
| Trade: first tick box | 474 | 454 |
| Live game: first play | 333 | 273 |

Test: `tests/fx-screens-first.mjs`. A test that taps a row of Who's selling with a real tap must scroll it clear of
the trade's bar first (`tests/office-teams.mjs` does).

### A2. The draft class on the table kit (`cb94421`)

`prospectTable(l, ps)` (app.js) hands over to **`PP_prospects(l, ps)`** (pg-players.js): a kit table `pp-pr-draft` /
`pp-pr-scout`, ten a page (25, 50, all), Find a prospect, columns Prospect, Rank (dir 1), Ovr, Pot, Age (dir 1:
youngest first). The Show chips (positions, `lpos` with `data-l`) stay; the Sort chips went (the headings sort, as on
Free agents). Each row reads as before; a tap opens the prospect.

Draft page 8.92 -> 4.26 screens; Scouting 6.38 -> 1.68. Test: `tests/fx-screens-prospects.mjs`; `tests/t24.mjs` taps
the headings now.

### A3. The result of your game after Play one day (`b0004c5`)

- **`toast(text, tap)`** (app.js): with `tap = { a, ...data, go }` the message is a button (`button.toast.toast-tap`,
  action `toastgo`, which runs `act(tap.a, tap)`), stays 3 s longer, and shows `go` as its hint. Lines split at `\n`:
  the first is bold. `toastHtml()` draws it.
- **`lastGameSay()`** -> `[text, tap]` for the last game in `G.log`: "Won 97–94 at Los Angeles" (home: "against the
  Clippers"; "in overtime" / "in 2 overtimes"), the top scorer of your box and his points; the tap opens that box score.
- phone.js `PH_simEnd`: a stretch with exactly one game of your own (and not the one that ended the regular season)
  says that; `PH_simTail(S)` adds "Stopped." and who got hurt. Two games or more keep "3–1 over the last 4 games."
- `playDays()`'s own message (the quiet = false path, not used by the Play pop-up) is unchanged.

Test: `tests/fx-screens-result.mjs`.

### A4. Tables start higher (`7246ffc`)

Above a table's first row there were: top bar 71, chips 59, name and pickers 98, see-also 44, search and Rows 46,
headings 45. Changed in pages.js / pages.css:

- `PG_frame` draws `pickRow(pg, P, bare)` then the page then **`seeAlso(pg, P)`**: the see-also line is under the
  page. `pickRow(page, P)` called by a page itself still includes it.
- `bare === "dup"`: the page's name gets class `pg-dup` (out of sight, still read out) when the pressed chip above has
  the same words. A name that says more than its chip (Power rankings / Rankings) stays.
- **Find**: the search box (`.tb-bar`) is shut (`.shut`) until the Find button in the table's first heading
  (`button.tb-find`, action `tbfind`; its word is drawn by CSS so a heading's text stays the column's name) is tapped;
  it then opens above the table and takes the keyboard. `TB_open(cfg, st)`: open with `cfg.findOpen`, after a tap
  (`st.open`), or while it holds words (`st.q`). A second tap shuts it and clears the words. A table of ten rows or
  fewer has no Find. `findOpen: true` on All players.
- **Rows** on a page is under the table, on the line of the count (`.tb-cnt` in `.tb-foot`).
- Pickers: `.pk-v` side padding 13 -> 9, row gap 8 -> 6, so three fit on one line at 390.
- A short last page guessed a row's height as 45 px before it was measured (rows are 44): the page buttons could move
  by 9 px and swallow the next tap. Now 44.

First row, before -> after (27 pages with a kit table): Player stats, Ratings, Injuries, Big games 395 -> 295;
Leaders 350 -> 250; Team stats 393 -> 243; Records 311 -> 211; All-time 478 -> 378; Each season's leader 530 -> 430;
League averages 319 -> 221; Standings 381 -> 281; Seasons 369 -> 269; Rankings and Teams 341 -> 243; News 409 -> 309;
League money 458 -> 360; Team games 437 -> 339, history 458 -> 360, players 395 -> 243, records 311 -> 211; Free
agents (in season) 722 -> 400; Scouting 652 -> 390. **Only 48 px** on four: All players 343 -> 295 (its search box
stays open on purpose), Head-to-head 387 -> 339 and Team picks 329 -> 281 (their names say more than their chips and
their tables have no search), Team money 454 -> 406 (a summary sits above its table). Every tap target in the head,
the kit and the foot is 44 px or more (measured on every page).

Test: `tests/fx-screens-top.mjs`; `rec-shell-table` and `rec-shell-recheck` tap Find before typing.

### A5. A shorter Home (`d95f873`)

- `homeLeagues()`: one 44 px row to Office > Leagues instead of the Leagues box (183 px). The storage warning
  (`roomLine`) and the auto-play line (slot `leagues-box`) stay on Home under it.
- News: a "scores N" line is written at 60 and up, or at 50 and up for your own players (app.js, in `simGame`: one
  condition). Stats > Big games lists every 50-point game as before. A season: 12 such lines -> 3.
- `PACE_MIN = 10` (office.js, `OF_goalProg`): no "on pace for N wins" before the tenth game.
- Home after 30 days 3.37 -> 3.18 screens; in the offseason 2.67 -> 2.5.

Test: `tests/fx-screens-home.mjs`.

### A6. Release on the Moves part (`9a27e51`)

`PP_top` no longer draws `releaseBtn(p)`; `PP_mm` draws it under Contract (`div.pp-rel`), for your players, outside
the playoffs. The two taps stay. The part's key is `mm` (`UI.sheet = { k: "player", id, sec: "mm" }`).
Test: `tests/fx-screens-release.mjs`.

### A7. The team rating in words (`e870ccb`)

- **`fullRatings()`**: every team with everyone healthy, rated against the average of healthy teams (so the number
  does not move when anybody gets hurt). `ratingNow(tid, rt)` -> `{ now, full, rank, rankFull, of, out }`;
  `ratingWords(tid, rt)`: "Team rating 78 at full strength. Playing like 39 now (21st of 30) with Luka Dončić out."
  (two names, then "and N more"), or "Team rating 78: 7th of 30." when nobody who matters is out.
  `RATING_KEY`: "Teams are rated from 1 to 99 and 50 is average: it is not a player rating."
- Home's big number and the roster summary's Rating show `full`; Home's line (`p.tr-line`) and a line under the
  roster's figures (`p.tp-rate`, only with an injury effect) say the rest; the roster's key explains the scale.
- `teamRating`, `allRatings` and League > Rankings are unchanged (the team as it is today).

Before: Lakers 78 healthy, big number 16 with Dončić out. After: 75 either way, "playing like 39 now".
Test: `tests/fx-screens-rating.mjs`.

### A8. Five small things (`1b269eb`)

1. Trade rows: the row (the tick box's label) is at least 48 px, the box 24 px (was 13), a ticked row is tinted
   (pages.css).
2. Start screen: "Moving from the Claude version?" is one folded row under the Start button (new slot
   **`start-bottom`**; `UI.phMove`, action `phmove`). The start screen is 3.23 -> 2.75 screens.
3. Team > Moves: a trade is one row, "Trade with BOS / Gets … Sends …" (pg-team.js `TP_movesDraw`: rows of kind 5
   and 11 are gathered by their group id when the team is a party).
4. Draft history > The lottery: columns 1st pick and Top 3, each team's chances before the draw, for drafts from now
   on. archive.js: `AR_lotOdds(n, how)` -> `{ how: "top3" | "flat" | "none", p1, p3 }` per mille by place before the
   draw; three draws without putting a team back, weights `(n - place)^2` or 1, as `startDraft` draws. Kept as an
   added field `odds` of the `ar-d` record at `draftEnd` (the setting is noted at `draftStart`, in memory). No
   migration: a record without it reads "The chances each team had were not kept for this draft".
5. A tap on a player (`act("player")`) sets `UI.popOnly`; `render()` then replaces only `#app > .veil` and leaves the
   header and the page as they are (not with the drawer open, not when fired); a search box on the page lets go of
   the keyboard, as a full drawing made it. Slowed six times, from the roster:
   103 ms -> 60 ms (Home 66 -> 38, Player stats 93 -> 47).

Test: `tests/fx-screens-small.mjs`.

### Tests

Eight new files, at the end of `LIST` in `tests/run-all.mjs` (164 in all): `fx-screens-prospects`, `-first`,
`-release`, `-home`, `-rating`, `-result`, `-top`, `-small`. Existing tests led to where the player now finds the
thing, keeping what they protect: `t24` (headings sort), `office-contracts` and `click` (Release on Moves),
`pg-players-page` (no Release on top), `office-owner` (26 days before the pace line), `phone-sims` (the rating's
words), `pg-team-roster` (the full-strength rating, counted again), `rec-shell-table` and `rec-shell-recheck` (Find,
and the first heading's two buttons), `phone-app` (the folded moving box), `pg-team-money` (a trade is one row),
`office-teams` and `office-picks` (scroll before a real tap), `engine-prospects` (Rows: All), `advisors-summer` (the plan is with
the offseason extras, named by the row at the top), `history-teamstats` (the page is scrolled less to reach its table).

### Lines shared with the engine's side (for a merge)

- app.js `simGame`, the news line for a big scoring night: one condition.
- archive.js: `AR_lotOdds` and one `on("draftStart")` added before `on("draftEnd")`; one field added in its `AR_put`.
- office.js `OF_goalProg`: `PACE_MIN` and two conditions.
- Everything else in app.js is in the views: `prospectTable`, `draftView`, `offSteps` (+ `offExtras`, `lowHelp`),
  `tradeView`, `toast` (+ `toastHtml`, `lastGameSay`), the rating helpers before `homeTeamLines`, `vHome`
  (+ `homeLeagues`), `vMoves`, `vStart` (slot `start-bottom`), `render` (`UI.popOnly`), `act` (`player`).

### Left as is

- Four pages gained 48 px, not 80 (above).
- The trade screen's first tick box moved up only 20 px: the team picker, the verdict and the buttons are the
  controls of that screen.
- Find is a word in the first heading; on a narrow first column it makes that column about 55 px wider.
- `playDays()` called without the Play pop-up still says "1–0 over the last 1 game."

### Re-check (an independent pass after the build)

Done on the branch against the tag `fx-base` (both served side by side), by scripts of its own: every registered page
in every phase (regular, playoffs, draft, re-sign, free agency) at 390 and 320 px, measured on both; real finger taps
(not scripted clicks) on everything that moved; saves made by the tag's code in each of the five phases opened on the
branch; leagues from 1990 (eleven seasons auto-played), 2016 (five), 2026 without IndexedDB at 320 px (two), an
invented league (three) and a fantasy-draft league from 2010; dark mode; Back and reload with a pop-up open.

What held, with the re-check's own numbers (390 px, a 2026 Lakers league, another seed than the builder's):

- A1: free agents day 0, first free agent 1190 -> 542 (320 px: 1275 -> 536); the draft's clock 763 -> 280, Next pick
  940 -> 457 (320 px: 880 -> 325, 1077 -> 522); Scouting's first prospect 652 -> 390; the trade's first tick box
  474 -> 454. Every Claude button is still on its screen in every phase, and what each sends is the same to the byte:
  the bodies of `draftboard`, `fashop`, `tradefind` and `summer` were caught on the tag and on the branch for the same
  seeded league and compared.
- A2: draft page 8.95 -> 4.26 screens, Scouting 6.38 -> 1.68. The table keeps its sort and page through a pick; a
  prospect opened from it shows Draft on your pick and drafting from the pop-up works.
- A4: of the pages with a kit table, at 390 px all gain 98 px or more except All players, Head-to-head, Team picks
  and Team money (48, as the builder said) and, **from the playoffs on, Leaders** (48: a fourth picker, Season or
  Playoffs, appears and the pickers take two lines). At 320 px the same five, plus Records and Team records (48, three
  pickers on two lines) and Standings (79). No page is wider than the screen, no control in the head, the table or
  the foot is under 44 px, at either width, in any phase.
- A5, A6, A8: as reported. The lottery's chances were checked against the draw (`startDraft`): 14 teams, 19.3% for the
  worst record, the 1st-pick column adds up to 100 and Top 3 to 300; a draft kept without them says so. Pop-up from
  the roster at six times slowdown 128 -> 52 ms (Home 68 -> 41, Player stats 86 -> 52, free agents 72 -> 36).
- Old saves: the tag's saves open in every phase with no error; a draft started on the tag and finished on the
  branch keeps its chances (the setting is read at the end when the start was not seen).
- The eight new tests all fail on the tag's code with real failed checks.

What the re-check fixed (one commit each, checks added to the builder's tests; each new check fails on the code
before it):

1. **The result message could not be tapped by a finger** (`1a74769`). `button.toast-tap` inherited
   `pointer-events: none` from phone.css (a plain message lets taps through on purpose); the builder's test used a
   scripted click, which ignores that. `.toast.toast-tap { pointer-events: auto }` (pages.css);
   `fx-screens-result` taps it with `page.touchscreen.tap`.
2. **An injury pushed the roster down 51 px** (`5a3e6af`): the sentence `p.tp-rate` sat over the roster (first row
   578 -> 629 with one player hurt). Now the Rating figure has a small `span.tp-now` under it ("35 now") and the
   sentence is drawn by `TP_key(false, tid)` under the roster (first row 591). `fx-screens-rating`.
3. **`UI.popOnly` could outlive a drawing that was skipped** (`46ae921`): `render()` returns early while a long sim
   holds the screen (`UI.simHold`) and left the flag set, so the next drawing could have kept an old page behind a
   pop-up. Cleared there too. `fx-screens-small`.
4. **A double tap acted on what slid under the finger** (`39c371e`). On Player stats' first row the second tap of a
   double tap pressed Add to watch list in the pop-up the first tap had opened (on the tag it pressed a chip of the
   pop-up: an older hazard, in another place). `PG_slid(e, el)` (pages.js, called by boot.js's click listener): a
   real tap (`isTrusted`) within `PG_DBL_MS` = 400 ms and `PG_DBL_PX` = 24 px of the one before is dropped when its
   action (`data-a`) is another one. Two quick taps on the same button still count twice (a page turn, Next pick);
   scripted clicks are never dropped. A test that taps two different things in the same place must wait 0.4 s
   between them (the rule tests already follow). `fx-screens-small`.
5. **Power rankings had two lines of links, Team stats in both** (`dca86d2`): See also, moved under the table, landed
   right below the line pg-stats.js drew in the slot `league-teams`. That line is gone (the slot stays, empty);
   Power rankings' See also names Team stats and Injuries. `fx-screens-top` now checks every page for two lines of
   links or a repeated link.

Left as is after the re-check:

- The trade screen's first tick box (454): under the head are the other team's record and direction, the verdict and
  the three buttons, which are that screen's controls. The tool row under the two lists is at the end of a long page
  (about 2600 px); the row above the lists jumps to it.
- The pages that gain 48 px (above). Hiding more page names would win the rest, at the price of pages that do not
  say what they are.
- `playDays()` called without the Play pop-up (only when phone.js did not load) still says "1–0 over the last 1 game."
- Not seen on a real iPhone: the keyboard coming up on Find, and three pickers fitting one line at 390 px with 2 px to
  spare. `:has()` (the trade rows' tint and grid, the radio row, a hidden page head) needs Safari 15.4 or later; an
  older one shows those three as they were before.
- Team > Roster is not a kit table; its first row is at 591 px (summary, four buttons and the Show chips above it).
