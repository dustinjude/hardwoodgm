# Navigation group (nav-1 to nav-4)

Not verifier findings: Dustin's own asks after seeing the new game at phone size ("The menu and navigation could be
better", and "Use basketball-GM as a reference for game navigation"). Only the idea was taken from that game, from
general knowledge (one menu on every screen, each thing its own page, find by typing); nothing of it was opened or
copied, and every label is our own. The full write-up, with every row, is `NOTES-pending/nav.md`. Branch `fix/nav`.

Commits: `619c73a` built the four together (the menu's rows point at the Office pages and the chip row, so they could
not be tested apart); `e688262` added the follow-ups listed under each finding and the notes; `c093b8b` is the search follow-up.
The first commit carries the co-author line the task text asked for; the later ones carry the session's own.

## nav-1 [must] One menu of every page, with search
- Cause: five tabs, chip rows inside them, and features deep in long pages or behind buttons; no list of what exists
  and no search.
- Fix: a Menu button in the top bar (50 x 48 px, between the record and Play) and in every pop-up's bar. It opens a
  full-height menu: a search box, then every page and feature under Home, Roster, League, Moves, Office. Rows come
  from one registry (`NAV`, `addNav`, on `window.HG`): 52 rows in app.js, 6 in history.js, 14 in ai-stories.js, 8 in
  ai-advisors.js, 3 in office.js, 1 in phone.js. A row goes to its tab and page chip, brings its section up under the
  top bar, opens a Home card, or opens its pop-up with Back to the menu. A row that does not apply now is never a
  button: a closed page stays in the list greyed with the reason; a feature that is not on its page now is found by
  typing, greyed, with the reason. Search also finds players (rostered, free agents, prospects; accents optional) and
  teams. The menu only sets screen state; it never touches the league or saves. No menu before a league exists, while
  coaching or watching a game, during a long sim, or on the fired notice.
- Follow-ups in `e688262`: search puts pages named for the typed word first, then teams, players, and pages that only
  mention it; the keyboard's Search key puts the keyboard away; rows "The list of free agents" (past the offseason
  steps) and "Make room so the game can save" (only while saving fails).
- Follow-up in `c093b8b`: a team or a player is found by the start of a word of its name ("la" listed Atlanta,
  Cleveland and Portland before; now the Lakers, the Clippers and LaMelo Ball). Pages are still found by any part.
- Test: `tests/fix-nav-menu.mjs`. Measured: 84 rows; in a 2016 league after 20 days 56 are buttons (7 pop-ups, 29
  sections), in the playoffs 55, the draft 65, re-signing 63, free agency 63; every one tapped lands. The walk of all
  five phases leaves the league identical and fires `save` 0 times.

