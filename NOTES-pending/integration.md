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
- A second cause showed up in 3 runs of 8 once the first was fixed: history's Season in review is a sheet shown once,
  on the first render in the draft with no sheet open, and the test's own `UI.sheet = null; render()` could be that
  render, so the tap went into the review sheet. The test now closes a sheet that opens on that render, as the
  player would. (The game is right: the review is meant to greet the draft once.)
- Test: office-picks passes 10 runs in a row.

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

### 5. Known flakes: t17, t19, t31, advisors-summer

All four were tests assuming something random always happens; the game is right in each case.

- **t17** (coach mode): it coached ORL's game on day 4 of a 1996 league; with 29 teams ORL has a day off now and then
  (about 1 schedule in 20 on that day), so there was no game to coach. Fix: after the three days, play on (up to 5
  more days) until ORL has a game today (`coachMatch(false)`).
- **t19** (re-sign and free agency, 2003 Magic): line 17 took the best player on the re-sign list, and with random
  contract lengths the list can be empty. Fix: if nobody's contract is up, the best player's contract is made to end
  this season before the draft, so the re-sign step has someone.
- **t31** ("release and sign events"): after the draft the user's team can hold 16, so one release left 15 and the
  signing was refused. Fix: the test first releases (through the game's own two-tap release) down to the roster
  limit `RMAX`, then resets the counters, releases one and signs one; the check is the same (exactly one release
  event, at least one sign event with the same argument types).
- **advisors-summer** ("summer facts wrong", once in 29 runs on the trial merge): the review guessed a player who had
  a price before the draft. Measured over 40 Rockets leagues played to the draft: no expiring player ever had a
  price (`p.ask`) before the draft, but one league in 40 had no contract ending at all, so the facts had no `up`
  players and the check failed. Fix: with fewer than two contracts ending, the next ones are made to end now (after
  the playoffs, before the draft screen), so there is someone to re-sign and someone to let go.
- Test: each of the four passed 8 runs in a row (run together, 4 at a time), and a copy of each with its rare case
  forced (ORL's game removed from that day; every expiring contract pushed a year; a 16-man roster; no contract
  ending) passes.

## B. Engine (P4 play-in, R3 price drops) vs other areas

### 6. Claude recaps called a play-in game a playoff game

- Cause: play-in games are logged with the playoff flag (`po: 1`, day key 999), and the recap facts sent
  `playoffs: !!g.po`.
- Fix: app.js `AIF.recap` sends `playoffs: !!g.po && g.d !== 999, playin: g.d === 999`; kinds/recap.mjs writes
  ", play-in game" (or ", playoffs") after the season.
- Test: fn-claude "recap: a play-in game is called one, not a playoff game" (the formatter for play-in, playoffs and
  neither); engine-playin checks the facts built for a real play-in game (`playin` true, `playoffs` false).

### 7. Every other place that labelled a play-in game as playoffs

Checked: Home's last games, the player's game log, the team results sheet, box scores (`dayName` says "Play-in"),
coach mode (no label), stories' series preview and series story (only real series), history's playoff history (only
series) were already right. Fixed:
- Schedule sheet (app.js `sched`): `g.d === 999 ? " · play-in" : g.po ? " · playoffs" : ""`.
- The `gameBox` event (app.js `simGame`) still told play-in from playoffs by `G.po`, which P4 now sets during the
  play-in, so history's team stats (F12) counted play-in games in each team's playoff totals ("playoffs 2 of 0" in the
  test). It now uses the same `pin` as `gameEnd`.
- Film room facts (ai-stories.js): "… on the road against the Portland Trail Blazers in the play-in".
- Radio call facts (ai-stories.js): "In the play-in." for a play-in game (no series lookup).
- Pregame scouting facts (ai-advisors.js) during the play-in: `series` = "Play-in game: <what is at stake>" from
  `pinWhat()`; kinds/pregame.mjs allows that line 120 characters (it was cut at 80).
- Owner's playoff goals on Home and Office (office.js `OF_goalProg`) said "In the playoffs: play-in"; now "In the
  play-in" (the goal is not met yet).
- Press conference (ai-stories.js `stPressMoment`, found later on the Home screenshot during the play-in): "Face the
  press: Season over: you finished 40–42 and missed the playoffs" showed while the play-in was still to play (no
  series yet). It now waits while the play-in is on unless the team is already out (`G.ures` is set at once when it
  loses), and says "… and lost in the play-in." for a team that went out there. engine-playin checks both (with the old
  code both fail); stories-press passes.
