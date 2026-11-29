# Navigation: the menu, Office pages and the swipe row (nav-1 to nav-4)

Asked for by Dustin after seeing the new game at phone size: "The menu and navigation could be better" (hard to find
things; long pages with no shortcuts; too many small buttons), and "Use basketball-GM as a reference for game
navigation". Only the idea was taken from that game, from general knowledge: one menu on every screen that lists every
page by area, each thing its own page, and a way to find a player, team or page by typing. Nothing of it was opened,
looked up or copied; the groups are our five areas and every label is written for this game.

## 1. What was there (walked at 390x844 before any code; 2016 Warriors and 2026 Lakers leagues, every phase)

Top bar: team badge, record, phase line, the yellow Play / Next button; under it the "Not saved" / new version line
(slot `top-bar`). Bottom bar: Home, Roster, League, Moves, Office.

| Screen | Height in screens | What is on it, top to bottom |
|---|---|---|
| Home | 3.3 | team name, next game, record / rank / rating, who is out; slot `home-top` (play-in game, backup reminder, the owner's goals, summer plan, Home Screen tip); Stories and advice (home cards: press 10, locker 20, deadline 30, series 35, tonight 40, preview 60, yearbook 60, retiring 70); Last games; Team leaders; Trade offers; Coming up; button Full schedule and results; Player development (first 14 days); Around the League; Ask your assistant GM; News with five filter chips (wrapping to two rows); slot `home-bottom`; Leagues box |
| Roster (mine) | 2.6–3.1 | title, payroll line, buttons Cap and contracts / Player development, style line, button Team strategy, Coach sets the lineup / Change lineup, Show and Sort swipe rows, the table, button Results and head-to-head; slot `roster-mine`: Team stats card, The real team that season, Franchise legends, Playoff history, Franchise story; Franchise history |
| Roster (another team) | 2.6 | the same with Back to my team / Trade with them, and slot `roster-team` (Front office direction and the same cards) |
| League | chips in two rows: Standings, Scores, Teams, Stats, Awards, Playoffs, History | |
| – Standings | 2.1 | East, West, the key |
| – Scores | 2.1 | a day's games with Earlier / Later |
| – Teams | 4.5 | Power rankings; Team stats table (slot `league-teams`); Injury report |
| – Stats | 2.7 | a row of four mode chips (Stats, Per 36, Advanced, Ratings), a row of filter chips, in Ratings a name search, the table |
| – Awards | 2.4 | MVP, Defensive Player, Rookie, Sixth Man, Most Improved races; All-Stars; The race column |
| – Playoffs | 1.0–1.5 | before: a line; during: the play-in, the bracket by round; Series previews, Your series stories |
| – History | 1.6–2.2 | Season by season (each row opens the season sheet), Hall of Fame, Records, Career points; slot `league-bottom`: Yearbooks, Hall of Fame plaques, Scrapbook |
| Moves | chips: Free agents, Trade, Scouting (Draft first during the draft; Re-sign first while re-signing) | |
| – Free agents | 4.1–7.2 | offseason steps; Spend my cap room; cap room / players / min deal; Your cap and contracts; Show and Sort rows; the list |
| – Trade | 3.4 | button Who's selling?, button Find me a trade (both full width, each its own section), Trade: team picker, direction line, verdict, three buttons, You send, They send, picks, the sticky verdict bar |
| – Draft / Scouting | 6.5–9.0 | Your draft board; draft: Trade a pick, on the clock, prospects, draft board, lottery, draft-night column; rest of the year: the class and your picks |
| – Re-sign | 1.2 | offseason steps, contracts up, Done |
| Office | 4.7–4.9, one scroll | Leagues box (with the auto-play line); Meet the owner (slot `office-top`); Challenge (slot `owner-top`); The owner with Goals; Your career (slot `owner-bottom`); Finances; Tickets; Staff and arena; Past seasons; Auto-play; How it works; Your league (League settings, Trade difficulty, backup); Achievements; Commissioner mode; Fan mailbag (slot `office-bottom`) |

Sheets (pop-ups): play, player, box, gbox (another game's box score), season (a past season; slot `history-season`:
In real life, Season in review, yearbook, preseason preview, draft looked back on, What really happened), tlog (results
and head-to-head), prog (development report), cap, strat, settings, sched, live, coach, new; from feature files: room,
leave, lsim (phone), review, hits (history), stscrap, stpv, stser, ststory, stcareer, stplaque, stpress (stories). The
fired sheet replaces all of them.

## 2. Design (written before coding; section 3 onwards is what was built)

**The menu (nav-1).** A Menu button in the top bar, between the record and Play: three bars over the word MENU, 48 px
tall, 48 px wide. It opens a full-height sheet `menu` with the usual Close bar. On top a search box; under it the five
areas as headings in bottom-bar order, each with its rows. A row is a button at least 48 px tall: the name, and under
it one short line where the name alone is not enough. Rows that are pages (a tab or a chip page) are bold; rows that
jump to something inside a page are lighter and indented. The row of the page you are on is marked. A row that does
not apply now stays in the list, greyed, with the reason in its second line, and is not a button (no dead taps).
Typing filters the rows and adds Players (everyone in the league, free agents, prospects) and Teams; a player opens
his page (Back returns to the menu), a team opens its roster.
- Every pop-up's top bar gets a Menu button too (not while coaching a game that is still on, not on the long-sim
  sheet), so the menu is one tap away from a player page or a box score. Opened from a pop-up, the menu has Back to it.
