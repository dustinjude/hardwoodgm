# Integration (after merging the six builders)

To be folded into NOTES.md with the other stage entries. One entry per item of the cross-area list (sections A and B):
cause, fix, test.

## A. Tests failing or flaky on the merged game

### 1. office-picks failed ("the box lists picks coming up", then a throw at the tap)

- Cause: the test drew Moves > Draft right after a whole season played inside one `page.evaluate`, then tapped "Trade a
  pick" at once. Since the merge the story and advisor features on that screen read what they kept (KEEP, IndexedDB);
  those reads were queued during the sim and answer just after it, and each answer redraws the screen
  (`stRender`, ai-stories.js) two or three times within about 100 ms. The tap landed on a button that was replaced under
  it (sometimes Puppeteer threw "Node is detached", sometimes the tap did nothing). The game is right: a person cannot
  tap that fast, and the redraw keeps what is typed and focused.
- Fix: `settle(page)` in tests/lib.mjs waits until `#app` has gone 250 ms without a full redraw (at most 5 s).
  office-picks waits for it before and after the tap. No check changed.
- Test: office-picks passes 8 runs in a row.

### 2. phone-saves failed ("Try saving again works once there is room")

- Cause: a refused save stops auto-play by setting `UI.autoN = null`, but the season under way is still played to its
  end (by design: "auto-play stops after the current season"). From that moment the rest of the season looked
  hand-played to the one-time sheets: history's Season in review opened in the middle of the auto-played draft (a toast
  redraws), and the development report was queued behind it. On the phone branch alone only the development report
  queued, and the test's Fix it tap replaced it; with history merged, closing the room sheet uncovered the queued
  report. So the player saw two pop-ups for a season he never played by hand.
- Fix (app.js, auto-play): `AUTO.on` is true while `autoSeason()` runs (try/finally) and `autoBusy()` =
  `UI.autoN || AUTO.on`. The development report (`develop()` and `render()`) and Season in review (history.js,
  `seasonEnd` and `render` listeners) check `autoBusy()` instead of `UI.autoN`. A season auto-play plays never opens
  them, whether the run ended normally or on a refused save; both stay one tap away (Development report, History).
- Test: phone-saves passes; engine-auto, history-review, advisors-prog, phone-sims, t24, t31 still pass.

### 3. advisors-gm failed (a throw at advisors-gm.mjs:37: no call was sent)

- Cause: the same redraw as item 1, on Home. The test typed its question right after `newGame` and ten days played in
  one `page.evaluate`; the screen was redrawn as the kept pieces were read, between Puppeteer finding the question
  field and focusing it, so the keys went nowhere and Ask said "Type a question first." (5 runs in 6 failed here.)
  The game keeps a question being typed through a redraw (`stRender` saves the value, focus and selection), so a
  person is not affected.
- Fix: the test's `ask()` waits for `settle(page)` before typing.
- Test: advisors-gm passes 8 runs in a row.

### 4a. office-contracts flaky (a throw at office-contracts.mjs:105)

- Cause: the test needs two of the Lakers' players in their last season (one to extend, a second for "a star on a
  losing team can say no"), and the old saves one more. Contract lengths are random: over 40 new 2016 Lakers leagues
  the team had 1 to 9 expiring players (one league in 40 had a single one), and the refusal check also needs an id
  that is not a multiple of 3. With none left, `p` was undefined and the page script threw. The game is right.
- Fix: when nobody fits, the test puts a player of the team in his last season for that check (and back afterwards);
  the same for the first extension and the old-save "extensions work" check. The checks themselves are unchanged.
- Test: 8 runs in a row pass, and a copy of the test with every expiring contract pushed a year out passes.

### 4b. stories-career flaky ("a kept record holds his league rows…", or a throw at the plaque)

- Cause, two ways, both from random retirements (the engine's new retirement odds: a veteran under contract may play on):
  1. 2 runs in 12: no one retiring after 2015–16 met the Hall of Fame bar (17,000 points, an MVP or 4 All-League),
     so History had no plaques and the plaque checks failed, then a throw.
  2. 1 run in 12: the top-scoring retiree (Paul Pierce) had no league row for the season (a row is written only for
     a player with games who is on a team when the season ends), so his kept record rightly had none.
- Fix: the record checked is the top scorer among retirees with a league row; and if nobody entered the Hall of
  Fame, the test plays on the way auto-play does (`autoSeason`) until someone does (a new check says so). The checks
  are unchanged.
- Test: 10 runs in a row pass; a copy that empties the Hall of Fame first plays one more season and passes.
