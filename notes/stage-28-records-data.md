## Stage 28a: Records, the data half (nothing is ever forgotten: the archive, `ARCH`)

Asked for by Dustin on 2026-11-30 after playing the Stage 19-27 game: navigation and record-keeping as complete as the
best games of the genre. Stage 28 has two halves built at the same time: this one (DATA: `archive.js`, engine hooks in
`app.js`) and 28b (SHELL: the router, the menu drawer, the table kit, in `pages.js`). Pages come in Stages 29 to 32 and
read everything through the one object `ARCH` described here. All code is our own; nothing was taken from another game.

Branch `rec/data`, commits d86f89b (the design, written first) to the last one. For the player almost nothing changes
on screen yet: a tap on a player who has left opens a page instead of nothing, Office > Leagues says what the league's
records weigh, and a backup of a league with many seasons may ask for a second tap ("Getting the file ready").

### Design

**What was wrong.** Retired players, unsigned free agents (`startSeason`) and undrafted prospects (`endDraft`) were
deleted with everything about them; `p.h` / `p.hp` stopped at 22 rows, had one team per season and no row for a player
who ended a season unsigned; a season's standings, results, box scores and transactions were gone when the next one
started; nothing had ids, so nothing could link.

**Where things live.**
- The save (localStorage) keeps only what the game needs at once: `p.h` / `p.hp` stay (the award ladder, the snapshot,
  legends and the Claude facts read them synchronously), now without the 22-row cap and with a row for a season ended
  unsigned; plus the working data of the season under way (`G.ar`, a few fields on each player).
- Everything kept for good goes to the KEEP store (IndexedDB) as kinds starting `ar-`, **one record per season per
  table, written once**, arrays of numbers. Write-once matters: a record is never read, changed and written back, so
  seasons auto-played back to back in one go cannot overwrite each other, and a write never waits on a read.
- These kinds are "cold" in KEEP: once the database has a cold record it leaves memory, and a read fetches it again.
  `ARCH` holds what pages read in its own small cache (the newest 96 records). So memory does not grow with the
  league's age (measured below: holding a 30-season archive in memory costs about 90 MB).
- Without IndexedDB everything stays in memory (KEEP's existing fallback), so the visit still works.

**When.** `seasonEnd(S)` writes `ar-p`, `ar-q`, `ar-s`, `ar-g`, `ar-b` (retirees are still in `G.players` then, and go
into `G.ar.x`); `draftEnd` writes `ar-d`; the new `drop` event (just before `endDraft`, `startSeason` and `endFantasy`
delete players) adds them to `G.ar.x`; `seasonStart(S+1)` writes `ar-t` and `ar-x` for S and empties the working lists.
So a "cycle" S runs from opening day of season S to the eve of the next opening day: its transactions include the draft
held after season S and that summer's signings.

**Reading (the pattern for pages).** Page code draws at once; the database answers later. Every `ARCH` getter returns
the value when it has it, `undefined` while it is being read, or `null` when nothing is stored. When a draw got an
`undefined`, `ARCH` draws the screen again once (`keepRedraw()`, which keeps scroll and typing), after every read
asked for in that draw has answered:
```
// inside a page's draw function
const t = ARCH.players(2031);                                   // the season's player stats
if (t === undefined) return '<p class="note">Loading…</p>';     // ARCH draws the screen again when it has arrived
if (t === null) return '<p class="note">Nothing is kept for that season.</p>';
return t.R.map((r) => `${esc(ARCH.name(r[0]))} ${ARCH.ab(2031, r[1])} ${r[5]} points`).join("<br>");
```
The season under way is answered at once from the league itself in the same shape (`live: true`), so a page has one
code path. `ARCH.load(kind, S)`, `ARCH.allLoad(kind)` and `ARCH.indexLoad()` are the same reads as promises, for tests
and for code that is not drawing. Treat everything `ARCH` hands out as read-only. Nothing in a sim ever waits on a read.

**What this stage does not do, and why.**
- No pages: only the plain sheet for a player who has left (the tap on his name must work). Pages are Stages 29 to 32.
- `p.h` is not moved out of the save: fifteen places read it at once (award ladder, snapshot, legends, Claude facts),
  most in other areas' files, and a database read cannot answer at once. The save therefore stays about the size it
  was (4% bigger, measured below) instead of shrinking. The cap went, because a 23rd season row costs nothing.
- No running "records" table that is read, changed and written back each season (see write-once above): each season
  stores its own leaders and best games, and a helper merges seasons when asked.
- Game results of seasons before the archive cannot be rebuilt (the scores were deleted each season); nor can
  transactions, injuries, games started or highs. The one exception is the season during which the archive arrives:
  it is completed from that season's box scores when the device still has every one of them (added by the re-check,
  `AR_boxSeason` below); its transactions and injuries from before the arrival stay unknown.

### The save

