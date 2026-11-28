# Engine and league rules (builder 1)

To be folded into NOTES.md as a stage entry. Part 1 of 2: R1, B5, R3, R2, R4, P1, R5, R6. Part 2 (R7, F9, B1, B3, B4,
P4, P5) is still to do; see "For part 2" at the end.

Commits: `ef4c91b` R1/B5/R3, `4991323` R2, `4685962` R4/P1, `96e52af` R5, `d5fa0cf` R6 (and the free-agent part of R3).

## R1, B5, R3: free agency (commit ef4c91b)

**R1, no stars for the minimum.** `fillRosters(includeUser)` still trims rosters over 15 and fills to 13, but only
with free agents who really ask the minimum (`p.ask <= 1.5`; the user's team: `userAsk(p) <= 1.5`), signed at their
own price for one year, or else a new `genPlayer` filler. The end-of-draft `aiTrade()` tries (3 × 50%) moved from
`endDraft` to `startSeason`, right after `aiFreeAgency(); fillRosters(false)` and before `develop()`.

**B5, auto-play.** `autoSeason` no longer calls `fillRosters(true)` on day 0 of free agency. New `autoMine()`: the
best free agents the user's team wants (roster under 13, or 3+ better than its worst) and can sign by the normal rules
(`canSignAt(p, p.askY)`: cap room, the over-the-cap signing or a minimum deal, at `askFor` = his price to you), with
a "You sign X for $Y a year." news line above the minimum, then `fillRosters(true)` (trim to 15, minimum askers to 13).
Called before the 30 days and again after them, then `startSeason()`.

**R3, the market.**
- Re-signing (`endDraft`): computer teams' expiring players are decided best first (`ovr`, then `pot`) against
  `committed(G.season + 1, tid)` (salary already owed next season, so undecided expiring players no longer count). Same
  rules otherwise (70+ or young with 74+ potential, under 37, 85% chance, limit `AIMAX()` (+15 for 88+), hard cap).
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
  after the season." Contract box (`dealBox`): new line "You are over the cap, but you can still sign him with your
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
the season just played: ≤21 [1..7 | 0..3], 22-24 [-1..5 | -2..2], 25-27 [-2..3 | -3..2], 28-30 -3..2, 31-33 -4..1,
34-36 -4..1, 37+ -6..0 (was 2..9|0..4, 0..7|-2..3, -2..5|-3..2, -4..2, -6..1, -8..-1, -10..-3). Sudden decline from 31:
`AGE.sd` = 5% (was 9%). Events otherwise unchanged. Tuned in three 25-season variants (the flattest won).

**Retirement** (`endSeason`, `retireChance(p, a, S)`, a = game age = season − birth year): rated under 60 and
(unsigned or 34+) → 1; under 34 → 0; 45+ → 1; else `RET_AGE[a − 34]` (.05 .1 .17 .26 .37 .5 .63 .75 .85 .92) ×
rating (85+ .3, 78+ .55, 70+ .85, 66+ 1.1, else 1.3) × contract (under contract next season .35, unsigned 1.4, else 1)
+ .1 if under 66, capped at .97. Unsigned 31-33-year-olds no longer retire automatically (the 60-free-agent cap at
`startSeason` still trims the pool).
2025-26 start (LAL): 39 rostered players at game age 34+, 8.3 expected retirements (was about 27); LeBron .09 (under
contract), Durant .04, Curry .11, Harden .03.

**Your own retirees** (P1): news "X is retiring at 39. His $6.5M a year comes off your books." (or "His contract was
up anyway.", with career points/MVPs when notable); `G.retMine = { s, rows: [[name, salary freed, exp]] }` (optional
save field, no migration) drives `retMineLine()`, shown in `offSteps()` during the draft and re-sign phases:
"X is retiring. That takes $6.5M a year off your books." (several: "Retiring: A and B. …").

Test: `tests/engine-age.mjs` (retirement chances in 2026, your retiree's news and draft-screen notice; with R6: the
90+ count, 30th best, a free agent's skill rebalanced). Screenshot looked at: the draft screen notice at 390 px.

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

## Measurements (old = main before these changes, new = this branch)

Harness (scratch, not in the repo): a 2024 league, 25 seasons, offseason played by hand (draft, re-sign like auto,
`fillMine`, `faAdvance(1)` × 30), and 20 seasons of `autoSeason`. Averages over seasons 4+. "Gap" = best roster's
`net()` over the average at season start. Real = data.json starting rosters 1990-2026.

| | real | old by hand | new by hand | old auto | new auto |
|---|---|---|---|---|---|
| best record, average | | 66.9 | 64.6 | 69.3 | 64.7 |
| seasons with a 70+ win team | 2 of 37 | 6 of 25 | 1 of 25 | 11 of 20 | 4 of 20 |
| best record ever | 73 | 75 | 73 | 76 | 72 |
| best point differential ever | about +12 at most | +19.7 | +13.5 | +18.3 | +12.5 |
| best roster gap (net) | 4.5-8.7 | not measured (review: 11-16) | 6.8 avg, max 9.7 | | 7.8 avg, max 9.7 |
| players 90+ | 13-16 (14.6) | 25 | 15.9 | 25.5 | 16.1 |
| 30th / 100th best | 85.9 / 77.9 | 88.7 / 80.3 | 86.7 / 79.7 | 88.8 / 80.5 | 86.5 / 79.5 |
| players 35+ rated 65+ | 10-42 (22.1) | 2.4 | 17.7 | 2.6 | 19.1 |
| top-30 average age | 26.3-29.9 (28.2) | 26.2 | 26.9 | 26.1 | 26.6 |
| free agents 85+ unsigned at season start | | 34.9 (up to 42) | 0 | 21.8 (up to 45) | 0 |
| AI signings 80+ for the minimum, a season | | 2.3 | 0 | 8.7 | 0 |
| AI players 80+ on ≤ $1.5M at season start | | 3.8 | 0.8 | 9.5 | 0.8 |
| average payroll / teams over the $80M cap | | 88.1 / 23.1 | 85.7 / 19.5 | 88.5 / 22.8 | 84.9 / 18.9 |
| over-the-cap signings used, per offseason | | – | 7.4 | – | 7.2 |

With R1 + R3 but before the roster cuts, the hold rule and the free-agent rebalance (first try), free agents 85+
unsigned at season start were still 31.7 on average (38-45 from 2038), as the build plan warned.

Development by age in the season just played (rostered after the offseason; real = data.json players in consecutive
seasons, all / rated 75+):

| | 19-22 | 23-25 | 26-28 | 29-31 | 32-34 | 35+ |
|---|---|---|---|---|---|---|
| real, all | +2.71 | +0.78 | −0.46 | −1.62 | −2.19 | −2.89 |
| real, rated 75+ | +1.71 | −0.48 | −1.71 | −2.90 | −3.23 | −4.21 |
| old game (NOTES Stage 15, t25) | +3.8 | +2.1 | −0.3 | −1.9 | −3.5 | −5.0 |
| new, by hand | +1.75 | +0.13 | −1.39 | −2.38 | −3.12 | −3.44 |
| new, auto | +1.72 | +0.20 | −1.32 | −2.26 | −3.11 | −3.64 |

The rank rebalance fixes the overall level, so only the slope from young to old is tunable; it is now close to the
real one (young to 35+: new 5.2, real 5.6, old 8.8). The real figures count only players who stayed in the league.

Famous players, 2016 league on auto-play (ovr by season start; real in brackets): old: LeBron 89, 86, retired 2018 at 34
(rated 86); Paul 80 (2018), 71, 64; Durant 79 by 2022. New: LeBron 93, 88, 87, 83, 82, 82, 78, 73 for 2017-24 (real
96, 96, 93, 94, 91, 94, 89, 92); Durant 97 → 87 by 2022, 86-87 in 2023-24; Paul 89-84 through 2022; Harden 91-88
through 2023; Curry 98-90 until a 1.5% retirement roll at 34 in 2022 (one run).

`node tests/test.mjs 2016 2` (new / old; real 2015-16, 2016-17): 2016 ppg 102.7 / 102.5 (102.7), FG% 45.2 / 45.1
(45.2), 3P% 34.2 / 34.3 (35.4), FT% 76.0 / 75.7, 3PM 8.7 / 8.9 (8.5), FTA 24.0 / 24.0, TOV 14.6 / 14.5, win SD 11.9 /
11.5, best 66 / 64; 2017 ppg 105.7 / 105.6 (105.6), 90+ players 14 / 19. Engine stats unchanged.

`node tests/mc.mjs 2024 1500` (margin per game vs default coaching, new / old): plain −0.6 / −0.2, threes −1.5 / −0.2,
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

## For part 2 (R7, F9, B1, B3, B4, P4, P5)

- R7/F9 names: `genPlayer` takes `FIRST[rnd] + " " + LAST[rnd]` (40 × 40) and a position from
  `["G","G","GF","F","FC","C"]`. With R1, roster fills almost never create players (0 fillers in 10 auto seasons from
  2016 and from 2024); duplicates come from generated draft classes after 2026 (`addClass`, 75 a year) and
  `fakePlayers`: a 2024 league had 2 duplicate names in 2027, 21 in 2031, 43 in 2034.
- B1: `makeSchedule` alternates home/away by `(r + i) % 2`.
- P4: the play-in is played inside `startPlayoffs` (`simGame(x, y, dayCtx(), true)`, day key 999, `gameEnd` kind
  "playin"); `simGame` takes a finished coached game from `COACH` when `COACH.h/a` match; `coachMatch(po)` only knows
  series.
- B4 (speed): `bestRoom()`/`aiWants` run `roster()` (a filter over all players) per team per free agent; cheap so far
  (a full 30-day FA is well under a second), but a roster map would help if B4 profiles FA.
- Calibration knobs added here: `AGE` (curve table, `sd`, `top`), `RET_AGE`, `CEIL`, `OCX`, `DROP`/`DROPF`. They are
  plain objects/arrays, so a test or harness can change them from `page.evaluate` (`AGE.top = …`, `CEIL.at = …`).
