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
Finals MVP, and a note that the league plays out on its own. `HI_realHtml(S)`.

**Player page** (slot `player-bottom`, after the playoff table): section "Real life, next to this league" with a chip
"What really happened" (closed by default; `HI.realOn`, one switch for every player, memory only). Open: a table with,
for each season since the league began up to 2025-26 (newest first), his line here (team, GP, points, rebounds,
assists per game, overall) and his real line from hist.json under it; the season in progress shows "here, so far";
gaps say "Did not play in this league", "Did not play" or "Retired in real life" (after his last real season), and the
note names his last real season. Above it, a rating chart (`HI_realChart`): overall here (accent, solid) and real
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
the dashed real line on the chart; an invented player shows nothing; the team page card, every real player's where-now
checked against the league (one moved to another team on purpose), another team's card; an invented-player league
shows no real-life piece anywhere. In `run-all` (LIST end).

**On the phone.** Start a real-player league (say 1997-98), play a season. League > History > the season: "In real
life" at the bottom. Open a player who has played a season here, scroll to the bottom, tap "What really happened".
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
  (retiring outside the Hall) do not count as being passed.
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
  names teams by franchise codes; six differ from data.json's (`HI_HFR`: BKN→BRK, CHA→CHO, GS→GSW, NOL→NOP, NYC→NYK,
  SA→SAS).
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
