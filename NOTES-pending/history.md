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
