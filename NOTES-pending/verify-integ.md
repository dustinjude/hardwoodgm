# Verification fixes: follow-ups left between the fix groups (integ)

To be folded into NOTES.md with the other stage entries. One entry per finding in the fix list (`fix-integ.md` in the
session's scratchpad): things the office, phonehist and aiplumb fixers saw outside their own files. There were no
verifier probes for these: each was reproduced with a probe of its own (`fix/integ/` in the scratchpad) before the fix,
and every new check fails on the code before the fix.

## integ-1, integ-2: real seasons sent to Claude used hist.json's franchise codes (C12, C10)

- Cause: hist.json names each real season's team by its franchise's code today, so Gary Payton's 1990-91 to 2002-03
  Seattle seasons are "OKC" there. The player page's real career table was fixed in phonehist-6 (`realAb(S, code)`,
  app.js, right after `realRows`), but the career-story facts (ai-stories.js `stCareerFacts`, the `real` rows:
  `t: x[1]`) and the compare facts (ai-advisors.js `AD_cmpP`, `tm: x[1]`) still sent the code. Probe (a 2003-04 Lakers
  league): career facts "1991–92 OKC … 2002–03 OKC", compare facts "1998–99 OKC … 2002–03 OKC" while his page read SEA.
- Fix: both send `realAb(x[0], x[1])`, the abbreviation the real team wore that season. Only the real (hist.json) rows
  changed; league rows (`p.h`) and the status line already carry this league's own abbreviation.
- Test: `tests/fix-integ-realab.mjs` (Claude stubbed, the facts read from the request): Payton's page reads SEA, the
  career facts' 12 real rows and the compare facts' 5 all say SEA, no "OKC" in them, Malone's (a team that never moved)
  still say UTA; `realAb` for the Sonics and Nets by season. On the old code 3 checks fail.
- Commit `5f9a5e5`.

## integ-3: "What really happened" named an old save's champion by today's name (C13)

- Cause: in a season with no snapshot (played before snapshots: an older save), `stRealItems` named this league's
  Finals teams with `stFull(tid)`, the team as it is now. A save made on old/v20 where Seattle won 2007-08 (then moved
  to Oklahoma City for 2008-09 by the real timeline) read "Here: Oklahoma City Thunder beat Boston Celtics", in the
  sheet and in the facts sent to Claude, while the season-in-review card (history.js `HI_champOf`, phonehist-8) said
  Seattle SuperSonics.
