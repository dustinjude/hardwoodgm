# Claude advisor features (builder 6, part 1: C4, C10, C11, C17, C21, C14, C23)

To be folded into NOTES.md as a stage entry. Code: `ai-advisors.js` / `ai-advisors.css`, kinds in
`netlify/functions/claude/kinds/`. No save-shape change: replies live in `AI` (memory); two small things are kept in the
KEEP store (IndexedDB `hardwoodgm-keep`, outside the save): the development explanation (`adv-prog`) and the locker-room
cooldowns (`adv-locker`). No `migrate()` or `MIGRATIONS` step was needed.

Rules every feature here follows: it runs only on a tap; it sends only its own facts (`AIF[kind]`); a structured reply
is checked by the game with its own rules before anything is shown, and anything that fails is left out with a plain
line ("That answer didn't fit…" + Ask again, which is a new call); nothing in the league changes until the player taps
one of the game's own buttons. All kinds use the function's defaults (Opus 5.5, adaptive thinking, `max_tokens` 16000,
50 s), with effort set per kind.

Shared helpers (top of `ai-advisors.js`): `AD_sgn` (signed numbers with a plain hyphen: the function's `txt()` cleaner
drops the minus sign U+2212 that the game's own lines use, so `AD_asc` converts those), `AD_cut`, `AD_strs`,
`AD_unusable(key, what)` + action `adretry` (forget the reply and ask again), `AD_where(p)`, `AD_range(age, below)` and
`AD_devText(p)` (the age table of `develop()`: **keep in step with develop()**; builder 1's R4 may change it),
`AD_adv(p)` (the player page's advanced line), `AD_lineup(n)`, `AD_teamFacts()`. Test hooks: `window.HG.AD`.

## C10 Who helps us more? (kind `compare`)

- Where: under the "Side by side" table on a player page (slot `compare-bottom`, args `o` = the player compared with,
  shown first in the table, `p` = the page's player). Button "Which one helps us more?".
- Key `compare:<o id>:<p id>:<season>:<phase>`.
- Facts (`AIF.compare`, about 3.2 KB): your team (record, conference rank, team rating, payroll, cap, cap room,
  identity), the lineup in order (13), and for each player: `pInfo` (a free agent's price is his price to you),
  where he is, all `RLAB` ratings, `styleOf` labels, the advanced line (PER, true shooting, usage, minutes) when he has
  played 5+ games at 8+ minutes, his last development row (before/after, reasons from `r[8]`, the growth / rebalance
  split), his usual range next year (`AD_devText`), injury, `asset()` trade value, and up to 5 real seasons from before
  the league began (`realRows`, the game's own hist.json data).
- Reply (schema): `{ pick: "first" | "second" | "even", headline, reasons[] }`, effort medium.
- Game's checks: pick must be one of the three, at least one reason (3 shown at most, 260 characters each). The bold
  line is the game's own: "For your team: <name>" or "Too close to call: it depends on what you need most". Claude's
  headline is dropped when it only repeats the pick or names only the other player (a contradiction). The table's
  numbers are untouched.
- Prompt: judge for this team's needs, "even" when close, development as likely ranges never promises, only the facts
  given, NO_REAL, PLAIN.
- Test: `tests/advisors-compare.mjs` (facts and order, the game's name for the pick, a bad pick → left out + Ask again
  → a new call, a contradicting headline and a fourth reason dropped, "even", 390 px, save untouched).
- On the phone: open one of your players, tap "Compare with…", open another player, scroll to the end of the table,
  tap "Which one helps us more?".

## C11 Explain this year's development report (kind `progress`)

- Where: the development report sheet gets "Explain this for my team" under the summary numbers (new slot `prog-top`,
  see below); a player page with a "Before <season>" line gets "Why did he change?" (slot `player-top`).
- Keys `progress:<league id>:<report season>` (team) and `progress:<league id>:<report season>:<player id>`.
- Facts (`AIF.progress`): report season, team, coaching level and its nudge in words (`AD_coachRule`: level 4 = each
  of your players has a 15% chance of +1, level 2 = 15% chance of −1), the age table and unusual years in words, your
  team's average before/after and how many rose/fell, and per player (lineup order): age this season, lineup spot,
  contract, overall and potential before/after, the three biggest rating changes (`progBits`), the growth / rebalance
  split (`progSplit`), the reasons `develop()` recorded (`r[8]`: breakout year, setback year, late bloomer, rough year,
  sudden decline, coaching staff helped / budget held him back) and his usual range for his age; the league's five
  biggest risers and drops. One-player version: the same base plus that player's row.
- Reply: streamed prose, effort low. Team: headline, then sections Up / Down / What it means (drawn with `head`), about
  220 words. One player: two or three sentences, no headings.
- Prompt rules: only age and the recorded reasons; say development has a random part; the league rebalance is a
  rebalance, never the player's fault; never invent offseason stories; NO_REAL.
- Kept: when the team explanation finishes (`ai-actions` slot), it is put in KEEP kind `adv-prog`, key = report season,
  `{ key, text, made }`. Opening the report again (also after a reload) reads it back (`AD_progSeed`) and shows it
  without a new call. Player explanations are memory only. `on("load")` clears the lookup memo.
- Test: `tests/advisors-prog.mjs` (button at the top of the report, facts with reasons and ranges, the explanation
  drawn with headings, kept in KEEP, shown again after a page reload with no new call, the one-player version, 390 px).
- On the phone: Roster > Player development (or the report that opens at the start of a season) > "Explain this for my
  team"; or a player's page > "Why did he change?".

## C4 Find me a trade (kind `tradefind`)

- Where: Moves > Trade, at the top (slot `trade-top`), hidden while trading is shut (`tradeShut()`). Closed it is one
  button, "Find me a trade"; open it has goal chips (Upgrade a starter, Get younger, Win now, Clear cap room for next
  summer, Move an expiring contract), position chips (Any, Guards, Forwards, Centers) and a fold-out list of your
  players to mark "won't trade". State in `AD_TF` (memory; reset on `load`).
- The game builds the offers (`AD_tfCands(key)`), never Claude:
  - `AD_withTrade(d, fn)` sets `UI.tradeTid/A/B/PA/PB` to a deal and puts them back in a `finally`; `AD_ok(d)` is
    `tradeCheck()` through it. Builder 3's functions are only called (`tradeCheck`, `asset`, `pickVal`,
    `tradablePicks`, `pkKey/pkFind/pkLabel`), never changed.
  - `AD_buy(d, allow, ex)`: our side, cheapest piece that makes it pass, else add the most valuable and go again (the
    "What would it take?" search), at most four rounds; players and our tradable picks worth more than 0.5.
    `AD_sell(d, allow, ex)`: their best pieces while they still say yes, at most three (the "Shop what I send" search).
    `AD_sweeten(d)`: up to two of our cheapest picks.
  - Goals. Upgrade: their players (fitting the position, healthy within 10 games) better than your worst healthy
    starter at that position (top 24 by overall); we never send someone within 2 of the player coming back. Younger:
    their players 23 and under with potential at least max(70, that bar), paid for with our players 26 and older. Win
    now: their players 25 and older better than the bar, paid for with our players 24 and under or outside the top five,
    always worse than him. Cap room: each of our five biggest contracts that run past next season (salary 2+) for one
    of their expiring players (cheapest first), with a sweetener if needed. Expiring: each of our four biggest
    expiring contracts (1.5+) sold to every team.
  - Never offered: players you keep or left out (Not …), players whose contracts ran out (`exp < capYear()`), deals an
    earlier round showed. At most two deals a team; the best 16 get the game's numbers (`AD_after`: payroll now, next
    season's commitments `committed(capYear()+1)`, team rating before and after, with the players' `tid`s and
    `G.order` changed for a moment and put back in a `finally`; incoming players slot into the order by overall), then
    the best 10 are sent (by rating gain; cap room by next season's payroll; younger by youth and potential).
  - Measured (2016 Houston, day 10, Chrome on Linux): 18-36 ms per goal; 4-10 offers per goal (Win now sometimes 0-1:
    Houston has little youth). Every built offer passes `tradeCheck`; the trade screen, every player's team and the
    lineup order are unchanged afterwards (test).
- Nothing built: a plain line ("The game couldn't build an offer…") and no call.
- Facts (`AIF.tradefind`, about 3-5 KB): goal, position, kept and left-out names, your team (record, rank, rating,
  payroll, cap, tax line, next season's commitments, cap rules sentence, identity), your roster, the deals (team and
  record, both sides with age, overall, potential, salary and years, picks by label, payroll / next season / rating
  before and after), and what earlier rounds suggested.
- Reply (schema): `{ picks: [{ deal, why }], note }`, effort medium. Claude chooses only by deal number.
- Game's checks (`AD_tfPicks`, `AD_tfShow`): only numbers on the game's list, each once, three at most ("N of Claude's
  picks were not on the game's list and were left out"). Each card is judged again when drawn (`AD_judge`: players
  still on those teams, picks still tradable, nothing kept, contracts not run out, then `tradeCheck`) and shows only
  the game's verdict, payroll, next season and team rating, then Claude's reason. A broken deal says "This deal no
  longer works: …" and has no Load button.
- Buttons: Load this trade (`adtfload`: fills the trade screen and scrolls to it; you still tap Make this trade), More
  ideas (`adtfmore`, a new call that skips what was shown), Not <player> chips (`adtfnot`), Try again / Ask again.
- Key `tradefind:<season>:<phase>:<day>:<fa day>:<goal>:<position>:<kept ids>:<left-out ids>:<round>`.
- Merge note for builder 3: if `tradeCheck()` stops reading `UI.trade*` or changes its return shape (`{ ok, msg }`),
  `AD_withTrade` / `AD_judge` need the same change. If B9 makes expired contracts untradable some other way, `AD_live`
  already leaves them out.
- Test: `tests/advisors-trade.mjs`.
- On the phone: Moves > Trade > Find me a trade > pick a goal > Find trades > read the cards > Load this trade.

## C17 Tonight's opponent: scouting report and a plan tested in practice games (kind `pregame`)

- Where: Home gets a "Tonight" (or "Next game") card under the team header (slot `home-top`) whenever you have a game
  coming in the regular season or the playoffs; the Play sheet has the same box (slot `play-sheet`).
- Key `pregame:<season>:<phase>:<game day | playoff day>:<opponent>:<home team>` (`AD_next()` finds the game: the next
  scheduled day with your game, or `coachMatch(true)` in the playoffs).
- Tap "Scout tonight's opponent": first `AD_practice(500, coach's plan)`, then the call, so the coach's practice result
  goes with the facts. Practice games: `makeGame(h, a, ctx, -1, {})` stepped to the end without `finish()`, so no
  stats, results, injuries or saves change; your team's `t.st` is set to the plan only inside each synchronous chunk of
  25 games (with `dayCtx()` rebuilt once with it, because the rotation setting is baked into `ctx.rots`) and put back in
  a `finally`; chunks run with `setTimeout(0)`. A league that moves on meanwhile (day, either roster or an injury
  changes: `AD_pgSig`) stops the test. Measured: 500 games in 180-250 ms in headless Chrome on Linux (the whole tap to
  a tested plan about 0.5 s with the stub); expect a few times that on an iPhone.
- Facts (`AIF.pregame`, about 3.6 KB): home or away, today or not, the playoff series score, head to head this season
  and in this league, and for both teams: record, conference rank, last ten and streak (from `G.sc`), identity, the six
  scout ranks, the rotation (expected minutes, per-game stats, free-throw %, style labels; your players with ids so a
  star can be named), injured players. The coach's plan (`autoPlan` with its reasons, pace from `paceStep(t.pv)`,
  rotation normal / tight in the playoffs), your current Team strategy (`stratSummary`), the opponent's plan
  (`planFor`), and the coach's practice result.
- Reply (schema): `{ headline, report, keys[], plan: { pace -1|0|1, off bal|in|three|star, star id|null, def
  norm|press|pack, rot tight|norm|deep }, why }`, effort medium. The prompt carries the measured tactic effects (NOTES
  stages 9 and 16) and says the coach is unnamed and only the game's tactics exist.
- Game's checks (`AD_pgPlan`): every setting must be an allowed value (otherwise the default: normal pace, balanced,
  normal defense, normal rotation); a featured player must be on your team and healthy (`AD_starBad`), otherwise the
  plan stays balanced with a note. The report is cut to three paragraphs, keys to three. Then `AD_pgTest` plays 500
  practice games with the checked plan and the card shows: the plan in Team strategy words, what the coach would pick,
  Claude's why, both practice results (win share and margin), and "About the same" when they differ by less than 1.5
  points a game (two 500-game runs differ by up to about that from luck: margins spread about 11.5 a game). A plan
  identical to the coach's is not tested twice.
- Buttons (only once tested), each checked again at the tap (`AD_pgReady`: still that game, today, star healthy):
  Play tonight with this plan (`adpgplay`: `t.st` = plan around `playDays(1)` or `playPlayoffs("day")`, put back in a
  `finally` and saved again; outlined, not green, when the plan did 1.5+ worse), Coach tonight's game with this plan
  (`adpgcoach`: `t.st` = plan around `startCoach`, so the coached game starts from it, its first scouting note says so),
  Make it my team strategy (`adpgkeep`: `t.st` = plan, saved). The report and keys are folded under "Read the report".
- Test: `tests/advisors-pregame.mjs` (the card, practice before the call and its result in the facts, nothing in the
  league changes, the plan check, both results shown, keep / play tonight (the game log shows the plan was used, the
  strategy is back afterwards) / coach with it, the Play sheet box, 390 px).
- On the phone: Home > Tonight > Scout tonight's opponent > wait for the practice games > read the plan > pick a
  button (or Read the report first).

## C21 Assistant coach at timeouts (kind `timeout`)

- Where: coach mode, right under the bold pause message and above Resume (new slot `coach-pause`, see below), only
  while a started coached game is stopped (`C.started && C.paused && !C.done`): quarter breaks, two minutes left, an
  opponent run, a fifth foul, your Timeout or Pause. Button "Ask your assistant coach".
- Key `timeout:<season>:<d day | p playoff day>:<home>:<away>:<minute>` (`C.game.slice`). When the clock moves the key
  changes, so earlier advice is never shown again, and a reply that arrives after Resume is never drawn.
- Facts (`AIF.timeout`, about 4.6 KB): why it stopped (`C.msg`), the clock in words and minutes left in the period,
  whether you are in a timeout now, and for both teams: points, quarter lines, timeouts left, a run of 4+, tactics
  (pace, offense with the featured player's name, defense, coach or hand subs), every player with his number `k`, on
  the floor or bench (for you: the five who will play the next minute, `us.lock` under hand subs), minutes, points,
  rebounds, assists, shooting lines, turnovers, fouls, energy and free-throw %; the scouting notes; the last 14 plays.
- Reply (schema): `{ say, pace, off, star, def, subs: [{ out, in }], timeout }` with nulls for "leave it", effort low
  (the game is waiting; the rules are spelled out in the prompt). The system prompt holds the engine's rules (energy
  and the tired-player penalty, six fouls, what a timeout does, the computer's own timeouts and late fouling, the
  momentum boost, who shoots late) and the measured coaching effects from NOTES stage 9.
- Game's checks (`AD_toCheck`): allowed values only; a featured player must exist and have fewer than 6 fouls; at most
  two subs, the one going out must be on the floor (the five for the next minute), the one coming in on the bench with
  fewer than 6 fouls, no player twice; a timeout only with timeouts left and not while already in one. Settings that
  are already in place are not listed. Everything left out is named in one plain line ("Left out by the game: …").
- Make these changes (`adto`): checked again at the tap, then the same steps as the Tactics chips (`cset`, `cstar`),
  the Lineup swap (`csel`: hand subs on, `us.lock` = the new five) and the Timeout button (`cto`: `game.timeout`, the
  game stays paused with the timeout message). A note says a substitution takes over subs from the coach. Afterwards
  the box lists what was made ("Made:") and says to tap Resume. Nothing changes without the tap.
- Test: `tests/advisors-timeout.mjs` (no box before the start or while running, placement under the message, facts,
  checks, the changes made exactly like the buttons, timeouts with none left, the key moving with the clock, stale
  advice can't be applied, 390 px).
- On the phone: Play > Coach your next game > Start; at a stop (or after Pause / Timeout) tap "Ask your assistant
  coach", read it, tap "Make these changes" if you agree, then Resume.

## Extension points added to app.js (one line each)

- `slot("prog-top")` in `progHtml()`, right after the summary numbers (before the filter chips). No args.
- `slot("coach-pause", C)` in `coachHtml()`, right after the bold pause message (`C.msg`), before the Start / Resume
  row. Arg: `UI.coach`. Redrawn on full renders only, like `coach-side`.

## Function tests (`tests/fn-claude.mjs`, section 10)

Every advisor schema is checked against what structured outputs accept (no min/max/length limits, every object closed
with all properties required). Per kind: effort, a line of the prompt, a reply. compare: medium, schema, data comes back,
both players and hyphenated minus signs reach the prompt. progress: low, streamed, reasons and the rebalance reach the
prompt, the one-player form. tradefind: medium, picks by deal number, the game's deals and numbers and the earlier
rounds reach the prompt. pregame: medium, the plan's allowed values, ids, injuries, the coach's plan and its practice
result reach the prompt, the measured effects and "never name a real coach" are in the rules. timeout: low, the controls' allowed values, numbered players with energy and fouls, the run and the
plays reach the prompt, the engine's rules and measured effects are in the system prompt.
