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

## engine-8 (R3) and engine-7 (R5): stars signing for $8M, and 70-win teams

- Measured first (harness: the measuring verifier's `long.mjs`, plus clearing the owner's firing before each season so
  no auto run stops early, plus a record of how every player joined his team; 25 seasons from 2024 as Chicago, 4 runs
  on auto-play and 4 by hand per setting; scratchpad `fix/engine/cal/long2.mjs`, `dist.mjs`, `comp.mjs`, `cheap.mjs`).
  Before: 70+ win teams in 23 of 200 seasons (11.5%; auto 9, by hand 14 of 100), best record 75. Computer teams signed
  230 free agents rated 90+, 122 of them for $8M or less, and 401 rated 85-89 (142 for $8M or less). Of the five best
  players on the 46 teams that won 68+, 46 had come through an over-the-cap signing of $8M or less and 40 were stars
  (88+) on such a deal (e.g. a 97 signed for $7.4M, a 96 for $7.6M two years before the 75-win season).
- Cause: the end-of-draft re-sign rule let 15% of the stars a computer team wanted walk at random (most of the 85+
  walks traced; the payroll limit was the cause of only a few), and the +15 star allowance began at 88. With almost
  no team under the cap, a star who walked could only sign for the over-the-cap price ($8M), often for 3-4 years, and
  `aiPickTeam` sends good free agents to winning teams, so the cheap stars piled up on teams that were already good.
- Fix: `RESIGN = { keep: .85, star: 85, bird: 15, birdAt: 85 }` in `endDraft`: a player rated 85+ the team wants
  (under 37) is always kept when he fits under `AIMAX()` + 15; the 85% chance stays for players rated 70-84 and young
  prospects. Tried and dropped: one-year deals for stars signing below half their value (70+ 8.5%, no better);
  `AGE.top` .9 on top (70+ 10.0%, a 77-win season; see engine-10).
