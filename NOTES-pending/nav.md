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
