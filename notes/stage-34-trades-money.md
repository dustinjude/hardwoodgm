# Stage 34: trades and money

From a review that played to win: trades alone took bad teams to 46 to 65 wins on Hard, computer teams gave away coming stars, and cash only ever grew.

## Trade values

Measured: 64 league seasons (starts 2026 twice, 1996, 2010; 16 each), every player every season. Value of one season at rating o: `(o - 58)^3 / 350`.

`playVal(age, ovr, pot, d, from)`: nine seasons ahead, mean change `valStep(age, gap to potential)`, spread `sd 3.4` a year with memory `.72`, chance to still be there `valStay(age)`, each later season times `d`; average times 1.3 (keeps a prime player's price where it was). Results are cached (`VALC`).

| Group | Real worth (d = .74) | Model | Old formula, same units |
|---|---|---|---|
| 90+, age 33-36 | 80 | 79 | about 40 |
| 85-89, age 33-36 | 42 | 42 | about 23 |
| 85-89, age 25-28 | 60 | 60 | 60 |
| 74-78 with 88+ potential, 22 or under | 32 | 30 | about 40 |
| 62-69 with 80-86 potential, 22 or under | 8 | 7 | about 13 |

- Patience `TVAL.d`: contender .68, middle .74, rebuilding .8. It replaces `dirMul`.
- In the summer a player's walk starts next season (he has yet to develop); a player drafted this summer starts now.
- Contracts: overpay is measured against a fair salary for his expected rating halfway through the contract.
- `coreMul`: what they ask for a 92+ or a 23-or-younger with 88+ potential is 25% more, and 15% more for either of a team's two best.
- Difficulty: .98 / 1.1 / 1.3 (was .98 / 1.08 / 1.22). `AD_ctValue` in ai-advisors.js repeats both.
- `SLOTV = 4 + 66 exp(-(slot - 1) / 7.5)`, close to what a class's prospects are worth to `playVal`.
- Computer trades: `MKT.hope` 86 and never swapped (`mktHope`); the buyer pays at most 1.2 times the veteran's worth to him (was 1.6) and never adds a `mktHope` player for anyone under 88. Age counts as of the season just played, so a 23-year-old is protected in the summer too. A first-round pick worth more than the veteran stays home and the buyer offers young reserves alone; these deals run at 6 to 8 a season (12.8 before, many of them lopsided).

One-for-one bot on day one, up to six trades: 2010 on Hard, four bad teams, before 60-65 wins, after 19-39. 2026 on Normal after: 19-33 wins (Hard before: 53-58). A tougher bot that also spends every first-round pick and two-for-ones: Washington 2026 on Hard 35-49 wins, Orlando 2004 on Normal 49-63 wins (it starts at a rating of 38). Offers to you (`aiOffer`): what a team would pay counts 2.5 times, since opinions now sit closer together; callers value the player within 0 to 4% of the best price, and offers are about a quarter rarer (259 in 800 tries, was 335).

Trades between teams: about 22 a season, as before.

## Money

- TV share 40% of the cap, plus up to 15% x (1 - market) for a small market (was a flat $40M).
- Minimum payroll `FLOOR` 85% of the cap: the difference is paid when the books close. Not with the cap off.
- Staff a season, levels 1-5: coaching 1/2/4/8/14, medical .5/1/2/4/7, arena 1/2/3.5/6/10.
- Building projects: `G.fin.up = { p, m, a, s }`, optional; $40M, $65M, $100M; one a season; two taps. Practice facility: 10% a level of one extra point in `develop()`. Medical center: 8% a level fewer and shorter injuries. Arena: 6% a level on tickets and merchandise. A new job starts without them (`newFin`).
- Auto-play re-signs the best first and only while the tax is affordable.

Six auto-played seasons: bad big-market teams +$3M to +$11M (was about +$50M), good teams from -$5M to +$21M.

## Save

`G.fin.up` only. Missing means none; a broken one is dropped by a `MIGRATIONS` step. Older leagues get the new prices and books at once.

## Left as is

A contender can still buy a veteran with its future picks: that is the intended price. The computer teams have no books and build nothing.
