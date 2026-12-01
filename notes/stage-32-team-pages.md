## Stage 32: Team (any team, in any season)

Asked for by Dustin (2026-11-30): navigation and record-keeping as complete as the best games of the genre. Only ideas
are taken; every word, look and line of code here is our own. Built on the archive (`ARCH`, Stage 28a,
`notes/stage-28-records-data.md`) and the shell (`addPage`, `pickRow`, `seeAlso`, `tbl`, `plink`, `tlink`, `pglink`,
Stage 28b, `notes/stage-28-records-shell.md`), next to the Stats pages (Stage 29) and the Players pages (Stage 30), at the
same time as Stage 31 (League, `pg-league.js`). Files: `pg-team.js`, `pg-team.css` (new; private names `TP_`).

### Design (written before the code)

**What I walked first** (390x844, a 2016 Warriors league auto-played ten seasons, day 31 of 2025-26). The Team group
has one page, the roster, drawn by app.js `vRoster`: the team's name over two lines, the payroll line, Cap and contracts
/ Player development, the development note, the style and plan line, Team strategy, Coach sets the lineup / Change
lineup, Show and Sort chip rows, then the table: **the first player row sits at 656 px**, under the fold's last 190 px.
Under the table: Results and head-to-head (the `tlog` pop-up), then the slots: team stats card, the real team of that
season, Franchise legends, Playoff history (8 series, then Show all), Franchise story, then the static Franchise history
table: 3,875 px in all, 4.6 screens. Another team's roster is the same with Back to my team / Trade with them. The
schedule pop-up (`sched`, Home's "Full schedule and results") lists your games played and to play; `tlog` lists any
team's results this season and head-to-head. Nothing shows a past season of any team, a team's draft picks, its moves,
its money, its records or everyone who ever played for it, though the archive now keeps all of it.

**State.** Which team and which season live in memory only: `UI.viewTid` (as before: `null` = your team) and a new
`UI.teamS` (`null` = the season being played). Every Team page has the shell's team picker `t` and most have the season
picker `s`; `TP_sync` (on the `render` event, before the page is drawn) keeps the pickers of all Team pages and the two
UI fields in step: a picker the player changed (or an address, or `go()` with values) wins; otherwise the UI fields
win, so every caller that sets `UI.viewTid` and draws keeps working. Ways in that mean "the team now" set `UI.teamS =
null`: the Team tab, `viewteam` without a season, the menu's team search (`navteam`), a menu row of the Team group,
Team stats' "Their team page" (`hitsteam`). `viewteam` takes `data-s` when a link has it (`tlink(tid, ab, S)` puts it
there), so a team's short name in a past season opens that team in that season. Nothing new in the save.

**The kit.** One small change is needed: `PG_query` writes only `t` for `team/roster` (the built-in roster had no
pickers), so a past season's roster could not keep its season in the address. It becomes "only `t` while the roster
page has no `draw`". Its own `kit:` commit, its test, a line in the shell notes.

**Pages** (group Team, chip row = one swipe row; addresses fixed for all builders; each page's menu row comes from
`addPage`; every name `plink`, every team `tlink(tid, ab, S)`; a past season or another team never shows a button that
acts on today's league; "Loading…" while a record is read; `ARCH.keptLine()` where records start late; a brand-new
league says what will be here and when).

