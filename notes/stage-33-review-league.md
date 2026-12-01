## Stage 33b: a league that moves (the review's Group B: retirement, trades, assists, stars, trends, overtime)

A fresh-eyes review of the live game (ten auto-played seasons from 2026 as the Lakers, every screen at 390 px) found
six things about the league itself. Dustin: "yes do all of it". This file is the engine and bookkeeping half (branch
`fx/league`, cut from the tag `fx-base` = `de312e7`); the screens half is `notes/stage-33-review-screens.md`. Code is in
`app.js` unless a file is named. Every number was measured before and after with one harness (see Measured).

Knobs added, all plain objects so a harness can change them: `POOL`, `PASS`, `SKC`, `GEN`, `MKT`, `ERA`, and
`CARE.close` / `CARE.closeN`. New functions: `poolKeep`, `retiredOnly`, `skillCurve`, `genShape`, `mktState`, `mktFree`,
`mktNote`, `mktGroup`, `aiSwapOnce`, `aiSwapTry`, `aiMarket`, `aiMarketDay`, `eraFree`, `eraNow`, `eraStep`; in
`archive.js` `AR_why`, `AR_unret`. No new events, slots, pages or Claude kinds; nothing a Claude button sends changed.

### B1. Unsigned is not retired

- **Found.** `retireChance` returned 1 for any free agent rated under 60, at any age, so after a first season from
  2026 the league wrote down 112 retirements, 87 of them players under 32 (Yang Hansen at 21, Cam Whitmore at 22,
  James Wiseman at 25): the 166 real players who start 2025-26 without a team. They showed as "Retired" on their
  pages, in League > Transactions and in the season's retirement list.
- **Now.** `retireChance`: `if (fa && a < POOL.age) return 0` comes first (`POOL.age` 32, a = season minus birth year
  after the Finals). A young unsigned player stays a free agent through the draft, re-signing and free agency. At the
  next season's start `poolKeep()` chooses who stays in the pool: the `POOL.n` (60) best by overall, as before, and
  after them up to `POOL.young` (30) more who are under 32, best first by `ovr + .5 x (pot - ovr)` for those 25 or
  younger (ties by id). Everyone else is deleted through the `drop` event as before, which the archive writes down as
  "Left the league: nobody signed him" (transaction kind 9, why 2). `POOL = { n: 60, young: 30, age: 32 }`.
  So the word Retired is for real retirements: 34 and older by the age table, or 32-33 and rated under 60 with no team.
- **Coming back.** The 30 extra places are the comeback: `fillTeams` fills a short roster with free agents asking the
  minimum before it invents a filler, and they can be signed in free agency like anyone. A player dropped from the pool
  is gone for good (the save does not keep him); only his archive entry stays.
- **Leagues already under way** (nothing stored is rewritten except the two lists inside the save):
  - `archive.js` `AR_why(e)`: an index entry that says retired (why 1) for a player younger than `AR_YOUNG` (32) when
    he left reads as why 2. It can be told apart for certain: before this stage nobody under 34 could retire any
    other way. `AR_obj` uses it, so the player's page ("Out of the league since 2026", no "retired at 21"), All
    players and every other reader agree. Entries with no birth year (some rebuilt from box scores) stay as they are.
  - `AR_unret(rec)`: the first time a stored season record (`ar-s`) or transaction list (`ar-t`) is read after the
    index of players is in memory, its `ret` list loses those players and their kind-7 rows (tid -1) become kind 9,
    in memory only (`rec.unret = 1`). `ARCH.season` and `ARCH.moves` go through it; while the index is still being
    read they answer the record as stored and the screen is drawn again when it arrives.
  - A `MIGRATIONS` step (archive.js) fixes the two lists still in the save, `G.ar.x` (why 1 to 2) and `G.ar.tx`
    (kind 7 to 9 for the same players). Idempotent.
  - `retiredOnly(rows)` (app.js) drops such rows (`tid -1`, age under 32) from a season snapshot's `retired` list;
    history.js uses it for Season in review's "Retiring" section and its "And N other players retired" count.
  - Not corrected: KEEP kind `gone` (history.js, "Retired in 2025-26" next to a real-life row on the old player
    sheet) and the yearbook facts already kept for a past season.
- **Save.** No new field. The pool can hold 90 free agents instead of 60 (about 5 KB more in a 600 KB save).
- **Measured** (season 1 from 2026): retired 112 (87 under 32) -> 25 (0); left unsigned 54 -> 111; free agents at the
  next opening day 60 -> 90. Later seasons: 12 retirements a season, none under 32 (before: 7 a season under 32 in
  seasons 2-3).
- **Test** `fx-league-unsigned`: a new 2025-26 league over two seasons, and a save made by the version before
  (rebuilt from git at `de312e7`, served on PORT+4) in the draft after its first season: 87 young "retired" players
  corrected on load, the player's page, League > Transactions (Retirements, and Releases and contracts ended), plays on.

### B3. Assists go to the creators

- **Found.** On a made shot the passer is one of the other four on the floor, weighted by `wa` = (assists per 36
  minutes from his passing rating) to the power 1.4. The league's assist leader averaged 8.0 to 9.8 and one to four
  players reached 8 a game (real: 11 to 12, about seven). Ratings were right (Jokic 88 = 10 per 36); the model shared
  the ball too evenly, and every team ends near the same 26 assists whoever passes.