- One registry: `NAV` (array) and `addNav(row)`, on `window.HG`, failure-isolated row by row.
- The menu only navigates: it sets `UI.tab`, `UI.league`, `UI.moves`, `UI.more`, opens a sheet or a home card, and
  scrolls. It never calls `save()` and never touches `G`.

**Office pages (nav-2).** `UI.more` picks one page: Owner (default), Money, Leagues, Settings, Auto-play, Career,
About. Every section and slot of today's Office lands on exactly one of them; each page ends with its own slot
(`office-owner`, `office-money`, …). `office-top` / `office-bottom` stay as the top and end of the Owner page.

**One swipe row (nav-3).** League's, Moves' and Office's page chips become one row (`.subnav`) that swipes sideways,
never wraps, sticks under the top bar, fades at an edge when more chips are off that side, and keeps the chosen chip
in view. Stats' mode chips and its filter chips become swipe rows as well, and the Show / Sort rows get the same edge
fade. On the trade screen the two tool buttons share one line, and the three trade buttons one compact row.

**Getting back (nav-4).** A jump sets the tab and the page chip, then scrolls the section under the sticky top bar and
chip row. Closing the menu changes nothing underneath. Sheet Back / Close rules (H7) are unchanged: a sheet opened from
the menu has Back to the menu.