```
G.ar = { v: 1,
  on,      // first season recorded from its first game on ("kept from"); null until that season starts
  first,   // earliest season that has any archive record (backfilled seasons included); null = none yet
  last,    // last season whose end has been archived; null = none yet
  back,    // 1 = an older save whose past seasons (up to bk) still wait for the backfill; 0 = done
  bk,      // older saves only: the last season the backfill covers (its records are part 1)
  mid,     // older saves only: the season during which the archive arrived (part 2, or whole but for its moves once
           // AR_boxSeason has completed it); gone when the next one starts
  bx,      // older saves only: 1 = the arrival season can still be completed from the device's box scores
  d,       // the last season whose draft this code recorded (the backfill leaves that draft alone)
  n,       // next transaction id
  tx: [],  // this cycle's transactions so far, rows as in ar-t
  inj: [], // this cycle's injuries, rows as in ar-t
  nb: [],  // this season's notable games, rows as in ar-g
  x: [],   // players who left since the last opening day, index entries as in ar-x
  ab: [],  // team abbreviations by tid whenever they changed: [[first season they hold from, "ATL,BOS,..."], ...]
  b, bb }  // bytes of archive written so far (JSON length; bb: the backfill's share), for the leagues lists
p.g   = [lastTid, gs, ...15 highs]   // regular season working line: the team he last played for, games started, best game per stat
p.gp  = [gs, ...15 highs]            // the same for the playoffs
p.sp  = [[tid, gs, ...17 totals with that team, ...15 highs there]]   // closed stints: only players who changed teams
p.dp  = [season, pick, tid]          // his draft in this league (not a fantasy draft)
p.cgs / p.cgp = career games started in this league, regular season / playoffs (-1: a season of his was not recorded)
G.sc[day][i] gets a fifth number, the overtime periods, when there were any; G.hof rows, G.draft.log rows and the
snapshot's draft picks get `id`; the leagues index (localStorage "hardwoodgm:index") rows get `ar` (= G.ar.b).
```
`p.g`, `p.gp` and `p.sp` are deleted when the season ends. A new league gets `G.ar` on its `load` event (`on` = its
first season); an older save gets it from the `MIGRATIONS` step at the top of `archive.js` (which also sets `p.cgs` /
`p.cgp` to -1 for players with season rows).

Highs, in this order (`ARCH.HI`): min, pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta, orb, tov, pm.
Stats, as in `p.s` (`ARCH.ST`): gp, min, pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta, orb, tov, pf, pm.
The 15 box columns (a box line without name, minutes and id): pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta,
orb, tov, pf, pm.

Day codes (`ARCH.dayName(d)`): 0 to n-1 a regular-season day ("Day 12" is code 11), 999 the play-in, 1000+d playoff
day d, 2000 after the season (retirements), 2001 the draft, 2002 re-signing (computer teams' re-signings and expired
contracts, decided while the draft closes, count as 2002), 2100+d free agency day d (the leftovers `startSeason` signs
count as the last day), -1 before the first season (a fantasy draft).

### The keep store (KEEP kinds, all cold, key = the season, e.g. 2016 for 2015-16)

Every record has `v: 1`, `s` and `part`: 0 recorded in full; 1 built by the backfill; 2 the season during which the
archive arrived (totals and results whole; `gs` -1; highs, notable games and transactions only from the arrival on).
Bytes are JSON lengths per season, the average of a 30-season league from 2024.

- **`ar-p`** player stats, 36 KB: `{ R, O }`. `R` regular season and `O` playoff rows
  `[pid, tid, gs, ...17 stats]` (20 numbers), one row per team he played for, the team he played for last coming
  last (a player traded away and back in one season has his two spells with that team added up, in its place at the
  end); no total row is stored (`ARCH.rowsOf` adds it, under the last row's team). `gs` is -1 where it was not recorded. A player on no roster at the end
  who played has his rows; his team is the one he played for.
- **`ar-q`** ratings and highs, 58 KB: `{ P, H, HO }`. `P` rows `[pid, tid at season's end (-1 unsigned), age, ovr,
  pot, salary x 10, contract end, ...17 ratings]` (24 numbers; backfilled rows have 7, with pot and salary -1) for
  everyone on a roster at the end or who played; `H` / `HO` rows `[pid, tid, ...15 highs]`, one per `R` / `O` row.
- **`ar-s`** the season, 27 KB:
  ```
  { start, fake, ng (games a team), champ (tid), finals: [winner, loser, winner's wins, loser's] | null,
    T: [[tid, ab, region, name, cid, division (data.json's 0-5, -1 none), c1, c2, w, l, pf, pa, conference rank,
         in the playoffs (1/0), reached (0-5 as t.hist), titles, home W, home L, road W, road L, conference W, L,
         division W, L]],                    // 24 per team; unknown numbers are -1 in backfilled seasons
    ts: { r, p, part } | null,               // G.tstat's 41 numbers per team, regular season and playoffs (Stage 23)
    po: [[round, a, b, wins a, wins b, wins needed]],                     // every series, in order
    aw: [[award code (ARCH.AW) or label, pid, tid]],                      // every award, All-League teams in vote order
    as: [East, West] All-Star score | null,
    lg: [team games, min, pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta, orb, tov, pf, pm],   // league totals
    hh: [n, ...n x n],                       // regular season: hh[1 + a * n + b] = wins of a over b; null if unknown
    hp: [[lo tid, hi tid, lo's wins, hi's wins]],                          // playoff games between two teams
    ld: [[code, pid, tid, gp, total]],       // season leaders, ten each: code = stat index (per game, 60% of the
                                             // games), 100 / 101 / 102 = FG% / 3P% / FT% as [code, pid, tid, made,
                                             // tried] (300 / 82 / 125 made over 82 games), 200 + stat = totals,
                                             // 300 + stat = playoff totals (five each)
    hi: [[high index, value, pid, tid]],     // best ten single games per stat (one per player and team);
                                             // 100 + index = playoffs, best five
    tb: [[tid, ...(value, pid) per high]],   // each team's best single game per stat
    tl: [[tid, ...(pid, gp, total) for pts reb ast stl blk tpm]],   // each team's per-game leader (60% of its games)
    user: [tid, w, l], res ("Lost in the first round"), fin: [revenue, expenses, tax, cash] of the user's team | null,
    own: [the owner's verdict total, fired (1/0), years] | null, ret: [pids who retired] }
  ```
- **`ar-g`** results, 34 KB: `{ g, nb }`. `g` flat, six numbers a game in the order played
  `[day, home, away, home score, away score, overtimes]` (`ARCH.gameRows(S)` gives rows). `nb` notable games:
  `[day, index in the day, pid, tid, opponent, home (1/0), won (1/0), his team's score, the other's, why (bits), min,
  ...15 box columns]` (26 numbers).
- **`ar-b`** box scores kept for good, 191 KB: `{ n (games wanted), b }`, each game `[day, index, home, away, home
  score, away score, [home quarters], [away quarters], home lines, away lines, why]`; a line is `[pid, min, ...15]`,
  only players who played; why bits: 1 the user's game, 2 the Finals, 4 notable.
- **`ar-d`** the draft, 3 KB: `{ lot: [[tid, seed index, pick index, w, l]], picks: [[pick, tid, the team whose pick
  it was, pid (0 unknown), ovr, pot, age, name]], und: [[pid, name, ovr, pot]] (prospects nobody picked) }`. Written at
  `draftEnd`; none for a fantasy draft.
- **`ar-t`** transactions and injuries of the cycle, 15 KB: `{ tx, inj }`.
  `tx` rows `[id, day, kind, pid, tid, tid2, a, b, group]`; kinds (`ARCH.TX`): 1 drafted (a = pick), 2 signed and
  3 re-signed (a = salary x 10, b = years), 4 extended (same), 5 traded (tid = old team, tid2 = new), 6 released,
  7 retired, 8 contract ran out, 9 left the league unsigned, 10 expansion draft (tid, tid2), 11 a pick traded (pid 0,
  a = year x 10 + round, b = the team whose pick it was), 12 picked in the fantasy draft (a = pick), 13 moved by the
  commissioner. `group` = the id of the first row of the same trade, else 0. `inj` rows
  `[pid, day, tid, games he was due to miss, what (index into ARCH.INJ, or the words)]`. `part` is 2 for the season
  the archive arrived in (moves and injuries only from the arrival on), even when that season's other records are
  whole; `ARCH.moves(S)` says the same for the season under way.
- **`ar-x`** everyone who left in the cycle, 13 KB: `{ x: [entry] }`. An entry:
  `[0 id, 1 name, 2 born, 3 pos, 4 height, 5 entry year, 6 real-life pick (0 none), 7 why (1 retired, 2 nobody signed
  him, 3 never drafted, 4 left over after a fantasy draft), 8 Hall of Fame season (0 no), 9 MVPs, 10 best overall,
  11 first season, 12 last season played here (0: never played), 13 last team (tid, -1 none), 14 its abbreviation then,
  15 made-up player (1), 16 [season, pick, tid] of his draft here or 0, 17 awards [[season, code]] or 0, 18 regular
  season totals here [gs, ...17 stats] or 0, 19 playoff totals or 0, 20 career totals [games, points, rebounds,
  assists] counting real seasons before the league (p.c), 21 the season he left, 22 (backfill only) 1 = only his name
  and totals are known, 2 = his season rows were kept (from stories' career records)]`.
  The backfill writes its players into one record with key `"old"`.

Sum: 377 KB a season, 11.3 MB after 30 seasons, half of it the kept box scores.

### Engine and bookkeeping changes (`app.js`)

- `simGame`: the score row's fifth number (overtimes); `gameBox` now also passes `ctx, dk, gi` (box line i of a team
  belongs to `ctx.rots[tid][i].p`; `G.sc[dk][gi]` is the game); new event `injury` (`p, tid, games, what`).
