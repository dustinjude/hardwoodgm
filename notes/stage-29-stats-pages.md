## Stage 29: the Stats pages (every number, for any season and for all time)

Asked for by Dustin (2026-11-30): the game's record-keeping as complete as the best games of its kind. Built on the
archive (`ARCH`, `notes/stage-28-records-data.md`) and the shell (`addPage`, `pickRow`, `seeAlso`, `tbl`, `plink`,
`tlink`, `pglink`, `notes/stage-28-records-shell.md`). Only ideas were taken; every label, sentence and line of code
is our own, and the look is the game's own. Files: `pg-stats.js`, `pg-stats.css` (private names `SP_`).

### Design (written before the code; the record of what was built follows it)

**What I walked first** (390x844, a 2016 Warriors league auto-played ten seasons, 30 days into 2025-26). Stats has two
pages, Player stats and Player ratings (the shell's proving pages): first table row at 395 px, ten rows a page, four
views, one season at a time from the archive. Team stats sit at the bottom of League > Teams under the power
rankings (a table of its own making with chips, 30 rows, 2.5 screens down the page), then a 15-row injury report.
League > History ends with Records (six single-game marks and three season averages, from `G.rec`, names only) and
Career points (top ten of players in the league and the Hall of Fame, real seasons before the league included).
Nothing shows leaders, past seasons' team numbers, notable games, league averages or past injuries, although the
archive now keeps all of them.

**The ten pages** (group Stats; addresses fixed for all builders). Picker keys: the shell's `s` season, `t` team, `ph`
"r" / "p", `v` view, plus `w` which players, `k` which stat or kind. Every player name is `plink`, every team short
name `tlink(tid, ab, season)`; the see-also line ties the pages together; a page about a past season shows no button
that acts on today's league.

1. `stats/players` **Player stats.** Season (every season kept, the one under way, and "Whole careers" after the
   newest), team ("All teams" or one, the teams as they were that season), regular season or playoffs (when there are
   playoff numbers), view (per game, totals, per 36 minutes, advanced, best games), who (season: regulars, everyone,
   rookies, watch list; careers: everyone, still playing, left the league, Hall of Fame).
   - Rows: a season from `ARCH.players(S)` (the season under way is answered live in the same shape, so a traded
     player has one row per team there too); careers from `ARCH.index()` (`t`, `o`: in-league totals) or, with a team,
     `ARCH.franchise(tid)`. All teams: one row per player, his total, under his last team, every team he played for
     named under his name; one team: his part with that team. Without `ARCH` (it never fails to load, but guarded) the
     season under way comes from `G.players` as before.
   - Columns per view: per game (GP, Min, Pts, Reb, Ast, Stl, Blk, 3PM, TO, +/−, FG%, 3P%, FT%, TS%, Eff); totals (as
     today, plus games started at the end: "–" where they were not recorded); per 36 (as today); advanced for a season
     (PER, EWA, TS%, eFG%, USG%, AST%, REB%, STL%, BLK%, TOV%: all computed from the season's own league totals,
     `advCtx`); advanced for careers only what needs no season's league totals (TS%, eFG%, TOV%, threes per 100 shots,
     free throws per 100 shots, assists per turnover), the page says why; best games (his best single game that
     season in Min, Pts, Reb, Ast, Stl, Blk, 3PM, FGM, FTM, OReb, +/− from `ARCH.ratings(S).H` / `HO`; for careers his
     career bests, read from every season's ratings record once, cached).
   - Minimums as today (FG% and TS% 3 shots a game, 3P% one three a game, FT% 1.5 free throws a game, rates 8 minutes
     a game), written under the table. Regulars: 60% of his team's games (the season's length for a finished season).
   - Arrival from Leaders: `go("stats/players", { s, ph, v, o: "<column>" })` sorts the table by that column once.
