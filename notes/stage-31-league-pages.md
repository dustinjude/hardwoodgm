## Stage 31: League (every season of the league, kept and shown)

Asked for by Dustin (2026-11-30): the game's navigation and record-keeping as complete as the best games of its kind.
Built on the archive (`ARCH`, `notes/stage-28-records-data.md`) and the shell (`addPage`, `pickRow`, `seeAlso`, `tbl`,
`plink`, `tlink`, `pglink`, `notes/stage-28-records-shell.md`). Only ideas were taken; every label, sentence and line
of code is our own, and the look is the game's own. Files: `pg-league.js`, `pg-league.css` (private names `LP_`).
Worked at the same time as Stage 32 (Team, `pg-team.js`).

### Design (written before the code; the record of what was built follows it)

**What I walked first** (390x844, a 2016 Warriors league auto-played ten seasons, day 31 of 2025-26). League has six
chips: Standings (2.4 screens: two conference tables on the kit, the season under way only), Scores (one day at a time
with Earlier / Later, this season only, 2.0 screens), Teams (power rankings in a plain table, 2.0), Awards (the live
races, All-Stars, the race column of the stories; 2.6), Playoffs (this season's bracket only) and History (4.3 screens:
a season-by-season table of four columns whose row opens the season pop-up; the Hall of Fame as 40 plain rows; a line
to Records; then the stories' Yearbooks, Hall of Fame plaques and Scrapbook). The season pop-up (`vSheet` "season")
is one list: champion, MVP and his line, Finals MVP, the other awards, the three All-League teams, All-Defensive,
All-Rookie, the top five of the draft, the All-Star score and MVP, your season; then slot `history-season` (Season in
review button, Yearbook, the preseason preview again, the draft looked back on, What really happened / real life). The
season review (`SHEETS.review`, history.js) opens by itself at the draft and from the offseason steps: champion and the
Finals, Finals MVP, your season (record, conference place, how far, the owner's verdict), awards with your players
marked, retirements (yours first, with Honor him), contracts ending and your draft picks (the offseason only), real
life, "On to the draft", slot `review-bottom`. Nothing shows a past season's standings, bracket, scores, draft,
transactions, news, head-to-head or league payrolls, although the archive now keeps all of them.

**The pages** (group League; addresses fixed for all builders; picker keys: the shell's `s` season, `t` team, `v`
view, `g` grouping, plus `d` day, `k` kind or award, `o` opponent). Every player name is `plink`, every team short name
`tlink(tid, ab, season)` with the name it had then (`ARCH.ab`); a past season never shows a button that acts on today's
league; "Loading…" while a record is read (the archive draws again); `ARCH.keptLine()` where a season predates the
full records; a brand-new league says in words what will be here and when.

1. `league/seasons` **Seasons.** Season picker `s`: every season (oldest to newest) and, after the newest, "Every
   season" (`all`, the default), so the arrows walk through seasons and on to the list.
   - The list (`s=all`): one row a season, newest first, the season under way on top ("under way"): Season, Champion,
     Runner-up, Finals (4–2), MVP, You (your team, record, how it ended). Base rows from `G.history` (in the save,
     complete since the league began), the champion, runner-up and MVP as ids from every `ar-s` (`ARCH.all("ar-s")`,
     read once; until it has arrived the names from `G.history` are shown, linked by name). A tap opens the season.
   - One season (`s=S`): short, in cards that open (the Home cards' look): the champion card always open (badge,
     name as it was, "beat X 4–2 in the Finals", Finals MVP, link to the bracket); then closed cards, each with its key
     fact on the closed line: Standings (best record of each conference; open: the top five of each with how far they
     went, link to the full standings of S), Awards (MVP; open: every award, All-League first to third, All-Defensive,
     All-Rookie, your players marked, link to award history), All-Star Game (score and MVP; open: both teams, the
     contests), Leaders (points leader; open: top three in points, rebounds, assists, steals, blocks, threes a game,
     link to Stats › Leaders of S), Your season (record and how it ended; open: conference place, the owner's verdict,
     your money that season, Season in review), Retired and Hall of Fame (counts; open: everyone who retired with his
     age, last team and career points, the Hall of Fame class marked), The draft (No. 1 pick; open: the top ten, link
     to draft history), Records and big games (counts; open: the league records set that season, the season's best
     game per stat, link to Stats › Big games of S), Stories and more (slot `history-season`, unchanged: Season in
     review, Yearbook, preseason preview, the draft looked back on, What really happened). The see-also line is the
     line of links to every page of that season (standings, playoffs, scores, player stats, team stats, leaders, draft,
     moves, news). The season under way: an "under way" card (phase, leaders of each conference) instead of the
     champion, the cards that exist yet.
   - Sources: `ARCH.season(S)` (champion, finals, standings, awards with ids, All-Star score, leaders, bests, user,
     result, owner, money, retirees), `ARCH.draft(S)`, `ARCH.index()` (retirees, Hall of Fame class), `G.history`
     (the MVP's line, All-Star MVP and contests, and names for seasons rebuilt from older saves), `ARCH.notable(S)`
     (count of big games). Records set: for each single-game stat, a game of S that beat every earlier season's best
     (`ARCH.bests` over all seasons) and the season marks of `G.rec` that still stand from S.
   - The season pop-up `{ k: "season", s }` is replaced by this page: `data-a="hist"` (the History list, Home's
     yearbook card, the stories' lists) goes to `league/seasons?s=S` with Stories open and in view; the pop-up itself
     (old addresses, a story that opens it after writing) draws the same cards, all open. Nothing it showed is lost:
     every line of it is in a card. The season review pop-up stays as it is (it is the summer's moment: it opens at the
     draft with "On to the draft", contracts ending and Honor him) and is reached from the season page.
2. `league/standings` **Standings** for any season. Pickers: season `s`, grouping `g` (conference, division, whole
   league). The season under way as today (`G.teams`, `PG_splits`); a past season from `ARCH.season(S).T` (wins,
   losses, points, its stored conference place and split records: home, road, conference, division) with last ten and
   streak from `ARCH.gameRows(S)`; divisions from the stored division codes. Playoff line: that season's playoff teams
   (`T[13]`) and, when it had a play-in (games on day 999), the play-in line. A season rebuilt from an older save has
   no split records: those columns are left out and a line says why.
3. `league/playoffs` **Playoffs** for any season: the bracket by round (series, score, best of), seeds (conference
   place), a series opens to its games (day, score, overtime, the box score when kept), the Finals MVP, the play-in
   games of that season. The season under way: as today (the play-in tab while it is on; the stories' series previews
   stay under it through `league-bottom`). From `ARCH.season(S).po` and `ARCH.gameRows(S)`; seasons rebuilt from older
   saves from `G.poHist` (series only, said so).
4. `league/scores` **Scores** for any day of any season: season `s`, day `d` (days with games only, arrows), each
   game's score, overtime, the top scorer of each side when the box score is at hand, and the box score (this season:
   `gbox`; another: `spbox`) when kept: every game of this season and the last; older seasons your team's games, the
   Finals and big games (marked from `ar-s` / `ar-g`, no box record read). `UI.scDay` and the `scday` action keep
   working for the season under way.
5. `league/awardlist` **Award history.** View `v`: by award (`k`: MVP, Finals MVP, Defensive Player, Rookie, Sixth Man,
   Most Improved, All-Star MVP): one row a season: winner, team, his points, rebounds and assists a game that season
   (his `ar-p` rows, one `SP_over` pass over every season); by player: everyone who won something, with a count per
   award (from the index's award lists), most first; All-League teams: one row a season with the five players of the
   team chosen (`k`: first, second, third, All-Defensive, All-Rookie). League › Awards keeps this season's races.
6. `league/drafts` **Draft history.** Year `s` (every draft kept), view `v`: picks / lottery. Picks: No., team (and
   whose pick it was), player, age, overall and potential then, and what he became here (seasons, games, points a game,
   best overall, awards, now: playing for X / retired / out of the league) from `ARCH.draft(S)` and `ARCH.index()`;
   your picks tinted, the best of the class marked (highest best overall). Lottery: place by record before the draw,
   pick won, moved. A draft rebuilt from an older save has names only (said so).
7. `league/moves` **Transactions.** Season `s` (the cycle: from opening day to the next), team `t`, kind `k` (all,
   trades, signings, re-signings and extensions, releases and contracts ended, the draft, retirements, injuries).
   Newest first; a trade is one row with both sides ("BOS get …; LAL get …"); every name a link. From
   `ARCH.moves(S)` (`tx`, `inj`; the cycle under way live).
8. `league/news` **News** of any season: `ARCH.news(S)` with Home's filter chips (All, Trades, Signings, Injuries, Big
   games; key `k`, a hidden picker so it rides in the address); injuries come from `ARCH.moves(S).inj` (news lines
   about injuries are not kept). Newest first, names linked (`PG_linkText`).
9. `league/h2h` **Head-to-head.** Team `t`, season `s` (all-time or one), opponent `o` (hidden: set by tapping a row).
   Every opponent: regular-season wins and losses, playoff games, series won and lost; a tap on an opponent lists the
   games between them in that season (box score when kept) or, all-time, each season's record. All-time regular season
   is `G.h2h` (as the team's results pop-up), playoff games from `ARCH.h2h`, series from `G.poHist` (as the rivals card
   and the results pop-up's series table); per season from `ARCH.h2h(a).vs[b].by`.
10. `league/power` **Power rankings** (the chip "Rankings"; League › Teams before). The season under way: today's table
   on the kit (rating, record, margin, last ten, payroll, age; the same order rule). A past season: the final order by
   point difference a game, with record, conference place and how far they went. `league/teams` stays registered as a
   quiet second address of the same page (no chip, no menu row), so old addresses and links keep working.
11. `league/money` **League money.** Every team's payroll now (`payroll(tid)`, dead money included), cap room or how
   far over, distance to the tax line, players under contract, money committed next season, the biggest contract.
   Computer teams keep no revenue, attendance or profit, so none is shown for them; your team's season in money is
   on Office › Money (linked). A past season: payrolls at its end from `ARCH.ratings(S).P` (salaries of the players on
   each team then; dead money is not stored, said so) and your own revenue, expenses, tax and cash from `ar-s.fin`.

**League's chip row** (eight, a swipe row): Standings, Scores, Playoffs, Awards, Rankings, Moves, Seasons, History. The
others (Award history, Draft history, News, Head-to-head, League money) are in the drawer and on see-also lines: each
is one tap from the page a person would come from (Awards → Award history; Seasons and Players › Draft → Draft history;
Home's news → News; Rankings and team pages → Head-to-head; Rankings → League money).

**League › History** stays (its address is used everywhere) as the league's past at a glance: a short list of big
rows to Seasons (with the last champion), Award history, Draft history, Transactions, Head-to-head, Hall of Fame
(Players › Hall of Fame: the list that was here), Records and All-time leaders (Stats), then slot `league-bottom`
("history": the stories' Yearbooks, Hall of Fame plaques, Scrapbook) as today.

**Slots, where each lands.** `league-bottom` (tab): drawn at the end of every League page with its key as today
("standings", "scores", "playoffs" (series previews and stories), "awards", "history" (yearbooks, plaques, scrapbook),
"power"…). `awards-bottom`: League › Awards, as today. `league-teams` (pg-stats' line to Team stats and Injuries):
Rankings. `history-season`: the season page's Stories card (and the season pop-up). `standings-bottom`: Standings.
`review-bottom`: the review, unchanged.

**Functions other builders may call** (details after the build): `LP_seasonLink(S, words)` (a link to a season's
page, plain text before the page exists), `LP_h2hLink(t, o, words)`, `LP_series(S)` (every series of a season with its
games), `LP_games(S, a, b)` (the games between two teams in a season), and `go("league/<page>", { … })`.

**What I will NOT do, and why.**
- No change to the save; no new archive data unless a page truly needs it. The lottery's odds before the draw are not
  stored and the rule can change between seasons, so they are not shown (place before and place won are).
- No change to what any Claude feature sends: the story buttons move with their slots, untouched.
- No team pages (Stage 32), no Stats or Players pages (link to them). The rivals card stays on the team page.
- Computer teams' revenue, attendance and profit are not invented.

### What was built (the record)

Commits on `pg/league`, cut from the tag `pg-base-2`: `17aa721` (the design above), `d0dddeb` (Standings moved out of
pages.js unchanged), `6c0dea4` (every League page), `ea8bc1c` (tests; older tests follow the screens that moved),
`f64d213` (standings made once a day, badges in the bracket), then these notes.

**Decisions that differ from the design, and why.**
- *Standings' helpers stay in pages.js.* Only the page's registration moved; `PG_divs` and `PG_splits` are the shell's
  names and the Team builder (working at the same time) may call them, so they were not renamed or moved.
- *The season pop-up is not deleted.* `{ k: "season", s }` (old addresses; ai-stories opens it after a yearbook is
  written from Home) draws the same cards as the page, every card open as a plain section, with a link "Open this
  season as a page". Every tap on a season (`data-a="hist"`: the Seasons list, Home's yearbook card, the yearbook list,
  "Back to the season" of the preseason preview) goes to the page instead, with Stories open and in view.
- *The season review stays a pop-up* (history.js unchanged): it opens by itself at the draft with "On to the draft",
  contracts ending and Honor him; the season page reaches it from Your season and from Stories. Everything it shows
  for a past season is also on the page (champion and Finals, your season and the owner's verdict, awards with your
  players marked, retirements).
- *League › Teams* keeps its address as a quiet second registration of Power rankings (`league/teams`: same drawing,
  no menu row). While it is the page on screen its chip ("Rankings", key `teams`) stands in Rankings' place, so
  `UI.league = "teams"` and every old link (pg-stats' see-also "Power rankings") still land on a marked chip.
- *News* uses the kit table (one wrapped column, ten lines a page, search) under Home's filter chips, rather than a
  list of its own, so it pages and searches like every other table.
- *Lottery odds* are not shown: they are not stored and the lottery rule can change between seasons (Office ›
  Settings › Draft); the page shows each team's place by record before the draw, the pick it won and how far it moved.
  Storing the rule at the draft (an additive `archive:` change to `ar-d`) would allow exact odds from then on; left out.

**Where the code is.** `pg-league.js` (sections: shared; Standings; Seasons and the season page; Playoffs; Scores;
Awards; History; Power rankings; Award history; Draft history; Transactions; News; Head-to-head; League money) and
`pg-league.css`. Outside them: `app.js` `vLeague` (now only a fallback that shows Standings for an unknown League key),
`vRecords` removed (History links to Records and All-time leaders itself), `vSheet`'s `season` branch removed
(`SHEETS.season` draws it), `act()` lines `hist` and `scday` removed (`ACTS.hist`, `ACTS.scday` here); `pages.js` (the
Standings page's registration moved out); `index.html` (two lines).

**Pages, as built.** Picker keys: the shell's `s`, `t`, `v`, `g`, plus `d` (day), `k` (kind, award or filter), `o`
(opponent, hidden). Every name is `plink`, every team `tlink(tid, ab then, S)` or a badge and short name as one link
(`LP_tchip`); "Loading…" while a record is read; `ARCH.keptLine()` where a season predates the full records.
1. `league/seasons` **Seasons** (chip). Picker `s`: every season, then "Every season" (`all`, the default).
   - List: one row a season, newest first (the season under way on top, once it has a game): Season, Champion,
     Runner-up, Finals (games), MVP, You (your team then, record, how it ended). Rows from `G.history` (names) and every
     season's `ar-s` (`ARCH.all("ar-s")`: champion and runner-up from `finals`, MVP from `aw` code 1, as ids); a season
     without a record takes the runner-up and Finals from `G.poHist`. Your title seasons tinted. Ten a page; search
     finds a season, team or player. A row opens the season.
   - A season: the champion card (badge in its colours then, name then, "They beat the X 4–2 in the Finals", Finals MVP,
     link to the bracket) or, for the season under way, the day and the leader of each conference. Then nine cards,
     closed, each with its key fact on the closed line, open ones remembered while the game is open (card by card, so
     the season arrows keep them open): Standings (best record of each conference / top five each with how far it went,
     `LP_stand`), Awards (MVP / every award from `ar-s.aw` with team and "yours", the MVP's line from `G.history`; names
     from `G.history` for a season without ids), All-Star Game (score and MVP / both teams by conference from `aw` code
     12 and the team's conference that season, contests 14 and 15), Leaders (points leader / top three a game in points,
     rebounds, assists, steals, blocks, threes from `ar-s.ld`, 60% of the games), Your season (record and result /
     team, record and conference place, how far, money from `ar-s.fin`, the owner's verdict `HI_ownerLine({ total:
     own[0] })`, fired, front office of the year, Season in review), Retired and Hall of Fame (count / everyone in
     `ar-s.ret` with age, last team, career points with real seasons, MVPs, the Hall of Fame class marked; `G.hof` names
     for a season without the list), The draft (No. 1 / the first ten of `ARCH.draft(S)`, or `G.drafts` by name), Records
     and big games (count of `ARCH.notable(S)` / single-game league records the season set: its best game beat every
     earlier season's best (`ar-s.hi` over `ARCH.all("ar-s")`), "still the league record" or "broken since"; season
     marks of `G.rec` from that season that still stand; its best game per stat; links to Big games of S and Records),
     Stories and more (slot `history-season`, unchanged). The see-also line links every page of that season with `s`.
2. `league/standings` **Standings** (chip). Pickers: season, grouping. This season as before (`PG_splits`, `PG_divs`,
   `poCut`). Another season from `ar-s.T` (W, L, points, its stored conference place, home / road / conference /
   division records `T[16..23]`, division codes `T[5]`) with last ten and streak from `ARCH.gameRows(S)`; the playoff
   line under that season's playoff teams (`T[13]`), at 6 and the play-in line at 10 when the season had play-in games
   (day 999). A rebuilt season without split records leaves those columns out and says so. A row opens the team with
   the season (`data-s`).
3. `league/playoffs` **Playoffs** (chip). Picker: season. Rounds newest first; each series one row: seed (conference
   place), badge and short name as one link, games won, a ✓ on the winner, and "Games" which opens its games (Game 1…,
   the score with the winner in bold, overtime, the day, home team, Box score when kept). Finals MVP under the Finals
   (`aw` code 2). The play-in games of that season (day 999). The season under way: the play-in tab while it is on;
   before the playoffs the old sentence and a link to last season's bracket; the stories' series previews under it
   (slot `league-bottom` "playoffs", this season only). From `ar-s.po` (live for the season under way) and
   `ARCH.gameRows(S)`; a season without a bracket from `G.poHist` (scores only, said so).
4. `league/scores` **Scores** (chip). Pickers: season, day (`d`, the days with games only, arrows; the newest day by
   default). Each game: away and home with scores, the winner bold, overtimes, the top scorer of each side (this
   season's box scores, as before; last season's from the box database), your games tinted. A game opens `gbox` (this
   season) or `spbox`, only when its box score is kept: every game of this season and the last; older seasons your
   team's games, the Finals and big games (worked out from `ar-s.user`, `ar-s.finals` and `ar-g.nb`, no box record
   read). `ACTS.scday` keeps Earlier / Later of before working.
5. `league/awards` **Awards** (chip). The races as before (MVP, Defensive Player, Rookie, All-Stars, slot
   `awards-bottom`: Sixth Man, Most Improved, the race column). In the offseason, the season's winners (it said "Last
   season's winners are in History").
6. `league/history` **History** (chip). Big rows to Every season (with the last champion), Award history, Draft
   history, Hall of Fame (Players › Hall of Fame, with the count of members), Records, All-time leaders, Big games,
   Transactions, Head-to-head; then slot `league-bottom` "history" (Yearbooks, Hall of Fame plaques, Scrapbook).
7. `league/power` **Power rankings** (chip "Rankings"; menu row `teams`). This season: the old order (`(g >= 10 ?
   margin × 2.5 : 0) + rating × 0.3`) with Rating, W, L, Diff, L10, Pts, Opp, Payroll, Age. Another season: by point
   difference a game (then win share), with W, L, Diff, Pts, Opp, L10, conference place, how far it went. Slot
   `league-teams` (Stats' line to Team stats and Injuries) under it.
8. `league/moves` **Transactions** (chip "Moves"). Pickers: season (the cycle: opening day to the next, its draft and
   summer included), team, kind (every move, trades, signings, re-signings and extensions, releases and contracts
   ended (including left unsigned), the draft, retirements, injuries, other: expansion and commissioner). Newest first,
   ten a page, search. A trade is one row: "Trade: BOS get X and the 2027 first-round pick (MIA's); LAL get Y" (`tx`
   rows grouped by `group`); any other move is the player and `ARCH.txWords`; injuries from `inj`. A season whose moves
   were kept only from the archive's arrival says so.
9. `league/awardlist` **Award history** (drawer, see-also). View `v`: by award (`k`: MVP, Finals MVP, Defensive Player
   of the Year, Rookie of the Year, Sixth Man, Most Improved, All-Star MVP; one row a season: winner, team, his points,
   rebounds, assists a game that season from his `ar-p` rows summed, through `SP_over("lp-awlines", ["ar-p"])`), by
   player (every index entry with an award: All (every award and team, All-Star games and contests not counted), MVP,
   FMVP, DPOY, ROY, 6MOY, MIP, 1st, 2nd, 3rd, Def, AS; sorted by All; Hall of Fame tinted), All-League teams (`k`: first,
   second, third, All-Defensive, All-Rookie; five names a season in vote order). Seasons without ids by name.
10. `league/drafts` **Draft history** (drawer, see-also). Pickers: draft year (every draft kept; the one being held
   during the draft, which points to Players › Draft), view (every pick, the lottery). Picks (ten a page, search): the
   player (No., position, age), team (and whose pick it was), Ovr and Pot then, and from the index: Seasons (first to
   last here), GP, Pts a game, Best (best overall), Awards (count, All-Star games under it), Now (plays for X, free
   agent, retired, Hall of Fame…). Your picks tinted, the best of the class (highest best overall) marked with a gold bar
   explained under the table. Lottery: pick won, team, record, place before the draw, moved. A draft kept by name only
   (older saves' `G.drafts`) says so.
11. `league/news` **News** (drawer, see-also). Season, and Home's chips (All, Trades, Signings, Injuries, Big games;
   key `k`, a hidden picker, so a chip rides in the address). `ARCH.news(S)` newest first, names linked
   (`PG_linkText`), Home's own patterns for the chips; Injuries lists the season's injuries from its moves.
12. `league/h2h` **Head-to-head** (drawer, see-also). Team `t` (your team by default), season (`all` or one), opponent
   `o` (hidden; a tap on a row). The table: every opponent with Regular (wins–losses), Playoffs (games), Series; a line
   above adds them up. All seasons: Regular from `G.h2h` (the same count as the team's results pop-up), Playoffs from
   `ARCH.h2h(t).vs[o].p`, Series from `G.poHist` (as the rivals card and the pop-up's series table). One season: that
   season's `by` row and series. An opponent all-time: three totals and one row a season (tap: that season); one
   season: the games between them, each with its box score when kept.
13. `league/money` **League money** (drawer, see-also). This season: Payroll (`payroll()`: contracts and money owed to
   released players, for `capYear()`), Room (cap minus payroll, red when over; none without a cap), To tax (red "over
   by"; none without a tax), Players, next season's committed money (`committed(capYear() + 1, tid)`), Biggest contract.
   A line names the cap, its kind and the tax line. Another season: the salaries on each team at its end (`ar-q.P`,
   rebuilt rows without salaries left out), players, biggest contract; your own money that season (`ar-s.fin`). No
   revenue, crowd or profit for computer teams: the game keeps none.

**League's chip row** (eight): Standings, Scores, Playoffs, Awards, Rankings, Moves, Seasons, History. The five others
(`chipWhen: () => false`) are in the drawer and on see-also lines: Award history (from Awards, Seasons, History),
Draft history (Seasons, the season's draft card, History, Moves), News (Moves, a season), Head-to-head (Playoffs,
Rankings, History), League money (Rankings).

**Slots, where each landed.** `league-bottom` (key): Standings ("standings"), Scores ("scores", this season), Playoffs
("playoffs", this season), Awards ("awards"), History ("history"), Power rankings ("power"). `awards-bottom`: Awards.
`league-teams`: Power rankings. `standings-bottom`: Standings. `history-season`: the season page's Stories card (and
the pop-up). `review-bottom`, `draft-top`, `draft-bottom`: unchanged.

**Menu rows.** Pages added with `addPage` replace the old rows by id: `standings`, `scores`, `playoffs`, `awards`,
`history`, `teams` (now Power rankings), and new `seasons`, `moves`, `awardlist`, `drafts`, `news`, `h2h`,
`leaguemoney`. `allstars` (Awards, "h:All-Stars"), `review`, `yearbooks`, `plaques`, `scrapbook`, `serprev`,
`serstory`, `racecol` still land where they did.

**Functions other builders may call.**
- `LP_seasonLink(S, words)`: a link to a season's page (`LP_seasonLink(2031)` → "2030–31").
- `LP_h2hLink(t, o, words)`: a link to two teams' head-to-head over all seasons (`LP_h2hLink(3, 7, "Against Boston")`).
- `LP_series(S)`: every series of a season with its games: `{ list: [{ r, a, b, wa, wb, need, games: [{ dk, i, h, a,
  hs, as, ot }] }], pin, rec, old }` or `{ wait: true }`.
- `LP_games(S)`: a season's results `[{ dk, i, h, a, hs, as, ot }]` (undefined while read, null when not kept).
- `LP_stand(S)`: a season's standings rows (see the code's comment) or `{ wait }` / `{ none }`.
- `LP_awards(S, rec, H)`: a season's awards `[[code, label, [{ id, tid, n }]]]`.
- Pages: `go("league/seasons", { s })`, `go("league/standings", { s, g })`, `go("league/playoffs", { s })`,
  `go("league/scores", { s, d })`, `go("league/moves", { s, t, k })`, `go("league/drafts", { s, v })`,
  `go("league/awardlist", { v, k })`, `go("league/news", { s, k })`, `go("league/h2h", { t, s, o })`,
  `go("league/power", { s })`, `go("league/money", { s })`. Every one is also on `window.HG` for tests (`LP`,
  `LP_seasonLink`, `LP_h2hLink`, `LP_series`, `LP_games`, `LP_stand`, `LP_awards`).

**Stored state: nothing new in the league.** No save-shape change, no `MIGRATIONS` step, no KEEP kind, no archive
or kit change. Memory only: `LP.open` (which cards of the season page are open), `LP.ser` (which series show their
games), `LP.wm` (worked-out rows per record object), `LP.c` (this season's standings); all emptied when a league loads.

**Measured** (headless Chrome, 390x844, a 2016 Warriors league auto-played thirty seasons, 2045-46 day 41: built in
20 s; processor slowed six times; from `go()` to the next frame, lowest / middle / highest of five, every record read
once before; the other builder's tests and timings were running on the same four processors, load average 1.7 to 2.4).
- Pages: Standings this season 98 / 119 / 130 ms, a past season 105 / 114 / 138; Seasons (thirty rows) 39 / 55 / 55; a
  season's page 41 / 43 / 50 and 42 / 69 / 71; Playoffs of a past season 60 / 63 / 115; Scores 61 / 64 / 69, a past
  day 43 / 46 / 62; Awards 54 / 60 / 91; History 51 / 68 / 107; Power rankings 69 / 79 / 121, a past season 45 / 66 / 140;
  Award history by award 37 / 93 / 158, by player 56 / 64 / 85, All-League teams 52 / 82 / 122; Draft history 46 / 66 /
  108, the lottery 57 / 67 / 111; Transactions (446 moves) 50 / 76 / 86; News 33 / 73 / 90; Head-to-head 72 / 82 / 120,
  one opponent 34 / 59 / 88; League money 71 / 90 / 114, a past season 53 / 62 / 94. A card of a season opened or
  closed (the whole screen drawn again) 20 / 50 / 135.
- Sort and page turn: Seasons 36 and 41; Transactions 20 and 20; Award history by player 38 and 34; Draft history 36
  and 42; News 20 and 18; Power rankings 34 and 34; League money 37 and 37; Standings sort 53 (the middles).
- First visit after a reload (nothing read yet), first frame and the whole page once Loading is gone: normal speed,
  Seasons 36 / 36, Award history 18 / 35, Head-to-head 20 / 20, a season's page 11 / 35; slowed six times 103 / 103,
  75 / 181, 157 / 162, 71 / 177.
- Against the targets (a page under 100 ms, a sort or page turn under 60): every page's middle but Standings meets them;
  Standings' own drawing is 4 ms of script, the rest is the browser laying out two tables of fifteen rows and thirteen
  columns with a badge each (the shell's re-check measured the same page at 85 / 99 / 151 before this stage). Highest
  single runs go over on a busy machine.
- Page lengths at 390 px (screens): Seasons 1.0, a season's page with its cards closed 1.24 to 1.5 (a card adds its own
  list), Standings 2.4 (two tables of fifteen, as before), Playoffs 1.2 to 1.7, Scores 2.1 (fifteen games), Power
  rankings 1.3, Award history 1.0 to 1.2, Draft history 1.3, Transactions 1.5, News 1.0 to 2.0, Head-to-head 2.2
  (twenty-nine opponents), League money 1.3, History 1.6 (with the stories' sections).

**Tests** (in `tests/run-all.mjs`, 148 now: the 144 before plus four, each failing on `pg-base-2`: served from a copy
on the same ports, none prints `ERRORS []`, each stops at its first call into the new pages).
- `pg-league-seasons` (about 35 s): a new league (the list, the season under way and History say nothing has been
  played); three seasons on: the list (one row a season, champion and runner-up against the teams' own histories and
  `G.poHist`, the Finals in games, MVP, your record and result against `G.history`), a row opens the season; two
  seasons' pages (the champion and Finals, nine closed cards with their key facts, every award winner and team by
  name, the MVP's line, the All-Star score and MVP, the points leader counted from the raw rows, the top of each
  conference, your season, every retiree, the first ten picks, the count of big games and the best scoring game from
  the raw highs, the stories slot, the see-also line with the season); the arrow keeps open cards open; the season under
  way; the season pop-up of before shows everything it showed; `data-a="hist"` goes to the page with Stories open; a
  reload stays; History's rows; Awards after the season; the chip row; 390 and 320 px.
- `pg-league-tables` (about 30 s): a past season's standings (every team's W–L from its own history; home, road, last
  ten and streak counted from the raw results; points a game; the order and the playoff line; six divisions of five; the
  whole league), this season's standings in order; every series of a past season against `G.poHist`, the Finals MVP,
  every game of every series against the raw results, a Finals box score; the day picker against the raw results'
  days, three days game by game (scores, overtime), last season's box scores, two seasons back only your games and big
  games, this season's days, the arrow, `scday`; Power rankings this season against the order formula, a past season
  by point difference with records and results, the old League › Teams address; the playoffs under way; 390 and 320 px.
- `pg-league-history` (about 35 s): a league of three seasons with a trade forced on day 10: MVP by season with his
  numbers summed here from the raw rows; awards by player against `G.history`'s names; All-League first teams in vote
  order; a draft's every pick, ratings then, games and points a game since (from the players' own season rows), your
  picks, the best of the class, the lottery; trades (one row each, both sides, links), signings, retirements and
  injuries against the raw moves, one team's moves; a past season's news against the kept lines, the Trades and
  Injuries chips; head-to-head all seasons and this season against the team's results pop-up and its series table, one
  season against one team and all seasons against one team against the raw results; payrolls now (players' salaries and
  money owed) and of a past season (the raw salaries); no revenue column; menu rows; 390 and 320 px.
- `pg-league-edge` (about 45 s): 30 views (every page, several pickers, every card of a season opened) in a brand-new
  league (each says plainly that nothing has been played), the play-in or the start of the playoffs, the playoffs,
  the draft (Draft history points to the draft being held; Awards shows the winners), re-signing, free agency, the
  next season, 320 px dark, without IndexedDB, and a save made on old/v20 two seasons in (a rebuilt season's page and
  standings say what was kept). No view throws, prints "undefined", "NaN" or "Player 123", stays on Loading, has a
  picker row of more than two lines (three at 320 px) or is wider than the screen.
- Changed because a screen moved (what each protects is kept): `rec-shell-links` (History's season table → Seasons:
  champion and MVP links with the season, a tap opens the team, elsewhere the season; the past season's pop-up →
  the season's page: champion, winners, All-League teams and the draft are links, no comma starts a line, a winner opens
  his page, Back returns; the pop-up of before still has links; the Hall of Fame names → Players › Hall of Fame; the
  bracket's teams are in `.lp-sers`), `fix-office-words` (History's You column → Seasons' You column: the team you ran
  each season, the record alone for a row without it), `fix-nav-pages` (League has eight chips; every League page at
  390 px), `rec-shell-pages` (the League chips in their new order with a feature's chip after them).

**Runs.** Full regression on `f64d213` (`CHROME=… PORT=4300 JOBS=2 RETRY=1 node tests/run-all.mjs`, the other builder's
tests on the same four processors): 147 of 148 in 16.6 minutes, `office-teams` passing on its second try (on Stage 26's
list of checks that depend on a random league; nothing in it touches League pages); `rec-shell-links` failed both tries
on a line of the test itself (a comment I added cut its line short: a syntax error), fixed in `85068e0`. Then
`ONLY=rec-shell-links,mig,t26,t27,office-teams`: 5 of 5. The engine and the save were not touched (no `tests/test.mjs`
run needed: pages, actions and the season pop-up only). A slip to own up to: once, `tests/servers.mjs` was started without `PORT` and
listened on 3400, 3420 and 3421 for about two seconds before it was stopped by its own process id.

**Known limits.**
- Lottery odds are not shown (not stored; the rule can change between seasons).
- Records set in a season compare single games with every earlier season kept; seasons rebuilt from older saves have no
  single-game records, and `G.rec`'s season marks are shown only while they still stand.
- Head-to-head all seasons counts the regular season since the league began (`G.h2h`), but playoff games and each
  season's record only from the season the full records start; the page says so. The season-by-season rows of an older
  league therefore add up to less than the all-time regular-season record.
- A past season's payrolls leave out money owed to released players (not kept), and its cap is not kept either.
- The scores' top scorer line shows for this season and the last (the box scores on the device), not for older seasons.
- Standings take about 115 ms to draw on a processor slowed six times (two big tables), as they did before.
- Not seen on a real iPhone or in Safari.

**For the merge** (lines touched outside `pg-league.js`, `pg-league.css`, `tests/pg-league-*` and these notes, by the
tag `pg-base-2`'s line numbers):
- `app.js`: `vLeague` (2783 to 2814: the body replaced by a four-line fallback), `vRecords` (2815 to 2818, removed),
  `vSheet`'s `season` branch (2966 to 2970, removed), `act()` (the `scday` line 3345 and the `hist` line 3374, removed).
  Nothing else; the Team builder's `vRoster`, `sched`, `tlog` and `viewteam` are untouched.
- `pages.js`: the `addPage({ id: "league/standings" … })` block (619 to 638) moved out; `PG_DIVS`, `PG_divs`, `PG_SPL`,
  `PG_splits` and the comment over them stay.
- `index.html`: `pg-league.css` after `pg-players.css`, `pg-league.js` after `pg-players.js` (the Team builder adds its
  own next to them: keep both).
- `tests/run-all.mjs`: four names at the end of `LIST`. Changed tests: `rec-shell-links`, `fix-office-words`,
  `fix-nav-pages`, `rec-shell-pages`.
- `CLAUDE.md` (a file bullet, the test count 144 to 148, a Testing bullet, a paragraph at the end), `NOTES.md` (one line).
- No `kit:` and no `archive:` commit; history.js, archive.js, pg-stats.js and pg-players.js are untouched.
- `viewteam` taps from League pages carry `data-s` (the season) for the Team builder's pages to use.

**How Dustin checks it.** League in the bottom bar: chips Standings, Scores, Playoffs, Awards, Rankings, Moves, Seasons,
History. Standings: tap ‹ next to the season for last season's table, then By division. Playoffs: pick a past season,
tap Games next to the Finals, tap a game. Scores: the second picker steps day by day. Seasons: every season in one
table; tap one, then tap Awards, Leaders or The draft to open it. History: Award history, Draft history, Head-to-head.

### Re-check (an independent second pass over the finished League pages)

Done by a fresh reader who trusted nothing in the builder's report: the diff from `pg-base-2` read whole, every page
tried in the running game, every number recounted by another route. What was found is fixed in `d72aae6` (a kit change),
`2d1bbec` and `b134fd3`, with `tests/pg-league-recheck.mjs`. Nothing in the save changed; no archive change.

**What was tried** (390x844 unless said; scratch scripts, not kept in the repository; what they found is in the test).
- *Numbers, recounted another way* on a 1990 Bulls league auto-played thirteen seasons (2002-03, day 40) and a 2016
  Celtics league twelve seasons on (2027-28, day 0), every check passing on both:
  - Seasons: every row's champion and MVP against `G.history`, runner-up and Finals games against `G.poHist`, your record
    and result. Three seasons' pages with every card open: champion, the Finals and its MVP (from the stored team rows),
    every award winner and the MVP's line (`G.history`), the top three a game in points, rebounds, assists, steals,
    blocks and threes recounted from the raw `ar-p` rows with the 60% rule, every retiree against the departures record
    (`ar-x`, why 1), the first ten picks, the count of big games.
  - Standings of three past seasons: W, L, home, road, conference and division records, points for and against a game,
    last ten and streak, all recounted from the raw results (`ar-g`), the order, both playoff lines, four or six
    divisions.
  - Playoffs: every series of three seasons against `G.poHist` and every game of every series against the raw results
    (scores, overtime); the Finals MVP. Scores: the day picker is exactly the days with games; three days game by game.
  - Award history: each MVP's points, rebounds and assists a game against his career rows (`ARCH.career`, another code
    path than the page's sums), sorted both ways; MVP, Defensive Player and first-team counts by player against
    `G.history`'s names; first teams in vote order.
  - Draft history of two classes: games, points a game and best overall of every pick recounted from every season's raw
    rows plus the players now in the league (best overall counts seasons he played, as the archive's index does); the
    ratings when drafted; the lottery against the raw draft record.
  - Transactions of two seasons: the count of trades (one row per trade), signings, re-signings and extensions,
    releases, draft picks, retirements and injuries against the raw moves; every player of a trade on its one row; one
    team's moves. News: every kept line, newest first; the Trades chip with Home's pattern.
  - Head-to-head of your team over every season against every opponent, recounted from all the raw results plus this
    season's scores: regular season, playoff games, series; one season against one opponent game by game; one season of
    a computer team against every opponent (also on a 30-season league).
  - Power rankings of a past season: every team, in the order of point difference a game recounted from its stored
    points. League money: players a team now; a past season's payrolls and players from the raw salaries.
  - A 58-game league with four playoff teams a conference, best-of-five rounds and no cap: standings (the line under
    four), playoffs, money ("This league has no salary cap").
- *States*: the season under way at day 0, mid-season, the end of the regular season and the play-in, the playoffs, the
  draft, re-signing, free agency; a brand-new league, an invented-players league (1990), a league without IndexedDB:
  every League page drawn in each, no error, no "undefined", "NaN" or "Player 123", none stuck on Loading, none wider
  than the screen. Saves made on old/v20, old/v21 and on the tag's code, in the regular season, the playoffs, the
  draft, re-signing and free agency, then opened by this code at the same address in the same browser (so the tag's
  archive stays with it): every page and every past season's page opens and says what is kept ("Kept from 2005–06 on",
  "Records at home, away and in the conference were not kept for this season", "No moves are kept for 2003–04").
  A league exported, imported into a fresh browser (eight pages compared: the same text), and deleted: the next
  league's pages are fine.
- *Every picker and arrow* (first, second, middle, last two choices, each with the other pickers' first choices),
  arrows pressed past both ends, every card and series opened, every column sorted twice, at 390 px (two leagues) and
  320 px dark (a 30-season league in the playoffs). Every kind of link on 21 page views tapped (164 in all: names,
  teams, see-also links, box scores, the season review): each opens something. A reload on twenty addresses (pickers,
  the season pop-up, box scores over a page) brings back the same screen. Double taps with real touches on a season
  row, an opponent, Games, a card, a news chip and the day arrow. The drawer lists the thirteen League pages under
  League; its search finds them by the words a person would type ("lottery", "rivals", "payroll", "who won",
  "bracket", "champions").
- *Words*: no ruled-out label in the code, notes or on screen; the look is the game's own.
- *The four new tests* run against a copy of `pg-base-2` (served on this branch's ports with its old versions): none
  prints `ERRORS []` (5, 6 and 12 failing checks, and the edge test stops at its first call into a League page). The
  four changed tests were read line by line: each follows its screen to where it moved and keeps what it protected
  (the Hall of Fame link count became "at least", because Players › Hall of Fame lists more than History's 40 did).

**What was found and fixed.**
1. *Back left Seasons altogether.* The list and a season are one page (`league/seasons`, picker `s`), and a choice on a
   page rewrites its history entry, so a season opened from the list replaced the list: the back swipe went to the
   page before Seasons. The same for an opponent in Head-to-head. A small kit change (`kit:` commit `d72aae6`,
   `notes/stage-28-records-shell.md`): `go(id, q, { push: true })` and `data-push` on a `data-a="pg"` tap add a step.
   The season rows carry it; an opponent, and a season against him, open with it, and "‹ Every opponent" steps back
   when the list is the entry right under it (`history.state.i`, the router's serial; `LP.h2hI` remembers the list's)
   instead of adding a step. Back now returns to the list at the place it was scrolled to.
2. *The bracket's team links were 36 px tall* (a thumb needs 44): now 44, the series rows unchanged at 52.
3. *Words.* League money in a league without a cap read "This league has no salary cap.; there is no luxury tax." Power
   rankings and League money had short headings explained only in tips, which a phone never shows: a line under each
   now says what Rating, Diff, L10, Pts, Opp, Place and Went, and Room and To tax, mean. "salary cap" in the menu's
   search did not find League money ("salary" is not the start of "salaries"): it does now.
4. *A style that reached other screens.* `.list > div.me` tinted your team's rows in every list of the game, the draft
   board and the play-in included: now only the League pages' own lists (cards, the season pop-up, Scores).
5. *Blanks first.* Sorted by champion, runner-up or MVP, the season under way (nothing to show yet) went to the top one
   way round, because its sort value was an empty word, not a blank; the same for Award history's team column.
6. *Your title seasons in older saves.* The Seasons list tints a season you won by the team in its history row
   (`ut`), which older saves lack: it now falls back to the team the season's record names.

**Checked and left as it is.**
- Draft history's Best is the best overall in a season he played (the archive's index), not his best rating at any
  season's end (a player on a roster who never played that season can have a higher one): the tip says "in a season".
- A double tap on Games, or on a season's card, opens and closes it again: a toggle, as Home's cards are.
- Head-to-head shows "–" rather than "0–0" where two teams never met in the playoffs; a team that has moved shows the
  short name it had that season.
- The first visit to any page with a table after a reload takes 200 to 350 ms with the processor slowed six times
  (Player stats, Leaders and All players of the earlier stages the same): the browser's first layout of the table
  kit, not the League code (14 to 20 ms of script at normal speed). Later visits are below.
- Lottery odds remain unshown (not stored; the rule can change between seasons).

**Measured again** (headless Chrome, 390x844, a 2016 league auto-played thirty seasons, 2045-46 day 41; processor
slowed six times; from `go()` to the frame after it, lowest / middle / highest of five, every record read once
before; the machine idle at the start).
- Pages: Standings 98 / 115 / 200, a past season 101 / 109 / 141; Seasons 48 / 58 / 87; a season 45 / 50 / 80; Playoffs
  of a past season 62 / 76 / 92; Scores 62 / 81 / 101, a past day 40 / 49 / 62; Awards 47 / 66 / 88; History 57 / 70 /
  116; Power rankings 62 / 69 / 75, a past season 53 / 55 / 64; Award history 47 / 51 / 69, by player 54 / 55 / 59,
  All-League teams 58 / 71 / 106; Draft history 45 / 72 / 114, the lottery 47 / 51 / 69; Transactions 48 / 51 / 73;
  News 45 / 53 / 81; Head-to-head 67 / 76 / 91, one opponent 45 / 47 / 55; League money 57 / 63 / 93, a past season
  51 / 53 / 81; a card opened or closed 37 / 52 / 77.
- Sorts (middles): Standings 60 and 45 (a past season), Seasons 29, Power rankings 45 and 35, Award history 26, by
  player 55, Draft history 32, lottery 30, Head-to-head 35, League money 30 and 43. Page turns 15 to 51.
- Standings on the tag's code and on this branch, the same league at the same address, alternating, four rounds:
  127 and 144 ms, then 130 and 130 (middles): Stage 31 did not make it slower; it is the shell's two big tables.

**Tests of this pass.** `tests/pg-league-recheck.mjs` (about 40 s, last in `LIST`: 149 tests): the kit's push and
replace, Back from a season to the list and its scroll, Back through an opponent and a season against him, "Every
opponent", the bracket at 390 and 320 px, the words of League money (no cap, and a cap) and Power rankings (this
season and a past one), the menu's search, the tint kept to League's lists, blanks last. Against the builder's last
commit (`7d1c456`) 16 of its checks fail; against `pg-base-2` it stops at its first call into a League page.
Full regression on `b134fd3` (`CHROME=… PORT=4300 JOBS=2 RETRY=1 node tests/run-all.mjs`): 149 of 149 in 15.3 minutes,
no second tries; then `ONLY=mig,t26,t27`: 3 of 3. The engine and the save were not touched (no `tests/test.mjs` run).
The ten pictures for Dustin were taken again on the final code (same names, the bracket's taps at 44 px).

**For the merge, on top of the builder's list.**
- `pages.js` (the kit change): `PG` gains `push: false` (line 36); `go()` sets `PG.push` from `o.push` (157 to 162);
  `ACTS.pg` passes `push` (168); `PG_sync` reads and clears it and pushes for the same page when it is set (264, 275).
  The Team builder may have changed the kit too: keep both.
- `notes/stage-28-records-shell.md`: a section at its end. `tests/run-all.mjs`: one more name at the end of `LIST`.
  `CLAUDE.md`: the test count (149), the League testing bullet, and the pages.js bullet no longer says Standings is
  drawn there. `NOTES.md`: the Stage 31 line ends with the re-check.
