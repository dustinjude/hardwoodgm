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
