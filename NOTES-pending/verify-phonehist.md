# Verify fixes: phone screens, the Mac test runner, history pages

Findings from the independent verifiers on `claude/all-ideas-tfnb1v` @ 0f78ea1, fixed in the worktree
`/home/user/wt/fix-phonehist` (branch `fix/phonehist`). One entry per finding: cause, fix, test, commit, numbers.

## phonehist-1 (P10): the offer stop's button left him at the top of Home

- Cause: `ACTS.phsimend` with `k = "home"` only set the tab. Home draws Trade offers after the team card, the Home
  cards, Last games and Team leaders: measured at y = 1,177 px on a 390x844 page (scrollY 0), so the offer was not
  on the first screen.
- Fix (phone.js): the stop keeps the offer itself (`S.why.o`). The button is now "Review the offer" and opens that
  offer on the trade screen, exactly as Home's Review button does (`act("offer", { i })`: the deal loaded, the offer
  taken off Home's list). If the offer is somehow gone by then, Home with "That offer is no longer on the table."
- Test: `tests/phone-sims.mjs` taps the button with a real touch tap (`page.tap`) and checks the trade screen holds
  that exact deal (team, players, picks), the offer left Home's list, and the sticky trade bar ("You send … · you get
  Stephen Curry … Make this trade") is inside the 390x844 screen. Also checked with an AI-made offer in a 2024
  league (probe): Moves > Trade, the bar on the first screen.
