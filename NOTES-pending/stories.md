# Claude story features (builder 5: items C3, C1, C5, C6, C8, C7, C9, C12, C13, C18, C16, C25, C26, C29, C30)

To be folded into NOTES.md as a stage entry. Everything lives in `ai-stories.js` / `ai-stories.css` and new kind files in
`netlify/functions/claude/kinds/`. No change to the save shape: every kept piece is in KEEP (IndexedDB database
`hardwoodgm-keep`), so no `migrate()` step or MIGRATIONS entry was needed, and old saves load as before.

Rules kept throughout: Claude only writes; the game decides every result, rank, tier, grade, odds figure and pick
before Claude is asked, and the screen shows the game's own numbers next to Claude's words. Claude is asked only on a
tap and gets only that feature's facts. Prompts keep `NO_REAL` and `PLAIN` and say what the game decided.

## Shared pieces (ai-stories.js, section "shared")

- `ST` – memory: `cache` (KEEP values read for this league, `"<id>|<kind>|<key>"` → value or null), `lists` (whole
  KEEP kinds read with `stList`), `unknown` (names the game didn't know, see below), `odds` (series odds), `ed`
  (yearbook editions), `pv` (preseason projections), `desk` (the draft column's grades).
- `stKept(kind, key)` – a KEEP value for the current league: `undefined` while it is read (the screen re-renders once
  it arrives, through `stRender()`), `null` when there is none. A value put while the read was on its way wins.
  `stList(kind)` – every value of a kind as a Map (key → value), the same way. `stPut` / `stDel` write through both.
  `stNeed([[kind, key], …])` – a promise that resolves once all are read (for actions that must not start without
  them). Everything is cleared on `load` (since verify-aiplumb also fired by `newGame`, so a new league started in the
  same visit starts clean: before that only the caches went at its first `seasonStart` and the odds, editions,
  projections and grades stayed), `leagueDelete`, a new league (`seasonStart` with first) and a fantasy draft.
  Review: on `load`, a new league and a fantasy draft `stDropReplies()` also deletes this area's replies from `AI` (and
  `AIO`), the press answers and any franchise run: the keys carry no league id, so the last league's yearbook, preview or
  questions used to show in the next league opened in the same visit, and the pieces kept on their own were then saved
  into it. (`ST_KINDS` = this area's kinds; the built-in kinds have the same problem, see "For the merge".)
- `stRender()` – one full render on the next tick, keeping scroll and anything half typed in the assistant GM box;
  skipped while a live or coached game sheet is open.
- `stFit(kind, facts, trims)` – trims the facts until `JSON.stringify({kind, facts})` is at most 15 000 characters
  (the function refuses bodies over 16 000), or returns null.
- `stParse(text)`, `stFolded(text, link, more)` – a reply as headline + sections (short lines without an end stop are
  headings); the first section open and the rest folded (`<details class="st-fold">`), or (`more`) the first
  paragraph and then "Read more".
- `stLinker(key, extraNames)` – returns a function that escapes one line of a reply and links names the game knows:
  players still in the league open their page (`data-a="player"`), teams open their roster (`stteam`, which closes
  the sheet). Runs of capitalised words are split at a stop list of headline and basketball words; each part of two
  or more words that is not a player, Hall of Famer, team, region or a name in `extraNames` is logged once per reply
  in `ST.unknown` and with `console.info` (not an error); the tests check that log.
- `stWatch(key, done)` – polls a reply every 500 ms (up to two minutes) and calls `done(r)` once it finished.
- Registries per kind (all `Object.create(null)`): `ST_DONE[kind](key, r)` runs when a finished reply is drawn (and
  from `stWatch`), used to keep things automatically; `ST_AUTO[kind](key, r)` replaces the Keep button with its own
  line; `ST_SHOW[kind](piece)` draws a kept scrapbook piece; `ST_INFO[kind](key, r, text)` gives a piece's `title`,
  `about` and `data`. `ST_SEASONED` lists kinds whose key's second part is the season; `ST_LABEL` names kinds.
- `window.STORIES` – test hooks (state, the helpers above, the facts builders, `ST_LOOKBACK`).
- Names (review): a name may carry initials ("A.J. Green") and "Jr." / "Sr."; names are compared without full stops
  (`stNk`, cached per known-names map in `ST_NKS`), and the linker matches with or without them. Before, "Gary Trent
  Jr." read as an unknown "Gary Trent Jr" and "A.J. Green" as "J. Green", so every checked reply (radio, film, press,
  mailbag, what really happened) dropped lines naming any of the 53 real players with Jr. or an initials name.
- `stScan(line, known)` – the capitalised full names in a line that the game does not know (the scan `stLinker`
  logs with); `stChecker(names, only)` returns `(text) => [unknown names]`; with `only`, just the names passed and the
  teams count, so a structured reply's piece naming anyone a feature did not send can be dropped (C13, C16, C26).
- **app.js** (part 1: not edited). Part 2 added two lines for the radio call (C16), both one-line extension points:
  `${slot("live-side", L)}` in the live game sheet, between its button row and `#lvbox`, and `emit("liveTick", L, e);`
  at the end of `liveTick()` (after the score is painted). Every other piece uses existing slots (`ai-actions`,
  `league-bottom`, `history-season`, `home-top`, `draft-top`, `draft-bottom`, `awards-bottom`, `player-stats`,
  `roster-mine`, `roster-team`, `box-bottom`, `office-money`) and events (`news`, `save`, `load`, `seasonStart`,
  `seasonEnd`, `draftStart`, `draftPick`, `draftEnd`, `leagueDelete`, `trade`).

## C3 Scrapbook

- **What**: a **Keep** button (44 px tall, with "Saves it to your scrapbook on this phone.") under every finished
  Claude reply, through the `ai-actions` slot, for every kind including other features'. After Keep the box says
  "Kept in your scrapbook (League › History)." with **Undo**.
- **Stored**: KEEP kind `scrap`, key = the reply key. Value `{ v: 1, key, kind, s (season), title, about, text, data,
  head, by, kept (ms) }`. The season comes from the key for kinds that carry it (`ST_SEASONED`), otherwise `G.season`.
  The title is the headline for headline kinds, else a label per kind (`ST_INFO`: "Scouting report: <name>", "His
  agent on <name>", "Their GM: <team>", "You asked: <question>"). `about`: a recap keeps its final score line
  ("HOU 100, ORL 101 · away · Day 12"), because box scores are pruned when the next season starts. A reply drawn from
  data (a structured kind) keeps `data` and the text of its box (`stDomText`: paragraphs, list items, headings, bold
  lines and spans, not button labels). Kinds can draw a kept piece their own way through `ST_SHOW[kind](piece)`;
  otherwise `aiText`. Film room, mailbag and radio call (verify-aiplumb) keep the game's checked reply as `data`
  (`{ C }` the breakdown with its plan; `{ L }` the letters with subject and fan; `{ rows }` each line with its play and
  clock) and redraw it, since the box score and the plays they came from do not last; a mailbag's `about` says when it
  came in words ("Week 3", "Conference finals", "Free agency, days 11 to 20", "Re-signing").
- **Where**: League › History, after the built-in sections (slot `league-bottom` with tab `history`): "Scrapbook N
  pieces", grouped by season (newest open, older folded), each row opens a sheet (`SHEETS.stscrap`) with the piece,
  its score line, "Kept on <date>, on this phone only." and **Remove from scrapbook** (asks for a second tap).
- Kinds can opt out of Keep and show their own line instead via `ST_AUTO[kind]` (the yearbook does: it is kept on its
  own; the assistant coach's in-game advice, `timeout`, shows nothing). A reply the game could not use (its `show`
  sets `r.unusable`, as advisors' `AD_unusable` and an empty film room, mailbag or radio call do) gets no Keep button:
  the plumbing draws nothing under it.
- Deleting a league drops its pieces (KEEP.dropLeague, already called by `delleague`).
- **Export**: the pieces are in KEEP, which builder 2's export/backup work is to include; until then the screen says
  "on this phone".
- **Test**: `tests/stories-scrap.mjs` (in run-all): Keep on a recap (text, title, score line, finger size), Undo, Keep
  on the newsletter and on a stand-in kind drawn from data, the History list (count, no sideways scroll), the sheet,
  a reload (back from IndexedDB), Remove with two taps, a deleted league dropping its pieces.
- **On the phone**: play a few days, open a box score from Home › Last games, tap Write a game recap, then Keep. Go to
  League › History: the Scrapbook section at the bottom lists it; tap it to read it again.

## C1 Season yearbook

- **Kind** `yearbook` (`kinds/yearbook.mjs`): streamed prose, effort `low`, `maxChars` 9000, `timeoutMs` 55000 (the
  default is 50 000; Netlify stops a function at 60 s). Prompt: a headline, then
  five headed sections (the champions and their run; the awards and best players; rise and fall against the season
  before; the draft and retirements; your season), 600 to 900 words; only the facts given; a missing fact is left out,
  not guessed; the game's preseason tiers (when kept) are its projection; `NO_REAL` plus "No real-life titles, teams,
  records or events either"; `PLAIN`.
- **Facts** (`stYearFacts(S)`, `AIF.yearbook`), from the KEEP season snapshot: champion and Finals score, every series
  (round, winner, loser, games), every team (record, conference rank, how far it went from the round codes, last
  season's record from `t.hist`), the six awards (MVP with his line), All-League first and second teams, All-Defensive,
  All-Rookie, the All-Star Game, the top 3 in six stat categories, league records set, retirees (300+ games, a Hall of
  Famer, an MVP or yours; top 10 by points), the top 5 picks (snapshot, else `G.drafts`, else "the draft has not
  happened yet"), notable news (`ST_NOTABLE`: trades, the title, 50-point games, retirements, the lottery, signings,
  playoff results...; injuries are already out of the snapshot; last 40), your season with money (revenue, costs,
  profit or loss) and the owner's mood in words (`stOwnerWord`: thrilled > 2.5, pleased > 0.5, mixed > -1.5, else
  losing patience; fired). Also the game's preseason tiers (KEEP `preseason`, C5) and the last award race ladder (KEEP
  `awardrace`, C9) when they exist. Trimmed by `stFit` (news to 20, then no tiers, no first-round series, no news,
  16 teams). Measured: 2016 league, 9.4 KB.
- **Thin seasons** (no snapshot: played before the groundwork): champion and every team's record and round from
  `t.hist`, awards and All-League from the `G.history` row. The button's note says the yearbook will be thinner.
- **Where**: the season sheet (League › History › a season, slot `history-season`), section "Yearbook": "Write the
  yearbook"; and a Home card (slot `home-top`) from the end of the Finals until the next season starts ("The 2015–16
  yearbook", which opens the season sheet and starts writing). League › History lists every season with a yearbook
  (slot `league-bottom`, above the Scrapbook). Right after it is written the box also offers "Write a new edition".
- **Drawn**: headline and first section open, the other sections folded under their headings (`stFolded`); player
  names the game knows link to their page, team names to their roster; unknown full names are logged (`ST.unknown`).
- **Kept on its own** (`ST_AUTO.yearbook`, `stWatch`): KEEP `yearbook` [season] `{ v, s, ed, text, thin, made }` as
  soon as it is finished, so it has no Keep button ("Kept in your yearbooks on this phone"). Once kept, the season sheet
  shows it without asking again, with "Write a new edition" (key `yearbook:<season>:<edition>`), which replaces it
  when finished. `ACTS.styb` reads the snapshot, yearbook, preview and race from KEEP first (`stNeed`).
- **Test**: `tests/stories-yearbook.mjs` (in run-all): a full 2016 season, the Home card, the facts (snapshot fields,
  draft still to come, size under 15 000), the folded drawing, links, the unknown-name log, KEEP, the History list, a
  reload (no new call), a new edition, and a season without a snapshot (thin facts). `tests/fn-claude.mjs` case 10.
- **On the phone**: finish a season (Play › Finish the playoffs). Home shows "The 2015–16 yearbook" › Write the
  yearbook; it opens the season and writes for about half a minute. Later: League › History › Yearbooks, or tap the
  season row.

## C5 Preseason preview

- **Kind** `preseason` (`kinds/preseason.mjs`): streamed prose, effort `low`, `maxChars` 9000, `timeoutMs` 55000. Prompt: a title, then
  one paragraph per team in exactly the order given, each starting "<Team full name>:" (25 to 45 words), then "Your
  team:" (50 to 90 words); never move a team out of its tier or pick a lower team over a higher one, no predicted
  records or champions; the order is the game's projection; `NO_REAL`, `PLAIN`.
- **The game ranks** (`stProjection`): `allRatings()`, ties broken by last season's wins; tiers `ST_TIERS` =
  Contenders (top max(4, 20%) = 6 of 30), In the mix (next 40% = 12), Long shots (the rest). Frozen in `ST.pv[season]`
  when the facts are built, so the drawing uses the same order the facts did.
- **Facts** (`AIF.preseason`): per team in order: full name, rating, last season ("52-30, lost in the conference
  finals" from `t.hist`), the summer's development (average rating change of its players from `G.prog`), best three
  players; the summer's moves (`stSummer`: trades, signings, re-signings, your picks, retirements, the lottery,
  expansion; last 40); your team (projected rank, rating, plan from `stratSummary`, payroll and cap, top 9 players).
  Measured 9.1 KB in a 2017 preseason.
- **Summer news** (`STSUM`, KEEP `summer` [the season it leads into]): from the title line ("… win the 2015–16
  title.") every news line except injuries, the books and the development line is collected, saved on every `save`
  (after reading back what an earlier visit kept, as the foundation's news collector does), stored at `seasonStart`
  and the previous season's entry deleted. Fallback: the `G.news` lines after the last title line.
- **Read back** (`stPvNotes`): each "Name: note" line is matched to a team by full name, nickname, abbreviation or a
  region only one team has; "Your team:" is the user's block; a duplicate or a capitalised name that is not a team is
  left out (with its continuation lines); other lines continue the note above. Drawn (`stPvHtml`) in the game's order:
  the user's block first, then Contenders open, the other tiers folded with their counts; a team without a note says
  "No note for this team."; the screen says "The order and tiers are the game's projection from its team ratings.
  Claude wrote the notes."
- **Where**: Home (slot `home-top`) while `G.phase === "regular" && G.day < 14`, section "Season preview". (The
  plan asked to share the development card's place; that card is built into `vHome`, which this area doesn't edit, so
  the preview is its own card at the top for the same two weeks.) Kept
  automatically when finished (`ST_DONE.preseason`, KEEP `preseason` [season] `{ v, s, tiers, ratings, last, notes,
  yours, title, intro, text, made }`), so after a reload it is shown again without a call; it also has the Keep button
  for the scrapbook (the piece carries the tiers so it is redrawn the same way). The season's sheet in History adds
  "Read the preseason preview again" (`SHEETS.stpv`), which shows each team's final record next to its note. The
  yearbook sends the tiers (C1).
- **Test**: `tests/stories-preseason.mjs` (in run-all). `tests/fn-claude.mjs` case 10.
- **On the phone**: start a league (or a new season): Home shows "Season preview" for the first two weeks › Read the
  season preview. After the season: League › History › the season › Read the preseason preview again.

## C6 Playoff series preview with the game's odds

- **Odds** (`stOdds(x)`, `stSeriesOdds`): 400 practice games (`ST_PRACTICE`) between the two teams with the day's
  rotations (`dayCtx()`, tight in the playoffs), alternating arenas (200 each), `makeGame(home, away, ctx, -1, {})`
  stepped to the end without `finish()`, so no stats, records, box scores or injuries are touched (the test compares
  the league before and after). Run in chunks of 25 (`ST_CHUNK`) with `setTimeout`, painting "Playing the series out:
  N of 400 practice games…" into the sheet. Each team's chance at home and away (with a +1/+2 smoothing) then gives the
  exact chance of every result from the current score, using playoffDay's home order: the better record hosts games
  1, 2, 5 and 7 (`[0, 1, 4, 6]`), or 1 and 3 when 2 wins are needed. The favourite is the team over 50%; the pick is
  its most likely result ("Golden State in 5"). Percentages rounded and kept between 1% and 99%. Cached per series and
  score (`ST.odds["<season>:<round>:<a>:<b>:<wa>-<wb>"]`), so a fresh preview is offered after every game.
  Measured: 400 games in about 240 ms in headless Chrome on this container.
- **Kind** `series` (`kinds/series.mjs`): streamed prose, effort `low`, `maxChars` 3000. A headline and three short
  paragraphs (~180 words): edges, who to watch, each coach's plan. "Its odds and its pick are fixed facts: give them
  as stated, never pick the other team and never give odds or a prediction of your own." Real seasons from hist.json
  are the only real-life facts allowed; `NO_REAL`, `PLAIN`.
- **Facts** (`AIF.series`, key `series:<season>:<round>:<a>:<b>:<wa>-<wb>`; null when the series has moved on or
  the odds are not done): round, best of, score, home court, the odds and pick strings exactly as shown, this season's
  head-to-head (regular-season `G.sc`), and per team: record, conference seed, team rating, `identity()`, the six
  scouting ranks, the coach's plan for this opponent (`planText(planFor())`), the rotation (9: planned minutes, per-game
  line, styles, injuries, and for the top 4 their real seasons before the league from `realRows`, when hist.json has
  loaded) and injured players outside the rotation.
- **Where**: League › Playoffs (slot `league-bottom`, tab `playoffs`): "Series previews", every live series (yours
  first, highlighted) with its odds once worked out; Home (slot `home-top`) during your series: "Your series" with
  "Series preview with the game's odds". Both open `SHEETS.stser`: score, best of, home court, the odds box (bar and
  both percentages, "Most likely: …", how the odds were made and that they are estimates), then the preview, drawn as
  the headline and first paragraph with the rest under "Read more". It has the Keep button; a kept preview stores the
  odds line as its `about`.

## C8 Series story

- **Your finished series** (`stMine`): `G.po.done` plus a finished series still in the live round; stories exist until
  the next season starts (then only kept ones remain, in the scrapbook).
- **The game's facts** (`stStoryFacts`, `stGames`): every game of the series from `G.sc` (playoff day keys ≥ 1000), in
  order, with its box score from `BX.day` when it matches. Player of the series: endSeason's Finals MVP value
  `(pts + .7 reb + 1.1 ast + 1.5 (stl + blk)) / games` from the series' box totals, among the winner's players with at
  least half the games. Turning point: a comeback from two or more games down; the game after which the winner led the
  series for good ("Game 5: with the series tied 2-2, the Kings won 108-104 and never gave the lead back."), or for a
  wire-to-wire series the closest game the loser lost; plus the biggest comeback by quarter (10+ points down after one,
  two or three quarters). Without every box score: no player of the series, no top scorers, a note on screen, scores
  only.
- **Kind** `seriesstory` (`kinds/seriesstory.mjs`): streamed, effort `low`, `maxChars` 3500. Headline and three or four
  paragraphs (~250 words); the player of the series and turning point "already chosen" by the game; only these games and
  numbers; `NO_REAL`, `PLAIN`. Facts: round, best of, result, won or lost, the game's pre-series odds if they were
  worked out this visit, each game (home team, score, overtime, top three scorers a side, your game plans from
  `G.log`), series averages for the top three a side, player of the series, turning point.
- **Where**: Home (slot `home-top`) after your series ends (during the playoffs when you have no live series, and in
  the draft phase): "Your series is over" › Read the story of the series; when your next series has started but not
  yet played a game (the round can turn over the same day yours ends), "Your series" also carries "Read the story of
  the series you just won" (recheck-aiplumb); League › Playoffs: "Your series stories".
  Both open `SHEETS.ststory`: every game (tap for its box score), the game's facts box, then the story with Keep.
  A kept story stores `about` ("SAC beat GSW 4–2 · First round") and `data` (player of the series, turning point),
  which the scrapbook draws above the text (`ST_SHOW.seriesstory`).
- **Test** (both): `tests/stories-series.mjs` (in run-all): the odds math (50/50, a sweep 1 in 16, from 3-0, the
  favourite, best of three), the practice games changing nothing, progress line, odds sent = odds shown, rotations and
  plans, Read more, Keep with the odds, the Playoffs tab (8 series, yours first), a finished series' story (games,
  player of the series on the winner, turning point, pre-series odds, plans), Keep, and the scores-only fallback.
  `tests/fn-claude.mjs` case 10.
- **On the phone**: reach the playoffs. Home › Your series › Series preview with the game's odds (or League ›
  Playoffs › any series). When your series ends, Home › Read the story of the series › Write the story, then Keep.

## C7 Draft-night column and the look-back

- **Ranks kept** (`STDR`, KEEP `draftrank` [season] `{ v, s, rank: { pid: rank }, ids: { pick: pid }, made }`): at
  `draftStart` (not fantasy) the scouts' rank of every prospect from `poolInfo().rank`; each `draftPick` adds the
  player's id; written at once, on every `save` while something changed, and at `draftEnd`; read back on `load` when
  the league is in the draft or the offseason after it. No save-shape change (the plan suggested a field on `G.draft`;
  KEEP avoids a migration). A league caught mid-draft from before this change has no ranks: no grades, steal or reach,
  and the column says so.
- **The game's grades** (`stDesk`, first round only): for each pick, `av` = his place among the players still on the
  board by the kept rank. Grade (`stGrade`): `av` 1 → A- (A when he went 3+ places after his rank), 2-3 B+, 4-6 B, 7-10
  C+, 11-16 C, beyond D. Steal: the largest `pick - rank` of 3+; reach: the largest `rank - pick` of 5+; winners: up to
  two teams with an average of B+ or better (A 4, A- 3.7, B+ 3.3, B 3, C+ 2.3, C 2, D 1), losers: up to two at C+ or
  worse. Also each team's thin position in its top eight, the real-life draft slot (`p.slot`, a game fact) and the
  lottery jumps. Measured (2016): grades spread A to C+, request 5.8 KB.
- **Kind** `draftdesk` (`kinds/draftdesk.mjs`): one JSON reply with a schema `{ title, lede, picks: [{ n, note }],
  steal, reach, winners }` (no length keywords: structured outputs don't support them), effort `low`. The prompt: one
  sentence of at most 140 characters per pick; the grades, steal, reach, winners and losers are the game's, never
  contradicted; a real draft slot is a fact, a real career is not ("never mention what any player did or will do in
  real life"); `NO_REAL`, `PLAIN`.
- **Checked** (`stDeskCheck`): a note only for a pick number in this first round, the first one for each number,
  cut to 140 characters at a word with "…"; title 100, lede 600, the three lines 300. Drawn (`stDeskHtml`): title and
  lede, the game's note on how grades work, a facts box with the game's steal, reach, winners and losers and Claude's
  line under each, then every pick with the game's grade chip (A green, D red) and the note; picks 11-30 folded.
- **Where**: Moves › Draft. During the draft the section goes under the board (slot `draft-bottom`, live) once the
  first round is done, with a pointer line at the top (slot `draft-top`); after the draft it is at the top of Scouting
  (slot `draft-top`, not live) until the next season starts. The game's grades show before Claude is asked. Fantasy
  drafts: nothing. Kept when finished (`ST_DONE.draftdesk`, KEEP `draftdesk` [season] `{ v, s, key, desk, col, made }`)
  and has the Keep button for the scrapbook (redrawn with the grades).
- **Look-back** (`stLookFacts`, kind `draftlookback`, streamed, effort `low`): on a season's page in History once
  `ST_LOOKBACK.years` (5) more seasons have finished and `G.drafts` has that draft (top 14). Each pick: what he became
  in this league (team, overall, career games/points/rebounds/assists from `p.c`, big awards), or a Hall of Famer's
  retirement line, or (review) a notable retiree's career from the careers C12 keeps (KEEP `career`, matched by name and
  draft year; counted in the redo), or "out of the league; the game kept no record"; the draft-night grade and note when kept. The
  game's redo of the top five by career value: points + 0.7 rebounds + 1.1 assists + 300 an MVP + 150 an All-League
  team (Hall of Famers: points + 300 an MVP). The prompt keeps the redo order and forbids real-life careers.
- **Test**: `tests/stories-draft.mjs` (in run-all): ranks kept, no column before round one ends, grades and the rules
  for A, steal and reach, facts, the checks (unknown pick, second note, 141+ characters), chips = the game's, KEEP,
  after the draft, after a reload, fantasy, the look-back a season later (the wait lowered for the test).
  `tests/fn-claude.mjs` case 10 (schema, a JSON reply with data).
- **On the phone**: in the draft, after pick 30, scroll to the bottom of Moves › Draft › Read the draft-night column.
  Five seasons later: League › History › that season › Look back at this draft.

## C9 The award race column

- **Ladders** (`stLadders(n)`): an exact copy of endSeason's award picks (eligibility, scores, the same stable sort
  over `G.players`): MVP `val × (0.6 + win%) × ovr/90` over players with 60% of their team's games; Defensive Player
  `(stl + 1.3 blk)/gp × def/70 × (0.8 + 0.4 win%)` (60%); Rookie `val` over rookies with 40%; Sixth Man `val` over
  players with 50% who are outside their team's top five in minutes a game; Most Improved `pts/gp − last season's
  pts/gp + 0.5 × (ovr − last season's ovr)` over players 27 or younger with 30+ games in their last `p.h` row, not the
  MVP leader. endSeason keeps its own copy (builder 1's region; not edited here): **if its award formulas change,
  change `stLadders` with them** — `tests/stories-awards.mjs` fails if they disagree. A league's first season has no
  Most Improved (no `p.h` rows yet; endSeason gives none either); the race says so.
- **Where**: League › Awards (slot `awards-bottom`, regular season only): "Sixth Man race" and "Most Improved race"
  (top five, with bench minutes / last season's line), then "The race column": before week 3 a line saying when it
  starts; from day 14 the column, key `awardrace:<season>:<floor(day / 14)>`, so a fresh one every two weeks. The note
  says the ladders are the game's own award scoring.
- **Kind** `awardrace` (`kinds/awardrace.mjs`): streamed prose, effort `low`, `maxChars` 3500. A title, then a heading
  and a paragraph per award in the given order (~300 words); "the order is fixed … never reorder them or name a winner
  of your own"; say who moved since the last column. Drawn with the first section open and the rest folded.
- **Facts** (`stRaceFacts`): the five ladders (five deep: name, team, record, a line per award), and the last column's
  top three per award. Each request stores this period's top three (KEEP `awardrace` [season] `{ v, s, cols: [{ period,
  day, top }] }`, last six), which the yearbook also sends (C1).
- **Test**: `tests/stories-awards.mjs` (in run-all): the new races, nothing before week 3, the column from week 3 keyed
  to the period, facts = the game's ladders, the built-in MVP race agrees, the next column gets the last one's top
  three, KEEP; and the ladder leaders just before endSeason equal the real winners in 2015–16, 2003–04 and a second
  season (2004–05) where Most Improved is awarded. `tests/fn-claude.mjs` case 10.
- **On the phone**: League › Awards, from week 3 › Read the race column (a new one every two weeks).

## Fixed along the way

- `stKept`: a read that was already on its way when a value was put (`stPut`) no longer overwrites the newer value
  with the old one (found by the award race test: the second column had no "last column").

## Regression (end of part 1)

- `CHROME=/opt/pw-browsers/chromium PORT=4800 JOBS=2 RETRY=1 node tests/run-all.mjs`: 38 of 38 passed in 2.9 min, no
  retries (six builders sharing the machine). Old saves: `mig` against old/v20 and old/v21 both pass (`t26`, `t27`
  are in the run). The story tests take 5 to 12 s each.
- Not checked against the real API (no key here): every reply in these tests comes from the stub. The prompts, the
  facts and the request shapes are checked in `fn-claude`; how well Claude follows "one note per team by name" or
  "the odds are fixed" is only known after the first real taps on the deploy preview.

## Part 2 at a glance

New KEEP kinds (all per league, all dropped with the league): `career` [`<season>:<id>`] notable retirees' careers,
`plaque` [`<season>:<name slug>`] Hall of Fame plaques, `realline` [season] every real player's league line, `franchise`
[franchise id] franchise stories, `pressmo` [season] your big trades. Measured (2016 league): `realline` 350 rows,
15 KB a season (only seasons up to 2026 in real-player leagues); a `career` record about 0.9 KB, 9 to 12 a season.
No save-shape change, no `migrate()` step, no MIGRATIONS entry: old saves load as before (`t26`, `t27` pass).

New kinds, one file each (`kinds/index.mjs` sorted): `career`, `plaque`, `realseason` (schema), `franchise`, `radio`
(schema), `pressq` (schema), `press`, `film` (schema), `mailbag` (schema), `voice`, and (review) `radiofast` (radio
on the smaller, faster model, for late taps). All effort `low`; every other kind on the default model. Prompts keep `NO_REAL` and `PLAIN`; every kind's checks are in `tests/fn-claude.mjs` block 10.

## C12 Career stories and Hall of Fame plaques

- **Kept at the end of a season** (`on("seasonEnd")`, before endSeason removes the retirees): every retiree who passes
  the game's own test, `stNotable(p)`: the Hall of Fame's (17,000 points, an MVP or 4 All-League teams) or the
  retirement news line's (more than 12,000 points or an MVP); top 15 by points (`ST_CAREER_MAX`). Record
  (`stCareerRec`): name, position, born, gen, age, season retired, draft year, real pick (`p.slot`), drafted by you,
  MVPs, `p.aws`, career totals `p.c`, `p.h` and `p.hp` rows, last team, the Hall of Fame flag and his real rows from
  `realRows(p)` (hist.json); a record kept while hist.json was still loading gets them when the story is written
  (`stRealOf`).
- **Facts** (`stCareerFacts`): status, entered / real pick / drafted by you, the last 12 real seasons (marked real, with
  the count), up to 22 league seasons and playoff seasons, teams by run of seasons, titles (a season whose
  `G.history` champion is his row's team), awards grouped by label, best league season, career totals (said to include
  his real seasons), Hall of Fame; for a player still playing, mid-season, this season so far (`now`: games and per
  game, and this season's playoffs; the totals then say "through last season"; verify-aiplumb). Measured: 1.4 KB.
- **Kinds**: `career` (streamed, 250 to 350 words, third person, "Never write in his voice, never quote him"; real
  seasons are numbers only, "no real awards, titles, honours, nicknames, colleges, families, contracts or famous
  moments"); `plaque` (60 to 80 words, `maxChars` 1200; from his Hall of Fame line only for players who retired before
  records were kept). The plans' first-person farewells and induction speeches were dropped, as the judges asked.
- **Where**: a player's page (slot `player-stats`, a "Stories" section) once he has 3 seasons, league plus real
  ("Tell his career story", key `career:<season>:<id>:<league seasons>`); Home in the offseason after the Finals:
  "Retiring this year" (up to 6 rows, `SHEETS.stcareer` with the game's career box, the story and, for a Hall of
  Famer, the plaque; key `career:<season>:<id>:r`); League › History: "Hall of Fame plaques" (up to 40,
  `SHEETS.stplaque`). Plaques are kept on their own (`ST_AUTO.plaque`); career stories have the Keep button.
- **Label**: "Written by Claude from his league and real stats. His real seasons are stats only: no real awards or
  titles." (players the game made: "from his stats in this league").
- **Test**: `tests/stories-career.mjs`: every notable retiree kept with his season (the game's test, checked against
  the retirees the game removed), records hold league and real rows, the Hall of Fame flag, Home's list, the sheet's
  facts (status, real rows marked, totals with real seasons, no real awards), labels, the unknown-name log, plaques
  kept and read back after a reload without a new call, a veteran's page, no story under 3 seasons, generated
  players, a record kept before hist.json loaded.
- **On the phone**: finish a season; Home › Retiring this year › tap a name › Tell his career story. League › History
  › Hall of Fame plaques › a name › Write his plaque. Any veteran's page › Stories › Tell his career story.

## C13 What really happened

- **Shown** on a season's sheet (slot `history-season`) only for a real-player league (`!G.fake`), seasons up to 2026,
  when `window.REAL_SEASONS?.[S]` exists (builder 4's table `real-seasons.js`, `{ champ, runnerUp, result, mvp,
  finalsMvp }`); hidden otherwise. This area does not write the table; the test defines a one-season stand-in.
- **League lines kept** at `seasonEnd` (KEEP `realline` [S]: `[name, born, team, games, points, rebounds, assists]`
  for every real player), so players who retire later stay in the comparison; seasons played before this have the
  players still in the league only, and the screen says so.
- **Real side** (`stRealSide`): hist.json's row for the season (one row a player a season) and the real team of that
  season from data.json: hist.json names teams by franchise code, so its codes are mapped onto data.json's teams by
  who played where (a vote over the season's real rosters). Worked out once a season (6 ms, then cached).
- **Items** (`stRealItems`, at most 8, a player once): the season (the table's real results next to this league's
  champion, runner-up, Finals score, MVP and Finals MVP), league scoring (data.json's real points and threes a game
  against this league's), the two real top scorers (half the games or more), one real star (top 60 by real points)
  whose league team is neither his real end-of-season team nor his opening-day team, the biggest scoring gap (3+
  points, 30+ games on both sides), and the real picks 1 and 2 of that year's draft against where they went here.
- **Kind** `realseason` (one JSON reply, schema `{ headline, intro, items: [{ k, text }] }`): real-life facts are
  exactly the ones given; no other real result, award, record, title, trade, injury or event; names only from the
  facts. **Checked** (`stRealCheck`): item ids the game sent, the first note each, 240 characters, and a note (or the
  headline, or the intro) naming a full name the game did not send is dropped; the screen says how many were left
  out. The game prints both lines of every item itself (`.st-cmp`), before and after Claude's reply.
- **Test**: `tests/stories-real.mjs` (with a `REAL_SEASONS` stand-in): kept lines (350 rows) including a retiree, the
  items and their order, the real scoring leader, real team names, lines shown before asking, the facts, every check
  (repeat, unknown name, 240 characters, unknown id), Keep and the scrapbook redraw, hidden without a table row, the
  fallback without kept lines.
- **On the phone**: League › History › a finished season › What really happened › Compare with real life.

## C18 Franchise story by era

- **Where**: any team's roster page (slots `roster-mine` / `roster-team`, above the built-in Franchise history) once
  it has 3 seasons in this league.
- **Eras** (`stEras`): runs of making / missing the playoffs over `t.hist` (round code ≥ 1); a run shorter than 2
  seasons joins the one before (the first joins the next), runs of the same kind are then joined, at most
  `ST_ERA_MAX` 6 (the shortest neighbours merged), none longer than `ST_ERA_LONG` 10 (split evenly), and a new era at
  the season you took over (last `G.owner.yrs` seasons) unless that is the first. A real-player league that started
  after 1990 starts with the real years "before this league" (the franchise's real seasons by `t.fr` in data.json), cut
  into chapters of at most ten seasons, three at most (`ST_BEFORE_MAX`: a 2016 league gets 9 + 8 + 9, a 2026 league
  three of twelve). Chapters are numbered 1, 2, 3 in order; each one's "earlier chapters" are only those before it.
- **One call a chapter** (kind `franchise`, streamed, 150 to 300 words, `maxChars` 3500, `timeoutMs` 55000), asked in
  turn: `ACTS.stfr` plans the chapters (`stFrPlan`), asks the first, and each finished one (`stWatch`, or the box's own
  Try again through `ST_DONE.franchise`) is kept and the next asked. This keeps every reply short, inside Netlify's 60 s
  and the 16 KB body limit, so the plan's "body cap above 16 KB" was not needed. Measured: every chapter under 15 KB.
- **Facts** (`stFrFacts`): the chapter's seasons (the name that season from the KEEP snapshot or data.json, W-L, how
  it ended, your seasons), its best players (rows for this franchise's abbreviation that season, from players still
  in the league and the kept careers of C12; awards won here from `G.history`), its top-ten picks, and the earlier
  chapters' headings (the game's, not Claude's text). Before the league: each real season's real name and its three
  leading scorers with real stats, no records: the prompt forbids saying how a season ended or whether it won.
- **Headings** are the game's (`stFrHead`): "2015–16 to 2018–19 · 198–130 · 3 playoff trips · 1 title" from `t.hist`
  (titles from round code 5, never from `G.history` abbreviations), "… · before this league".
- **Kept** as each chapter finishes (KEEP `franchise` [fr]: `{ chapters: [{ from, to, before, text }], upto, goal }`),
  so leaving the page loses nothing; a story that stopped part way (a reload) offers "Finish the story" (only the
  missing chapters); once `ST_FR.fresh` (5) more seasons are played, "Add the latest chapter". Drawn as folded
  chapters, Claude's chapter title under the game's heading.
- **Test**: `tests/stories-franchise.mjs`: the era rules on made-up histories, the plan for a four-season league,
  a failed chapter stopping the run until Try again, one call a chapter, the facts (real years without records,
  t.hist records, earlier headings), size, reload, Finish the story, Add the latest chapter, another team's page.
  (It reloads once first when the keep store fell back to memory: see "For the merge".) Review: the before years in
  three chapters, the numbering, and Finish the story writing only the before chapters not kept.
- **On the phone**: after three seasons, Roster › Franchise story › Tell the franchise story (about half a minute a
  chapter).

## C16 Radio call of the finish

- **app.js**: `slot("live-side", L)` in the live sheet and `emit("liveTick", L, e)` in `liveTick()` (see Shared pieces).
- **The stretch** (`stRadioStretch`): the plays from 5:00 left in the fourth quarter to the end (overtime included, at
  most 60 plays) when the final margin is 10 or less; otherwise the biggest run (the window of up to 40 plays with the
  largest change in the margin). Measured: 265 to 290 plays a game; a finish stretch 35 plays.
- **Facts** (`stRadioFacts`): both teams, home, the kind of stretch, the score and clock before it, quarter scores
  before it, the top three scorers so far (from the play's box snapshot), the series score before this game in the
  playoffs, and every play (number, clock, team, text, score). No final score of its own.
- **Kind** `radio` (one JSON reply, `{ lines: [{ at, say }] }`, 8 to 14 lines): each line only about its own play and
  before, never hinting at the ending; colour only; no real nicknames. **Checked** (`stRadioCheck`): a play inside the
  stretch, later than the line before (one a play), 180 characters, at most 16, and no full name outside the game.
- **Shown** only once the replay reaches its play: `liveTick` inserts a line above its play row as it comes up; after
  a full render (and when the reply lands late) `stRadioPaint` re-places every line whose play is in the feed. The
  status line never says when the call starts or which stretch it is (an early start would give away a blowout).
  After the final, "Read the whole call" opens the box score, which shows every line under its play
  (`box-bottom`, only for the game whose plays this visit still has: `UI.lastEv`). A replay rebuilt from a box score
  (no recorded plays) gets no call.
- **A late tap asks the faster writer** (review, as both judges asked): when the tap comes less than `ST_RADIO_SOON`
  (20 s) of replay before the stretch (plays left × 550 ms, or 110 ms sped up), or the replay is sped up, the call is
  asked from kind `radiofast` (`kinds/radiofast.mjs`: radio's prompt, facts, schema and checks on the smaller, faster
  model; `stRadioPick`, `ST.radioK` remembers which kind each game's call used, `stRadioKey` gives its key). That model
  has no server-side fallback: the function's `fallbacks: "default"` is accepted there and a declined call stays
  declined. The function sends adaptive thinking for every kind; at low effort that is as close to "thinking off" as
  this area can get without editing the function. A reply that still lands late shows the lines already passed at once.
- **Status line** says why a call did not come (`ST_RADIO_WHY`: declined, budget, sign-in, offline, cut).
- **Test**: `tests/stories-radio.mjs`: the stretch rule, the facts, every check, nothing shown before its play (feed
  and box view) over 30 plays, each line right above its play, a full redraw, the whole call, a late reply, the box
  score's call, Keep, an older game and a rebuilt replay with no call; review: an early tap asks `radio`, a late one
  `radiofast` (and `stories-review` checks the pick: early, sped up, late).
- **On the phone**: Play › Watch your next game live › Radio call of the finish (any time before the end).

## C25 Press conference at big moments

- **Moments** (`stPressMoment`, the most recent wins): one of your playoff series ended (title, won, lost) while no
  other series of yours is live (playoffs and draft); a trade of yours involving an 80+ player within 7 days
  (`ST_PRESS_DAYS`) or the same offseason phase (kept in KEEP `pressmo` from the `trade` event, last 5); the trade
  deadline passed within 7 days (when the deadline rule is on); your season ended without the playoffs. Never after
  ordinary games. Review: the trade listener reads the season's kept trades before adding one (a trade right after a
  reload used to replace them) and numbers on from the last trade (after five, numbers repeated and a new trade
  reopened the last press conference).
- **Subjects** (`stPressSubjects`, up to 3): the moment itself, then the star who came in a trade or the player of the
  series (C8's facts) or your leading scorer in it, contracts ending this summer (top 2), the owner's mood in words,
  else your record and payroll, else your best young player.
- **Kinds**: `pressq` (one JSON reply: three questions, each `{ subject, q, answers: [{ tone, text }] }` with tone from
  `confident`, `honest`, `deflect`); `press` (streamed story, about 250 words, quotes only the answers picked).
  **Checked** (`stPressCheck`): a subject the game sent, each once; every tone exactly once; question 220 and answers
  200 characters; no unknown full names; up to 3 questions. Outlets are invented by the game (`ST_OUTLETS`); reporters
  are not named.
- **Shown**: Home card "Face the press" (one line and one button) only while a moment is fresh; `SHEETS.stpress`
  shows one question at a time with three full-width answer buttons (56 px), the answers already given above it, then
  "Read tomorrow's story" (Keep available). Nothing you say changes the league (the test compares players, owner and
  finances before and after). Answers are remembered for this visit (`ST.press`). Each answer button carries the
  question it answers (`data-q`), so a quick second tap cannot answer the next question too.
- **Test**: `tests/stories-press.mjs`.
- **On the phone**: make a trade for an 80+ player, or reach the trade deadline, or finish a playoff series: Home ›
  Face the press.

## C26 Film room: why you won or lost

- **Where**: your box score (slot `box-bottom`), for the games that keep their box rows (the last 12).
- **The game's numbers first** (`stFilmFacts`): each team's totals against its season average a game (its players'
  season lines over its games, scaled to the team's real points a game `t.pf`, because players traded away are missing
  and players traded in bring games elsewhere; in the offseason last season's lines `p.ls`, `stSeasonLine`, since
  endSeason empties `p.s`: before the review a box score opened in the draft compared the game with zeros), and "What stood out" by fixed thresholds: 4+ threes more or fewer, 4+ more turnovers,
  4+ more offensive rebounds, 8+ more free throws, field-goal percentage 6 points off, a player 10+ points off his
  average. The facts add every rotation player's line with his season average, the game plans, the opponent's scout
  ranks and your strategy now.
- **Kind** `film` (one JSON reply: `verdict`, `reasons`, `next: { pace, off, def }` from fixed values with `keep`,
  `note`); one game is mostly luck, no blaming players. **Checked** (`stFilmCheck`): 140 / 220 / 200 characters,
  reasons naming someone not in the game dropped, three at most, the plan only in known values. The plan is shown in
  the game's words, marked untested, with "Make it your team strategy" (sets only what it changes on `t.st`).
- **A coached game, replayed** (review: the part the builder left out). Your calls are logged without touching coach
  mode: every change of tactics, lineup or timeout redraws the coach sheet, and the existing slot `coach-side` compares
  `{ c, lock (player numbers), to }` with the last state and logs a change with its minute (`STCO.log`, `stCoSnap`),
  from the rotations at tip-off (`dayCtx()` at the sheet's first draw; a log that starts after tip-off is not used).
  `gameEnd` ties the log to the game's place in `G.log` once simGame plays it in. On that box score, "Check my calls in
  practice games" (`ACTS.stcoach`, `stCoachRun`) plays `ST_CO_N` (200) games with your calls applied at their minutes
  and 200 with the coach's (makeGame with coach on, pace as startCoach sets it, never finished, so nothing is recorded;
  chunks of 10 with a progress line), and shows the difference in margin with its standard error ("Your 3 calls:
  1.5 points a game worse than the coach's own calls over 400 practice games (200 each way; give or take 1.1, so it
  could be luck)", `stCoachWords`; "could be luck" below two standard errors). That line goes to Claude as a fact
  (`practice`), which the prompt says to quote as given and never recompute; the breakdown's key gains `:p` once the
  replays are in, so a new one is offered. Only for a game coached in this visit (the log is memory). Measured: 400
  coached practice games in about 2 s in headless Chrome here; standard error about 1.1 to 1.2 points.
- **Test**: `tests/stories-film.mjs`; `tests/stories-coach.mjs` (the log from real taps: threes before tip-off, the
  press and a timeout after the first quarter; the game tied to its box score; progress line; 200 + 200 games; a replay
  with your calls ends on threes, the press and one timeout fewer, the coach's on his own; the league unchanged; the
  fact sent equals the line shown; no replays for other games or after a reload). **On the phone**: Home › Last games ›
  a game › Film room › Why we won or lost; after coaching a game: its box score › Check my calls in practice games.

## C29 Fan mailbag

- **Where**: Office › Money, at the end (slot `office-money`; it was `office-bottom` before the menu work), under Finances where the ticket price is set; one button.
- **The game's plan** (`stMailPlan`, up to 4 letters): the last six results (pleased with 4+ wins; 2 or fewer: angry
  when fan interest `hype()` is under .45, else worried; otherwise joking); the ticket price over 115% of
  `fairPrice()` (angry) or under 90% (pleased); your moves, injuries and big games in this season's news since the last
  mailbag (`ST.mail`, this visit only; mood from fan interest); else the team. Fans' first names and descriptions are
  the game's, from its own short lists, shuffled by the bag's key (`stShuffle`): each letter in a bag has a different
  fan (verify-aiplumb; the old hash gave one bag in three the same name twice).
- **Kind** `mailbag` (one JSON reply `{ letters: [{ item, text }] }`), unsigned letters in the game's mood; may tease,
  never insult a player by name. **Checked** (`stMailCheck`): subjects it sent, one letter each, 450 characters, no
  unknown full names. New letters each week of the season (`mailbag:<season>:w<week>`), each playoff round, the draft,
  re-signing and every ten days of free agency.
- **Test**: `tests/stories-voices.mjs`. **On the phone**: Office › Fan mailbag › Read this week's letters.

## C30 In his words

- **Where**: a player's page, the "Stories" section (with C12), not for draft prospects. Label: "Claude imagining his
  words from this league's facts. Not a real interview."
- **Facts** (`AIF.voice`): on-court league facts only: this season's line (last season's in the offseason), his role
  (starter, rotation, end of the bench), styles, best and worst three ratings, development from the `G.prog` row (not
  `p.dvWhy`, which is gone after develop), awards and up to six seasons in this league, injury, contract or asking
  price, and for your players and free agents the game's mood reasons. No real seasons.
- **Kind** `voice` (streamed, about 120 words, `maxChars` 1200): first person, nothing off the court, no real career,
  nobody else quoted. Key `voice:<season>:<id>:<phase>:<two-week block>`, so a new take every two weeks.
- **Test**: `tests/stories-voices.mjs`. **On the phone**: any player's page › Stories › Hear from him.

## Regression (end of part 2)

- `CHROME=/opt/pw-browsers/chromium PORT=4800 JOBS=2 RETRY=1 node tests/run-all.mjs`: 45 of 45 passed in 2.9 min with
  no retries on the final run (an earlier run had `stories-series` fail once under load and pass on retry; it now waits
  for its sheet). `ONLY=mig` (old/v20 and old/v21 saves) passes. The new story tests take 4 to 9 s each. `fn-claude`
  passes with every new kind.
- 390x844 screenshots of every changed screen were taken and looked at (`stories-career-*`, `stories-real`,
  `stories-franchise*`, `stories-radio-*`, `stories-press-*`, `stories-film`, `stories-mailbag`, `stories-voice`).

## For the merge and other areas (part 2)

- **app.js**: the two lines for C16 above (`live-side` slot, `liveTick` event). No other area touched those lines when
  this was written.
- **Builder 1**: C12's notable test copies endSeason's Hall of Fame (17,000 / MVP / 4 All-League) and retirement-news
  (12,000 / MVP) tests in `stNotable`; if those change, change it too. C18 reads `t.hist` round codes and
  `G.owner.yrs`.
- **Builder 2**: export and backups should also carry the new KEEP kinds `career`, `plaque`, `realline`, `franchise`,
  `pressmo` (`realline` is about 15 KB a season, real-player leagues up to 2026 only).
- **Builder 4**: C13 is hidden until `real-seasons.js` defines `window.REAL_SEASONS`. It reads `champ`, `runnerUp`,
  `result`, `mvp` and `finalsMvp` per season.
- **Builder 6**: their Keep-button note from part 1 still holds; C26 offers "Make it your team strategy" for an
  untested plan, next to their tested pregame plan (C17) — both set `t.st` through the same strategy values.
- **The keep store (groundwork)**: `KEEP.open()` gives up on IndexedDB for the whole visit when the open has not
  answered within 2 s. A fresh browser profile's first open on a busy machine can take longer, and a long synchronous
  sim right after the first KEEP call can hold the answer back past the timer; everything kept in that visit then lives
  in memory only and is gone after a reload. `stories-franchise` reloads once to work around it. Worth a look in the
  merge: let a late success still set `KEEP.db` and write the memory copy through.

## Not verified (part 2)

- Every Claude reply in these tests is a stand-in. How well the real model keeps to "only the real facts given" (C12,
  C13, C18), "never hint at the ending" (C16), the fixed tones (C25) and the plan values (C26) is only known after the
  first real taps on the deploy preview. The game's checks drop malformed pieces, but cannot catch real-life facts
  written without a full name.
- Real phone hardware (all phone checks were headless Chrome at 390 px), and how long a franchise chapter takes on the
  real API.
- A franchise story across many decades: the test league has four seasons; the era rules were checked on made-up
  30-season histories.
- C13 with builder 4's real table: only a one-season stand-in was used.

## Review (independent check of all fifteen items)

Every item was re-read against its entry in `items.json` (idea, evidence, both judges' `must_fix`) and the code, then
tried in the browser: new leagues from 1990 (four seasons), 2026 (two) and made-up players (two), each through the
regular season, playoffs, draft, re-signing and free agency with every story screen opened at 390 px and every story
button tapped (stub replies for every kind); saves from `old/v20` and `old/v21`; rapid taps; a league change in the
same visit. Nothing threw and nothing was wider than the phone; the problems found are below, each fixed and tested.

**Fixed** (commits on `build/stories`):
- `6ae80a9` Names with "Jr." or initials (all checked kinds: C13, C16, C25, C26, C29; links everywhere). See Shared.
- `fdc16ca` A failed keep-store read redraws the screen instead of leaving "Looking for…".
- `7a32739` C26 film room: last season's averages in the offseason (it compared with zeros), team averages scaled to
  the team's real points a game.
- `ac3a9b0`, `bd50e87`, `20f2296` C16 radio call: a late tap or a sped-up replay asks `radiofast`; the live sheet says
  why a call did not come; no model named in comments.
- `97e2626` C25 press conference: big trades kept across a reload and numbered uniquely; one answer a question.
- `51d0ff6` C7 look-back: retirees from the careers C12 keeps.
- `6256d6d` C26 film room: coached games replayed with your calls and the coach's (the part left out).
- `230039b` C18 franchise story: the real years before the league in chapters of ten seasons or less; numbering.
- `0c008c1` A new or other league in the same visit starts without the last league's story replies.
- `458a193` `tests/stories-review.mjs`; `e131817` the coached-replay test picks calls that differ from the plan.

**New tests** (end of `LIST`): `stories-review` (names, offseason film room, radio pick, trades across a reload and
their numbering, one answer a question, look-back with a kept career, a league change dropping replies, v20 and v21
saves opening every story screen with the thinner yearbook and no errors) and `stories-coach` (the coached replays).
`fn-claude` block 10b checks `radiofast`. `stories-radio` and `stories-franchise` were updated for the new behaviour.

**Verdicts**: C3, C1, C5, C6, C8, C9, C12, C13, C29, C30 done and checked. C7, C16, C18, C25, C26 fixed in review (C16
and C26 are now complete: the faster writer for late taps, and the coached replays). Two judge notes are met only in
spirit because the code they name belongs to other areas: C5 asked to share the development card's place on Home
(that card is built into `vHome`; the preview is its own one-button card for the same two weeks), and C9 asked for one
ladder function that endSeason also uses (endSeason is builder 1's; `stLadders` copies it and `stories-awards` fails if
they disagree).

**Regression after the review**: `CHROME=/opt/pw-browsers/chromium PORT=4800 JOBS=2 RETRY=1 node tests/run-all.mjs`:
47 of 47 passed in 3.4 min, no retries (an earlier run caught `stories-coach` assuming the coach never starts on the
press; fixed in `e131817`). `ONLY=mig` (old/v20 and old/v21 saves) passes. `fn-claude` 124 checks. The walk-through
leagues (1990 four seasons, 2026 two, made-up players two) ended with no errors, no wide screens and, after the name
fix, no unknown names (before it: seven "Jr" prospects in the 2026 draft column, "J. Brown" in 1993).

**Screens looked at** (390x844, `scratchpad/shots/stories/review/`): the live radio call after a late tap, the press
conference's second question, the film room in the draft phase, the coached game's replays, the draft look-back with a
retiree, Home in the offseason and in the first days of a season.

**For the merge (added in review)**:
- **Claude replies are not per league (groundwork)**: `AI` keys carry no league id and are never cleared, so after
  opening another league (or starting one) in the same visit a built-in reply with the same key (`recap:<season>:<i>`,
  `news:…`, `scout:<season>:<id>`) shows in the new league and its Keep button saves it there. This area now drops its
  own kinds' replies on `load` and on a new league; the plumbing should do the same for every kind (or put `G.id` in
  the key).
- **Home in the offseason** can carry four story cards above Last games (yearbook, series story, retirees up to six
  rows, press conference): about 1,000 px on the phone after a title. All only after a real trigger, as the judges
  asked; merging them into one "After the season" card would be a good tidy-up once every area's Home cards are in.
- **New kind** `radiofast` (one line in `kinds/index.mjs`, a block in `fn-claude.mjs`); the only kind on a model other
  than the default, for speed only.
- **app.js**: no new lines in review. The coached-replay log uses the existing `coach-side` slot and the `gameEnd`
  event; `liveTick` / `live-side` are still the only two lines this area added.
- The commit message of `ac3a9b0` names the faster model; the rule against model names in commit messages was noticed
  after it was made, and rewriting it would need a rebase, which this worktree must not do.

## Handoff written at the end of part 1 (kept for reference)

- Add each feature as a new section at the end of `ai-stories.js`, before `window.STORIES = {…}` (add its hooks there).
  Reuse the shared pieces above: `stKept`/`stPut`/`stList`/`stNeed` for KEEP, `stFit` for the size limit, `stFolded`
  and `stLinker` for drawing, `ST_DONE` to keep something automatically, `ST_INFO`/`ST_SHOW`/`ST_SEASONED`/`ST_LABEL`
  so the scrapbook titles and redraws it. Every finished reply already gets the Keep button.
- Season facts: `await KEEP.get("season", S)` / `stKept("season", S)` (shape in foundation.md); the yearbook's
  `stYearFacts(S)` shows how to read it with a thin fallback for seasons without a snapshot. Retirees of a season are
  in `snap.retired` (C12 career stories can start there). The preseason tiers (KEEP `preseason`), the last award race
  (KEEP `awardrace`), the draft column (KEEP `draftdesk`) and kept scrapbook pieces (KEEP `scrap`, by season) are there
  for C18 (franchise decades).
- C13: read builder 4's table as `window.REAL_SEASONS?.[year]` (`{ champ, runnerUp, result, mvp, finalsMvp }`, team
  names as plain strings, result like "4-1"); hide the feature when it is absent; in tests define a small stub with
  `page.evaluateOnNewDocument`. Do not write the table.
- Kinds: one file per kind in `netlify/functions/claude/kinds/`, one sorted line in `kinds/index.mjs`, effort `low`
  for writing, streamed unless the game must check structured data (then a `schema` without length keywords). In
  `tests/fn-claude.mjs` add checks inside block 10 (before its "stories kinds registered" line) and add the kind to
  that list. New tests `tests/stories-<what>.mjs`, appended at the end of `LIST` in `tests/run-all.mjs`; copy the
  `tap`/`until` helpers from an existing story test (they wait up to 15 s, which other builders' runs on the same
  machine need).
- Ports for this area: 4800 (and 4820, 4821 for the old versions).
