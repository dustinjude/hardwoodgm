# Claude story features (builder 5: items C3, C1, C5, C6, C8, C7, C9)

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
  them). Everything is cleared on `load`, `leagueDelete`, a new league (`seasonStart` with first) and a fantasy draft.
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
- **app.js**: not edited. No new slot, event or emit line was needed; everything uses existing slots (`ai-actions`,
  `league-bottom`, `history-season`, `home-top`, `draft-top`, `draft-bottom`, `awards-bottom`) and events (`news`,
  `save`, `load`, `seasonStart`, `draftStart`, `draftPick`, `draftEnd`, `leagueDelete`).

## C3 Scrapbook

- **What**: a **Keep** button (44 px tall, with "Saves it to your scrapbook on this phone.") under every finished
  Claude reply, through the `ai-actions` slot, for every kind including other features'. After Keep the box says
  "Kept in your scrapbook (League › History)." with **Undo**.
- **Stored**: KEEP kind `scrap`, key = the reply key. Value `{ v: 1, key, kind, s (season), title, about, text, data,
  head, by, kept (ms) }`. The season comes from the key for kinds that carry it (`ST_SEASONED`), otherwise `G.season`.
  The title is the headline for headline kinds, else a label per kind (`ST_INFO`: "Scouting report: <name>", "His
  agent on <name>", "Their GM: <team>", "You asked: <question>"). `about`: a recap keeps its final score line
  ("HOU 100, ORL 101 · away · Day 12"), because box scores are pruned when the next season starts. A reply drawn from
  data (a structured kind) keeps `data` and the text of its box (`stDomText`). Kinds can draw a kept piece their own
  way through `ST_SHOW[kind](piece)`; otherwise `aiText`.
- **Where**: League › History, after the built-in sections (slot `league-bottom` with tab `history`): "Scrapbook N
  pieces", grouped by season (newest open, older folded), each row opens a sheet (`SHEETS.stscrap`) with the piece,
  its score line, "Kept on <date>, on this phone only." and **Remove from scrapbook** (asks for a second tap).
- Kinds can opt out of Keep and show their own line instead via `ST_AUTO[kind]` (the yearbook does: it is kept on its
  own).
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
  the draft phase): "Your series is over" › Read the story of the series; League › Playoffs: "Your series stories".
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
  retirement line, or "out of the league; the game kept no record"; the draft-night grade and note when kept. The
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

## For part 2 (C12, C13, C18, C16, C25, C26, C29, C30, same worktree)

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