- `endSeason`: no cap on `p.h` / `p.hp`; a player who played and is unsigned at the end gets his `p.h` row under the
  team he last played for (`p.g[0]`); `G.hof` rows get `id`.
- New events, each one line where there was none: `drop` (`players, why`: "unsigned" in `startSeason` after
  `G.season++`, "undrafted" in `endDraft`, "fantasy" in `endFantasy`; fired before the players are filtered out),
  `waive` (`p, tid`: a computer team's cut, in `fillTeams` and `aiSign`), `expire` (`p, tid`: a contract ran out and he
  became a free agent, in `endDraft`, `finishResign`, `takeJob`), `expand` (`p, from, to`: expansion draft), `godMove`
  (`p, from, to`), and from `archive.js` `archiveBack` (`league id`) when a backfill has finished.
- `draftPick`: the log row carries `id`; the snapshot's draft picks too.
- `startSeason`: `BX.prune(id, season, season - 1)`: box scores stay for the season under way and the one before;
  last season's leave memory once the database has them.
- `BX.open` / `BX.flush` (re-check): callers still wait at most 2 s for the box database, but when it opens after that
  (a slow first open, or one that fell inside a long sim) `BX.opening` becomes true, `BX.full` is cleared and what
  waited is written. A day that could not be written (database not open, transaction refused) goes back into
  `BX.pend`, is tried again at the next save, and never leaves memory while it waits. Before, one late open meant no
  box score reached the database for the rest of the visit, and last season's then left memory unstored.
- `vSheet`: `{ k: "player", id }` for an id not in `G.players` draws `slot("player-gone", id)`.
- `save` / `addLeague`: the leagues index row gets `ar`; `arSize(l)` words for the three leagues lists (`leaguesBox`,
  `vStart`, phone.js `SHEETS.room`); `exportLeague` waits for a cold archive (`coldOut(id)`, `KEEP.full`).
- KEEP, cold kinds (every kind starting `KEEP.COLD` = "ar-"):
  - `put` hands a cold record over without copying it and lets it leave memory once the write is done (`settle`);
    `get` reads it from the database each time; `list(kind)` reads without holding (`peek`).
  - `all(id)` and `ready` are about the other kinds only (`all` reads around the cold key range). `full(id)` reads a
    league's cold records into memory and adds it to `hot`; `chill()` lets them go; `now(id)` gives cold records only
    for a hot league. **The rule that keeps league files whole: a league is in `hot` only while every one of its cold
    records is in memory.** `restore` (an import) leaves the league hot; a late-opening database (`flush`) clears `hot`.
  - `coldOut(id)`: the league has an archive (`G.ar.b` / the index row's `ar`) that is not hot: its file cannot be
    built at once, so `exportLeague` shows "Getting the file ready" and then Save the file.
  - Read ahead of the tap: `warmKeep()` (Office > Leagues, the leagues list) reads the open league's archive at
    once; any other screen with a `[data-a="export"]` button does after 0.6 s (a `render` listener). Not for another
    league's archive (it is read when its file is asked for), and not for one over `WARM_MAX` = 16 MB (about 40
    seasons). A minute after the last Back up button left the screen the next render calls `KEEP.chill()`.

