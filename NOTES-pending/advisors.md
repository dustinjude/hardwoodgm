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

## Extension points added to app.js (one line each)

- `slot("prog-top")` in `progHtml()`, right after the summary numbers (before the filter chips). No args.

## Function tests (`tests/fn-claude.mjs`, section 10)

Every advisor schema is checked against what structured outputs accept (no min/max/length limits, every object closed
with all properties required). Per kind: effort, a line of the prompt, a reply. compare: medium, schema, data comes back,
both players and hyphenated minus signs reach the prompt. progress: low, streamed, reasons and the rebalance reach the
prompt, the one-player form.