- After (24 runs, 600 seasons, same harness): 70+ win teams in 41 (6.8%; by hand 15 of 300 = 5.0%, auto 26 of 300 =
  8.7%; real 2 of 37), best record 75 once (the user's own auto-played team), best point differential 14.8. Best record
  per season: average 63.8 and spread 3.8 (real 1990-2025: 63.8 and 3.5), 67+ in 24% (real 25%). Free agents rated
  90+ signed by computer teams: 75 (15 for $8M or less), 85-89: 225 (36), so per 200 seasons 25 (5) and 75 (12); the
  ones left are mostly 32 and older or players a team could not fit. Of the five best players on the 27 auto-played
  70-win teams, 3 of 135 came through an over-the-cap signing; the rest are the team's own picks and re-signings.
  Seasons 4+: payroll $87.6M (was $86.0M), 21.7 teams over the cap (20.1), 16.2 players 90+, 30th / 100th best 86.8 /
  79.8, 16.0 players 35+ rated 65+, no free agent 85+ unsigned at any season start, rosters 13-15, no computer team
  signing an 80+ for the minimum, no page errors. `test.mjs 2016 2`: 2016 ppg 102.6, FG% 45.0, 3P% 34.2, FT% 76.0, win
  SD 11.9, 90+ 15; 2017 ppg 105.7, 90+ 15 (NOTES values). `t25 2005 6`: +2.5, +0.8, −0.8, −1.4, −2.4, −2.5.
- engine-7 status: the by-hand rate the finding singled out (13%) is now 5%, and the overall 6.8% is close to real
  life; auto-play stays a little high (8.7%). What is left is homegrown: draft picks who became stars on rookie
  deals, kept by their teams, as with the real 2016 Warriors or 2025 Thunder. With the engine-9 fix on top (400
  seasons): 7.5%, best 75 once, within the noise of 6.8%.
- Re-check (second pair of eyes, final code, the verifier's own `long.mjs` with only the owner's firing cleared, 8 more
  runs = 199 seasons): 70+ win teams in 22 (11.1%; 11 of 99 auto, 11 of 100 by hand), best 74. Pooled with the 400
  final-code seasons above: 53 of 599 = 8.8% (by hand 27 of 300 = 9.0%, auto 26 of 299 = 8.7%), best 75 once. Seasons
  2028 on (no real rosters left to shape it): 40 of 503 = 8.0%, against 21 of 168 = 12.5% before the fix with the same
  harness; 2024-2027 swing with the real rosters (OKC 2026 won 70+ in 3 of 8 runs). So engine-7 is improved, not
  closed: about 8-9% against about 5% in real life, and the 5.0% by-hand figure above (before engine-9, 300 seasons)
  did not hold up. The cheap-star feeder is gone (below); what is left is talent concentration on homegrown teams (the
  32 teams of 70+ in the fixer's final runs had a 95.6 and a 91.3 on average as their best two; league-wide the top three
  are 98, 97 and 96, as in real seasons).
  Not tuned further here: telling 9% from 5% takes about 600 seasons a setting, and the levers left (the margin
  ceiling, the rank pull) move the rest of the calibration.
- Re-check of engine-8 in the same 199 seasons: computer teams signed 43 free agents rated 90+ (4 for $8M or less) and
  92 rated 85-89 (2 for $8M or less); before the fix the verifier saw 88 of 190 and 124 of 368.
- Test: `tests/fix-engine-resign.mjs`: with the walk-away roll forced to be lost, a 90 and an 85 who fit are kept, a 78
  walks and a 92 turning 37 walks; with it won, an 86 owed $91M + $17M (over `AIMAX`, inside the allowance) is kept and
  a 90 over the allowance and an 80 over `AIMAX` walk; then two offseasons by hand (2024) and two auto seasons (2016):
  every computer-team star who fit was kept (45-49 of them). On the old rule: three of the cases and the offseason
  check fail (five 2017 stars let go, e.g. Damian Lillard 92 owed $55M).
- Not changed: Moves' advisor note (ai-advisors.js, "about 85% of those rated 70+…") is still true on the whole.

## engine-9 (R4): long leagues settle younger than any real season

- Measured (the measuring verifier's `ages.mjs`, auto-play from 2024 for 45 seasons, seasons 2040-2069; real =
  `newGame` for every real season 1990-2026): mean age 26.2 (real 26.7-28.7, 27.7 on average), 17 players 35+ (real
  17-52, 30.8), 11 of them rated 65+ (10-42, 22.1), top-30 age 26.4 (26.3-29.9, 28.2). The one count far outside the
  real range: about 107 players under 23 on rosters (real 3-71, 36), up from 41-48 in 2025-2027 to 108 by 2030, as soon
  as the invented draft classes arrive.
- Cause: not the age curve (`t25` matches real development by age) but `addClass`'s invented classes: 19-20 almost to a
  man, about two years younger than real classes (draft-season ages: picks 1-10 18.6 vs real 20.0, 11-30 19.0 vs 20.9,
  31-60 19.6 vs 22.0, undrafted 20.2 vs 23.6; data.json classes 2005-2026). Rated like real prospects, they took roster
  spots from veterans and spent more years growing.
- Fix: invented prospects get the real classes' ages (`clamp(20 + floor(|gauss| × 1.6 + i / 22), 20, 26)` as first-season
  age; draft-season ages now 20.0 / 20.7 / 21.8 / 22.9), the potential formula keeps the real level (`− max(0, a − 21) ×
  2` instead of `− (a − 19) × 2`: picks 1-10 83.9 vs real 83.7, 11-30 78.6 vs 78.3), and a prospect 24 or older gets
  `potCap`, as real ones do. One line in `addClass` (invented branch only; real classes unchanged, no save change).
- After (two 45-season runs, 2040-2069): mean age 27.7, 35 players 35+, 25 of them rated 65+, top-30 age 27.7, 54 under
  23: all inside the real range. 25-season runs (16, 400 seasons, 4 auto + 4 by hand twice): 70+ win teams 7.5% (30;
  6.8% before this change, within the noise), best record 75 once; 90+ 15.5, 30th / 100th best 86.4 / 79.1; free agents
  rated 85+ unsigned at season start 0; rosters 13-15; computer teams' 85+ signings for $8M or less 3 of 246; no page
  errors. Payroll now levels off at about $84M with 18 teams over the cap (with the younger classes it kept creeping to
  $90-91M and 24-26 teams by 2040), average from the fourth season $83.5M / 17.2. `test.mjs 2024 25`: ppg 113.7-115.9,
  flat at 115.6; 3P% 35.9-36.7; minutes-weighted age 27.3-28.0 every season (the verifier saw it fall to 26.1); FT% still
  drifts from 78 to about 75 (as on main). `t25`, `office-age` (AGEDEV), `test.mjs 2016 2` use real classes only and are
  unchanged.
