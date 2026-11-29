# Front office (builder 3)

To be folded into NOTES.md as a stage entry. Part 1: F2, H11, R9 + F6, F4, B9. Part 2: F10 + R8, P6, F5, F11 (sections
after "Checking it on the phone" for part 1). Worktree `/home/user/wt/office`, branch `build/office`.

## F2 Trade screen: how close you are and what it does to your cap

**For the player.** Under the verdict on Moves > Trade: a bar (red: not interested, amber: they want more, green: they
would accept) and "They value what you're offering at 82% of what they need" ("more than twice" above 200%). Then one
line per team: "You send $18M and get $24.5M. Your payroll after: $91.5M ($11.5M over the cap, $8.5M under the tax
line). Roster after: 14 of 15." When the cap stops the deal: "Over the cap, you can take back up to $22.6M in salary for
the $18M you send." After What would it take? finds a deal: "What would it take? added X (68), your 2027 2nd-round
pick. It tries the pieces you would miss least first and stops as soon as they would say yes." (gone once the deal
changes).

**Code (app.js, trades).**
- `tradeSel(deal?)` → `{ tid, A, B, PA, PB }` (players and pick objects). `deal` = `{ tid, A, B, PA, PB }` with player
  ids and pick keys (A / PA = what you send); default the screen's `UI.tradeTid / tradeA / tradeB / tradePA / tradePB`.
  Only what each side still owns counts (a player or pick that has moved since is dropped; picks must pass `pickOpen`).