2. `stats/leaders` **Leaders.** Season, regular season or playoffs, per game or totals, and the stat (`k`). Twenty
   lists of ten would be about six screens; instead the page shows the chosen stat's top ten, a link to the whole
   table sorted by it, and under it one short table "Every stat's leader" (one row per stat: who leads and by how
   much; a tap on a row shows that stat's top ten). About 1.7 screens, every list one tap away. Stats: points,
   rebounds, assists, steals, blocks, threes, minutes, FG%, 3P%, FT%, true shooting, PER, wins added (EWA). Minimums,
   the archive's own rule so the stored leaders agree: per game and the advanced numbers 60% of the season's games
   (of the most any team has played, for the season under way; rates also 8 minutes a game); FG% 300 made over an
   82-game season, 3P% 82, FT% 125, true shooting 300 shots made (scaled to the season's length or to the games
   played so far). Playoffs: per game 4 games (or the most anyone played), FG% and true shooting 30 made, 3P% 10,
   FT% 15. Computed from the full rows; the test checks them against `ARCH.leaders` and `ARCH.season(S).ld`.
3. `stats/byyear` **Each season's leader.** Stat, per game or totals, regular season or playoffs. Above the table: who
   leads in this league's records among players still in the league, and who leads all time. One row per season,
   newest first: the leader (name, team, value) and the career leader through that season. From every season's player
   record (`ARCH.all("ar-p")`, read once, "Loading…" meanwhile) plus the season under way; the results are cached
   per league and last archived season. Career per-game and percentage leaders use the all-time page's minimums.
   (Its name is our own: not either label the spec rules out.)
4. `stats/alltime` **All-time leaders.** Stat (totals, per game, percentages, and "whole career" choices for games,
   points, rebounds and assists that count real seasons before the league; those four alone, regular season and all
   teams only, because the archive's totals are in-league only and real seasons are kept only as `c`), team (whole
   league or one franchise: `ARCH.franchise`), regular season or playoffs, who (everyone, still playing, left the
   league, Hall of Fame). Every qualified player, ten to a page; a player still in the league is marked "now" with
   his team, Hall of Fame rows tinted. The page always says which count it shows ("in this league only" / "whole
   career, real seasons before this league included"). Minimums: per game 300 games over 82-game seasons (scaled to
   the league's season length); FG% 1,500 made, 3P% 250 made, FT% 500 made (regular season; a third of that in the
   playoffs: 100 games, 500, 80, 160). Today's "Career points, real totals included" list is the whole-career points
   choice.
5. `stats/records` **Records.** View: single game, a season, a career, teams; regular season or playoffs; the whole
   league or one franchise. Each record: what, the number, who (a link), his team and season; a single game opens
   its box score when it is kept (the notable list of that season finds it; every notable game's box score is kept).
   Single game from `ARCH.bests` (min, pts, reb, ast, stl, blk, 3PM, FGM, FTM, OReb); season from every season's
   player record (totals; averages with 60% of the games; FG%, 3P%, FT% with the season minimums), finished seasons
   only; career from the index or the franchise; teams from every season record (best and worst record, titles) and
   every result (most and fewest points in a game, biggest win, longest winning and losing streaks inside a season).
   Every record League > History shows today stays: `G.rec` (kept since the league began) is shown where the archive
   started later than the league and `G.rec` holds a better mark, said so in words.
6. `stats/teams` **Team stats.** Season, regular season or playoffs, view: per game, totals, opponents, advanced
   (pace, the real team's pace where known, offense and defense per 100 trips, net, eFG%, threes per 100 shots, free
   throws per 100 shots, turnovers per 100 trips, offensive rebound share), game plans. Ranks under the numbers (1 =
   best), your team tinted, a team's short name opens the team, a row of the season under way opens its full line
   (the existing `hits` pop-up). From `ARCH.season(S).ts` (the 41 numbers `G.tstat` counts, kept at every season's end;
   the season under way live). A season without them (before Stage 23 on that device) shows wins, losses and points
   for and against from the season record, and says so. Everything `HI_tsTable` showed stays reachable here; the
   table leaves League > Teams, which keeps Power rankings and gets one line of links.
7. `stats/ratings` **Player ratings.** Season, team, who (as today). The season under way from `G.players` (as today:
   everyone, prospects too); a past season from `ARCH.ratings(S).P` (ratings at that season's end; a season rebuilt
   from older saves has only overall and age, the others "–"). Columns: Ovr, Pot, Age, the twelve ratings.
8. `stats/games` **Big games.** Kind (every big game, 50 points, a triple-double, 20 rebounds, 20 assists, 8 steals,
   8 blocks, 10 threes), season (or all seasons), team; the search box finds a player. Each row: the player, his team,
   the opponent and the score, his line (sortable), why it is listed, when; a tap opens the box score (kept for good).
   From `ARCH.notable(S)` (`ARCH.all("ar-g")` for all seasons, cached). The rule is the archive's (`ARCH.NBW`).
9. `stats/averages` **League averages.** One row per season (the season under way "so far"): points, pace, FG%, 3P%,
   FT%, eFG%, threes and free throws tried, rebounds, assists, steals, blocks, turnovers, fouls per team a game, and
   the average age of players on a roster at the season's end. From `ARCH.season(S).lg` (league totals) and
   `ARCH.ratings(S).P` (ages), each season's few numbers cached once worked out.
10. `stats/injuries` **Injuries.** Season, team, view: hurt now (the season under way: what, games still to miss),
    every injury of the season (`ARCH.moves(S).inj`: who, team, what, games he was expected to miss, when), and a
    count per team (injuries, games expected to be missed, players hurt now). Seasons whose moves were kept only from
    the archive's arrival say so.

**Every state** each page handles: the season under way (regular season, play-in, playoffs, each offseason step: the
season just played is the one shown), any archived season, a thirty-season league, a brand-new league (no games: a
plain sentence saying what will be here and when), an older league whose records start late (`ARCH.keptLine()` under
the table), a season still being read ("Loading…": the archive draws the screen again), and no IndexedDB (the archive
runs from memory; nothing here touches storage). Nothing is saved in the league: page state lives in the shell's
`PG_Q` and the kit's table state; computed lists in `SP` (memory, per league).

**Reading the archive cheaply.** A page about one season reads that season's records (one each). Pages about all
seasons (each season's leader, all-time season records, team records, big games of all seasons, league averages,
career bests) read each kind once (`ARCH.all`), say "Loading…" meanwhile, and cache what they work out per league,
last archived season and (for the season under way) day. All-time career lists come from the index alone.

**Functions other builders may call** (details in "What was built"): `SP_seasonRows(S, po, t)`, `SP_statCols(view,
A, careers)`, `SP_tsRows(S, po)`, the pop-up `{ k: "spbox", s, d, i }` (any kept box score of any season, action
`spbox`), and `go("stats/players", { s, t, ph, v, w, o })`.

**What I will not do, and why.**
- No new stored data: everything shown is stored already or worked out from what is (no `MIGRATIONS` step).
- No PER, EWA or usage over careers: each needs the league totals of every season it spans; a career number made from
  one pooled league would not be true.
- No ranking of every single game (only the archive's best ten per stat a season and the notable games are kept).
- League > Teams' power rankings, League > History's own lines and the player's page are other builders'; I change
  only `vRecords` (to a line of links) and League > Teams' team stats and injury report (to a line of links).