### `archive.js`

Loaded right after `real-seasons.js` (before the feature files, so they can use `ARCH`). Sections: tables; the working
data and its migration; during games (`gameBox`, `injury`); transactions (listeners on `sign`, `release`, `waive`,
`expire`, `extend`, `expand`, `godMove`, `trade`, `draftPick`); index entries (`AR_entry`, `AR_obj`, `AR_liveObj`);
writing (`AR_put`, `AR_rows`, `AR_splits`, `AR_leaders`, `AR_seasonRec`, the `seasonEnd` / `drop` / `draftEnd` /
`seasonStart` listeners); kept box scores (`AR_boxKeep`); reading (`AR`, `AR_load`, `AR_get`, `AR_all`, the live
season `AR_liveNow`); the index, careers, franchises, head-to-head, bests, box scores; small helpers; the plain sheet;
the backfill; `ARCH`.

**During games** (one listener on `gameBox`, 7 ms a season): a player's regular-season line `p.g` starts at his first
game; when he plays for another team than last time his totals before that game, less earlier stints, close a stint in
`p.sp`; games started = the first five of a team's rotation who played; highs are compared per line; the notable rule
runs on every line that played (play-in games count for notable games only). `AR_rows` turns stints into rows: one
per team (spells with the same team added up, best games the best of both), the last team last.

**Notable games, one plain rule** (`ARCH.NB`, `ARCH.NBW`, `ARCH.flagsOf(line)`): 1 = 50 or more points, 2 = a
triple-double (10 or more in three of points, rebounds, assists, steals, blocks), 4 = 20 or more rebounds, 8 = 20 or
more assists, 16 = 8 or more steals, 32 = 8 or more blocks, 64 = 10 or more threes. Hot nights (Stage 27) are 50-point
games, so they are all in it, with their box scores kept. Measured: 106 to 182 a season from 2024 (average 139), about
85 from 1996, 50 from 2010.

**Box scores, the rule and its cost.** Every game of the season under way and of the one before is in the box database
(`hardwoodgm` / `box`, about 2.3 MB of JSON a season, not in league files, as before). For good, copied at `seasonEnd`
into `ar-b`: the user's games (`G.log` rows with `d` and `gi`), every Finals game, every notable game: 179 to 261 games
a season, 191 KB, about 0.9 KB a game. They are in league files; they are half of the archive's size. If a game was
played in an earlier visit its box is read from the box database first (`BX.loadSeason`), and the record is written a
second time when that answers.

**Records from a lost future** (`AR_stale`). The keep store and the save are two stores. If the browser refuses a save
and the game is reloaded, the league is back at an earlier day while the database may hold records of a season it had
already finished. Reads ignore them: `ar-p/q/s/g/b` after `G.ar.last`, `ar-t` / `ar-x` from `G.season` on, `ar-d`
after `G.season`; they are written again when the league gets there. The working lists live in the save for the same
reason: what the save says happened is exactly what the archive will write.

**The cache** (`AR.c`): the newest 96 records read (more while one very long career needs them); `AR.all` holds the
lists read by `ARCH.all`, `AR.gone` the index of those who left, `AR.fr` the franchise sums, `AR.careers` 40 built
careers, `AR.bx` 40 days of past box scores and `AR.bxS` last season's box scores once a game log asked for them. All
of it is dropped when another league loads; a record this visit wrote is put in the cache directly.

**The backfill** (`AR_backfill`, started 60 ms after `load` when `G.ar.back`): described in the design above and in the
comment over the function. Sources per season S from `G.start` to `G.ar.bk`: `ar-p` / `ar-q` from `p.h` / `p.hp` of
players in the league and from KEEP `career` records (11 of 14 stat columns there); `ar-s` from the snapshot (KEEP
`season`) or else `t.hist`, `G.history`, `G.poHist`, with `ts` from KEEP `tstats`; `ar-d` from the snapshot's draft or
else `G.drafts` (14 picks by name); `ar-x` "old" from `career`, the snapshots' `retired` lists, `G.legends.ret` and
`G.hof`; `G.ar.ab` from the snapshots, `G.legends.ab` or data.json. It ends with `save()`, `emit("archiveBack")` and
a redraw. A league switch aborts it (the flag stays 1); it yields between seasons.