Changed while building, after looking at the screenshots: a feature that is not on its page right now is left out of
the plain list (it made Home's group mostly grey) and is found, greyed with its reason, by typing; only closed pages
stay greyed in the list. "You are here" sits next to the row's name. The Menu button is 50 px wide. Search results put
pages named for the typed word first, then teams, then players, then pages that only mention it.

## 3. What was built

Code: `app.js` section "navigation" (just above `render()`), `vMore`, the last lines of `vLeague` / `vMoves`, the
`league` / `moves` actions, `render()` and the bar in `vSheet`; CSS in `index.html`; rows at the end of `office.js`,
`history.js`, `ai-stories.js`, `ai-advisors.js`, `phone.js`.

### The registry

```
addNav({ id, area, ord, label, hint, words, page, when, to, go })      // window.HG.addNav; the rows: window.HG.NAV
```
- `id` unique (a second row with the same id replaces the first). `area`: `home | roster | league | moves | more`.
- `ord`: its place inside the area, lower first. Pages are on 0, 10, 20 …; a feature's row takes a number just after
  the page it lives on (History is 60, Scrapbook 68).
- `label`, `hint`: text or `() => text`. `words`: more words the search should find it by.
- `page: true`: a tab or a chip page. Drawn bold, marked "You are here" while it is on screen (`here: () => bool`
  overrides how that is told), and kept in the plain list, greyed, when it is closed.
- `when`: no `when` means always. `() => true` it can be opened; `() => "a sentence"` it cannot, and why; `() => false`
  left out altogether. A page that cannot be opened stays in the list, greyed, with the sentence; a feature that is
  not on its page right now is left out of the plain list, and typing its name finds it, greyed, with the sentence.
  Either way it is a `<div>`, never a button: no dead taps.
- `to`: `{ tab, league, moves, more, ui, sec, hc, sheet }`. `tab` defaults to the area; `league` / `moves` / `more`
  choose the page chip; `ui` is more screen state copied onto `UI` (Stats' mode); `sec` is the part of the page to
  bring up: a CSS selector inside `<main>`, or `"h:Words"` for the section whose heading starts with those words (a
  heading that is not its section's first element is targeted itself: "Goals for" inside The owner); `hc` opens a
  Home card (`UI.hc`) and lands on it; `sheet` (an object or `() => object`) opens a pop-up over the page you are on
  instead of going anywhere, and because the tap came from the menu, that pop-up has Back to the menu (H7).
- `go`: `() => …` for screen state `to` cannot say (a feature's own open flag: `UI.ofSell`, `UI.ofDD`,
  `AD_TF.open`, the summer plan's page for the phase). Runs after `to`, before the screen is drawn. It must not change
  the league.
- Guarded like a slot: a row whose `when`, `label` or `hint` throws is left out; one whose `sheet` throws does nothing;
  one whose `go` throws still goes to its page; each is logged with `featureFailed("menu row <id>")`.
- `navCard(id)`: true while that Home card is on Home (it calls the card's own function), for a card's `when`.
- Also on `window.HG`: `NAV_AREAS`, `MORE` (Office's pages), `navRows()` (rows listed now, in order, with `w` true or
  the reason), `navWhen(row)`, `navGo(id)`, `navFind(sec)`, `navSearch(q, rows)`.

### The menu

- `ACTS.menu` opens `UI.sheet = { k: "menu" }` (full height) with an empty search box. It does nothing while there is
  no league, the fired notice is up, a game is being coached or watched (`coach`, `live`), or a modal sheet is up (the
  long sim; `act()` refuses everything then anyway). The button: `.top .menu` in the top bar, and `.shb-menu` in every
  pop-up's bar except `menu`, `coach`, `live` and modal ones.
- Search (`#navq`, a text box so `renderKeepTyping` keeps it; a plain `render()` puts the focus and caret back too):
  an `input` listener redraws only `#navlist` (`navListDraw()`, which also starts the list at its top, since the menu
  may have been scrolled far down), so the keyboard stays. Every typed word must be found. Capitals and accents are
  ignored (`navNorm`), and so are apostrophes (straight or curly, as the iPhone types them) and full stops
  (`navKey`). Order: pages whose own name has a word starting with the first typed word; teams (region, name, short
  name; from 2 letters); players (everyone in `G.players` with `tid >= -2`: rostered, free agents, prospects; a name
  starting with what was typed first, then by overall; the best 12, with a count when there are more); then pages
  that only mention it in their line or words.
  - A team or a player is found by the start of a word of its name (`navParts`): "la" finds the Lakers and LaMelo
    Ball, not Atlanta. A name's words are split at spaces and hyphens, and also at an apostrophe or a full stop inside
    a word, so O'Neal is found by "o'neal", "o’neal", "oneal" and "neal"; Gilgeous-Alexander by "gilgeous-alexander",
    "gilgeous alexander", "alexander" and "gilgeousalexander"; J.R. Smith by "j.r.", "jr" and "jr smith".
  - A page is found by any part of its name, line, words or area; a hyphen in it may be typed, left out or typed as
    a space ("auto-play", "autoplay", "auto play"; "whos selling" finds Who's selling?).
  - A player opens his page (Back returns to the menu with the search as it was); a team opens its roster
    (`ACTS.navteam`). Clear empties the box in place; the keyboard's Search key puts the keyboard away.
- A jump (`navGo`): closes the sheet, sets the tab and chip, `UI.viewTid = null`, starts the page at the top, and if
  the row names a part of the page sets `UI.navTo = { sec, until: now + 1500 ms }`. `render()` ends with `navLand()`:
  the part is scrolled to `top bar + chip row + 10 px` and gets `.nav-hit` (a 1.6 s tint, not with reduced motion).
  Pages that draw themselves again a moment later (a kept piece read from storage) land again inside those 1.5 s; any
  touch, wheel or click ends it.
- A row whose `to.tab` is not one of the five areas goes to its own area (never a blank tab).
- Double taps (`NAVQUIET`, `NAV_QUIET_MS = 400`): a tap in the menu changes the screen at once, so the second tap of a
  double tap would land on whatever is then under the finger (a triple tap on Play games played a game; a double tap
  on the menu's Close opened Play behind it; a double tap on a pop-up's Menu button tapped the menu's first row). A
  click listener in the capture phase swallows real taps (`event.isTrusted`) for 400 ms after a tap on any Menu
  button and on a row, Back or Close of the menu; the search box and Clear do not start the wait. Clicks made by code
  (`el.click()`, as the tests' helpers do) are never held back.
- Nothing is saved: `UI.more`, `UI.navQ`, `UI.navTo`, `UI.navRows` and the swipe positions (`SWX`) are screen state. No
  save shape change, so no `MIGRATIONS` step. No data leaves the page: the search is a filter over `G`.

### Every row (84), and what it reaches

"h:" is a section found by its heading. Bold rows are pages. The number after the id is `ord`.

| Area | Row (id) | Goes to | Not offered when (the reason shown) | File |
|---|---|---|---|---|
| Home | **Home** (`home`, 0) | home | – | app.js |
| Home | Play games (`play`, 10) | pop-up play | – | app.js |
| Home | Schedule and results (`sched`, 20) | pop-up sched | No games yet this season. | app.js |
| Home | Last games (`home-last`, 30) | home › h:Last games | You have not played a game yet. | app.js |
| Home | Team leaders (`home-leaders`, 40) | home › h:Team leaders | Back when the season starts. | app.js |
| Home | Trade offers (`home-offers`, 50) | home › h:Trade offers | No team has an offer for you right now. | app.js |
| Home | Face the press (`hc-press`, 61) | home › card press | Reporters only come after a big moment. | ai-stories.js |
| Home | Locker room (`hc-locker`, 62) | home › card locker | Nobody is asking for a word right now. | ai-advisors.js |
| Home | Trade deadline: buy, sell or hold? (`hc-deadline`, 63) | home › card deadline | Shows in the weeks before the trade deadline. | ai-advisors.js |
| Home | Your playoff series (`hc-series`, 64) | home › card series | Shows while you are in the playoffs. | ai-stories.js |
| Home | Your next game (`hc-tonight`, 65) | home › card tonight | Shows while you have a game coming up. | ai-advisors.js |
| Home | Season preview (`hc-preview`, 66) | home › card preview | Shows in the first two weeks of a season. | ai-stories.js |
| Home | This season's yearbook (`hc-yearbook`, 67) | home › card yearbook | Offered when a season has ended. | ai-stories.js |
| Home | Retiring this year (`hc-retiring`, 68) | home › card retiring | Shows after a season, when a notable player retires. | ai-stories.js |
| Home | Around the League (`home-around`, 80) | home › h:Around the League | – | app.js |
| Home | Ask your assistant GM (`home-ask`, 85) | home › h:Ask your assistant GM | – | app.js |
| Home | News (`home-news`, 90) | home › h:News | – | app.js |
| Roster | **Roster and lineup** (`roster`, 0) | roster | – | app.js |
| Roster | Team strategy (`strat`, 10) | pop-up strat | – | app.js |
| Roster | Cap and contracts (`cap`, 20) | pop-up cap | – | app.js |
| Roster | Player development (`prog`, 30) | pop-up prog (sets `UI.progPending = false;`) | The first report comes before your second season. | app.js |
| Roster | Results and head-to-head (`tlog`, 40) | pop-up tlog | – | app.js |
| Roster | Team stats (`teamstats`, 50) | pop-up hits | Shows once this season's games have been played. | history.js |
| Roster | The real team that season (`realteam`, 55) | roster › .hi-rr | Only for seasons with a real roster to compare. | history.js |
| Roster | Franchise legends (`legends`, 60) | roster › .hi-leg | Shows once your players have played for you. | history.js |
| Roster | Playoff history (`pohist`, 65) | roster › .hi-ph | Shows after your league's first playoffs. | history.js |
| Roster | Franchise story (`frstory`, 70) | roster › .st-fr | Offered once your team has three seasons behind it. | ai-stories.js |
| Roster | Franchise history (`fran-hist`, 80) | roster › h:Franchise history | Shows after your first season. | app.js |
| League | **Standings** (`standings`, 0) | league › standings | – | app.js |
| League | **Scores** (`scores`, 10) | league › scores | – | app.js |
| League | **Teams** (`teams`, 20) | league › teams | – | app.js |
| League | Team stats for every team (`league-teamstats`, 22) | league › teams › .hi-ts | Shows once this season's games have been played. | history.js |
| League | Injury report (`injuries`, 26) | league › teams › h:Injury report | Nobody is injured right now. | app.js |
| League | **Player stats** (`leaders`, 30) | league › leaders › {"pmode":"stat"} | – | app.js |
| League | Stats per 36 minutes (`stats-p36`, 31) | league › leaders › {"pmode":"p36"} | – | app.js |
| League | Advanced stats (`stats-adv`, 32) | league › leaders › {"pmode":"adv"} | – | app.js |
| League | Player ratings (`stats-rat`, 33) | league › leaders › {"pmode":"rat"} | – | app.js |
| League | **Awards** (`awards`, 40) | league › awards | – | app.js |
| League | All-Stars (`allstars`, 42) | league › awards › h:All-Stars | Named at mid-season. | app.js |
| League | The race column (`racecol`, 44) | league › awards › h:The race column | Written during the regular season. | ai-stories.js |
| League | **Playoffs** (`playoffs`, 50) | league › playoffs | – | app.js |
| League | Series previews (`serprev`, 52) | league › playoffs › h:Series previews | Shows while a playoff series is being played. | ai-stories.js |
| League | Your series stories (`serstory`, 54) | league › playoffs › h:Your series stories | Shows after you finish a playoff series. | ai-stories.js |
| League | **History** (`history`, 60) | league › history | – | app.js |
| League | Season in review (`review`, 61) | pop-up review | Ready when your first season ends. | history.js |
| League | Hall of Fame (`hof`, 62) | league › history › h:Hall of Fame | Nobody has been voted in yet. | app.js |
| League | Records (`records`, 63) | league › history › h:Records | – | app.js |
| League | Career points (`career-pts`, 64) | league › history › h:Career points | – | app.js |
| League | Yearbooks (`yearbooks`, 66) | league › history › h:Yearbooks | None yet. One can be written when a season ends. | ai-stories.js |
| League | Hall of Fame plaques (`plaques`, 67) | league › history › h:Hall of Fame plaques | Nobody has been voted in yet. | ai-stories.js |
| League | Scrapbook (`scrapbook`, 68) | league › history › h:Scrapbook | – | ai-stories.js |
| Moves | **Free agents** (`fa`, 10) | moves › fa | – | app.js |
| Moves | The list of free agents (`fa-list`, 11) | moves › fa › h:Free agents | – | app.js |
| Moves | Spend my cap room (`fashop`, 12) | moves › fa › h:Spend my cap room | Offered in free agency and during the season, while free agents are asking a price. | ai-advisors.js |
| Moves | **Trade** (`trade`, 20) | moves › trade | – | app.js |
| Moves | Who's selling? (`sellers`, 22) | moves › trade › .of-sell (sets `UI.ofSell = true;`) | Trading reopens after the playoffs. | office.js |
| Moves | Find me a trade (`findtrade`, 24) | moves › trade › h:Find me a trade (sets `AD_TF.open = true;`) | Trading reopens after the playoffs. | ai-advisors.js |
| Moves | **Scouting** (`draft`, 30) | moves › draft | – | app.js |
| Moves | Your draft board (`draftboard`, 32) | moves › draft › h:Your draft board | Offered when there is a draft class and you hold a pick. | ai-advisors.js |
| Moves | Trade a pick during the draft (`trade-pick`, 34) | moves › draft › .of-dd (sets `UI.ofDD = true;`) | Only while the draft is on. | office.js |
| Moves | Draft lottery (`lottery`, 36) | moves › draft › h:Lottery | Shown during the draft. | app.js |
| Moves | Draft-night column (`draftcol`, 38) | moves › draft › h:Draft-night column | Written once the first round of a draft is done. | ai-stories.js |
| Moves | **Re-sign your players** (`resign`, 40) | moves › resign | Opens after the draft, before free agency. | app.js |
| Moves | Summer plan (`summer`, 45) | moves › .adsuwrap (sets `UI.moves = G.phase === "draft" ? "draft" : G.phase === "resign" ? "resign" : "fa";`) | Offered in the offseason. | ai-advisors.js |
| Office | **Owner** (`owner`, 0) | office › owner | – | app.js |
| Office | The owner's goals (`goals`, 2) | office › owner › h:Goals for | – | app.js |
| Office | Challenge (`chal`, 4) | office › owner › .of-chal | Picked when you start a league. This league has none. | office.js |
| Office | Meet the owner (`meetowner`, 6) | office › owner › h:Meet the owner | left out when it does not apply | ai-advisors.js |
| Office | **Money** (`money`, 10) | office › money | – | app.js |
| Office | Ticket price (`tickets`, 12) | office › money › h:Tickets | – | app.js |
| Office | Staff and arena (`staff`, 14) | office › money › h:Staff and arena | – | app.js |
| Office | Money in past seasons (`money-past`, 15) | office › money › h:Past seasons | Shows after your first season. | app.js |
| Office | Fan mailbag (`mailbag`, 16) | office › money › h:Fan mailbag | – | ai-stories.js |
| Office | **Leagues** (`leagues`, 20) | office › leagues | – | app.js |
| Office | Back up this league (`backup`, 22) | office › leagues › h:Back up | – | app.js |
| Office | Make room so the game can save (`room`, 24) | pop-up room | left out when it does not apply | phone.js |
| Office | **Settings** (`settings`, 30) | office › settings | – | app.js |
| Office | League settings (`rules`, 32) | pop-up settings | – | app.js |
| Office | Trade difficulty (`diff`, 34) | office › settings › h:Trade difficulty | – | app.js |
| Office | Commissioner mode (`god`, 36) | office › settings › h:Commissioner mode | – | app.js |
| Office | **Auto-play** (`auto`, 40) | office › auto | – | app.js |
| Office | **Career** (`career`, 50) | office › career | – | app.js |
| Office | Achievements (`ach`, 54) | office › career › h:Achievements | – | app.js |
| Office | **About the game** (`about`, 60) | office › about | – | app.js |

### What has no row of its own, and how it is reached

- Pop-ups about one player or one game are reached through that player or game, and the menu finds both: **player
  page** (type a name; scouting report, his agent, contract talks, compare, buy / sell / hold, career story, "In his
  words", extension and release live there), **box score** (`box`: Home › Last games or Schedule and results; game
  recap, radio call and film room live there), **another game's box score** (`gbox`: League › Scores), **a past
  season** (`season`: League › History › a season; In real life, What really happened, the yearbook, the preseason
  preview and the draft looked back on live there; Season in review has its own row), **scrapbook piece**
  (`stscrap`), **series preview / story** (`stser`, `ststory`: their rows land on the lists), **career story /
  plaque** (`stcareer`, `stplaque`: Retiring this year, Hall of Fame plaques), **press conference** (`stpress`: Face
  the press), **preseason preview kept** (`stpv`: the season's page).
- **Coach a game, Watch live** (`coach`, `live`): the Play pop-up, which has the row Play games.
- **Another team's roster, Front office line, Trade with them**: League › Teams, or type the team's name.
- Not places to go: `leave` (asked when leaving a league that is not saved), `lsim` (the long-sim progress), the fired
  notice, `new` (no button opens it).
- Home's sections without a row: the owner's goals card (the row The owner's goals goes to Office › Owner, where they
  always are), Coming up (Schedule and results), Player development in the first two weeks (its row opens the full
  report), the Leagues box (Office › Leagues), the backup reminder and the Home Screen tip (cards that come and go;
  Back up this league has a row).
- Slots and what reaches them: `home-top` / `home-bottom` Home; `roster-mine` / `roster-team` Roster and lineup and
  its five feature rows; `player-*`, `compare-bottom`, `deal-box` a player's page; `trade-top` Who's selling?, Find me a
  trade; `trade-team` / `trade-verdict` / `trade-talk` / `trade-bar` / `trade-bottom` Trade; `draft-top` /
  `draft-bottom` Your draft board, Trade a pick, Draft-night column; `resign-top` Re-sign; `fa-top` Spend my cap room;
  `offsteps` Summer plan; `box-bottom`, `live-side`, `coach-side`, `coach-pause` a game; `standings-bottom` Standings;
  `league-teams` Team stats for every team; `awards-bottom` The race column; `league-bottom` Series previews, Your
  series stories, Yearbooks, plaques, Scrapbook; `history-season` a past season; `tlog-bottom` Results and
  head-to-head; `prog-top` / `prog-bottom` Player development; `cap-bottom` Cap and contracts; `play-sheet` Play
  games; `ask-box` Ask your assistant GM; `owner-top` Challenge; `goal-progress` The owner's goals; `office-*` and
  `leagues-box` below; `top-bar`, `start-*`, `fired`, `opp-tag`, `ai-actions` are not places.

### Office's pages (nav-2)

`UI.more`, default `owner`; an unknown value falls back to `owner`. `MORE` holds the keys and chip labels.

| Page (`UI.more`) | Sections, top to bottom | Slots drawn there |
|---|---|---|
| Owner (`owner`) | Challenge (when the league has one); The owner with Goals for the season; Meet the owner | `office-top`, `owner-top`, `owner-bottom` (inside `ownerHtml()`), `office-owner`, `office-bottom` |
| Money (`money`) | Finances; Tickets; Staff and arena; Past seasons (after the first); Fan mailbag | `office-money` |
| Leagues (`leagues`) | Leagues (new league, all leagues, your other leagues, the storage warning, the auto-play line); Back up this league (when it started, where it saves, last backup, Back up now, all leagues in one file) | `leagues-box` (in the box), `office-leagues` |
| Settings (`settings`) | League rules (the League settings button); Trade difficulty; Commissioner mode | `office-settings` |
| Auto-play (`auto`) | Auto-play (1, 5 or 10 seasons; while it runs, how far it is and Stop) | `office-auto` (inside the section) |
| Career (`career`) | Your career; Achievements | `office-career` (at the top) |
| About (`about`) | How it works | `office-about` |

Registrations that moved: office.js "Your career" `owner-bottom` → `office-career`; ai-advisors.js "Meet the owner"
`office-top` → `office-owner` (it is now under the owner's own section, not above it); ai-stories.js "Fan mailbag"
`office-bottom` → `office-money` (still right under Finances, where its "set above, under Finances" line points);
app.js auto-play line: `autoLine()` registered on `leagues-box` and `office-auto`. The old "Your league" section is
split: League settings and Trade difficulty are on Settings (Trade difficulty got the line "How hard other teams
bargain in trades."), the rest is "Back up this league" on Leagues. phone.js's Home Screen tip now says
"Office › Leagues › Back up now", and League › Playoffs says "Office › Settings, under League settings".
Auto-play still sets `UI.tab = "more"` after each season: the screen stays on the Office page it was started from
(Auto-play), which shows the line and the Stop button.

### One swipe row (nav-3)

- `subNav(action, current, tabs)` draws `<nav class="subnav"><div class="subnav-s" data-sw="…">` with the same
  `.chip` buttons as before (`data-a="league" | "moves" | "more"`, `data-k`, `aria-pressed`), so taps and tests that
  click a chip are unchanged. `.subnav` is `position: sticky; top: var(--top-h)`, z-index 4 (the top bar is 5, the
  trade bar 4 at the bottom, a sheet's veil 9). `topHeight()` sets `--top-h` to the top bar's height less 1 px after
  every drawing, on resize and when the fonts have loaded, so the row also sits right under the taller bar when the
  Not saved line is up.
- A swipe row that has already been replaced by a newer drawing reports `scrollLeft` 0 in a late scroll event; the
  listener ignores a row that is no longer on screen (`isConnected`). Without that, a page drawn and left inside one
  frame left "x: 0" remembered for its chip, and the chosen chip (History, About) was out of view on the way back.
- `swipeRows()` (after every drawing): for `.subnav-s`, `.sortbar` and `.chips.sw` it restores the sideways scroll
  remembered in `SWX` (the screen is redrawn whole), brings a newly chosen page chip into view with 40 px to spare,
  and sets `.more-l` / `.more-r` while chips are off that side: a 40 px fade (CSS mask) on that edge.
- A tap on a page chip that changes the page starts it at the top (`league`, `moves`, `more` actions).
- Stats: the mode chips and the filter chips are `.chips.sw` (one row each). Show / Sort (`.sortbar`) behave as
  before and get the fade. Chips stay 44 px tall (H9).
- Trade: `toolRow(slot("trade-top", tid))` wraps the tools in `.tools`: sections that are one button share a line
  (`:has(> .btn:only-child)`), an opened tool takes the full width. The trade's own three buttons are one row
  (`section > .row:has(> [data-a="trade"])`; with commissioner mode's fourth button it wraps).
- Top bar: Menu is 50 x 48 px; the phase line may take two lines next to it and breaks only between its parts
  ("Free agency day 3 ·" / "$9.8M room"), so the bar is 71 px with a one-line phase and 82 px with two.

### Measured (390x844, Chrome headless)

- Office: one scroll of 4.7 to 4.9 screens before. Now, in a second season with a challenge: Owner 1.14, Money 1.59,
  Leagues 1.0, Settings 1.0, Auto-play 1.0, Career 1.56, About 1.0 screens.
- League's page chips: two rows (94 px, scrolling away) before; one sticky row of 59 px now (589 px of chips in a
  390 px row; Office's are 594 px).
- Trade: the Trade heading at 305 px and You send at 565 px before; 226 and 443 px now.
- The menu: 84 rows in the registry. In a 2016 league after 20 days 56 are buttons, in free agency 63; the plain list
  shows the buttons and the closed pages (Re-sign your players outside its phase).
- Top bar at 390 px: badge 44, record and phase 151, Menu 50, Play 81 to 85 px, three 10 px gaps, 16 px sides.

### Tests

- Added by the re-check, in the same two files: names with an apostrophe, a hyphen or full stops however they are
  typed (138 searches), the curly apostrophe typed in the box, pages with or without their marks, the list starting
  at its top after scrolling and typing, the box keeping the keyboard through a redraw, double and triple taps with
  real touch taps (Play games, four pages, the menu's Close, a pop-up's Menu button), a row naming a tab that does
  not exist (menu); a chip row drawn and left inside one frame (pages).
- `tests/fix-nav-menu.mjs` (about 120 s): no menu before a league; the button on all five tabs (sizes, no overlap, no
  sideways scroll); areas, row sizes, no dead taps; every tab, page chip, Stats mode and Office section has a row
  that lands on it; every row is tapped in the regular season, the playoffs, the draft, re-signing and free agency
  and must land (tab, bottom bar, chip in view, section under the bars, pop-up with Back to the menu) or, when it
  does not apply, be found greyed with its reason by typing; the walk changes nothing in the league and saves
  nothing; search for a rostered player, a free agent, a prospect, a name without its accents, a team and a page;
  open and close leaves page and scroll; from a pop-up and Back; not while coaching; rows that throw; dark mode.
- `tests/fix-nav-pages.mjs` (about 30 s): Office's seven pages, every old section and control on exactly one, page
  lengths, nothing under the bottom bar, the auto-play line, screen state only, reload; the swipe rows (one row, 44 px,
  fade, chosen chip in view, remembered scroll, sticky also under a taller top bar); Stats rows and Show / Sort; no
  sideways scroll anywhere; the trade screen; chip row and trade bar together; dark mode; saves made by old/v20 and
  old/v21 (regular season and re-signing) open on the new navigation, every row that applies lands and the save is
  untouched; an invented league in its fantasy draft; the storage row.
- `tests/lib.mjs`: `officePage(page, sub)` and `menuGo(page, id)` for tests that go somewhere the way the player does.
- Updated to go to the right Office page: t3 (Money), t4 (every page drawn; Auto-play), t5 (Leagues, Settings,
  Career), t6 (Leagues), t7 and t13 (Settings), t23 (Leagues), t31 (each page's slots, and no other page's), mig
  (every page and the menu on a v20 save), office-owner (Owner and Career; a throwing owner section leaves the rest of
  Office standing), office-chal (Owner, Career), engine-auto (started from Auto-play, another league opened from
  Leagues; it now also checks the line on Auto-play), phone-saves / phone-files (Leagues), phone-app (the tip's new
  path), stories-voices and fix-aiplumb-keep (Money), stories-review (every page's width), advisors-owner (the box
  right under the owner's section, on Owner only), advisors-oldsave (every page), fix-integ-backup (Leagues),
  fix-office-words (Owner).

### Not done, and why

- The iPhone back swipe still does nothing (H7 left it out; it needs browser history entries).
- Safe-area insets (the Home Screen app's notch and home bar): not seen on a real iPhone, but checked in the re-check
  with Chrome's own override (`Emulation.setSafeAreaInsetsOverride`, 59 px on top, 34 px at the bottom): the top bar
  is 130 px with the notch above it, `--top-h` is 129 px and the chip row sits at 129 to 188 px; the menu starts under
  the notch (bar 64 to 121 px, search box 121 to 186 px, both staying put while the list scrolls); the trade bar ends
  at the bottom bar (755 px). The chip row uses the same `max(16px, env(safe-area-inset-*))` sides as the page.
- Roster (2.6 to 3.1 screens) and League › Teams (4.5) are still long pages; their sections have rows that jump to
  them. Home stays one page, as asked.
