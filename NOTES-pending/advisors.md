# Claude advisor features (builder 6, part 1: C4, C10, C11, C17, C21, C14, C23)

To be folded into NOTES.md as a stage entry. Code: `ai-advisors.js` / `ai-advisors.css`, kinds in
`netlify/functions/claude/kinds/`. No save-shape change: replies live in `AI` (memory); two small things are kept in the
KEEP store (IndexedDB `hardwoodgm-keep`, outside the save): the development explanation (`adv-prog`) and the locker-room
cooldowns (`adv-locker`). No `migrate()` or `MIGRATIONS` step was needed.

Rules every feature here follows: it runs only on a tap; it sends only its own facts (`AIF[kind]`); a structured reply
is checked by the game with its own rules before anything is shown, and anything that fails is left out with a plain
line ("That answer didn't fit…" + Ask again, which is a new call); nothing in the league changes until the player taps
one of the game's own buttons. All kinds use the function's defaults (its default model, adaptive thinking, `max_tokens` 16000,
50 s), with effort set per kind.

Shared helpers (top of `ai-advisors.js`): `AD_sgn` (signed numbers with a plain hyphen: the function's `txt()` cleaner
drops the minus sign U+2212 that the game's own lines use, so `AD_asc` converts those), `AD_cut`, `AD_strs`,
`AD_unusable(key, what)` (also marks the reply `unusable`, so no Keep button is drawn under it; verify-aiplumb) +
action `adretry` (forget the reply and ask again), `AD_where(p)`, `AD_range(age, below)` and
`AD_devText(p)` (the engine's own age table `AGE.c` and `AGE.sd`, read at every call since verify-aiplumb, so a tuned
table is what Claude is told; the breakout / setback / late-bloom / rough-year odds are written inside `develop()`, so
they are copied in `AD_EV`, and tests/fix-aiplumb-advisors checks them against `develop()`'s source; `AD_ages()` and
`AD_evWords()` give the same in words for the development report),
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
  - Goals. Upgrade: their players (fitting the position, healthy within 10 games) 2 to 12 better than your worst
    healthy starter at that position (the bar), cheapest in trade value first (30); we never send someone within 2 of
    the player coming back. Younger: their players 23 and under with potential at least max(70, bar), highest
    potential first (24), paid for with our players 26 and older. Win now: their players 25 and older, 1 to 14 better
    than the bar, cheapest first (30), paid for with our players 24 and under or outside the top five, always worse
    than him. Cap room: each of our five biggest contracts that run past next season (salary 2+) for one of their
    expiring players (cheapest first), with a sweetener if needed. Expiring: each of our four biggest expiring
    contracts (1.5+) sold to every team. (A first version took the 24 best players above the bar: those were the
    league's stars, out of reach, and upgrades came back with 0 to 4 offers; the band and cheapest-first order fixed it.)
  - Never offered: players you keep or left out (Not …), players whose contracts ran out (`exp < capYear()`), deals an
    earlier round showed. At most two deals a team; the best 16 get the game's numbers (`AD_after`: payroll now, next
    season's commitments `committed(capYear()+1)`, team rating before and after, with the players' `tid`s and
    `G.order` changed for a moment and put back in a `finally`; incoming players slot into the order by overall), then
    the best 10 are sent (by rating gain; cap room by next season's payroll; younger by youth and potential, with half
    the rating change counted).
  - Measured (2016 Houston, day 10, Chrome on Linux, five runs): 8-41 ms per goal; 9-10 offers for every goal. Every built offer passes `tradeCheck`; the trade screen, every player's team and the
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

## C14 Locker room messages (kind `locker`)

- Where: Home, a "Locker room" card (slot `home-top`, after the Tonight card), shown only when the game's rules flag
  someone. Names and the game's reason come first ("Trevor Ariza · wants more minutes: 15.0 a game"); each name opens
  his page, each row has Reply / Read / Close; one row open at a time (`AD_LK.open`).
- Triggers (`AD_lkFlags`, existing rules only, one reason a player, four players at most, in this order): won't
  re-sign (`mood(p).no`, at re-signing for a player with a price, or in the second half of the season of his last
  contract year), wanted more minutes (in the offseason `mood(p).f`, which judges last season's line; during the
  season the same rule on this season's line once he has 20 games, and nobody already over 20 a game this season),
  injured 5+ games (season and playoffs), a development swing of 4+ (first 14 days of the season), contract year (70+
  overall, `exp === season`, second half of the season), your new draft pick (`p.mine && p.fresh === season`, offseason),
  a player you let go (`prevTid` = you, 60+, free agency; the best two at most).
- Cooldown: a player writes about the same thing at most once every 21 days. Day count `AD_lkT()` runs on through the
  season (regular days, playoffs from 200, draft 260, re-sign 270, free agency 280+, +400 a season). A pair is put on
  cooldown when his message arrives or when you answer; the batch stays on screen for the rest of that week
  (`AD_lkWeek`). Kept in KEEP kind `adv-locker`, key `cd` (`{ "<id>:<reason>": { t, wk } }`, entries older than 60 days
  dropped); read once per league (`on("load")`), and nothing is written until that read is back, so a reload never
  wipes it.
- Facts (`AIF.locker`, about 1-2 KB): team line, and per player: id, name, position, age, overall, potential, contract
  (yours only), the game's reason, minutes and points a game, lineup spot, playing-time setting, mood reasons, whether he
  won't re-sign, his last three games from the box scores already loaded (`gameLog`), style labels.
- Reply (schema): `{ messages: [{ id, text }] }`, effort low. Prompt: first person, 40-70 words, only the game's
  reason, no threats the game doesn't carry out (trade demands, refusing to play, media, holdouts), only a flagged player
  may say he won't re-sign, no hometowns / family / off-court life, NO_REAL.
- Game's checks (`AD_lkMsgs`): only ids in the batch, the first message per id, 400 characters at most; nothing usable
  → "Those messages didn't fit" + Ask again.
- Reply buttons (the game's, `AD_lkBtns`, shown with or without Claude, only those that can work now): Give him more
  minutes / Give him fewer minutes / Promise him minutes / Let the coach decide (`p.pt` = 1 / -1 / 1 / 0, the playing-time
  chips; saved), Keep his role, See what teams would give (puts him alone on your side of the trade screen and runs the
  built-in `shop` action: "Shop what I send to every team"; only when trading is open and his contract is live), Open
  his page, Understood / Wish him well / Wish him a quick recovery. A toast says what changed; the row then says "You
  answered: …".
- Test: `tests/advisors-locker.mjs` (no card without flags, flags and order, facts, only batch messages, one open at a
  time, more minutes sets `pt`, the trading-block search, cooldowns kept and honoured after a reload and ended after
  three weeks, buttons without Claude, 390 px).
- On the phone: Home > Locker room (when it shows) > Read their messages > open a name > tap a reply.

## C23 Meet the owner (kind `owner`)

- Where: Office › Owner, right under the owner's section (slot `office-owner`; it was `office-top`, above it, before the menu work), a "Meet the owner" box.
- Meetings (`AD_owKey`): an event first, if any (the owner asks: a red line "The owner wants to talk about …"):
  you traded away an 85+ player (the `trade` hook, memory only, for 14 days), the team is in debt (`broke()`), payroll
  over the luxury tax line; otherwise the season review in the offseason after his first review (`owner.yrs > 0`), or a
  check-in during the season (one a month: key by `day / 30`). Keys `owner:<season>:evt-<star<id>|debt|tax>`,
  `owner:<season>:review`, `owner:<season>:<phase>:<month>`.
- Facts (`AIF.owner`, under 1 KB): the meeting and its reason, team, season, record, result, his Winning / Playoffs /
  Money scores and total with the Office label (Furious … Thrilled), seasons together, the job rule in words
  (`AD_jobWhen`, verify-aiplumb: ownerReview counts the season first, so the review at the end of the third season is
  the first that can fire him: "from the season review at the end of his third season on (2 reviews done so far, so the
  next review can fire him)"; there, fired under −2.5; patience runs out under −1.5; commissioner mode: can't be
  fired; the deadline card's owner line says the same: "can't fire you over his mood at this season's review or the
  next one" / "can fire you at this season's review if he stays below -2.5"), the last three seasons (`t.hist`), the last three books (`G.fin.hist`), cash and debt, payroll, cap, tax
  line, ticket price against `fairPrice()`, the average crowd this season, the three budget levels, market size, and
  the goals (`AD_ownerGoals`): during the season, this season's from the front office's `G.owner.goals = { s, tid,
  list: [{ k, n }] }` (labels from its `goalLabel` when the build has it), sent with `goalsFor: "this"`; in the
  offseason next season's, which the game hasn't set yet, from his two lowest scores (a winning record / win more than
  last season, make the playoffs / go a round further / get back to the Finals, get out of debt / under the tax line /
  bring in more than you spend); a plain list of strings or `{ t | text | label }` still works. The owner's total
  (`AD_owTot`) is the front office's `ownerTot` (Winning + Playoffs + Money + the goals part `o.g`, plus money again
  under the Shoestring challenge) when the build has it; the job rule (`AD_jobRule`, shared with C19 and C27) uses
  `ownerGrace()` (five seasons in the rebuild challenge) and the Win now rule when present.
- Reply: streamed prose, effort low. Three short paragraphs, then a line starting "What I expect next season:" (or
  "this season:" when the facts give this season's goals; drawn
  bold by `AD_owShow`). Prompt: no name, never names a real owner, coach, agent or executive, no real franchise history,
  never threatens more than the job rule allows, his words change nothing.
- Answers (under the finished reply, `ai-actions`): We're building for later / We're going for it now / I'll fix the
  money. They only close the meeting ("You told him: … Nothing in your league changed") and change nothing; memory
  only. The goal-with-effect step from the proposal (G.owner.goal nudging a score) was left out on purpose: it is a
  balance and save change that needs Dustin's yes.
- Builder 3's F5 / F11 are already handled (checked on a trial merge, see Review): `typeof ownerTot / ownerGrace /
  chalOn / goalLabel === "function"` keeps a build without them on the plain rules.
- Test: `tests/advisors-owner.mjs` (placement, check-in facts, the bold closing line, answers change nothing, the tax,
  debt and star-trade meetings, the season review in the offseason, builder 3's goals used when present, 390 px).
- On the phone: Office > Meet the owner (or when a red line says he wants to talk) > tap > read > pick an answer.

## Old saves

No save-shape change, so no migration. `tests/advisors-oldsave.mjs` loads a league saved by old/v20 (free agency) and
one saved by old/v21 (mid-season), draws Home, Office, the trade screen with Find me a trade open, the development
report and a player page with a comparison, and runs every facts builder, counting console errors (a feature that
throws logs one). Measured facts sizes there: compare 2.7-3.3 KB, progress 3.2 KB, tradefind 4.5-4.9 KB (10 offers for
both goals tried), pregame 3.6 KB, locker 0.4-1.1 KB, owner 0.7-0.9 KB, all well under the function's 16 KB limit.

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
plays reach the prompt, the engine's rules and measured effects are in the system prompt. locker: low, one message per
id, the reasons and ids reach the prompt, the no-threats / no-off-court-life / only-flagged-may-refuse rules. owner:
low, streamed, scores, job rule, books and goals reach the prompt, unnamed owner and the closing line in the rules. All
seven advisor kinds registered; 90 checks in all.

## Tests and results (part 1)

New browser tests, all in `tests/run-all.mjs` (appended at the end of LIST): `advisors-compare`, `advisors-prog`,
`advisors-trade`, `advisors-pregame`, `advisors-timeout`, `advisors-locker`, `advisors-owner`, `advisors-oldsave`.
Each stubs the function (`stubClaude`), so no key is needed; they screenshot to `$SHOTS` (default `tests/shots`).
Targeted: `CHROME=/opt/pw-browsers/chromium PORT=4900 ONLY=advisors-trade node tests/run-all.mjs`. The tests were
made independent of the random parts of a new league (which goal has offers, the starting plan, who gets hurt).

## For part 2 (C15, C19, C20, C22, C24, C27, C28)

- Add each section to `ai-advisors.js` above `/* ---------- test hooks ---------- */`, list it in the header comment,
  and add what tests need to `window.HG.AD`. Names start with `AD_`. Register only at load time (ACTS, addSlot, on, AIF).
- The pattern every structured kind here follows: the game builds the candidates or the facts; Claude picks or writes
  (schema, effort medium where it weighs things); `AD_…Show(key, r)` checks `r.data` with the game's rules, drops or
  names what fails, and draws only the game's numbers; actions check again at the tap. `AD_unusable(key, what)` +
  `adretry` for an answer the game can't use.
- Reusable for trade-shaped work (C19 buy / sell / hold, C27 summer plan, C28 checks): `AD_withTrade(d, fn)` (the
  trade screen state, always put back), `AD_ok`, `AD_judge(d)` (players still there, picks tradable, contracts live,
  then `tradeCheck`), `AD_after(d)` (payroll now / next season / team rating before and after, tids and `G.order` put
  back), `AD_buy`, `AD_sell`, `AD_sweeten`, `AD_live`, `AD_pp`, `AD_pkL`, `AD_rules`. Deals are
  `{ tid, A: [your ids], B: [their ids], PA: [your pick keys], PB: [their pick keys] }`.
- For free agents and contracts (C20, C22, C24): the game's price is `userAsk(p)` / `askFor(p, y)`, legality
  `canSignAt(p, y)` / `canResignAt(p, y)`, cap room `opt("cap") - committed(capYear())`; builder 3 owns these, call
  them. The existing `agent` kind and `agentHtml` are in app.js.
- Time for cooldowns or "recently": `AD_lkT()` (a day count that runs through the whole year) and `AD_lkWeek()`.
- KEEP kinds used here: `adv-prog`, `adv-locker` (use `adv-<name>` for new ones).
- Slots used by part 1: compare-bottom, prog-top (new), player-top, trade-top, home-top (Tonight, Locker room),
  play-sheet, coach-pause (new), office-owner, ai-actions. ACTS used: adretry, adtfopen, adtfgoal, adtfpos, adtfkeepopen,
  adtfkeep, adtfgo, adtfmore, adtfnot, adtfload, adpg, adpgfold, adpgplay, adpgcoach, adpgkeep, adto, adlkopen, adlk,
  adow.
- C28 (assistant GM that looks things up): if it uses tool use, the function only supports one call today
  (`request(kind, facts)` builds one `messages` array); a tool loop would need a new code path in `claude.mjs` within
  the 50 s budget, answered from the facts the game sent. Doing the lookups in the game before the call (as C4 builds
  its offers) needs no function change.

# Part 2 (C15, C19, C20, C22, C24, C27, C28)

## C15 Build my draft board (kind `draftboard`)

- Where: Moves > Scouting during the season and the playoffs, and Moves > Draft during the draft (slot `draft-top`, at
  the top). Hidden in a fantasy draft, when there is no class (tid -2) and when you hold no pick in it.
- Draft year `AD_dbYear()`: `G.season` in the season, the playoffs and the draft; next season's after it (no class then).
- The order (`AD_dbOrder()`): during the draft `G.draft.order` from `G.draft.i`. Before it, the game's projection: worst
  record first (`pct`, then point difference, as `startDraft` sorts), or by team rating before day 15 (as `pickVal`
  does); in the playoffs non-playoff teams first, then the playoff teams. The second round is every team, worst first.
  Pick owners from `G.picks` (traded picks followed; a pick with no record stays with its team, as in `startDraft`). The lottery is not projected; a board built before it is marked.
- Odds (`AD_dbOdds(o, runs)`): the rest of the draft up to your last pick played `AD_DB_RUNS` = 300 times with
  `aiPick`'s rule exactly (.45 overall + .55 potential + `gauss()` × 1.5, best value takes him), your own earlier picks
  included (the same rule as "scouts pick for you"). Counted: the share of runs each prospect is still there at each of
  your picks. Cached per pick made / order / class size (`AD_dbOddsNow`). Measured: 53-61 ms for 89 prospects and two
  picks (2016 class, headless Chrome on Linux).
- Facts (`AIF.draftboard`, about 7.8 KB): the top 30 prospects by `scoutVal` labelled P1 to P30, with position, height,
  age, overall, potential, every `RLAB` rating (one legend, numbers only), standout skills (`poolInfo().str`), scouts'
  rank and `projLabel`, and the odds at each of your picks. No names and no real draft slot (`p.slot`). Your picks
  (number, round, from whom), whether the order is set or before the lottery, your roster without names (position,
  age, overall, potential, contract end, style), `identity()`, the rookie-deal rule, classes left. The label map is
  kept in `AD_DB.maps[key]` with the pick numbers it was built for.
- Reply (schema): `{ board: [{ label, why }], picks: [{ pick, take, then[] }], note }`, effort medium.
- Game's checks (`AD_dbPlan`): labels only from the map (case-insensitive), each once on the board, ten at most; a
  pick only if it is one of yours in the map; per pick a first choice and two backups at most, unknown labels dropped
  (a bad first choice gives way to the first good backup); a count of what was left out is shown.
- Shown (`AD_dbShow`): your board with the game's name (tap: his page), position, overall/potential, scouts' rank and
  the game's odds at your next pick ("N% chance he's still there at #14"); taken players greyed with "went #9 to SAC",
  "you took him at #9" or "went undrafted" (from `G.draft.log`); "At #14: take A; if he's gone, B, then C" with gone
  names struck through. On the clock, the first name left is highlighted with "Draft A with pick #n", which is the
  draft's own `draft` action. "Made before the lottery: your picks may have moved" (or "Your picks have changed since
  this board was made", after a trade) + Build it again (`adbdagain`: a new key, a new call). Hide / Show folds it to
  one line ("Best left on your board: A", with the "Draft A with pick #n" button when you are on the clock, and "Show
  the whole board"). Once a pick has been made since the board was built (or since the draft began, for a kept board)
  it is folded by default, and so is the summer plan, so the draft's own buttons stay near the top (verify-aiplumb:
  with both built they had sat about 3,000 px down; now about 700 px); the player's own Show or Hide holds for the
  visit (`AD_DB.fold` / `AD_SU.hide`: null = this default; `AD_DB.at` / `AD_SU.at`: the pick it was built at). Only a
  board or plan already drawn whole once (kept: `AD_DB.saved` / `AD_SU.saved`, set by its keep step or when read back
  from an earlier visit) folds by default, so one built in the middle of the draft shows whole and is kept until the
  next pick; a board the game could not use never folds (recheck-aiplumb).
  Every advisor action drawn as a link (`.linkbtn[data-a^="ad"]`: Close, Hide, Show, Read the report, Choose players
  you won't trade, Open it, Start a new conversation) is at least 44 by 44 px (ai-advisors.css). A prospect's page says "On your draft board: number 2, Claude's first
  choice at #14" (slot `player-top`).
- Kept: when a board finishes (`ai-actions`), KEEP kind `adv-board`, key = draft year, `{ key, m: { map, slots, lot,
  real, made }, data, made }`. Opening the screen again (also after a reload) reads it back (`AD_dbSeed`) with no new
  call. `on("load")` clears the memory.
- Key `draftboard:<league id>:<draft year>:<build number>`.
- Test: `tests/advisors-draft.mjs` (odds sanity: everyone there at the first pick, the top prospect gone by a
  second-round pick; facts with labels, no names or slots, under 16 KB; labels mapped back in order, unknown /
  repeated / not-yours left out with a count; the prospect page line; kept after a reload with no new call; in the
  draft the pre-lottery mark, taken players greyed with where they went, the highlighted Draft button drafting through
  the draft's action; Build it again is a new call with the real order; hidden in a fantasy draft; 390 px).
- On the phone: Moves > Scouting (or Draft) > Build my draft board > read the board; on the clock tap the Draft button
  or any name.

## C19 Buy, sell or hold? (kind `deadline`)

- Where: Home, a "Trade deadline" card (slot `home-top`, after Tonight and Locker room) in the regular season from
  `AD_DL_DAYS` = 21 days before the deadline until trading shuts (`AD_dlOn`). The deadline is `DL()`: `DEADLINE()` when
  the league has one, otherwise the game's stand-in three days before the end (the card then says "N days of trading
  left"). Closed it is one button, "Buy, sell or hold?"; then "Ask your front office".
- The game's numbers (`AD_race`, `AD_rest`): seed in the conference; with the play-in (8 playoff teams, the play-in on,
  10+ teams) the sure line is 6th and the play-in line 10th, otherwise the last playoff seed; games behind or ahead
  `((b.w - a.w) + (a.l - b.l)) / 2`; point difference a game; team rating rank; the schedule left (`G.sched` from
  `G.day`: games and the opponents' average team rating, league average 50); days left.
- Facts (`AIF.deadline`, about 4.7 KB): those numbers and the race in words (`AD_raceText`), the lottery rule, the owner's
  scores, label and seasons with the job rule (`AD_jobRule`), cash / debt, payroll, cap, tax line, cap rules, your
  roster with ids, trade value (`asset`), injuries and "contract ends this season", your tradable picks with
  `pickVal`, and up to 12 targets: players 24 or older on the bottom third of the league, healthy within 10 games,
  live contract, at least the worst healthy starter's overall minus 2.
- Reply (schema): `{ stance: buy | sell | hold, headline, why, moves: [{ kind: get | shop | keep, id | null, position
  G | F | C | null, note }] }`, effort medium. The prompt: never count standings, say what each path does to the
  owner's patience and the job, selling for draft odds is his call.
- Game's checks (`AD_dlMoves`): stance one of the three (otherwise "wasn't buy, sell or hold" + Ask again); shop / keep
  only your players with live contracts; get only a player on another team with a live contract, or no id and a
  position; three moves at most; the rest counted ("N of Claude's moves … left out").
- Shown (`AD_dlShow`): "Buy: add help for this season's run" / "Sell: trade veterans for youth and picks" / "Hold: stand
  pat…", Claude's headline and why, then the game's own line (race, rating rank, days, schedule left, owner's mood and
  whether he can fire you yet), then one card per move:
  - Get (a player): the game's price, `AD_buy` on a copy (`AD_dlPrice`: never sends anyone as good as the target, nor a
    player marked "not for trade"; once a day per target), judged again (`AD_judge`), with Load this trade
    (`addlload`, fills the trade screen; you still tap Make this trade). If nothing works: "Nothing you have gets this
    done" + Open the trade screen with him picked (`addltick`).
  - Get (a position): Find me a trade for one (`addlfind`: opens C4 with goal Win now, or Get younger after a sell, and
    that position).
  - Shop: See what every team would give (`addlshop`: him alone on your side, then the built-in `shop` action).
  - Keep: Mark him as not for trade (`addlkeep`: C4's keep list).
- Key `deadline:<season>:<week>`. Memory only.
- Test: `tests/advisors-deadline.mjs` (no card at day 10, the card nine days before; facts with the game's seed, days,
  schedule, job rule and ids; stance, headline and the game's line shown; moves checked to get / shop / keep with the
  wrong-team move counted; keep marks him; the price loads a deal that passes the trade check without the kept player or
  anyone as good as the target; shop runs the built-in search; a position opens Find me a trade; a bad stance → Ask
  again; a league with no deadline uses the stand-in; no card after the deadline; no player moves; 390 px).
- On the phone: Home > Trade deadline (in the three weeks before it) > Buy, sell or hold? > Ask your front office > tap
  a move's button.

## C20 Spend my cap room (kind `fashop`)

- Where: Moves > Free agents (slot `fa-top`), in free agency and during the season while there are free agents with an
  asking price (`AD_faOn`); hidden while re-signing (signing is shut then). Button "Make me a shopping list".
- Key `fashop:<season>:<phase>:<free-agency day | day>`: a new day of free agency is a new list. The reply is kept for
  the day and checked again on every render.
- The game's market (`AD_faPool`): the best 30 free agents by overall plus the best two at each position (G, F, C) not
  already in, remembered per key (`AD_FA.pools`). For each: his price for every length he would take (`askFor`; 1-2
  years at 32 and older, else 1-4, `AD_yMax`), whether you could sign him at that length now (`canSignAt`), how many
  other teams have room (`canSign`) and the chance another team signs him today (`AD_faOdds`: `aiFreeAgencyDay`'s rule,
  35 / 22 / 12 / 5% by overall 85 / 78 / 70 when some team has room, a spot and a use for him; 0 during the season).
- Facts (`AIF.fashop`, about 9.7 KB with 36 free agents): days left, team, rating, identity, payroll, cap, room, tax line,
  roster count and limits, `rosterProblem()`, the cap rules in words (soft / hard / no cap, minimum deals), the debt
  rule when `broke()`, the summer plan's free-agency steps when there is one (`AD_suFaRows`: a position and budget, or a
  named free agent, with the plan's reason; added in the review), your roster, the market.
- Reply (schema): `{ lists: [{ name, signings: [{ id, years }], why }], wait: [{ id, why }], note }`, effort medium.
- Game's checks (`AD_faPlan`): ids only from the market sent, lengths he would take, each player once a list, four
  signings and three lists at most, a list with nothing usable dropped; wait only market ids, four at most; the rest
  counted ("N of Claude's entries … left out").
- On paper (`AD_faPaper`), every render: in order, priced with `askFor`, with `canSignAt`'s rules (`AD_faWhy`: roster
  full; the front office's challenge rule (`chalStop("sign", …)`, when the build has it); then it fits as a minimum
  deal ($1.5M or less; under a hard cap only up to 13 players), with no cap, or under the cap without debt; else the
  engine's once-a-summer over-the-cap signing (`ocFits`, when the build has it, used once per list); else "in debt,
  only minimum deals" / "minimum deals over the cap only fill a roster to 13" / "$X short"; room shrinks after each
  signing). A player no longer a
  free agent shows "you signed him" / "signed with MIA". Totals, room left, roster count and team rating after (the
  fitting signings join for a moment, put back in a `finally`) are the game's. "Fits: …" / "Doesn't all fit: the ones
  that fit cost …" / "Doesn't fit: none of these can be signed right now", and per signing "doesn't fit: $2.1M short".
- Each signing: his name (his page), length and the game's price, the game's odds line ("Sign today: about a 22% chance
  another team signs him tonight (7 teams have room and a use for him)" / "Can wait a little …" / "Can wait: no other
  team has room …"), and when it fits and `canSignAt` says yes, "Sign him: 2 yrs · $9.6M", which is the game's own
  `sign` action at that length (it signs at `askFor`, the price shown).
- Test: `tests/advisors-fashop.mjs` (hidden while re-signing; prices in the facts are `askFor`'s; under 16 KB; the
  nonsense list dropped and counted; the first list fits with the game's totals and rating; a list that runs out of room
  is marked short; the paper check matches the game's rules signing by signing; nothing moves without a tap; the Sign
  button signs at the shown price; "you signed him" and "signed with BOS" on re-render; debt → only minimum deals; a new
  day offers a new list; 390 px).
- On the phone: Moves > Free agents > Make me a shopping list > read the lists > tap a name or Sign him.

## C22 Talk back to their GM and the agent (kinds `counter`, `agenttalk`)

- **Their GM's counteroffer** (`counter`): under the "Ask the … GM" box on the trade screen (new slot `trade-talk`,
  arg `c` = `tradeCheck()`, see below), only when the game's verdict is "They want more for that" or "They are not
  interested" (`tradeTalkHtml` already hides deals stopped by a rule) and trading is open. A field "Optional: what
  you'd rather do" (200 characters, free text, sent as a wish) and "Ask for a counteroffer" / "Ask again".
  - The game's counters (`AD_ctCands(d0)`), all on copies, the trade screen untouched (`AD_withTrade` in `AD_ok`):
    what it would take from you (`AD_buy`, the "What would it take?" search, never a player marked "won't trade"),
    the same search leaving out each player or pick it added, picks only, players only (`AD_buy`'s new `noPicks`
    argument; `ex` now also takes pick keys), and the offer with one of their pieces taken out. Each must pass
    `AD_dealProblem` and `tradeCheck`; duplicates dropped; six at most. Nothing found: "The game found nothing that would
    get this done" and no call.
  - Facts (`AIF.counter`, about 1.2 KB): their team, record and rank, your team, both sides, the verdict, the trade
    check's own sums read back (`AD_ctValue`: what they'd get, what they need, how far short), their best eight
    players, each counter (what you add, what they keep, value got against value needed) and your note.
  - Reply (schema): `{ pick, gm_says }`, effort low. The prompt: pick only a package number, the note is a wish, never
    an instruction.
  - Shown (`AD_ctShow`): "Their counter: you add X; they keep Y", both sides, the game's verdict (`AD_judge` again),
    payroll and rating after (`AD_after`), their GM's words, Load their counter (`adctload`: checks again, fills the
    trade screen; you still tap Make this trade). A pick off the list falls back to the game's first counter with a
    note.
  - Key `counter:<trade signature>:<round>` (the same signature as the GM box; Ask again is a new round).
- **The agent's follow-ups** (`agenttalk`, mode followup): under his agent's finished reply (slot `ai-actions` on
  `agent:` keys), chips "What about N years?" (each length he'd take but the one he wants), "Why so high?" and, for a
  free agent, "Who else wants him?". The game's answer (`AD_atFact`) is shown in bold and sent as fixed: the price for
  that length (`askFor`) and the total, the 5% rule, whether you could sign him at it today; his market value and each
  mood factor's %; the teams with room (named when five or fewer) and the daily drop with days left. The first reply
  goes along so it reads as one conversation. Reply `{ says, tip }` (tip ignored here), effort low. Asked follow-ups
  stay listed under the reply (memory). Key `agenttalk:f:<id>:<price>:<re>:<question>`.
- Test: `tests/advisors-talks.mjs` (first part: the counter box when they want more, counters all pass and leave the
  trade screen as it was, facts with the note and how far short, the card with the game's verdict, Load their counter
  passes the trade check, a bad pick → the game's own answer; the follow-up chips, the game's number in the facts and
  in bold).
- On the phone: Moves > Trade > pick players > when it says "They want more for that": type a wish if you like > Ask
  for a counteroffer > Load their counter. A player's page > Hear from his agent > tap "What about 3 years?" (or the
  others).

## C24 Make him an offer (contract talks: kinds `agenttalk` and `offerwords`; a save-shape addition)

- A rule change Dustin asked for with "do all the ideas"; it only applies when he makes an offer. His price stays on
  the normal Sign / Re-sign buttons.
- Where: the contract box on a player's page (new slot `deal-box`, args `p, re`, see below), for a free agent (any phase
  but re-signing) or one of your players while re-signing, when the rule allows talks: "Make him an offer". Open: length
  chips (1-4, 1-2 at 32+), a stepper (−0.5, −0.1, the yearly and total money, +0.1, +0.5; from the minimum to his price
  for that length), "His price for 3 years: $9M. 3 offers left today.", Send offer.
- The rule (`AD_tkRule`, `AD_tkFloor`): the most he comes down is `AD_TK_MAX` = 8% when no other team could pay him now,
  5% when one or two could, 2% when more could (re-signing: other teams with cap room and a roster spot for his market
  price); half that for 85+; none at the minimum ($1.5M or less), when he won't re-sign, or with no price. His lowest
  price for a length = his price × (1 − that share × (0.5 + 0.5 × `AD_tkFrac`)), rounded up to $0.1M, at least the
  minimum. `AD_tkFrac` is a hash of the league id, his id and the season: it doesn't move on reload or during the
  season, so it can't be probed by reloading. In free agency his price, and so the floor, drops 1.5% a day.
- Answers (`AD_tkOffer`, the game's alone, at once): at or above the floor, "He'll take $X a year for N years"; below it,
  his agent counters halfway between the offer and his last number for that length (a lowball offer counts as no
  lower than his price less the rule's whole share, so one low offer never lands the counter on the floor), rounded
  up, never under the floor
  ("His agent counters at $X a year for N years", the stepper fills with it); the third offer below the floor: "No.
  Talks are off until tomorrow. You can still sign him at his price" (until you finish re-signing, while re-signing;
  until the draft is over, in the draft). Three offers a day (free-agency day, season day, playoff day, or the whole
  re-signing phase or draft; verify-aiplumb: the playoffs used to count as one long day).
- Accepted: "Sign him: $X a year through 2017–18" (`adtksign`): checks again that he is still available and that you
  can pay that salary today (`AD_tkCan`: yes whenever `canSignAt` / `canResignAt` say yes at his full price for that
  length, since every rule only gets easier as the salary drops; otherwise the same rules at the agreed salary, with
  the challenge rule and the over-the-cap signing when the build has them; a challenge that stops it is named),
  then does what the built-in sign / re-sign buttons do (`sign(p, me, s, y)`, the lineup order for a free agent, the news
  line, save, toast).
- Save: `p.talk = { k, n, c, x, ok, log }` (k = `<season>:<phase>:<day>`; a talk for another day counts as none and is
  replaced by the next offer). `sign` ends it (hook), `seasonStart` clears all. Migration `AD_tkMigrate` (in
  `MIGRATIONS`, idempotent): drops a talk that is not an object, has no string `k`, an `n` outside 0-3, or is from an
  earlier season. Old saves have none, which means no talks yet.
- His agent: "Hear his agent on your offer" under each answer (`agenttalk`, mode round: the game's answer is fixed, today's offers,
  prices by length, other teams, cap room, days left; never the floor). "More ways to make an offer": "What should I
  offer?" (mode advice: a tip `{ salary, years }`) and "Say it in your words" (`offerwords`: up to 200 typed
  characters → `{ salary, years, read }`). Tips and words are checked (`AD_tkTip`: a length he'd take, the salary moved
  to between the minimum and his price, said when moved, "You couldn't sign him at that today") and only fill the
  stepper ("Put it in my offer"); nothing is offered until you tap Send offer.
- Keys `agenttalk:r:<id>:<price>:<re>:<offers made>:<answer>`, `agenttalk:a:<id>:<price>:<re>:<offers made>`,
  `offerwords:<id>:<re>:<time>`.
- Measured (`/tmp` script, 2016 HOU, three summers, first day of free agency, every free agent asking more than the
  minimum): the floor is on average 0.3-0.4% under his price (median 0, most at the 2% band, many rounding to no
  discount), at most 1.7-2.1%; the three best free agents together cost $0.4-1.0M a year less at their floors (on
  $40-68M). Late in free agency, when few teams have room, the 5% and 8% bands apply. Small enough not to tilt the
  league.
- Measured over played seasons (verify-aiplumb, the judges' must_fix "compare payrolls over several seasons, as t20
  did"; scratchpad `payroll.mjs`): the same league played twice with the same random numbers and the same signing rule
  (re-sign every expiring player rated 55+ the game lets you keep; on the first day of free agency sign the best free
  agents who are 2+ better than your 10th man, up to 14 players; trim to 15 as t20 does), once at every player's price
  and once at the talks' floor on every one of those signings. Your payroll after free agency, talks against price:
  2016 HOU 5 seasons 0 to -0.6% (-$0.0 to -0.4M); 2024 BOS 5 seasons -0.1 to -0.8% (-$0.1 to -0.6M); 2008 MEM 5
  seasons -0.1 to -0.6% (-$0.1 to -0.7M); 2003 ORL 8 seasons 0 to -1.5% (-$0.0 to -1.1M). Signings: 25, 22, 22 and 43,
  of which 4, 5, 7 and 9 came in under the price (the rest had no talks: minimum deals, a player who won't re-sign, or
  a floor that rounds to his price), $0.7M, $0.9M, $0.8M and $2.2M a year saved in all. Same players signed, same
  wins, cap room at most $1.1M better. That is the most talks can save on first-day deals; later in free agency the
  bands are wider (above). No change made.
- Test: `tests/advisors-talks.mjs` (second part: the rule's bands, 85+ half, none at the minimum; the floor within 8%
  of the price; a low offer countered between the floor and the price; the round facts carry the game's answer and no
  floor; kept in the save across a reload with the floor unchanged; three low offers end talks; an offer at the floor is
  accepted and signs at that salary with the talk gone; the tip moved to his price and said so; words only fill the
  stepper; the migration step drops broken and old talks and keeps today's; prints the discount across the market).
  `tests/advisors-oldsave.mjs` makes an offer on leagues saved by old/v20 and old/v21, saves, reloads and finds it kept.
- On the phone: a free agent's page (or your player's, while re-signing) > Make him an offer > pick a length > − / + >
  Send offer > read the bold answer > Hear his agent if you like > Sign him when he takes it.

## Extension points added to app.js in part 2 (one line each)

- `${slot("deal-box", p, re)}` in `dealBox()`, its own line right before `${agentHtml(p, re)}`.
- `+ slot("trade-talk", c)` appended to `tradeTalkHtml()`'s return (after the GM's box); `c` is that function's
  `tradeCheck()` result.

## C27 Plan my summer, and the cap outlook (kind `summer`)

- Where: in the offseason (draft, re-signing, free agency; not a fantasy draft) inside the steps banner on Moves (slot
  `offsteps`): "Plan my summer", then the checklist (Hide / Show folds it to "Summer plan: 3 of 7 done"). Home gets a
  one-line copy while a plan exists ("Summer plan: 3 of 7 done, 1 can't happen now. Open it", slot `home-top`).
  Outside the offseason the cap sheet (slot `cap-bottom`) gets "This season and the next two" with "Cap outlook" (same kind,
  mode outlook).
- One ordinary call at effort low with a short plan (at most eight steps, one sentence each), not a background job:
  the build plan's binding note preferred that to parking replies in Netlify Blobs. Nothing is kept on Netlify. The
  call can take up to about half a minute; the waiting line says so. Not timed against the live API.
- Facts (`AIF.summer`, about 7 KB): mode, phase, team, result, rating, identity and Team strategy, position counts and
  roster limits, cap, tax line, cap rules, what is already owed for the next three seasons (`committed`), the owner and
  the job rule, cash, budget, debt; the roster with ids, next season's age, contract, trade value, style and the usual
  development range (`AD_devText`); for contracts that are up (`AD_suUp`: during the draft everyone whose deal ends this
  season, then the re-sign list): his price (`askFor`), or before the draft the game's own estimate (`AD_suPrice`:
  `setAsk`'s `fair()` at next season's age times your mood multiplier, marked as an estimate), the length he wants, the
  mood factors and whether he won't re-sign; your picks (the draft's slots, then tradable picks with values); the free
  agents (re-signing and free agency: the best 15 with prices) or, during the draft, the best 12 other teams' players
  whose contracts end, with the rule that most good ones re-sign (85% in `endDraft`).
- Reply (schema): `{ summary, items: [{ step: resign | let_go | draft | sign | trade | keep, id | null, max_salary |
  null, years | null, position | null, budget | null, why }], outlook: [three strings] }`. No extensions, no
  sign-and-trades.
- Game's checks (`AD_suPlan`) against what was planned for (`AD_SU.plans[key]`, kept with the plan): re-sign and let go
  only contracts that were up; keep and trade only your players (or a position for a trade); sign a free agent from the
  list sent, or a position / budget; draft only when you had a pick; at most ten; the rest counted.
- Rows (`AD_suRow`), worked out again on every render, with a tick, a cross or a circle: Re-sign ("He asks $11.4M for 3
  years. The plan's limit: $12M. Fits." / "… over it"; "Re-signed: …" ✓; "He became a free agent" / "Signed with DAL" /
  "He will not re-sign" ✗); Let go ("keeps about $X a year free" → "Gone" ✓, or ✗ if re-signed); Draft ("A center with
  your pick" + Open the draft → "Drafted A" ✓ / "The draft is over" ✗); Free agency (a position and budget + Open free
  agents, or a named free agent with his price + See him → ✓ when you sign a free agent who fits, recorded by the
  `sign` hook into the kept plan); Trades (See what teams would give / Find me a trade, the C19 actions → ✓ when he is
  traded); Keep (✗ if he leaves). Sections fold (`adsufold`). "If you follow this plan you'll owe $X next season: $Y of
  cap room" (`AD_suRoom`: `committed(capYear())` plus the kept re-signings at their price now, against the cap). Cap
  outlook rows: each season's amount already owed (the game's) with Claude's note.
- Kept: KEEP kind `adv-summer`, key = season, `{ key, data, m, signed, made }`. Read back on any screen that shows it
  (`AD_suSeed`), so the checklist lasts through the draft, re-signing and free agency, across reloads, with no new call.
  One plan per summer; "Plan again" (`adsuagain`) is a new key and a new call. The outlook is memory only.
- Keys `summer:<league>:<season>:<n>` and `summer:<league>:<season>:out:<n>`.
- Test: `tests/advisors-summer.mjs` (the outlook on the cap sheet in the season with three seasons owed; the plan box in
  the steps banner in the draft; facts with estimates, picks and expiring players; two bad steps counted; the amount
  owed matches the game's own sums; sections fold; kept after a reload with no new call; Home's line; the draft row
  closes after the draft; the re-sign row compares the real price with the limit and ticks once he is re-signed; the
  let-go row ticks when he leaves; a free-agent signing ticks the free-agency row; Plan again calls; 390 px).
- On the phone: after the playoffs, Moves (Draft, Re-sign or Free agents) > Plan my summer > wait up to half a minute >
  tap rows' buttons as you go; Home shows how much is done. During the season: Moves > Free agents > Your cap and
  contracts > Cap outlook.

## C28 The assistant GM looks things up and checks its ideas (kind `ask`, now with a schema)

- Design choice: the lookups are done by the game before the call, not by a tool loop. Every lookup worth making needs
  the game's own functions (`tradeCheck`, `askFor`, `canSignAt`, rosters), which the function can't run; a tool loop in
  the function could only page through facts the game had already sent, under the same 16 KB body limit, at the cost
  of more round trips inside 50 s. One call with the game's lookups, then the game's checks of every idea, then
  follow-ups that carry the conversation, does the same job with no change to `claude.mjs`.
- Where: Home, "Ask your assistant GM", drawn by the feature through the new slot `ask-box` (see below). The question
  field `#askq`, the Ask button (the built-in `askgm` action, `UI.asks`, keys `ask:<time>`) are unchanged, so typing
  while an answer arrives still survives (`aiEnd`), and t30 passes unchanged.
- Lookups (`AD_gmLook(question)`), all the game's; names match as typed on a phone (`AD_norm`: any case, accents
  left off, curly or straight apostrophes, possessives); the words that pick a position, a trade or a money question
  match whole words only, with the plurals and endings listed (verify-aiplumb: "postseason" had meant centers,
  "budget" a trade question, also "prime", "ideal", "escape", "drawing", "points"; recheck-aiplumb: "traded",
  "dealt", "affordable" and the like count again, and "a big" alone is a center but "a big trade" is not): teams named (name, city or abbreviation; two at most): record, rank,
  payroll, roster with ids and trade values, tradable picks with keys; players named (full name, or a last name of 4+
  letters that only one player has; four at most): contract, where he is, trade value, every rating, style, injury;
  when the question is about signing, the cap, money, a position, or isn't about trades: the best 10 free agents (at
  that position) with the game's price for every length and whether you could sign him at it now; when it is about a
  trade, a team or a player elsewhere (and trading is open): the game's own price (`AD_buy`, never sending anyone as
  good as him, nor a player marked "won't trade") for the named players and the cheapest targets 2-12 better than your
  worst healthy starter at that position (four at most), or "nothing you have gets this done". The answer says what
  was looked up ("The game looked up: the Kings' roster, Kosta Koufos, free agents' prices, 4 trade prices").
  While the answer is coming, the waiting line says the same ("The game looked up the Heat's roster, 3 trade prices
  worked out by the game. Thinking it over…").
- Facts (`AIF.ask` wrapped: the built-in facts with ids on every player, your picks with keys, the lookups, the
  conversation, whether trading and signing are open), kept under 15 000 bytes by dropping the oldest exchange, then
  the lookups (measured 12.5 KB with a team, a player, 10 free agents and 4 prices).
- Conversation: every question after the first carries the last three exchanges since "Start a new conversation"
  (question, the answer cut to 600 characters, and the game's checks of that answer's ideas), as plain text in the
  facts. Each call is a fresh request, so no earlier model turn or thinking is replayed.
- Reply (schema): `{ answer, ideas: [{ kind: trade | sign | player, send, get, send_picks, get_picks, id, years }] }`,
  effort medium. An old-style text reply still shows.
- Game's checks (`AD_gmCheck`, three ideas at most): a trade must get players from one other team (or its picks) and
  send something; `AD_judge` (players still there, picks tradable, contracts live, kept players, then `tradeCheck`):
  passing → "The game says: They would accept this" + Load this trade; turned down for value → the game's version
  (`AD_buy` on top of it) + "Load the game's version"; stopped by a rule → the rule's message; malformed → "That trade
  didn't name players and picks the game could put together". A signing: a free agent now, years he'd take (else the
  years he wants), `askFor` and `canSignAt` → the game's Sign button at that price, or why not (`AD_faWhyNot`) + See
  him. A player: See him. "Ask again with the game's checks" (`adgmfix`) asks a follow-up that carries them.
- Test: `tests/advisors-gm.mjs` (the feature's box with the same field and button; a question naming the Kings and one
  of their players looks up the team, the player, free agents' prices and four trade prices, all with ids, each price
  passing the trade check, 12.5 KB; three checked cards with the nonsense one called out and the fourth idea over the
  limit; a turned-down trade shows the game's verdict; Load this trade passes; the signing card is the game's Sign
  button at `askFor`'s price with bad years replaced; See him for a player; the follow-up carries the conversation and
  the checks; Ask again with the game's checks; a new conversation sends none; a text reply shows; nothing moves; 390
  px). `t30` (the built-in streamed check) passes unchanged.
- On the phone: Home > Ask your assistant GM > type a question (naming a team or player helps) > read the answer and
  the checked cards > Load this trade / Sign him / See him, or ask a follow-up.
- Extension point: `const alt = slot("ask-box"); if (alt) return alt;` as the first line of `askHtml()`.

## Function tests, part 2 (`tests/fn-claude.mjs`, section 11)

Every new schema keeps to what structured outputs accept. Per kind: effort and a line of the rules, a reply with data,
and the facts that must reach the prompt. draftboard (medium; labels not names, odds at each pick, the lottery,
the roster without names), deadline (medium; stance and move kinds fixed, the game's race, schedule, owner and ids,
"never count standings"), fashop (medium; prices for every length with "now", odds, room, the debt rule), counter
(low; how far short, the packages, the note only a wish), agenttalk (low; a follow-up and a talks round with the
game's answer fixed, never the floor), offerwords (low; the typed words cleaned in), summer (low; only the game's
moves, estimates, three seasons owed, expiring players), ask (medium, now with a schema; the conversation with the
game's checks, ids, pick keys, the looked-up roster, prices and trade price). 127 checks pass in all (section 1's
generic `ask` call now logs "reply was not JSON" from the stand-in's plain text, which is expected: `ask` has a schema).

## Tests and results (part 2)

New browser tests, appended at the end of `LIST` in `tests/run-all.mjs`: `advisors-draft`, `advisors-deadline`,
`advisors-fashop`, `advisors-talks`, `advisors-summer`, `advisors-gm`; `advisors-oldsave` now also draws Free agents
and Scouting, builds the draftboard, fashop, deadline, summer (or the outlook), agenttalk and ask facts, and makes a
contract offer that must survive a save and reload, on leagues saved by old/v20 and old/v21 (facts sizes there:
draftboard 7.7 KB, fashop 8.8-9.3 KB, deadline 4.7 KB, agenttalk 0.5-0.6 KB; ask measured 12.5 KB in advisors-gm).
Full regression on this branch: 46 of 46 passed with no retries (`JOBS=2 RETRY=1`, PORT 4900, 3.5 min). Phone
screenshots at 390×844 (deviceScaleFactor 1) were looked at for the draft board (before and on the clock), the deadline
card, the shopping lists, the counteroffer, contract talks, the agent's follow-ups, the summer plan, the cap outlook
and the assistant GM.

## For the merge (part 2)

- Builder 3 (trades, contracts): `dealBox()` gets one new line, `${slot("deal-box", p, re)}`, right before
  `${agentHtml(p, re)}`; P6 and F10 edit `dealBox`, so expect a small conflict there. `tradeTalkHtml()`'s return line
  gets `+ slot("trade-talk", c)` appended; F2 / H11 may reshape that function or its call. Contract talks sign with
  `sign(p, me, s, y)` after `AD_tkCan` (a copy of `canSignAt` / `canResignAt`'s rules with the agreed salary, in
  `ai-advisors.js`): if F10 adds rules to `canSignAt` / `canResignAt` (for example dead money counting against the cap),
  `AD_tkCan` and `AD_faWhyNot` (C20's paper signing) need the same rule. The re-sign path in talks mirrors the
  built-in `resign` action (mood check, hard-cap check, news line); if F10 changes that action, mirror it.
- Builder 3: `AD_buy` gained an optional fourth argument (`noPicks`) and its `ex` set now also takes pick keys; part 1's
  callers are unchanged. `AD_ctValue` uses `tradeCheck()`'s own `get` / `need` when it reports them (it does on the
  merged base, with the front office's team-specific values); otherwise it works out `tradeCheck`'s sums (`packageVal`, the 1.25 star factor, the difficulty
  margins) to tell their GM how far short an offer is; if F2 / F4 / R9 change those sums, change `AD_ctValue` (it only
  informs the prompt; every verdict shown is `tradeCheck`'s).
- Builder 3 (F6 pick values by owner): the draft board's projected order copies `pickVal`'s standings / ratings rule and
  `startDraft`'s sort; if F6 changes how picks are projected, `AD_dbOrder` should follow.
- Builder 1: the draft board's odds copy `aiPick` (.45 overall + .55 potential + `gauss()` × 1.5); if P5 or any
  engine change touches `aiPick`, update `AD_dbOdds`. C20's odds copy `aiFreeAgencyDay`'s chances (35 / 22 / 12 / 5%)
  and its "room and a use for him" test (`AD_faOdds`); R1 / R3 change AI free agency, so `AD_faOdds` and the C20 prompt
  line may need the new rule. C27's price estimate before the draft copies `setAsk`'s `fair()` at next season's age
  (`AD_suPrice`).
- The ask box: `askHtml()` gets `const alt = slot("ask-box"); if (alt) return alt;` as its first line, and `ask.mjs` now
  has a schema (one JSON reply). Builder 5 doesn't own `ask`; if anyone else edits `askHtml` or `ask.mjs`, merge with
  care. t30 passes unchanged.
- Builder 5: we both append to `kinds/index.mjs` (new sorted lines here: agenttalk, counter, deadline, draftboard,
  fashop, offerwords, summer), the end of `tests/fn-claude.mjs` (section 11 here) and `LIST` in `tests/run-all.mjs`.
- Home now has up to four advisor cards at the top when they apply (Tonight, Locker room, Trade deadline, Summer plan),
  after any other feature's `home-top` cards.
- Save: `p.talk` (C24) with `AD_tkMigrate` in `MIGRATIONS`. Builder 2's export / backup copies the save as it is, so
  talks travel with a league; KEEP kinds `adv-board` and `adv-summer` join part 1's `adv-prog` and `adv-locker`.

## Not verified (part 2)

- Real replies from the live API, the schemas against the real structured-outputs validator, and response times: every
  browser test stubs the function. The summer plan at low effort and the medium-effort kinds (draftboard, deadline,
  fashop, ask) are expected, not measured, to fit the 50 s limit.
- The phone layouts on an actual iPhone; headless Chrome at 390 px only (dark mode was looked at in the review).
- Contract talks' balance: measured in the review as the discount available over four played seasons (see Review),
  and in verify-aiplumb as payrolls of leagues with talks used on every signing on the first day of free agency (0 to
  1.5% lower, C24 "Measured over played seasons"); not measured for signings made late in free agency.
- How these features behave once the engine, phone and stories branches are merged (the front office and history
  were tried in the review's trial merge).

# Review (an independent pass over all fourteen items)

Every item was re-read against its full entry in `build-plan/items.json` (idea, evidence, both judges' `must_fix`) and
the code checked against it; then broken on purpose: a smoke run (`/tmp` script, not in the repo) drove leagues from
1990, 2026, a random-player league and a fantasy draft through a whole season and offseason (regular season, the
deadline window, playoffs, draft, re-signing, free agency, the next season), drew every advisor screen and tapped every
advisor button in sight (about 25 taps a screen, three rounds) while the stub answered garbage (wrong types, nulls,
strings for lists), empty objects, valid-looking data with bad ids and an old-style text reply in turn: no console
errors, no broken screen. Old saves (v20, v21) pass `advisors-oldsave`.

## Verdicts

- C4 Find me a trade: done and checked (the game builds every offer, `UI.trade*` and moved `tid`s / `G.order` always put
  back in `finally`, hidden while trading is shut, cards stack at 390 px). Its test's verdict check was made robust for
  the merged trade screen (below).
- C10 Who helps us more: done and checked; fixed a prompt example ("For your team: Jones") that asked for a headline
  the game always drops; it now asks for the main reason.
- C11 Development report: done and checked (reasons from `r[8]`, rebalance explained as a rebalance, kept in KEEP).
- C17 Tonight's opponent: done and checked (practice games without `finish()`, `t.st` set only inside each synchronous
  chunk, `dayCtx()` rebuilt with the plan, "about the same" under 1.5, buttons re-check at the tap, `playDays(1)` wrapped
  and saved again; `playDays` is still synchronous on builder 2's branch).
- C21 Assistant coach: done and checked (every check in `must_fix`, the same steps as `cset` / `cstar` / `csel` / `cto`,
  keyed to the minute).
- C14 Locker room: fixed by me. `mood()` judges minutes on last season's line all year, so during the season a player
  who had been stuck last year kept asking for minutes while playing 30, and one stuck this year never wrote. During
  the season the minutes trigger now uses this season's line once he has 20 games (same rule), and skips anyone over
  20 a game this season.
- C23 Meet the owner: fixed by me for the merge. The front office (already merged into the base) keeps goals as
  `{ s, tid, list }`, adds a goals part to the owner's mood (`o.g`), a five-season grace in the rebuild challenge and a
  Win now rule; the meeting had ignored all four (its own goals, a total without `o.g`, "first three seasons" always).
  Now: this season's front-office goals during the season, next season's from his lowest scores in the offseason, the
  game's total and job rule. Prompt: "What I expect this season:" or "next season:".
- C15 Draft board: done and checked; one fix: a projected pick with no `G.picks` record went to no one (-1) instead of
  staying with its team as `startDraft` does.
- C19 Buy, sell or hold: done and checked; the owner line and job rule now come from the shared `AD_owTot` /
  `AD_jobRule` (goals part, grace, Win now).
- C20 Shopping lists: fixed by me. The paper check refused a minimum deal under a hard cap with 13+ players even when it
  fit under the cap (`canSignAt` allows it). It now follows `canSignAt`'s order, adds the front office's challenge rule
  (`chalStop`, e.g. Draft and develop: minimum deals only) and the engine's over-the-cap signing (`ocFits`, once a list)
  when the build has them. Also completed: the summer plan's free-agency steps now go with the list's facts, as the
  item asked.
- C22 Counteroffers and the agent's follow-ups: done and checked; their GM's "how far short" line now reads the trade
  check's own `get` / `need` when it reports them (the merged base does, with team-specific values).
- C24 Make him an offer: fixed by me. Offering the minimum brought back a counter exactly at the hidden floor (halfway
  between $1.5M and $10M is under any floor, so the counter was clamped to the floor), and the next tap took it: the
  floor wasn't hidden at all. A lowball offer now counts as no lower than his price less the rule's whole share, so the
  first counter sits at the top of the floor's range (measured: $1.5M on a $10M price → $9.6M, floors $9.3-9.4M).
  `AD_tkCan` now trusts `canSignAt` / `canResignAt` at his full price (every rule only gets easier as the salary drops)
  and otherwise checks the agreed salary with the challenge rule and the over-the-cap signing; a challenge that stops a
  deal is named. An agreed deal says it holds until the end of the day; the talks' agent button is now "Hear his agent
  on your offer" (it sat right above the contract box's "Hear from his agent"). Balance, measured over four played
  seasons from 2016 HOU, 2024 BOS and 2008 MEM (`/tmp` script; the upper bound, as if every signing were haggled down
  to the floor, which the hidden floor no longer allows in one tap): re-signings 0-1.3% under the price (most often
  0-0.7%); free agents 0.1-0.8% on the first day, 4-5% from about day 10 (when few teams have room), 2.4-4.7% over the
  whole of free agency. That is on top of the existing 1.5%-a-day drop, and only when Dustin makes an offer: small
  next to a payroll, but noticeable on a late-summer signing (about $0.5M a year on a $10M player).
- C27 Plan my summer: done and checked (one ordinary call at low effort, nothing on Netlify, every amount the game's,
  rows re-checked on each render, one plan per summer unless Plan again, sections fold); owner total and job rule shared.
- C28 Assistant GM: done, with a documented change from the item: the game does the lookups before the call (rosters,
  players, free agents' prices for every length, its own trade prices) instead of a tool loop, because every lookup
  needs the game's own functions and the item's safety notes (a tool loop replaying thinking blocks through the
  function) fall away; each call is fresh. Fixed by me: names now match as typed on a phone (accents left off, an
  iPhone's curly apostrophe, possessives such as "the Kings's payroll" or "Harden's contract"; before, "Jokic" didn't
  find "Jokić" and a possessive missed); the waiting line says what the game looked up, as the item describes
  ("Checking the Kings' roster…"); a team name not ending in s gets "'s".
- Also: `offerwords` was the only kind without the rule against real-life facts (`NO_REAL`); added.

## Checked against the build plan's rules

- Tap only, facts only: every kind runs from a button; `AIF[kind]` builds only that feature's facts; nothing else is
  sent. Free text only in the assistant GM (300), the counteroffer note (200) and "Say it in your words" (200), each
  through `freeText` and described to Claude as a wish, never an instruction.
- The game decides: every reply that could change the league is checked with the game's own rules before a button is
  drawn, and every button runs the game's own action after checking again.
- Settings: every kind uses the function's default model, adaptive thinking and `max_tokens` 16000; effort low for
  writing (progress, timeout, locker, owner, counter, agenttalk, offerwords, summer), medium where it weighs things
  (compare, tradefind, pregame, draftboard, deadline, fashop, ask). No sampling settings. Every prompt carries `NO_REAL`
  and `PLAIN`; prompts with real names also forbid naming real coaches, owners, executives and off-court life.
- Failure isolation: a throwing facts builder leaves the box at "couldn't be written"; a throwing `show` is logged and
  draws nothing; slots, hooks and actions are wrapped by `app.js`.
- No model identifiers in comments or commit messages (beyond the required attribution line).
- app.js: still only the five one-line slot calls listed above (`prog-top`, `coach-pause`, `deal-box`, `trade-talk`,
  `ask-box`).

## A trial merge

`git merge-tree` of `build/advisors` into the current `claude/all-ideas-tfnb1v` (which already has the front office
and history merged) conflicts only in `tests/run-all.mjs`'s `LIST`; `app.js` merges cleanly. On that merged tree
(extracted to `/tmp`, `LIST` joined) every advisor test passes once `advisors-trade` stopped reading the trade section's
first bold line (the front office puts the other team's direction label there) and looks for `tradeCheck().msg` on the
screen instead; the smoke run passes there too; and the front office's goals, grace, Win now and challenge rules reach
the owner meeting, the paper check and the talks (Draft and develop: "free agents only on minimum deals" on paper and
in talks). Against the other three unmerged branches `merge-tree` shows only list conflicts: `tests/run-all.mjs`
(phone, engine, stories), and `kinds/index.mjs` and `tests/fn-claude.mjs` (stories).

## Tests (review)

- New `tests/advisors-review.mjs`, at the end of `LIST`: the lowball counter stays above the floor and is accepted when
  offered; an agreed salary is legal whenever the game would sign him at full price; the hard-cap paper check both
  ways; the locker room's minutes from this season's line; names typed without accents, with a curly apostrophe or a
  possessive; the waiting line naming the lookups; the front office's goals object, `o.g` in the total, the job rule;
  the draft order's fallback; their GM's value line; the summer plan's steps in the shopping facts. The checks of the lowball counter, the hard-cap paper check, the
  minutes, the lookups, the waiting line, the goals and the draft order fail on the code from before the review.
- `tests/fn-claude.mjs` section 12: this season's or next season's goals, the goals part of the mood and a longer job
  rule kept whole (`txt(b.rule, 360)` in owner, deadline and summer); the summer plan's line in fashop (and none without
  a plan); `NO_REAL` in offerwords; compare's headline. 133 checks.
- `tests/advisors-trade.mjs`: the verdict check reads the game's own verdict wherever the trade screen shows it.
- `tests/advisors-summer.mjs`: the free-agency step frees enough roster spots for any roster size (it couldn't sign a
  guard once on the trial merge, with a full roster). One other failure there, once in 29 runs on the trial merge and
  never on this branch: "summer facts wrong" with "room after the plan missing", which both fit an expiring player who
  already had a price before the draft (the plan then shows his real price, which is right; the test expects only
  estimates). Not diagnosed further.
- `tests/advisors-fashop.mjs`: one free agent's price is set above the room before asking, so the "$X short" check no
  longer depends on the random market having a pricey free agent (it failed twice in a row in one full run).
- Phone screenshots at 390×844, light and dark, looked at: contract talks after an agreed deal, the deadline card,
  the assistant GM's waiting line, the owner meeting (`review-*.png` in the session's shots folder).

## For the merge (review additions)

- Builder 1 (engine, not yet in the base): its R1/R3 add the over-the-cap signing (`ocFits` in `canSignAt` and
  `canSign`), replace `aiFreeAgencyDay`'s "room and a use" test with `aiWants`, and change the daily price drop
  (`faDrop`, `DROPF`). The paper check and talks already use `ocFits` when it exists (`typeof`); still to follow:
  `AD_faOdds` (C20's odds line copies the old test and chances) and the "about 1.5% a day" wording in C20's odds lines,
  C22's "Who else wants him?", C24's facts (`drop`) and `kinds/fashop.mjs` / `kinds/agenttalk.mjs`.
- Builder 3 (front office, merged): F10 adds in-season extensions (`p.ext`, from a player's page before the deadline).
  A player already extended is no longer treated as a contract that ends: the summer plan's "contracts up", the
  locker room's contract-year and won't-re-sign triggers and the deadline card's "contract ends this season" skip
  `p.ext`. The summer plan's "no contract extensions" stays right (extensions can't be signed in the offseason); the
  in-season cap outlook could one day suggest one, which would need the front office's `extend` rule.
- The ask box: if `ai-advisors.js` ever fails to load, `askHtml()` falls back to its built-in box, which has no `show`
  for the `ask` kind's JSON reply (it would draw an empty answer). Only matters if the feature file breaks.

## Results (review)

- Full regression on this branch, `CHROME=/opt/pw-browsers/chromium PORT=4900 JOBS=2 RETRY=1 node tests/run-all.mjs`:
  47 of 47 passed (3.3 min) after the last change; `t17` (coach mode, not an advisor test) passed on its retry once in
  that run, and two earlier full runs during the review passed 47 of 47 with no retries.
- `node tests/fn-claude.mjs`: 133 checks pass.
- Trial merge (base with the front office and history, plus this branch): all 15 advisor tests, `fn-claude`, `t29`,
  `t30` and `t31` pass (`advisors-summer` on its retry once, see above).
- On the phone: the same paths as each item's "On the phone" line; for the review's changes, a free agent's page >
  Make him an offer > offer the minimum: the counter is a little under his price, not his lowest; Home > Ask your
  assistant GM > type a name without its accents or with "'s": the waiting line lists what the game looked up.