- **Now.** `PASS = { pow: 1.8 }`, used in `prof()`. How many made shots are assisted (74% of threes, 57% of twos) is
  untouched, so team assists, scoring and everything else are as they were. Tried: 1.7 (leader 10.2, 6.7 at 8+,
  triple-doubles 103), 1.8 (10.8, 8, 132), 2.2 (12, 13, 165; too many at 8+).
- **Measured** (2026, first three seasons): leader 9.3 -> 10.8; players at 8+ 3.4 -> 8.0, at 10+ 0.1 -> 1.5; 15-assist
  games 36 -> 65 (real about 80), 20-assist games 1.7 -> 4 (about 5); triple-doubles 89 -> 132 (about 120 to 140);
  team assists 26.2 -> 26.2. From 1996: leader 9.5 -> 10.6, at 8+ 5.3 -> 8.5 (real 1995-96: Stockton 11.2, about 7).
  `tests/test.mjs 2016 2`: top ten in assists 9.5 and 9.3 (before 8.7 and 8.4; real about 8.9).
- **Test** `fx-league-assists`: the weight, 400 games between two teams at 1.4 and 1.8 (team assists and points equal,
  the lead passer up), two seasons (leader 10 to 13, 10 to 26 player-seasons at 8+, team assists 25.2 to 27.2).

### B4. A league keeps its stars

- **Found.** Over ten seasons triple-doubles fell from about 100 to about 40, scorers at 25+ from 13 to 7, big games
  from 180 to 130. The cause was development, not the draft-class generator:
  - `develop()` scaled a player's skills in proportion to his overall (`25 + (x - 25) x k`). Real players' skills
    are steeper than that at the top: among real rostered players of 2015-2026, scoring averages 56.6 at 65-69
    overall, 62.7 at 75-79, 75.1 at 85-89, 93.1 at 95+ (plays used 52.9 / 57.5 / 70.6 / 87.4; stamina, which sets
    minutes, 60.1 / 77.7 / 88.5 / 91.5), and the spread around the average widens (scoring +-5.8 at 65-69, +-9.2 at
    90-94). So a role player who became a 95 kept a role player's game.
  - Measured on the old code: the thirty best players by overall went from scoring 84.5 / plays used 78.7 / getting
    to the line 64.8 / passing 61.6 / stamina 88.7 at the start to 77.2 / 70.9 / 52.1 / 53.5 / 79.4 ten seasons
    later; the best player in the league (98) scored 20.2 a game. The league-wide spread of each skill was held
    (`G.dist`), but the link between being good and scoring was lost (correlation of overall and scoring .68 -> .46).
    It happened to real players too (three seasons in, before any invented player was in the top thirty: scoring -4.6).
  - The old invented prospects were not less extreme than real ones, only different: their best (70+) passed far
    better on average (54 against 45 for real prospects), and too few were players a team plays through (4% against 14%).
- **Now, development.** `SKC = { on: true, k: [0, 1, 2, 3, 5, 11, 12, 15, 16], w: 3, bins: [...] }`: scoring,
  three-point volume, passing, rebounding, stamina, both boards, getting to the line, plays used. `skillCurve()` gives,
  per skill, `at(k, overall)` and `sd(k, overall)`: the average and spread among real rostered players in nine bands of
  overall (40-54, 55-64, 65-69, ... 95-99), from data.json's seasons within `SKC.w` (3) of the league's first (1990
  to 2026; an invented league uses 2023-2026), straight lines between the bands' average overalls, the top one carried
  on above 97; bands with fewer than 8 players are left out; `sd` is at least 2. Cached per start season; nothing is
  stored in the save. In `develop()`, for those skills:
  `new = at(o1) + (old - at(o0)) x clamp(sd(o1) / sd(o0), .7, 1.5)`, rounded, 25 to 99 (o0, o1 = overall before and
  after the year, after the rank rebalance). A player keeps his own standing on the real curve: a scorer 4 above it
  at 76 is 3 above it at 95 (94.8; in proportion he would be about 85). Stamina's own yearly drift is smaller now
  (to 23: 0..1, 32+: -2..0, else -1..1; was 0..3, -4..-1, -1..1), since the curve carries most of it. Three-point
  volume keeps its +1 chance under 27. Other skills are as before. `G.dist` then holds each skill's league-wide
  spread, as before. `SKC.on = false` is the old rule.
- **Now, prospects.** `GEN = { like: true, span: 10, n: 6 }`. In `addClass`, an invented prospect (`genPlayer`: name,
  age, height, position, overall, potential as before) gets `genShape(p)`: one real prospect drawn from `estPool()`
  (real class rows with their own skills; each now carries its class year `y`) of the same position group (`posKey`),
  from the ten classes up to `clamp(G.season, 2014, 2025)`, among the 6 nearest in overall (with a 0..2 jitter). His 17
  skills become that player's, moved for the difference in overall (the `SKC.k` skills along the curve as above, rim
  share and the two tendencies not at all, the rest half a point a point) plus +-3 of noise. `GEN.like = false` gives
  the old prospects. Fillers for short rosters are still built from the formula; an invented league's first rosters
  take real shapes too since the re-check (`GEN.first`, see Re-check).