- Fix: one small shared helper in app.js next to `realAb`: `teamThen(S, tid, ab)` gives `{ tid, ab, region, name, c1,
  c2 }` for a team as it was in season S. In a real league (not invented players, through 2026) it is data.json's team
  of its franchise that season when it wore the abbreviation this league recorded (`ab`, the history row's champion);
  with no abbreviation recorded (the runner-up), when the league follows real history (`opt("timeline")`) and the team
  was not renamed by hand (`t.custom`). Otherwise the team as it is now. `stRealItems`' no-snapshot branch names the
  champion with `teamThen(S, tid, H.champ)` and the runner-up with `teamThen(S, tid)`. `HI_champOf` now calls it too
  (same results: a snapshot keeps its own name; colours and abbreviation as before).
- Test: `tests/fix-integ-oldchamp.mjs`: old/v20 (PORT+20) makes and plays the Seattle 2007-08 league; loaded here,
  2007-08 has no snapshot; the season item, the sheet and the facts sent to Claude (stubbed) say "Seattle SuperSonics
  beat Boston Celtics", no Oklahoma City Thunder anywhere in them; the same save with the Finals turned around names a
  moved runner-up as the Seattle SuperSonics (and, when that team was renamed by hand since, by its own name); the
  season-in-review card still reads Seattle SuperSonics with an SEA badge; `teamThen` returns the team as now when the
  abbreviation does not match. On the old stories code 6 checks fail. history-review, history-real, history-legends,
  history-playoffs, stories-real pass.
- No save-shape change. Commit `41799d1`.

## integ-4: Back up now on the Not saved line and its sheets did nothing visible while the file was got ready (H1, B2)

- Cause: when a league's kept pieces are not in memory (`KEEP.ready` lacks it), `exportLeague` cannot hand the file
  over within the tap: it sets `UI.file` to "Getting the file ready…" and then to a Save the file button. That box
  (`fileBox()`) was drawn only on Office, the leagues list and Home's backup card, so a tap on the red Not saved line,
  its Fix it sheet ("room") or the sheet that asks before leaving an unsaved league ("leave") changed nothing on
  screen and the file sat in `UI.file`. Since aiplumb-1 the path is reached when the keep store opens late: `KEEP.flush`
  clears `KEEP.ready`, and nothing read the open league again. The same happened after a share sheet that refused the
  tap (`NotAllowedError`). Probe: IndexedDB held until after the 2 s wait, then let open; each of the three taps: no
  share, `UI.file` ready, no Save the file button anywhere on the screen.
- Fix: the place travels with the file. A Back up now button with `data-at` (phone.js: "bar" for the red line, "room",
  "leave", and "keep" for the kept-pages line) passes it through `act` to `exportLeague(all, at)`, which keeps it on
  `UI.file` (waiting, ready, and the file handed to `giveFile`, so a refused share sheet keeps it too); `fileBox(at)`
  draws the box only for its own place. Office, the leagues list and Home's card call `fileBox()` (no place), so a
  tap there keeps its box there and never also on the red line. phone.js draws `fileBox("bar" | "room" | "leave" |
  "keep")` above its Back up now button, and reads the open league again on `keepOpen` (after a late open), so the
  next tap hands the file over at once. phone.css: the box inside the red line has no card background, a white border,
  white "Getting the file ready…" text and a 44 px Save the file button.
- Test: `tests/fix-integ-backup.mjs` (share sheet stood in for, storage refusing the save, IndexedDB held shut then let
  open): after the late open the league is read again and Back up now on the red line hands the file over within the
  tap; then with a slow read (1.2 s) for each of the red line, Fix it and the leave sheet (opened from All leagues):
  "Getting the file ready…" there and only there, then one Save the file button there (44-46 px tall, no sideways
  scroll), which hands the file (with its kept pieces) over within the tap, says "Backup file saved." and goes; Office's
  own Back up now keeps its box on Office; a refused share sheet brings Save the file up on the red line only. On the
  old code 30 checks fail. phone-files, phone-saves, phone-screens, phone-app, phone-offline, plumb-files, plumb-keep,
  fix-aiplumb-keep, fix-aiplumb-recheck pass.
- Shared lines in app.js (saving section and `act`): `exportLeague(all, at)` (three lines), `fileBox(at)`, the comment
  above `leagueWhere`, and act's `export` branch (`d.at`). Commit `42735fc`.

- Re-check: two taps while the pieces were read (Back up now on the red line, then Fix it and Back up now on its sheet)
  put Save the file on the red line behind the sheet: each wait's promise wrote the place it closed over, and the first
  tap's read answered first, so the sheet's "Getting the file ready…" went and no button came up on it. Now
  `exportLeague` keeps the wait object (`const w = UI.file = {...}`) and only that same wait turns into the button
  (`UI.file === w`), so the box follows the last tap. fix-integ-backup has three new "two taps" checks; the last fails
  on the code before (`{"go":["bar"]}`). Shared line: the two `exportLeague` wait lines in app.js. Commit `41e6715`.

## integ-5: What would it take? said "your picks are not enough" with no picks to add (F2)

- Cause: when their roster is full (no player can go to them) and nothing works, the toast always ended "and your
  picks are not enough.", also when you had no picks you could trade or every one was already in the offer.
- Fix (app.js `whatWould`, the toast): "your picks are not enough" only while you have tradable picks not already in
  the offer; otherwise "and you have no picks to add."
- Test: `tests/fix-integ-whatwould.mjs`: draft day in 2023-24 (Chicago) and 2015-16 (Sacramento), every pick held by a
  team with 15 players (8 picks), asked three ways: as he is (picks to add: the toast is unchanged), with every pick in
  the offer, and with no picks at all (both: "you have no picks to add"). On the old code 2 checks fail.
  fix-office-whatwould, office-trade, office-picks pass. Commit `d9258e4`.

## integ-6: the merged regression

- `reg-merge3.log` (claude/all-ideas-tfnb1v after merging fix/office, fix/phonehist, fix/aiplumb): 105 of 105 passed,
  nothing listed. Nothing to fix.

## Runs

- Full regression on this branch (PORT=3900, JOBS=2, RETRY=1): 109 of 109 passed in 8.0 min (the 105 from before plus
  fix-integ-realab, -oldchamp, -backup, -whatwould). advisors-locker ("no contract-year player": the random league had
  none) and fix-office-roster failed once under the parallel load and passed on the retry; both passed alone twice
  more. Neither touches what these fixes changed.
- Old saves: mig, t26, t27 pass. No save-shape change in this group.
- Screens looked at, 390x844: the red line waiting and with Save the file, the Fix it sheet and the leave sheet with
  Save the file, the 2007-08 season sheet of the old v20 save (What really happened: Seattle SuperSonics), the trade
  screen's toast with no picks to add.

## Re-check (a second pair of eyes)

- Every finding re-run against the fixed game. integ-1/2: in new 1990 and 2026 leagues every real row the career facts
  and the compare facts send (2,675 and 4,472 rows) names a team that data.json has that season (0 bad). Rows from
  before 1990 still get the 1990 team (data.json starts there): the Kansas City Kings' years read SAC, as before.
  integ-3: saves made on old/v21 and on main (114f30a) with a 2007-08 Seattle title, loaded here with no snapshot:
  "Here: Seattle SuperSonics beat …", and the review card reads SEA / Seattle SuperSonics. integ-5: the search only
  tries picks worth more than .5, so "your picks are not enough" also covers low picks it skipped (still true).
- New tests checked against the code before the fixes (base branch copied out, served on PORT): realab 3 fail,
  oldchamp 6, backup 30, whatwould 2. No existing check was changed.
- Found and fixed: two taps while the file was got ready (see integ-4, commit `41e6715`).
- Light and dark at 390x844: the red line with Save the file (44 px button, no sideways scroll) and the Fix it sheet's
  box look right in both.
- Full regression (PORT=3900, JOBS=2, RETRY=1): 109 of 109 passed in 7.5 min. advisors-locker failed once ("no
  contract-year player": the random league had none) and passed on the retry and twice more alone. mig, t26, t27 pass.
