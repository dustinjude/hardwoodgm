## Stage 27: Hot nights (big single-game scoring)

Asked for by Dustin after playing the Stage 19-26 build: "More high scoring single player games. Sim 30 years and
highest points was like 62. In the past few years there's been several 70+ games." One change in `app.js`
(`HOT`, `hotNights(T)`, one call in `makeGame`), one test, no save-shape change.

- **Why the old engine could not do it.** In `makeGame` every shot picks its shooter by fixed weights (`w2`, `w3`,
  `wfd`) and makes with a fixed chance (`p2`, `p3` times the team's `lam`), so a player's points in a game are close to
  a sum of independent coin flips: the bulk was right (players at 25+ a game had a game-to-game spread of 7.9 points,
  about 0.29 of their average) but the tail fell off like a bell curve. Real big games fall off much more slowly: each
  extra 10 points is about 6 times rarer, because a scorer who gets going takes more shots, makes more, draws more fouls
  and stays on the floor.

- **What was built.** `hotNights(T)` runs once per game, right after each team's efficiency is solved (so it adds to a
  team's night instead of being averaged away), on every player of both rotations:
  - He is hot with chance `HOT.p * clamp(uf, .6, 1.6)` (`uf` is his look-for-his-own-shot tendency from `prof`).
  - Size `e = min(HOT.max, -HOT.mean * ln(1 - r))`: exponential, so most hot nights are small.
  - For that game: `w2 *= (1 + e)^use`, `w3 *= (1 + e)^use3`, `wfd *= (1 + e)^ft`, `p2` and `p3` `*= min(effMax, 1 + eff * e)`,
    `tgt` (minutes) `= max(tgt, min(minMax, tgt * (1 + min * e)))`. `x.hot = e` (0 when not hot) stays on the game's
    player object (`makeGame(...).T[i].pl[k].hot`); nothing shows it on screen and nothing is saved.
  - `HOT = { p: .09, mean: .35, max: 1.2, use: .8, use3: .3, ft: 1.3, eff: .18, effMax: 1.25, min: .12, minMax: 45 }`.
    `HOT.p = 0` switches it off and leaves every player exactly as `prof` made him.
  - Two `Math.random()` calls per rotation player per game, whether or not the game is watched or recorded, so the
    same-results rule for watched games (Stage 20, B4) holds.
  - It stacks with the "star" game plan (`pickStar`, x2.2): a hot star on a team that plays through him gives the
    most extreme games. Coached games: the user's lineup is his own; the computer side (and the user's on auto) follows
    the longer `tgt`.
  - Traps met while tuning: threes need a much smaller exponent than twos (`use3`), or shooters put up 30+ threes; the
    make bonus must stay small (`eff` .18), or 40-shot nights at 75% appear; `max` 2 gave a 105-point game.
  - Already there before this stage and left alone: under the "three" plan the best shooters reach 24 to 27 threes
    tried in a game a few times a season (the real record is 24).

