# Front office (builder 3): part 1 of 2

To be folded into NOTES.md as a stage entry. Items in part 1: F2, H11, R9 + F6, F4, B9. Part 2 (F10 + R8, P6, F5, F11)
is built after this in the same worktree (`/home/user/wt/office`, branch `build/office`).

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
- `tradeSides(S)` → per side `{ tid, me, out, in, pay, after, n, lim }`; `lim` = the most salary that side may take
  back: `max(hard cap ? out + .05 : out × 1.25 + .1, cap − pay + out)`, `Infinity` with no cap. The cap check itself is
  unchanged (`pay − out + in > cap && in > 125% rule`).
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

## Tests

- `tests/office-trade.mjs` (in run-all): the cap limit in dollars and on screen, payroll after, the meter percentage and
  colour, both summary lines, `tradeCheck(deal)` off screen (screen's deal untouched; players a side does not own are
  dropped), the What-would note and its removal, and at 390x844: no bar with nothing ticked, a tap far down the list
  keeps the scroll and fills the bar, the bar's bottom = the tabs' top, green with the button on for an acceptable deal,
  Make this trade from the bar, and the bar below the last row at the end. `SHOTS=<dir>` saves screenshots.

## Checking it on the phone

Moves > Trade, pick a team, tick one of theirs far down the list: the bar appears above the tabs. Tick your players
until it turns green, then tap Make this trade in the bar. Tick a big contract of theirs while over the cap to see the
"take back up to" line.
