# Verification fixes: Claude plumbing, stories and advisors (aiplumb)

To be folded into NOTES.md with the other stage entries. One entry per finding of the independent verifiers (fix list
`fix-aiplumb.md` in the session's scratchpad): cause, fix, test, commit, numbers. Every finding was reproduced first
(probes in the scratchpad, `fix/aiplumb/`), and every new check fails on the code before the fix.

## aiplumb-1, -2, -10: a league started in this visit kept the last league's memory (H4, C6, C28)

- Cause, one for all three: `newGame` never told the features a new league had arrived. `loaded()` (startup, opening a
  league, import, cloud restore) emits `load`, and every per-league cache resets on it; `newGame` only called
  `aiForget()` and emitted `seasonStart`. So (1) phone's `load` listener never read the new league's kept pieces
  (`KEEP.all`), `KEEP.ready` lacked it and the first Back up now tap took the "Getting the file ready" path, which only
  draws its Save the file button on Office, the start screen and Home's backup card: on the red Not saved line, the
  room and the leave sheets the tap did nothing; (2) stories' series odds (`ST.odds`, keyed without the league), edition
  numbers (`ST.ed`), projections and the draft desk carried over: league B's first-round odds were league A's (Cleveland
  92% with LeBron James, Kevin Love and Kyrie Irving hurt; B's own run gives 4.5%), sent to Claude as fixed facts, and
  B's first yearbook was "edition 2"; (10) the assistant GM's questions (`UI.asks`, `UI.askQ`) stayed, and Try again
  sent league A's question with league B's facts.
- Fix (app.js plumbing): `newGame` calls `loaded()` once the league is built (rosters, schedule, picks, the draft class)
  and before its first news line, the fantasy draft's `draftStart` and its first `seasonStart`, so `load` fires with
  the same argument as when a league is opened. Only the starting roster fill's `sign` / `release` events come before
  it (no listener keeps league memory from them). `aiForget()` also empties `UI.asks` and `UI.askQ`. Every `on("load")`
  listener (app.js 1, phone 2, history 5, stories 8, advisors 14) was read for a brand-new league: all reset memory or
  read the league's kept pieces, none needs a played game; `HI_tsFill` and `stDrLoad` return early without `G.tstat` /
  `G.draft`; the news collector keeps "You take over…" because `load` comes before it. foundation.md's event table says so.
- Test: `tests/fix-aiplumb-newleague.mjs`: league A fills the caches (a series' odds worked out, a question asked, 23
  per-league memories marked), then league B started from the start screen and a fantasy league C: `load` comes first,
  every memory is clean, the ask box is empty with no Try again, the first Back up now tap hands the file over
  (`KEEP.ready` has B), B has no odds or edition at its playoffs, and B's and C's first news lines are collected for
  their season snapshots. On the old code 25 checks fail. Probes: p8 (first tap now shares the file), odds2 (0 of 8
  series cached in B, was 8), adv-p1 (B's ask box empty, no call).
- Commit 068343a.
- Left for the phone owner: the wait path itself still draws no Save the file button on the red line, the room and the
  leave sheets. After this fix it is reached only when the keep store opens late (its flush clears `KEEP.ready`) or in
  the first moment after a league loads.

## aiplumb-3: kept film-room, mailbag and radio pieces lost content (C3)

- Cause: those three are drawn from data, and the scrapbook kept only `stDomText` of their box, which read `b, p, li,
  h3, summary, td` but not `span`: the film room's plan ("Next time:" then a span), each letter's subject and the
  radio's plays and clock were lost, and the Office's "Ticket prices are set above" note was kept as a letter line.
- Fix (ai-stories.js): each keeps the game's checked reply as `data` and has its own redraw (`ST_SHOW`): film `{ C }`
  (verdict, reasons, note, plan; no "Make it your team strategy" button in the scrapbook), mailbag `{ L }` (subject,
  letter, fan; no ticket note), radio `{ rows }` (clock and score, play, line; the plays are gone once the next game is
  watched). Film also gets the radio's "home/away · Day n" line. `stDomText` now reads spans too, skipping buttons and
  hidden marks and lines with no letter or digit (the kept text of every other data-drawn kind gains its spans).
- Test: `tests/fix-aiplumb-keep.mjs` (keep all three, reload, open each in the scrapbook: the plan after "Next time:",
  every subject and fan as on screen, every radio row as on screen, no strategy button, no ticket note). Screenshots:
  scratchpad `shots/fix/aiplumb/scrap-*.png` (light and dark).
- Commit 1a3fbc0.

## aiplumb-4: one bag's letters signed by the same fan (C29)

- Cause: `h = h * 31 + c`, then `h % 16`; 31 ≡ −1 mod 16, so the name depended on an alternating sum of the characters
  and different subjects collided (mailbag w2: three "Lionel"s).
- Fix: `stShuffle(list, seed)` (FNV-1a of the bag's key, then a small mixing generator) shuffles the 16 names and the 5
  descriptions once per bag; letter n takes the nth of each. The same bag always gets the same fans.
- Test: fix-aiplumb-keep: this week's letters have different fans, and 36 bag keys (26 weeks, five rounds, free agency,
  draft, re-signing) never repeat a fan; the old hash repeats in w2, w11 and w19.
- Commit 1a3fbc0.

## aiplumb-5 and -17: late-tap radio call with thinking off; no model named in comments (C16, rules)

- Checked in the claude-api skill (Migrating to Claude Haiku 5.5): Haiku 5.5 accepts `thinking: { type: "disabled" }`
  at effort low, medium or high (400 at xhigh / max); Opus 5.5 refuses it at every effort. Haiku 5.5 also has no
  server-side fallback: `fallbacks: "default"` does nothing there and a list of models is a 400.
- Fix (netlify/functions/claude): `DEFAULTS` gains `thinking: { type: 'adaptive' }` and `fallbacks: true`;
  `request()` sends `K.thinking` and the fallback beta and parameter only when `K.fallbacks`. `radiofast` sets
  `thinking: { type: 'disabled' }` and `fallbacks: false` (effort low, from radio). The comments in claude.mjs, lib.mjs
  and kinds/index.mjs say "the default model" instead of naming one (code that needs the id keeps it: `DEFAULTS.model`,
  `PRICES`, radiofast). Commit abfafda's message is left as it is (history is not rewritten).
- Test: fn-claude: radiofast's request is thinking disabled, no `fallbacks`, no fallback beta; every kind on the
  default model (37) keeps adaptive thinking and fallbacks, only radiofast is on another model, and a kind on another
  model may only be adaptive or disabled at effort high or below. claude-plumbing.md notes the exception (CLAUDE.md's
  "never disabled" is about the default model; the folding step updates it).
- Commit 3f743c4.

## aiplumb-6: a kept mailbag labelled "w2" (C3)

- Fix: `stMailWhen` turns the key into words: "Week 3", the round's name, "Free agency, days 11 to 20", "Draft",
  "Re-signing". Test: fix-aiplumb-keep ("Week 3"). Commit 1a3fbc0.

## aiplumb-7: a career story asked mid-season left out the season being played (C12)

- Cause: `stCareerRec` reads `p.h` and `p.c`, which only take a season at its end.
- Fix: `now` = this season so far (games and per game, and this season's playoffs) for a player still in the league
  outside the offseason; the career kind prints it after the league rows, says it is in neither the rows nor the totals,
  and the totals then say "through last season". Kept records of retirees have none.
- Test: fix-aiplumb-keep (Isaiah Thomas on day 16: `now.gp` = his games, "2015–16"); fn-claude (the line, the
  totals wording, no line for a retiree). Commit 1a3fbc0.

## aiplumb-8: development ranges told to Claude were from before R4 (C10, C11, C27)

- Cause: `AD_range`, `AD_events`, `AD_AGES`, `AD_EVENTS` were hand copies of the old table (a 35-year-old: −8 to −1,
  9% sudden decline; the engine's `AGE.c`: −5 to +2, `AGE.sd` 5%).
- Fix: `AD_range` reads `AGE.c` at every call (`AD_band`); `AD_ages()` and `AD_evWords()` build the words from it and
  from `AGE.sd`; the breakout / setback / late-bloom / rough-year odds, which are written inside `develop()`, are copied
  once in `AD_EV`.
- Test: fix-aiplumb-advisors: every age 18-44 matches `AGE.c`, the words match, a change to `AGE` is followed at once,
  `develop()`'s source is parsed and its event odds and sizes must equal `AD_EV` (fails if another fixer tunes them
  without updating the copy), and a veteran's compare facts carry the engine's band. Commit 2824d17.

## aiplumb-9: job safety overstated by one season (C19, C23, C27)

- Cause: `ownerReview` adds the season before judging (`o.yrs++`, then `o.yrs >= ownerGrace()`), so with grace 3 the
  review at the end of the third season can already fire. The deadline card said "can't fire you … for 1 more season"
  then, and the job rule "cannot be fired in his first three seasons".
- Fix: `AD_safeReviews()` = grace − 1 − reviews done; the card says "can't fire you over his mood at this season's
  review (or the next one / the next N)" or "can fire you at this season's review if he stays below -2.5"; the job
  rule (`AD_jobWhen`): "The owner's mood can cost the general manager his job from the season review at the end of his
  third season on (2 reviews done so far, so the next review can fire him)". The owner, deadline and summer kinds pass
  the rule up to 520 characters (360 cut the Win now version).
- Test: fix-aiplumb-advisors runs `ownerReview` itself with a furious owner after 0-3 reviews and checks the rule and
  `AD_safeReviews` against whether it fired (fired from 2 reviews on); the card in the third and first seasons; the
  deadline facts. advisors-deadline, -owner, -review and fn-claude check the new wording. Commit fc8316f.

## aiplumb-11: assistant GM lookups matched inside words (C28)

- Cause: `new RegExp("\\b" + "a|b|c")` anchors only the first alternative.
- Fix: whole words, every alternative, with the plurals and endings listed (`\b(?:…)\b`); "big" as "bigs", "big
  man/men", or "a/another big" alone (recheck below), "point" no longer matches "points".
- Test: fix-aiplumb-advisors: "postseason" gives every position and no trade prices, "budget" no trade lookups,
  "prime"/"ideal" nothing; center, point guard, wings, "trade for a better rebounder", "get" still work. Commit afb0d79.

## aiplumb-12: small advisor links; the draft's buttons 3,000 px down (C4, C15, C17, C27)

- Fix (ai-advisors.css): every advisor action drawn as a link (`.linkbtn[data-a^="ad"]`) is at least 44 × 44 px; a
  heading's link sits at the right of the heading row. Measured: Close 25×13 → 44×44, "Choose players you won't trade"
  193×18 → 193×44, board Hide 20×13 → 44×44, plan Hide 29×18 → 44×44, "Read the report" 102×20 → 102×44.
- Fix (ai-advisors.js): once a pick has been made since the board or the summer plan was built (or since the draft
  began, for kept ones), both shrink to one line by default ("Best left on your board: X", with "Draft X with pick #n"
  when you are on the clock; "Summer plan: n of m done. Show"); the player's own Show or Hide holds for the visit. Before
  the first pick, and right after building, they show whole (right after building mid-draft only since the recheck,
  below). Measured (2016 SAC and BOS, both built): the clock section
  at 2,860-3,194 px before, about 573-723 px after a pick.
- Test: fix-aiplumb-advisors (sizes, the fold after a pick, the pick button on the clock, Show); advisors-draft now
  reads the folded board on the clock, then opens it for its older checks. Screenshots `draft-*.png`. Commit d7dc7e5.

## aiplumb-13: "Talks are off until tomorrow" lasted the whole playoffs (C24)

- Fix: `AD_tkDay` uses the playoff day (`G.po.pd`) in the playoffs; in the draft (no days) talks last until it is over
  and the lines say "until the draft is over", "offers left during the draft", "holds until the draft is over". A talk
  kept from an older build in the playoffs is simply for another day (no save change). Test: fix-aiplumb-advisors.
  Commit 695d1b8.

## aiplumb-14: Keep under replies the game threw away and under in-game coaching (C10, C21)

- Fix (app.js `aiInner`, one line): a `show` may mark a reply `r.unusable` (reset before every draw); then nothing is
  drawn under it (no `ai-actions` slot). Advisors' `AD_unusable` marks it; so do an empty film room, mailbag or radio
  call. `ST_AUTO.timeout` draws nothing under the assistant coach's in-game advice.
- Test: fix-aiplumb-keep (a compare reply with pick 7: "didn't fit", Ask again, no Keep; the timeout slot has no Keep).
  Commit 1a3fbc0.

## aiplumb-15: the Console spend limit was not passed on (C0)

- claude-plumbing.md, "Before Dustin can use it": set a monthly spend limit on the API key in the Anthropic Console, the
  backstop for the daily cap. Commit 3f743c4 (it went in with aiplumb-5).

## aiplumb-16: contract talks over several played seasons (C24)

- Measured (scratchpad `fix/aiplumb/payroll.mjs`): four leagues played twice with the same random numbers and the same
  signing rule, at every player's price and at the talks' floor on every re-signing and first-day signing. Payroll
  with talks 0 to 1.5% lower (2016 HOU 0 to −0.6%, 2024 BOS −0.1 to −0.8%, 2008 MEM −0.1 to −0.6%, 2003 ORL over eight
  seasons 0 to −1.5%; at most $1.1M); 4-9 of 22-43 deals under the price, $0.7-2.2M a year saved in all; same players,
  same wins. Recorded in advisors.md (C24). No change. Commit 60ee214.

## Found on the way: stories-series flaked (C8 test)

- Cause: the test played the playoffs until your first-round series was over and then expected Home's series card to
  offer the story. When yours is the last series of the round to finish, the next round starts the same day and Home
  showed that live series instead; the story was only in League > Playoffs, "Your series stories". Seen in the
  first full regression (passed on retry), then 4 of 25 parallel runs here and 1 of 16 on the code before these fixes.
- Fix: in that case the test opened League > Playoffs and tapped the same story. Commit 816c281. Superseded in the
  recheck (below): C8 puts the story's button on Home too, so Home's card now offers it next to the new series until
  that series' first game, and the test again requires Home in both cases.

## Regression

- Full: `CHROME=/opt/pw-browsers/chromium PORT=4000 JOBS=2 RETRY=1 node tests/run-all.mjs`. First run (before the
  stories-series fix): 100 of 100, two passed on retry (stories-series, above; office-age once, at line 77, which picks
  an expiring player of the 2015-16 Kings (team 3) who would re-sign and found none; random contracts, office's test, passed
  5 runs alone and under load since). Second run, after the last change: 100 of 100, no retries, 6.7 min.
- Old saves: `ONLY=mig,t26,t27` pass; `node tests/mig.mjs 4021` (v21 saves) passes; advisors-oldsave passes in the
  full run. No save shape changed: `p.talk.k` keeps its form (a playoff talk is now keyed by the playoff day; an older
  one is simply for another day), kept scrapbook pieces gained `data` for three kinds (older pieces redraw from their
  text as before), and everything else is memory.
- `node tests/fn-claude.mjs` passes (part of the full run).
- Screenshots (390×844, scale 1, light and dark), looked at: scratchpad `shots/fix/aiplumb/`: `scrap-film`,
  `scrap-mailbag`, `scrap-radio`, `history-scrapbook`, `office-mailbag`, `compare-unusable`, `trade-finder`,
  `pregame-report`, `deadline-owner`, `talks-playoffs`, `draft-built`, `draft-after-pick`, `draft-on-clock`,
  `newleague-askbox` (each also `-dark`), and the probes' `p5-draft-*`.

## Not verified

- Against the live API: radiofast's disabled thinking and no fallbacks follow the claude-api skill's model guide; the
  function is checked with a local stand-in only (fn-claude). The first real late-tap call on the deploy preview is the
  live check.
- On an actual iPhone: headless Chrome at 390 px only. The heading rows use `:has()` (iOS Safari 15.4 and later); on
  an older Safari the link stays 44 px tall but sits under the heading's text.

## Recheck (an independent second pass over these fixes)

Every finding's original repro was run again against this branch (probes copied into the scratchpad's
`recheck/aiplumb/`), the diff was read, and the three new tests were run on the code from before the fixes (they fail
there: 25, 11 and 21 checks; fn-claude's two new checks too). Also run: a 1990 season and offseason with every advisor
screen and button (`p2.mjs`), a 2026 one in dark mode, the stories walk for 1990 and 2026, the main-branch saves at
every phase loaded and played on to the next season (`mainsave.mjs`): no errors.

- Fixed and checked as the fixer left them: aiplumb-1 (p8: the first Back up now tap on the red line hands the file
  over; p7: no "Save the file" detour), -2 (odds2: 0 of 8 of league B's series carry league A's odds; a practice run
  from league A still going when B starts writes nothing, `ST.odds[k] !== o`), -3, -4, -6 (keepdata: plan, subjects,
  fans, "Week 3"), -5 (the claude-api skill confirms the smaller model takes thinking off at effort high or below and
  has no server-side fallback), -7, -8 (every age 18-44 against `AGE.c`; `AD_EV` against `develop()`), -10, -14, -15,
  -16 (`payroll.out` read: four leagues, 5-8 seasons), -17 (no model named in comments or the new commit messages).
- aiplumb-12, fixed by me (commit 4d5a620): the default fold folded a board or summer plan asked for in the middle of
  the draft the moment it arrived, so the player never saw it, and since its whole box was never drawn its keep step
  never ran: not kept, gone after a reload (probe `midraft.mjs`: built at pick 6, "Best left on your board" at once,
  KEEP empty). Now only one already drawn whole once (kept, or read back from an earlier visit) folds by default, and a
  board the game could not use never folds into "Nobody on your board is left" (its note and Ask again stay).
- aiplumb-11, finished by me (commit e827474): whole-word matching dropped endings the old prefix match had caught:
  "Should X be traded?" started no trade lookups, "affordable" was no money question, and "Should we sign a big?"
  asked for no position. The trade and money words take their endings; "a big" or "another big" alone (at the end, or
  before who, that, to, and, or, for, with, in) asks for centers; "a big trade" and "a big contract" still ask for none.
- aiplumb-9 and -13, wording finished by me (commit 460eedd): with a five-season grace (Rebuild) the card read "or the
  next 3"; now "or the next three reviews". A deal agreed in the draft read "Then the talks start over at his price
  then"; now "After the draft the talks start over at his price then".
- stories-series (816c281), redone by me (commit 295ef4c): the test had been changed to look in League > Playoffs when
  the next round started the same day. C8 puts the story's button on Home too, so Home's card now offers "Read the
  story of the series you just won" next to the new series until its first game, and the test requires Home again.
- New test `tests/fix-aiplumb-recheck.mjs` (appended to LIST): the mid-draft board and plan (shown whole, kept, 44 px
  Hide, folded at the next pick, read back folded after a reload, an unusable board never folds), Home's card when the
  second round starts and after its first game, the lookup words, the five-season wording. On the fixer's code 10
  checks fail.
- Still open, not mine: the phone's "Getting the file ready" path draws no Save the file button on the red line, the
  room or the leave sheets (now reached only when the keep store opens late).
- Screenshots (390×844, light and dark), looked at: scratchpad `shots/recheck/aiplumb/`: `home-series-next`,
  `draft-midbuilt`, `draft-nextpick`, `deadline-owner`, `midraft-built` (the bug, before the fix).
- Regression after the recheck's last change: `CHROME=/opt/pw-browsers/chromium PORT=4000 JOBS=2 RETRY=1 node
  tests/run-all.mjs`: 101 of 101, no retries, 6.7 min. Old saves: `ONLY=mig,t26,t27` pass; `node tests/mig.mjs 4021`
  (v21 saves) passes. No save shape changed in the recheck.
