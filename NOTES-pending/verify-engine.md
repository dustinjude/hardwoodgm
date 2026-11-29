# Verify fixes: engine, league rules and calibration

Findings from the independent verifiers on `claude/all-ideas-tfnb1v @ 0f78ea1`, fixed on `fix/engine`. One entry per
finding: cause, fix, test, commit, numbers. Every new test fails on the code before its fix (checked by running it
with the fix stashed) and passes after. New tests are appended to LIST in `tests/run-all.mjs`.

## engine-1 (P4): changing "Teams per conference" during the play-in locked the league in the playoffs

- Cause: `seedPlayoffs` read today's `opt("pot")` when the play-in ended. With 4 or 2 it found 8 seeds per conference,
  not `nT`, and built no series; `playoffDay` then treated an empty bracket as a finished round and counted rounds
  forever (199, 399, 599…; header "· undefined"; `G.ures` "Missed the playoffs").
- Fix: the bracket uses the size the playoffs began with, `[0, 8, 4, 2][pin.r0]` (r0 is derived from it in
  `startPlayoffs`; no new save field). `playoffDay` with no series (a save left that way) starts the playoffs again.
  Settings hints: "Teams per conference: Changed during the playoffs or the play-in, it counts from next season's
  playoffs." and the play-in row: "Changed during the playoffs, it counts from next season's."
- Test: `tests/fix-engine-playin.mjs`: LAL 2024 8th, paused before the play-in, set 4 (then 2): the playoffs finish
  (first round 8 series, rounds 1-4, draft phase); next season uses the new size (4 → round 2 with 4 series; 2 → round
  3 with 2); a save with `{round: 199, series: []}` reaches the draft; the hint shows. Old code: 401 days, still in
  the playoffs.
- Commit: `e83fdf8`.

## engine-2 (P1): a retiree with an extension "had his contract up anyway"

- Cause: `endSeason` counted only `p.exp > S` as money owed; an extension signed this season (`p.ext`, owed from next
  season) was ignored by the news line and `G.retMine`, although `retireChance` already treated it as a contract.
- Fix: owed = current deal if it runs past this season, else the extension if it does (`[sal, exp]`); news "His $1M a
  year comes off your books." and the draft-screen line count it.
- Test: `tests/fix-engine-retire.mjs` (2026 LAL, Maxi Kleber extended for a year at day 20 and set to 45, a second
  player with nothing owed): news, `retMine` rows `[["Maxi Kleber",1,2027],["Drew Timme",0,2026]]`, draft screen
  "Retiring: Maxi Kleber and Drew Timme. That takes $1M a year off your books." Screenshot looked at:
  `retire-ext-draft.png` (390 px).
- Commit: `dee8470`.

## engine-3 (R3): "You are over the cap" said to a team under the cap

- Cause: the `ocFits` branch of the `dealBox` fit sentence was written for teams over the cap, but `ocFits` also holds
  for a team with some room, less than the price.
- Fix: the sentence starts from the room: "You have $3M of cap room, less than his price, but you can still sign him
  with your over-the-cap signing (…)", "You have no cap room, but…" within $0.05M of the cap, "You are over the cap,
  but…" only over it.
- Test: `tests/fix-engine-capbox.mjs` (2024 Suns in free agency at payroll $77M, $90M and $80M). Screenshot looked at:
  `r3-undercap-box.png`.
- Commit: `231550d`.

## engine-4 (P5): the potential cap did not reach players already in the league

- Cause: `potCap` ran only from `estClass` (draft prospects). Real players 24-27 in a new league kept data.json's
  draft-slot potential (Dalton Knecht 25, 51/83).
- Timing note: the verifier's "about 59" counted growth from next season's age; `develop()` runs after each season at
  the age the player had in it (`G.season - born`), so Knecht still has three developments (25, 26, 27; up to +4 each):
  cap 63. `potCap(p, season)` is the prospect form (first growth at `season - born + 1`); players in the league take
  `potCap(p, season - 1)` (a rookie drafted this offseason, `p.fresh === season`, skips one development and takes
  `season`).
