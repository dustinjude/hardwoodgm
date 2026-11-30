## Stage 28a: Records, the data half (nothing is ever forgotten: the archive, `ARCH`)

Asked for by Dustin on 2026-11-30 after playing the Stage 19-27 game: navigation and record-keeping as complete as the
best games of the genre. Stage 28 has two halves built at the same time: this one (DATA: `archive.js`, engine hooks in
`app.js`) and 28b (SHELL: the router, the menu drawer, the table kit, in `pages.js`). Pages come in Stages 29 to 32 and
read everything through the one object `ARCH` described here. All code is our own; nothing was taken from another game.

### Design (written before the code; the sections after it say what was built and measured)

**What was wrong.** Retired players, unsigned free agents (`startSeason`) and undrafted prospects (`endDraft`) were
deleted with everything about them; `p.h` / `p.hp` stopped at 22 rows, had one team per season and no row for a player
who ended a season unsigned; a season's standings, results, box scores and transactions were gone when the next one
started; nothing had ids, so nothing could link.

**Where things live.**
- The save (localStorage) keeps only what the game needs at once: `p.h` / `p.hp` stay (the award ladder, the snapshot,
  legends and the Claude facts read them synchronously), now without the 22-row cap and with a row for a season ended
  unsigned; plus the working data of the season under way (`G.ar`, a few fields on each player). About 25 to 55 KB.
- Everything kept for good goes to the KEEP store (IndexedDB) as kinds starting `ar-`, **one record per season per
  table, written once**, arrays of numbers. Write-once matters: a record is never read, changed and written back, so
  seasons auto-played back to back in one go cannot overwrite each other, and a write never waits on a read.
- These kinds are "cold" (`KEEP.cold`): once stored in the database a cold record leaves memory, and a read fetches it
  again. `ARCH` holds what pages read in its own small cache. So memory does not grow with the league's age. League
  files, import, delete and the leagues list work as before, because `KEEP.all(id)` still reads a whole league
  (cold records too) before a file is built; the rule that keeps that safe: `KEEP.ready` has a league only while every
  one of its records is in memory, and anything that drops a record from memory takes the league out of `KEEP.ready`.
