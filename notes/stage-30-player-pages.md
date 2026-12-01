## Stage 30: Players (the full page of a player, for anyone who ever played)

Asked for by Dustin (2026-11-30): navigation and record-keeping as complete as the best games of the genre. Only ideas
are taken; every word, look and line of code here is our own. Built on the archive (`ARCH`, Stage 28a,
`notes/stage-28-records-data.md`) and the shell (`addPage`, `pickRow`, `tbl`, links, Stage 28b,
`notes/stage-28-records-shell.md`). Files: `pg-players.js`, `pg-players.css` (new; globals start `PP_`), small edits
named below. Worked at the same time as Stage 29 (Stats, `pg-stats.js`).

### Design (written before the code)

**What I walked first (390x844, a 2016 Warriors league after ten auto-played seasons, day 30 of 2025-26).** The player
pop-up is one long column: header, facts line, development line, "Why did he change?", the six-number strip, 13 rating
bars, How he plays, shooting and advanced lines, Stories, playing time and buttons, the game log (8 games then all),
the career line, the overall chart, the career table and the playoff table (per game only), then Real life. 3,624 px:
4.3 screens. A player who has left gets the archive's plainer sheet (`AR_sheet`). Nothing on the page has sections.

**What today's page carries that must survive** (each test that reads it was found with grep; the default section must
still hold what they read, or the test is led to the section that now holds it):
- Slots: `player-top` (ai-advisors: "Why did he change?", "On your draft board"), `player-stats` (ai-stories: career
  story, "In his words"), `player-bottom` (history.js: Real life next to this league), `compare-bottom` (ai-advisors:
  "Which one helps us more?", under the side-by-side table), `deal-box` (inside the deal box), `ai-actions` (under any
  Claude reply), `player-gone` / `player-gone-bottom` (the archive's plain sheet; nobody else fills them).
- Buttons: playing time, move up / down, watch, compare (UI.cmp), commissioner edits, release (two taps), the deal box
  (sign / re-sign with year buttons, agent talks), the extension box, the prospect box (draft him), glall.
- Lines tests read: the first `p.note` holds "age N" (office-age); "Before <season>" (t22c); `.of-age` (office-age);
  "Advanced:" (t14); `.kv` (t5); "How he plays" (t28); "Career: N games" (rec-data-read, rec-data-old,
  stories-career); `.sheet h2 .lk[data-a=viewteam]` (rec-shell-links); "Game log" (t16); the overall chart `svg`
  (t9); `.hi-rt`, `svg.hi-chart`, real rows of the career table (history-real); season rows of the career table
  (fix-integ-realab); a traded season's Total row (rec-data-edge, through `slot("player-gone")`); a table on the sheet
  (rec-data-files, rec-data-read); the address `~player:id=N` with nothing else after a plain tap (rec-shell-router,
  rec-shell-lateback).

**1. The player's page** (pop-up `{ k: "player", id }`, address `~player:id=N`, for any id ever). `pg-players.js` sets
`SHEETS.player` (vSheet asks SHEETS first), so app.js's player branch and `AR_sheet` go; one function draws everyone:
a player on a team, a free agent, a draft prospect, retired, out of the league, never drafted.
- Top, always shown: name with the team as a link (or "Free agent", "Draft prospect", or why he left: "Retired after
  2031-32", "Out of the league since 2030", "Not drafted in 2029"); one facts line: position, age (a player who left:
  born and the years he played), height, the draft (in this league: "drafted 3rd by CHI in 2028"; else the real-life
  pick; else undrafted), seasons played here, contract now, Hall of Fame class, MVPs, hurt or healthy. Then one row
  of quick buttons that apply now: Add to watch list / Stop watching, Compare with... (today's UI.cmp, unchanged),
  Trade for him (another team's player while trading is open: the trade screen with him ticked), Release (your
  player, two taps as today). A player who has left gets no action, only "Compare" (to the Compare page).
- Then one swipe row of section chips that stays under the pop-up's bar while the page scrolls: Overview, Stats,
  Ratings, Games, Moves. The section is the pop-up's field `sec` (absent = Overview, so a plain tap's address stays
  `~player:id=N`); it rides in the address (`~player:id=N,sec=st`), comes back on a reload and with Back from a box
  score opened in it. Changing it keeps the chip row where the finger is. The pop-up keeps one height (88%) so it
  does not jump between sections.
- Overview (what the page opens on, and everything today's page had about now): development line and `player-top`;
  prospect box, deal box or extension box; playing time and move up / down; commissioner edits; the six-number strip;
  the rating bars and How he plays as today (for a player who has left: his last stored ratings, said to be from his
  last season, or none); shooting and advanced lines; awards grouped with counts ("All-Star, 7 times: ..."), each
  season a link once League > Seasons exists; the career line, a small career table (regular season and playoffs per
  game) and career bests; `player-stats` (Stories); for a player who has left, `player-gone-bottom`.
- Stats: a picker row (Per game, Totals, Per 36 minutes, Advanced; Regular season or Playoffs when he has playoff
  games), then one kit table: one row per season, newest first, a traded season as a Total row with one muted row per
  team under it (they stay under it whatever the sort), real seasons from before the league muted and marked "real
  life" (only the columns real data has), a Career row that always stays last. Columns after Season and Team are
  Stats > Player stats' own (`PG_statCols`), so a number reads the same in both places; the same minimums. Teams are
  `tlink` with the season; seasons link to League > Seasons once it exists. Advanced numbers use each season's league
  context (`advCtx` over that season's rows, cached per season); the Career row's PER and the rates are minutes-weighted
  means of his seasons, EWA their sum. Under it `player-bottom` (Real life) and the honest lines.
- Ratings: the chart of overall (and potential where stored) by season, and a kit table: season, team, age, overall,
  potential, the 15 named ratings. Sources: `ARCH.career(id).yr` (the archive's end-of-season ratings), the season
  under way from the league, real seasons before the league (overall only).
- Games: a season picker listing only seasons whose kept box scores can hold his games (this season and last: every
  game; older: seasons he played for your team, reached the Finals, or had a notable game), the game log of that season
  (`ARCH.gameLog`) in a kit table, each row opening the box score; his best games of that season and of his career;
  his notable games of every season (`ARCH.notable`), each opening its box score. A past season's box score opens in a
  new pop-up `{ k: "ppbox", s, d, i }` (`ARCH.box`), because `gbox` knows only the season under way.
- Moves: the contract now (and an extension), salary by season (`yr.sal`, `yr.exp`), every move (`career.tx` with
  `ARCH.txWords`, the draft too), injuries (when, what, games out), with "kept from" lines where his early seasons
  predate the records.
- Every section: "Loading…" while the archive reads (the archive draws again), plain lines when nothing is kept, never
  an empty box; a draw that throws shows one plain line (vSheet's guard).

**2. players/all "All players"**: everyone who ever played in this league (ARCH.index(); prospects and never-drafted
players without a game left out). Pickers: Per game / Totals, Who: Everyone, In the league now, Gone, Hall of Fame.
Columns: Player (name; position and years), Last team, GP, Pts, Reb, Ast (this league only), Best (best overall),
Now (Playing, Free agent, Retired, Out of the league, Hall of Fame). Search; a tap opens him. Rows cached per index.

**3. players/hof "Hall of Fame"**: every member (index entries with a class; older saves' name-only rows too), class,
years, games and points, rebounds, assists a game (real seasons before the league count, as they do for getting in),
total points, MVPs, best overall; the rule from `endSeason` in one line: retires with 17,000 career points, or an MVP,
or four All-League first teams. Replaces the menu row "hof" (History keeps its own list).

**4. players/compare "Compare"**: two players, anyone ever, each found by typing (players in the league and
`ARCH.find`); kept in the address as `a` and `b` (hidden pickers: see kit change). With both in the league: today's
side-by-side table and `slot("compare-bottom", a, b)` exactly as on the player page. Always: career or one season
(his seasons), numbers per game, best overall, awards counted, ratings where stored; the better of each pair in bold.
UI.cmp, when set, is the first player.

**5. players/watch "Watch list"**: everyone starred (`p.w`), team, age, overall, potential, this season's numbers,
contract, a Remove button per row; an empty state that says how to add one.

**6. Trade**: the other team is the kit's team picker (with arrows, every team but yours) in the trade screen's title
row, its record and conference place under it, then office.js's direction line as now. The picker's value syncs with
`UI.tradeTid` (a change clears what you asked for from the old team, as the old select did).

**7. Free agents**: everyone, on the kit, if the kit can keep every filter (position chips, Only ones I can sign),
every sort (as headings: Ovr, Pot, Age, Ask, Min, Pts, Reb, Ast), the row's words and marks, and what tests read;
otherwise left as it is, with the reason written here.

**Functions other builders may call** (details and examples after the build): `PP_secLink(id, sec, words)` (a link
that opens a player's page on a section), `PP_box(S, d, i)` (opens a box score of any kept game), `PP_awards(aws)`,
`PP_status(entry)`.

**Kit changes I expect to need (each its own "kit:" commit, documented in the shell notes)**: (a) a pop-up of
`PG_SH_OK` keeps the extra fields its `SHEETS[k].keep` lists, so the player's section survives a reload; (b) a picker
with `hide: true` is not drawn but still carries its value in the address (Compare's two players).

**What I will NOT do, and why.**
- No save-shape change, no MIGRATIONS step: the page's state is the pop-up's fields and the shell's picker memory.
- No new archive data: everything listed is stored already (careers, ratings, salaries, moves, injuries, highs,
  notable games, kept box scores). The game log of a season older than last holds only the kept games; that is said.
- No change to what any Claude feature sends; its buttons stay where today's tests find them (Overview).
- Draft and re-sign screens stay as they are. Team and League pages are the next wave's.
- No running "watched players who left": the watch flag lives on players in the league, as today.

### What was built (the record)

Commits on branch `pg/players`, cut from the tag `pg-base-1`: the design above, two `kit:` commits (`pages.js`), the
player's page, a keep-store fix found on the way, the Players pages, the trade picker, the free-agent list, then
these notes.

**Files.** `pg-players.js` (all of it; private names `PP_`), `pg-players.css`, both named in `index.html` (the
stylesheet after `ai-advisors.css`, the script right after `archive.js`; `sw.js` reads them from there). Small edits:
`app.js` (the old player branch of `vSheet` and `cmpBlock`, `glHtml`, `ovrLine`, the `glall` and `tradeteam` actions
removed; two lines in `tradeView`; the free-agent branch of `vMoves` calls `PP_faList`; one guard in `KEEP.shut`),
`archive.js` (`AR_sheet`, `AR_ht` and the slot `player-gone` removed; `AR_leftWords` kept, used here), `pages.js` (the
two kit changes, documented in `notes/stage-28-records-shell.md`).

**1. The player's page: `{ k: "player", id, sec }`** (`SHEETS.player = PP_page`; `SHEETS.player.keep = ["sec"]`).
- Anyone: `byId(id)` for a player in the league, else `ARCH.who(id)` (the index; "Loading…" while it is read; "This
  player is not in the league's records" for an id the league never had).
- Address: `~player:id=N` (Overview, so every old link and test is unchanged), `~player:id=N,sec=st|rt|gm|mm`. A chip
  tap rewrites the entry (no new history entry); Back from a box score opened in a part returns to that part
  (`UI.shStack` holds the pop-up object with its `sec`); a reload reopens the part (kit change 1). Changing part keeps
  the chip row where it was; when the row was stuck under the bar, the new part starts at its top. The row of chips
  sticks under the pop-up's bar (`top: 41px`); the pop-up keeps 88% of the screen's height whatever the part.
- Top (`PP_top`): the name and the team as a link (`tlink`), or "Free agent", "Draft prospect", or the archive's words
  for why he left (`AR_leftWords`). Facts: position; age (one more in the offseason, as everywhere), or born and the
  seasons he played; height; the draft (`e.dp`: "drafted 3rd by CHI in 2028", the team a link to it that season; else
  "drafted in 2003, pick 1 in real life"; else "entered 2003"); seasons here (`p.h` plus this one; for a player who left,
  his career's seasons); the contract (and an extension he has signed); last team, age at retirement, Hall of Fame class,
  MVPs; "healthy" or "out N games (what)". Buttons that apply now: Add to watch list / Stop watching, Compare with…
  (UI.cmp, as before), Trade for him (another team's player while trading is open: `ACTS.pptrade` opens the trade
  screen with his team and him ticked), Release (your player, two taps, as before, not in the playoffs). A player who
  has left: only "Compare with another player" (the Compare page with him first).
- Overview (`PP_ov`): the development line and slot `player-top`; the prospect box, deal box (free agent; your player
  while re-signing) or extension box; playing time; move up / down; commissioner edits; the six-number strip; the 13
  rating bars; How he plays with its two bars and note; shooting and advanced lines (this season); awards grouped
  (`PP_awards`: "All-Star, 5 times", the seasons under it, each a link to League > Seasons once that page exists);
  the career line (real seasons included, as before, and "In this league: …"); a two-row table of his numbers in this
  league per game (regular season, playoffs: the index's totals); best games (`career.hi`, singular for one); slot
  `player-stats` (Stories). For a player who has left: his ratings at the end of his last stored season (said so) and
  all 15 bars instead of the strip, then awards, career, slot `player-gone-bottom`.
- Stats (`PP_st`): picker row (ad hoc page `pp/stats`: Per game, Totals, Per 36 minutes, Advanced; Regular season or
  Playoffs when he has playoff rows). One kit table (`pp-st-<view>-<r|p>`, no paging, no search): Season (a link once
  League > Seasons exists), Team (`tlink` with the season; "Total" on a traded season's total), then Stats > Player
  stats' own columns (`SP_statCols` after Stage 29, else `PG_statCols`, without its name column). Rows:
  `ARCH.career(id).rs` / `.po` (one row per season; a season with several teams: its total, then a quieter row per team
  in the order he played for them, which stay under it whatever the sort: their sort value is the total's); his real
  seasons from before the league (`realRows`, hist.json: games, minutes, points, rebounds, assists, threes and
  shots only, the rest NaN so it draws "–"; marked "real life"); a Career row that always sorts last (`c.tot` /
  `c.totp`). Advanced: each season against its own league (`PP_advOf(S)`: `advCtx` over that season's `ARCH.players(S)`
  rows summed per player, cached per record in a WeakMap); the career row's PER and the shares are his seasons'
  minutes-weighted average, EWA their sum (said under the table). Minimums as on Player stats (FG% 3 shots a game, 3P%
  one three, FT% 1.5 free throws, per 36 and advanced 8 minutes). Under it: a key, slot `player-bottom` (Real life),
  and the honest line when some of his seasons predate the records (`c.miss`, or `e.part === 1`) with
  `ARCH.keptLine()`.
- Ratings (`PP_rt`): the chart (`PP_chart`: overall solid, potential dashed where stored, first, last and best named)
  and a kit table (`pp-rt`): Season, Team, Age, Ovr, Pot and the 15 named ratings (short headings, their words in the
  key under it). Rows: `career.yr` (end-of-season ratings, `ar-q`), today's ratings while the season is under way (or
  in the offseason for a player with nothing on record: a prospect, a rookie), real seasons' overall. Backfilled
  seasons have only the overall (dashes, said so).
- Games (`PP_gm`): a season picker (ad hoc `pp/games`, key `s`) listing only seasons whose kept box scores can hold his
  games (`PP_gmSeasons`: this season and last keep every game; older seasons keep your team's games, the Finals and the
  notable games, so a season is listed when he played for your team that season (`G.history[].ut`), for a team in that
  season's Finals (`G.poHist`), or had a notable game). The log (`ARCH.gameLog(id, S)`) in a kit table (`pp-gl`, ten a
  page): game (won or lost, vs / at, score, "day 30", "play-in", "playoffs, day 3"), Min, Pts, Reb, Ast, Stl, Blk, FG,
  3P, FT, TO, +/−; a row opens the box score (`gbox` for this season, `ppbox` for another). Best games: that season's
  and its playoffs' (`yr.hi`, `yr.hip`), his career's (`career.hi`, `.hip`) with the season. Big games: every notable
  game of his career (`PP_notable`: `ARCH.notable(S)` for each season he played, cached per player), each opening its
  box score.
- Moves (`PP_mm`): the contract now; salary by season (`yr.sal`, `yr.exp`, kit table `pp-sal`); every move
  (`career.tx` in `ARCH.txWords`, with `ARCH.dayName`; his draft from `e.dp` when no move says it); injuries
  (`career.inj`: when, what, games out, team); "Moves and injuries are kept from <season> on" when his career started
  before the archive did.
- A box score of another season: pop-up `{ k: "ppbox", s, d, i }` (`SHEETS.ppbox`, `addr: true`), from `ARCH.box`,
  team names as they were (`teamThen`), the game's own `boxTable`; "not kept" said plainly. `ACTS.ppbox` opens `gbox`
  for this season, Stage 29's `spbox` when it is there, else `ppbox`.

**2. Players > All players (`players/all`).** Pickers: view (`v`: `pg` Per game, `tot` Totals), who (`w`: `all`
Everyone, `now` In the league now, `gone` Gone, `hof` Hall of Fame). Rows (`PP_allRows`, built once per index Map):
every entry of `ARCH.index()` with a game in this league (`e.t[1] > 0`), plus players on a team or free agents now
who have not played yet; prospects and never-drafted players without a game are left out. Columns: Player (name;
position and years, first season's start to last season's end, "2015–2031"), Team (now, or the last he played for,
`tlink` with that season), GP, Pts, Reb, Ast (this league's regular season, `e.t`: per game or totals), Best (best
overall in a season, `e.peak`), Now (Playing, Free agent, Retired, Out of the league, Not drafted, Not picked, Hall of
Fame). Search by name; Hall of Fame rows gold, your players tinted; a tap opens his page. Starts sorted by games (per
game) or points (totals). "Loading…" while the index is read; the "kept from" line for an older league.

**3. Players > Hall of Fame (`players/hof`, menu row `hof`).** Every index entry with a class (`e.hof`), plus rows of
`G.hof` that match no entry (older saves: name, class, games, points, MVPs only; the name a link when exactly one known
player has it). Columns: Player, Class (the season after which he went in), GP, Pts, Reb, Ast (a game, career with real
seasons, `e.c`, as the rule counts), Points (career total), MVP, Best. The rule, read from `endSeason`: he retires with
17,000 career points (real seasons before the league count), or with an MVP or four All-League first teams in this
league. The menu's "Hall of Fame" row (`hof`, which went to League > History's list) now opens this page; History keeps
its own list for the League builder to tidy.

**4. Players > Compare (`players/compare`).** Pickers: `a`, `b` (hidden: kit change 2; ids of any player ever, checked
against the archive), `y` (Career, or a season either of them played). Each player is found by typing (`PP_find`:
players in the league by name, best first, then `ARCH.find` for those who left; the hits are repainted in place as you
type, the keyboard stays). With both in the league: "Today", `PP_cmpTable(a, b)` (today's table: overall, potential,
age, this season's points, rebounds and assists, every rating, the better in bold) and `slot("compare-bottom", a, b)`
(the Claude button, its key `compare:<a>:<b>:<season>:<phase>` as on a player's page). Then for anyone: a kit table of
the chosen numbers (`PP_cmpLine`: career from the index's totals here, or the season's total row from
`ARCH.career`), per game, shooting, overall, potential, best overall, MVPs, All-League teams, All-Star games, age, and
the 15 ratings (now or at the end of that season); the better of each pair in bold (fewer turnovers and a younger age
count as better; games and minutes are not judged). `UI.cmp` (Compare with… on a player's page) is the first player
when none is chosen. On a player's page the side-by-side table (as before) now ends with "Open both in Compare".

**5. Players > Watch list (`players/watch`).** Everyone with `p.w` (players in the league; a player who retires leaves
it, said under the table). Columns: Player (team or Free agent or Prospect, position), Age, Ovr, Pot, GP, Pts, Reb, Ast
(this season's, last season's in the offseason, per game), Contract (salary to its last season), Remove
(`ACTS.ppunwatch`: `p.w = 0`, saved). Empty: "Nobody is on your watch list yet", and how to add one.

**6. Trade.** `tradeView` (app.js) calls `PP_tradeSync()` first and `PP_tradeHead(o)` for its title row. The picker is
an ad hoc page `players/tradewith` (key `t`: every team but yours, sorted by name, arrows that go round). Its value
and `UI.tradeTid` follow each other (`PP.tw` remembers the value last shown: a different value in `PG_Q` means the
player chose it, so it becomes the other team and what was asked for from the old team is cleared). Under it: "<team>:
W–L, 3rd in the East, 6–4 in the last 10." (last ten from `G.sc`; in the offseason "last season" and no last ten), a
link to their roster, then office.js's direction line (slot `trade-team`) as before. Trading closed: the screen says so,
as before, without the picker.

**7. Free agents.** `vMoves` (app.js) builds the pool with its own rules (`can`, `shortBy`, Only ones I can sign) and
calls `PP_faList(pool, can, shortBy)`: the Show chips (Only ones I can sign, All, Guards, Forwards, Centers: the same
actions `faonly` and `lpos`), then one kit table `pp-fa` of every free agent (ten a page to start; search). Columns:
Player (as before: name, OUT tag, MVP star, position, age, style, price to you and years, "✓ You can sign him" or "Needs
$X more cap room"), Ovr, Pot, Pts, Reb, Ast, then Ask (cheapest first on the first tap), Age (youngest first), Min. The
old Sort chips (Overall, Potential, Youngest, Cheapest, Points, Rebounds, Assists) are these headings; Overall,
potential, points, rebounds and assists stay in view at 390 px (phone-screens checks it). Draft and re-sign screens are
unchanged.

**Functions other builders may call.**
- The page: `UI.sheet = { k: "player", id, sec }`, or any `plink(id, name)`; `sec`: `st` Stats, `rt` Ratings, `gm`
  Games, `mm` Moves (absent: Overview). From HTML: `PP_secLink(412, "gm", "his games")` (a link that opens his page on
  that part; plain text when nobody with that id can be opened).
- A box score of any kept game of any season: `PP_box(2031, 40, 2)` from code, or a row/button with
  `data-a="ppbox" data-s="2031" data-d="40" data-i="2"` (this season: `gbox`; Stage 29's `spbox` when it exists; else
  `ppbox`).
- `PP_awards(aws)`: `[[season, label]]` grouped as a list ("All-Star · 5 times" and the seasons), seasons linked to
  League > Seasons once it exists. `PP_status(entry)`: "Playing", "Free agent", "Retired", "Out of the league",
  "Hall of Fame"... for an index entry. `PP_cmpTable(o, p)`: today's side-by-side table of two players in the league.
- Pages: `go("players/all", { v: "tot", w: "gone" })`, `go("players/hof")`, `go("players/watch")`,
  `go("players/compare", { a: 12, b: 345, y: 2031 })`.

**Words.** Page names: All players, Hall of Fame, Watch list, Compare; parts: Overview, Stats, Ratings, Games, Moves;
headings: Seasons, Ratings by season, Game log, Best games, Big games, Contract, Salary by season, Moves, Injuries, Side
by side, Today. None of the labels the plan rules out (`pg-players-pages` reads every page for them at 390 and 320 px).
Short headings have their words in a key under the table (ratings) or as tips (`tip`) and in the notes under each
table. The look is the game's own: its fonts, tokens and chips; the bars and the strip as before; light and dark.

**Tests** (`tests/run-all.mjs`, 137 now: three appended at the end of `LIST`). Each fails on the starting code
(`pg-base-1`, served from a copy on a scratch port: `pg-players-kit` fails in both parts, the other two stop at their
first check because neither the page nor the pages exist).
- `pg-players-kit` (about 10 s): kit change 1 (a part in the address comes back; other fields are dropped; an unknown
  part opens on Overview; `k` cannot be overwritten; a pop-up without `keep` keeps nothing more; any built-in pop-up drawn
  by a feature can name fields) and kit change 2 (a hidden picker is not drawn, carries its value in the address, falls
  back to its default for a value not among its choices, and comes back with a reload).
- `pg-players-page` (about 35 s): a 2016 league with two archived seasons, a third under way and a trade forced in the
  first. The page from a roster row with its old address; five chips; the facts line; Overview's pieces; your player's
  buttons. Stats: every season's games and points a game against the archive's own `ar-p` rows (and this season's
  against `p.s`), newest first, career last; totals: the career row equals the sum of the seasons and the index;
  advanced: 2016-17's PER worked out independently from that season's rows; a reload keeps the part. The traded
  season: Total then each team in order, adding up, and staying under its total when sorted by points. Ratings:
  overall, potential and three-point shot against `ar-q`; the chart. Games: this season's log has every game and adds up
  to his points and rebounds (`p.s`); a game opens `gbox` and Back returns to Games; last season's log has every regular
  season and playoff game (`ar-p`) and opens `ppbox` from the archive. Moves: every move on record (counted in `ar-t`
  and `G.ar.tx`), the trade with its day; salary by season against `ar-q`. A retired player: why he left, his career,
  no action, only Compare; his four other parts draw. An unknown id. A free agent's deal box; another team's player:
  Trade for him (the trade screen with him ticked). 390 and 320 px: nothing wider than the screen in any part. A
  brand-new league: every part says what there is. A browser without IndexedDB (the name throws): every part and the
  new pages draw (this check found the keep-store fix).
- `pg-players-pages` (about 25 s): a 2016 league after three seasons. All players: count equals the index's entries
  with a game (or on a team now), Gone, a former player's games and points a game against his entry, a tap opens him.
  Hall of Fame: the rule, the menu row, every member, a member's numbers against his entry. Watch list: empty state,
  starred from his page with his numbers, Remove. Compare: two players found by typing, today's table and the Claude
  button keyed first then second, the address, career points a game against the index with the better in bold, a reload,
  a former player against one in the league (no Claude button), one season. Trade: the picker with arrows, record,
  place and direction, the next arrow clears what you asked for, Trade for him sets the picker. Free agents: every one
  (not 80), Ask cheapest first, Age youngest first, the position chip, Only ones I can sign, the search box. Every page
  at 390 and 320 px without sideways scroll or a borrowed label.
- Existing tests led to where the player now finds what they read (what each protects is unchanged): `t15` and
  `engine-playin` (the game log: Games), `t31` (slot `player-bottom`: Stats), `history-real` and `fix-integ-realab`
  (Real life and real seasons: Stats; real rows are `tr.pp-real`, the season in the first cell's name), `rec-data-edge`
  (the traded season: Stats, read from the page; its check for "1 blocks" no longer counts "2.1 assists" as a count of
  one), `phone-screens` (box score, player, one of his games: Games), `t24` (the free agents' sorts: headings),
  `click` (free agents: all rows before tapping the 41st), `fix-nav-pages` and `rec-shell-bars` (the Players group's
  chips: seven now, eight while re-signing, one row that swipes and fades at its right edge; the lists of each offseason
  step name the four new pages after the built-in ones). Nothing else changed in existing tests.

**Measured** (headless Chrome at 390x844, the processor slowed six times; a 2024 Celtics league after thirty
auto-played seasons, 2053-54 day 30, 3,015 players in the index; from the action to the next frame painted, lowest /
middle / highest of seven). The page's own drawing (its HTML) takes 2 to 15 ms of these; drawing the screen behind a
pop-up (Home, about 50 ms) is part of every full drawing.
- Opening the page (a full drawing, from no pop-up): a 19-season player in the league, Overview 86 / 125 / 152, Stats
  100 / 135 / 192, Ratings 112 / 120 / 215, Games 116 / 122 / 134, Moves 91 / 134 / 186; a 22-season retired player
  Overview 64 / 81 / 100, Stats 117 / 120 / 143, Ratings 115 / 119 / 132, Games 102 / 108 / 212, Moves 85 / 113 / 132.
  For comparison, on the same league saved at 2029-30 and a six-season player, measured the same way (JS of the page,
  then the full drawing to the next frame), the old pop-up of the starting code took 115 to 142 ms in the middle of
  five runs, the new page 91 (Moves) to 143 (Ratings): no slower to open. The first visit to a player reads his
  archive records: 66 to 90 ms more, once.
- Another part (only the pop-up's page drawn again): 70 / 77 / 113 (a full drawing would be about 135).
- Stats, sort by points (a 19-season table, no paging): 56 / 70 / 104. Games, the log's next page: 35 / 36 / 65.
- Pages (from Home): All players 62 / 73 / 97 (3,015 entries, ten a page), Hall of Fame 49 / 75 / 123, Compare 54 / 59 /
  102, Watch list 26 / 28 / 32, Free agents 57 / 69 / 112, Trade 59 / 65 / 123. All players: sort by points 38 / 45 /
  74, next page 35 / 38 / 53. Free agents: sort by Ask 30 / 48 / 73.
- Against the targets (a page under 100 ms, a sort or page turn under 60): pages and page turns meet them; the
  player's page opens in about the time the old pop-up took (over 100, because the screen behind is drawn too: app.js's
  `render()` draws everything on every tap, which this stage does not change); a sort of a whole career's table takes
  about 70 ms in the middle (it shows every season on one page, 540 cells, where Player stats shows ten rows).

**Runs.** Full regression (`JOBS=2 RETRY=1`, the other builder's tests on the same four processors): 135 of 137 in
13.2 minutes, no second tries needed; the two that failed (`fix-nav-pages`, `rec-shell-bars`) counted the Players
group's chips (three, four while re-signing) and failed both tries, as they must once the group has four more pages;
they were led to the new count (see Tests) and pass. A second full run on the final code: 137 of 137 in 12.7
minutes, `rec-data-read` passing on its second try (its check expects exactly one move for the player it traded,
and in that random league a computer team moved him again on day 17 of 2017-18; this stage does not touch what the
archive records). `ONLY=mig,t26,t27`: 3 of 3; `tests/mig.mjs 4521` (saves made on v21): no errors, "25 pages of 87 rows" in
each save; `node tests/test.mjs 2016 2`: 102.8 and 105.6 points a game, no errors, save 371,462 bytes (the engine was
not touched). By hand: every part of a player on your team, a free agent, a prospect, another team's player and a
retired player, and every Players page, in the regular season, the playoffs (start and a round in), the draft,
re-signing, free agency and the next opening day: all draw, nothing wider than 390 px, no "NaN" or "undefined".

**Known limits.**
- Not seen on a real iPhone. The sticky row of parts under the pop-up's bar was checked in Chrome only.
- The career row's PER and shares (Advanced) are his seasons' minutes-weighted average, EWA their sum; Stage 29 shows no
  career PER on its pages. Both are stated where they appear.
- Real seasons from before the league have only games, minutes, points, rebounds, assists, threes and shots (hist.json);
  the other columns show "–", and Advanced shows them without numbers. They are regular season only.
- The game log of a season older than last lists only the kept games (your team's, the Finals, big games): the picker
  offers such a season when it can hold one of his games, and says so when none was kept after all (a Finals team he
  did not play for in the Finals, for one).
- A box score of a past season opens in `ppbox` (this file). Stage 29 builds `spbox` for the same thing; `ppbox`
  already hands over to it when it is there, and one of the two can go at the merge.
- The watch list holds players in the league only, as the flag always did: a watched player who retires leaves it.
- The Compare page's Claude button appears only when both players are in the league, as today's (it reads their live
  ratings and contracts); for anyone else it shows the numbers only.
- The free agents' Sort chips became headings; a tap on a heading sorts, a second turns the order round, as on every
  kit table. The position chips and Only ones I can sign are as before.
- History's own Hall of Fame list stays on League > History (the League builder tidies that page); the menu's "Hall of
  Fame" row now opens Players > Hall of Fame.

**What is left (for the next stages).**
- Season links: every season on the player's page and in awards is `pglink("league/seasons", …, { s })`, which lights
  up when the League builder adds that page; team links carry the season (`tlink(tid, ab, S)`) for the Team builder.
- One box score pop-up for past seasons (`ppbox` or Stage 29's `spbox`) at the merge.
- If drawing the screen behind a pop-up is ever skipped when only the pop-up changes (app.js `render()`), every
  pop-up, this page included, would open in about half the time.

**For the merge** (lines touched outside `pg-players.js`, `pg-players.css` and the new tests, by the starting tag's line
numbers):
- `app.js`: `tradeView` (1706: one line added at its top; 1714: the "With" select replaced by `PP_tradeHead(o)`), `KEEP.shut`
  (2306: the `indexedDB` check inside a try), `vMoves` free agents (2824 and 2829 to 2831: the pool, and `PP_faList`
  instead of the list bar, note and table), `cmpBlock` (2904 to 2908, removed), `ovrLine` (2928 to 2934, removed),
  `glHtml` (2954 to 2959, removed), `vSheet`'s player branch (2981 to 3010, removed: `SHEETS.player` draws it), `act`
  (3402 `glall`, 3435 `tradeteam`, both removed). `RLAB`, `realRows`, `gameLog`, `playerRows`, `releaseBtn`, `dealBox`,
  `extBox`, `prospectBox`, `styleOf` are used from pg-players.js and stay.
- `archive.js`: lines 616 to 654 (the plain sheet: `AR_ht`, `AR_sheet`, its slot) replaced by a two-line comment over
  `AR_leftWords`, which stays.
- `pages.js`: `PG_shDec` (one line: `SHEETS[k].keep`), `pickRow` (the filter: `!pk.hide`), each with a comment. Two
  `kit:` commits; documented in `notes/stage-28-records-shell.md` ("Kit changes made by Stage 30").
- `index.html`: one stylesheet line after `ai-advisors.css`, one script line after `archive.js` (Stage 29 adds
  `pg-stats.js` at the same place: keep both, either order).
- `tests/run-all.mjs`: three names at the end of `LIST`. Existing tests changed: `t15`, `t24`, `t31`, `click`,
  `engine-playin`, `fix-integ-realab`, `history-real`, `phone-screens`, `rec-data-edge`, `fix-nav-pages`,
  `rec-shell-bars` (see Tests). Stage 29 adds Stats pages: the last two may count that group's chips too (merge by
  hand: each group's own count).
- `CLAUDE.md` (a file bullet, the test count 134 to 137, a Testing bullet), `NOTES.md` (one line),
  `notes/stage-28-records-shell.md` (the kit section), `notes/stage-28-records-data.md` (a note over the plain sheet).
- Stage 29 renames `PG_statCols` to `SP_statCols`: `PP_statCols` takes either, whichever exists.

### Re-check (an independent second pass over the finished stage)

Done by a fresh reader who trusted nothing in the builder's report: the diff from `pg-base-1` read whole (`pg-players.js`
and `.css`, every line touched in `app.js`, `archive.js`, `pages.js`, and each changed test line by line), then every
page tried in the running game and every number recounted by another route than the page's own code. Two commits:
`e2f2c16` and `a312c9f`, then these notes. Nothing in the save changed; no `MIGRATIONS` step; no archive or kit change.

**Leagues used.** A 1990 Bulls league and a 2016 Warriors league, each auto-played thirteen seasons and 30 days into the
fourteenth (1990: 562 players in the league, the archive from 1990 to 2002; 2016: 939 in All players, 34 in the Hall of
Fame); the builder's thirty-season 2024 Celtics league (copied) for timings; new leagues from 1990, 2016 and an invented
2026 league played through every phase; saves from old/v20, old/v21 and the starting code (below).

**Recounted by another route, and right** (scripts kept outside the repository; what they found is in
`tests/pg-players-recheck.mjs`):
- Stats, all four views and both phases: 1,366 season rows of 34 players in the two leagues against the league's own
  season lines (`p.h`, `p.hp`, and `p.s` for the season under way: not the archive the page reads): games, minutes and
  every count equal in Totals; per game, per 36 minutes and the shooting percentages with their stated minimums (3 shots,
  1 three, 1.5 free throws, 8 minutes a game) equal; the career row equals the sum of his seasons here. (Rounding is the
  kit's, as on Stats > Player stats: 0.95 shows 0.9.)
- Traded seasons: 20 players (ten a league): the Total row is the sum of the team rows, each team row equals its own
  `ar-p` row, in the order he played for them; sorting every column both ways keeps each team row under its total, the
  career row last and blanks last.
- Advanced: PER, true shooting, usage and wins added of three retired, traded players, six seasons each, equal Stats >
  Player stats for the same season (the same number in both places, as promised).
- Ratings: every archived season of 16 players (age, overall, potential, three-point shot) against `ar-q`, and overall
  against `p.h`. Moves: every move against `ar-t` and the season under way's `G.ar.tx` (in `ARCH.txWords`), every injury,
  and salary by season against `ar-q`.
- Games: this season's log against `gameLog()` and `p.s` + `p.ps` (count and points); last season's log against that
  season's `ar-p` games (one more when he played the play-in game, which the log lists and labels, as the old log did);
  an older season holds at least every game he played for your team; season bests against `ar-q`'s best games.
- All players: every one of 939 rows' games, points, rebounds and assists against a sum of every season's `ar-p` rows
  plus the season under way; the count; Everyone / In the league now / Gone / Hall of Fame; every column sorted both ways.
- Hall of Fame: every member against `G.hof` (class, games, points, MVPs). Compare: career games, points, rebounds,
  assists and shooting against the same independent sums. The trade picker: both arrows go round at both ends, record,
  place and last ten as Standings has them.
- Every part of nine kinds of player (yours, the longest career, another team's, a free agent, a prospect, a rookie, a
  retired player, one nobody signed, one never drafted) and every Players page, in nine states (a new league on day 0,
  opening day after two seasons, day 30 after a forced trade, the playoffs' first day and second round, the draft,
  re-signing, free agency, the next opening day): 2016 at 390 px, 1990 at 320 px and an invented league; no page error,
  no "NaN" or "undefined", nothing wider than the screen, no button or chip under 44 px.
- Old saves: v20 and v21 saves of five phases moved in (as `tests/mig.mjs` does); five leagues made on the starting code
  (`pg-base-1`), one per phase, then the same browser at the same address on this code (an upgrade in place); a v21
  league of four seasons upgraded in place the same way. Every part and page opens; "Kept from …" and "Moves and
  injuries are kept from … on" appear where the records start late.
- A browser without IndexedDB (the name throws), new and after two seasons; a league exported, imported into a fresh
  browser, a second league started, the first deleted: every part and page each time.
- Back through page, player, part, box score; a reload on every page (its pickers come back) and on a player's part and
  a past box score; Trade for him (the pop-up's entry becomes the trade page; Back returns to the roster) and a double
  tap on it; the menu's search ("hall", "retired", "former", "everyone", "all time", "compare", "watch", a former
  player's name) finds the new pages and players who left; dark mode; 320 px. No label the plan rules out, and the look
  is the game's own.
- The three builder's tests fail on the starting code; the eleven changed tests lead to where each screen now is and
  keep every check (the chip counts follow the four new pages; nothing was loosened).

**Found and fixed.**
1. Advanced, a real-life season from before the league: true shooting and turnover rate showed "-1.0" (the game's "no
   attempts" value: the real seasons have no free throws or turnovers). Now a dash, like the other unknown numbers.
2. Choices followed you from one player to the next: the Playoffs choice on Stats, and the season chosen on Games (the
   next player's page opened on, say, 2023–24 because it was in his list too). Each player now keeps his own (`PP_mine`);
   another player opens on his regular season and his newest season; Back to the first finds his choice. The view (per
   game, totals…) stays for everyone, as a way of reading.
3. The Games season picker ran newest to oldest, so its arrows went the other way from every other season picker of the
   game (‹ to a newer season). Now oldest to newest, opening on his newest: ‹ goes back in time.
4. Sorted by team, All players put free agents (no team to show) first; now after every team, either way. The same for
   the team columns of Ratings, Salary by season and Injuries.
5. The career line on Overview left out the season under way (from `p.c`), while "In this league" next to it counted
   it, and a rookie had no career line at all until his first season ended. Both now count it (the index's live line).
6. Compare: the table of the two was wider than the screen: the second player's numbers were half cut at 390 px and gone
   at 320. The names and the longer labels now wrap; both columns are in view at 320 px.
7. An older league whose records start late: All players' "Gone" said "Nobody has left the league yet" and "Hall of
   Fame" said nobody was in (a v21 league upgraded after four seasons had fourteen members). Now: nobody who left is on
   record, with the "kept from" line; the Hall of Fame page lists the members from before. That page says those members
   show what was kept then.
8. Words: All players also lists everyone in the league now (it said "everyone who has played a game"); Best is "in a
   season he played" (the index's best overall counts seasons he played: a fringe player's Ratings can show a higher
   overall in a season he spent on a bench without a game); the Hall of Fame says Pts, Reb and Ast are a game and Points
   the career total; a game log with a play-in game says so; a draft prospect's Moves no longer says earlier moves are
   unknown; Compare's search shows no stray dot before a former player's status.
9. The free-agent list's call in `app.js` is guarded like the trade screen's two calls (`typeof PP_faList`).

**The new test, `tests/pg-players-recheck.mjs`** (about 15 s, last in `LIST`; 138 tests now): points 1 to 7 above, as a
player meets them. On the builder's last commit (`0aabfb6`) eight of its ten checks fail (not the ‹ arrow moving one season,
nor the first player's own choice after Back); on the starting code it stops at its first check.

**Measured again** (headless Chrome, 390x844, the processor slowed six times, the thirty-season league, 2053-54 day 30;
from the action to the next frame, lowest / middle / highest of seven; the machine shared with the other re-check):
- Opening the player's page from Home: a 19-season player 90 / 140 / 175 ms (Overview) to 125 / 147 / 210 (Stats); a
  22-season retired player 78 / 89 / 125 (Moves) to 136 / 152 / 239 (Stats). The starting code's pop-up for the same two
  players, measured the same way on the same league: 99 / 123 / 140 and 87 / 99 / 128. Of the new page's time the page
  itself is 4 to 7 ms of script; drawing Home behind it is 37 ms of script and about 58 to the frame (`render()` draws
  the whole screen for every pop-up). The target of 100 ms is missed by the same margin the old pop-up missed it.
- Another part: 68 / 80 / 127. Stats sorted by points: 52 / 60 / 118. The game log's next page: 21 / 34 / 76.
- Pages from Home: All players 59 / 67 / 123, Hall of Fame 52 / 58 / 88, Compare 49 / 54 / 97, Watch list 21 / 39 / 50,
  Free agents 34 / 76 / 134, Trade 55 / 115 / 145. All players sorted 30 / 42 / 79, its next page 15 / 36 / 47; Free
  agents sorted by Ask 23 / 32 / 56.
- These were taken on the builder's last commit while the machine was quiet. On the final code, later, with the other
  re-check's tests running, every number was 10 to 40% higher, Home's own drawing included (58 then, 70 to 100 now); timed
  in turns against the builder's last commit on the same league (the middle of nine, Home, then a 19-season and a
  22-season player on Overview, Stats and Ratings), the two are within the noise of each other: builder 70 | 138 218 195
  | 102 175 172 and 93 | 168 193 211 | 119 175 225; re-checked 100 | 177 202 235 | 131 166 217 and 73 | 150 145 157 | 99
  138 215. The re-check's changes add no measurable time.

**Checked and left as it is.**
- Opening the player's page takes over 100 ms on a slowed processor because `render()` draws the screen behind every
  pop-up; skipping that is a change to how the whole app draws, for a later stage (it would halve every pop-up).
- Players who left before the records in a v20 or v21 league are not in the archive's index unless something kept their
  id (a story's career record, a legends list): All players, Compare and the menu's search cannot find them; the Hall
  of Fame page lists the members among them by name (the archive's stated limit, `notes/stage-28-records-data.md`).
- The game log counts the play-in game (labelled), where Stats counts only the regular season and playoffs.
- A quick second tap on a game in the log can land on a player's row of the box score it opened (the shell's known limit
  for rows that open pop-ups).
- Not seen on a real iPhone or in Safari.

**For the merge, on top of the builder's list.** `app.js`: the free-agent line of `vMoves` (the `typeof` guard on the
line the builder already changed). `tests/run-all.mjs`: one more name at the end of `LIST`. `CLAUDE.md`: the test count
(138) and the Players testing bullet. Nothing in `pages.js`, `pages.css`, `archive.js` or `index.html`.

### At the merge with Stage 29

- One pop-up for a kept game of a past season: Stage 29's `spbox`. `SHEETS.ppbox` now only draws `spbox` (so an address or a tap written as `ppbox` still works) and `ACTS.ppbox` / `PP_box` open `spbox`; this file's own copy of the box score was removed. `tests/pg-players-page.mjs` expects `spbox` there.
- Full regression on the merged code (`JOBS=3 RETRY=1`): 143 of 144 in 10.3 minutes; the one failure was that `ppbox` check, fixed as above. `pg-stats-players` failed once on its "moved player is one row" check and passed on its second try, then six times in six alone.