**The arrival season from the device's box scores** (`AR_boxSeason`, the first step of `AR_backfill`, run when
`G.ar.bx`; added by the re-check). Every game of the season under way is in the box database with each player's line
in rotation order, in every version back to v20. The step reads them (`BX.loadSeason`) and counts exactly as the
`gameBox` listener would have: spells per team, games started (line index under 5), best games, notable games, and the
number of overtimes (from the quarter scores; written into `G.sc` rows as the fifth number). It uses nothing unless
every game in `G.sc` has its box score with the same teams and score, and every player's games add up to his season
line (`p.s[0]` / `p.ps[0]`; in an offseason `p.ls[0]`).
- Arrived during a season (`G.ar.mid`): `p.g` / `p.sp` / `p.gp` and `G.ar.nb` are rebuilt, `G.ar.on` becomes that
  season, and at its end `ar-p/q/s/g/b` are part 0. `G.ar.mid` stays until the next season starts so `ar-t` is part 2.
  The page line then reads "Kept from <that season> on" (or nothing, when it is the league's first season).
- Arrived in an offseason (`G.ar.bk` = the season just ended): the backfill writes that season from the box scores:
  `ar-p` part 0 with a row per team for everyone who played (retirees too; one known from nowhere else gets an index
  entry with his name from the box score, why 1, part 1), `ar-q` part 1 with real `H` / `HO`, `ar-s` part 1 with split
  records, head-to-head, leaders and best games, `ar-g` part 0 (every result, notable games) and `ar-b` (the user's
  games, the Finals, notable games). `G.ar.on` is left alone, so the season stays listed as part 1.
- Box scores missing or not adding up: nothing is guessed, the flag is dropped and the season is recorded as before
  (part 2, or part 1 from the season rows). The flag survives only when the box database did not open in that visit.
Measured on saves from the starting commit, v20 and v21: all rows equal a count made from the old box scores, five
starters a team a game.

### `ARCH`: what pages call

Every getter: the value, `undefined` (being read; the screen is drawn again), or `null` (nothing stored).

| call | gives |
|---|---|
| `ARCH.seasons()` | `[{ s, part, live }]`, newest first: the season under way (if one is) and every archived one |
| `ARCH.since()` / `ARCH.keptLine()` | `{ start, first, last, on, back }`; the sentence for pages, "" when the records are whole from the league's first season: "Kept from 2019–20 on. Earlier seasons show only the players who were still in the league then." |
| `ARCH.players(S)` | `ar-p`: `{ s, part, live?, R, O }` |
| `ARCH.ratings(S)` | `ar-q`: `{ P, H, HO }` |
| `ARCH.season(S)` | `ar-s` (teams, standings and split records, team stats, bracket, awards, leaders, bests) |
| `ARCH.games(S)`, `ARCH.gameRows(S)`, `ARCH.notable(S)` | `ar-g`; results as `[{ dk, i, h, a, hs, as, ot }]`; notable games as `[{ dk, i, id, tid, opp, home, won, us, them, why, min, st }]` |
| `ARCH.draft(S)` | `ar-d` |
| `ARCH.moves(S)` | `ar-t` `{ tx, inj }`; the cycle under way from the save, `live: true` |
| `ARCH.news(S)` | the season's news lines, oldest first (the snapshot's; this season's from the news collector) |
| `ARCH.index()` | a `Map` id → entry for everyone ever (those in the league now count the season under way) |
| `ARCH.gone()`, `ARCH.find(text, max)` | the entries of everyone who left; those whose name matches (every typed word starts a word of the name), best scorers first: for the menu search |
| `ARCH.who(id)`, `ARCH.name(id)` | one entry (`null`: the league never had him); his name at once (`""` while the index is read) |
| `ARCH.career(id)` | one player's whole career, see below |
| `ARCH.franchise(tid)` | everyone who ever played for the team: `[{ id, from, to, n (seasons), gs, st: [17], o: playoff [17] or null }]` |
| `ARCH.h2h(a, b)` / `ARCH.h2h(a)` | `{ r: [w, l], p: [w, l] playoff games, by: [[season, w, l, pw, pl]] }`; against every team under `.vs[tid]` |
| `ARCH.bests(i, { tid, po, n })` | best single games for high `i` over every season: `[{ v, id, tid, s }]` |
| `ARCH.leaders(code, { n })` | each season's leaders for a leaders code: `[{ s, part, rows }]`, oldest first |
| `ARCH.box(S, day, i)` | a box score in the game's own shape `{ h, a, hs, as, q, b }` (lines `[name, min, ...15, id]`), from memory, the box database or `ar-b`; `null`: not kept |
| `ARCH.gameLog(id, S)` | his games in a season from the box scores that are kept, newest first, as `gameLog()` |
| `ARCH.splits()` | this season's `[home W, L, road W, L, conference W, L, division W, L]` by tid, at once |
| `ARCH.ab(S, tid)` | the team's abbreviation as it was in season S, at once |
| `ARCH.all(kind)` / `ARCH.get(kind, S)` | every stored record of a kind, oldest first; one record |
| `ARCH.rowsOf(rows, pid)` | a player's rows of one season, the total of a traded season first: `[{ tid, gs, st, tot }]` |
| `ARCH.row(r)` | a stat row as an object `{ pid, tid, gs, gp, min, pts, ... }` |
| `ARCH.txWords(row, S)`, `ARCH.dayName(d)`, `ARCH.whyWords(bits)`, `ARCH.awLabel(code)` | a move, a day, why a game is notable, an award, in plain words |
| `ARCH.load(kind, S)`, `ARCH.allLoad(kind)`, `ARCH.indexLoad()` | the reads as promises |
| `ARCH.ST`, `HI`, `AW`, `TX`, `NB`, `NBW`, `WHY`, `INJ`, `KINDS` | the tables |

An index entry as pages get it: `{ id, n, born, pos, hgt, dy, slot, why, hof, mvp, peak, first, last, tid, ab, gen,
dp, aws: [[season, label]], t: [gs, ...17] | null, o: playoffs | null, c: [gp, pts, reb, ast] with real seasons,
left, on (in the league now), part (0, or the backfill's 1 / 2) }`.

`ARCH.career(id)`:
```
{ id, e (his entry), on,
  rs: regular season rows, oldest first: { s, tid, ab, age, ovr, gs, st: [17 stats], tot }   // tot: 0 one team,
      1 the total of a season with several teams, 2 one team's part of it (the parts follow their total)
  po: playoff rows, same shape,
  yr: one per season: { s, tid, age, ovr, pot, sal, exp, r: [17 ratings] | null, hi: [15] | null, hip },
  hi / hip: career highs per stat as [value, season] | null,
  aws: [[season, label]], tx: [[season, ...transaction row]], inj: [[season, pid, day, tid, games, what]],
  tot / totp: [gs, ...17] over rs / po, miss: seasons he played whose records are not stored }
```
For a player still in the league, seasons from before the archive come from his own `p.h` / `p.hp`.

Examples a page builder can copy:
```
const who = ARCH.who(id);                         // undefined: say Loading; null: not in the records
const c = ARCH.career(id);                        // undefined until his seasons have been read
const top = ARCH.bests(1, { tid: G.userTid });    // the franchise's best scoring games ever (ARCH.HI[1] = pts)
const s = ARCH.season(S); const t = s && s.T.find((x) => x[0] === tid);   // t[16..23]: the split records
for (const r of (ARCH.moves(S) || { tx: [] }).tx) html += `${esc(ARCH.name(r[3]))}: ${esc(ARCH.txWords(r, S))}`;
```

### The plain sheet for a player who has left

(Stage 30 replaced this sheet: `pg-players.js` now draws one page for every player, those who left included, and
`AR_sheet`, `AR_ht` and the slot `player-gone` are gone; `AR_leftWords` stays, used there. See
`notes/stage-30-player-pages.md`. What follows is the sheet as Stage 28a built it.)

`addSlot("player-gone", AR_sheet)`. Name and why he left ("Retired after 2015–16", "Out of the league since 2031",
"Not drafted in 2031"), position, birth year, height, entry year, draft ("drafted 5th by CHI in 2028" or "pick 3 in
real life"), age at retirement, last team, MVPs, Hall of Fame class, the career line (with "In this league: …" when he
had real seasons before), awards, best games, his seasons per game (a traded season as TOT and one muted row per
team; real seasons before the league under them, as on the active sheet), the playoff table, and a note when his
seasons are from before the records. "Loading…" first in a new visit; an id the league never had says so. Slot
`player-gone-bottom` (`id`) at its end for later stages. No new CSS.

### Measured (headless Chrome on the build machine, which another builder's tests shared)

- **Auto-play.** 10 seasons from 2024 (`HG.autoSeason()` timed, runs alternated): before 0.55, 0.60, 0.68 s a
  season; after 0.67, 0.68, 0.64. 30 seasons: before 0.621 (median 0.597), after 0.619 (0.584). The difference is
  inside the noise of a machine another builder's tests were using; not measured alone. Counted directly (every listener timed over 5 seasons): the
  archive's work is 21 ms a season, under 4%: the `seasonEnd` listener 10.8 ms (building the tables 6, measuring their
  size 4), the `gameBox` listener 7, the rest 3.