- **Measured** (`HG.on("gameBox")` counting every regular-season line; auto-play; per season unless said):

  | | 40+ | 50+ | 60+ | 70+ | highest |
  |---|---|---|---|---|---|
  | real, 2022-23 and 2023-24 | about 170 to 200 | 22 to 25 | 4 to 8 | 2 each | 71, 73 |
  | real, other seasons since 2019 | about 110 to 140 | 15 to 20 | 2 to 5 | 0 | 60 to 62 |
  | before, from 2024 (20 seasons) | 111 | 8.1 | 0.45 | 0.05 | 70 once, else 65 |
  | now, from 2024, first 10 seasons of 6 leagues | 150 | 21.8 | 3.2 | 0.47 | 89 (50 minutes), then 86, 78, 76 |
  | now, two 30-season leagues from 2024 | 140 | 19.9 | 2.65 | 0.47 | 84 and 89; 12 and 16 games of 70+ |
  | now, from 1990 (15 seasons) | 76 | 11.1 | 0.8 | 0.07 | 70 |
  | now, from 1996 (18 seasons) | 39 | 3.8 | 0.28 | 0 | 65 |
  | before, from 1996 (12 seasons) | 15 | 0.3 | 0 | 0 | 53 |
  | now, from 2003 (15 seasons) | 57 | 7.3 | 0.4 | 0.07 | 70 |
  | now, from 2010 (18 seasons) | 50 | 5.6 | 0.78 | 0.06 | 71 |
  | before, from 2010 (12 seasons) | 25 | 0.8 | 0 | 0 | 59 |

  The real rows are from memory of those seasons, not from a data file: treat them as the size of the target, not as
  exact counts. Older eras stay below the 2020s on their own, through pace and threes.
  - Spread for players at 25+ a game: 7.98 before, 8.62 now (real stars: about 8 to 9.5). The number of such players
    (about 12) and league scoring (115.3) did not move; `G.cal` absorbs the little that hot nights add (under a point
    a team a game).
  - `tests/test.mjs 2016 2`: 102.7 and 105.6 points a game (before 102.6 and 105.7; real 102.7 and 105.6), FG% 45.2
    and 46.1 (44.7, 45.8), 3P% 34.1 and 35.1 (33.9, 35.0), FT% 75.9 and 75.7, leaders Curry 32.2 and 34.0 (30.4, 33.7),
    top-ten scorers' average 26.4 and 26.2 (26.5, 26.3). Win spread 12.0 and 13.4 in this run, 11.6 and 11.5 in a run
    at slightly smaller values (before 11.8, 11.8): one league's spread moves that much by itself.
  - `tests/mc.mjs 2024 1500` (points a game against the default plan), two runs on the new engine, then the old one:
    star -0.94 and -0.33 (before -0.38), threes -1.06 and -1.07 (-0.77), inside -0.31 and +0.24 (+0.11), press -0.45
    and +0.17 (+0.04), pack -0.88 and -0.36 (-0.51), fast +0.65 and +0.47 (+0.82), slow -0.32 and +0.06 (+0.05). The
    two new runs differ from each other by as much as either differs from the old one (1,500 games is good to about
    half a point, and "timeouts" and "ironman" swing by a point between runs), so no tactic visibly moved.
  - News: "X scores N for the Y" is written at 50+, so a 2020s season now has about 22 such lines instead of 8.

- **Tests:** `tests/engine-hot.mjs` (added, last in `run-all`): the arithmetic and every cap of a forced hot night, a
  player who is not hot untouched, the chance scaled by `uf`, every player of a real game marked, `HOT.p = 0` equal to
  the profile, and three auto-played seasons from 2024 with 40 to 120 games of 50+, 3 to 30 of 60+, at most 8 of 70+,
  330 to 640 of 40+, no game over 105, no player over 62 shots or 38 threes tried, league scoring within 2.5 of the
  era's. It fails on the engine before (no `hotNights`; and that engine has about 14 games of 50+ in those seasons).

- **Left open:** nothing tells the player that someone is hot during a watched or coached game (a play-by-play line or
  a mark in the coach box would be the place). A 100-point game is not impossible, only very unlikely (none in about
  190 measured seasons at the final values; the highest was 89).

## Stage 27b: the other single-game habits (same day, after hot nights went live)

Dustin: "Any other stat logic that's fast to fix too while we're at it." A count of single-game feats over 16 modern
seasons against real seasons of the 2020s showed four things clearly off and cheap to fix. All four only move numbers
between players or between kinds of shot; team and league totals stay where the era puts them.

- **Passing and rebounding swing from night to night** (`HOT.ast` .4, `HOT.reb` .2, in `hotNights`): every player's
  `wa` is multiplied by `exp(ast * z - ast^2 / 2)` and his `wo` and `wd` by one such factor with `reb` (z a standard
  normal draw; the factor averages 1). Before, a 9-assist passer's games spread by about 2.9 assists; real ones by
  about 4. 0 switches a swing off.
- **Foul trouble** (`CARE.f4` .6, `CARE.f5` .3, `fouler()` in `makeGame`): the defender charged with a foul is picked by
  `wf` times .6 when he has 4 fouls and .3 when he has 5. All four places a defender is charged use it (called foul,
  shooting foul, and-one, fouling on purpose).