- `tradePay(tid)`: the payroll the trade rules use: `committed(capYear(), tid)` in re-signing and free agency (contracts
  that just ended drop off, as in the header's cap room), otherwise `payroll(tid)`. Before, the rules always used
  `payroll`, which in the re-sign phase still counted your expiring contracts.
- `tradeSides(S)` → per side `{ tid, me, out, in, pay, after, now, up, n, lim }`; `lim` = the most salary that side may take
  back: `max(hard cap ? out + .05 : out × 1.25 + .1, cap − pay + out)`, `Infinity` with no cap (shown rounded down to
  $0.1M, `OF_limMoney`). The cap check itself is unchanged (`pay − out + in > cap && in > 125% rule`). `now` / `n` =
  players before / after as the roster rule counts them (`tradeCount`: your still-asking expiring players are left out
  in the re-sign phase, as `tradePay` leaves out their salaries; `up` = how many). The roster rule is `rosterOver(now,
  n)` = `n > 15 && n > now` (verify-office: office-1, office-3).
- **`tradeCheck(deal?)`** → `{ ok, msg, get, give, need, ratio, why, rule, sides }`. `msg` wording is unchanged (the
  Claude trade GM and `tradeTalkHtml` match on it). `get` = packaged value of your side as they see it, `give` = their
  side, `need = give × [.98, 1.08, 1.22][difficulty] + .5`, `ratio = get / need`. `why`: `deadline`, `empty`, `roster`,
  `cap`, `value` (and `contract` from B9). `rule` = the side a roster or cap rule stops. **Builder 6: call
  `tradeCheck({ tid, A: [ids], B: [ids], PA: [pick keys], PB: [pick keys] })` to check a Claude trade suggestion; it
  never touches the screen's deal.** Pick keys are `pkKey(k)` = `"<year>-<round>-<original tid>"`.
- `whatWould()` stores `UI.tradeNote = { sig, add: [labels] }`; `tradeSig()` = the deal on screen as one string (same
  format as the trade GM's key).
- `tradeView()`: the Moves > Trade screen (moved out of `vMoves`, which now calls it). New slots in it (mine):
  `trade-team` (under the team picker, `tid`), `trade-verdict` (under the verdict, `tid, c` = the tradeCheck result),
  `trade-bar` (end of the trade section, `tid, c`). `trade-top` / `trade-bottom` unchanged.

**Code (office.js).** `OF_tone(c)` ("ok" / "near" / "no" from the value alone, same thresholds as the messages),
`OF_pct`, `OF_capWords(after)`, `OF_sideLine(x)`, `OF_meter(c, small)`; slot `trade-verdict` draws the meter, the two
summary lines, the cap limit line and the What-would note. CSS `office.css`: `.of-meter` (`ok` green, `near` amber
#c98a12, `no` red), `.of-tone-*`, `.of-verdict`.

## H11 Trade screen: keep the verdict and Make-trade button in view

**For the player.** As soon as anything is ticked, a bar sits just above the bottom tabs: "You send Smith + 2026 1st ·
you get Jones", a small meter with the verdict in a few words ("They would accept", "82% of what they need", "Too much
salary coming to you", "You'd have 16 players"), and Make this trade (greyed until they would accept). It stays put while
the two lists scroll and settles after the last row at the end of the trade section, so it never covers a row.

**Code.** office.js slot `trade-bar`: `#of-bar`, `position: sticky; bottom: calc(var(--tabs-h, 55px) +
env(safe-area-inset-bottom))` inside the trade `<section>` (no change to `main`'s padding needed). The tab bar measures
55 px (54 px buttons + 1 px rule); the test checks the bar's bottom edge equals the tabs' top, so a change to the tabs'
height shows up there (set `--tabs-h` if the tabs change). The bar's button is the same `data-a="trade"` action. A
toast moves up to 150 px while the bar is on screen (`#app:has(.of-bar) .toast`).

## R9 + F6 Draft picks priced by the team that owns them, and trades on draft day

**For the player.** Pick rows on the trade screen have a second line: "likely a top-5 pick", "likely a top-10 pick",
"likely a lottery pick", "likely mid first round", "likely late first round" for the next draft; "could be high: a weak
team today", "likely late: a strong team today" or "too early to tell" for later ones. Computer teams price picks the
same way, so a bad team's future first costs real value and a contender's is cheap, and a pick no longer jumps in price
the day the season starts. During the draft, picks not yet made can be traded: the Draft screen says "Picks can be
traded until they are made" with a full-width Trade a pick button, which lists the picks coming up (yours with Trade this pick, the next six
of other teams' first-rounders with Ask about it); each opens the trade screen with that pick ticked. This draft's
picks are labelled "2025 1st-round pick (No. 3, from DEN)" and "3 picks away"; the draft order follows the trade and the
board shows "via".

**Value (app.js, draft picks).**
- `SLOTV(s) = 3 + 55·e^(−(s−1)/5.5)` for first-round slot s (No. 1 58, No. 3 41, No. 6 25, No. 11 12, No. 15 7.3, No. 30
  3.3). Group averages are close to the old step table (top 3: 49 vs 45, 4–8: 26 vs 24, 9–14: 11.5 vs 12, 15–22: 5.5 vs
  7, 23–30: 3.6 vs 4; mean over 30 slots 14.0 vs 13.8). `SLOTAVG(n)` = the mean over n teams.
- `pickOrders()` (cached per league, season, day, phase, FA day and team count in `PV`; dropped on "load"): `now` = teams worst first by
  `w·(win% + point diff/1e6) + (1−w)·rating/100` with `w = day / (half the schedule)` capped at 1 in the regular
  season, 1 in the playoffs, 0 in the offseason; `later` = by rating only. `allRatings()` once per cache key.
- `pickInfo(k)`: during the draft `{ exact, slot, no, used }`; otherwise `t` = seasons until its draft (in season
  `y − season + 1 − share of the season played`, in the offseason `y − season`), `slot` from `now` (t ≤ 1) or `later`,
  `c = .85·e^(−.55t)` (.95 with no lottery), `disc = 1` up to t = 1, then `1 − .12(t−1)` (min .6).
- `pickVal(k)`: second round 1; during the draft `SLOTV(exact slot)`; else `disc·(c·SLOTV(slot) + (1−c)·SLOTAVG)`.
  The offseason price of next year's pick and its opening-day price use the same t = 1, so they match on the same
  rosters (measured 0.0% change).
- `pkProj(k)`: the label above. `pkLabel(k)` adds "No. N" during the draft (news lines and offers use it). `pkShort(k)`:
  "2026 1st" or "No. 3 pick" (the trade bar).

**Draft-day trading.** `draftOn()` (regular draft with `G.draft.orig`; older saves without `orig` simply cannot trade
picks mid-draft), `draftSlot(k)` (index in `G.draft.order`: round one by `orig.slice(0, n)`, round two from `n`),
`pickOpen(k)` (future drafts; this season's outside the offseason; during the draft the picks not yet made),
`tradablePicks(tid)` uses it, `syncDraft()` (after any trade during the draft: `order[i]` = owner of the pick for slot
i, from `G.picks`), called from `doTrade`. No save change: `G.draft.order` is updated in place and picks keep their shape.
office.js: slot `draft-top` (live only) with `UI.ofDD` toggle, acts `of_dd`, `of_trpick` (`data-k` = pick key) →
`OF_tradePick(key)`.

**Measured** (office-picks, 2024 league, BOS; value in asset() units: 10 ≈ a prime 73, 45 ≈ a prime 83):
- Opening day: this season's firsts worst team 35.6, middle 10.4, best 8.7 (old 45 / 12 / 4); next season's 23.3 /
  10.5 / 9.6 (old flat 10); two seasons out 16.1 / 9.7 / 9.3 (old flat 8).
- Day 35: this season's 41.3 / 9.4 / 7.3.
- Free agency after the 2024 draft: next season's 35.6 / 10.4 / 8.7 (old flat 10, then 45 / 12 / 4 on opening day);
  two out 23.3 / 10.5 / 9.6. Summer to opening day on the same rosters: 0.0% change.
- During the draft: No. 3 41.2, No. 14 8.2.

## F4 Computer teams that know whether they are chasing a title or building for later

**For the player.** Every computer team has a direction, in our own words: "Chasing a title: wants proven players now
and cares less about draft picks.", "Building for later: wants players 25 and under and draft picks, and will sell
veterans." or "In the middle: weighs every deal on its merits." It shows under the team picker on the trade screen and in
a "Front office" section at the end of the team's roster page. Trade values follow it. Offers on Home come from the
teams that want the player most, and the news says why ("The Heat are chasing a title and want your center, X. Their
offer is on your Home screen."). The Trade tab starts with a "Who's selling? N veterans" button that opens a list of
veterans (27+, rated 70+) on rebuilding teams, filterable by Guards / Forwards / Centers, each with Ask about him
(opens the trade with him ticked). Deadline week has a news line ("Deadline week: the A, B and C are buying, and the D, E
and F are listening to offers for their veterans.") and a few extra deals between buyers and sellers.

**Code (app.js, trades).**
- `assetParts(p)` = `[play value, contract cost beyond fair]`; `asset(p)` = their difference, unchanged and still used
  for expansion keepers, sorting, What would it take?'s order, and the user's own view.
- `teamDirs()` → `{ tid: { d: "win" | "build" | "mid", rank, age } }`, cached in `TDIR` per league (`lgKey()`: uid and
  id), season, phase, week (day in the offseason), FA day and team count, and dropped on "load". Teams ranked by `w·win% + (1−w)·rating/100` (w as for the pick order); rank in
  the top 30% → win, bottom 30% → build, bottom half with the eight best players averaging 25 or younger → build, else
  mid. 30 teams: 9 win, 9+ build. `teamDir(tid)` ("mid" for your team), `DIRTXT[d]` = [heading, text].
- `dirMul(p, d)` (age a, +1 in the offseason): build ≤22 1.18, ≤25 1.1, ≤27 1, ≤30 .9, older .82; win: 26+ and rated
  70+ 1.1, ≤23 and under 68 .88; mid 1. **`assetFor(p, tid)`** = play value × dirMul − contract cost × (build 1.15,
  win .9). **`pickFor(k, tid)`** = pickVal × (build 1.2, win .85).
- `tradeCheck` values both sides with the other team's `assetFor` / `pickFor` (the 1.25 premium on 92+ players they
  give up stays). `buildOffer` sorts and sums their pieces with their own view.
- `aiOffer()`: picks one of your healthy 72+ players at random, then the team among the top three by
  `assetFor(p, t)/asset(p) + 0.02·clamp(posGap, −10, 10) + random(0–.15)`; `posGap(tid, p)` = his rating minus their best
  at a position letter he shares (G/F/C). `POSW` = position words. Offer limits use their view (`buildOffer(t, worth ×
  .95)`, at least 75% of worth).
- `aiTradeOnce()`: buyer = a random "win" team, seller = a random "build" team; target = one of the seller's two best
  veterans (27+, 74+); the seller must get at least 85% of its own value of him (stops adding young players at 90%), the
  buyer pays at most 1.6× its value; salary matching unchanged; the roster rule (`rosterOver`) for both teams, so the
  buyer is never left over 15 with more players than before. `syncDraft()` after (no AI trades run during the draft
  today, but the order stays right if one does).

**Code (office.js).** `OF_dirLine(tid)`; slots `trade-team` and `roster-team`; `OF_sellers(pos)`; slot `trade-top`
(collapsed button / list, hidden while trading is shut); acts `of_sell`, `of_sellpos` (`data-k` G/F/C/""), `of_ask`
(`data-id`); `on("dayEnd")`: at `G.day === DEADLINE() − 6` the news line (three best buyers, three worst sellers), and
from then to the deadline a 30% chance a day of `aiTrade()` (up to 8 tries). Off when the league has no deadline or in
commissioner mode. `OF_and(list)`.

**Measured.**
- 1-for-1 deals of any of your players for any of theirs (2016 GSW, day 25), accepted before (every team judged as in
  the middle) → now: contenders 19.1% → 18.9%, rebuilders 56.2% → 53.2%, middle 43.0% → 43.0%; overall within a point.
  The direction changes which deals work, not how many: your 24-or-younger for their 29-or-older with rebuilding teams,
  what they get over what they need (summed over 78–89 such deals) 10.3 → 13.5, 11.1 → 15.4, 12.5 → 17.1 (+30–38%).
- A contender's price for a rebuilding team's veterans (28+, 74+) over the rebuilder's own price: 1.29–1.34 (sum over
  the veterans). Buying from one to sell to the other still pays the difficulty margin twice (1.08 each way on Normal).
- AI-to-AI trades per season over 9 seasons from 2010 (regular season + offseason): before 1.0 + 1.1, now 2.4 + 0.8.
- Offers: over 60 tries, the team making the offer ranked on average 2.4–5.8 of 29 by how much it values the player.

## B9 No trading players whose contracts ran out during re-signing

**For the player.** In the re-sign phase, on Moves > Trade, your players whose contracts just ended are greyed out with
"His contract is up. Re-sign him first or let him go." and cannot be ticked. Taking another job in that phase makes
them free agents (news: "X, Y become free agents.") instead of leaving them on the old team. Before, such a player could
be traded for real value (even one who refused to re-sign) and then spent the next season on the computer team at his
old salary with a contract "through" a season already over.

**Code (app.js).** `expiring(p)`: re-sign phase, on your team, in `G.resign`, still asking (`p.ask != null`).
`tradeCheck` returns `why: "contract"`, msg "<name>'s contract is up. Re-sign him first or let him go." when your side
holds one (for deals checked off screen, e.g. Claude's); `tradeView` drops them from `UI.tradeA` and draws their rows
disabled (`.of-off`); `whatWould` skips them. `tradePay` (F2) counts next season's payroll in the re-sign phase, so their
salaries no longer count against the trade rules either, and `tradeCount` leaves them out of the roster count. `takeJob(tid)` frees the old team's still-asking players from
`G.resign` (`tid = -1`, `prevTid` = the old team) before switching (reached from Office > switch team and the job offers
after being fired).

**Migration (office.js, `MIGRATIONS`).** For every save that loads: a player on a computer team (not yours) whose
contract has ended — `exp < season` in the season and the draft, `exp <= season` in re-signing and free agency (the
draft has already dealt with every computer team's ended contracts by then) — gets `exp = season` (season) or
`season + 1` (re-signing, free agency), keeps his salary, and loses `ask` / `askY`. Idempotent: a fixed player no longer
matches. No save-shape change.

## Tests

- `tests/office-resign.mjs` (in run-all; needs old/v20 and old/v21 on PORT+20 / PORT+21, which the runner serves): in
  this version, the greyed row and its line, a ticked expiring player dropped from the deal, tradeCheck's refusal, next
  season's payroll in the rules, What would it take? skipping them, takeJob freeing them with a news line. Then in
  old/v21 and old/v20: trade an expiring player in the re-sign phase (the old game allowed it), load that save here (one
  more year at his salary, no asking price, migration idempotent), and for v21 also a save from the next season (his
  contract now runs through this season).
- `tests/office-teams.mjs` (in run-all): 9 / 9+ / rest split and best records chase, worst build; the label on the trade
  screen and the team page; a 31+ veteran, a 22-year-old prospect and a pick valued by a rebuilder, a contender and
  neutral; your own view neutral; the balance numbers above (overall within 5 points, broker ratio under 1.45, young-
  for-veteran sum ratio up 10%+); offers from teams that value the player (average rank under 10) with the news wording;
  Who's selling (only rebuilders' veterans, the Centers chip, Ask about him); AI trades only win → build; the deadline-
  week line.
- `tests/office-picks.mjs` (in run-all): prices by team for this, next and the season after, labels, the spread late in
  the season, pick lines on the trade screen, summer = opening-day price, exact-slot values and labels during the draft,
  trading your pick away (order, news, "via" on the board), trading up for a pick coming up, made picks dropping out of
  the lists, the Draft screen box and Trade this pick, and the draft finishing with this year's picks gone.
- `tests/office-trade.mjs` (in run-all): the cap limit in dollars and on screen, payroll after, the meter percentage and
  colour, both summary lines, `tradeCheck(deal)` off screen (screen's deal untouched; players a side does not own are
  dropped), the What-would note and its removal, and at 390x844: no bar with nothing ticked, a tap far down the list
  keeps the scroll and fills the bar, the bar's bottom = the tabs' top, green with the button on for an acceptable deal,
  Make this trade from the bar, and the bar below the last row at the end. `SHOTS=<dir>` saves screenshots.

## Extension points and hooks added (for the merge)

All in code I own; nothing added to other builders' regions of app.js.
- New slots inside `tradeView()` (the trade screen): `trade-team` (`tid`), `trade-verdict` (`tid, c`), `trade-bar`
  (`tid, c`). `trade-top` / `trade-bottom` keep their place and arguments.
- office.js registers: slots `trade-team`, `trade-verdict`, `trade-bar`, `trade-top` (Who's selling; registered first,
  so it sits above other features' trade-top content), `roster-team` (direction), `draft-top` (draft-day trades, live
  only); acts `of_dd`, `of_trpick`, `of_sell`, `of_sellpos`, `of_ask`; `on("dayEnd")` (deadline week); one
  `MIGRATIONS` step (B9). UI state (memory only): `UI.tradeNote`, `UI.ofDD`, `UI.ofSell`, `UI.ofSellPos`.
- No `emit` lines added. No `window.HG` additions (tests call the globals `tradeCheck`, `tradeSel`, `pickVal`,
  `pickInfo`, `pkProj`, `teamDirs`, `assetFor`, `pickFor`, `doTrade` directly; top-level names are visible in the page).
- Edited outside the trade / pick / owner code: `vMoves` now calls `tradeView()` for the trade tab (the old one-line
  branch moved into the trade section); `tests/t4.mjs` counts offers with the new news wording too.

## For builder 6 (Claude suggestions) and part 2

- Check a trade: `tradeCheck({ tid, A: [your player ids], B: [their ids], PA: [your pick keys], PB: [their pick
  keys] })` → `{ ok, msg, why, ratio, get, need, sides, rule }` (see F2). Never touches the screen. Pick keys:
  `pkKey(k)`; picks a side may trade: `tradablePicks(tid)`; labels `pkLabel(k)`, `pkProj(k)`.
- A team's view of a player or pick: `assetFor(p, tid)`, `pickFor(k, tid)`; neutral `asset(p)`, `pickVal(k)`; a team's
  direction `teamDir(tid)` with words `DIRTXT[d]`; all of them `teamDirs()`.
- What a team would give for a package of yours: `buildOffer(tid, cap?)` (uses `UI.tradeA` / `UI.tradePA` as your side;
  restores `UI.tradeTid / tradeB / tradePB`).
- Contract pricing (unchanged in part 1): `userAsk(p)` (his price to you now, after mood), `askFor(p, years)` (+5% per
  year away from the length he wants, `p.askY`), `mood(p)` → `{ k, why, f: [[reason, delta]], no }`, `fair(ovr, age)`,
  `canSign(tid, p)`, `canSignAt(p, years)`, `canResignAt(p, years)`, `committed(year, tid?)`, `capYear()`.
- Part 2 (F10 + R8 released players on the payroll as an optional league rule, P6, F5, F11): releasing is the `release`
  act in app.js (`a === "release"`, sets `tid = -1`, `setAsk`, emits `release`); owner code is `ownerReview()` /
  `G.owner` / `takeJob()`; new leagues start in `newGame()`. Keep `tradePay()` in mind if dead money is added to payroll:
  the trade rules and the F2 summary read it.

## Checking it on the phone

- Moves > Trade, pick a team, tick one of theirs far down the list: the bar appears above the tabs. Tick your players
  until it turns green, then tap Make this trade in the bar. Tick a big contract of theirs while over the cap to see the
  "take back up to" line. Tap What would it take? and read what it added.
- Pick rows on the same screen show "likely a top-5 pick" and so on. During the draft, Moves > Draft: tap Trade a pick,
  then Ask about it on a pick coming up, and What would it take?; after the trade the board shows "via".
- Under the team picker: the team's direction. Tap Who's selling? at the top of the Trade tab, try Centers, tap Ask
  about him. Roster > another team: Front office at the end. During the season, Home offers and news say why a team
  wants your player; in deadline week the news names buyers and sellers.
- In the re-sign phase, Moves > Trade: your expiring players are greyed out with the reason.

## Not verified

- Only Chromium at 390x844 (no Safari / real iPhone). `position: sticky` and `:has()` are supported by iOS Safari 15.4+.
- Dark mode was checked by screenshot for the trade screen (meter, summary, bar); the other new boxes use only the
  shared tokens and classes.

# Part 2

## F10 + R8 Contracts with consequences (released players still paid, extensions)

**For the player.**
- Release takes two taps: the first turns the button into "Tap again to release X" (red outline) with a line saying what
  it costs; the second, within 10 seconds, releases him. A tap after that only asks again. A second tap sooner than
  0.4 s after the first (a double tap) is ignored (review fix).
- League settings > Money > "Released players are still paid" (Off / On, off unless chosen; older leagues are off):
  "When on, releasing one of your players does not free his salary: it stays on your payroll, against the cap and in the
  luxury tax, until his contract would have ended." The Release button then reads "Release (you still owe him $7.4M a
  year through 2017–18)"; with the rule off "Release (his contract comes off your books)" as before. The release message
  repeats what is owed. Cap and contracts: a "Released players · still paid" list (name, through when, amount, and "On
  this season's payroll"), the rule in the rules paragraph, and each future season says "$3.4M to released players".
- Extensions: during the regular season until the trade deadline, your player in the last season of his contract has an
  "Extend his contract" box on his page (where the contract box goes): his price a year, the length he wants, market
  value ("what he could get next summer"), his mood factors, his price to you, payroll next season with him, and buttons
  "1 more yr · $9.7M" … "4 more yrs" (2 at 32+). A star on a losing team: "He will not talk about an extension: he wants
  to play for a winner." After signing: "Contract extension: $6.8M a year from 2016–17 through 2017–18. It takes over
  from his current deal when this season's draft is over." News: "You extend X: $6.8M a year for 2 more seasons, through
  2017–18." The cap sheet: "through 2015–16, then extended at $6.8M through 2017–18".

**Code (app.js, contracts).**
- `payroll(tid)` (top of app.js) now adds `deadPay(tid)`; `committed(y, tid)` counts extensions (`p.ext.sal` for seasons
  after `p.exp` through `p.ext.exp`) and `deadFor(y, tid)`. So finances (per-game salary, luxury tax), signing room, the
  AI re-sign check, trades (`tradePay`) and the cap sheet all see dead money and extensions with no other change.
- `G.dead = [{ id, n, tid, sal, y0, y1 }]` (absent in older saves = nothing). `deadFor(y, tid)`: sum of entries for that
  team covering season y, 0 while `opt("dead")` is off. `deadPay(tid) = deadFor(capYear(), tid)` (this season in the
  season, next season in the offseason, so a contract that just ended never counts). `deadCost(p)` → `[[sal, y0, y1], …]`
  (his contract from `capYear()` and any extension), `deadWords(parts)`.
- `release(p)`: records dead money when the rule is on and he is yours, drops `p.ext`, `tid = -1`, `setAsk`, out of the
  lineup order, emits `release` as before. The `release` act: `relArmed(p)` (UI.relId / UI.relT, 10 s) else arm and
  re-render; a tap under `REL_GAP` (400 ms) after arming does nothing (tests set `UI.relT -= 1000` before the second tap). `releaseBtn(p)`. Only your releases are recorded: computer teams cut only when a roster is over 15 (their
  lowest-rated, usually minimum deals), and the check on R8 warned that charging them adds to the payroll squeeze. A team
  you leave keeps paying what it owes (the entry keeps its `tid`).
- With the rule off nothing counts; `on("seasonStart")` (app.js) clears the list then, and otherwise drops entries that
  have ended. No set-off: if he signs elsewhere you still pay all of it.
- Extensions: `extOpen(p)` (yours, regular season, `p.exp === season`, no extension yet, `G.day < DL()`), `extY(p)` (the
  length he wants, fixed per player: 1–4, 1–2 at 32+ next season), `extAsk(p, y)` = fair(ovr, age + 1) × `mood(p).k`,
  +5% per year away from `extY`, `canExtendAt` (hard cap only: next season's committed + price ≤ cap; soft cap allows going
  over as for re-signing), `extend(p, y)` → "" or the reason, sets `p.ext = { sal, exp }`, news, emits `extend` (p, sal,
  years). `applyExt()` on `draftEnd` (not fantasy): `p.sal / p.exp` take the new deal before the expiring-contract loop, so
  he never reaches re-signing; `seasonStart` applies any left over. `extBox(p)` on the player sheet (the contract-box line:
  `mine ? extBox(p)`); slot `extend-box` (p) inside it, before the buttons (mine, for builder 6's contract features).
- `assetParts(p)`: the contract cost also counts extension years over his fair salary.

**Code (office.js).** `SDEF.dead = 0`; the settings row pushed onto `SOPT`'s Money group; a `MIGRATIONS` step that keeps
`G.dead` an array of well-formed entries (when present) and drops a malformed `p.ext`. `.btn.of-danger` in office.css.

**Tests.** `tests/office-contracts.mjs` (in run-all): two taps (and a stale first tap asks again), rule off frees the
salary, the settings row off by default with its description, rule on keeps this and future payrolls, the entry, cap
sheet list and future-season line, per-game salary cost includes him, release message, signing him back costs both,
extension box and lengths, stored deal and commitments, page and cap sheet, news, a star on a losing team says no, none
from the deadline on, the deal takes over after the draft (not on the re-sign list), next season keeps only what is
owed, rule off stops it counting, an overpaid extension lowers trade value; old/v21 and old/v20 saves: rule off, nothing
owed, two-tap release frees salary, extensions work, migration idempotent. `tests/t31.mjs` now taps Release twice.

**Phone check.** Roster > a player > Release: the button asks again in red; tap again. Office > League settings > Money:
turn on "Released players are still paid", release someone with years left, then Office > Cap and contracts (or the cap
button on a contract box): Released players. During the season, open a player whose contract ends this season: Extend
his contract.

## P6 Contract offers say what to expect as he ages

**For the player.** Every contract box (re-signing, free agents, extensions) has a line above the length buttons:
"What to expect. Players his age (33) usually lose about 3 points a year over the next 2 seasons. His likely overall in
the last season of each deal: 1 yr 74 · 2 yrs 71. Most players end up within 4 points of that." A young player short of his potential: "…
usually gain about 4 points a year, while still short of their potential (96 for him)." In the season a one-year deal
covers only this season, so "1 yr" shows today's rating.

**Code (app.js, contracts).**
- `AGEDEV` = `[up to age, below potential: mean, sd, at potential: mean, sd]` by the age `develop()` uses (his age in the
  season just played; the screen shows one more in the offseason), the same bands as develop(): ≤21 +5.5 (sd 3.2) / +1.5
  (2.5); 22–24 +3.7 (3.3) / −0.7 (2.5); 25–27 +1.5 (2.8) / −0.6 (2.4); 28–30 −1.15 (2.4); 31–33 −2.85 (2.8); 34–36 −4.55
  (2.6); 37+ −6 (2.6). Measured by calling develop() on fresh leagues (1995, 2002, 2009, 2016, 2023; 6 each): e.g. 28–30
  −1.06 to −1.15, 31–33 −2.85 to −3.0. Close to Stage 15's multi-season numbers (29–31 −1.9 there is by a different age
  grouping).
- `ageDev(a, below)`, `ageProj(p, y, start)` → `{ mid, lo, hi, n }`: steps the yearly mean (below potential: up to his
  potential; at it: the at-potential mean the first season, then, before 27, no change, with his potential following
  him, so the numbers never zigzag by a point; review fix), potential = overall from 27 as in develop(), spread = √(sum of variances),
  `n` = rating updates before the deal's last season (`"next"`: y, offseason deals and extensions; `"now"`: y − 1, in-season
  signings; one less for a player who just entered the league). `ageLine(p, yMax, start)`: the line; "his age" is the
  age the screen shows (`age + 1` in the offseason), the yearly rate is the average over the longest deal offered.
- Called from `dealBox` (start `off() ? "next" : "now"`) and `extBox` ("next").

**Measured (tests/office-age.mjs).** One-year projections over 6,042 players: mean miss 0.04–0.05; 82% land inside the
stated "within N points" (±1 sd, rounded, inclusive).

**Tests.** `tests/office-age.mjs` (in run-all): measures develop() on fresh leagues by AGEDEV band and fails if any band
is off by more than a point (it prints the measured table in AGEDEV's format: **if builder 1's aging changes (R4, P1)
move develop(), paste that table into AGEDEV**); projections right on average and about two thirds inside the spread;
the re-sign box line uses the age the screen shows (+1 in the offseason), each length's number, a veteran's numbers fall
with length; an in-season free agent's 1-year number is today's rating and uses today's age; the extension box has the
line; a young player grows toward his potential.

**Phone check.** In the re-sign phase or free agency, open a player: "What to expect" sits just above the length
buttons. During the season, an extension box has it too.

## F5 The owner sets goals each season, plus a page for your GM career

**For the player.**
- When a season starts, Home has "The owner's goals 2015–16" (under the team header, regular season and playoffs): each
  goal with its progress and "On track" (green) or "Behind" (red): "8th in the East, on pace for 44 wins", "12–20, on pace
  for 31 wins", "29% so far", "So far $2.1M ahead, with $4.5M of luxury tax still to pay", "Payroll $95.3M: $4.7M under
  the tax line"; in the playoffs "In the playoffs: conference semifinals", "Met: playing in the conference finals" or the
  result.
- Goals fit the team (by team rating rank at the start of the season): top 15% "Reach the conference finals" (the Finals
  when only two teams a conference qualify), to 70% "Make the playoffs", the rest "Win at least 25 games" (per 82) and,
  with three or more players 23 and under, "Give players 23 and under at least 25% of the minutes". Money: "Turn a
  profit" after a season that lost money, otherwise "Stay under the luxury tax line" when payroll is within $8M of it or
  over. One to three goals.
- Office > The owner: "judges you on four things" (Winning, Playoffs, Money, Goals bars), "Mood now: +0.8; after your
  3rd season, below −2.5 you are fired", "Goals for 2015–16" with progress and "Each goal met lifts the owner's mood by
  0.4; each one missed lowers it by 0.4", and "Last season (2014–15): 2 of 3 goals met, mood +0.4. ✓ … · ✗ …". In the
  offseason: "The owner sets goals for your team when the season starts."
- End of season news: "The owner's review of 2015–16: 1 of 2 goals met (…); missed: …. That moves the owner's mood
  neither way." and "The Golden State Warriors are the league's Front Office of the Year: from 30–52 to 52–30, and reached
  the conference finals." ("You are the league's …" when it is you).
- Office > Your career: record, titles, goals met (n/m), playoff trips, Front Office of the Year count, firings, number
  of teams; one row per season, newest first ("2015–16 · LAL" / "60–22 · Champions · goals 2 of 2 · Front Office of the
  Year · fired"), the last five with "Show all N seasons". Seasons from before this change: "–" for the team, with a note.
- The fired sheet says why: "The owner's mood ended at −3.1, below the −2.5 he accepts: winning poor, playoffs poor, money
  so-so, goals poor. Goals missed last season: …".

**Code (app.js, owner).**
- `GOALW = .4`; `GOALS[k] = { l(g) label, met(x, g) }` for `conf finals po wins young profit tax` (x = { t, f: this
  season's books, code: the team's t.hist round code }); `youngShare(tid)`; `goalLabel(g)`; `ownerTot(o)` = w + p + m + g.
- `setGoals()` → `G.owner.goals = { s, tid, rank, list: [{ k, n? }] }`; runs on `seasonStart` (registered in app.js, so
  before feature listeners) and in `takeJob` during the regular season.
- `ownerReview()`: as before, plus `o.g = .6·o.g + Σ(met ? +GOALW : −GOALW)`; the firing test uses `ownerTot`; this
  season's history row (when `G.history[0].s === season`) gets `ut` (your tid), `uab`, `un` (team name), `goals: [[k,
  label, met]]`, `gd` (the change), `mood` (the total the owner judged, money twice under Shoestring), `fired` (1: the
  mood; "now": a Win now job that missed the playoffs), `foy` (award); review news; `foyAward()`: score = (win% − last season's) ×
  82 + [0, 3, 6, 10, 14, 20][round code], no jump for a team without last season.
- `ownerHtml()`: the owner section (moved out of `vMore`, which now calls it), slots `owner-top` / `owner-bottom` (nothing registers on `owner-bottom` since the menu work: the career is on Office › Career) and
  `goal-progress` (g) inside it. `ownerGrace()` = seasons before a firing is allowed (3; F11 changes it).
- `takeJob` resets `G.owner` with `g: 0`. Slot `fired` added to the fired sheet in `vSheet` (one line).

**Code (office.js).** `OF_goalProg(g)` → [words, "ok" | "no" | ""], slot `goal-progress`, slot `home-top` (the Home
card), `OF_rec`, slot `office-career` (Your career, on Office › Career; it was `owner-bottom` before the menu work), act `of_career` (UI.ofCareer), slot `fired`. CSS `.of-goals`,
`.of-career`.

**Save.** `G.owner.goals`, `G.owner.g`, and history-row fields `ut uab un goals gd mood fired foy`; all optional. Older saves:
no goals until their next season starts, earlier rows show "–", `o.g` starts at 0. No migration step needed.

**Measured** (auto-play, 4 starting seasons × 6 teams from best to worst by rating × 6 seasons = 144 seasons): goals met
conf 70%, po 62%, wins 72%, young 52%, profit 69%, tax 67%; mean `o.g` +0.4 to +0.5 in every tier. Firings among the 96
seasons where one was allowed: 4 by the old three-part score, 5 with goals (rank 1–4: 0 / 0, 5–21: 1 / 2, 22+: 3 / 3), so
the firing balance is about the same; GOALW was left at 0.4 each way.

**Tests.** `tests/office-owner.mjs` (in run-all): goals for the best, a middle and the worst team, profit and tax goals;
the Home card with progress and status; Office's four bars, mood number and goals; the review row (team, goals, gd), the
mood change 0.4 a goal, the news line, the Front Office of the Year; Your career rows and "–" for an older row; last
season's review in the offseason; goals again next season; a firing with reasons and the row marked; a job taken during
the season gets fresh goals; old/v21 and old/v20 saves loaded mid-season: no goals, "–" for earlier seasons, this
season's row gets your team, goals from the next season.

**For the merge.** The season snapshot (`seasonSnap`, groundwork) stores `owner.total = w + p + m`; with goals the
owner's real total is `ownerTot(G.owner)` (adds `g`), and the snapshot's `user` could carry `G.history` row's `goals`.
League > History's "You" column shows `x.uab` (verify-office: office-6). Builder 6 (C23 Meet the
owner): `G.owner.goals`, `goalLabel(g)`, `OF_goalProg(g)`, `ownerTot()`.

**Phone check.** Home during the season: the owner's goals card. Office › Owner: The owner (four bars, mood number, goals); Office › Career: Your
career below it. Finish a season to see the review in News and Office.

## F11 Challenge modes when starting a league

**For the player.** The new-league screen has a fifth step (fourth with invented players), "Challenge · optional", with
chips No challenge / From the ground up / Win now / Draft and develop / Shoestring and a line saying the picked one's
goal and rules ("Win now. Win a title within 3 seasons. The owner fires you the first season you miss the playoffs, even
in your first three. Win it for its own achievement."). Each is a scenario with a goal and a deadline (our own names,
wording and rules; the review noted that three resemble another game's challenge settings, so they are framed as goals
with deadlines):
- **From the ground up**: your three best players are traded away for draft picks before the first game (each to the
  computer team that values him most, a different team each, for its picks worth up to about three quarters of him, at
  most three; news "From the ground up: you trade X to the Warriors for …"); the owner waits five seasons before he can
  fire you. Goal: a title within 8 seasons.
- **Win now**: the owner fires you the first season you miss the playoffs ("The owner has fired you: the Lakers missed
  the playoffs, and this was a Win now job."). Goal: a title within 3 seasons.
- **Draft and develop**: free agents only on minimum deals ($1.5M or less); re-signing your own and trades are fine.
  Goal: a title within 10 seasons.
- **Shoestring**: your payroll may not go over the luxury tax line: signings, re-signings, extensions and trades that
  would take it over are refused (minimum deals to fill a roster to 13 are fine), with "Shoestring challenge: that would
  take your payroll over the luxury tax line ($100M)." on the contract box, extension box and trade screen; paying any
  luxury tax ends the challenge; the owner counts money twice (mood and firing). Goal: a title within 8 seasons.
Office has a Challenge section above The owner: the goal, the start season, "3 seasons left, 2017–18 the last" (Shoestring
adds payroll against the tax line), the rules, and once it ends "Complete: won the title in …" (with the achievement, or
that commissioner mode stopped it counting) or "Over in …: you were fired / you paid luxury tax / no title by …. Its rules
no longer apply." News: "Challenge: Win now. Win a title by 2017–18.", "Challenge complete: …", "Achievement earned: Now
or never.", "Challenge over: … The league carries on without it." Achievements (in Office's list for every league, each
"picked when starting a league"): Back from nothing, Now or never, Grown at home, Penny wise.

**Code (app.js, owner).** `CHAL = { k: { n, yrs, ach } }`, `ACH.push` of the four; `chalOn(k?)`, `chalLast()`;
`chalStop(kind, add, pay, n)` → the refusal or "" (`sign`: `canSign` for your team and `canSignAt`; `resign`:
`canResignAt`; `extend`: `canExtendAt` / `extend`; `trade`: `tradeCheck` on your side, new `why: "challenge"`);
`dealBox` and `extBox` prefix the refusal to their fit line. `chalRebuild()`; `chalInit()` on `seasonStart` with
`first` (and `draftStart` of a fantasy draft): `G.chal = { k, s0, end: null }` from `UI.ofChal` (then cleared) or null,
and From the ground up's trades once the phase is regular (`G.chal.setup = 1`), before `setGoals`, so the owner's goals
follow the gutted roster. `chalReview(fired, f)` at the end of `ownerReview`. `ownerGrace()` 5 for From the ground up;
`ownerReview` fires on a missed playoff (round code 0) under Win now (not in commissioner mode) and counts `o.m` twice
under Shoestring (`ownerHtml` shows the same total). Rules stop once `G.chal.end` is set.

**Code (office.js).** `OF_CHTXT` (rules in words), `OF_goalTxt`, act `of_chal` (UI.ofChal), slot `start-setup` (the
step; reads no `G`), slot `owner-top` (Office section). One line added to `vStart` in app.js: `${slot("start-setup", n +
1)}` after the Difficulty section (`n` = steps so far, so the number follows the screen).

**Save.** `G.chal` (absent in older saves = no challenge; null = none chosen). No migration needed: `chalInit` only runs
for a league's first season, so an older save never gets one.

**Tests.** `tests/office-chal.mjs` (in run-all): the step (5, or 4 with invented players) and its chips; the picked
one's words; Start fixes it (news, Office section with seasons left and rules, achievements listed); a title completes it
with the achievement and news; the deadline passing ends it; Win now fires a team that misses the playoffs in its first
season and ends the challenge; From the ground up trades the three best to three teams for first-round picks (roster
refilled to 13+, news, five-season grace, goals follow) and, with a fantasy draft, only after the draft; Draft and
develop refuses a free agent above the minimum (with the box's reason) and allows minimum deals; Shoestring refuses a
signing, a salary-adding trade and an extension over the line, allows minimum fills, doubles money in the mood, and ends
when luxury tax is paid; old/v21 and old/v20 saves: no challenge, normal rules, and none added when the next season
starts.

**Phone check.** Office > Leagues > Start a new league: step 5 Challenge; pick one, Start; Office shows the Challenge
section above The owner.

## Part 2: extension points, hooks and edits outside the front-office code (for the merge)

- One-line slot calls added to screens I do not own: `${slot("start-setup", n + 1)}` in `vStart` after the Difficulty
  section (F11); `${slot("fired")}` in `vSheet`'s fired sheet (F5).
- `vMore`: the owner section moved into `ownerHtml()` (owner code); `vMore` calls it where the section was.
- Player sheet (contracts): the Release button line now calls `releaseBtn(p)`; the contract-box line adds
  `: mine ? extBox(p)` after the re-sign case.
- `payroll(tid)` (top of app.js) adds `deadPay(tid)`; `committed()` counts extensions and dead money.
- New slots in my own code: `owner-top`, `owner-bottom` (ownerHtml), `goal-progress` (g, inside the goals list),
  `extend-box` (p, inside the extension box).
- New event: `extend` (p, sal, years) when you extend a player (his `p.sal` is still the current deal).
- Hooks registered in app.js (contracts / owner), in this order: `draftEnd` (applyExt), `seasonStart` (extensions left
  over, dead money pruned), `draftStart` and `seasonStart` (chalInit), `seasonStart` (setGoals).
- office.js registers: settings row (`SOPT` Money) and `SDEF.dead`; slots `goal-progress`, `home-top`, `office-career`,
  `fired`, `start-setup`, `owner-top`; acts `of_career`, `of_chal`; two `MIGRATIONS` steps from part 1 and part 2 (B9,
  F10). UI state (memory only): `UI.relId`, `UI.relT`, `UI.ofCareer`, `UI.ofChal`.
- `ACH` gains four entries (`chal_rebuild`, `chal_now`, `chal_draft`, `chal_thrift`), pushed after `CHAL`.
- Tests changed: `tests/t31.mjs` taps Release twice. New tests at the end of LIST: `office-contracts`, `office-age`,
  `office-owner`, `office-chal`.

## For builder 6 (checking Claude's contract and trade suggestions)

All callable from the page (top-level names):
- Trades: `tradeCheck({ tid, A, B, PA, PB })` (part 1; may now also return `why: "challenge"` under Shoestring).
- Prices: `userAsk(p)`, `askFor(p, years)`, `mood(p)`, `fair(ovr, age)`; extensions: `extOpen(p)`, `extY(p)` (length he
  wants), `extAsk(p, years)`, `canExtendAt(p, years)`, `extend(p, years)` (→ "" or the reason; changes the league, so only
  on the player's tap).
- Room and rules: `canSign(tid, p)`, `canSignAt(p, years)`, `canResignAt(p, years)`, `committed(season, tid?)` (includes
  extensions and dead money), `capYear()`, `payroll(tid)` (includes dead money), `deadCost(p)` / `deadWords(parts)`
  (what releasing him would still cost), `chalStop(kind, add, pay, n)` (the running challenge's refusal or "").
- What to expect: `ageProj(p, years, "now" | "next")` → `{ mid, lo, hi, n }`, `ageLine(p, yMax, start)`.
- Owner: `G.owner.goals`, `goalLabel(g)`, `ownerTot()`, `OF_goalProg(g)` (office.js) → [words, "ok" | "no" | ""];
  challenge `G.chal`, `CHAL[k]`.

## Not verified (part 2)

- Only Chromium at 390x844 (no Safari or real iPhone). Dark mode checked by screenshot for the Home goals card, Office
  challenge and owner sections, the extension box and the armed Release button.
- The owner-goal balance was measured on 144 auto-played seasons (96 where a firing was allowed); a larger sample would
  pin the firing rate down better.
- AGEDEV matches develop() on this branch; builder 1's aging changes (R4, P1) will move it: `tests/office-age.mjs` fails
  then and prints the new table.

# Review (adversarial check of every item)

A second pass over F2, H11, F4, R9 + F6, B9, F10 + R8, P6, F5 and F11 against their full entries in items.json (idea,
evidence, skeptic check), with probes: new leagues from 1990 (27 teams), 2026 and invented players under each
challenge, two auto-played seasons each; old/v20 and old/v21 saves at every phase (regular season, draft, re-sign, free
agency) loaded here with every front-office screen and player sheet drawn, then two seasons played; draft-day trades
at the edges (the pick on the clock traded away and back, a second-round pick ten slots away, then the draft and the
offseason finished); three seasons with "Released players are still paid" on, a release and an extension each season
under Shoestring (payroll always = salaries + what is still owed). No page errors in any of them.

## Fixed

- **Cap sheet during the draft (F10).** It shows next season, where an extended player is under contract at his new
  salary, but it listed him under "Contracts up · contract ending" and left his new salary out of the payroll at the
  top (LAL test: $21.4M shown, $28.2M committed). `capHtml`: `onExt(p)` / `salAt(p)`; he is listed "extended through
  2017–18" at the new salary. Commit 01e3dae.
- **Fired sheet (F5, F11).** A Win now job that missed the playoffs said "The owner's mood ended at −1.9, below the
  −2.5 he accepts". The history row now keeps `mood` (the total judged, money twice under Shoestring) and `fired: "now"`;
  the sheet says "This was a Win now job, and the Lakers missed the playoffs: the owner fires you the first season that
  happens. His mood: −1.9 (…)". Commit 01e3dae.
- **Double tap on Release (F10).** Two taps a split second apart (a double tap) released the player. `REL_GAP` = 400 ms.
  Commit 01e3dae.
- **What to expect zigzag (P6).** A player at his potential before 27 showed 79 · 78 · 79 · 78 for one to four seasons
  (702 of 3,934 projections in 1990/2003/2016/2026 leagues went up, down and up again, or the reverse). Once he reaches
  his potential it now follows him and he holds steady until 27; 0 zigzags. One-season numbers are unchanged (the
  office-age measurement still passes). Commit dd95468.
- **Trade bar under Shoestring (F11, H11).** The bar cut the refusal to "Shoestring challenge: that would ta…"; it says
  "Over the tax line: Shoestring". Commit f4ce538.
- **Offseason ages on trade rows (F4).** Rows showed this season's age while Who's selling, the team direction and the
  player page show next season's in the offseason; they now match. Commit f4ce538.
- **Failure isolation (F5, F10, F11, P6).** The goals, the Front Office of the Year and the challenge review run inside
  `endSeason`; the owner section, the extension box and the What to expect line inside built-in screens. A throw would
  have stopped the season or blanked Office (with League settings and Leagues). `ofSafe(where, f, d)` logs it like a
  feature failure and skips it; `ownerHtml` / `ageLine` / `extBox` wrap `ofOwnerBody` / `ofAgeLineBody` /
  `ofExtBoxBody`. Commit a4d7b4c.
- **Trade rows hid an extension (F10).** "$6.6M to 2016" now reads "$6.6M to 2016, then $6.8M to 2018". Commit 6316830.

Tests added to existing files: office-contracts (double tap ignored; draft-phase cap sheet; extension on the trade row),
office-chal (fired sheet reason; the bar's Shoestring words), office-age (no zigzag over about 3,000 players), office-resign
(offseason age on trade rows), office-owner (goals, award, challenge review and owner section throwing: the season still
ends, Office still shows, each failure logged). t31 leaves a gap before its second Release tap.

**Results after the review.** Full regression `CHROME=/opt/pw-browsers/chromium PORT=4600 JOBS=2 RETRY=1 node
tests/run-all.mjs`: 40 of 40 pass in 2.9 min, no retries; `mig` passes too. Screenshots at 390x844 looked at: the
fired sheet (Win now, light and dark), the cap sheet during the draft with an extension, the extension box's What to
expect line, offseason trade rows, plus the builder's shots re-taken (trade bar, meter, draft-day box, Who's selling,
re-sign trade rows, owner, goals, career, challenge step and section, settings row, armed Release, released players).

## Checked and left as built

- F2 / H11: meter thresholds match the messages, cap limit = max(125% rule, room), What would it take? note tied to the
  deal; the bar settles above the tabs and never covers the last row (390x844 shots).
- F4: team-aware value only in trades and offers (asset() unchanged for keepers and sorting); AI-to-AI deals buyer→seller.
- R9 / F6: summer price = opening-day price; exact slots during the draft; picks already made drop out; "via" on the board.
- B9: greyed rows, tradeCheck refusal for off-screen deals, What would it take? skips them, takeJob frees them; the
  migration is idempotent and leaves legitimate contracts alone in every phase.
- F10 / R8: dead money only for your releases (the R8 check advised against charging computer teams); the rule is off
  for old saves; extensions take over at draftEnd before the re-sign list is built.
- F5: goals by rating rank and money; progress words; review news; Your career with "–" for older rows; the award.
- F11: four challenges with our own names and rules; old saves never get one (chalInit only on a league's first season).

## For the merge (beyond the part 1 and part 2 lists above)

- **canSign / canSignAt conflict with builder 1.** Both changed the same lines: builder 1 adds `|| ocFits(tid, ask)`
  inside the big OR, this branch appends `&& !(tid === G.userTid && chalStop("sign", ask, payroll(tid), n))` (canSign)
  and `&& !chalStop("sign", a, payroll(G.userTid), n)` (canSignAt) after it. Keep both.
- **Auto-play re-signing (builder 1's `autoSeason`)** calls `sign(p, G.userTid, userAsk(p), p.askY)` directly, so it skips
  `canResignAt` (hard cap) and `chalStop` (Shoestring). Under Shoestring auto-play can re-sign over the tax line; the
  challenge then ends when tax is paid. Fix there: `if (... && canResignAt(p, p.askY)) sign(...)`.
- **Retirement (builder 1)** treats a player whose contract ends this season as expiring even when he has an extension
  (`p.ext`); if P1 keeps players under contract from retiring on age alone, it should count `p.ext` too.
- **AGEDEV** must be re-pasted from `tests/office-age.mjs` output after builder 1's R4 / P1 (the test fails and prints it).
- **seasonSnap** (groundwork) stores `owner.total = w + p + m`; the real total is `ownerTot()` (+ `o.m` again under
  Shoestring), and this season's history row now has `mood`.
- **Release in other tests:** a second `act("release")` within 400 ms of the first is ignored; set `UI.relT -= 1000`
  between the taps (only t31 does this today; the other worktrees' t31 still taps once, which the merge replaces).
- **Claude trade GM (builder 6):** `AIF.trade` facts could carry the team's direction (`DIRTXT[teamDir(tid)]`) and
  `tradeCheck().ratio`, so their GM can say why; the verdict itself stays the game's.
- New top-level names in app.js from the review: `REL_GAP`, `ofSafe`, `ofOwnerBody`, `ofAgeLineBody`, `ofExtBoxBody`
  (checked against the other worktrees' files: no clash).

## Phone check (review fixes)

- Office > League settings > Money: "Released players are still paid" On. During the season extend a player in his
  last season, finish the playoffs, then during the draft open Cap and contracts: he is listed "extended through …".
- Roster > a player > Release: tap twice quickly: it only asks; tap again after a moment: released.
- Start a league with Win now on a weak team; when the season ends the fired sheet says it was a Win now job.
- Moves > Trade in the offseason: ages on the rows match the player pages.