1. `team/roster` **Roster**. Pickers: team (`t`, the teams named as they were that season, arrows), season (`s`,
   seasons from the team's first, arrows).
   - This season: a short summary (record; place in its conference; games behind the leader; team rating, as power
     rankings; average margin; average age of the roster; roster spots (n of 15); payroll and cap room; your own team:
     this season's profit so far, Office > Money's own sum `gate + merch + tv - sal - bud`; another team: titles), in two
     rows of five small figures, then today's roster screen: everything `vRoster` draws, the same tools for your team
     (lineup, minutes, position chips, sorts, release, swap, every button and slot) and the same view of another team.
     To keep the first player row high, the team's name moves into the summary (one line), the payroll line into the
     summary, the three buttons share one row, and the notes that explain the table (style and plan, the development
     numbers, top five start) move under it. Franchise legends, playoff history, the franchise story and the franchise
     history table move to Team > History (see 3), so the roster page ends with the team stats card, the real team of
     that season and the front office line. Target: the first player row higher than the 656 px of today.
   - A past season (read-only): the same summary from `ARCH.season(S)` (record, place, games behind, how far it went,
     margin, average age and payroll at the season's end from `ARCH.ratings(S)`, your profit from the season record's
     `fin` when you ran the team), then a kit table of everyone who played for the team that season (`ARCH.players(S)`
     rows for that team: a traded player's part with this team only; marked "joined during the season" / "left during
     the season" by comparing with the end-of-season team in `ARCH.ratings(S).P`), plus players on the roster at the end
     who did not play. Columns: Player (position, age, salary then), Ovr, Pot (at the season's end, where kept), GP, Min,
     Pts, Reb, Ast per game; starts sorted by minutes played in all. Names open the player's page.
2. `team/games` **Games** (schedule and results). Pickers: team, season, which games (`w`: every game, regular season,
   playoffs; still to play while the season has games left). One kit table: game (number, day), home or away and the
   opponent (`tlink` with the season), result and score with overtimes, the record after it (in the playoffs the series
   score), and a tap opens the box score when it is kept (`box` for your game in the save, `gbox` for this season,
   Stage 29's `spbox` for another season; kept = the season under way and the one before, or listed in that season's
   `ar-b`). The season under way: `G.sc` and `G.sched` (games still to play, opponent's record, the Rival tag from slot
   `opp-tag`); another season: `ARCH.gameRows(S)`. Opens on the page that holds the latest game played. `sched` and
   `tlog` stay as pop-ups (Home's button, the menu row, tests and addresses use them) and each gets a link here.
3. `team/history` **History**. Picker: team. Franchise totals (seasons, record, playoff trips, series won, titles, your
   seasons as GM), then one row per season, newest first (kit, ten a page): season (your seasons marked, from
   `G.history[].ut` or the season record's `user`), W, L, place, how far it went, the team's top scorer that season
   (most points for this team, `ar-p`, with his points a game) and awards its players won (`ar-s` `aw` rows with this
   team). Worked out once for every team and season (`SP_over` over `ar-s` and `ar-p`), the season under way on top
   from the league. Seasons the archive does not have come from `t.hist` (record and round only). Under it: Franchise
   legends (`HI_legendsHtml`), Playoff history (`HI_phHtml`) and the Franchise story (ai-stories.js), each as it is,
   moved here by registering them on a new slot `team-history` (`tid`) instead of `roster-mine` / `roster-team`.
4. `team/players` **Players** (everyone who ever played for the franchise). Pickers: team, regular season or playoffs,
   per game or totals. `ARCH.franchise(tid)`: one row each with his seasons there (first to last, how many), then Stats >
   Player stats' own columns (`SP_statCols`) for his numbers with this team. Search; Hall of Fame tinted; "now" on
   those on the team today.
5. `team/records` **Records**. Pickers: team, which records (single game, a season, a career, team), regular season or
   playoffs. Drawn by Stats > Records' own `draw` with the team fixed (`PG_page("stats/records").draw({ v, ph, t })`),
   so there is one implementation; then one line of links to the league's records.
6. `team/picks` **Draft picks**. Picker: team. Picks it owns for the coming drafts (`G.picks` with `t` = the team): the
   draft, the round, whose pick it was, the game's outlook in words (`pkProj`) and its trade value (`pickVal`, the
   game's own price; read only); picks it has traded away and to whom; then every pick it made in past drafts
   (`ARCH.draft(S)` for each season, once): the draft, the pick, the player, and what he became (seasons, games, points a
   game, best overall, where he is now) from `ARCH.index()`.
7. `team/moves` **Moves**. Pickers: team, season, which kind (`k`: every move, trades, signings and releases, the
   draft). `ARCH.moves(S).tx` rows that name the team, in its own words ("Traded to LAL", "Came in a trade from LAL",
   "Signed: $8.0M a year for 3 years", "Their 2027 first-round pick goes to LAL"), every name and team a link; "kept
   from" when the season's moves were kept only from the archive's arrival.
8. `team/money` **Money**. Picker: team. This season: payroll, cap, cap room, tax line, money still owed to released
   players (`deadFor`), next season's committed payroll and room; every contract with what it pays each season ahead
   (the cap sheet's rules: `p.sal` to `p.exp`, then `p.ext`) and when it ends; past seasons' payroll at each season's
   end (`ARCH.ratings(S).P` salaries, once for all seasons), and for your team the season's revenue and profit from the
   season record (`fin`) or `G.fin.hist`; your team: a link to Office > Money (not moved).
9. If room is left: Home's team card gains one line of the team's main numbers with their league rank and a money line.

**Functions other builders may call** (details after the build): `TP_link(tid, S, words, page)` (a link to a Team
page for a team in a season), `TP_season(tid, S)` (a team's season in one object: record, place, how far it went;
`undefined` while read), `go("team/<page>", { t, s })`.

**What I will NOT do, and why.**
- No new stored data and no `MIGRATIONS` step: every number is in the archive or the league already. The season and
  team on screen are memory.
- No head-to-head page: it is the League builder's (`league/h2h`); the see-also line links to it with this team chosen
  once it exists (`PG_page` check), and the `tlog` pop-up keeps today's head-to-head table meanwhile.
- No change to Office > Money (`vFin`), the trade, free agency and draft screens, the engine, or what any Claude feature
  sends; the franchise story only moves to the page where a person now looks for a franchise's past.
- No team rating for past seasons (it is not stored and cannot be worked out again from what is).
