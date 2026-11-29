# League history and stats (builder 4)

To be folded into NOTES.md as a stage entry. Files: `history.js`, `history.css` (feature file, loaded after `app.js`),
`real-seasons.js` (a data table, loaded right after `app.js`, before the feature files). Private names start with `HI_`;
the module state is one object `HI` (memory only).

## F3 Real life next to your league

**The table.** `real-seasons.js` defines `window.REAL_SEASONS = { 1990: { champ, runnerUp, result, mvp, finalsMvp }, …,
2026: {…} }` (frozen). Keys use the game's season numbers: 1998 = the 1997-98 season (`seasonName(1998)` = "1997–98",
data.json `s1998`, hist.json season 1998). `champ` / `runnerUp` are the Finals teams under their names that season
("Seattle SuperSonics", "New Jersey Nets"); `result` is the series, winner first, ASCII hyphen ("4-2"); player names are
spelled as in data.json (`Nikola Jokić`, `Shaquille O'Neal`), so they can be matched to players. 37 rows, 1990–2026; the
2025-26 season finished in June 2026 (Knicks over Spurs 4-1, Finals MVP Jalen Brunson; MVP Shai Gilgeous-Alexander), so
it has a row. Builder 5 (C13) reads exactly this shape.

Written for this project and checked row by row on 2026-11-28 with web searches against published lists: NBA.com
season recaps (Finals results 1990–2024) and award histories, NBA press release for the 2025-26 MVP, and year-by-year
tables (Legion Report, Topend Sports, FanDuel Research, Basketball Noise) for champions, series scores, MVPs and Finals
MVPs. Wikipedia and basketball-reference could not be fetched from this container (network policy), so they were only
seen as search results. Nothing came from a zengm file.

**Season sheet** (League > History > a season, slot `history-season`): "In real life" for real-player leagues
(`!G.fake`) and seasons in the table: "The real 1997–98 Finals: the Chicago Bulls beat the Utah Jazz 4–2", MVP and
Finals MVP, and a note that the league plays out on its own. `HI_realHtml(S)`. Since the verify fixes it steps aside on
the season sheet while C13's "What really happened" lines are there (`HI_c13Lines`: their first line, "The season",
carries the same real Finals and awards next to this league's), so the real result shows once; it shows while those
lines load. The season review (P2) always shows it.