## nav-2 [must] Office and the other long pages become pages you go to
- Cause: Office was one scroll of 4.7 to 4.9 screens with fifteen sections.
- Fix: `UI.more` chooses one of seven pages: Owner (default), Money, Leagues, Settings, Auto-play, Career, About.
  Every section, control and slot of the old Office is on exactly one. New slots `office-owner`, `office-money`,
  `office-leagues`, `office-settings`, `office-auto`, `office-career`, `office-about`; `office-top` / `office-bottom`
  remain as the Owner page's top and end. Moved registrations: Your career (`owner-bottom` to `office-career`), Meet
  the owner (`office-top` to `office-owner`, now under the owner's section), Fan mailbag (`office-bottom` to
  `office-money`), the auto-play line (also on `office-auto`). "Your league" is split into Settings (League rules,
  Trade difficulty) and Leagues (Back up this league). Two pointers on screen were reworded to the new places
  (phone.js's Home Screen tip, League › Playoffs). Home stays one page; its sections have menu rows.
- Test: `tests/fix-nav-pages.mjs` (17 sections and 15 kinds of control each on exactly one page), t31 (each page
  draws its own slots and no other page's), and every older test that went to Office now goes to the page the player
  would. Measured: Owner 1.14, Money 1.59, Leagues 1.0, Settings 1.0, Auto-play 1.0, Career 1.56, About 1.0 screens.
- Not saved: `UI.more` is screen state, so no migration. Saves from old/v20 and old/v21 open on Owner (pages test).

## nav-3 [should] One tidy row, and the content starts higher
- Cause: League's seven chips wrapped to two rows (94 px) and scrolled away; the trade screen stacked two full-width
  buttons and a wrapped row of three above the trade.
- Fix: `subNav()` draws the page chips of League, Moves and Office as one row that swipes sideways, never wraps,
  sticks under the top bar (`--top-h`, measured after every drawing, so also under the Not saved line), fades at an
  edge while chips are off that side, brings a newly chosen chip into view and remembers where it was swiped to.
  Stats' mode and filter chips are swipe rows; Show / Sort get the same fade. A page chip tapped opens its page at
  the top. Trade: the two tool buttons share a line (`.tools`), the three trade buttons are one row.
- Follow-up in `e688262`: the phase line next to the Menu button wraps only between its parts.
- Test: `tests/fix-nav-pages.mjs`. Measured: one 59 px row (589 px of chips in 390); stuck within 1 px of the top bar
  at scroll 700, and under a 147 px top bar; Trade heading 305 to 226 px, You send 565 to 443 px; with a trade being
  built the chip row ends at 129 px and the trade bar starts at 700 px.

## nav-4 [should] Getting back
- Fix: a jump sets the tab (the bottom bar follows), the page chip (scrolled into view) and the scroll (the section
  10 px under the top bar and chip row, landing again for 1.5 s if the page redraws itself). Closing the menu (Close,
  a tap outside, Escape) changes nothing underneath: same page, same scroll. H7's rules are untouched: a pop-up
  opened from the menu has Back to the menu; the menu opened from a pop-up has Back to that pop-up at the same place.
- Test: `tests/fix-nav-menu.mjs` (scroll 640 before and after; Back to a player page at scroll 350; Back to the menu
  with the search as typed).

## Runs
- Full regression, `CHROME=/opt/pw-browsers/chromium PORT=4100 JOBS=2 RETRY=1 node tests/run-all.mjs`: 111 of 111 passed
  in 8.7 min on `e688262`'s tree, and again on the final tree (`c093b8b`): 111 of 111 in 8.5 min, no retries. In the first of the two runs office-teams ("offers come from teams that value the player highly") and fix-office-roster ("your roster
  is over 15 after your first pick") each failed once under the parallel load and passed on the retry; run alone three
  times afterwards, both passed every time. Both are the occasional failures already written down in verify-office.md
  and verify-integ.md; neither goes near the navigation.
- Before any test was updated, the same run had 96 of 109 passing: the 13 that failed all looked for something on the
  one-scroll Office (t6, t7, t13, office-owner, office-chal, engine-auto, stories-voices, phone-saves, phone-files,
  phone-app, advisors-owner, fix-aiplumb-keep, fix-integ-backup). Tests that still passed but no longer did what they
  meant (t3, t4, t5, t23) were sent to the right page as well.
- Old saves: `ONLY=mig,t26,t27` pass, `node tests/mig.mjs 4121` (a v21 save in the regular season, the draft and
  re-signing: the menu draws 58, 63 and 61 rows) passes, plus the v20 / v21 part of `fix-nav-pages`. `phone-jsc` (the
  game headless, with page stubs) passes.
- The live game's version: `origin/main` unpacked into the scratch folder and served on 4120 for one probe (not a test in
  the repo: `old/` has no copy of main). Saves made there in the regular season, the draft and re-signing open here
  with the Menu button, Office on Owner with all seven pages drawn, 57 / 64 / 61 menu rows, every row that applies
  landing (56 / 63 / 61), the save untouched and no page errors.

## Honest notes
- Screens were checked in headless Chrome at 390x844, light and dark, not on a real iPhone. Safe-area insets are 0
  there by default; the re-check below looked at the notch and home bar with Chrome's safe-area override.
- The four findings are one commit: they were built together and only make sense together.

## Re-check (a second pass by a fresh pair of eyes)

Every finding was run again against the fixed game, the diff was read, and the fix was pushed at: old saves, new
leagues in 1990 and 2026 and an invented league with a fantasy draft, every phase, real double taps, odd searches,
dark mode, a notch. Commits `03bd1f5`, `d8e1e62`, `28ae51b` and the one that carries these notes.

### What held
- nav-1: 84 rows. Walked with real taps from a scrolled Home in ten steps of three leagues (1990 Kings, 2026 Suns,
  an invented league from its fantasy draft: day 0, day 30, playoffs, draft, re-signing, free agency, the next season):
  every row that is a button landed (45 to 66 buttons a step), no greyed row's reason was untrue (its page was opened
  by hand and the part it names was looked for), the league was byte-for-byte the same after each step and nothing
  was saved. No row calls Claude (0 requests over three phases). Every pop-up kind, Home card and slot has a row or
  a line in nav.md. A row that throws in `label`, `when`, `hint`, `sheet` or `go` leaves the menu standing.