- **Save.** Nothing new. Existing leagues: players already there keep the skills they have (a star with a role
  player's game stays that way until he ages out); everyone develops by the new rule from the next offseason.
- **Measured** (2026): the thirty best after ten seasons score 82.6 / plays used 77.2 / line 63.0 / passing 60.9 /
  stamina 86.6 (start 84.5 / 78.7 / 64.8 / 61.6 / 88.7), correlation of overall and scoring .71. With trends and the
  market off (3 runs): triple-doubles 133 in seasons 1-2 and 148 in seasons 9-10 (before 96 and 41), scorers at 25+
  12.3 and 10.4 (12.5 and 7.3), big games 190 and 224 (164 and 105), 50-point games 19 and 22 (20 and 14). The scoring
  leader stays near 31 (33.2 in season 1, 29.9 to 31.5 after; before the same). From 1996 (real classes all the way):
  scorers at 25+ 3.0 -> 2.2 by seasons 9-10 (before 3.0 -> 0.5; real early 2000s: 5 to 8), triple-doubles 27 -> 40.
- **Test** `fx-league-stars`: the curve (and that nothing lands in the save), one player along it, eight invented
  classes against the real prospects (averages; passing big men, rebounding guards, players a team plays through),
  eight seasons (the thirty best, triple-doubles and big games in the last two seasons against the first two, scorers
  at 25+), both knobs off.

### B2. A trade market between computer teams

- **Found.** Computer teams traded with each other 1.4 times a season from 2026 (0 to 4) and 2.2 from 1996, all of
  one kind (`aiTrade`: a contender takes a veteran from a rebuilder for young players and a first-round pick).
- **Now.** The old tries are exactly as they were (30% once a week before the deadline, office.js's 30% a day in
  deadline week, three 50% tries before opening day). New: a market of swaps. `aiMarket(n, noFill)` makes about `n`
  tries (the fraction is a chance of one more); a try is up to three goes at `aiSwapOnce(st)`, which draws one
  computer team and tries every other in random order (`aiSwapTry`) until a swap fits.
  - Positions are three groups (`mktGroup`, from `posKey`: PG and SG; SF; PF and C) with 2, 1 and 2 starters (`MKT.slots`).
  - A team can spare a starter or first reserve of a group, rated `MKT.spare` (66) or more and never one of its two
    best players, when the group's last starter without him is within `MKT.deep` (6) of him.
  - Team A must need the player it gets: he would start, `MKT.gap` (2) or more above A's last starter in his group.
    Team B takes back a player who would at least be its first reserve in his group.
  - The two are within `MKT.even` (3) points of overall, and the team that stands higher (`teamDirs` rank) never gets
    the better of the two by more than `MKT.up` (1).
  - Of the pairs that fit, the four most evenly valued (`asset`) are tried. Each side must get at least `MKT.min`
    (.9) of what it gives, by its own valuation (`assetFor`, `pickFor`: a rebuilder pays more for youth and picks, a
    contender for veterans). The side that comes out ahead settles the difference: when it is more than 2.5, one
    reserve of 25 or younger from outside its top eight, or else a first-round pick of the next two drafts, worth .8
    to 1.5 times the difference (+1); then up to two second-round picks.
  - The trade screen's cap rule (`tradePay`, 125% + $0.1M over the cap, exact in a hard-cap league) and roster rule
    (`rosterOver`). In the season `fillRosters(false)` follows an uneven deal; on draft night it does not (`noFill`).
  - Limits (`mktState()` counts the season's deals from `G.ar.tx`, so nothing new is saved): a team makes at most
    `MKT.max` (4) deals from opening day to the next; a player is traded once in that time (`mktFree`); a player rated
    `MKT.starAt` (90) or more moves only on a `MKT.star` (12%) chance, and since the re-check so does a player of
    `MKT.hopeAge` (23) or younger with a potential of `MKT.hope` (88) or more; nobody whose contract has just run out,
    and since the re-check nobody who signed or re-signed in that summer; no rookie in the summer he was drafted
    (`p.fresh`); never the user's team. The old buyer and seller deals are outside these limits (a team can end a
    season with five or six deals).
  - When: `aiMarketDay()` each regular-season day before `DL()`: `MKT.day` = .1 tries a day until three weeks before
    the deadline, .45 until one week before, 1.5 in deadline week, 2.6 on its last two days; `MKT.draft` (10) tries at
    the end of `endDraft` (draft night, after computer teams have decided their own expiring contracts); `MKT.summer`
    (6) in `startSeason` after the old tries. (Until the re-check: .08, .35, 1.2, 2.4, 7 and 5. A "week" here is seven
    game days of the 82 in a schedule, about a twelfth of the season.) A try succeeds about half the time.
  - News as for the old deals: "Trade: the Pelicans get A from the Thunder for B, 2027 2nd-round pick." The `trade`
    event is the same shape, so the archive, League > Transactions and Team > Moves show them with no change.
  - `MKT.on = false` switches the market off.
- **Why swaps only.** A first version let the market also make buyer and seller deals (wider: buyers from the upper
  middle too, any of a seller's four best veterans). Measured from 1996 over seasons 4 to 10, the spread of wins went
  from about 12.1 with no market to 13.9 with nothing but such deals (4 runs) and about 12.8 with 15-30% of them, and
  the worst team's wins from 16 to 13. Swaps of players within three points of each other do not have that effect.
- **Measured.** Trades between computer teams a season: 2026 1.4 (0 to 4) -> 21.4 (14 to 30); 1996 2.2 -> 21.0 (14 to
  30). Of the in-season ones, 82% (2026) and 76% (1996) come in the last 21 days before the deadline (before 62%);
  about 14 before the deadline and 7 around the draft and in the summer. Players rated 90+ traded: 0 in 120 seasons
  (before 2 in 140). Standings, 70-win teams and champions: see the table; from 2026 no change; from 1996 the spread
  reads half a win wider with the market (12.3 without it in 12 runs of the new code, 12.8 with it in 12), which is
  about 1.5 times the noise of such a comparison, and 70-win seasons are as often as before (17% -> 14% in seasons 4-10).
  One try costs 0.3 ms; a season auto-plays as fast as before (see Speed).
- **Tests.** `fx-league-market` (200 tries on one day: fair to both sides, within three points, cap and roster rules,
  nobody's two best, once a player, four a team, never the user's team; two seasons: 12 to 40 trades, most in the last
  three weeks, none after the deadline, several in the summer, few stars, no rookie; the cost; the old market with
  `MKT.on` off). Changed, keeping what each protects: `office-teams` stops listening for "contender to rebuilder"
  after its 40 `aiTrade()` calls (the days after bring swaps too); `fix-office-roster` offers a team's later pick
  when its next second-round pick has been traded; `rec-data-old` expects more than 45 players gone (was 60).

### B5. League trends after real history

- **Found.** After 2025-26 every season played to the same targets: 115.5 to 115.9 points, pace 100.4 to 100.6, 37.6 to
  38.7 threes tried, every season for ten years (the thermostat `G.cal` holds scoring to `lg()[0]`).
- **Now.** `G.era = { p, t, e, mp, mt, me, s }`: three levels (pace, threes for that pace, scoring per possession) as
  fractions added to the real level, their trends, and the season they are for. `eraStep()` runs in `startSeason`
  right after `G.season++`, only for a free season (`eraFree`: after 2026, or after an invented league's first season)
  and only with the setting on: for each level `trend = ERA.keep x trend + gauss x sd`, then
  `level = clamp(level x (1 - ERA.back) + trend, -max, max)` (the trend is zeroed at a limit).
  `ERA = { pace: [.005, .08], three: [.012, .18], eff: [.003, .03], keep: .6, back: .06 }` ([sd, max]).
  `eraNow()` = `G.era` when the setting is on and the season is free. It enters in two places: `lg()` returns
  `[ppg x (1 + p) x (1 + e), threes x (1 + p) x (1 + t), ...]` and `eraOf().pace` is `x (1 + p)`; so the thermostat's
  target, the made-threes target and the pace all move together and nothing else in the engine changes.
  After ten seasons, on average (3,000 decades): pace 2.2% from the real level, threes 5.1%, scoring per possession
  1.2%; one league in ten is beyond 4.5%, 10.7% and 2.5%.
- **Setting.** `SDEF.drift = 1`; Office > Settings > League settings > Season: **League trends**, "Change slowly" /
  "Stay the same", with: "After the last real season (2025-26), how fast teams play, how many threes they take and how
  well they score change a little every year, a few percent over ten years, so your league gets eras of its own
  (League, Averages shows them). Stay the same plays every such season like 2025-26. Seasons that follow real history
  are never changed." (an invented league: "From this league's second season on ... like the first"). Off: the targets
  are the real ones again at once and the trend waits where it is. "Back to the standard rules" turns it on.
- **Save.** `G.era` is new and optional: a save without it plays at the real level until its next free season
  starts. A `MIGRATIONS` step deletes a damaged one (not six finite numbers within the limits). No other change.
- **Measured.** Ten seasons from 2026 (4 runs): points 112.0 to 117.4 (before 115.5 to 115.9), pace 98.9 to 104.7
  (100.4 to 100.6), threes tried 36.3 to 43.2 (37.6 to 38.7). One run season by season (points / pace / threes): 115.6
  / 100.6 / 38.4, 116.0 / 101.1 / 37.1, 115.8 / 101.6 / 37.5, 115.0 / 101.5 / 36.3, 114.0 / 100.7 / 36.4, 113.0 /
  100.0 / 36.6, 112.9 / 100.1 / 36.7, 112.0 / 99.6 / 37.4, 112.4 / 99.3 / 37.2, 112.3 / 98.9 / 36.7. A 1996 league is
  untouched through 2005 (same targets as before, no `G.era`). Counts follow the pace: a league 3% slower has about a
  fifth fewer triple-doubles, one 3% faster about a fifth more.
- **Test** `fx-league-trends`: real history untouched (1996 to 1998, and 2025-26), the first free season, 600 decades
  inside the limits and "a few percent", a league set 6% faster with 12% more threes plays that way, the setting on
  the page (390 px, 44 px taps) and its effect, a damaged `G.era`, a save from the published v21 in the summer of 2026.

### B6. Overtime

- **Found.** 3.9 to 4.4% of games went to overtime (real about 6%).
- **Now.** `CARE.close` .24, `CARE.closeN` 4: in the last two minutes of regulation or of an overtime
  (`slice >= 46 && lateLeft() <= 2`), the team with the ball scores `x (1 + close)` when it is behind by 1 to 4 and
  `x (1 - close)` when ahead by 1 to 4 (on `lam`, with the existing rubber band). No extra random numbers.
  0 switches it off. Tried: .15 (5.0%), .3 (6.1 to 6.6% in a first season, 6.3 to 7.6% in later, closer seasons),
  .28, .25; `engine-hot` allows at most 260 overtime games in three seasons (7.0%).
- **Measured.** First season from 2026: 5.6% (9,840 games; 3.8% switched off), a second overtime in 0.7%, games
  decided by three or fewer 20.2% (16.9%), home wins and scoring unchanged. Ten seasons: 6.1% from 2026, 6.0% from
  1996 (before 4.3% and 4.4%). Three auto-played seasons from 2024: 218 overtime games on average (202 to 229).
- **Test** `fx-league-overtime`: eight seasons on, six off.

### Measured: ten seasons, before and after

Harness: a new league (Lakers from 2026, Bulls from 1996), ten seasons with `autoSeason()`, counting every
regular-season box line through `gameBox`, every `trade` and `drop`, and the league at `seasonEnd`. Before = `de312e7`
(3 runs from 2026; 11 from 1996). After = the final code (4 runs from 2026; 8 from 1996). Averages a season.

| from 2026 | before: season 1 | seasons 2-3 | 4-7 | 8-10 | after: season 1 | seasons 2-3 | 4-7 | 8-10 |
|---|---|---|---|---|---|---|---|---|
| trades between computer teams | 2.3 | 1.0 | 1.8 | 1.0 | 27.0 | 22.4 | 21.6 | 18.7 |
| assist leader / players at 8+ | 9.5 / 3.0 | 9.1 / 3.7 | 9.0 / 2.5 | 8.7 / 1.4 | 10.8 / 8.5 | 10.5 / 9.3 | 10.5 / 10.0 | 10.8 / 10.7 |
| triple-doubles | 85 | 92 | 66 | 41 | 118 | 139 | 133 | 123 |
| scorers at 25+ | 15.0 | 10.8 | 9.1 | 7.3 | 14.5 | 11.0 | 10.6 | 11.3 |
| 50-point games / big games | 25 / 152 | 19 / 164 | 16 / 139 | 14 / 105 | 21 / 184 | 20 / 215 | 19 / 222 | 22 / 213 |
| overtime | 4.2% | 4.0% | 4.3% | 4.3% | 5.0% | 6.0% | 6.3% | 6.2% |
| spread of wins / best / worst | 14.3 / 63 / 13 | 12.5 / 66 / 16 | 11.8 / 65 / 18 | 10.9 / 65 / 19 | 14.8 / 66 / 10 | 12.2 / 65 / 16 | 11.0 / 63 / 19 | 11.3 / 65 / 19 |
| points / pace / threes tried | 115.7 / 100.5 / 37.9 | 115.6 / 100.5 / 38.1 | 115.7 / 100.5 / 38.1 | 115.6 / 100.5 / 38.0 | 115.6 / 100.6 / 38.2 | 115.3 / 100.6 / 37.7 | 114.7 / 101.0 / 38.2 | 115.4 / 101.4 / 39.2 |
| retired (under 32) / left unsigned | 112 (87) / 54 | 19 (7) / 43 | 12 (0) / 50 | 13 (0) / 48 | 25 (0) / 111 | 11 (0) / 51 | 9 (0) / 52 | 11 (0) / 51 |

| over all ten seasons | 2026 before | 2026 after | 1996 before | 1996 after |
|---|---|---|---|---|
| trades a season (fewest to most) | 1.4 (0-4) | 21.4 (14-30) | 2.2 (0-6) | 21.0 (14-30) |
| assist leader / at 8+ | 9.0 / 2.5 | 10.6 / 9.9 | 9.0 / 2.5 | 10.1 / 6.5 |
| triple-doubles / scorers at 25+ / big games | 66 / 9.5 / 135 | 130 / 11.3 / 214 | 21 / 1.9 / 60 | 29 / 2.3 / 85 |
| overtime | 4.3% | 6.1% | 4.4% | 6.0% |
| 70-win seasons (seasons 4-10) | 3 of 30 (3 of 21) | 5 of 40 (4 of 28) | 22 of 110 (13 of 77) | 15 of 80 (8 of 56) |
| spread of wins / average best / worst | 11.9 / 64.8 / 17.5 | 11.7 / 64.1 / 17.7 | 12.4 / 66.0 / 15.7 | 12.9 / 66.0 / 15.0 |
| best and worst record seen | 74, 11 | 76, 8 | 75, 3 | 73, 6 |
| different champions in ten seasons, each run | 7, 9, 8 | 5, 9, 8, 5 | 5 to 9 (7.2) | 5 to 10 (7.6) |
| points (range of seasons) | 115.5-115.9 | 112.0-117.4 | 91.6-99.7 | 91.5-99.7 |
| pace (range) | 100.4-100.6 | 98.9-104.7 | 90.3-95.0 | 90.6-95.1 |

- A league's own swing is large: one run's spread of wins over seasons 4-10 ranges from 10.5 to 14.4 with the same
  code, and its 70-win seasons from 0 to 4. Comparisons of two batches of 4 runs are good to about half a win of
  spread; that is why the 1996 "before" has 11 runs.
- Triple-doubles depend on one or two players a league happens to have (single runs end between 82 and 197 a
  season) and on the pace the league drifts to.
- **Speed.** Chrome on Linux, one process at a time, seconds per auto-played season (seasons 2 to 8 of a 2026
  league), the old and new code taking turns three times: old 0.681, 0.716, 0.611 (0.669); new 0.703, 0.664, 0.646
  (0.671). No measurable change (the limit was +10%). The `sec` figures of the long batches were taken with other jobs
  running and are not comparable.
- `tests/test.mjs 2016 2`: 102.7 and 105.7 points (real 102.7 and 105.6), FG% 44.8 and 45.5, 3P% 34.0 and 34.7, FT%
  76.0 and 75.8, 15 and 16 players at 90+, leaders Curry 31.5 and 34.6; top ten in points 26.7 and 28.3 (before 26.4
  and 26.2: in the second season the stars keep their scoring now), in assists 9.5 and 9.3 (8.7, 8.4), in rebounds
  12.7 and 12.4. `tests/test.mjs 2026 2`: 115.7 and 115.4 points, FG% 47.4 and 47.2, 3P% 35.9 and 35.7, top ten in
  assists 8.8 and 9.2, leaders Gilgeous-Alexander 31.9, then Mitchell 32.8.
- `tests/mc.mjs 2024 1500` (points a game against the default plan): plain -0.62, threes -1.18, inside +0.45, star
  -0.19, press -0.15, pack -0.65, slow +0.24, fast +0.95, ironman -0.84, hack -20.88, lateFoul -0.76, timeouts +0.54;
  default coaching +2.34, plain sim +3.25. Every figure is inside the spread of the Stage 20 and Stage 27 runs (1,500
  games is good to about half a point): no tactic visibly moved.

### Tests

- Added, at the end of `tests/run-all.mjs` (162 now): `fx-league-unsigned`, `fx-league-assists`, `fx-league-stars`,
  `fx-league-market`, `fx-league-trends`, `fx-league-overtime`. Each fails on `de312e7`.
- Changed (see B2): `office-teams`, `fix-office-roster`, `rec-data-old`.
- `fx-league-unsigned` serves the version before on PORT+4 (the other tests that serve something use +5, +7, +20,
  +21); `fx-league-trends` needs the published v21 on PORT+21 (the runner serves it; alone it says so and skips that part).
- Known flake, there before: `fix-office-roster` "your roster is over 15 after your first pick" (the user's team can
  enter the draft with 14 after a retirement): 1 run in 6 on the old code, 2 in 17 on the new; its fantasy-draft trade
  check failed once in those 17.

- Last runs on the final code: full regression `JOBS=2 RETRY=1`, 162 of 162 (18.6 minutes with other jobs on the
  machine; `pg-stats-players` passed on its second try: "best games of 2016-17" waits at most four seconds for a
  season's box scores, and six runs of it alone afterwards all passed); then `ONLY=mig,t26,t27`, all three.

### Left open

- A player dropped from the free-agent pool cannot come back; only the 30 extra places bring young players back.
- Existing leagues keep the stars they have (a 98 who scores 20 stays so); nothing reshapes players on load.
- The fillers for short rosters are still built by formula (an invented league's first rosters: done in the re-check).
- From 1996 the spread of wins reads half a win wider with the market (12.3 -> 12.8, not certain); 70-win teams are not
  more frequent. The old known gap stays: 70-win teams in about 9% of seasons from 2024-2026 starts against 5% in real
  life, and far more from 1996 (the 72-win Bulls' roster: 20% of seasons, before and after).
- Triple-doubles from 2026 run a little above the first season's level in seasons 2 to 7 (about 135 against 120):
  real prospects' shapes include more all-round players than the 2025-26 rosters have at the top.
- Trends: no news line says the league is getting faster or slower; League > Averages is where it shows. The
  thermostat still fixes scoring to the target within a season.
- Overtime is 6% of games, but a second overtime (0.7 to 1.0%) was not checked against real seasons.
- Free-throw percentage still slides from 78 to about 76 over ten seasons (as before this stage).

### Re-check (an independent pass over the finished branch)

Done with scripts of its own (kept outside the repository): a harness on `HG.on("gameBox" / "trade" / "drop" /
"seasonEnd")`, 20 seasons from 2026, from 1996 and in an invented league, four runs each on this branch and on the tag
`fx-base`; then ten-season batches with one change switched off at a time (10 to 20 runs each); saves made by the
tag's code and opened by this code on the same address, so the archive in IndexedDB comes along as on the phone.

**Confirmed as built** (numbers of this pass; "before" is the tag's code, same script):

| a season, from 2026 over 20 seasons | before | now |
|---|---|---|
| retired / of them under 32, first season | 113 / 87 | 25 / 0 |
| free agents at opening day | 60 | 90 |
| assist leader / players at 8+ / at 10+ | 8.9 / 2.7 / 0.05 | 10.5 / 9.6 / 1.3 |
| triple-doubles, seasons 1, 2-3, 4-7, 8-10, 11-15, 16-20 | 94, 100, 63, 45, 41, 43 | 118, 141, 148, 112, 104, 115 |
| scorers at 25+, same seasons | 13.8, 12.1, 10.3, 8.3, 7.7, 6.8 | 13.0, 12.8, 11.7, 12.6, 9.7, 13.3 |
| big games, same seasons | 156, 164, 125, 121, 112, 116 | 185, 212, 222, 186, 180, 188 |
| scoring leader | 30.4 | 31.3 |
| the thirty best: scoring / plays used, season 1 and seasons 16-20 | 84.5 / 78.7 and 79.8 / 73.6 | 84.5 / 78.7 and 84.0 / 78.0 |
| overtime / second overtime | 4.4% / 0.46% | 6.4% / 0.97% |
| points, pace, threes tried: lowest and highest season | 115.3-115.9, 100.2-100.8, 37.4-38.6 | 110.9-123.1, 98.0-106.4, 32.5-45.6 |
| team assists | 26.4 | 26.3 |

- So the counts hold to season 20 (the brief's "steady to season 20", which the builder had not run).
- From 1996, 20 seasons: assist leader 8.9 -> 10.3, players at 8+ 2.8 -> 7.2, triple-doubles 25 -> 31, scorers at 25+
  1.9 -> 2.8, overtime 4.4% -> 6.0%. Points, pace and threes tried are the same season by season through 2015 on both
  codes (1999: 91.7 points on both; no `G.era` is ever made), so real history is untouched.
- 1990 (27 teams, 12 seasons, two runs) and 2016 (12 seasons, two runs): no errors, 21 trades a season, nobody under 32
  retired.
- **Unsigned.** Yang Hansen (50, potential 83) and Cam Whitmore start 2025-26 unsigned and are still free agents a
  season later (58 and 65), signable like anyone; James Wiseman (59, potential 61) leaves unsigned. The best who leave
  after the first season are rated 54 to 58 with potentials of 65 to 69.
- **Saves made by the tag's code**, opened here on the same address (2026 league: early in the third season, mid-season,
  playoffs, draft, re-signing, free agency; 1996 league: three of those; an invented league: two): every young
  "retirement" reads as left unsigned in the index, in the stored season records and transaction lists of past
  seasons (`AR_unret`, which the builder's test could not reach, since it copies localStorage only) and in the lists
  still in the save; the player's page and League > Transactions agree; each league plays two more seasons with no
  error. v20 and v21 saves: the regression's own tests. Older versions also retired only free agents before 34
  (`fa && (a >= 31 || ovr < 60)`), so reading "retired under 32" as "left unsigned" is right for them too.
- **Trades by the game's plain values** (`asset`, `pickVal`, no team direction): of 128 swaps in six seasons the less
  well paid side got 94% of the other's value in the middle case and 89% at the fifth percentile; the old buyer and
  seller deals, 75% and 57%. No team is gutted: the worst a team did in a season, counting rating points above 60 in
  and out, was -22 (before -25 to -33 with a tenth as many deals), fifth percentile -7 (before -11 to -14); players rated
  90 or more traded between computer teams: none in the first 240 seasons run, three in the next 120 (before: two in 80). 38% of deals carry a first-round pick, usually to pay for the younger of
  two equal players.
- **Standings.** From 2026 (26 runs of ten seasons now, 14 before): spread of wins 11.7 against 11.9, 70-win seasons
  7% against 8%, different champions in ten seasons 7.2 against 7.9 (single runs 5 to 9 on both; not a measurable
  difference). From 1996 (32 runs now, 28 with the market switched off, 12 before): spread 12.6 with the market, 12.4
  without it, 12.25 before; 70-win seasons 21%, 15% and 21%; champions 6.7, 6.9 and 6.5. So against the tag's code
  nothing is worse; the market itself costs about a quarter of a win of spread from 1996 (the builder's half a win
  read high), which keeps it nearer the real late 1990s. `MKT.up = 0` changed nothing (12.64).
- **Overtime.** With the late lift on and off over 4,920 games each: overtime 5.9% and 3.9%, a second overtime 0.69%
  and 0.41%, home wins 56.4% and 56.8%, the clearly better team wins 75.7% and 76.5%.
- **Trends.** "Stay the same" for five seasons past 2026: 115.5 to 115.8 points and no `G.era`. The setting at 390 and
  320 px, light and dark, in a real and an invented league, with and without IndexedDB: 44 px buttons, no sideways
  scroll, a double tap leaves it set, a reload keeps it and the pop-up.
- **Tactics.** `mc.mjs 2024 1500` twice on each code: every tactic within half a point to a point of the tag's
  (now and before: fast +0.4 and +0.3, slow +0.4 and -0.6, threes -0.9 and -0.7, lateFoul -1.2 and -1.6, hack -20.4
  and -20.8; 1,500 games are good to about half a point).
- **Speed.** Seconds a season (seasons 2 to 8, no listeners, the two codes taking turns four times, 2026 and 1996):
  0.55 now, 0.63 before.
- Each of the six new tests fails on the tag's code; nothing a Claude button sends changed (`ai-*.js` and
  `netlify/` are untouched, and `AIF` in app.js is not in the diff).

**Found and fixed** (four commits after the builder's):

1. *Young stars were swapped like role players.* Two rebuilding teams traded the first two picks of the last draft for
   each other in their first season (a 73 with a potential of 90 for a 72 with 89). `mktFree`: a player of
   `MKT.hopeAge` (23) or younger with a potential of `MKT.hope` (88) or more moves only on the star chance.
2. *Signed, then traded the same night.* About five players a summer were swapped right after their own team
   re-signed them on draft night, or days after signing as free agents (43 in eight summers). `mktState` now also
   holds out everyone with a signing or re-signing row since the season ended (`r[1] >= 2000`, kinds 2 and 3). That
   left fewer players for the summer market (7.7 -> 4.5 deals), so the pace went up a little (see B2, When): 20.0
   trades a season from 2026 and from 1996 (11 to 34), 15 to 16 before the deadline, three in four of those in its
   last three weeks.
3. *An invented league started without creators* (left open by the builder). Its first rosters were built by formula:
   50 players passing at 70 or better where the real 2025-26 rosters have 20, 20 passing big men against 6, and in the
   first season an assist leader at 8.9, two players at 8+, 41 triple-doubles and six scorers at 25+, climbing to
   about 100 triple-doubles by season ten as real-shaped prospects grew up. Now `fakePlayers` gives each first-roster
   player the skills of a real rostered player of 2023-24 to 2025-26 (`rosterPool()`: same position group, one of the
   `GEN.firstN` = 9 nearest in overall, moved along the curve as for prospects; `genShape(p, true)`;
   `GEN.first = false` is the old way). First season now (four leagues): leader 11.1, 6.8 at 8+, 85 triple-doubles,
   12.5 scorers at 25+, 115.5 points, free-throw shooting 77.8% (was 73%); seasons 8 to 12: 10.5, 10.7, 138, 12.5.
   Existing invented leagues are not changed.
4. *Two tests.* `fx-league-stars` failed about one run in eight on its own code (two of seven here): one league's
   triple-doubles in seasons 7-8 against seasons 1-2 run from 0.66 to 1.24 (0.93 on average; the tag's code 0.46 to
   0.69), and its line was 0.70. It now counts over two leagues (lines: 68% for triple-doubles, 78% for big games, 44
   scorers at 25+ in the last three seasons of both) and checks the invented league's first rosters and first season.
   (That new check's own first lines were too tight and failed once in the last full run; they are now set from 24
   first seasons: triple-doubles 65 to 144 in a league against 32 to 59 the old way.)
   `fx-league-trends` asks for 44 px buttons (it accepted 40; they are 44). In an invented league the setting's
   explanation no longer ends with the sentence about real history.
   `office-teams` had stopped listening for "contender to rebuilder" before the days up to deadline week; it listens
   through them again with the swaps switched off for those days, as before Stage 33. `fx-league-market` also checks
   the two new limits.

**Last runs** on the final code: full regression `JOBS=2 RETRY=1` 162 of 162 twice (17.6 and 17.5 minutes; one test
on its second try each time: `pg-stats-players` "best games of 2016-17" under load, which then passed three times
alone, and `fx-league-stars`, see 4); `ONLY=mig,t26,t27` all three; `test.mjs 2016 2` 102.8 and 105.7 points;
`engine-hot` inside its bounds (230 overtime games in three seasons, limit 260).

**Still open** (beyond the builder's list, which stands except for the invented league):

- A player dropped from the pool still cannot come back. Each season about 64 free agents leave (138 after the first
  season from 2026, when 166 real players start without a team); the best of them are fringe players.
- A 70-rated 21-year-old can sit unsigned through a whole summer (Tre Johnson after the first season from 2026):
  computer teams with full rosters do not make room for a better free agent. That was so before this stage.
- The late lift makes one-point games more common than without it (7.3% of games against 4.5%; three or fewer 20.2%
  against 17.1%). Real figures were not at hand to check; from memory the real share of games within three is nearer
  17%.
- Triple-doubles from 2026 peak in seasons 2 to 7 (about 140 a season) and settle near 110; one league's count still
  swings from 80 to 200 with the two or three players it happens to have and with the pace it drifts to.
- From 1996 a 70-win team turns up in 21% of seasons, as on the tag's code (the 72-win Bulls' roster).
- Free-throw shooting still slides from 78% to 76% over ten seasons from 2026 (before this stage too).
- The swap market does not look at injuries, and a team can add an old-style deal or two to its four swaps.
- The old buyer and seller deals of the summer run right after free agency and usually move a player who has just
  signed (three of four such deals in ten summers); they are as they were before this stage, about one every two summers.
- Not run on an iPhone or in Safari.