- **Sizes after 30 seasons from 2024** (2053-54, 30 days in). Save: 764,161 characters, before 733,298 (+4.2%: `p.g`
  15 KB, `p.dp`, `p.cgs`, `G.ar` 4 KB); 1.5 MB of the browser's 5 MB. Archive: 11.3 MB (per season: `ar-b` 191 KB,
  `ar-q` 58, `ar-p` 36, `ar-g` 34, `ar-s` 27, `ar-t` 15, `ar-x` 13, `ar-d` 3). After one season from 2016: 371 KB.
  Index: 3,015 players. The backfill of 3 seasons wrote 194 KB.
- **Backup file** of that league: 13.4 MB (save 0.76, archive 11.3, the other kept pieces 1.3). Reading the archive
  into memory 175 ms, building the text 197 ms, parsing it again 91 ms. After one season: 772 KB. Memory: 89 MB with
  the archive cold, 181 MB with it held ready.
- **Reads on the 30-season league, nothing cached.** One season's player table 1.5 ms (ratings 1.6, the season record
  1.4); the index of everyone ever 14 ms; a 20-season career of a player in the league 39 ms (60 records), a 22-season
  retired career 25 ms, either again from the cache 1 ms; a franchise's players all-time 23 ms; every season record
  18 ms, then best games and leaders over all seasons 1 ms.
- One 2016 season: 372 regular-season rows, 170 playoff rows, 450 rating rows, 1,319 results (37 with overtime), 120
  notable games, 202 kept box scores, 60 picks, about 400 moves and 145 injuries, 75 departures.

### Tests (all in `run-all`, each fails on the code before: "there is no archive")

- `tests/rec-data-season.mjs`: one 2016 season with a forced trade, a release, a signing and an extension on day 30,
  checked against the test's own count from `gameBox`: every row, games started (five a team a game), highs, the
  traded player's two rows, the released player's row and his `p.h` row, ratings, split records (home wins = road
  losses, head-to-head = all wins), league totals, bracket, awards with ids, leaders and bests, every result with
  overtimes, the notable rule, the kept box scores, a 25th season row, the draft with ids, every kind of move with its
  day, injuries, departures, and that every id the league ever gave out is a player now or in the index.
- `tests/rec-data-read.mjs`: the archive leaves memory; held ready on Office > Leagues and let go a minute later; the
  read pattern (undefined, one redraw, value, null); the live season; index, careers (traded and retired), franchise,
  head-to-head against `G.h2h`, bests, leaders, helpers; box scores of last season and two seasons back, game logs;
  the plain sheet (Loading, then drawn; light and dark; unknown id; a player who retires while his page is open); a
  browser without IndexedDB; a league put back to an earlier day.
- `tests/rec-data-files.mjs`: Back up now within the tap and through "Getting the file ready"; import into a fresh
  browser; the all-leagues file; deleting a league; sizes in the lists.
