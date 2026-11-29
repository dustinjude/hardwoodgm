# Verifier findings: front office (fix/office)

Fixes for the independent verifiers' office findings (office-1 to office-9) on `claude/all-ideas-tfnb1v` @ 0f78ea1.
Worktree `/home/user/wt/fix-office`, branch `fix/office`. Each finding was reproduced first with the verifier's probe
(copied to the scratchpad and pointed at this worktree), and each new check fails on the old code (served from a copy of
0f78ea1) and passes now.

## office-1 (F6) and office-3 (B9): the 15-player limit in trades

**Cause.** `tradeCheck` refused any deal that left a side with more than 15 players (`x.n > RMAX`), whatever it had
before. After anyone drafts, rosters are 16 or 17, so on draft day every pick swap and one-for-one was refused ("You
would have 16 players"), and so was trading up with a future first. In the re-sign phase B9 had dropped your players
whose contracts are up from the trade payroll (`tradePay` = next season's) but they still counted as bodies, so every
one-for-one was refused there too ("payroll $79.6M … Roster after: 16 of 15").

**Fix (app.js, trades).**
- `rosterOver(now, n)` = `n > 15 && n > now`: the limit stops a deal only when it leaves a side over 15 with more
  players than it has now. A swap or a one-for-one never breaks it. Deals that add players to a full or over-full roster
  are still refused ("You would have 17 players").
- `tradeCount(tid)`: the roster count for trades leaves out your still-asking expiring players (`expiring`), the same
  set `tradePay` leaves out of the payroll, so salary and roster size agree. They leave unless you re-sign them, and
  re-signing does not check the roster (unchanged). `tradeSides` gives `now`, `n` and `up` (how many were left out).
- AI-to-AI trades (`aiTradeOnce`) use `rosterOver` for both teams; before, only the seller was checked and a buyer at 15
  could go to 16 (then cut by `fillRosters`).
- `doTrade` calls `fillRosters(false)` only in the season and the playoffs (re-check: it was "not in the offseason",
  which still ran it in a fantasy draft; see the end). In the offseason it cut every computer team over 15 at once after
  any user trade, which in the middle of the draft released their newest rookies. Rosters are filled and cut when the
  season starts (`startSeason`: `fillRosters(false)` before the summer's AI trades; `rosterProblem` stops your season at
  16+), and at the end of a fantasy draft (`endFantasy`: `fillRosters(true)`).
- office.js: the summary says "Roster after: 11 of 15, not counting 6 whose contracts are up." and, for a side left over
  15 by a swap, "You will need to get down to 15 before the season starts." / "They will cut down to 15 before the season
  starts." (red only when the rule stops the deal).

**Test.** `tests/fix-office-roster.mjs` (run-all): draft day after your first pick (you at 16): pick swaps with all 29
teams and one-for-ones judged on value or salary, a player for a pick still refused for you (17) and for them, trading up
for the next 8 picks with a future first never refused for the roster, the summary words, an accepted one-for-one with a
team at 16 goes through and the 22 teams over 15 keep their players; the season will not start at 16, every roster 12 to
15 on opening day; in the season a two-for-one into a full roster refused, a one-for-one fine; a rigged AI pair (the
buyer's first alone buys the veteran) refused at 15 and done at 14; 2016 LAL and 2005 DET re-sign phase: the trade
roster count = players under contract next season, every one-for-one judged on value, a deal past 15 under contract
refused, and the summary line. On the old code 16 of its checks fail.

**Measured.** Probes: after your first pick, 29 of 29 swaps refused for the roster → 0 (29 judged on value);
trading up 8 of 8 refused → 0. Re-sign phase (2016 LAL, 2024 BOS, 2005 DET, 1995 CHI): 28–29 of 29 one-for-ones refused
→ 0. AI-to-AI trades over 30 auto-played seasons (2004, 2012, 2020 starts, 10 seasons each, firings handled): before 40
in season + 12 in the offseason, 2 of them left a team over 15; after 51 + 12, none (the counts are random from run to
run; no drop from the buyer check). Opening-day rosters at most 15 in both.

**Commit.** b1e36c4.

## office-2 (F2, F6): What would it take? said "Nothing" when picks alone would do

**Cause.** When no single piece completed the deal, `whatWould` added your most valuable piece, usually a player. Asked
about a pick held by a team at 15, that put them at 16, a rule nothing else could mend, so the search failed even when
your firsts alone were accepted.

**Fix.** Each round still tries every piece alone, least missed first. When none does it, it adds the most valuable
piece that leaves the deal short only on value; failing that, the one closest on a rule only more from you can fix
(your salary or roster: fewest rules still broken, then the smallest salary gap); never one that breaks a rule on their
side. When their roster is why no player can go, the toast says "Nothing you have gets this done. They have 15 players,
so they can't take more players than they send you, and your picks are not enough."

**Test.** `tests/fix-office-whatwould.mjs` (run-all): 13 draft-day asks in three leagues about picks held by teams at
15+: whenever your four best picks would be accepted it finds a deal, never sends a player, and the toast when it fails;
plus a rigged over-the-cap case where no single player matches the salary and two do (passes on old and new code: the
salary search still works). On the old code: 0 of 13 found, including the cases picks alone would do.

**Measured.** Verifier's probe (3 leagues × slots 3, 5, 10): "Nothing" in 6 of 9 before, including two accepted
picks-only offers; now found in every case where picks alone are accepted (5 of 9 in one run), and the rest are deals
your picks cannot reach.

**Commit.** 984b0fc.

## office-4 (F4, F6): team directions and pick orders cached across leagues

**Cause.** `teamDirs` (`TDIR`, per week) and `pickOrders` (`PV`, per day) were keyed by season, phase, day / week, FA day
and team count. Switching to another league on the same week reused the other league's labels and pick order.

**Fix.** Both keys start with `lgKey()` (the league's uid and id), and `on("load")` in app.js drops both caches when a
league is loaded (switching, import, restore).

**Test.** `tests/fix-office-cache.mjs` (run-all): two 2016 leagues at day 12, the second with GSW, OKC and SA gutted;
back in the first, every direction equals a fresh computation and the Warriors' first is priced 8.3 (the first
league's), not 32.5–37.4 (the second's). Old code: 12–14 of 30 labels wrong and the pick at the other league's price.

**Commit.** ee1b42e.

## office-5 and office-9 (F5, P2): "0 of 1 goal met missed:"

**Cause.** The review news put "; " before "missed:" only when some goal was met; Office's "Last season" line always
said "goals". The season-in-review page (P2) shows the news line, so it had the same words.

**Fix.** Always "; missed: …"; "goal" / "goals" by the number of goals. Now: "0 of 1 goal met; missed: win at least 25
games." and "Last season (2019–20): 0 of 1 goal met, mood −0.4."

**Test.** `tests/fix-office-words.mjs` (run-all): 0 of 1, 1 of 2 and 1 of 1 in the news, the season-in-review page and
Office the next season.

**Commit.** f9907ba.

## office-6 (F5): League > History's You column

**Fix.** The cell reads "BOS · 29–53 · Missed the playoffs" when the row has your team (`uab`, kept since F5); rows from
older saves show the record alone. The table already scrolled sideways at 390 px (443 px wide before, 488 px now, in its
own scroll box with the season column fixed).

**Test.** `tests/fix-office-words.mjs`: a season with LAL, a new job with BOS, then League > History; a row without a
team.

**Commit.** bf9c8cc.

## office-7 (F6): Trade a pick was a 74 × 18 px link

**Fix.** A full-width `.btn alt` under the note (358 × 46 at 390 px, like Who's selling?), "Hide the picks" once open,
with `aria-expanded`. office.css `.of-dd-btn`.

**Test.** `tests/office-picks.mjs`: the button is at least 44 px tall and 300 px wide (old: 74 × 18).

**Commit.** d6a382a.

## office-8 (F2): hard-cap limit rounded up, "$0M"

**Cause.** `money()` rounds to the nearest $0.1M; under a hard cap the limit is what you send + $0.05M, so a $1M player
read "take back up to $1.1M", which the rule refuses.

**Fix.** `OF_limMoney` rounds the limit down to $0.1M ($1M there; $22.6M stays $22.6M). A side with no salary one way
says so: "You send no salary and get none.", "send no salary and get $17.1M", "send $17.1M and get no salary back".

**Test.** `tests/fix-office-words.mjs`: the hard-cap line, a player at the shown salary fits and $0.1M more does not,
pick-for-pick and one-way wording. `tests/office-trade.mjs` expects the limit rounded down.

**Commit.** 311985f.

## Also seen

- `tests/office-teams.mjs` "offers come from teams that value the player highly (average rank of 29)" failed once in a
  targeted run and passed alone. Measured 16 runs each: old code mean 6.2, max 13.0, 1 over 10; this branch mean 5.8, max
  11.6, 1 over 10. Cause: the rank is by `assetFor` alone, which is the same for every team in the middle, so an offer
  from a middle team (picked for its positional need) ranks about 10, right at the threshold. Not changed here (more
  tries did not narrow it: the spread is between leagues, not offers).
- `styleRanks` (player styles, app.js `STY`) is cached by season, phase and day without the league, the same pattern as
  office-4; not front-office code, left for its owner.

## Re-check (second pair of eyes)

Every finding's original repro was run again against this branch and against a copy of 0f78ea1 (served side by side),
the four new tests were run against the old code, and the fixes were pushed on: leagues from 1990, 2026 and an invented
2026 league through a season and offseason with a trade and What would it take? in every phase (season, draft, re-sign,
free agency); saves made on main (114f30a), v20 and v21 loaded here at the draft and in the re-sign phase (History's You
column shows the record alone, draft swaps after your first pick and re-sign one-for-ones judged on value, the next
season starts with every roster at 12 to 15); five quick taps on Trade a pick; light and dark mode at 390 × 844.

- office-1, office-3: fixed. Draft probe (2024 BOS): after your first pick 29 of 29 swaps refused → 29 judged on value;
  trading up 8 of 8 refused → 0. Re-sign probe (2016 LAL, 2024 BOS, 2005 DET, 1995 CHI): 28–29 of 29 one-for-ones
  refused for your roster → 0. The AI-to-AI buyer check is a behaviour change beyond the finding (a buyer at 15 paying
  with a pick alone is now refused instead of trading and cutting a player); before, 2 of 52 AI trades over 30 seasons
  were that kind, so it costs little.
- **Found and fixed here: a trade during a fantasy draft filled every roster with made-up players.** `doTrade` ran
  `fillRosters(false)` whenever `off()` was false, and `off()` is false in a fantasy draft (on 0f78ea1 it ran after
  every trade). Three rounds in, every computer roster has 3 players, so one trade filled 29 rosters to 13 with 290
  generated players. Now it runs only in the season and the playoffs; `endFantasy` fills and cuts the rosters as before.
  Test: `tests/fix-office-roster.mjs` (fantasy section: the trade moves only its two players, nothing is added, the
  draft still ends with every roster at 13 to 15). Old code: 290 players added. Commit 45638b9.
- office-2: fixed. Verifier's probe (3 leagues × Nos. 3, 5, 10): every ask where your firsts alone are accepted now
  finds a deal (before: "Nothing" in 6 of 9, two of them accepted picks-only offers); the rest get the roster toast. A
  small leftover: the toast ends "and your picks are not enough" even when you have no picks left (true, but plainer
  would be "you have no picks to offer"). Not changed.
- office-4: fixed. Stale probe: 13 of 30 labels wrong after switching leagues on the old code → 0.
- office-5, office-9: fixed (news, season-in-review page, Office's Last season line). Other "goals met" text is the
  career tile label, which is fine.
- office-6: fixed. The table is 402–452 px wide in its own scroll box (the page stays 390), the season column stays put.
  A screenshot taken after `scrollIntoView` on the table shows the Champion heading half under the fixed season column;
  that is the box scrolled a few pixels, not the layout (scrollLeft 0 shows it whole).
- office-7: fixed. 358 × 46 in light and dark; five quick taps leave it open with the right label and `aria-expanded`.
- office-8: fixed. A limit of $1.35M (125% rule) now reads $1.3M, $1.05M (hard cap) reads $1M.
- New tests fail on 0f78ea1: fix-office-roster 17 checks, fix-office-whatwould 3, fix-office-cache 2, fix-office-words
  8; office-picks' new size check fails on the old link (74 × 18). `office-trade` now expects the rounded-down limit,
  which is the new behaviour, not a weaker check (it still checks the exact `lim`).
- Tests after the re-check: full regression (`JOBS=2 RETRY=1`, port 3700) 101 of 101 passed, no retries, 6.7 min;
  `ONLY=mig,t26,t27` 3 of 3.