- nav-2: the old Office (the branch before the change, served on the same origin so it read the same save) against
  the seven pages, in the regular season with commissioner mode on and in free agency: all 13 / 14 sections and every
  control are on exactly one page; the only words gone are the heading "Your league". Old Office 5.25 to 5.33
  screens; now 1.0 to 1.65.
- nav-3: on every other page (Home, Roster, League x 7, Moves x 4, Trade with both tools open; five phases) no line of
  text and no control was lost against the branch before. Trade heading 295 to 210 px, You send 548 to 409 px,
  Standings 197 to 142 px. With trading shut in the playoffs the heading is 6 px lower than before (153 against
  147): the phase line takes two lines next to the Menu button there, so the top bar is 82 px, not 71.
- nav-4: tested by the group's own tests; held in the walk (bottom bar, chip, scroll after every jump).
- Saves made by the live game (`origin/main`, served for the probe) in the regular season, the draft and re-signing
  open with 57 / 61 / 59 rows landing and the save untouched. v20 and v21: `mig`, `t26`, `t27`, `fix-nav-pages`.
- 320, 360, 375 and 430 px wide: no sideways scroll, Menu and Play do not touch. A desktop window and a phone held
  sideways draw the chip row and the menu inside the page's width.
- With a notch and a home bar (Chrome's safe-area override, 59 px and 34 px): top bar 130 px, chip row 129 to 188 px,
  the menu starts under the notch and its search box stays put, the trade bar ends at the bottom bar.
- Menu: drawing Home with the menu open takes 9 to 13 ms (4 to 5 ms without); working out the rows 2 to 6 ms; six
  searches 12 to 15 ms.
- The new tests fail on the code before the change (no menu, no pages), and no older test was weakened: the two
  whose meaning changed (advisors-owner, office-owner) check more than before.

### What was wrong, and is fixed
- Search (nav-1). A name with an apostrophe, a hyphen or full stops could not be found as written: "d'angelo",
  "o'neal", "gilgeous-alexander", "al-farouq aminu" and "j.r." found nobody, and an iPhone types a curly apostrophe.
  Cause: the name was split at those marks but the typed word was not. Fix: `navKey` / `navParts` (nav.md); pages
  too ("whos selling", "autoplay", "allstar"). A lone apostrophe listed 14 pages; now nothing. Test: 138 searches
  over 18 names in `fix-nav-menu` (6 with each mark), one typed in the box. Probe: 0 of 40, 10 and 65 marked names
  missed in 2016, 1996 and 2026, typed seven ways each. `03bd1f5`.
- Search (nav-1). After scrolling the menu down, typing showed the end of what was found (the first result 283 px
  above the box). Fix: the list starts at its top on every change and on Clear. `03bd1f5`.
- Search (nav-1). A plain redraw while typing (the Not saved line appearing, a theme change) took the keyboard
  away. Fix: `render()` puts the focus and caret back in `#navq`. `d8e1e62`.
- Double taps (nav-1, nav-4). The first tap changes the screen at once; the second landed on whatever was then
  under the finger. With real touch taps 60 ms apart, 54 of 252 rows over four phases ended somewhere else (a
  player's page, a box score, another team's roster), and a triple tap on Play games played a game: the menu
  changed the league. A double tap on the menu's Close opened Play behind it; on a pop-up's Menu button it tapped
  the menu's first row. Fix: real taps are ignored for 400 ms after a tap on a Menu button, a row, Back or Close of
  the menu (`NAVQUIET`). After: 0 of 244. `03bd1f5`, `28ae51b`.
- Chip row (nav-3). A page with the chip row drawn and left again inside one frame (a jump, then a redraw) left
  "scrolled to 0" remembered for its chosen chip: History sat at 500 to 573 px and About at 512 to 578 px on a
  390 px screen, off the edge. It showed up as 11 failed landings in the walk (Scrapbook, plaques, series stories).
  Cause: the replaced row's late scroll event reads 0. Fix: a row that is no longer on screen is ignored. `03bd1f5`.
- A row naming a tab that does not exist drew a blank screen with no tab marked; it now goes to its own area.
  `03bd1f5`.
- The start screen's line about rules now says "Office › Settings, under League settings", like League › Playoffs.

### Still open
- Not seen on a real iPhone. The back swipe still does nothing (H7 left it out).
- The phase line takes two lines in the playoffs and in free agency, which costs 11 px of every screen then.
- Double taps are held back only around the menu. Elsewhere in the game a double tap can still land on what the
  first tap drew (the bottom tabs, a pop-up's Close); that was so before this group and is not the menu's doing.
- Two older tests failed once each under the parallel load and passed on the retry; neither goes near the menu.
  `phone-sims` ("part way through, the sheet shows the day and the record": it looks 150 ms after the sim starts and
  needs a day to be done by then), alone 3 of 3. `advisors-draft` ("on the clock: first name left not highlighted
  with a draft button"), alone 7 of 7.

### Runs
- Full regression, `CHROME=/opt/pw-browsers/chromium PORT=4100 JOBS=2 RETRY=1 node tests/run-all.mjs`, twice: on
  `28ae51b`'s tree 111 of 111 in 9.2 min (phone-sims on its second try); on the final game code (`65d25a0`) 111 of
  111 in 9.2 min (advisors-draft and fix-nav-pages on their second try).
- fix-nav-pages failed there on its own first check ("a league in its second season, with a challenge"): its league
  set-up left a 16-man roster after the draft about one run in seven (2 of 14), so the season did not start. The
  set-up now lets the lowest-rated go first, as `tests/home-cards.mjs` does: 24 of 24 set-ups reach the second
  season, and the test passed 3 of 3 alone afterwards. No check was changed.
- Old saves on the final tree: `ONLY=mig,t26,t27` pass, `node tests/mig.mjs 4121` passes (63 and 61 menu rows in the
  draft and re-signing), `phone-jsc` passes.
- New checks against the code before each fix: the 2 chip checks in fix-nav-pages and 13 checks in fix-nav-menu
  failed on `3870286`'s app.js (run with that file put back); the Menu-button double tap failed on `d8e1e62`'s; the
  redraw-while-typing check was written after its fix, and the probe before it showed the box without the keyboard.
- Screenshots (390x844): `scratchpad/shots/fix/nav/re/` (light `NN-*.png`, dark `d-*.png`, states `s-*.png`, with a
  notch `z-*.png`, after the fixes `final-*.png`).