**Player page** (slot `player-bottom`, after the playoff table): section "Real life, next to this league" with a chip
"What really happened" (closed by default; `HI.realOn`, one switch for every player, memory only). Open: a table with,
for each season since the league began up to 2025-26 (newest first), his line here (team, GP, points, rebounds,
assists per game, overall) and his real line from hist.json under it; the season in progress shows "here, so far";
the real line names the team the way it was that season (`realAb(S, code)`, shared in app.js since the verify fixes:
hist.json uses franchise codes, so the 1997-98 Sonics are "OKC" there and show as SEA, the 2004-05 Nets BKN → NJ, the
first Hornets NOL → CHH, NYC → NYK; the player sheet's career table uses it too);
gaps say "Did not play in this league", "Did not play" or "Retired in real life" (after his last real season), and the
note names his last real season. The season under way, before he has a line here (verify fix): "No games yet this
season" while he is on a team or a free agent, or "Free agent now, after N games this season". Above it, a rating chart (`HI_realChart`): overall here (accent text colour, solid) and real
(muted, dashed, 0.6 opacity), drawn when there are 3+ points. Nothing for invented players (`p.gen`), invented-player
leagues, or before hist.json has loaded (boot.js re-renders the player sheet when it arrives). `HI_realPlayer(p)`.

**Team page** (slots `roster-mine` / `roster-team`, above the franchise history table): "The real 1998–99 Bulls" for
the current season (real leagues, seasons up to 2026): the franchise's real roster from `DATA["s"+season]` (team row
matched on `teams[i][8] === t.fr`, the way applyTimeline matches), a one-line count ("In your league, 5 of them play
for the Bulls, 9 are on other teams or free agents, and 1 is out of the league") and a chip "Show the real roster"
(`HI.rosterOn`). Each player, best real overall first: position, real overall, real points per game (hist.json), and
where he is now: With you / On your team / With them here too / With SEA / Free agent / Draft prospect, else
"Retired in 1997–98" or "Out of the league". Rows of players still in the league open their page. Players are matched
by name|born (like PIDX). Retirement seasons come from KEEP kind `gone` (key = season, value = ["name|born", …], written
at every `seasonEnd` by this file and read once per league with `KEEP.list("gone")`), else G.hof; leagues played before
this have no `gone` records for earlier seasons, so those players say "Out of the league". `HI_realRoster(tid)`.

No save-shape change for F3 (KEEP `gone` lives outside the save).

**Tests.** `tests/history-real.mjs`: the table (37 rows, every field, 4-x results, 1998 and 2026 rows, award winners
spelled as in data.json); a 1998 Bulls league: the season sheet's real Finals; Scottie Pippen's page (or the best player
with a 1997-98 row): chip closed, then his 1997-98 lines here and real, the season in progress, the real 1998-99 line,
the dashed real line on the chart; opening day of 1998-99 ("No games yet this season") and a free agent with games
this season (verify fix); an invented player shows nothing; the team page card, every real player's where-now
checked against the league (one moved to another team on purpose), another team's card; an invented-player league
shows no real-life piece anywhere. In `run-all` (LIST end).

**On the phone.** Start a real-player league (say 1997-98), play a season. League > History > the season: the real
Finals and MVPs, as the first line of "What really happened" ("In real life" while those lines load). Open a player who has played a season here, scroll to the bottom, tap "What really happened".
Roster tab (yours or any team's): "The real 1998–99 …" card, tap "Show the real roster".

## F7 Milestones, records and franchise legends

**News lines** (all through `news()`, so they reach G.news, the KEEP news list and the snapshot):
- League record, one game (`gameEnd`): when `G.rec.g[k]` beats the last value seen. "League record: Stephen Curry (GSW)
  scores 68 points, the most in one game since this league began. The old mark was 61, by X in 2016–17." (or "The old
  mark, 61, was his own."). Verbs per stat: scores points, grabs rebounds, hands out assists, has steals, blocks shots,
  makes threes. Only when `G.season > G.start`: the league's first season sets the marks quietly.
- Season record (`seasonEnd`, after endSeason updates `G.rec.s`): "Season record: … averaged 34.6 points a game in
  2016–17, the best since this league began. The old mark …". Only when `S > G.start`.
- Career milestones (`dayEnd`, regular season): 20,000 / 30,000 / 40,000 points, 10,000 / 15,000 rebounds and
  assists. "Milestone: Devin Booker (PHO) reaches 20,000 career points." Career = `p.c` + this season (`p.s`), which
  includes real totals from before the league began (as History's career list does).
- Passing on this league's career points list (`dayEnd`): the top ten of active players (free agents included) and
  the Hall of Fame, as League > History shows it. A player who moves up past someone who is still on the list:
  "LeBron James passes Tim Duncan for 3rd on this league's career points list, with 26,538." Players dropping off
  (retiring outside the Hall) do not count as being passed. `HI_list()` keeps eleven (`HI_TOPN` = 10 plus one), so
  moving into 10th past someone is a pass too; nothing is said for 11th. The same pass ("A passes B for") is news
  once a season, so two players close on the list who trade places do not fill the feed (checked against this
  season's lines in `G.news`).
- Caches (`HI.recG`, `HI.recS`, `HI.cp`, `HI.top`) are memory only, built on `load` and on a new league
  (`seasonStart` with first = true) by `HI_f7Sync()`, so the first games after opening a league count.
- Measured (10 auto-played seasons from 2016): about 5 to 8 such lines a season (records 1 to 4 a season after the
  first, milestones 1 to 3, passes 1 to 4). Cost: the daily check 0.055 ms per day with 585 players (a day of games
  is about 5.6 ms), the per-game check 0.0001 ms. Points records contain "scores N", so Home's "Big games" filter
  shows them; the other lines are under "All" (the filter is app.js's regex, untouched).

**Franchise legends** — save shape: `G.legends = { v: 1, since, ab: { "<season>": [ab by tid] }, ret: { "<tid>":
[[id, name, gp, pts, reb, ast, from, to, realGp]] }, hon: { "<tid>": [[id, name, season]] } }`.
- A franchise is a team id (tid): it survives moves and renames (applyTimeline changes `t.ab` on the same team).
- Players still in the league: their totals with each team come from their season rows `p.h` (seasons since the league
  began) plus this season's `p.s` for their current team. A row's abbreviation becomes a tid with `HI_tidOf(S, ab)`:
  `G.legends.ab[S]` (written at every `seasonEnd`, before the timeline moves teams), else for real leagues up to 2026
  the real franchise of that abbreviation in `DATA["s"+S]` matched on `t.fr`, else the team that wears it now.
  Memoised (`HI.memo`, cleared on load, draftStart, seasonStart, seasonEnd).
- Players who leave the league are kept in `ret`: retirees at `seasonEnd` (the `gone` set), and players dropped as
  unsigned free agents by `startSeason` (everyone with season rows is remembered on `seasonEnd`, or on `load` during the
  offseason, and whoever is missing at `seasonStart` is kept). `ret` per franchise is pruned to the union of the top 5
  in games, points, rebounds and assists among those kept, plus anyone honored: at most 20 rows, usually 5 to 8.
  Measured: 10.8 KB after 12 seasons from 2016 (save 556 KB).
- `realGp` (index 8): his games for that franchise in real seasons before the league began, from hist.json. hist.json
  names teams by franchise codes; six differ from data.json's (`REAL_FR` / `realFr` in app.js, was `HI_HFR`: BKN→BRK,
  CHA→CHO, GS→GSW, NOL→NOP, NYC→NYK, SA→SAS).
- Team page (slots `roster-mine` / `roster-team`): "Franchise legends since 1997–98", chips Games / Points / Rebounds /
  Assists (`HI.leg`, memory), top five with seasons and status (with the team now / now with SEA / free agent /
  retired), "honored" tag, a note that only seasons played in this league count (and "Players who left before X are
  not counted" for saves that predate this), the honored list.
- Honor him: on your own team page ("Retired greats") and in the season review's retirements (P2). Eligible
  (`HI_canHonor`): left the league, in `ret` for your franchise, not honored, in the franchise's top five in any of the
  four stats now, and either 160+ games for it in this league (`HI_HON_GP`, about two seasons) or 400+ counting his real
  games for it before the league (`HI_HON_ALL`, so Michael Jordan retiring from a 1997-98 Bulls league qualifies).
  Tapping adds `[id, name, season]` to `hon[tid]`, saves, and writes "The Chicago Bulls honor Michael Jordan: his name
  goes up in their arena with the franchise's greats." Only your own team; computer teams honor nobody.
- Migration: `MIGRATIONS.push(HI_legInit)`, idempotent. A save without `G.legends` gets an empty one; `since` = next
  season if it is in an offseason (this season's retirees are already gone), this season if it has earlier seasons,
  null for a league in its first season. New leagues get it at `seasonStart` (first).

**Tests.** `tests/history-legends.mjs`: 1998 Bulls league; no record news in the first season; abbreviations kept;
Jordan (rating dropped below 60 before the playoffs so he retires at 35) kept with 82 games and 800+ real Bulls games;
`ret` pruned; Honor him from the team page (news, `hon`, the button goes, the "honored" tag and list); the points
leaders equal an independent count from `p.h` and `ret`; the Rebounds chip; an unsigned player dropped at the start of
next season keeps his totals; after a reload with lowered marks: a league record, a 20,000-point milestone (once), a
pass on the career list, a season record; an old/v20 save made in the offseason: migration (since 2004-05), team page
legends from season rows, plays on into 2005 and survives another reload. In `run-all` (LIST end).

**On the phone.** Roster tab: "Franchise legends" under the real roster card; tap the chips. When a long-time player of
yours retires, "Retired greats" appears there with "Honor him". Records, milestones and passes show up in Home > News
during the second season on.

## P2 Season in review

A one-time page after the Finals, before the draft (`SHEETS.review`, `UI.sheet = { k: "review", s: season }`).

- **When it opens.** `seasonEnd` sets `HI.pend = { id, s }` unless auto-play is running (`UI.autoN`) or the owner has
  just fired you (`G.fired`, set by ownerReview before seasonEnd). The new `render` event (one line in app.js, below)
  opens it on the first full render with no sheet open while the league is that season's draft phase; anything else
  (another league, the draft over) drops it. So after "Finish the playoffs" it opens at once; after a coached or
  watched last game it opens when that sheet is closed; it never covers the fired sheet. Memory only: a reload during
  the draft does not open it again.
- **What it shows** (`HI_review(S)`), from the season snapshot (KEEP `season`; `LASTSNAP` straight after the season,
  `KEEP.get` after a reload, "Loading…" meanwhile; seasons from before snapshots fall back to the `G.history` row):
  the champion card (badge, "Champions", the Finals opponent and series score, Finals MVP; `HI_champOf`: the team as it
  was that season, the snapshot's name or, for older saves, the team that wore that abbreviation then via `HI_tidOf`,
  with the real team's badge colours that season; verify fix); your season (record and
  conference rank, how far you went, the owner's verdict: the owner's own news lines written while the season closed,
  captured from `playoffsEnd` to `seasonEnd`, else a sentence from the owner's total using the Office thresholds);
  awards (MVP with his line, Defensive Player, Rookie of the Year, Sixth Man, Most Improved, All-League first, second,
  third teams; your players tagged "yours" by team at season end); retirements (yours first, then players you drafted,
  then the notable: 10,000+ points, an MVP or the Hall of Fame; up to 10, then "And N other players retired", or "N
  players retired" when none is listed), with
  Honor him (F7) for your franchise's greats; for the season just ended: contracts ending (yours with `exp <= season`,
  draft and re-sign phases only) and the draft (your pick numbers, second-round marked, who you took, and the lottery
  move of your own pick; after the draft, "You drafted …" from the snapshot); "In real life" (F3); the button "On to
  the draft" (draft phase only: closes it and shows Moves > Draft); then slot `review-bottom` (args `S`, the snapshot or
  null) for other features.
- **Open it again:** a chip "2015–16 season in review ›" in the offseason steps (slot `offsteps`: draft, re-sign, free
  agency) and a "Season in review" button on every season sheet (slot `history-season`, under "In real life" when it
  shows; see F3).
- No save-shape change.

**app.js, outside my ownership (one line):** in `render()`, right after the `progPending` line:
`emit("render"); // every full render, before the screen is drawn: a feature may open a one-time sheet here (UI.sheet)`.
New event `render`, no arguments, only when a league is loaded; a listener may set `UI.sheet` and it shows in that same
render. Listeners must be cheap (render runs after every tap).

**New slot (in history.js):** `review-bottom` (`S`, snapshot or null), end of the season review.

**Tests.** `tests/history-review.mjs` (2016 Warriors league): nothing during the season; a sheet open when the Finals
end stays open and the review follows when it closes; title, champion and Finals result, Finals MVP, record and result,
owner, awards (your winners tagged), retirements, contracts ending, your first pick, the real 2015-16 Finals; On to
the draft closes it and it does not come back by itself; the offseason chip reopens it; after the draft it lists your
picks and has no draft button; after a reload it comes back from KEEP; the season sheet shows the real season once
(What really happened, since the verify fixes) and the button; auto-play never opens it; being fired shows the job offers, not the review. `tests/history-legends.mjs` also
checks that the review offers Honor him for a retired great. In `run-all` (LIST end).

**For other tests:** a test that plays through the Finals and then renders will now find this sheet open (on the
first render with no other sheet open). Close it (`UI.sheet = null`) or expect it.

**On the phone.** Play a season to the end ("Finish the playoffs"): the review opens; scroll it; tap "On to the
draft". Reopen it from the chip at the top of Moves during the offseason, or from League > History > the season.

## F8 Playoff history and rivalries

**Save shape:** `G.poHist = { v: 1, since, l: [[season, round, winner tid, loser tid, winner's wins, loser's wins], …] }`,
every playoff series in this league, oldest first (round 1 first round … 4 Finals; with 4 or 2 playoff teams a
conference the rounds start at 2 or 3, as in `G.po`). Teams are franchises (tid), so a series stays with a team that
moves. About 25 bytes a series, 15 a season.
- Written on `seriesEnd` (skipped if the same season, round, winner and loser is already there).
- `since`: the first season whose playoffs are all in the list; null when the list has been there from the league's
  first season. Migration `HI_phInit` (MIGRATIONS, idempotent): a save without it gets an empty list, plus the series
  still in its bracket: `g.po.done` and the finished series of the round in progress (playoffs), or the whole of
  `g.po.done` (offseason, since `G.po` lives until `startSeason`). `since` is this season if the save is in the regular
  season, the playoffs or an offseason with a bracket, else next season; null if there is no earlier season.
  New leagues get it at `seasonStart` (first).

**Team page** (slots `roster-mine` / `roster-team`, after Franchise legends): "Playoff history", with the series
record ("5–1 in series"), the team's rivals and why (below), titles and the team met most often (only when it is 2+
meetings), then the series newest first: "2015–16 Conference finals" / "Lost 3–4 to the Portland Trail Blazers" (W/L,
or a Champions tag for a Finals win), "(then SEA)" when the opponent wore another abbreviation that season
(`G.legends.ab`). Eight rows, then "Show all N series" (`HI.phAll`). Rows open the opponent's page. A note says
"Series are counted from 2004–05, when this page arrived" when `since` is after the league's first season.
`HI_phHtml(tid)`.

**Head-to-head sheet** (Results and head-to-head, new slot `tlog-bottom`): "Playoff series", one row per team met:
series won–lost (green/red), "Won 2015–16" and the round, Rival tag; most meetings first. Rows open that team's sheet.

**Rivals** (`HI_rivals(tid)` → Map opponent → why; memoised per league, season, phase, day, series count and seasons):
- a playoff rival: met in the playoffs in 2+ of the last five seasons (`HI_RIV_WIN` = 5: seasons > S − 5), or 3+
  times in all with the last meeting within six seasons;
- an evenly matched division rival: same division (`HI_div`: `DATA["s"+season].teams[i][6]`, matched on `t.fr`;
  2025-26's table after 2026; the league's first season's table for invented-player leagues and for real leagues with
  "Follow real league history" off, whose teams never move), both with a winning record in the last finished season
  (`t.hist`, which must be last season or this one), at most `HI_RIV_GAP` = 4 wins apart;
- two at most (`HI_RIV_N`), playoff rivals first (most meetings), then the closest division record.
- The why, in words: "2 playoff meetings since 2013–14", "division rival: GSW 50–32, SAC 47–35 in 2015–16".
- A Rival tag (team colour, `.tag.hi-riv`) next to the opponent in Home > Coming up and in the schedule's games still
  to play (new slot `opp-tag`, args `tid, opponent`), on the head-to-head sheet and on the team page.
- First season of a league: no rivals yet (no playoff meetings, no finished season).

**News** (through `news()`):
- When your series starts: "Playoff rematch: you face the New York Knicks for the third year running. They knocked
  you out last year." (meetings in consecutive seasons up to last season), else "Playoff rematch: you meet the
  Indiana Pacers in the playoffs again. You beat them in the 2013–14 conference finals."
- Finals between two other teams who also met in last season's Finals: "Finals rematch: the Chicago Bulls and the
  Utah Jazz meet in the Finals for the second year running."
- Series start has no event of its own, so `HI_phStart()` runs on `save` (straight after `startPlayoffs` and after a
  round is set when playing a day or a round at a time: the line comes before game 1) and on `dayEnd` "playoffs"
  (Finish the playoffs plays everything in one go: then the line comes after game 1). Only for series with at most one
  game played; `HI.phSeen` (memory) plus a check of this season's news stop it repeating, also after a reload.
- `seriesEnd`, you win: "Revenge: you knock out the Indiana Pacers, who ended your season last year." (or "… in
  2013–14") when they won your last playoff meeting.

**Tests.** `tests/history-playoffs.mjs` (2016 Warriors league): no rematch news in the first playoffs; 15 series kept,
rounds 8/4/2/1, the same as the bracket, in order, 4-x, the Finals winner is the champion; the team page (record,
newest first, opponent and score), another team's page; the head-to-head sheet's series table; kept after a reload;
season two: rivals (two earlier meetings with your next opponent injected; a division mate given a close winning
record): order, words, Coming up tags only on rivals, every game left against them tagged in the schedule, the team
page's rival lines; the rematch line once at the start of your series, Revenge after beating them (their players made
weak), a Finals rematch between two other teams (yours made weak), season two's 15 series; old/v20 saves: one in the
second round (8 + finished series from the bracket, since null, plays on to 15 with none twice) and one in its second
season (since 2005, the champion's page says when counting started). In `run-all` (LIST end).

**On the phone.** Roster tab: "Playoff history" under Franchise legends once your team has played a series; any team's
page has its own. "Results and head-to-head" (button under the roster): "Playoff series" at the bottom. From the
second season on, rivals show a Rival tag in Home > Coming up and in Full schedule and results. Rematch and revenge
lines appear in Home > News during the playoffs.

## F12 Team stats: pace, efficiency and game plans

**Save shape:** `G.tstat = { v: 1, s: season, part, r: [row by tid], p: [row by tid] }`, this season's totals per team:
`r` regular season, `p` playoffs (play-in games are left out). A row has 41 numbers: 0 games, 1 player minutes,
2–15 the team's box totals in box-score column order (points, rebounds, assists, steals, blocks, threes made, field
goals made, attempted, threes attempted, free throws made, attempted, offensive rebounds, turnovers, fouls), 16–29 the
same for its opponents, 30–33 offense plan (balanced, attack the rim, threes, one player), 34–36 defense plan (normal,
pressure the ball, pack the paint), 37–39 pace (slow, normal, fast, from `paceStep(plan.pace)`), 40 wins.
- Added from every game as it is played (new event `gameBox`, below): both box lines and both teams' plans (`g.pl`,
  which only your own games kept before). So a traded player's numbers stay with the team he scored them for.
- Kept through the offseason (the table shows the season just ended), started again at `seasonStart`; the finished
  season is put in KEEP kind `tstats` (key = season: `{ r, p, part }`) at `seasonEnd`, for later features.
- `part`: 0 counted from the first game; 1 a save from before this (migration `HI_tsInit`: the season has games, or the
  save is in the playoffs or offseason); 2 after `HI_tsFill()` on `load` added this season's games from the box scores
  kept on this device (`BX.loadSeason()`, every `G.sc` game whose box score is there; play-in day 999 skipped). The
  box totals and wins are recounted whole, the game plans counted since the update are kept (games before it have
  none). A save from another site (old/v20 in the test) has no box scores here, so it counts from the update.
- Size: about 5 KB a season (regular season), 7 KB with the playoffs. Cost: 0.002 ms a game (a whole 2016 regular season
  of 1,230 games took about 0.7 s in the test browser).

**The numbers** (`HI_tsCalc`): possessions = FGA + 0.44 × FTA − OReb + TO, averaged over the two teams; pace =
48 × possessions / (team minutes / 5); offense and defense = points scored and allowed per 100 possessions; eFG,
2P%, 3P%, FT%, share of shots from three, free throws per 100 shots, turnovers per 100 trips, share of own misses
rebounded; the same for opponents. Real pace (`HI_realPace`) = `PACE[season] × DATA["s"+season].teams[i][9] / 1000`
for real-player leagues up to 2026 (team matched on `t.fr`).
Measured over a full regular season: 2016 league pace 96.9 (real 95.8), team paces correlate 0.97 with the real
teams', offense 99.5–110.8 (average 105.6, real 2015-16 106.4); 1998 pace 91.5 (real 90.3), r = 0.96, offense
average 104.2 (real 105.0). The engine plays about 2.5% more possessions than `PACE` (`eraOf`: × 1.025), and the box
estimate lands about 1 above the real number. Points, games and wins equal `t.pf`, `t.pa`, `t.w + t.l` and `t.w`
exactly; every game has one plan for offense, defense and pace. Computer teams used (2016, all teams): balanced 1923
games, attack the rim 350, threes 187, one player 0; normal D 1541, press 322, pack 597.

**League > Teams** (new slot `league-teams`, above the old "Team stats, per game, from current rosters" table, which
history.css hides while this one shows: `.hi-ts + section { display: none }`; with no games counted yet the slot
is empty and the old table shows). "Team stats", season and regular season / playoffs, chips:
- Pace and efficiency (default, by net rating): Pace, Real, Off and Def (with the league rank under each), Net, 3PA%,
  FT rate, TOV%, OReb%. "Real" only when some team has a real pace (and the note explains it only then).
- Per game: G, Pts, Opp, FG%, 3P%, FT%, Reb, Ast, Stl, Blk, TO.
- Opponents: Pts, FG%, 2P%, 3P%, 3PA, FTA, Reb, OReb, TO (fewest points first).
- Game plans: games with each plan: Balanced, Inside, Threes, Star, Normal D, Press, Pack.
- Regular season / Playoffs chips once there are playoff games. Tap a column to sort (again to reverse:
  `HI.tsSort`), a team for its full line. Notes: what each column means in plain words; "These numbers count 140 of the
  420 games played…" for saves that started counting late; "Game plans are counted from when this page arrived".
  View state (`HI.tsMode`, `HI.tsPo`) is memory only.

**A team's full line** (`SHEETS.hits`, `UI.sheet = { k: "hits", tid }`; the playoffs when the table shows them, else, or
for a team with no playoff games, the regular season): games and record, offense and defense per
100 trips with ranks, net, pace ("96.9 trips a game · 15th fastest", "2nd slowest", "the fastest") and the real team's
pace; Strengths and Weak spots (top three / bottom three of 30 in: makes threes, takes threes, gets to the line, takes
care of the ball, offensive glass, protects the rim (opponents' 2P%), guards the three-point line, forces turnovers,
defends without fouling, each with its rank); the full line: 20 stats per game, team and opponents, each with its rank
(1st = best; for threes tried and shots from three, the most); game plans in words ("Balanced 40 games, attack the
rim 31, shoot threes 11"); "Your team page" / "Their team page".

**Team page** (slots `roster-mine` / `roster-team`, registered first so it sits right under the roster): "Team stats"
card from 5 games (`HI_TS_MIN`): "Ranks among 30 teams: offense 7th, defense 5th, pace 15th fastest (96.9 trips a
game)." plus strengths and weak spots and "Full team stats". **Coach mode** (slot `coach-side`, before the tip): "The
Rockets this season, among 30 teams: offense 26th, …" with their strengths and weak spots. `HI_tsLine(tid)` returns
`{ ranks, text, w: { top, low }, sm, n }` for other features (Builder 6's scouting could use it).

**Tests.** `tests/history-teamstats.mjs` (2016 Warriors): after 25 days every team's games, wins, points for and
against equal the standings and every game has a plan; the table (30 rows, columns, the old table hidden, by net
rating), your row's pace / real pace / offense / defense against a count from `G.tstat`, league pace near 95.8;
sorting both ways; Per game; a player moved to another team leaves his old team's points a game unchanged; Opponents;
Game plans (offense and defense each add up to games; computer teams do use Inside and Press); a chip keeps the
scroll; the full line (offense rank as in the table, real pace, 20 stats, plans in words); the button to the team page
and the card; coach mode's line; the playoffs (16 teams, playoff games counted apart, 82 each in the regular season);
the offseason still showing 2015-16 with a Playoffs chip; KEEP `tstats` 2016; reset at the next season (and no table
before its first game); a same-site save with `G.tstat` removed: refilled from the box scores (game plans unknown, the
plans view says so); an old/v20 save: counts from the update and says how many games it covers. In `run-all`.

**On the phone.** League > Teams: "Team stats" under Power rankings; tap the chips, a column head, a team. Roster tab:
the "Team stats" card under the roster after five games. Coach your next game: the other team's line under Scouting.

## app.js lines added in part 2 (outside my ownership)

- `simGame`, right after `BX.add(…)`: `emit("gameBox", h, a, g, playoff ? (G.po ? "playoffs" : "playin") : "regular");`
  New event **`gameBox`**: every game, before records, injuries and `gameEnd`; args `h, a, g, kind` where `g` is the
  engine's result `{ hs, as, bh, ba, qh, qa, pl, coached, ev }` (box lines `[name, min, 15 stats, id]`, `pl` both
  teams' plans `{ pace, off, sn, def }`). For playoff games the players' stats are swapped back already.
- `vSheet` (tlog, Results and head-to-head), a new line after the sheet's HTML: `h += slot("tlog-bottom", t.tid);`
  New slot **`tlog-bottom`** (`tid`).
- `vHome` Coming up and the schedule sheet's games to play: `${slot("opp-tag", t.tid, o.tid)}` after `${tname(o)}` (an
  insert inside each existing line). New slot **`opp-tag`** (`tid` whose list it is, `opponent tid`): small inline
  HTML after the opponent's name.
- `vLeague`, Teams tab, a new line between Power rankings and the old team stats table: `${slot("league-teams")}`.
  New slot **`league-teams`** (no args). Integration (item 14) deleted the old "from current rosters" section from
  app.js and the `.hi-ts + section` rule from history.css; before a season's first game the Teams tab has no team stats.

## Checked

- Part 1 (F3, F7, P2): full regression 35 of 35 in 2.8 min, no retries.
- Part 2 (F8, F12): full regression `CHROME=/opt/pw-browsers/chromium PORT=4700 JOBS=2 RETRY=1 node tests/run-all.mjs`
  37 of 37 in 2.9 min; t7 (live game box score, timing) failed once and passed on its retry, and passes alone 3 of 3.
  t31's "release and sign events" failed once in a parallel targeted run and passes alone 3 of 3: neither touches this
  file's code. history-playoffs and history-teamstats passed 3 runs in a row after the fix below.
  After the last change, the full regression again: 37 of 37 in 2.8 min, no retries.
- The history tests now drop the user's worst players past 15 before finishing free agency: after the draft the roster
  can be over the limit, and then `faAdvance` refuses to start the season (that made the new-season steps flaky).
- Phone screenshots at 390x844 looked at: F8 team page Playoff history (with and without rivals; light and dark), the
  head-to-head sheet's Playoff series (light and dark), Home Coming up with a Rival tag, the schedule with a Rival tag
  (dark), rematch and revenge lines in Home > News; F12 League > Teams table (light, dark, an old save's note), the
  Per game and Game plans views, a team's full line (top and table; light and dark), the team page card (light and
  dark), coach mode's opponent line.
- Not done: a long multi-season `test.mjs` run (the engine is unchanged apart from the one `emit` line; the counters
  only read the box lines); the real results (F3) were checked through search results and summaries, not by opening
  each source page.

## Review (a second builder, fresh eyes)

Every item re-read against `build-plan/items.json` (idea, evidence, skeptic check) and tried on: new leagues from 1990,
1994 (across the 1995-96 expansion), 2003 (the 2004-05 Bobcats), 2016 and 2026 (into 2027, where real data ends), an
invented-player league from 1995, old/v20 and old/v21 saves made in the regular season, the playoffs, the draft,
re-signing, free agency and a second season (all six phases each: migrations, every history screen, then played on into
the next season with no duplicate series and team totals equal to the standings), a 10-season auto-played league, and
a league deleted and started again with the same id. All five items do what their entries ask, including the
skeptic notes (P2 skips auto-play and a firing, F7 says "this league's" list, F8 counts from when it arrived, F12
keeps a traded player's games with his old team and uses the scrolling table).

**Fixed (one commit each):**
- F3 (`04155ee`): the real rows on the player page showed hist.json's franchise codes ("OKC" for the 1997-98 Sonics,
  "BKN" for the Nets in New Jersey). `HI_realAb(S, code)` shows that season's abbreviation from data.json; every hist
  row 1990-2026 maps to a team that season (checked over the whole file). The existing season table in app.js
  (`realRows`, seasons before the league) still showed the codes; the verify fixes moved the helper to app.js
  (`realAb`) and use it there too (see verify-phonehist.md, phonehist-6).
- F7 (`9f217e1`): moving into 10th on the career list was never news (the list kept ten, so nobody was left behind to
  have been passed). It keeps eleven now. The same pass is news once a season (two players close on the list could
  trade places for days).
- P2 (`004d706`): during re-signing the review said "You can re-sign them after the draft"; it now says "Re-sign them
  now in Moves > Re-sign." The three callbacks that run when a stored read comes back (`KEEP.list("gone")`, the
  review's `KEEP.get("season")`, `BX.loadSeason()` for team stats) are wrapped in `HI_later(where, fn)`, which logs a
  throw as "Hardwood GM: a feature failed (history, …)" and skips it, like app.js's own guards.
- F8 (`f262cf1`): division rivals in invented-player leagues used 2025-26's divisions for teams that never move from
  their first season; `HI_div` now uses the first season's table there and for real leagues with "Follow real league
  history" off.
- F12 (`5605e61`): with Playoffs chosen in League > Teams, "Full team stats" on the page of a team that missed the
  playoffs opened nothing; the sheet now falls back to its regular season. The table's note no longer explains a Real
  column that is not shown (invented players, after 2026).
- F3 (`dd17bc0`): the rating chart's league line used `--accent`, which almost vanished for dark team colours on the
  dark theme (Seattle's green); it uses `--accent-text` (contrast-checked) now, and so does the key.
- All (`ba0b0b2`): a new league can reuse the id "1" of one deleted in the same visit. On a league's first
  `seasonStart`, the remembered retirements (`HI.gone`), seen series starts (`HI.phSeen`) and the review state
  (`HI.rev`, `HI.revLoad`, `HI.pend`) start over.

**Tests added:** history-real (franchise codes → abbreviations for six cases, Gary Payton's real rows say SEA not OKC; a
new league with the same id starts without the old retirements), history-legends (a move into 10th is a pass, and the
same pass is told once), history-review (the re-signing wording), history-playoffs (divisions for invented players and
with history off), history-teamstats (a non-playoff team's full line with Playoffs chosen; no Real column or note in an
invented-player league). Each new check was seen to fail on the old code where that was practical (the 10th-place one).

**Measured:** 10 auto-played seasons from 2016: a full render of your team page 10.1 ms (the history slots 1.6 ms of
it; legends 0.6 ms), League > Teams 5.5 ms, Home 6.4 ms; save 524 KB with `G.legends` 13 KB (213 kept rows),
`G.poHist` 2.7 KB (150 series). `node tests/test.mjs 2016 2`: league scoring 102.7 and 105.6 a game, no errors
(the engine only gained the `gameBox` emit). Full regression after the fixes: 37 of 37 in 2.7 min, no retries.

**Real results re-checked:** 1990-2025 against well-known results (every champion, runner-up, series score, MVP and
Finals MVP agree); 2025-26 by web search: the NBA's press release naming Shai Gilgeous-Alexander the 2025-26 MVP, and
reports of the Knicks beating the Spurs 4-1 (Game 5 on 13 June 2026) with Jalen Brunson unanimous Finals MVP.

**Screens looked at (390x844):** the review during re-signing (light, dark), Gary Payton's real rows and chart
(light, dark), a non-playoff team's full line with Playoffs chosen, an invented-player league's table (light, dark),
plus team pages after 10 seasons (legends with Honor him, playoff history with rivals), a 1990 review, real roster
card, League > Teams and the full line in a 2026 league.

**Left as they are (noted, not bugs):** rivals are capped at two per team, so a rivalry can show on one side only
(GSW lists SEA while SEA's two are SA and PHO); "takes a lot of threes" / "rarely shoots threes" are style words that
sit under Strengths / Weak spots; a player dropped as an unsigned free agent shows "retired" in Franchise legends.

## For the merge: lines outside history.js / history.css

- `index.html`: `<script src="real-seasons.js"></script>` right after `app.js` (before the feature files). The offline
  worker (Builder 2, `sw.js`) reads scripts from index.html, so it needs no change. Builder 5's C13 reads
  `window.REAL_SEASONS` from it.
- `app.js`, five one-line extension points: `emit("render")` in `render()` after the `progPending` line; `emit("gameBox",
  …)` in `simGame` after `BX.add(…)` (Builder 1 rewrote the `gameEnd` lines a few lines below: a hand merge may be
  needed); `h += slot("tlog-bottom", t.tid);` in `vSheet` (tlog); `${slot("opp-tag", t.tid, o.tid)}` inside the Home
  Coming up line and the schedule sheet's line (Builder 2's screens are near); `${slot("league-teams")}` in `vLeague`
  Teams. Slots defined here for others: `review-bottom` (`S`, snapshot or null).
- `tests/run-all.mjs` LIST: `history-real`, `history-legends`, `history-review`, `history-playoffs`,
  `history-teamstats` appended at the end.
- Save shape (all through `MIGRATIONS` in history.js, no `migrate()` step): `G.legends`, `G.poHist`, `G.tstat`. KEEP
  kinds: `gone`, `tstats`.
- No Claude kind, no change to `kinds/index.mjs` or `fn-claude.mjs`.
