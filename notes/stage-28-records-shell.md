## Stage 28b: the shell (one menu, real pages, real tables)

Asked for by Dustin after playing the Stage 19 to 27 game on his iPhone: he wants the game's navigation and record-keeping to be as complete as the best games of its kind. Only ideas were taken (one menu that lists every page, every page with an address, pickers on the page, tables that sort and page, every name a link); nothing of another game was opened, looked up or copied, and every label here is our own. This file is the stage's record. The other half of Stage 28 (the archive, `archive.js`, object `ARCH`) is `notes/stage-28-records-data.md`.

Files: `pages.js` and `pages.css` (new; private names `PG_`, `TB_`), app.js sections "navigation" and `render()`, small edits in `act()`, `vLeague`, `vMoves`, `vMore`, `vSheet` / `sheetNav`, `boot.js`, `index.html`, and one-word edits where a name became a link. Nothing is saved in the league: every piece of state below is memory, plus one small localStorage entry for the viewer's own conveniences.

### Design (written before the code)

**What I walked first (390x844, 2016 Warriors after 30 days).** Top bar 71 px (badge, record and phase, Menu, Play), page chips 59 px, bottom bar 54 px with Home, Roster, League, Moves, Office. The menu is a full-height pop-up of 84 rows under five headings. Stats is a chip of League: top 40 only, per game, sort descending only, first table row at 365 px. Standings is two fixed tables. A reload lands on Home and the phone's back swipe does nothing, because no screen has an address.

**1. Pages and addresses.**
- Six groups, each with its old internal tab key: Home (`home`), Team (`roster`), League (`league`), Players (`moves`), Stats (`stats`, new), Office (`more`). Inside a group the page key lives in the old field where there was one: `UI.league`, `UI.moves`, `UI.more`; new fields `UI.rpage` (Team, default `roster`) and `UI.stats` (default `players`).
- `PAGES` lists every page: `{ id: "<group>/<key>", group, key, name, chip, ord, when, draw, pickers, also, nav }`. The built-in screens are registered without `draw` and are still drawn by `vHome`, `vRoster`, `vLeague`, `vMoves`, `vMore`. A page with `draw` is drawn by the shell: chip row of its group, picker row, see-also line, then `draw(P)` inside a guard (a page that throws shows one plain line).
- `addPage(spec)` is the one call a feature file makes. It also adds the page's menu row (`addNav`, `page: true`), so a new page can never lack one.
- Address: `#/<group>/<key>?<picker values that are not the default>` and, while a pop-up is open, `~<kind>:<k>=<v>,...` after it. Examples: `#/home`, `#/league/standings?g=all`, `#/team/roster?t=5`, `#/stats/players?v=adv&t=9`, `#/home~player:id=412`. Group words in addresses are home, team, league, players, stats, office.
- Old fields keep working both ways: setting `UI.tab` / `UI.league` / `UI.moves` / `UI.more` / `UI.viewTid` / `UI.sheet` and calling `render()` shows that screen and the address follows; `UI.tab = "league", UI.league = "leaders"` (the old Stats chip) is read as the Stats group, with `UI.pmode` (`stat`, `p36`, `adv`, `rat`) choosing the view or the ratings page.
- `go(id, params)` goes to a page from code; `data-a="pg" data-p="<id>" data-q="k=v&k=v"` from HTML.

**2. Back, the back swipe and reload (the router).** Browser history holds one entry per page visited, plus at most ONE entry on top for "something is open over the page" (a pop-up, however deep its own Back chain, or the menu).
- Going to another page: a new entry. Changing a picker: the entry's address is rewritten (no new entry, so Back never walks through picker changes).
- Opening a pop-up or the menu: one new entry. Pop-up to pop-up: that entry is rewritten.
- Back (the browser's, or the edge swipe in the Home Screen app) while something is open: the menu closes; a pop-up opened from another pop-up or from the menu goes back to that one, exactly as its own "‹ Back" button does; otherwise the pop-up closes. Back with nothing open: the previous page, at the scroll position it was left at.
- Never loses a game or interrupts a sim: while a game is being coached (not finished), a long sim plays or a modal pop-up is up, Back does nothing (the entry is put back) and a coached game says "Finish the game first". A watched game is already played, so Back simply closes it.
- Closing a pop-up with its own Close removes that top entry (`history.back()`, the only asynchronous step; a guard waits for it).
- Reload: the page, its pickers and a pop-up that is safe to bring back (player, past season, team results, schedule, cap, strategy, development, settings, box scores) return; the menu, the Play pop-up, a coached or watched game and feature pop-ups with their own state do not (the page under them shows). No league: the start screen, whatever the address says.
- Every history call is guarded (Safari refuses more than 100 a 30 s; Chrome drops floods): a refused call only means the address lags, never an error. The service worker is not involved: only the part after `#` changes.

**3. The menu becomes a drawer.** Slides in from the left over whatever is on screen (a pop-up included, which is simply there again when the drawer closes). Search box on top (everything the Stage 26 search does; former players too once `ARCH` has its index), then Home, then the groups Team, League, Players, Stats, Office in the bottom bar's order. A group is a heading that folds (remembered on this device) and lists only PAGES; the page on screen is marked. The 60-odd feature and section rows of the registry are found by typing and from their own page, as the spec asks. Opens without redrawing the page behind it; closes on a tap outside, a swipe to the left, Close, Escape or Back. The 0.4 s quiet time after a menu tap stays.

**4. Bars.** Top: Menu (left, where the drawer comes from), record and phase, Office (the team badge with the word Office: one tap from anywhere), Play. Bottom: Home, Team, League, Players, Stats. Office's seven pages are also a group in the drawer.

**5. The kit (for the forty pages of Stages 29 to 32).** `pickRow` (page name plus native selects, 44 px, previous / next arrows for team and season), `seeAlso` (links that carry team and season), `tbl` (sort either way, rows per page, page numbers, search as you type, sticky first column, tints with a legend, row tap; sort, page and search repaint only the table), `plink` / `tlink`.

**6. Two proving pages.** Stats > Player stats (everyone, per game / totals / per 36 / advanced, team picker, regular season or playoffs, who: regulars / everyone / rookies / watch list) with Stats > Player ratings next to it; League > Standings (by conference / by division / whole league; home, road, conference record, last ten and streak for the current season from `G.sc`).

**What I will NOT do, and why.**
- No save-shape change and no `MIGRATIONS` step: all shell state is memory. Divisions are read from data.json by franchise (`t[6]`), not stored.
- No day's-scores strip: at 390 px it would cost every page about 50 px under a top bar that is already 71.
- No filter button or column menu on tables: the spec's kit lists sort, paging, search, sticky column, tints; the pickers do the filtering.
- Team stats, Roster, Scores and the other built-in screens are not rebuilt: they belong to Stages 29 to 32. They get addresses, links and a place in the drawer only.
- I do not define `ARCH` or `AR_*`. Every use is guarded by `typeof ARCH`.
