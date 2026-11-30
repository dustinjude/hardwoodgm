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
