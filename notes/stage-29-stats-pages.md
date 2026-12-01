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
   career, real seasons before this league included"). Minimums: see "What was built" (per game 300 games, percentages
   by shots made; the playoffs much less). Today's "Career points, real totals included" list is the whole-career points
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

### What was built (the record)

Commits on `pg/stats`, cut from `pg-base-1`: `30c5dfe` (the design above), `035c03b` (Player stats and Player ratings
moved out of pages.js unchanged), `d12c232` (the ten pages), `490d873` (Team stats from the league's own counts for the
season under way; menu rows and older tests follow the pages that moved), `a667217`, `54850a9`, `d1ffdac`, `944d325`
(tests; Records' older marks), and the notes commit.

**Decisions that differ from the design, and why.**
- *One picker for whose numbers* on Player stats and All-time leaders. Four closed pickers do not fit one 358 px line
  (the narrowest pill is about 80 px), so five pickers made three lines. Team and "which players" are one picker now,
  key `t` (the shell's team key, so `go("stats/players", { t: 5 })` and any `t=5` address still open that team): its
  choices are the groups (Regulars, Everyone, Rookies, Watch list; for careers Everyone, Still playing, Left the
  league, Hall of Fame) and then every team, named as it was that season, its short name on the closed picker. An older
  address with `w=…` is read into it (`SP_fold`). A team's rookies or watched players are no longer one choice.
- *The phase picker* shows "Season" / "Playoffs" on the closed picker (its wheel says "Regular season"), so three
  pickers fit a line on every Stats page.
- *All-time leaders' whole careers* are a picker of their own (`c`: "In this league only" / "Whole career, real
  seasons too"), offered only for games, points, rebounds and assists, the regular season and the whole league: the only
  numbers kept with real seasons (`ARCH.index()` entry `c`). The page says which count it shows, every time.
- *Team stats of the season under way* (and of the season just played, until the next starts) come straight from
  `G.tstat`, not from the archive's live answer, whose cache is keyed by day and would show a refill from box scores
  only the next day. Earlier seasons come from `ARCH.season(S).ts`.
- *Menu rows* `records`, `injuries` (app.js) are replaced by the pages' own rows of the same ids; `career-pts` is
  registered again in pg-stats.js to open All-time leaders with whole careers; `league-teamstats` (history.js) is the
  Team stats page's row. Two rows are new: `stats-best` (best games) and `stats-careers` (whole careers).

**Where the code is.** `pg-stats.js` (sections: shared; player rows; Player stats; Player ratings; leaders; Leaders;
careers; All-time leaders; Each season's leader; box score; Team stats; Records; Big games; League averages; Injuries)
and `pg-stats.css`. Outside them: `app.js` `vLeague` (League > Teams lost its injury report; one line) and `vRecords`
(now a line of links); `history.js` (the team stats table, its views, chips and actions removed: `HI_TSV`, `HI_tsVal`,
`HI_tsGames`, `HI_tsTable`, `ACTS.hitsm`, `hitspo`, `hitssort`, the `league-teams` slot and the `league-teamstats` row;
`SHEETS.hits` takes the phase it is opened with, `s.po`); `history.css` (two rules of the removed table);
`pages.js` (the two pages and `PG_VIEWS`, `PG_hasPO`, `PG_statCols`, `PG_statRows`, `PG_RAT`, `PG_archRows` moved out:
now `SP_VIEWS`, `SP_hasPO`, `SP_statCols`, `SP_leagueRows` / `SP_seasonRows`, `SP_RAT`); `index.html` (two lines).

**Pages, as built.** Addresses and picker keys as in ADDRESSES; `t` is the merged picker above on stats/players and
stats/alltime, the plain team picker elsewhere. Every name is `plink`, every short name `tlink(tid, ab, season)`;
"Loading…" while a record is read; `ARCH.keptLine()` under the table wherever a season or a list includes records from
before the archive.
1. `stats/players` Player stats. Pickers: season (`s`: seasons, then `car` Whole careers), whose numbers (`t`),
   phase (`ph`, when there are playoff numbers), view (`v`: `pg`, `tot`, `p36`, `adv`, `best`). Rows: `SP_seasonRows`
   (a season: `ARCH.players(S)`, live for the season under way; one row per player, his total under his last team, every
   team named in order; with a team chosen his part there), `SP_careerRows` (careers: the index's `t` / `o`; a franchise:
   `ARCH.franchise`). Columns: per game GP, Min, Pts, Reb, Ast, Stl, Blk, 3PM, TO, +/−, FG%, 3P%, FT%, TS%, Eff; totals
   GP, Min, Pts, Reb, OReb, Ast, Stl, Blk, FGM, FGA, 3PM, 3PA, FTM, FTA, TO, PF, +/−, GS (games started, "–" where not
   recorded); per 36 as before; advanced for a season PER, EWA, TS%, eFG%, USG%, AST%, REB%, STL%, BLK%, TOV% (app.js
   `ADV` over the season's `advCtx` of every player's total line); advanced for careers TS%, eFG%, TOV%, 3PA rate
   (100 × 3PA / FGA), FT rate (100 × FTA / FGA), Ast/TO; best games Pts, Reb, Ast, Stl, Blk, 3PM, FGM, FTM, OReb, Min,
   +/− (a season: `ARCH.ratings(S).H` / `HO`, the best of his rows, or his row with the team chosen; careers: every
   season's ratings record folded once by `SP_over`, plus the season under way). Minimums as before: FG% and TS% 3 shots
   a game, 3P% one three a game, FT% 1.5 free throws a game, per 36 and rates 8 minutes a game; Regulars 60% of the
   team's games (a finished season: the season's length, capped by the most anyone played). Table ids `pstats-<view>`
   and `pstats-<view>-c` for careers; `go("stats/players", { o: "<column>" })` sorts once by that column (`SP_once`).
2. `stats/leaders` Leaders. Pickers: season, phase, view (`pg`, `tot`), stat (`k`): pts, reb, ast, stl, blk, tpm, min,
   fgp, tpp, ftp, ts, per, ewa (`SP_LD`). The chosen stat's top ten (`lead-top`: player, GP, made–tried for a
   percentage, the value), "Every player, sorted by …" (Player stats of that season, sorted), then "Every stat's leader"
   (`lead-all`: 13 rows, the chosen one marked; a tap sets `k`, `ACTS.spld`). Minimums (`SP_val`): per game and advanced
   60% of the season's games (`ARCH.season(S).ng`; the season under way: the most games any team has played), advanced
   also 8 minutes a game; FG% 300 made, 3P% 82, FT% 125, TS% 300 shots made, each × games / 82; playoffs: 4 games (or
   the most anyone played), FG% and TS% 30 made, 3P% 10, FT% 15. The same rule as the archive's stored leaders, which
   the test compares row by row. Two screens long, every list one tap away.
3. `stats/byyear` Each season's leader. Pickers: stat (`SP_BY`: the leaders' stats without PER and EWA), view, phase.
   Above the table: who leads among players in the league now and who leads all time (in this league; from
   `SP_atList`). Rows: the season under way ("so far"), then every archived season, newest first: its leader (from its
   players' merged rows, the season's minimums) and the career leader in this league when it ended (cumulative sums in
   season order; per game and percentages with the career minimums). `SP_byWork` over every `ar-p` and `ar-s` record,
   once per league and archived season.
4. `stats/alltime` All-time leaders. Pickers: stat (`k`, `SP_AT`: games, the counts as totals, offensive rebounds,
   shots made, free throws made, turnovers, games started, the counts per game (`pts-g` …), FG%, 3P%, FT%, TS%), whose
   (`t`), phase, whole careers (`c`). Rows: every index entry with games (or, for whole careers, real games); a
   franchise: `ARCH.franchise`. Career minimums (`SP_carGp`, `SP_carNeed`), on what was tried: per game 300 games × NG / 82
   (50 in the playoffs); FG% 3,000 shots taken, 3P% 750 threes taken, FT% 1,000 free throws taken, TS% 3,000 shots
   taken (× NG / 82; playoffs 300, 80, 120, 300). A season's lists count what was made, as the archive's do. Players
   still in the league say "Now" and their team; Hall of Fame rows tinted.
5. `stats/records` Records. Pickers: view (`v`: `game`, `season`, `career`, `team`), phase, team (`t`, "Whole
   league"). Single game: `ARCH.bests(i, { tid, po, n: 1 })` for points, rebounds, assists, steals, blocks, threes,
   offensive rebounds, shots made, free throws made, minutes (one franchise in the playoffs: `SP_teamPoBest(tid)`, every
   season's `ar-q` `HO` rows, each player's best playoff game with each team; see the re-check); the box score button when the game is in that season's
   notable list (`SP_findGame`); a mark of `G.rec` from before the full records (its season before `ARCH.since().on`)
   that beats every archived game is shown as its own row ("…, before the full records", "any game"). A season
   (`SP_srWork`, finished seasons): totals and averages of points, rebounds, assists, steals, blocks, threes, FG%, 3P%,
   FT% (the season minimums; a franchise: his part with it, 60% of the season's games), plus `G.rec.s` from before the
   full records. A career: the all-time lists' first (games, minutes, points, rebounds, assists, steals, blocks, threes,
   points / rebounds / assists a game, and whole careers for games, points, rebounds, assists). Teams (`SP_trWork` over
   every `ar-s` and `ar-g`, plus this season's results): best and worst record (win share), most and fewest points in a
   game, biggest win, longest winning and losing streak inside one regular season; in the playoffs most points, fewest,
   biggest win, titles.
6. `stats/teams` Team stats. Pickers: season, phase (when the season has playoff numbers), view (`pg`, `tot`, `opp`,
   `adv`, `plan`). Numbers by `SP_tsCalc` (Stage 23's formulas, `HI_tsCalc`, copied so the page does not reach into
   history.js; the test checks them against a third count). Columns: per game G, W, Pts, Opp, Diff, FG%, 3P%, FT%, Reb,
   OReb, Ast, Stl, Blk, TO, PF; totals G, Pts, Opp, FGM, FGA, 3PM, 3PA, FTM, FTA, Reb, OReb, Ast, Stl, Blk, TO, PF;
   opponents Pts, FG%, 2P%, 3P%, 3PA, FTA, Reb, OReb, Ast, TO; advanced Pace, Real (real leagues to 2026), Off, Def, Net,
   eFG%, 3PA%, FT rate, TOV%, OReb%, Opp eFG%; game plans Balanced, Inside, Threes, Star, Normal D, Press, Pack. Ranks
   (`SP_ranks`: 1 + the teams strictly better; turnovers, fouls and what opponents do: fewer is better) under each
   number. A row of the season under way (or the one just played) opens the full line (`ACTS.spts` → `hits` with the
   phase); an earlier season's row opens the team. A season without kept team totals (rebuilt from an older save)
   shows W, L, Pts, Opp, Diff from its standings and says so.
7. `stats/ratings` Player ratings. Pickers: season, team, which players (`w`: Everyone, On a team, Free agents, Draft
   prospects (this season only), Rookies, Watch list). This season from `G.players` as before; a past season from
   `ARCH.ratings(S).P` (at that season's end; a rebuilt season's rows without the rating list show "–").
8. `stats/games` Big games. Pickers: season (and `all`), kind (`k`: every big game, 50 points, triple-doubles, 20
   rebounds, 20 assists, 8 steals, 8 blocks, 10 threes: bits of `ARCH.NBW`), team. Columns: player (his team, home or
   away, the opponent), Pts, Reb, Ast, Stl, Blk, 3PM, Min, Score (W or L and the score), When (season and day), Why. Sorted by
   the kind's stat. A tap opens the box score (`spbox`).
9. `stats/averages` League averages. No pickers. One row per season (the season under way "so far"): per team a game
   Pts, Pace (48 × (FGA + 0.44 FTA − OReb + TO) / (player minutes / 5), all teams together), FG%, 3P%, FT%, eFG%, 3PA,
   3PM, FTA, Reb, OReb, Ast, Stl, Blk, TO, PF, and Age (the average age of players on a roster at the season's end,
   `ARCH.ratings(S).P`; now for the season under way). From `ARCH.season(S).lg`; a season without league totals shows
   dashes and says why.
10. `stats/injuries` Injuries. Pickers: season, view (`v`: `now` Hurt now, this season only; `all` Every injury;
    `teams` By team), team. Hurt now: `G.players` on a team with `inj` > 0 (injury, games still out, overall). Every
    injury: `ARCH.moves(S).inj` (who, team, injury, games he was expected to miss, when). By team: injuries, games
    expected out, players hurt now (this season).

**The box score of any kept game.** `SHEETS.spbox` / `ACTS.spbox` (`{ k: "spbox", s, d, i }`; `addr = true`, so it
comes back on a reload): `ARCH.box(S, d, i)` drawn with app.js `boxTable`; "Loading…", or a plain sentence when the
game was not kept (and which games are).

**Functions other builders may call.**
- `SP_seasonRows(S, po)`: one season's player rows (shape above). Example: `const D = SP_seasonRows(2031, false); if
  (!D.wait && !D.none) for (const r of D.rows) …` (`r.teams` has his part with each team).
- `SP_careerRows(po, t)`: careers, the whole league (`"all"`) or one franchise (a tid).
- `SP_statCols(view, A, careers)`: the column sets of Player stats for the kit (`A = advCtx(lines)` for advanced).
- `SP_tsRows(S, po)` and `SP_tsCalc(row of 41)`: every team's numbers in a season.
- `SP_leadAll(D, S, po, view, ng)`: every stat's qualified list for a season; `SP_val(d, line, Q)`: one value with
  the minimums.
- `SP_atList(d, po, t, whole)`: an all-time list (`d = SP_ATK["pts"]`).
- `SP_over(name, kinds, fn)`: work something out from every stored season of some kinds once, with Loading.
- The pop-up `{ k: "spbox", s, d, i }` or `data-a="spbox" data-s data-d data-i`: any kept box score.
- `go("stats/players", { s, t, ph, v, o })`; `go("stats/leaders", { s, ph, v, k })`; `go("stats/alltime", { k, t,
  ph, c })`; `go("stats/records", { v, ph, t })`; `go("stats/games", { s, k, t })`; `go("stats/injuries", { s, v, t })`.

**Stored state: nothing new in the league.** No save-shape change, no `MIGRATIONS` step, no KEEP kind, no archive
change. Memory only: `SP.c` (worked-out lists, keyed by league and archived season or by the live state), `SP.wm` (per
record), `SP.p` (reads in flight); all emptied when a league loads.

**Reading the archive.** One season's page reads that season's record (and `ar-s` for its length on Leaders).
`SP_over` reads every stored season of a kind once (its cache is keyed by the league, the first and last archived
season, a backfill still running and the bytes the archive has written, so new records start the work again) (`ARCH.load`, so the records go through the archive's own small
cache and are not held: only the result is), says Loading meanwhile and draws again when done: career bests (`ar-q`),
Each season's leader (`ar-p`, `ar-s`), season records (`ar-p`, `ar-s`), team records (`ar-s`, `ar-g`), every big
game (`ar-g`), League averages (`ar-s`, `ar-q`). Single-game records use `ARCH.bests` (the archive's `ar-s` list).

**Measured** (headless Chrome, 390x844, a 30-season league from 2016, 2045-46 day 41: 31 seasons, 1,535 players with
a career here, 5,074 big games; the other builder's tests were running on the same four processors). Processor
slowed six times; lowest / middle / highest of five, the whole screen drawn and painted:
- Player stats this season 72 / 79 / 88 ms (sort 37 / 42 / 60, page turn 43 / 46 / 48); a past season 74 / 76 / 130;
  whole careers (1,535 rows) 85 / 94 / 154 (sort 42 / 58 / 98, page 55 / 64 / 66); career best games 63 / 81 / 144.
- Leaders 48 / 58 / 62, a past season 59 / 65 / 120. Team stats 68 / 74 / 75, a past season 80 / 87 / 158 (sort
  43 / 46 / 48). Player ratings 75 / 78 / 123, a past season 74 / 84 / 114.
- All-time leaders 51 / 54 / 54 (sort 24 / 25 / 26), whole careers 57 / 61 / 71. Each season's leader 54 / 59 / 86.
  Records: single games 54 / 62 / 84, seasons 47 / 49 / 50, teams 39 / 43 / 46. Big games of all seasons (5,074 rows)
  51 / 80 / 97 (sort 35 / 44 / 58, page 42 / 51 / 72). League averages 45 / 50 / 91. Injuries 58 / 67 / 71.
- First visit, nothing read yet, normal speed: most pages 10 to 60 ms; the all-season work once: Each season's leader
  189 ms, career best games 125, team records 80, season records 78, single-game records 69 (reading `ar-s`), League
  averages 55. Slowed six times these would be about a second, once a visit, with "Loading…" shown meanwhile.
- Page lengths at 390 px, in screens (first table row from the top, px): Player stats 1.33 (395), Player ratings
  1.31, Team stats 1.31, Injuries 1.24, Big games 1.41, All-time leaders 1.34 (478), Each season's leader 1.47 (541),
  League averages 1.15, Records 1.00 to 1.34 (311), Leaders 2.02 with its top ten and the row of every stat's leader
  (2.05 at 320 px; Player stats 1.40 there).

**Tests** (in `tests/run-all.mjs`, 139 now: the 134 before plus five).
- `pg-stats-players` (about 20 s): the season under way (every player a row; a player moved between two teams is one
  row with both teams named, his two parts add up; games started five a team a game; PER and usage against `ADV` on
  the league's own lines; best games against this season's box scores); 2016-17 from the archive (every player who
  played; 40 players' games and points against their own `p.h` rows; best games against that season's box scores; its
  playoffs); whole careers (every index entry; 40 players' career totals against `p.h` + `p.s`; players who left
  against their index entries; Still playing, Left the league; career bests from every season's highs); `o` sorts
  once; an older `w=` address; ratings of 2016-17 (every row; overall against `p.h`; no prospects); Loading after a
  reload; two lines of pickers at 390, three at most at 320.
- `pg-stats-leaders` (about 15 s): Leaders of 2016-17 against the archive's stored leaders (points a game, totals,
  FG%, playoff totals), the stat rows and a tap on one, the link to the sorted table, rebounds a game this season
  against the league's lines, the page's length; Each season's leader against the stored leaders and against career
  sums made here from the raw records, who leads now and all time; All-time leaders against `p.h` + the index (25
  rows), whole careers against `p.c` + the index, Now marks and Hall of Fame tints, Hall of Fame only, no whole-career
  choice in the playoffs, one franchise against the raw records, the per-game minimum's empty list.
- `pg-stats-records` (about 15 s): single games against every highs record and box score (whole league and one
  franchise), `G.rec`, the box score of the 50-point record; seasons against raw sums; careers against `p.h` / `p.c` and
  the index; teams against every result (best record, most points, streaks); Big games against the raw notable lists
  (one season, 50 points, all seasons), the box score of one from the kept box scores, the search box, a game not kept.
- `pg-stats-teams` (about 10 s): Team stats of 2016-17 against the standings and the players' rows summed per team,
  totals, advanced against this test's own possession formula, the playoff teams, this season's rows opening the full
  line; League averages against the standings, the team totals and the rosters' ages; Injuries (hurt now, this season,
  2016-17 and by team, against the raw lists); League > Teams' line of links.
- `pg-stats-edge` (about 35 s): every page (20 views) in a brand-new league (each says plainly that nothing has been
  played), in the playoffs, the draft, re-signing, free agency, the next season, at 320 px, without IndexedDB, and on a
  save made on old/v20 two seasons in (kept line, a rebuilt season's team stats and averages, `G.rec`'s older marks).
- Each of the five fails on `pg-base-1` (run against a copy of it served on the same ports: none prints `ERRORS []`).
- Changed because the screen moved (what each protects is kept): `history-teamstats` (the table is on Stats > Team stats:
  the same counts, views, sort both ways, a trade changes nothing, the full line with ranks and real pace, the playoffs
  and the offseason, KEEP `tstats`, a new season, the old-save refill and v20 note, invented players; League > Teams
  keeps power rankings and links to it; "a chip keeps the page where it was" became "a sort keeps the page where it
  was", since the pickers sit at the top of the page), `rec-shell-pages` (the merged picker `t`, the careers choice in
  the season picker), `rec-shell-links` (Records and Career points are followed to their pages: every holder and team a
  link, players still in the league marked), `rec-shell-recheck` (the double tap goes to Team stats' new address),
  `rec-shell-router` (the `t` picker's default is `q`), `fix-nav-pages` (the merged picker; five views),
  `fix-nav-menu` (five views of Player stats). `t5`, `t7` and `t9` only print what League > Teams and History show
  and still pass.

**Known limits.**
- PER, EWA, usage and the shares are season numbers only (no true career value without each season's league totals).
- (Fixed by the re-check: a team's playoff single-game records now come from every player's best playoff game with it.)
- Big games and records link a box score only for games in a season's notable list; a team-level record (most points)
  has no box score link.
- Team streaks are counted inside one regular season.
- Each season's leader and the season records count seasons in this league only; for an older league the rebuilt
  seasons hold only the players who were still in the league then, which the kept line says.
- The first visit to an all-season page on a 30-season league works for about a second on a phone (once a visit).
- The merged "whose numbers" picker has no "rookies of one team".
- Not seen on a real iPhone.

**How Dustin checks it.** Tap Stats in the bottom bar: Player stats, with chips for every Stats page. Pick a past
season with the arrows, or Whole careers after the newest. Tap Leaders: the top ten scorers, and under them every
stat's leader; tap Rebounds there. Tap All-time and choose Whole career: the career points list with real seasons. Open
Records, tap Box score next to the points record. Open Big games, All seasons, and tap a 50-point game. League > Teams
now ends with a line to Team stats and Injuries; League > History with a line to Records.

**Test runs.** Full regression on `833bc79` (`CHROME=… PORT=4300 JOBS=2 RETRY=1 node tests/run-all.mjs`, the other
builder's tests sharing the four processors): 139 of 139 in 13.4 minutes; `t31` and `office-owner` passed on their
second try (`office-owner` is on Stage 26's list of tests that fail now and then on a random league; `t31`'s "every
slot appears on its screen" passed alone at once and on its retry, and nothing it checks moved in this stage). After the
last code commit (`7455fa0`): the five Stats tests, `mig`, `t26`, `t27`, `t31` and `history-teamstats` pass. The engine
was not touched (no `tests/test.mjs` run needed: only pages, a menu row and the team stats table changed).

**For the merge with Stage 30 (Players) and the next wave.** Lines outside `pg-stats.js`, `pg-stats.css` and the
`tests/pg-stats-*` files:
- `app.js`: `vLeague`, League > Teams branch (the injury report expression, one line); `vRecords` (whole body). No
  other line; the `records`, `injuries` and `career-pts` menu rows are replaced from pg-stats.js by id, not edited.
- `pages.js`: the block "Stats > Player stats and Player ratings" (from `PG_VIEWS` to the end of `PG_archRows`) moved
  out. If the Players page calls `PG_statCols` or `PG_archRows`, point it at `SP_statCols(view, A, careers)` /
  `SP_seasonRows(S, po)` (rows carry `teams`, a player's part with each team).
- `history.js`: the team stats table (from `HI_TSV` to the `hitssort` action) replaced by one comment line; `SHEETS.hits`
  two lines (the phase from `s.po`); the `league-teamstats` menu row deleted. `history.css`: two rules deleted.
- `index.html`: `pg-stats.css` after `pages.css`, `pg-stats.js` after `archive.js` (the Players builder adds its own
  lines next to them: keep both).
- `tests/run-all.mjs`: five names at the end of `LIST` (keep both builders'). Changed tests: `history-teamstats`,
  `rec-shell-pages`, `rec-shell-links`, `rec-shell-recheck`, `rec-shell-router`, `fix-nav-pages`, `fix-nav-menu`.
- `CLAUDE.md`: a file bullet, the test count (139 here: add the other builder's), a Testing bullet, a paragraph at the
  end. `NOTES.md`: one line at the end.

### Re-check (an independent second pass over the finished Stats pages)

Done by a fresh reader who trusted nothing in the builder's report: the diff from `pg-base-1` was read whole (the code,
the notes, every changed test line by line), then every page was tried on the running game and every number counted
again by a route the page does not take. What was found is fixed in `a3dcbec`, `ef2775e`, `3b57b8d` and the notes
commit after them. Nothing in the save or the archive changed; no `MIGRATIONS` step, no `kit:` or `archive:` commit.

**What was tried.** Leagues auto-played for this pass: from 1990 (the Bulls, fourteen seasons, 2003-04 with a 66-game
1998-99 in it) and from 2005 (twelve seasons, a 66-game 2009-10), plus the builder's 30-season league for timings.
- *Truth, counted another way*, in the regular season, in the playoffs and in the draft just after the season was
  stored, on both leagues: every row of Player stats (totals, per game, per 36, advanced, best games; regular season and
  playoffs) against every box score of the season summed here, straight from the box database; a traded player's
  teams in order and each part (gp, points, starts, best game with that team); regulars; Leaders (13 stats, per game
  and totals, both phases, the season under way and the last one) against qualified lists made here from the box
  scores with the stated minimums, and against the archive's stored leaders; Each season's leader (10 stat and view
  choices, both phases, every season) against the raw `ar-p` records summed here, the career leader after each
  season by cumulative sums; All-time leaders (11 stats, both phases, 25 places each) against every raw `ar-p` record
  plus the season under way, the whole-career points list against `p.c` and the raw departure records; one
  franchise's careers and its all-time list; career best games against every raw `ar-q` high plus this season's box
  scores; the Still playing / Left the league / Hall of Fame filters and tints against the index; Records (single
  game for the league and two franchises, both phases, against the raw `ar-q` highs; season records against the raw
  `ar-p`; team records against every raw result and standing; titles; the box score link opens a game where he has
  that many); Team stats of the last season and the season under way (per game, totals, opponents, advanced with this
  pass's own possession formula) against the box scores; a middle season against its standings; Player ratings of
  three past seasons against raw `ar-q`; Big games (all seven kinds) against a scan of every box line with the rule,
  all seasons against every raw notable list; League averages (every season's age, the last season and the season
  under way against the box scores); Injuries against the raw `ar-t` and the rosters. All agree but for what is listed
  below.
- *Every column of every page sorted both ways* (1,006 sorts): numbers in order, blanks last both ways.
- *Every page, every picker's first, second, middle and last two choices and both arrows at both ends* (about 150
  drawings a state) in: mid-season, the end of the regular season, the playoffs, the draft, re-signing, free agency,
  opening day and day 1; a new 2026 league at day 0 and a new 1990 league; an invented-players league; no IndexedDB;
  320 px in dark mode; saves made on the tag's code on the same site (regular season, playoffs, draft, re-signing, free
  agency; each played on into the next season and walked again); saves made on old/v20 (draft, regular season) and
  old/v21 (playoffs, free agency, re-signing). No page threw, printed "undefined" or "NaN", stayed on Loading, scrolled
  sideways, had a picker row of more than two lines (three at 320 px) or a tap target under 44 px; the older leagues
  say from when their records are whole.
- Every see-also link (and Back to the same address), the first name and team link of each page (and Back), a reload
  on each page with pickers set, the box score pop-up (reload keeps it, a name in it opens the player, Back, Back), a
  box score that was not kept, the menu's Stats group (all ten pages) and its search with 23 words a person might type.
- Double taps with a finger on every tap of the Stats pages' own (see 7 below); three quick taps on the season arrow.
- Export, delete and import of the 2005 league into a fresh browser: six pages identical before and after.
- The five new tests run against the tag's code (served on 4300 with its own old versions): each fails. The changed
  older tests: what each protected is kept (see the builder's list; the one number that moved is `fix-nav-pages`'
  picker count, 4 to 3, because team and "which players" are one picker now).
- Words: no label the spec rules out on any page, chip, picker, heading or menu row (Big games keeps "feats" among its
  hidden search words only, so a person typing it finds the page); every column has its words in a tip and the line
  under the table.

**What was found and fixed.**
1. *A franchise's playoff single-game records were wrong or empty.* With one team chosen and the playoffs, Records read
   `ARCH.bests`, which keeps only the five best games of the whole league in each playoffs: 8 of 10 records of one
   team showed "Nobody yet" although it had played playoff games, and a team's mark could be lower than its real best.
   Now `SP_teamPoBest(tid)` takes every season's `ar-q` `HO` rows (each player's best playoff game with each team, so
   complete), worked out once with Loading, plus the season under way. The page no longer says only the five best
   count. (The whole league's playoff records and every regular-season record were right: the league's best game of a
   season is always in its top five, and `tb` holds every team's best of each season.)
2. *"-1.0" for numbers that do not exist.* A player with 8 minutes a game but no shot showed TS% and eFG% of -1.0
   (and TOV% could): app.js's formulas give -1 back for "none", and the -1 sorted as a value. Now "–", last either way.
   (The shell's first Player stats had this too.)
3. *A box score of a past season named the teams as they are now*: a 2007-08 SuperSonics home game read "Thunder" and
   "at Oklahoma City". It now uses `teamThen` for the season (name, place, colours).
4. *Regulars of a past season* used today's games-per-team setting as the season's length: after a change to 50
   games, 2008-09's regulars needed 30 games instead of 49. Now the season's own length (`SP_ng`).
5. *Big games sorted by When* were out of order: the key was season × 100000 + day × 10 + game, and a day has up to
   fifteen games (game 14 of day 0 came after game 0 of day 1); a long playoff could also run into the next season.
   Now season × 1,000,000 + day × 100 + game.
6. *Whole-career lists* held players with none of that stat (0 points) at the bottom; now only those with some.
7. *A double tap on a row of "Every stat's leader"* opened a player: the first tap chose the stat and moved the page to
   its top ten, under the finger, and the second tap landed on a player of the new list. Taps are now ignored for
   0.4 s after that jump (the shell's quiet time).
8. *Memory over a long visit.* Every career, career best games, the all-time lists and big games of all seasons are
   worked out again each day played (their cache keys carry the day), and each day's lists were kept beside the older
   ones: visiting those pages daily added about 1 MB a day (from 28 to 52 MB in 24 days, measured with the garbage
   collector run). Now the newest of each kind replaces the one before (`SP_keep`): 28 to 29 MB, seven lists.
9. *Search*: "rookies" found only the draft; Player stats has a Rookies choice, so it is found now.

**The new test, `tests/pg-stats-recheck.mjs`** (about 40 s, last in `LIST`, 140 tests): a 2008 Seattle league two
seasons on (the team is Oklahoma City by then); each point above, counted another way (every playoff team's records
against its players' best playoff games with it from the raw records, 200 records; the blanks and their sort; a kept
2007-08 home game; 2008-09's regulars with a 50-game schedule set; time order of every big game and the sort key at a
day of eleven games and across seasons; whole-career assists; a double tap with a finger and a normal tap after it;
the search; five days of visits keeping the same number of lists). Against `88c1b23` (the builder's last commit),
served from a copy, all fifteen checks after the setup fail; on the final code all pass.

**Measured again** (headless Chrome, 390x844, the builder's 30-season league, 2045-46 day 40; processor slowed six
times; from the call or tap to the next painted frame; lowest / middle / highest of five; the load average was 0.6
when it started, the other pair's tests began during it).
- Going to a page from Home (its data read before): Player stats 69 / 76 / 120 ms, a past season 73 / 78 / 97, whole
  careers 74 / 84 / 156, career best games 67 / 85 / 109, Leaders 60 / 70 / 95, Team stats 71 / 73 / 89, a past season
  71 / 90 / 172, ratings 69 / 73 / 117, All-time 19 / 63 / 104, whole careers 53 / 70 / 112, Each season's leader 59 /
  64 / 71, Records 34 to 77, Big games of all seasons (5,074) 67 / 92 / 128, League averages 54 / 68 / 89, Injuries
  58 / 62 / 87. The same page drawn again in place: middles 53 to 87 ms.
- Sort: middles 24 to 54 ms (highest 103 on Team stats). Page turn: middles 24 to 61 (Big games of all seasons 61,
  highest 106).
- The season arrow on Player stats (the season's record read from the database, then drawn): 131 / 147 / 223 ms.
- First visit after a reload, slowed six times (first frame, then the whole page once Loading is gone): every career
  268 / 333 ms, career best games 80 / 489, All-time 260 / 325, Each season's leader 56 / 755, Records single games
  45 / 235, seasons 55 / 601, teams 41 / 342, Big games of all seasons 127 / 315, League averages 39 / 260. These are
  less than the builder's estimate of about a second.
- So the middles meet the brief (a page under 100 ms, a sort or page turn under 60) but for Big games of all seasons'
  page turn (61); single runs go over on a busy machine.

**Checked and left as it is.**
- Player ratings of the season just played, in the offseason, show today's ratings with ages a year on (as the game
  does everywhere in the offseason); the archive's record of that season (age at its end) is shown from the next season
  on. The page says "Ratings as they were at the end of …" only for earlier seasons.
- The phase picker's closed words are "Season" and "Playoffs" (the wheel says "Regular season"): short enough for three
  pickers a line; it reads well next to "Playoffs", less so on its own.
- Team stats show ten teams a page like every table (the old table showed all 30); the rank under each number says
  where a team stands without turning pages, and "All" is one tap.
- Career per-game and percentage minimums scale with today's games-per-team setting (`NG()`), as written in the notes.
- A single-game record's box score shows only when the game is in that season's notable list (a minutes record often
  is not, though your own games are kept): the builder's known limit stands.
- Not seen on a real iPhone or in Safari.

**Test runs of this pass.** Full regression on `3b57b8d` (the final code; only these notes after it),
`CHROME=… PORT=4300 JOBS=2 RETRY=1 node tests/run-all.mjs` with the other pair's tests on the same four processors:
140 of 140 in 14.8 minutes; `fix-office-roster` passed on its second try (its first: "your roster is over 15 after
your first pick", on Stage 26's list of checks that depend on a random league; nothing in it touches the Stats pages)
and then alone at once. `ONLY=fix-office-roster,mig,t26,t27`: 4 of 4. Before it, on the fixed code: the builder's five
Stats tests, `history-teamstats` and the new test pass alone. The engine was not touched (no `tests/test.mjs` run
needed).

**For the merge, on top of the builder's list.** This pass changed only `pg-stats.js`, `tests/pg-stats-recheck.mjs`,
one name at the end of `LIST` in `tests/run-all.mjs` (after the builder's five), `CLAUDE.md` (the test count, 140 here:
add the other builder's; one sentence in the Stats testing bullet) and these notes. New private names: `SP_keep`,
`SP.k`, `SP_teamPoBest`. A slip to own up to: one scratch test server of this pass was started without `PORT` and
listened on 3400, 3420 and 3421 for about a minute before it was stopped by its own process id.

**Pictures for Dustin** (390 px wide at 2x, retaken on the final code, a 1990 league fourteen seasons on, the Bulls in
2003-04): `1-player-stats`, `2-leaders`, `3-all-time-points-whole-careers`, `4-each-seasons-leader`,
`5-records-single-games`, `6-team-stats-advanced`, `7-big-games-all-seasons` (50-point games), `8-box-score-of-a-big-game`
(Karl Malone's 67), `9-league-averages`, `10-careers-best-games-dark`.
