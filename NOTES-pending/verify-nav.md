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
  there, so the Home Screen app's notch and home bar were not seen; the CSS follows the page's own inset rules.
- The four findings are one commit: they were built together and only make sense together.
