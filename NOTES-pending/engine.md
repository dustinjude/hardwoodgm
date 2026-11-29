# Engine and league rules (builder 1)

To be folded into NOTES.md as a stage entry. Part 1: R1, B5, R3, R2, R4, P1, R5, R6. Part 2: B1, R7/F9, B4, B3, P4,
P5 (section "Part 2" after part 1's).

Commits: `ef4c91b` R1/B5/R3, `4991323` R2, `4685962` R4/P1, `96e52af` R5, `d5fa0cf` R6 (and the free-agent part of R3),
then `69a2492`, a calibration commit that widens the age ranges (same means).

## R1, B5, R3: free agency (commit ef4c91b)

**R1, no stars for the minimum.** `fillRosters(includeUser)` still trims rosters over 15 and fills to 13, but only
with free agents who really ask the minimum (`p.ask <= 1.5`; the user's team: `userAsk(p) <= 1.5`), signed at their
own price for one year, or else a new `genPlayer` filler. The end-of-draft `aiTrade()` tries (3 × 50%) moved from
`endDraft` to `startSeason`, right after `aiFreeAgency(); fillRosters(false)` and before `develop()`.

**B5, auto-play.** `autoSeason` no longer calls `fillRosters(true)` on day 0 of free agency. New `autoMine()`: the
best free agents the user's team wants (roster under 13, or 3+ better than its worst) and can sign by the normal rules
(`canSignAt(p, p.askY)`: cap room, the over-the-cap signing or a minimum deal, at `askFor` = his price to you), with
a "You sign X for $Y a year." news line above the minimum, then the user's roster only is filled (`fillTeams(true,
G.userTid)`: trim to 15, minimum askers to 13; computer teams fill in `startSeason`, as by hand; verify fix engine-5).
Called before the 30 days and again after them, then `startSeason()`.

**R3, the market.**
- Re-signing (`endDraft`): computer teams' expiring players are decided best first (`ovr`, then `pot`) against
  `committed(G.season + 1, tid)` (salary already owed next season, so undecided expiring players no longer count). Same
  rules otherwise (70+ or young with 74+ potential, under 37, 85% chance, limit `AIMAX()` (+15 for 88+), hard cap).
  Since verify fix engine-8 the rule's numbers are the knob object `RESIGN` = `{ keep: .85, star: 85, bird: 15,
  birdAt: 85 }`: a player rated 85+ the team wants is always kept when he fits (no 15% walk-away), and the +15 starts
  at 85 (was 88).
- Over-the-cap signing: once each offseason a team over the cap (user included) may sign one free agent for up to
  `OCX()` = 10% of the cap ($8M at $80M). Not in hard-cap leagues, not for the user under "no cap". Helpers in the
  free agency section: `ocLeft(tid)`, `ocFits(tid, ask)`, `ocUses(tid, sal)`. `canSign` and `canSignAt` gained
  `|| ocFits(...)`. `sign()` marks `team.oc = G.season` when a free-agent signing (prev -1) above $1.5M takes a team
  over the cap in the offseason. Save: `t.oc` optional (missing = not used); `MIGRATIONS` step drops a non-numeric
  value (idempotent).
- Prices: `faDrop(p, best)` each AI day. `bestRoom()` = the most any team could pay now (cap room, or `OCX` while its
  signing is unused). A player asking more than that falls `DROPF` = 8% a day toward `max(best, OCX)` (never below
  `OCX` this way); everyone else `DROP` = 1.5% a day as before.
- Computer teams (`aiWants(t, p, hold)`, `aiSign(t, p, line)`, `aiPickTeam(c, p)`, shared by `aiFreeAgencyDay` and
  `aiFreeAgency`): a full team (15) may let its lowest-rated player on $3M or less go (`cutFor`) for a free agent 6+
  better. During the 30 days a team keeps its over-the-cap signing for a better player still on the market (`hold` =
  best rating 80+ still asking more than `OCX`; no over-cap use on players rated under `hold - 4`). News lines say
  "…, their over-the-cap signing".
- Unsigned free agents are now rebalanced in `develop()` with everyone else (see R6); they used to keep climbing.
- Text: Moves > Free agents (slot `fa-top`, draft and FA phases) and the cap sheet (slot `cap-bottom`): "Over-the-cap
  signing: once each offseason you may sign one free agent for up to $8M a year even when you are over the cap. Not
  used yet this offseason." / "Already used this offseason; it comes back next summer." / in season: "It opens again
  after the season." Contract box (`dealBox`): new line (since verify fix engine-3 it starts "You have $3M of cap room,
  less than his price, but…" or "You have no cap room, but…" when that is so) "You are over the cap, but you can still sign him with your
  over-the-cap signing (one free agent a year for up to $8M). Signing him uses it for this offseason."; "N other teams
  could sign him right now" (was "have room", now counts the signing); price note says 8% a day when no team can pay.

Test: `tests/engine-fa.mjs` (wraps `window.sign` to see every signing): two seasons from 2024 played by hand and two
auto-play seasons from 2016, no free agent signed below his price (user: his price to you), no computer team signs an
80+ for the minimum, ≤ 3 free agents 85+ unsigned at season start, over-the-cap signings ≤ $8M; a computer team keeps
its star coming last in the save (re-sign order); the user's over-the-cap signing (list text, contract box, sign,
marked used, second one refused, cap sheet text); price drop 8% / 1.5%; a v21 save in free agency (no `oc`) signs
with it, survives `migrate`, and the season starts.

## R2: injuries in the play-in and playoffs (commit 4991323)

`simGame`: the regular-season-only steps (team records, head-to-head, 50-point and triple-double news) are skipped
for play-in/playoff games; the injury countdown (`p.inj--` for both rosters) and the injury roll now run for every
game. `gameEnd` now fires after injuries for all kinds (foundation.md says "regular season: also after records,
injuries": update that line when folding). `startPlayoffs` gives each play-in game a fresh `dayCtx()` so an injury in
the first game counts in the next. Injuries are still cleared after the Finals (`endSeason`).

Test: `tests/engine-injury.mjs` (2024 and 2016): the top four seeds' best players set out 1, 2, 3, 5 games when the
regular season ends come back in game 2, 3, 4, 6; the countdown shows mid-round; new injuries happen (3 and 10 in the
two postseasons of the last run).

## R4, P1: aging and retirement (commit 4685962)

**Age curve** (`develop`): `AGE.c` = [up to age, range below potential (lo, hi), range otherwise (lo, hi)], by age in
the season just played: ≤21 [0..8 | -1..4], 22-24 [-2..6 | -3..3], 25-27 [-3..4 | -4..3], 28-30 -4..3, 31-33 -5..2,
34-36 -5..2, 37+ -7..1 (was 2..9|0..4, 0..7|-2..3, -2..5|-3..2, -4..2, -6..1, -8..-1, -10..-3). Sudden decline from 31:
`AGE.sd` = 5% (was 9%). Events otherwise unchanged. Tuned in three 25-season variants (the flattest won), then each
range widened by one at both ends with the same middle, to keep Stage 15's bigger swings (`69a2492`).
`node tests/t25.mjs 4400 2005 6`: 19-22 +2.7, 23-25 +0.8, 26-28 −0.7, 29-31 −1.5, 32-34 −2.4, 35+ −2.9 (real +2.71,
+0.78, −0.46, −1.62, −2.19, −2.89; Stage 15: +3.8, +2.1, −0.3, −1.9, −3.5, −5.0); rms 3.5 (Stage 15: 3.7), change of
5+ 16% (21%).

**Retirement** (`endSeason`, `retireChance(p, a, S)`, a = game age = season − birth year): rated under 60 and
(unsigned or 34+) → 1; under 34 → 0; 45+ → 1; else `RET_AGE[a − 34]` (.05 .1 .17 .26 .37 .5 .63 .75 .85 .92) ×
rating (85+ .3, 78+ .55, 70+ .85, 66+ 1.1, else 1.3) × contract (under contract next season .35, unsigned 1.4, else 1)
+ .1 if under 66, capped at .97. Unsigned 31-33-year-olds no longer retire automatically (the 60-free-agent cap at
`startSeason` still trims the pool).
2025-26 start (LAL): 39 rostered players at game age 34+, 8.3 expected retirements (was about 27); LeBron .09 (under
contract), Durant .04, Curry .11, Harden .03.

**Your own retirees** (P1): news "X is retiring at 39. His $6.5M a year comes off your books." (or "His contract was
up anyway.", with career points/MVPs when notable; an extension signed this season counts as money owed, verify fix
engine-2); `G.retMine = { s, rows: [[name, salary freed, exp]] }` (optional
save field, no migration) drives `retMineLine()`, shown in `offSteps()` during the draft and re-sign phases:
"X is retiring. That takes $6.5M a year off your books." (several: "Retiring: A and B. …").

Test: `tests/engine-age.mjs` (retirement chances in 2026, your retiree's news and draft-screen notice; with R6: the
90+ count, 30th best, a free agent's skill rebalanced). Screenshot looked at: the draft screen notice at 390 px.

**Long leagues once the real players are gone** (verify finding engine-9). The table below averages seasons 4-25, which
still hold real players. From about 2030 the league had settled younger than any real season (2040-2069, auto-play):
mean age 26.2 (real 1990-2026: 26.7-28.7, 27.7 on average), 17 players 35+ (17-52, 30.8), 11 of them rated 65+
(10-42, 22.1), top-30 age 26.4 (26.3-29.9, 28.2), and about 107 players under 23 on rosters (3-71, 36). The age curve
was not the cause (t25 matches real): invented draft classes (`addClass`, every class after the last real one in
data.json) were 19-20 almost to a man, about two years younger than real classes (in draft-season years: picks 1-10
18.6 vs 20.0, 11-30 19.0 vs 20.9, 31-60 19.6 vs 22.0, undrafted 20.2 vs 23.6). Since the fix their age is
`clamp(20 + floor(|gauss| × 1.6 + i / 22), 20, 26)` (his first-season age), within half a year of the real classes in
each range; potential `o + rnd(4, 20) − max(0, a − 21) × 2` keeps the real level (picks 1-10 83.9 vs 83.7, 11-30 78.6
vs 78.3), and a prospect 24 or older gets `potCap`. Steady state now (2040-2069, two runs): mean age 27.7, 35 players
35+, 25 of them rated 65+, top-30 age 27.7, 54 under 23. Test: `tests/fix-engine-classes.mjs`.

## R5: ceiling on lopsided teams (commit 96e52af)

`makeGame`: `M = (lopsided(net(h)) − lopsided(net(a)) + hca) × DRIFT`. `lopsided(n, ctx)` = `K_MARGIN ×` the team's
`net()` over the day's league average (`ctx.nAvg`, computed lazily from `ctx.rots`), unchanged up to `CEIL.at` = 7 and
`7 + 3·tanh((g − 7)/3)` above (`CEIL.w` = 3). Units are `net()` units: real starting rosters 1990-2026 are +4.5 (2023)
to +8.7 (2018) over the average, so real seasons are nearly untouched (8.7 counts as 8.54). Bad teams are not floored.

Test: `tests/engine-ceiling.mjs`: the function's values; a five-star 2024 team (97/95/93/91/90) against a middling team,
300 games each way: +12.3 a game with the ceiling, +19.5 without (last run); its season ≤ 78 wins (68 and 75 seen).

## R6: the top of the league (commit d5fa0cf)

`develop()` rank rebalance: weight toward `rankOvr(rank)` = `AGE.top` (.75) for ranks ≤ 40, easing linearly to .5 by
rank 80, .5 below (ranks scaled by 30/teams). Unsigned free agents (not fresh) get the rating of the rank their raw
rating would hold among rostered players; the skill-spread step (`G.dist`) places them the same way.

Steady state (verify finding engine-10; season starts 2028-2049, 25-season runs from 2024; real 1990-2026: 13-16
players 90+, 14.6 on average, 30th best 85-86, 100th 77-78): with the old invented classes 16.2 at 90+ (14-18, 17 or
more in a third of seasons), 30th 86.8, 100th 79.8; since verify fix engine-9 (real-age classes) 15.5 (14-17, 17 in 3%
of seasons), 30th 86.4, 100th 79.1. `AGE.top` .9 was tried (90+ 15.1, 30th 86.0, 100th 79.7) and not kept: 70-win
teams came out at 9.0% of 400 seasons with a 77-win season (the final code's pooled rate is 8.8% of 599 seasons, so
the 77 wins, not the rate, is the argument against it). The 100th-best excess sits at ranks 80+,
where the pull is .5; it was on main too (80.6).

## Measurements (old = main before these changes, new = this branch)

Harness (scratch, not in the repo): a 2024 league, 25 seasons, offseason played by hand (draft, re-sign like auto,
`fillMine`, `faAdvance(1)` × 30), and 20 seasons of `autoSeason`. Averages over seasons 4+. "Gap" = best roster's
`net()` over the average at season start. Real = data.json starting rosters 1990-2026.

| | real | old by hand | new by hand | old auto | new auto |
|---|---|---|---|---|---|
| best record, average | | 66.9 | 63.5 | 69.3 | 65.6 |
| seasons with a 70+ win team | 2 of 37 | 6 of 25 | 2 of 25 | 11 of 20 | 2 of 20 |
| best record ever | 73 | 75 | 73 | 76 | 71 |
| best point differential ever | about +12 at most | +19.7 | +13.2 | +18.3 | +14.6 |
| best roster gap (net) | 4.5-8.7 | not measured (review: 11-16) | 7.2 avg, max 12.8 | | 7.7 avg, max 10.7 |
| players 90+ | 13-16 (14.6) | 25 | 16.3 | 25.5 | 16.2 |
| 30th / 100th best | 85.9 / 77.9 | 88.7 / 80.3 | 86.9 / 79.7 | 88.8 / 80.5 | 86.7 / 79.6 |
| players 35+ rated 65+ | 10-42 (22.1) | 2.4 | 16.3 | 2.6 | 18.2 |
| top-30 average age | 26.3-29.9 (28.2) | 26.2 | 26.6 | 26.1 | 26.8 |
| free agents 85+ unsigned at season start | | 34.9 (up to 42) | 0 | 21.8 (up to 45) | 0 |
| AI signings 80+ for the minimum, a season | | 2.3 | 0 | 8.7 | 0 |
| AI players 80+ on ≤ $1.5M at season start | | 3.8 | 0.8 | 9.5 | 0.8 |
| average payroll / teams over the $80M cap | | 88.1 / 23.1 | 85.5 / 20.0 | 88.5 / 22.8 | 85.2 / 18.5 |
| over-the-cap signings used, per offseason | | – | 7.5 | – | 7.8 |

With R1 + R3 but before the roster cuts, the hold rule and the free-agent rebalance (first try), free agents 85+
unsigned at season start were still 31.7 on average (38-45 from 2038), as the build plan warned.

Development by age in the season just played (rostered after the offseason; real = data.json players in consecutive
seasons, all / rated 75+):

| | 19-22 | 23-25 | 26-28 | 29-31 | 32-34 | 35+ |
|---|---|---|---|---|---|---|
| real, all | +2.71 | +0.78 | −0.46 | −1.62 | −2.19 | −2.89 |
| real, rated 75+ | +1.71 | −0.48 | −1.71 | −2.90 | −3.23 | −4.21 |
| old game (NOTES Stage 15, t25) | +3.8 | +2.1 | −0.3 | −1.9 | −3.5 | −5.0 |
| new, t25 (2005, 6 seasons) | +2.7 | +0.8 | −0.7 | −1.5 | −2.4 | −2.9 |
| new, 2024 by hand (25 seasons) | +1.87 | −0.07 | −1.43 | −2.45 | −3.19 | −3.48 |
| new, 2024 auto (20 seasons) | +1.73 | +0.03 | −1.44 | −2.32 | −3.14 | −3.83 |

The rank rebalance fixes the overall level, so only the slope from young to old is tunable; it is now close to the
real one (19-22 to 35+: new 5.4-6.2, real 5.6, old 8.8). In long leagues every age is about a point lower than in
the first seasons (more talent arrives through generated draft classes than through real ones). The real figures count
only players who stayed in the league.

Famous players, 2016 league on auto-play (ovr by season start, 2017 on; real in brackets): old: LeBron 89, 86, retired
2018 at 34 (rated 86); Paul 93, 80, 71, 64; Durant 79 by 2022. New (final settings): LeBron 97, 93, 88, 84, 81, 81,
retired 2022 at 38 rated 81 (real 96, 96, 93, 94, 91, 94); Durant 98, 94, 95, 95, 92, 86, 81, 81 (2017-24); Curry 95,
94, 96, 95, 94, 91, 91, 87; Paul 89, 86, 83, 79, 74, 69, 60. One run each; single careers vary a lot. In other runs a
star retired at 34 on a 1.5-3% roll (Curry 90, Wade 83): rare, not a bug (checked: 2.75% for Wade by the formula and
by 20,000 draws).

`node tests/test.mjs 2016 2` (final / old; real 2015-16, 2016-17): 2016 ppg 102.6 / 102.5 (102.7), FG% 45.0 / 45.1
(45.2), 3P% 34.1 / 34.3 (35.4), FT% 75.8 / 75.7, 3PM 8.7 / 8.9 (8.5), FTA 24.0 / 24.0, TOV 14.6 / 14.5, win SD 12.2 /
11.5, best 64 / 64; 2017 ppg 105.7 / 105.6 (105.6), 90+ players 15 / 19, best 61 / 56. Engine stats unchanged.

`node tests/mc.mjs 2024 1500` (margin per game vs default coaching, new (before the last range widening, which does not
touch games) / old): plain −0.6 / −0.2, threes −1.5 / −0.2,
inside −0.6 / +0.5, star −0.6 / −0.4, press −1.1 / +0.2, pack −0.9 / +0.2, slow −0.7 / +1.0, fast −0.5 / +0.9,
ironman −1.7 / −1.0, hack −22.6 / −21.0, lateFoul −1.5 / −0.4, timeouts −0.5 / +0.4; coachDefault margin 3.22 / 2.15,
plain sim 2.37 / 2.89. The new run's default-coaching game happened to come out +1.1 high, which shifts every delta
down; differences between tactics match the old run within noise (about ±0.5 per figure at 1500 games). Nothing in
these items touches tactics; the ceiling only acts on teams more than 7 above average.

## Changes outside the sim/schedule/development/FA code (for the merge)

No new slot names and no new events. Registered from app.js's free agency section: `addSlot("fa-top", …)`,
`addSlot("cap-bottom", …)` (both existing slots) and one `MIGRATIONS.push` (t.oc). Small edits in shared code:
- `sign()` (one statement: marks the over-the-cap signing).
- `canSign`, `canSignAt` (`|| ocFits(...)` appended) and `dealBox` (one new `else if` line for the fit sentence; the
  "other teams" and "price drops" sentence) in the contracts region (builder 3).
- `offSteps()` (the retirement line).
- `endDraft` re-sign loop (best first, `committed`), and the `aiTrade` calls moved out of `endDraft` (builder 3's F6
  adds draft-day trades nearby).
- `tests/run-all.mjs`: `engine-fa`, `engine-injury`, `engine-age`, `engine-ceiling` appended to LIST.

Builder 2 (B7/P10, sim progress): `dayEnd` fires per regular-season and playoff day, `faDay` per FA day,
`seasonStart`/`seasonEnd` per season; `playDays`, `playPlayoffs` and `autoSeason` are still synchronous loops. Nothing
new was emitted for them.

## How Dustin checks it on his phone

- Offseason, Moves > Free agents: an "Over-the-cap signing" line. Go over the cap, open a free agent asking $8M or
  less: the contract box says you can still sign him with it; after signing, the line says it is used. News shows
  rival stars signing real deals ("…, their over-the-cap signing"). Other teams' rosters have no 85+ players on $1M.
- After a few seasons: League > Stats > Ratings shows about 15 players at 90+; stars in their mid-30s are still good;
  no team wins 75+.
- Playoffs: a player listed out 2 more games at the end of the season returns in game 3 (League > Teams injury report
  counts down).
- After the Finals, if one of your players retires: the Moves screen says so under the offseason steps, with the money
  it frees.

## Calibration knobs (part 1)

`AGE` (curve table, `sd`, `top`), `RET_AGE`, `CEIL`, `OCX`, `DROP`/`DROPF` (and, since verify fix engine-8, `RESIGN`)
are plain objects/arrays, so a test or harness can change them from `page.evaluate` (`AGE.top = …`, `CEIL.at = …`).

# Part 2: B1, R7/F9, B4, B3, P4, P5

Commits: `d6e70ad` B1, `08984fe` R7/F9, `e0319cc` B4, `b57df25` B3, `4fba763` P4, `1b75e95` P5, then the notes.

## B1: 41 home games for every team (commit d6e70ad)

`makeSchedule` now ends with `homeAway(G.sched)`. Each pair of teams takes turns at home in date order. A pair that meets
an odd number of times gives one of them an extra home game; those extras are handed out along closed walks through the
pairs (Euler-style: a spare stop joins every team with an odd number of such pairs, so every stop has an even number and a
walk from s can only end at s), which gives every team as many extras as it hands out. Result: home − road is 0 for an
even number of games and ±1 for an odd one, for every league size and games setting. `g[0]` stays the home team. Saved
schedules are left as they are (no migration).

Before (review, in JavaScriptCore): 30 teams, 82 games: 29 to 53 home games; 30% of teams 35 or fewer. After:
`tests/engine-schedule.mjs`: 2024 (30 teams), 1990 (27) and 1996 (29) with 82/72/66/58/50/41 games, three schedules each:
every team within one game of even (82: 41-41; 41 games: 20-21), every pair takes turns, nobody plays twice a day; a
played 2024 season gives 41 home games to all 30 teams; the user's longest home or road stretch was 5 games.
Not changed: with 27 or 29 teams and 41 games one team still plays 42 (since verify fix engine-6 the settings hint says so in
such leagues; an older game-count matter; the settings hint is in
the settings screen, not engine code).

## R7, F9: unique names and real positions for invented players (commit 08984fe)

- Name lists written for this game: `FIRST` 212, `LAST` 323 (68,476 combinations; the old 40 + 40 are kept in them).
  `newName()` draws until the name is not in `namesInUse()`: every player in the league (prospects and free agents
  too), the Hall of Fame, the award winners in `G.history`, the draft logs, record holders, and every real player in
  `data.json` (11 combinations are real players, e.g. Malik Ellison, Emeka Okafor, Shane Larkin). After 50 draws it adds
  a middle initial ("Ziv C. Quarry"). The set is built once per league and visit (`NAMES`, keyed by the `G` object) and
  every new name is added to it.
- Positions: `GPOS` = PG 18%, SG 25%, SF 20%, PF 19%, C 18% (data.json's mix with G, GF, F, FC split in half), each
  with its own shape: three-point shooting, passing and rebounding against his level, rim share and height (PG 72-76,
  SG 75-79, SF 78-81, PF 80-83, C 82-87 in). `genPlayer(…, pos)` takes an optional position; `fakePlayers` gives each
  invented team three of each (14 of the 15). Measured heights by position in an invented league: 74.0, 76.7, 79.6,
  81.9, 84.2.
- The "MVP maker" achievement (`checkAch`) checks the award itself (`p.aws` has `[season, "MVP"]`), not the name.
- History rows still store names only (display; the check called the id half optional).

Before: a new invented league had 87 of 420 players sharing a name; a 2024 league had 2 repeated names in 2027, 21 in
2031, 43 in 2034 (part 1 measurement). After: `tests/engine-names.mjs`: invented league 520 players, all different, none
real, at least 2 at every position on every team; 4,000 new names in one league all different and none from the Hall of
Fame, history or the league; a 2025-26 league auto-played to 2028 (120 invented players) has no repeated name; the MVP
maker ignores a namesake. Long run: see "Part 2 measurements".

## B4: faster seasons, same results (commit e0319cc)

- Play-by-play: `PBP` holds the phrases. In `makeGame` every `say(...)` is behind `if (rec)`, but the phrase index is
  still drawn (`rnd(0, n - 1)`, exactly what `one()` drew), so the random numbers a game uses, and every result, are
  the same whether it is watched or not. `one` is gone from `makeGame` (the feed builder has its own).
- Free agency: `roster()` reads from `RC` while `withRosters(fn)` runs (`rcRoster`: players grouped by team in
  `G.players` order, so answers match the plain filter exactly; rebuilt when dropped or when a player was added).
  `rcDrop()` is called by `sign()` (before and after its event), by the cut in `aiSign` and by the trim in
  `fillTeams`. `aiFreeAgencyDay` (now `withRosters(aiDay)` then the `faDay` event), `aiFreeAgency` (`aiRounds`),
  `fillRosters` (`fillTeams`) and `autoMine` (`autoMine0`) run inside it. Code inside must call `rcDrop()` whenever it
  moves a player or changes a salary.
- `aiPickTeam`: the most-room pick took a sort with `Math.random() - .5` as tie-break. Chrome does not always sort the
  same input the same way with such a comparator (1 in 20,000 small sorts in a test; it made two seeded free-agency runs
  differ), so it now picks at random among the teams with the fewest players.
- Seeded checks (scratch harness, Math.random replaced by a seeded generator): a 2016 league over 3 seasons and a 2024
  league over 4 seasons came out exactly the same as before, by phase (before the `aiPickTeam` change, which changes
  the draws).
- Timing, Chrome on this Linux box (noisy, shared), 8 auto-played seasons from 2016, totals: per season 1.08 s → 0.59 s;
  `aiFreeAgencyDay` 1.26 s → 0.10 s; `aiFreeAgency` 2.28 s → 0.09 s; `startSeason` 2.66 s → 0.46 s; `playDays`
  3.72 s → 3.13 s (−16%; the review measured about −30% for the play-by-play guard in Safari's engine, which is what the
  iPhone runs; not measured here).
- `tests/engine-speed.mjs`: 12 games played watched and unwatched with the same seed give identical box scores; 30
  free-agency days + `aiFreeAgency` + roster fill with and without the roster pass give the same league for five seeds
  and take about a tenth of the time (e.g. 26 ms vs 295 ms); inside the pass every roster matches the plain filter
  after signings and releases; the pass is off afterwards.

## B3: auto-play stays in its own league and can be stopped (commit b57df25)

`autoPlay(n)`: `UI.autoN = { n, i, id: G.id, stop }`; each step checks that the run is still `UI.autoN` and that `G` is
the league it started in. If another league is open: "Auto-play stopped because you opened another league. Nothing was
played in this one." No league (start screen): stops quietly (used to throw on `G.fired`). `ACTS.autostop` sets
`stop`; the next pause ends the run: "Auto-play stopped after 1 season." A second auto-play tap while one runs is refused
("Auto-play is already running. Tap Stop after this season to end it.") instead of starting a second loop on the same
counter. Anything that sets `UI.autoN = null` (builder 2's failed-save stop) still ends it.
Slots `leagues-box` (the Leagues box: Home and Office › Leagues) and `office-auto` (Office › Auto-play, where it is started and where the screen lands after each season), both drawing `autoLine()`: "Auto-playing
season 3 of 10 in this league. Opening another league stops auto-play first; nothing is played there." and a "Stop after
this season" button ("Auto-play stops after this season (2 of 10 played)." once tapped). The league buttons are not
greyed out (they are in builder 2's leagues box); they are safe instead.
`tests/engine-auto.mjs` taps between seasons from a `seasonStart` listener (a deterministic "tap in the pause"): Play
on another league (it opens unplayed, the first league stops after one season), Start a new league (no error), the Stop
button (exactly one season), two auto-play calls (two seasons, not seven). Screenshot looked at: `auto-office.png`.

## P4: coach or watch your play-in game (commit 4fba763)

- `startPlayoffs` builds `G.po = { round: 0, series: [], seeds: [], pin: { r0, at, cf } }` (`cf` per conference: `cid`,
  `top` seeds 1-6, `t` seeds 7-10, then `a78`, `a910`, `last` as [winner, loser]). With no play-in it seeds at once
  (`seedPlayoffs`). If the user's team is 7th-10th it stops there ("The Lakers are in the play-in: at Portland (42–40).
  The winner is the seventh seed; …" in the news; the end-of-season toast adds "Next: the play-in, at Portland
  (42–40)."). Otherwise both play-in days are played at once, as before.
- `playoffDay` → `pinDay()` while `G.po.pin`: day 1 is 7 v 8 and 9 v 10, day 2 the last game; fresh `dayCtx()` each day
  (an injury carries over); `G.po.pd` counts the play-in days (so builder 2's long-sim loop sees progress; the first
  round starts a new `G.po` at 0); news for the user's result ("You beat the Trail Blazers in the play-in and take the
  seventh seed." / "One more chance…" / "Season over: the Spurs beat you in the play-in." with `G.ures` set at once). After
  day 2, `seedPlayoffs` builds the bracket exactly as before, with the playoff size fixed when the playoffs began
  (`[0, 8, 4, 2][pin.r0]`, verify fix engine-1: changing "Teams per conference" during the play-in no longer leaves an
  empty bracket; `playoffDay` starts the playoffs again if a save has none). No `dayEnd` for play-in days (as before).
- `pinMatch()` = the user's next play-in game `[home, away]`; `coachMatch(true)` and `nextOpp` use it, so Coach and
  Watch (`startCoach(true)`, `watchNext(true)`, `endCoach` → `playPlayoffs("day")`) work unchanged. Auto-play and
  `playPlayoffs("all"/"round")` run straight through ("round" = the play-in).
- `simGame`: a play-in game is still day key 999 and `gameEnd` kind "playin" (history.js relies on both); its stats go
  into a spare line that is thrown away (`p.pis`), so it counts in neither the regular season nor the playoffs (Reaves'
  6 playoff games become 5).
- Words: `ROUND[0]` = "Play-in" (Play sheet title, header "2023–24 playoffs · Play-in", Home "Play-in"). Slot
  `home-top`: "Play-in" card: "Your game: at Portland (42–40). The winner is the seventh seed; the loser gets one more
  game for the eighth." with Coach this game / Watch it live / Just play it ("You are the seventh seed." card while the
  others play). Slot `play-sheet`: "Coach your play-in game", "Watch your play-in game live". League > Playoffs during
  the play-in: `pinTab()` (both conferences' games with seeds, "Winner: 7th seed", "Loser is out", results). Labels:
  player game log "· play-in", team results sheet "play-in", Home's Last games "play-in".
- Save: `G.po.pin` exists only while paused; older saves never have it (no migration). A save in the middle reloads and
  carries on (tested).
- `tests/engine-playin.mjs`: 8th place stops before the play-in (round 0, no series), Home card, Play sheet and League >
  Playoffs texts; coaching the 7 v 8 game; after a win, the "seventh seed" card and the bracket; a weak 7th-place team
  loses both, watches the second live, `G.ures` "Missed the playoffs" at once; labels; `gameEnd` "playin:999"; the
  play-in game is in no stat line; a mid-play-in save survives a reload; 5th place does not stop (6 games on day 999);
  auto-play runs through. Screenshots looked at: `playin-home.png`, `playin-playsheet.png`, `playin-league.png`.
- `tests/engine-injury.mjs` finishes a paused play-in first (`playPlayoffs("round")`).
- Side effect: play-in games are now played with `G.phase` already "playoffs", so "Coach decides" rotations are tight
  in them (before, the play-in ran while the phase was still "regular").

## P5: real-looking skills for the 2026 class, and a potential cap (commit 1b75e95)

- In `data.json`, all 87 of `c2026` (and 86 rows across earlier classes, 2005-2025, most undrafted) share one set of
  skills r[1..15] (the data builder's stand-in for a prospect with no stats, `EST_T`); only overall, potential, scoring
  r[0] and shot volume r[16] follow the slot. `addClass` → `estClass(ps, season)`: the stand-in itself (`EST_T`, added in
  the review so a lone one is caught too) or a skill set shared by `EST_SAME` = 3 or more prospects of a class (3 more rows
  in 2019) is a stand-in, and `estShape(p)` replaces
  it with a real prospect like him: `estPool()` = every class row in data.json with its own skills (rim share > 0, not a
  stand-in, never `EST_T`), same position (`posKey`: G, GF, F, FC split by height), within an inch of his height (else any height),
  the 8 closest in overall; one of them, blended 60/40 with the average of the 8, moved half a point per point of
  overall difference, ±3 noise; rim share and the two tendencies are not moved; r[0] and r[16] stay his. Seeded by name
  and birth year (an FNV hash seeds `estShape`'s own small generator; `Math.random` is not touched), so a prospect
  is the same in every league and after every reload. `p.est = 1` (optional field).
- First version used `genPlayer`'s shapes (as the item said); its centers had rim protection 42 against 46-56 for real
  big prospects, passing and rebounding gaps twice the real ones, and Aday Mara drew 35. Real prospects as donors (only
  those with their own stats) fit: 2026 class, 83+ in vs 75- in: rim protection 47 vs 33 (real classes 2022-2025: 46-56
  vs 34), rebounding 55 vs 45 (57-63 vs 47), passing 35 vs 50 (38-42 vs 45-47). Aday Mara: rim protection 74,
  rebounding 64 (was 38 and the class template).
- Draft list (Moves > Scouting, top 22): scorer 17, shooter 7, passer 7, rebounder 3, shot blocker 3, defender 3 (was
  scorer on all 22).
- `potCap(p, season)` (since verify fix engine-9 also invented prospects in `addClass`; since verify fix engine-4 also every player in a new league, `potCap(p, season - 1)`, and once
  for older saves, `g.pcap`): for a prospect 24 or older at the draft, potential ≤ overall + Σ over each age from his draft age
  to 27 of `AGE.c`'s top yearly gain while below potential (8 / 6 / 4). E.g. Yaxel Lendeborg (25, 69) 85 → 81, Alex
  Karaban (25, 63) 78 → 75; a 24-year-old 64 can still reach 82.
- Player page: "Both are estimates, not real stats, and decide what he does in games." for `p.est` and invented players
  (`p.gen`), "Both come from his real stats…" otherwise.
- Migration (`MIGRATIONS`): `estClass` on prospects still waiting for the draft (tid −2, no career games), except in a
  fantasy draft (review fix: there every player is tid −2, and the cap lowered real players' potential on each load).
  Idempotent: reshaped skills are no longer shared; the cap only lowers.
- `tests/engine-prospects.mjs`: 87 prospects reshaped and marked, slot/overall/scoring/shot volume/height kept; bigs and
  small guards differ the real way; Aday Mara plays like a center; caps hold; the same skills in a second league; draft
  list shows 4+ kinds of strengths; player page wording; a v21 2025-26 save (template skills) reshaped on load to the
  same skills as a new league, unchanged by a reload, and the class drafts into the league. Screenshot looked at:
  `prospects-draft.png`.

## Part 2 measurements

Long runs with the part-1 harness (2024 league, CHI; averages over seasons 4+):

| | real | part 1 by hand (25) | part 2 by hand (25) | part 1 auto (20) | part 2 auto (20) | part 2 auto, 2nd run |
|---|---|---|---|---|---|---|
| best record, average | | 63.5 | 64.6 | 65.6 | 65.4 | 62.4 |
| seasons with a 70+ win team | 2 of 37 | 2 of 25 | 1 of 25 | 2 of 20 | 4 of 20 | 0 of 20 |
| best record ever | 73 | 73 | 71 | 71 | 73 | 68 |
| players 90+ | 13-16 | 16.3 | 16.0 | 16.2 | 16.1 | 16.1 |
| 30th / 100th best | 85.9 / 77.9 | 86.9 / 79.7 | 86.8 / 79.7 | 86.7 / 79.6 | 86.8 / 79.6 | 86.8 / 79.7 |
| players 35+ rated 65+ | 22.1 | 16.3 | 17.0 | 18.2 | 16.5 | 17.3 |
| top-30 average age | 28.2 | 26.6 | 26.8 | 26.8 | 26.8 | 26.7 |
| points per game | | 115.7 | 115.6 | 115.6 | 115.7 | 115.7 |
| free agents 85+ unsigned at season start | | 0 | 0 | 0 | 0 | 0 |

Development by age (part 2 by hand): +1.60, +0.18, −1.43, −2.46, −3.24, −3.66 (part 1: +1.87, −0.07, −1.43, −2.45,
−3.19, −3.48). The first auto run's four 70+ seasons (2025: 73, 2028: 70, 2029: 70, 2034: 73) were noise: a second run of
the same code had none (best 68), so 4 of 40 over both; the averages did not move. Nothing in part 2 changes ratings or the margin; B1 evens out home games, R7 and P5 change
invented and 2026-class players' skill shapes, which the skill-spread step pulls back to the league's starting spread.

Names and speed, 12 auto-played seasons from 2024 (scratch run): no repeated name in the league in any season (461
invented players by 2036; part 1 measured 43 repeated names by 2034), no invented player with a real player's name or a
past award winner's or Hall of Famer's name; invented positions in the league by 2036: SG 124, SF 95, PF 92, PG 78, C 72.
Each auto-played season took 0.45-0.69 s in Chrome here.

`node tests/test.mjs 2016 2` (part 2 / part 1 final; real 2015-16): 2016 ppg 102.5 / 102.6 (102.7), FG% 44.9 / 45.0,
3P% 33.9 / 34.1, FT% 75.9 / 75.8, 3PM 8.7 / 8.7, FTA 24.2 / 24.0, TOV 14.6 / 14.6, win SD 12.3 / 12.2, best 67 / 64;
2017 ppg 105.7 / 105.7, 90+ players 15 / 15, best 59 / 61. Engine stats unchanged.
`mc.mjs` was not run again: part 2 does not touch tactics, and the only change inside the possession engine (B4's
play-by-play guard) gives the same random draws, so the same games (seeded check above).

## Changes outside the sim/schedule/development/FA code, part 2 (for the merge)

No new slot names and no new events. Registered from engine code: `addSlot("leagues-box")` (B3), `addSlot("home-top")`
and `addSlot("play-sheet")` (P4), `ACTS.autostop` (B3), one `MIGRATIONS.push` (P5). Small edits in shared code:
- Top helpers: `roster()` reads the free-agency roster pass when `RC` is set (`let RC = null;` and one changed line).
- `sign()`: `rcDrop()` before and after its `sign` event.
- `checkAch`: the MVP maker checks the award (`p.aws`), not the name.
- Views, labels only: `glHtml` game log ("· play-in" for day 999), the team results sheet ("play-in"), Home's Last games
  (adds "play-in"), and `vLeague`'s return line shows `pinTab()` on the Playoffs tab during the play-in (not the
  playoffs-tab line itself, which builder 2 changed). The player sheet's tendencies note says "Both are estimates, not
  real stats," for `p.est` / `p.gen` players.
- Not changed, for the merge: the "schedule" sheet line (`g.po ? " · playoffs" : ""`) is also edited by builder 4, so
  it still says playoffs for a play-in game; make it `g.d === 999 ? " · play-in" : g.po ? " · playoffs" : ""`. The
  Claude recap facts say `playoffs: !!g.po`, which is true for a play-in game (G.log entries keep `po: 1`; `d === 999`
  marks the play-in); a `playin: g.d === 999` fact would let the recap say so.
- Tests: `engine-schedule`, `engine-names`, `engine-speed`, `engine-auto`, `engine-playin`, `engine-prospects` appended
  to LIST in `tests/run-all.mjs`; `engine-injury` and `engine-age` adjusted (paused play-in; a robust skill for the
  free-agent rebalance check).

For other areas:
- foundation.md: `gameEnd` kind "playin" and day key 999 are unchanged for play-in games, but a play-in the user is in
  now happens in `playoffDay` calls after the regular season, not inside `startPlayoffs`; `dayEnd` is still not fired
  for play-in days. While it is paused, `G.phase` is "playoffs" with `G.po = { round: 0, series: [], seeds: [], pin }`
  (`ROUND[0]` = "Play-in"); code that assumes a bracket must allow an empty `series`. `playDays(999)` therefore can end
  with no series yet; `playPlayoffs("round")` finishes the play-in. Builder 2's long-sim loop sees `G.po.pd` advance
  per play-in day. Tests elsewhere that read `G.po.series` right after `playDays(999)` in a 2021+ league can meet this
  (builder 2's `phone-sims` uses LAL 2024 with a seed).
- `tests/t31.mjs` "release and sign events" fails about 1 run in 12 (seen once here): after the draft the user's 2016
  Warriors can have 16 players, so one release still leaves 15 and the signing is refused. Not caused by these items
  (the draft adds the picks); a robust test would release down to 14 first.
- `tests/t17.mjs` fails about 1 run in 20 (twice in this part's runs, passed on retry): it coaches ORL's game on day 4 of
  a 1996 league, and with 29 teams ORL has no game that day in about 5% of schedules (measured 3 of 60), so there is no
  Coach button. B1 does not change which days a team plays, only who is at home.
- B3 relies on `UI.autoN` being the run object; setting it to null (builder 2's failed-save stop) still ends auto-play.
- Trial merge of app.js (git merge-file against the groundwork, each other builder's committed HEAD at the time): phone,
  history, stories and advisors merge cleanly; office has 4 conflicts, all small: `roster`/`payroll` (keep this
  branch's `RC` lines and office's `payroll … + deadPay(tid)`), `canSign`, `committed`/`canSignAt` and the `dealBox`
  fit sentence (part 1's `|| ocFits(...)` and over-the-cap line next to office's dead-money and challenge changes; keep
  both).

## How Dustin checks part 2 on his phone

- Schedule: Home or League > Teams > his team: about half the games say "vs", half "at"; after a season, 41 home games.
- Long leagues: past 2026 no two players share a name; invented players show PG, SG, SF, PF or C.
- Office > Auto-play 5 seasons: the Leagues box says "Auto-playing season 2 of 5 in this league" with "Stop after this
  season"; tapping it stops after the current season; tapping Play on another league opens it without playing it.
- Finishing the regular season 7th-10th in a 2021+ league: Home shows the play-in card (Coach this game, Watch it live,
  Just play it); League > Playoffs lists the play-in games; afterwards the game says "play-in", not "playoffs".
- A 2025-26 league: Moves > Scouting lists shooters, passers, rebounders and shot blockers, not "scorer" on everyone;
  Aday Mara's page shows a rim protector, and its tendencies note says they are estimates.
- Speed: "Finish free agency" and a 10-season auto-play feel quicker (not measured on an iPhone).


# Review (independent check of parts 1 and 2)

Every item was re-read against `items.json` (idea, evidence, check, must-fix notes) and tried against old saves, new
leagues from 1990 (27 teams, no play-in) and 2026, fantasy drafts, a throwing season, the play-in from 7th to 10th,
a full season and offseason, by hand and on auto-play.

## Fixes (commit ff564df)

- **B3: a season that throws no longer locks auto-play.** Before, an error inside `autoSeason` left `UI.autoN` set
  for good: Office kept saying "Auto-playing season 1 of 3", Stop did nothing and every new auto-play tap was refused
  ("Auto-play is already running") until a reload. `autoPlay`'s step now catches it, clears the run, logs
  `Hardwood GM: auto-play stopped: …` (console error, so tests see it) and says "Auto-play stopped: something went wrong
  during this season. You can carry on from here." `engine-auto` case 5.
- **P5: fantasy drafts.** In a fantasy draft every player is tid −2, and real rookies have no career games, so the
  prospect migration ran on them each time the save loaded and its potential cap cut real players' potential (2026
  fantasy draft: DaRon Holmes 81 → 64, Johni Broome 75 → 63; 2020: Ty Jerome 80 → 70; 15 and 7 players). The migration
  now skips a fantasy draft. `engine-prospects` case 7.
- **P5: lone stand-ins.** Detection was "3 or more prospects of a class share their skills", which missed the data
  builder's stand-in when it is alone in a class (JamesOn Curry, 2009, pick 51; Alex Scales, 2005, undrafted); both were
  also used as models for other prospects. `EST_T` (the stand-in's skills 1-15) is now caught on its own and kept out of
  `estPool`. 89 rows in 2005-2025 are reshaped (86 stand-ins, 3 shared in 2019). `engine-prospects` case 6.
- Notes corrected: earlier classes hold 86 stand-in rows, not 174; `estShape` uses its own seeded generator and never
  touches `Math.random`.

## Checked and holding

- R1/B5: no AI or auto-play signing below the asking price in 11 long runs (876 free-agent signings of 85+ players, none
  at the minimum, all during free agency); the end-of-draft trades now run in `startSeason`.
- R3: free agents 85+ unsigned at season start: 0 in every season of every run; re-signing is best first against
  `committed`; over-the-cap text on the cap sheet, the free-agent list and the contract box; `t.oc` migration.
- R2, R4, P1, R5, R6, B1, R7/F9, B4, P4, P5: behave as described in parts 1 and 2. Home games 41/41 for every team in
  every season measured (1990 27 teams, 2024, 2026, 25-season runs).
- Positions: `ext()`, `styleOf`, the foul weight and the position filter use `includes("G"/"F"/"C")`, so PG/SG/SF/PF/C
  work everywhere; PF no longer counts as a big in `ext()` (as F did not before; real PFs have their own stats).
- Not changed, noted: about 580 class rows in data.json have rim share 0 (prospects with a tiny first-season sample,
  e.g. Kevon Looney, Nikola Topić); their skills sit close to the stand-in (bigs' rim protection 34 against 49 for
  real bigs), but they are partly real, so they are left alone. With 27 or 29 teams and the 41-game setting one team
  still plays 42 (the settings hint says so since verify fix engine-6).

## Review measurements

`node tests/test.mjs 2016 2`: 2016 ppg 102.6 (real 102.7), FG% 44.9, 3P% 33.9, FT% 75.6, 3PM 8.8, FTA 24.4, TOV 14.5,
win SD 12.7, best 64, 90+ players 15; leaders Curry 32.2, Harden 27.2, Durant 27.1. 2017 ppg 105.7 (real 105.6), FG%
46.0, 3P% 35.2, win SD 10.8, best 64, 90+ 15.

`node tests/mc.mjs 2024 1500` (margin vs default coaching): plain −1.3, threes −1.5, inside −0.3, star −0.8, press
−0.8, pack −1.0, slow −0.7, fast +0.5, ironman −1.0, hack −21.7, lateFoul −0.9, timeouts +0.2; coachDefault margin
2.88, plain sim 2.27. Within noise of part 1's run (±0.5 a figure at 1500 games).

Long runs (scratch harness, 2024 league, CHI, 25 seasons; "by hand" = draft, re-sign 70+, release to 15, `fillMine`,
`faAdvance(1)` × 30; averages over seasons 4+):

| | by hand (5 runs) | auto (6 runs) |
|---|---|---|
| seasons with a 70+ win team, per run | 7, 1, 1, 5, 2 (16 of 125) | 1, 4, 2, 2, 6, 2 (17 of 150) |
| best record ever / best point differential | 76 / +15.6 | 72 / +14.4 |
| best record, average | 64.6 | 64.3 |
| win SD | 11.3 | 11.1 |
| players 90+ / 30th / 100th best | 16.1 / 86.8 / 79.7 | 16.1 / 86.8 / 79.7 |
| players 35+ rated 65+ / top-30 average age | 17.2 / 26.8 | 16.6 / 26.6 |
| points per game | 115.6 | 115.7 |
| free agents 85+ unsigned at season start | 0 | 0 |
| AI players 80+ on ≤ $1.5M at season start | 0.9 | 1.0 |
| 85+ retirements (under contract) | 6 (1) | 13 (4: LeBron 92 at game age 40 twice, Harden 90 at 37, a 37-year-old 87) |

70+ win seasons come out at about 12% of seasons against 5% in real life (2 of 37), down from 25-55% before part 1, so
the builder's "1-2 of 25" was the low end. The one 76-win season came from a roster 14.2 above the league average.
Traced super teams (gap 9.5+) were built from the team's own picks and re-signings plus cheap young players who
became stars (a second-round pick at $2.3M rated 92, over-the-cap signings at $5.5-7.7M rated 92-96 two years
later), not from a rule being skipped. A tighter ceiling (`CEIL.w` 2, top at +9) was tried: 70+ seasons 2, 2, 3 by hand
and 3, 0, 2, 3 on auto, best 77, so no better within the noise; `CEIL` is unchanged.

2016 league on auto-play (season starts 2017-2028): LeBron 95, 90, 88, 85, 86, 79, 72, retired at game age 39; Curry
98 to 90 by 2022, 67 in 2026; Durant 97 to 85 by 2022, 66 in 2028; Harden 95 to 83.

Screenshots looked at (390×844): `rv-playin-out.png` (Home after losing 9 v 10: "Missed the playoffs", the game marked
play-in), `rv-playin-coach.png` (coaching the 7 v 8 game), `rv-retire-draft.png` (draft screen: "Maxi Kleber is
retiring."), `rv-prospect-page.png` (Aday Mara: rim protection 74, "Both are estimates, not real stats"),
`rv-auto-office.png` (Office during a real auto-play run, with the card and the Stop button).

## Tests (review)

- Full regression `CHROME=/opt/pw-browsers/chromium PORT=4400 JOBS=2 RETRY=1 node tests/run-all.mjs`: 42 of 42 passed,
  no retries, 2.7 min.
- `engine-auto` case 5 (a throwing season), `engine-prospects` cases 6 (lone stand-in, 2009) and 7 (fantasy draft
  reload) added; all ten engine tests pass on their own as well.

## For the merge (review)

Trial merge (`git merge-tree`) of this branch into the integration branch as it stands now (office and history already
merged): four conflicts in app.js, all with office, and the LIST line in `tests/run-all.mjs`. Keep both sides:
1. Top helpers: this branch's `let RC = null;` and RC-aware `roster`, with office's `payroll … + deadPay(tid)`.
2. `canSign`: `(… cap-room rule … || ocFits(tid, ask)) && !(tid === G.userTid && chalStop("sign", …))`: `ocFits` goes
   inside the OR group, before office's challenge check.
3. `committed` / `canSignAt` / `canResignAt`: office's versions (extensions, dead money, `chalStop`), with
   `|| ocFits(G.userTid, a)` added inside `canSignAt`'s OR group.
4. `dealBox` fit sentence: office's `else` line and its `chalStop` line, with this branch's over-the-cap
   `else if (ocFits(G.userTid, ask)) fit = …` inserted before office's `else`.
5. `tests/run-all.mjs` LIST: both sides' additions (office/history names, then the engine-* names).

Outside this area, left for their owners:
- Claude recaps: the facts send `playoffs: !!g.po`, true for a play-in game. Suggested: `playoffs: !!g.po && g.d !==
  999, playin: g.d === 999` in app.js (AIF recap) and `${b.playin ? ', play-in game' : b.playoffs ? ', playoffs' : ''}` in
  `kinds/recap.mjs`.
- Schedule sheet label: `g.d === 999 ? " · play-in" : g.po ? " · playoffs" : ""` (builder 4 edited that line).
- `fillRosters(true)` (auto-play, new leagues) trims the user's roster over 15 by setting `tid = -1` directly, not through
  office's `release()`, so under "Released players are still paid" those auto-play trims record no dead money (the
  trim predates these items).
- `tests/t31.mjs` "release and sign events" can fail when the user has 16 players after the draft (one release leaves
  15, the signing is refused). Fewer retirements (P1) make that more common; releasing down to 14 first would make it
  solid. t31 belongs to the groundwork and office edited it, so it is not changed here.

Complete list of shared app.js lines this branch touches: `roster` (+ `let RC`), `sign()`, `canSign`, `canSignAt`,
`dealBox` (fit line, "other teams could sign him" and price-drop sentences), `offSteps` (retirement line), `endDraft`
(re-sign order, `aiTrade` calls moved to `startSeason`), `checkAch` (MVP maker), `coachMatch` and `nextOpp` (one
play-in line each), `ROUND[0]`, `vHome` Last games label, `vLeague` return line (`pinTab`), `glHtml` label, `vSheet`
player tendencies note and team results label. Registered: `addSlot` `fa-top`, `cap-bottom`, `home-top`, `play-sheet`,
`leagues-box`; `ACTS.autostop`; two `MIGRATIONS.push` (`t.oc`, prospects). No new slot names, no new events, no change
to `migrate()`, `index.html`, `kinds/index.mjs` or `tests/fn-claude.mjs`.