- Without IndexedDB everything stays in memory (KEEP's existing fallback), so the visit still works.

**In the save.**
```
G.ar = { v: 1,
  on,      // first season recorded from its first game on ("kept from"); null until that season starts
  first,   // earliest season that has any archive record (backfilled seasons included); null = none yet
  last,    // last season whose end has been archived; null = none yet
  back,    // 1 = an older save whose past seasons still wait for the backfill; 0 = done
  n,       // next transaction id
  tx: [],  // this cycle's transactions so far (opening day to the eve of the next opening day), rows as in ar-t
  inj: [], // this cycle's injuries, rows as in ar-t
  nb: [],  // this season's notable games, rows as in ar-g
  x: [],   // players who left since the last opening day, index entries as in ar-x
  b }      // bytes of archive written so far (JSON length), for the leagues list
p.g   = [lastTid, gs, ...15 highs]   // regular season working line: the team he last played for, games started, best game per stat
p.gp  = [gs, ...15 highs]            // the same for the playoffs
p.sp  = [[tid, gs, ...17 season totals when he left that team, ...15 highs there]]   // only players who changed teams
p.dp  = [season, pick, tid]          // his draft in this league (not a fantasy draft)
p.cgs = career games started in this league (regular season)
G.sc[day][i] gets a fifth number, the overtime periods, when there were any; G.hof rows and G.draft.log rows get `id`.
```
Highs, in this order (`ARCH.HI`): min, pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta, orb, tov, pm.
Stats, as in `p.s` (`ARCH.ST`): gp, min, pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta, orb, tov, pf, pm.

**In KEEP** (key = the season, 2016 for 2015-16; every record has `v: 1`, `s`, and `part`: 0 recorded in full, 1 built
by the backfill from what an older save still had, 2 the season during which the archive arrived).
- `ar-p` player stats: `R` regular season and `O` playoff rows `[pid, tid, gs, ...17 stats]`, one row per team he
  played for, in the order he played for them (no total row is stored; helpers add it). `gs` is -1 where it was not
  recorded.
- `ar-q` player ratings and highs: `P` rows `[pid, tid at season's end (-1 unsigned), age, ovr, pot, salary x 10,
  contract end, ...17 ratings]`; `H` and `HO` rows `[pid, tid, ...15 highs]`, one per `R` / `O` row.
- `ar-s` the season: teams as they were (names, colours, conference, division, record, points, rank, seed, how far,
  titles, home / road / conference / division records), team stats (the 41 numbers of `G.tstat`, both parts), bracket,
  awards with ids, league totals, head-to-head, season leaders, best single games (league and per team), champion,
  Finals, the user's line, who retired.
- `ar-g` results: `g` flat, six numbers a game `[day, home, away, home score, away score, overtimes]`; `nb` notable
  games, each with its full stat line.
- `ar-b` box scores kept for good (the user's games, the Finals, every notable game).
- `ar-d` the draft: lottery, every pick with the player's id and name, the prospects nobody picked. Written at draft's end.
- `ar-t` transactions and injuries of the cycle. Written when the next season starts.
- `ar-x` everyone who left the league in that cycle (retired, never signed again, never drafted), one index entry
  each: identity, draft, awards, career totals. Written when the next season starts.

**When.** `seasonEnd(S)` writes `ar-p`, `ar-q`, `ar-s`, `ar-g`, `ar-b` (retirees are still in `G.players` then, and go
into `G.ar.x`); `draftEnd` writes `ar-d`; the new `drop` event (just before `endDraft`, `startSeason` and `endFantasy`
delete players) adds them to `G.ar.x`; `seasonStart(S+1)` writes `ar-t` and `ar-x` for S and empties the working lists.
Day codes: 0 to n-1 a regular-season day, 999 the play-in, 1000+d a playoff day, 2000 after the season (retirements),
2001 the draft, 2002 re-signing, 2100+d free agency day d, -1 before the first season (a fantasy draft).

**During games** (one listener on `gameBox`, which now also passes the day's lineups): games started (the first five of
a team's rotation who played), each player's best game per stat, a new stint when he plays for a different team than
last time, notable games. Injuries get an `injury` event. Play-in games count for notable games only.

**Transactions.** One log for every team, the user's and the computer's alike, each row
`[id, day, kind, pid, tid, tid2, a, b, group]`, appended in memory (an array push). Kinds: drafted, signed, re-signed,
extended, traded, released, retired, contract ran out, left unsigned, expansion draft, pick traded, fantasy pick, moved
by the commissioner. From the existing events `sign`, `release`, `trade`, `extend`, `draftPick`, `seasonEnd`, and four
new ones where there was none: `waive` (a computer team's cut), `expire` (a contract ran out and he became a free
agent), `expand` (expansion draft), `godMove`.

**Notable games, one plain rule** (`ARCH.NB`): 50 or more points, a triple-double (10 or more in three of points,
rebounds, assists, steals, blocks), 20 or more rebounds, 20 or more assists, 8 or more steals, 8 or more blocks, 10 or
more threes. Measured before building: about 145 games a season from 2024, 85 from 1996, 50 from 2010. Hot nights
(Stage 27) are 50-point games, so they are all in it.

**Box scores.** Every game of the season under way and of the one before stays in the box database as today (it used to
be one season). For good: the user's games, every Finals game and every notable game, copied at `seasonEnd` into
`ar-b` without names (`[pid, min, ...15]`, only players who played), about 1 KB a game.

**Reading (the pattern for pages).** Page code draws at once; the database answers later. Every `ARCH` getter returns
the value when it has it, `undefined` while it is being read (and then draws the screen again once, when everything
asked for in that draw has arrived), or `null` when nothing is stored:
```
const t = ARCH.players(2031);                       // the season's player stats
if (t === undefined) return '<p class="note">Loading…</p>';     // ARCH draws the screen again when it has arrived
if (t === null) return '<p class="note">Nothing is kept for that season.</p>';
```
The season under way is answered at once from the league itself in the same shape, so a page has one code path.
`ARCH.load(kind, S)` is the same read as a promise, for tests and for code that is not drawing.

**Existing leagues.** A `MIGRATIONS` step gives an older save its `G.ar` (with `back: 1`). After the league has loaded,
the backfill builds what can still be recovered for each past season: season rows of players still in the league
(`p.h`, `p.hp`) and of the notable retirees stories kept (KEEP `career`), the season record from the snapshot (KEEP
`season`), `tstats`, `t.hist`, `G.history` and `G.poHist`, the draft from the snapshot or `G.drafts`, and the players
who left from the snapshots' retirement lists, `career`, `G.legends.ret` and `G.hof`. Those records carry `part: 1`.
It writes fixed keys from fixed inputs, so it can be interrupted and run again; `back` becomes 0 only when it is done.
`ARCH.since()` and `ARCH.keptLine()` give pages the honest marker: "Kept from 2031–32 on. Earlier seasons show only
the players who were still in the league then."

**What this stage does not do, and why.**
- No pages: only the plain sheet for a player who has left (the tap on his name must work). Pages are Stages 29 to 32.
- `p.h` is not moved out of the save: fifteen places read it at once (award ladder, snapshot, legends, Claude facts),
  most in other areas' files, and a database read cannot answer at once. The save therefore stays about the size it
  was instead of shrinking.
- No running "records" table that is read, changed and written back each season (see write-once above): each season
  stores its own leaders and best games, and a helper merges seasons when asked.
- Game results of seasons before the archive cannot be rebuilt (the scores were deleted each season); nor can
  transactions, injuries, games started or highs.