- `tests/rec-data-edge.mjs` (re-check): the box database opening 2.6 s late; a player traded away and back (one row
  per team, the last team last, against the test's own count); a v20 save arriving on day 31 with a trade on day 12
  (the season completed from its box scores, then played out: whole, its moves partial), arriving in the draft (the
  season just ended written whole), and with one day's box scores missing (nothing guessed).
- `tests/rec-data-old.mjs`: saves from old/v20 and old/v21 (two past seasons backfilled, the arrival season, playing
  on to the first whole season, interrupted and run again) and a save from just before the archive with its kept
  pieces (run with `REC_BASE=<url of a served copy of that commit>` it uses a real one: passed against commit
  b4f4abd; otherwise it takes the archive out of a league played on this code).

Runs on the final code: the full regression (`JOBS=2 RETRY=1`) 125 of 125 in 10.8 minutes with no retry; the two runs
before it 125 of 125 as well, one of them with `office-owner` passing on its second try (its firing check depends on
how a random season goes and fails about one run in six on the code before this stage too). `tests/test.mjs 2016 2`:
102.7 and 105.7 points a game (real 102.7 and 105.6), FG% 45.1 and 46.0, 3P% 34.4 and 35.0: the engine draws no new
random number. `tests/jsc/run.sh seasons` passes. Tried by hand: a fantasy-draft league (390 picks logged before the
first season, the 33 players left over indexed), a 1995 league through the 1995-96 expansion (27 then 29 teams, 26
expansion picks logged, old abbreviations kept), an invented-player league, a 58-game league with four playoff teams a
conference and a coached game (games started still five a team a game).

### Lines changed outside `archive.js` and the tests (for the merge with 28b)

`app.js`, by the base's line numbers: 411 (`fillTeams`: `waive`), 840 / 842 / 857 (`simGame`: overtimes, `gameBox`
arguments, `injury`), 999 / 1001 / 1004 (`endSeason`: caps, unsigned row, `G.hof` id), 1047 (`applyTimeline`:
`expand`), 1061 (`endFantasy`: `drop`), 1085 (`draftPick`: log id), 1104 / 1115 (`endDraft`: `drop`, `expire`), 1119
(`finishResign`: `expire`), 1427 (`aiSign`: `waive`), 1560 to 1565 (`startSeason`: `drop`, `BX.prune`), 1865
(`takeJob`: `expire`), 2214 to 2216 (`BX.prune`), 2237 to 2317 (KEEP: cold kinds, `settle`, `flush`, `put`, `get`,
`list`, `peek`, `range`, `all`, `full`, `chill`, `now`, `restore`, `dropLeague`), 2394 (the snapshot's draft picks:
`id`), 2419 (`save`: the index row's `ar`), 2448 (`arSize`), 2486 to 2494 (`warmKeep`, `WARM_MAX`, `coldOut`, the
`render` listener, `exportLeague`), 2561 (`addLeague`: `ar`), 2823 (`leaguesBox`: `arSize`), 2833 (`vStart`:
`arSize`), 2925 and 2952 (`vSheet`, the player branch: `player-gone`), 3293 (`act`, the `god` action's "take":
`godMove`). `index.html`: one `<script src="archive.js">` line after `real-seasons.js`. `phone.js` line 36
(`SHEETS.room`: `arSize`). `tests/run-all.mjs`: four names at the end of `LIST`. `sw.js`: nothing (it reads the
scripts from index.html; `tests/phone-offline.mjs` and `tests/jsc/run.sh` pass with the new file).

### Known limits and what is left

- The backup file grows by about 0.38 MB a season; a 100-season league's file would be about 45 MB, more than a phone
  may manage to build. Half of it is kept box scores (`ar-b`); leaving them out of files would be a small change in
  `KEEP.now` if that is ever wanted.
- A backup of a league whose archive is over 16 MB, of another league than the open one, or tapped within about a
  second of the button appearing, takes two taps (Getting the file ready, then Save the file).
- Franchise tables (`ARCH.franchise`) read every season's `ar-p` once per visit (23 ms for 30 seasons).
- `ARCH.bests` lists one game per player, team and season (his best), not every game: a second 60-point game by the
  same player in one season is in the notable list (`ARCH.notable`), not in `bests`.
- Division records use data.json's divisions as the standings do (Stage 23, `HI_div`); the schedule is not built
  around divisions, so they are small samples.
- A team's `seed` is not stored (only whether it made the playoffs, its conference rank and how far it went).
- Backfilled seasons: no results, split records, head-to-head, transactions, injuries, games started or highs; players
  who left before the archive have only what something else remembered (the snapshots' retirement lists give name,
  age, last team and career totals; the careers stories kept give season rows for up to 15 notable retirees a season).
- Left for the page stages: showing any of this (only the plain sheet exists); the menu search over `ARCH.find`; the
  Hall of Fame, records and history lists linking by id (`G.hof` rows now carry `id`; older rows do not).

### Re-check (an independent pass over the finished build, same day)

Read the whole diff and `archive.js`, then tried to break it in the running game. Scratch scripts are not kept in the
repository; what they found is in `tests/rec-data-edge.mjs`.

**Checked and found right** (no change needed):
- A full 2005 season with a player traded away, back and away again, a coached game, a release and a player traded
  while hurt who never played for his new team, against an independent recount from `gameBox`: 0 differences in 1,310
  games (rows, games started, highs, playoffs), every stored number an integer.
- Saves made on the starting commit in the regular season, the playoffs, mid-draft, re-signing and free agency, and
  on v20 and v21 (playoffs, free agency, regular season, draft), moved over with their kept pieces and box scores:
  migrated, backfilled, played on two seasons, no page error; every id in every stored season row has an index entry.
- New leagues from 1990 (27 teams, expansion on the way: 10 seasons), 2026 (6 seasons) and an invented league
  (6 seasons): the index holds every id the league ever gave out; the plain sheet for a Hall of Fame player, a traded
  one, one who left unsigned, one never drafted, one who never played, the longest name and an unknown id, at 390 and
  320 px, light and dark: nothing wider than the screen, no small buttons, 40 rapid open / close taps while reads were
  on their way end on the right sheet.
