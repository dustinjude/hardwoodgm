# Claude story features (builder 5: items C3, C1, C5, C6, C8, C7, C9)

To be folded into NOTES.md as a stage entry. Everything lives in `ai-stories.js` / `ai-stories.css` and new kind files in
`netlify/functions/claude/kinds/`. No change to the save shape: every kept piece is in KEEP (IndexedDB database
`hardwoodgm-keep`), so no `migrate()` step or MIGRATIONS entry was needed, and old saves load as before.

Rules kept throughout: Claude only writes; the game decides every result, rank, tier, grade, odds figure and pick
before Claude is asked, and the screen shows the game's own numbers next to Claude's words. Claude is asked only on a
tap and gets only that feature's facts. Prompts keep `NO_REAL` and `PLAIN` and say what the game decided.

## Shared pieces (ai-stories.js, section "shared")

- `ST` – memory: `cache` (KEEP values read for this league, `"<id>|<kind>|<key>"` → value or null), `scrap` (the
  scrapbook map), `unknown` (names the game didn't know, see below), `odds`, `ed`.
- `stKept(kind, key)` – a KEEP value for the current league: `undefined` while it is read (the screen re-renders once
  it arrives, through `stRender()`), `null` when there is none. `stPut` / `stDel` write through the cache. The cache
  is cleared on `load`, `leagueDelete`, a new league (`seasonStart` with first) and a fantasy draft start.
- `stRender()` – one full render on the next tick, keeping scroll and anything half typed in the assistant GM box;
  skipped while a live or coached game sheet is open.
- `stFit(kind, facts, trims)` – trims the facts until `JSON.stringify({kind, facts})` is at most 15 000 characters
  (the function refuses bodies over 16 000), or returns null.
- `stParse(text)`, `stFolded(text, link, more)` – a reply as headline + sections (short lines without an end stop are
  headings); the first section open and the rest folded (`<details class="st-fold">`), or (`more`) the first
  paragraph and then "Read more".
- `stLinker(key, extraNames)` – returns a function that escapes one line of a reply and links names the game knows:
  players still in the league open their page (`data-a="player"`), teams open their roster (`stteam`, which closes
  the sheet). Capitalised two- or three-word names it doesn't know (not players, Hall of Famers, teams, regions or the
  names in the facts) are logged once per reply in `ST.unknown` and with `console.info` (not an error); the tests
  check that log. A stop list keeps headings and basketball words out of it.
- `stWatch(key, done)` – polls a reply every 500 ms (up to two minutes) and calls `done(r)` once it finished.
- `window.STORIES` – test hooks.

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

- **Kind** `yearbook` (`kinds/yearbook.mjs`): streamed prose, effort `low`, `maxChars` 9000. Prompt: a headline, then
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
  (slot `league-bottom`, above the Scrapbook).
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

- **Kind** `preseason` (`kinds/preseason.mjs`): streamed prose, effort `low`, `maxChars` 9000. Prompt: a title, then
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
- **Where**: Home (slot `home-top`) while `G.phase === "regular" && G.day < 14`, section "Season preview". Kept
  automatically when finished (`ST_DONE.preseason`, KEEP `preseason` [season] `{ v, s, tiers, ratings, last, notes,
  yours, title, intro, text, made }`), so after a reload it is shown again without a call; it also has the Keep button
  for the scrapbook (the piece carries the tiers so it is redrawn the same way). The season's sheet in History adds
  "Read the preseason preview again" (`SHEETS.stpv`), which shows each team's final record next to its note. The
  yearbook sends the tiers (C1).
- **Test**: `tests/stories-preseason.mjs` (in run-all). `tests/fn-claude.mjs` case 10.
- **On the phone**: start a league (or a new season): Home shows "Season preview" for the first two weeks › Read the
  season preview. After the season: League › History › the season › Read the preseason preview again.