- Test: engine-playin now also checks the schedule sheet (play-in rows say play-in, playoff rows say playoffs), the
  recap and film facts, the team stats (no play-in game in the playoff or regular-season totals), the pregame facts
  and the goal line during the play-in. With the old code the new checks fail (schedule, recap, team stats); with the
  fix they pass, and t28, t29, t30, history-teamstats, history-playoffs, advisors-pregame, advisors-timeout,
  stories-film, stories-radio, office-owner and fn-claude still pass. Phone screenshot looked at:
  shots/integrate/sched-playin.png (rows 83 and 84 "· play-in").

### 8. Advisors quoted the old free-agent odds and a fixed 1.5% price drop

- Cause: `AD_faOdds` (C20) copied the pre-R3 rule for which teams go after a free agent (room and a spot or 3 better
  than their worst). The engine's `aiWants` now also counts a full team that would let a cheap player go, the
  over-the-cap signing and the hold on it for a better player. And C20's odds line, C22's "Who else wants him?" answer,
  C24's talks facts and both prompts (kinds/fashop.mjs, kinds/agenttalk.mjs) said the price drops "about 1.5% a day",
  while R3 drops it about 8% a day for a player asking more than any team can pay.
- Fix: app.js gets three small helpers next to `faDrop`, so there is one source: `faDayOdds(p)` (the day's chance by
  rating; `aiDay` uses it, same numbers), `faHold()` (aiDay's hold), `faDropPct(p)` (8 while he asks more than any
  team can pay, else 1.5, 0 at the minimum; the same test as the contract box's sentence). `AD_faOdds` counts the
  teams `aiWants(t, p, faHold())` says would go for him (inside `withRosters`, for speed) at `faDayOdds`; the words
  come from `AD_dropText` / `AD_dropLine` ("no team can pay what he asks, so his price drops about 8% a day until one
  can"); the fashop facts carry each player's `drop` and the talks facts the number (was true/false). The counts say
  "could sign him" (the over-the-cap signing counts, as in the engine's contract box) instead of "have room".
- Test: advisors-fashop checks for every player in the pool that the odds are aiWants' teams at faDayOdds, that the
  facts' odds and drop are the game's, and the words for a 1.5% player and one nobody can pay (whose price then falls
  8% in a day through `faDrop`), and the agent's "Who else wants him?" answer for both. fn-claude checks both prompts
  print each player's own rate and never a fixed 1.5%. The fn-claude fashop check now reads "7 other teams could sign
  him" (same count, new words). engine-fa, advisors-talks, advisors-summer, advisors-review, advisors-oldsave, t19,
  t30, office-resign pass.

### 8b. Found on the way: a redraw while typing lost the words (C24 counteroffer note, talks words)

- Cause: advisors-talks failed once in a parallel run ("counter facts wrong"): the note typed for their GM (#adctsay)
  was lost. Renders that answer no tap (a kept piece read back in ai-stories.js `stRender`, advisors' practice games,
  draft board and summer plan read back, a Claude reply ending in `aiEnd`) kept only the assistant GM's question
  (#askq); any other text field lost what was typed and its focus (the phone keyboard would close mid-word).
- Fix: app.js `renderKeepTyping()` keeps #askq as before and also whatever text field has the focus (its words,
  focus and cursor); aiEnd, stRender and the three advisors renders use it.
- Test: advisors-talks types half the note, forces such a redraw, types the rest with the keyboard and checks the
  whole note is there and the field still has the focus; it and t30 also wait for the screen to settle before typing
  (as advisors-gm). t29, t30, advisors-gm, advisors-draft, advisors-summer, stories-scrap, stories-preseason,
  stories-yearbook pass.

### 9. Auto-play's roster trim skipped the "Released players are still paid" rule

- Cause: `fillTeams` (inside `fillRosters`) trimmed every roster over 15 by setting `tid = -1` directly; for the
  user's team (auto-play, a new league, the end of a fantasy draft) that skipped office's `release()`, so under the
  rule nothing was owed, an in-season extension (`p.ext`) stayed on the released player, and he stayed in the lineup
  order (`G.order`).
- Fix: the user's trims go through `release()` (dead money when the rule is on, extension and lineup order cleared,
  the `release` event), with a news line when money is owed: "<name> is released to keep your roster at 15. You
  still owe him $2.0M a year through 2017–18." Computer teams' trims are unchanged. With the rule off (every new
  league starts with it off) nothing is owed, as before.
- Test: office-contracts trims a 17-man roster the way auto-play does (`fillRosters(true)`), the lowest-rated player
  carrying an extension, then plays the auto-play season; with the rule on (salary and extension rows owed, payroll
  unchanged, two news lines, still owed after the season) and off (nothing owed); both times the roster is 15, the
  trimmed players are gone from the lineup order and keep no extension. With the old trim all three checks fail
  (extension kept, still in the lineup order, nothing owed). engine-auto, engine-fa, t31, office-chal, office-teams,
  t24, phone-sims, engine-speed, t26, t27, advisors-oldsave pass.

### 9b. Found on the way: engine-fa flaked three ways (one a real rounding bug)

engine-fa failed in about 1 run in 8 here and 2 in 16 on the merge commit itself, three different ways:
- "an over-the-cap signing paid more than $8M" — a real bug. Computer teams checked a signing against the cap with
  the unrounded price (`p.ask`, cents from the daily drop) but paid it rounded to $0.1M (`aiSign`). Young players'
  first contracts have cents, so a payroll of $44.13M plus a $35.86M price fit the $80M cap, was paid $35.9M, left
  the team $30k over the cap, and `sign()` then counted that $35.9M deal as the team's over-the-cap signing (meant for
  $8M at most). Fix: `aiPay(p)` (the price to the nearest $0.1M) is what `aiWants`, `canSign` (computer teams) and
  `aiSign` all use. The user's prices were already rounded (`userAsk`, `askFor`). New check in engine-fa (2b): a free
  agent whose price fits only before rounding is not signed, no team ends over the cap, no over-the-cap signing used;
  with the old rule it fails exactly as described.
- "no team used its over-the-cap signing in two offseasons": measured 0 to 6 teams an offseason over 16 offseasons
  from 2024 (zero in 1 of 16), so two in a row with none happens. The check now counts the test's four offseasons
  (two by hand from 2024, two auto-played from 2016), which it already plays; the intent (computer teams use it) is
  the same.
- "old save: over-the-cap signing did not work" (`can: false`): the v21 save's market had no free agent whose price to
  the user was between $2M and $7.5M. The test now gives the best free agent such a price when none has one (a forced
  copy passes).
- Test: engine-fa passes 28 runs (16 + 12) in a row, 4 at a time.

### Full regression 1: stories-radio flaked once ("the game keeps lines inside the stretch … and drops the rest")

- Cause: the test's stand-in announcer sends a line on every third play of the stretch plus four bad lines, the last
  one at the very end. The game keeps 16 lines at most and stops reading there (`stRadioCheck`); a stretch of more
  than about 45 plays gave 16 good lines before the last bad one was read, so 3 were dropped, not 4. The game is right.
- Fix: the stand-in sends at most ten good lines, and a new check sends 20 good lines and expects 16 kept.
- Test: stories-radio passes 10 runs in a row (11 kept, 4 dropped each time).

### Full regression 2: history-legends flaked once ("retired players kept per franchise: at most the top five …")

- Cause: the check also required retirees from at least five franchises after the 1998 season. Retirement is random
  and rarer with the engine's new odds (P1/R4): 4 to 8 franchises in twelve runs, so 3 runs in 12 failed. And with one
  or two retirees a franchise, the pruning it was named for was never exercised.
- Fix: the season check is now "retired players are kept per franchise" (at least one franchise, 1 to 20 each; Michael
  Jordan is made to retire, so there is always one), and the pruning is checked directly: thirty made-up retirees of
  one franchise through `HI_keep` leave at most twenty, including the top five in each stat.
- Test: history-legends passes 10 runs in a row (14 of 30 kept each time).

### Full regression 4: advisors-fashop flaked ("paper signing differs from the game's rules")

Two test assumptions from before the engine merged, each seen in repeat runs:
- The test's own model of signing a list on paper knew only cap room and minimum deals. Since R3 the game (`AD_faWhy`)
  also lets one signing a list go over the cap through the over-the-cap signing (`ocFits`, up to $8M). When the two
  "fitting" players of the second list together passed the room, the game used it for the second and the test said
  no. A forced case (room $10.5M, prices $8.9M then $7M): game yes/yes, old model yes/no, new model yes/yes. The
  model now allows that one over-the-cap signing a list, by the engine's `ocFits`.
- "second list should be marked short" (1 run in 16): the test dropped the three lowest-rated players for "three roster
  spots", but after the draft the roster can hold 16, which left two spots, so the last signing failed on the roster
  ("your roster would be full") instead of money. It now leaves exactly 12 players.
- Test: advisors-fashop passes 16 runs in a row.

### Full regression 4: engine-playin flaked ("after losing both"; later also "the player's game log does not say play-in")

- "after losing both": the test makes the user's team very weak (every rating 25) and expects it to lose both play-in
  games. Measured: in 60 tries it lost the first every time but won the second twice (2 in 60), so the season was not
  over. Fix: each play-in opponent is also made strong (ratings 95) before the game, so both losses are sure; the
  checks are unchanged.
- "the player's game log does not say play-in" (1 run in 24): the game log read was the best player's, and he had been
  hurt for the play-in game (no row). Fix: the log read is that of the player with the most minutes in the play-in
  game.
- Test: engine-playin passes 16 + 16 runs in a row.

## C. Claude plumbing and stories (second integrator)

### 10. Claude replies leaked into another league opened in the same visit

- Cause: `AI` (stored replies) and `AIO` (their box options) live in memory under keys that mostly do not name the
  league (`recap:2016:0`, `scout:2016:812`, `agent:<pid>:…`). Nothing cleared them when another league came in, so a
  new league's first box score showed the last league's recap (and its Keep button would have saved it there). Stories
  cleared only its own kinds.
- Fix (app.js, Claude features): `aiForget()` drops every reply and box, for every kind, from `loaded()` (opening a
  league, import, cloud restore, startup) and `newGame` (new league, fantasy included), and on `leagueDelete` of the
  league they belong to (`AILG`). A reply still streaming is ignored when it arrives (the stream and `aiEnd` only write
  to the `AI[key]` object they started). Stories' `stDropReplies` keeps only its own state resets.
- Test: new `plumb-replies` (recap and scouting report in league A; a new league has none and offers the button; a
  recap streaming when the player opens league A is not stored; deleting a league drops its replies). It fails on the
  old code at "a new league starts with no stored replies". t29, t30, t31, t5, t23, stories-yearbook/scrap/franchise/
  press, phone-files, advisors-prog/draft pass.

### 11. The keep store gave up on IndexedDB for the whole visit after 2 s

- Cause: `KEEP.open()` cached one promise that resolved false after 2 s; even when the open request answered later,
  every call kept using memory only, so everything kept that visit (scrapbook, yearbook, season snapshot, news lines)
  was lost on reload, silently. A fresh profile's first open can take over 2 s (stories-franchise had a workaround).
- Fix (app.js, KEEP): callers still wait at most 2 s, but the store keeps trying in the background (2, 4, 8, 16 s,
  then every 30 s) and takes a late answer to the first request too. Writes while it is shut are noted (`dirty`,
  `drops`) and written in one transaction when it opens (`flush`): dropped leagues first, then each key's newest value.
  Lists that grow through a visit are joined, not overwritten: `KEEP.merge[kind]` with `keepLines()` for `news` (app.js,
  also fixes `SNEWS.a`) and `summer` (stories, `STSUM.a`), and the cooldown objects for `adv-locker` (advisors). Then
  `keepOpen` fires: stories forgets its cache and reads the draft ranks again, history re-reads retired players and the
  season snapshot, advisors look up kept explanations, boards and plans again, league files re-read the league
  (`ready` cleared), and the screen is drawn once (not under a watched or coached game). A connection the browser closes
  later goes back to retrying. To tell the player: `KEEP.stuck()` (something kept only in memory for over 8 s) fires
  `keepStuck` once, and phone shows a dark header line "Kept pages not stored yet … a backup file keeps them safe now"
  with Back up now and Later; it goes when the store opens. The backup file carries the pieces in memory.
- Test: new `plumb-keep` (three visits in one browser profile: pieces kept normally; a visit where the database does
  not answer: the league plays from memory, the header line shows, a backup file carries the piece, nothing reaches
  IndexedDB; then the database answers on a later try without a reload: the piece is written, a league dropped while
  shut is gone, the news lines are the first visit's then the second's with none twice, the next save keeps them all;
  an ordinary reload finds everything; the joining rule). t31's memory fallback, stories-franchise/review/draft,
  history-review/legends, advisors-locker/summer/draft/prog, phone-files/jsc/saves, t26, t27, mig pass.
  Screenshot: tests/shots/plumb-keep-bar.png.

### 12. Export, backups and the all-leagues file must carry every kept kind

- Checked: no change was needed in the game. `leagueText(id)` adds `KEEP.now(id)` (every record of the league,
  whatever its kind) as `hgKeep`, after `exportLeague` has read the whole league into memory (`KEEP.all`, waiting with
  "Getting the file ready" when needed); the all-leagues file does the same per league; import puts them back with
  `KEEP.restore` (and drops the old ones first on Replace). A 2016 league played through the season kept these kinds:
  adv-locker, career, draftrank, gone, news, realline, scrap, season, summer, tstats; all were in the file. Since item
  11, a store that opens late clears `KEEP.ready`, so the next file reads the league again.
- Test: new `plumb-files`: a recap kept in the scrapbook, the season played to the draft (snapshot made), the league
  saved to a file (every record, as kept) and to an all-leagues file with a second league; each file imported into a
  fresh browser profile: after a reload the scrapbook piece, the season snapshot and every record are back unchanged,
  the piece is listed in League > History and Season in review names the champion from the snapshot
  (tests/shots/plumb-files-review.png); from the all-leagues file each league gets only its own pieces.

### 13. Home was about 1,000 px of story cards above Last games

- Before (390x844, real merged Home, GSW 2016 played through a title, light and dark: scratchpad
  shots/integrate/home-before-*): Last games started at 902 px in the regular season, 1,521 in the playoffs, 1,661
  after the Finals (press, locker room 407 px, series, yearbook, retirees 420 px), 1,366 while re-signing and in free
  agency, and 1,653 in the next season's first week (backup card, goals, preview, Tonight, locker room, Team leaders).
- Fix: a new extension point `addHomeCard(id, pri, fn)` and `homeCards()` in app.js (see foundation.md). The eight
  story and advice cards (stories: press, series, yearbook, preview, retiring; advisors: locker room, deadline, Tonight)
  moved from `home-top` to it, each with a one-line summary. One card is shown whole as before; two or more share one
  section "Stories and advice", a 56 px row each, most important first (the press, the locker room, the deadline,
  your series, tonight's game, then the preview, yearbook and retirees), one open at a time under its row. The row line
  hides while the card is open (the body says it in full); `small` (days to the deadline, the round) stays in sight.
  Home also lists Last games before Team leaders. `home-top` keeps what needs acting on now (play-in game, backup
  reminder, owner's goals, summer plan line). Nothing was removed: every card's own buttons are one tap away.
- After (shots/integrate/home-after-*): Last games at 713 (regular season), 748 (playoffs), 660 (after the Finals and
  the draft), 546 (re-sign, free agency), 903 (next season's first week, with the backup card and goals).
- Tests: new `home-cards` (after a title: rows in priority order, all closed, 56 px rows with a line, Last games on the
  first screen, one open at a time, an open card survives a render, every card's button one tap away, dark mode, a
  single card shown whole, a throwing card skipped and logged; next season: Last games before Team leaders and within
  about 1.5 screens). Eight tests tapped buttons inside cards that are now behind their row: they open the card first
  as the player does (`openCard`/`cardText` in tests/lib.mjs); stories-press, -career, -preseason, -yearbook, -series,
  advisors-deadline, -locker, -pregame. No check was loosened. Found by advisors-deadline: the days left vanished
  when the card was opened (only in the hidden line), hence `small` stays next to the title.

## D. Other clean-ups

### 14. The old "from current rosters" team table was only hidden

- Cause: history's new Team stats table (slot `league-teams`) replaced the old table in League > Teams, which added up
  the stats of each team's current players; history.css hid it with `.hi-ts + section { display: none }`, so it still
  showed whenever the new table was empty (before a season's first game) and was built on every visit to the tab.
- Fix: the section is deleted from `vLeague` (app.js) and the rule from history.css.
- Test: history-teamstats now checks the old table is gone (it checked it was hidden) and, before the first game, that
  there is no team stats table and Power rankings still shows (it checked the old one showed).

### 15. The offline worker covers every file the page loads

- Checked: sw.js reads the page's scripts and stylesheets from index.html itself (so real-seasons.js and every feature
  .js/.css are in the set without a list), and keeps data.json, hist.json, manifest.json, the four icons and the four
  font files from its own list. The game fetches nothing else from the site (boot.js: data.json, hist.json; app.js:
  /api/claude, never cached; phone.css: the four fonts). It keeps only plain 200 answers of the expected type (a 401,
  a redirect or a sign-in page is never kept) and swaps sets only on a page load or Update now. No change needed.
- Test: phone-offline's set check named 15 files; it now also checks that every file the page loaded from the site or
  names (performance entries, script and link tags, the manifest's icons) is in the kept set: 23 files, real-seasons.js
  and all five feature styles included. The existing checks still cover the sign-in page never being kept and the
  update waiting for Update now or the next start (not offered during a coached game).

### 16. tests/jsc/autoswitch.js only reported

- Cause: written before the engine's B3 (auto-play remembers its league, `UI.autoN.id`) was merged, it printed what
  happened and passed either way.
- Fix: it now fails when auto-play does not know its league, when the league opened while it ran moved on, or when
  auto-play is still running after the switch. On the merged game: "second league … now 2002–03 regular day 1; on
  screen the second league; auto-play stopped". Runs in `tests/jsc/run.sh` (and so in phone-jsc).

### 17. Team direction labels with phone's bent ratings (P3) and office's rating-and-record blend (F4)

- Checked: `teamDirs` ranks teams by `w × record + (1 − w) × rating / 100` (w grows from 0 on opening day to 1 at the
  halfway point; 0 in the offseason) and labels the top 30% "Chasing a title", the bottom 30% (and young teams in the
  bottom half) "Building for later". P3 keeps ratings in the same order and only spreads the ends (1 to 99 instead of a
  flat 20 or 80), so the blend can only weigh a very strong or very weak roster more, never reverse it.
- Measured (scratchpad dirs.mjs): 1990, 2003, 2016 and 2024 leagues with one team set to ratings 96 and one to 30, at
  days 0, 10, 20, 30, 40 and after the Finals: 696 team labels, every one the same as with the old 20-80 clamp; the
  super team (rated 99) was "Chasing a title" and the hopeless one (rated 1) "Building for later" every time; no team
  rated 90+ was building and none rated 12 or less was chasing. No change needed.
- Test: office-teams now builds the two extreme teams in a 2003 league and checks their labels on opening day, at day
  20 and after the Finals, and that no 90+ team builds and no 12-or-less team chases.

### 18. 70+ win teams (engine reviewer: about 12% of seasons, real about 5%)

- Measured on the integrated game (scratchpad wins70.mjs: a 2024 league as Chicago, six auto-play runs of 25 seasons,
  about 33 s a run): a 70+ win team in 14 of 150 seasons (9.3%; 13 of 132 from the fourth season on), best record 75.
  Per run: 0, 4, 3, 2, 2, 2. The reviewer measured 17 of 150 on auto and 16 of 125 by hand; real life 2 of 37
  (1995-96 Bulls 72, 2015-16 Warriors 73).
- Left as built. The reviewer found no rule being skipped (super teams come from a team's own picks and young players
  who became stars) and a tighter margin ceiling did no better within the noise; none of the integration changes touch
  ratings, development or the sim, and there is no cheap fix that would not move the rest of the calibration.
- Since verify fixes engine-7/8/9 (computer teams always keep their stars rated 85+ when they fit; real-age invented
  classes): 53 of 599 seasons (8.8%; 9.0% by hand, 8.7% on auto-play; 8.0% from 2028 on, was 12.5%), best record 75
  once; see NOTES-pending/verify-engine.md.

### Full regressions (second integrator): four flakes found and fixed

- **plumb-files** (my new test) failed both tries once: "Season in review names the champion". The check read the
  sheet with `innerText`, which returns the champion's heading in capitals, so it passed only when the name also
  appeared in plain text. It now reads `textContent`. Passes 6 runs in a row.
- **stories-voices** failed once, passed on retry: "facts: his season, his role …". The test hears from the team's
  best player and expects "a starter"; in 5 of 200 leagues measured he was hurt at that moment, and a hurt player is
  moved to the end of the lineup, so the game told Claude he was "at the end of the bench" (next to "Injury: out
  about 5 more games"). That was a small game bug: `AIF.voice` now gives a hurt player the role "out injured". The test
  hears from the best healthy player and checks the hurt case on its own.
- **home-cards** (my new test) failed once, passed on retry: "Last games comes before Team leaders". After the draft
  the roster can hold 16 and free agency cannot end over 15, so the "next season" step stayed in free agency (no
  Team leaders). The test now lets the lowest players go first, checks the season is under way, and names the
  sections it saw when the order check fails.
- **advisors-gm** failed once, passed on retry: "a trade the game turns down isn't shown with its verdict". The
  stand-in reply offered the last player on the user's roster for the Kings' best player, assuming the last is the
  worst; but a hurt player is listed last, and in 4 of 120 leagues measured that was James Harden, whom the Kings
  would gladly take for DeMarcus Cousins ("They would accept this"). The game is right. The test now offers the
  lowest-rated player; a copy with Harden hurt passes with the fix and fails without it.

## Final regression (first integrator, sections A and B)

`CHROME=/opt/pw-browsers/chromium PORT=3400 JOBS=4 RETRY=1 node tests/run-all.mjs`, after the last change (c7f4ed9):
two runs in a row, 93 of 93 passed, no retries (3.1 and 3.0 min). The two runs before the press-conference fix were
also clean (3.1 min each). Phone screenshots looked at (scratchpad shots/integrate): the schedule sheet after a play-in
(rows say "· play-in"), Home during the play-in (owner's goal "In the play-in", no "Season over" press card), the
free-agent shopping list (odds and drop in the engine's words).

Left for others or later:
- A team with every rating set to 25 still beat a play-in opponent 2 times in 60 (engine-playin's lose-both setup).
  The test now makes the opponent strong; whether ratings that low should ever win is an engine calibration question.
- Young players' first contracts at league start are unrounded (`Math.min(fair(...), 5)` in `newGame`), which is why
  payrolls have cents. Harmless now that computer teams decide with `aiPay`; rounding them at the source would also do.
- `renderKeepTyping` keeps the field being typed in (focused). Words left in a field the player moved away from are
  still redrawn from the feature's own memory, as before.

## Final regression (second integrator, sections C and D)

`CHROME=/opt/pw-browsers/chromium PORT=3400 JOBS=4 RETRY=1 node tests/run-all.mjs` after the last code change (458a4c4):
two runs in a row, 97 of 97 passed with no retries (3.6 min each; four new tests: plumb-replies, plumb-keep,
plumb-files, home-cards). `ONLY=mig,t26,t27` (old saves) passed; `node tests/fn-claude.mjs` passed. No save-shape
change in C or D (the open Home card is `UI.hc`, kept pieces live in IndexedDB), so no migration step was needed.

Phone screenshots looked at (390x844, scratchpad shots/integrate): Home before and after in the regular season, the
playoffs, after the Finals, the draft, re-signing, free agency and a new season's first week, light and dark
(`home-before-*`, `home-after-*`); League > Teams on opening day and at day 15 (`teams-*`); and in tests/shots
`plumb-keep-bar.png` (the "Kept pages not stored yet" line), `plumb-files-review.png`, `home-cards-*.png`.

Left for others or later:
- A team with every rating raised to 97 still lost a playoff series now and then (home-cards plays a new league until
  it wins, at most five times); like the play-in note above, a calibration question for the engine owner.
- 70+ win teams: 9.3% of seasons against about 5% in real life (item 18), left as built (about 8.8% since verify fixes engine-7/8/9).
- A future Home card should use `addHomeCard` (foundation.md), not `home-top`, unless it needs acting on now.