- Browsers where IndexedDB is missing, throws on open, or never answers: three seasons, every table of every season,
  box scores, the sheet, Back up now (24 archive records in the file), and that file imported into a normal browser:
  no error. Export, import, the all-leagues file and deleting a league are covered by the builder's
  `tests/rec-data-files.mjs` down to the database's keys.
- The builder's four tests fail on the starting commit, and no existing test file was changed (`tests/run-all.mjs`
  only gained names at the end of `LIST`).
- Words: no label of any other game; every sentence the sheet and the Leagues page show is plain.

**Found and fixed** (commits f5fd4fc, e26079d and the notes commit after them):
1. *The box database opening late* (`BX.open`, app.js). When the first open of `hardwoodgm` fell inside a sim longer
   than 2 s (two auto-played seasons in one go; a slow first open on a phone), `BX.opening` stayed false for the visit:
   no box score reached the database (measured: 0 keys after three seasons, six runs out of six), while `BX.db` was
   set, so the new `prune(…, also)` then dropped last season's from memory unstored. It also made
   `tests/rec-data-read.mjs` fail now and then ("last season's box scores open"). Fixed as described under Engine and
   bookkeeping changes.
2. *Traded away and back.* A player who returned to a team he had left got two rows for that team (per-team leaders
   and any page keyed by player and team would have been wrong). Now one row per team, the last team last.
3. *The arrival season* (the builder's "not done"). Completed from the device's box scores, mid-season and in an
   offseason (`AR_boxSeason`, above).
4. *Words on the plain sheet.* "Total" instead of "TOT"; "1 block", "1 three" instead of "1 blocks", "1 threes".

**Measured again** (headless Chrome, the machine shared with the other half's tests; never idle):
- Auto-play, 10 seasons from 2024, three alternating rounds: starting commit 0.60, 0.59, 0.66 s a season; this branch
  0.65, 0.57, 0.73. Inside the noise; the direct count of the listeners (21 ms a season) is the better number.
- 30 seasons from 2024: save 770,848 characters (1.5 MB of the browser's 5 MB); archive 11.7 MB (`ar-b` 205 KB a
  season, `ar-q` 58, `ar-p` 36, `ar-g` 35, `ar-s` 27, `ar-t` 15, `ar-x` 13, `ar-d` 3: 391 KB a season); backup file
  13.9 MB (archive read into memory 209 ms, text built 210 ms, parsed again 126 ms); memory 93 MB cold, 187 MB with the
  archive held ready. Reads, nothing cached: a season's player table 1.7 ms, ratings 1.2, the season record 0.8; the
  index of 3,015 players 13 ms; a 19-season career of a player in the league 68 ms, a 20-season retired career 31 ms,
  again from the cache 1 ms; a franchise's players 39 ms; every season record 47 ms, then bests and leaders 1.3 ms.
  Notable games 104 to 202 a season, kept box scores 190 to 286.
- The size the builder gave (377 KB a season) is right within a few percent for the engine of the starting commit.

**For the merge.** The base branch moved on while this stage was built (single-game habits: more overtime games,
triple-doubles and 20-rebound games; commit b00f260). `git merge-tree` of this branch with it is clean. On the merged
tree, four seasons from 2024: no error, 160 to 200 notable games a season (150 to 205 before), 250 to 290 kept box
scores, `ar-b` 232 KB and 414 KB a season in all (397 for the same four seasons before the merge).

**Runs on the final code.** Full regression (`JOBS=2 RETRY=1`): 126 of 126 in 10.8 minutes, `office-teams` passing
on its second try (its "offers come from teams that value the player highly" check depends on a random league; run
alone it passed 8 of 8 on this branch and 8 of 8 on the starting commit; the archive is not involved). The run before
it, 126 of 126 as well, had `rec-data-edge` pass on its second try: the v20 copy it makes a save on has the late-open
fault itself and had written no box scores; the test now opens v20's box database before its long sim and waits for
the writes. `ONLY=mig,t26,t27`: 3 of 3; `tests/mig.mjs 4321`: no errors. `tests/test.mjs 2016 2`: 102.7 and 105.7
points a game, no errors. On the scratch merge with the moved base: the five `rec-data-*` tests, `engine-hot`,
`engine-speed`, `engine-auto`, `t16`, `t28`, `history-teamstats`, `stories-career`, `mig`, `t26`, `t27`: 15 of 15.
`tests/rec-data-edge.mjs` fails on the builder's last commit (17 checks) and on the starting commit.

**For whoever makes a save on an old version in a test:** v20, v21 and the starting commit give up on their box
database for the whole visit when its first open falls inside a sim longer than 2 s. Call `await HG.BX.open()` in its
own step before the sim, and wait for the writes (`BX.pend` is not in v20: count the keys) before copying the database.

**Still open** (known, not fixed here):
- A write to the keep store that the browser refuses while the database is open (storage full) is silent: the record
  stays in memory for the visit and is gone after it. `ARCH.seasons()` still lists that season; its tables answer
  `null` ("nothing is kept"). The same holds for a league whose save reaches a device without its archive (a save-only
  copy): nothing detects that the records are missing and rebuilds what the save could still give.
- No name of a player who has left is tappable anywhere yet (the Hall of Fame list, news, box scores of old games):
  that is the shell's link helper and the page stages. The plain sheet is reached by `{ k: "player", id }` only.
- `ar-b` written when a season ends in a visit that did not play all of it waits for `BX.loadSeason`; closing the
  tab in that moment leaves the record with only this visit's games (`part` 2). It is not retried later.
- The backfilled season of an offseason arrival keeps `part` 1 in `ARCH.seasons()` although its `ar-p`, `ar-g` and
  `ar-b` are whole (each record's own `part` says so).
- Nothing was run on an iPhone or in Safari.