- Test: `tests/fix-engine-classes.mjs`: 40 invented classes against data.json's real ones (each pick range within half
  a year, potential within 1.5 for the first round, none under 19, the potential cap held for 24+), and a 2024 league
  auto-played to 2031 has at most 80 players under 23 from 2029 (now 50-64; old code 88, 116, 121, and every class
  check fails). Screenshot looked at: `classes-draft-2031.png` (the 2031 draft list, ages 20-23, 390 px).
- Re-check: one more 45-season auto run from 2024 (2040-2069): mean age 27.6-28.0, 35+ rostered 33-45, rated 65+ 20-35,
  under 23 45-62, top-30 age 26.8-29.1, every season inside the real ranges; a 1990 start auto-played to 2035 (real
  classes to 2026, invented after) stays there too (mean age 27.6-28.3, under 23 40-59), no page errors. The new test
  fails on the old code (every class check, and 88+ under 23 from 2029).

## engine-10 (R6): the top of the league at or above the real range

- Measured (season starts 2028-2049, 25-season runs from 2024; real 1990-2026: 90+ 13-16, 14.6 on average, 30th best
  85-86, 100th 77-78): before, 16.2 players 90+ (14-18; 17 or more in a third of seasons), 30th 86.8, 100th 79.8.
- `AGE.top` .9 tried (16 runs): 90+ 15.1 (14-16), 30th 86.0, 100th 79.7, but 70-win teams 9.0% of 400 seasons (6.8%
  without) with a 77-win season, so it was not kept.
- Since the engine-9 fix (real-age invented classes, fewer of their players become stars): 90+ 15.5 (14-17; 17 in 3% of
  seasons), 30th 86.4, 100th 79.1, all closer to real; 90+ and the 30th best are now within a point of the real range.
  The 100th-best excess sits at ranks 80+, where the pull is .5; main had it too (80.6). Left there; recorded in
  NOTES-pending/engine.md (R6).
- Re-check (8 runs, season starts from the fourth season): 90+ 15.3-15.6, 30th best 86.2-86.6, 100th best 79.0-79.1.
  The best three players average 98.0 / 96.8 / 95.9, as in real seasons (98 / 96 / 95.6). Note on the `AGE.top` .9
  trial: its 9.0% of 70-win seasons is no worse than the final code's pooled 8.8% (engine-7 above), so the reason given
  for dropping it is noise; the 77-win season it produced is the only real argument against it. Still open as a nit:
  90+ and the 30th best sit at the top of the real range, the 100th best a point above it.

## Re-check (second pair of eyes, after the fixer's report)

- Every new test (`fix-engine-autofill`, `-awards`, `-capbox`, `-classes`, `-playin`, `-potcap`, `-resign`, `-retire`,
  `-settings`) run against the code before the fixes (`0f78ea1`, served on its own): all nine fail, each on its own
  finding. No existing test was changed.
- The verifiers' own repros against the fixed game: `p4c` with 4 and with 2 teams per conference (the playoffs reach the
  draft, 16 seeds, no errors), `p4d` (next season starts), `p1` (news "His $1M a year comes off your books.", row
  `["Maxi Kleber",1,2027]`), `r3b` ("You have $3M of cap room, less than his price, but…" with the header's $3M room),
  `knecht` (Knecht 51/63 in 2025-26). The probe still counts 18 players "over" because it sums growth from next
  season's age; `develop()` grows a player at the age he had in the season just played (`age(p)` before
  `G.season++`), so `potCap(p, season - 1)` is right and the probe is a year short (see engine-4's timing note).
- Saves made on main (before the branch: regular season, playoffs, draft, re-sign, free agency; 2024 and 2026) load
  here, get the potential cap once, and play through a season by hand and one on auto-play with no page errors.
- New leagues in 1990 (45 seasons on auto-play, real then invented classes) and 2024/2026, full seasons and offseasons
  by hand and on auto-play: no errors.
- Screens at 390x844, light and dark, looked at: the settings sheet in a 29-team league (games hint, playoff hints;
  no tap target under 44 px, no sideways scroll), the contract box under the cap, the draft screen's retiree line.
- Merge check: `git merge-tree` of `fix/engine` with today's `claude/all-ideas-tfnb1v` conflicts only in
  `tests/run-all.mjs` LIST (every fixer appends there). In the merged `newGame`, the potential-cap line sits before
  `addClass()`, `loaded()` and `startFantasy()`, so a fantasy draft's players are capped too.
- Full regression (`JOBS=2 RETRY=1`): 106 of 106; `t27` and `t28` (both unchanged legacy tests, running side by side)
  crashed once together in Node and passed on retry, then 3 of 3 alone each. `ONLY=mig,t26,t27`: 3 of 3.