- **Three-point volume** (`CARE.t3at` 11, `t3k` .15, `t3max` .8): when the shooter picked for a three has already
  tried 11 or more, he is passed over for another shooter with chance `min(.8, .15 * (tried - 10))`. This replaces
  nothing in Stage 27; `HOT.use3` stays.
- **The last minute** (`CARE.late3` .85, `late2` .35): in the last minute of regulation or of an overtime, a team down
  exactly 3 takes at least 85% of its shots as threes, and a team down 1 or 2 takes its threes .35 times as often.
  A tighter last minute for both teams (efficiency x .85 or .75 when within 3) was tried and did nothing for overtime;
  it is not in the code.
- **Steals are shared a little more evenly** (`SPREAD.stl` 1.1 -> .9, the power in `prof`'s `ws`; `SPREAD.blk` stays
  1.35): the top ten in steals averaged 2.3 to 2.4 a game against about 1.95 in real 2015-16, and 8-steal games came
  four times too often. A lower power for blocks (1.2) was tried: it cut 6-block games below the real rate, so blocks
  are as they were.
- `HOT.p` .09 -> .1 and `HOT.mean` .35 -> .36: the three-point limit takes a few big nights away from pure shooters;
  this puts the Stage 27 rates back.

- **Measured**, per season, 16 to 20 auto-played seasons from 2024 (two leagues), before and after; the real column is
  from memory of 2022-24 seasons and is the size of the target, not a count:

  | | before | now | real |
  |---|---|---|---|
  | overtime games | 36 (2.9%) | 51 (4.2%) | about 75 (6%) |
  | triple-doubles | 47 to 59 | about 80 | about 120 |
  | 20-rebound games | 30 | 53 | about 50 to 70 |
  | 25-rebound games | 1.6 | 5 | about 3 to 5 |
  | 15-assist games | 15 to 20 | 39 | about 80 |
  | 20-assist games | 0 to 0.5 | 1 | about 5 |
  | 6-steal games | 43 | 37 | about 25 to 30 |
  | 8-steal games | 3.9 | 2.2 | about 1 |
  | 6-block games | 30 | 31 | about 40 |
  | 8-three games | 124 to 152 | 93 | about 80 to 100 |
  | 10-three games | 24 to 32 | 8.5 | about 12 to 15 |
  | 12-three games | 4.4 to 6.3 | 0.35 | 1 or 2 |
  | most threes tried in a game | 31 to 32 | 22 | 24 (the record) |
  | players fouled out | 930 | 381 | about 300 to 350 |

  Six seasons from 1996: triple-doubles 19 -> 25, foul-outs 1,038 -> 451, overtime 34 -> 50, 8-steal games 8.8 -> 6.
  Six from 2010: overtime 53, foul-outs 385, 15-assist games 35.
  - Big scoring games with everything in (60 seasons, 6 leagues from 2024): 40+ 148, 50+ 19.7, 60+ 2.67, 70+ 0.40 a
    season; highest 81, 80, 77, 77.
  - `tests/test.mjs 2016 2`: 102.8 and 105.5 points a game, FG% 45.1 and 45.7, 3P% 34.4 and 34.9, team steals 8.3 and
    8.4, blocks 5.4 and 5.1, fouls 21.3 and 21.2 (all as before); the top ten in steals 2.2 (before 2.3 to 2.4), in
    assists 8.7 and 8.4, in rebounds 12.5.
  - `tests/mc.mjs 2024 1500` (points a game against the default plan): threes -0.80, inside -0.15, star -0.24, press
    -0.06, pack -0.36, fast +0.65, slow -0.04; all inside the spread of the Stage 27 runs above.
- **Still off, and not quick:** overtime is two thirds of the real rate; triple-doubles and 15-assist games are still
  short because the best passers average about 9 assists here against 10 to 11 in real life; games with 20 free throws
  tried (8 a season against perhaps 40); the leaders' minutes (the top ten average 38.6 against about 37).
- **Tests:** `tests/engine-hot.mjs` also checks the swings (average 1, the two spreads, one factor for both boards),
  that everything off equals the profile, and over its three seasons: 125 to 260 overtime games, 600 to 1,700 players
  fouled out, at most 10 games of 12 threes, 80 to 330 games of 15 assists, 115 to 330 of 20 rebounds, nobody over 27
  threes tried.