- Fix: `newGame` caps every player (real, invented, fantasy draft) when the league is made and sets `G.pcap = 1`. A
  `MIGRATIONS` step caps players with `tid >= -1` (and `tid -2` in a fantasy draft) once in saves without `g.pcap`, then
  sets it: idempotent, it only lowers, and later potentials (development can raise them) are never touched again.
  Players 22 and younger keep data.json's potential.
- Numbers (players with first growth at 24-27 above the cap): new 2026 league 17 → 0 (e.g. Johni Broome 24 51/75 →
  69, DaRon Holmes 24 52/81 → 70); 2025 league 4+ → 0; v21 2026 save 17 → 0; v20 2025 save (offseason) 8 → 0.
  `office-age` (AGEDEV) still within a point: measured [[21,4.05,3.55,1.5,2.5],[24,2.5,3.45,-.7,2.5],[27,.9,3.25,-.4,
  2.75],[30,-.5,2.6],[33,-1.55,2.55],[36,-1.5,2.45],[99,-2.4,2.55]].
- Test: `tests/fix-engine-potcap.mjs` (new 2026 and 2025 leagues, fantasy draft, v21 and v20 saves loaded here, a
  second load changes nothing, a raised potential after the cap is kept, both saves play on).
- Commit: `cf0de5b`.

## engine-5 (B5): auto-play filled every computer team on day 0 of free agency

- Cause: `autoMine0` ended with `fillRosters(true)` (all teams), and `autoSeason0` began with it too.
- Fix: `fillTeams(includeUser, only)` / `fillRosters(includeUser, only)` take an optional team; auto-play fills only
  the user's roster (`G.userTid`). Computer teams fill in `startSeason` after free agency, as by hand.
- Test: `tests/fix-engine-autofill.mjs` (2024 CHI from free agency day 0, 2016 GSW and 2024 LAL from the regular
  season, two auto seasons): no computer-team signing before free agency's first day (old code: 3, 11 and 10, e.g.
  "Bojan Bogdanović 69 to SAC $1.4"), the user's roster 13+ on day 1, every roster 13-15 at season start.
- Commit: `44a5c2f`.

## engine-6 (B1): the games hint did not mention odd leagues

- Fix: a settings hint may be a function (the settings sheet calls it; one changed expression in the sheet's row
  template). The games hint adds "This league has 29 teams, an odd number, so with 41 games one team plays 42." only
  when `G.teams.length` is odd.
- Test: `tests/fix-engine-settings.mjs` (1996: 29 teams, 1990: 27, 2024: 30; schedules 28/26 at 41 and one at 42).
  Screenshots looked at: `settings-games-odd.png`, `settings-playoffs.png` (no tap target under 44 px, no sideways
  scroll).
- Commit: `e1339bc`.

## engine-11, engine-12 (C9): award ladders copied instead of shared

- Fix: `awardLadders()` in app.js (next to `endSeason`) returns every candidate per award, best first, on the `VAL`,
  `MVS`, `DPS` scores League > Awards already uses. `endSeason` gives MVP, Defensive Player, Rookie, Sixth Man, Most
  Improved, All-League (top 15 of MVP), All-Defensive and All-Rookie (top 5) from it; `stLadders(n)` in ai-stories.js
  is now `awardLadders()` cut to `n` (the section comment above it and stories.md's C9 lines updated to match).
  Winners unchanged.
- Test: `tests/fix-engine-awards.mjs` (2016 BOS and 2024 LAL, second season): the column's lists are the shared ones;
  with `awardLadders` wrapped to swap each ladder's first two, every award (and All-League/Defensive/Rookie) follows
  the wrapper, and so does the column. `stories-awards` still passes (2016, 2004, 2005 leaders = winners).
- Commit: `a20915d`.
