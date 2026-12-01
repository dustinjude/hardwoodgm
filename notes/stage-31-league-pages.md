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
