# Foundation (groundwork 1: architecture)

To be folded into NOTES.md as a stage entry. No change for the player: same screens, same sim, same save shape (no
`migrate()` step was needed; KEEP lives outside the save).

## Step 1: tests on any port, in parallel (commit 2f05d81)

Verified: `CHROME=/opt/pw-browsers/chromium JOBS=4 RETRY=1 npm run test:all` passed all 30 tests in 1.1 min (Linux
container, Node 22), no retries needed. With t31 added: 31 of 31 in 1.1 min.

## Files and load order

`index.html` loads, in order: `app.js`, `phone.js` (builder 2), `office.js` (3), `history.js` (4), `ai-stories.js` (5),
`ai-advisors.js` (6), then `boot.js` last. Stylesheets `phone.css`, `office.css`, `history.css`, `ai-stories.css`,
`ai-advisors.css` are linked after the built-in `<style>`. Each file starts with a one-line comment naming its owner.

`boot.js` holds the startup that used to end `app.js`: the click / change / keydown listeners, the colour-scheme and
`data-theme` watchers, the `data.json` fetch, `G = load(); loaded(); render(); connectCloud();` and the lazy `hist.json`
fetch. Nothing else moved out of `app.js`. `window.HG` is still defined at the end of `app.js`.

Rules for feature files:
- Plain classic scripts with `"use strict"`. Top-level `const`/`let`/functions of `app.js` (G, UI, DATA, team, byId,
  esc, money, render, save, …) are visible to them; theirs are visible to later files, so prefix private names
  (for example `PH_`, `OF_`) to avoid clashes. A top-level name declared twice across files is a load error that stops
  every later file: check the browser console after adding one.
- Register at load time only (`ACTS.x = …`, `addSlot(…)`, `on(…)`, `MIGRATIONS.push(…)`). Do not touch `G` at load
  time: there is no league yet. `boot.js` runs the first migrate and render after every file has registered.
- Plug in through the extension points below. Ask for a new slot or event (one line in `app.js`) rather than editing
  screens or the sim that another builder owns.
- New CSS goes in your own `.css` file; use the existing tokens (`var(--ink)`, `var(--card)`, `var(--rule)` …) and
  classes (`section`, `.note`, `.btn`, `.chip`, `.list`, `.kv`) so light and dark both work. Phone first: 390 px.

## Extension points (app.js, section "extension points")

All registries are `Object.create(null)` (no inherited keys) and on `window.HG`: `ACTS, SHEETS, SLOTS, HOOKS,
MIGRATIONS, slot, addSlot, on, emit, KEEP, seasonSnap, act, vSheet`. The menu's registry is there too: `NAV`, `addNav`
(an array of rows, one `addNav({ … })` per page or feature; `NOTES-pending/nav.md` has the row shape and every row).

Failure isolation: every call into a feature is wrapped. A throw is logged with
`console.error("Hardwood GM: a feature failed (<where>): <stack>")` and skipped: a slot adds nothing, a hook's other
listeners still run and the sim carries on, a migration is skipped, an action still re-renders, a sheet shows
"This page could not be shown. Close it and carry on." Tests count console errors, so a failing feature fails tests.

- **`ACTS[a] = (d, el) => …`** – `act(a, d, el)` checks `ACTS[a]` before its own actions, so a feature can also take
  over a built-in action name (avoid that unless agreed). `d` is the element's `dataset`, `el` the element (for inputs
  and selects, `el.value`). `UI.keepScroll` is already `true`. `render()` runs afterwards unless the handler returns
  `false` (return false when you rendered yourself or started something async that renders).
- **`SHEETS[k] = (s) => html`** – `vSheet` uses it for `UI.sheet = { k, … }` before the built-in sheets. `s` is
  `UI.sheet`. Return "" to show no sheet. Set `SHEETS[k].full = true` for a full-height sheet. The Close button is
  added for you. To keep scroll on re-render, give the sheet an `id` or `i` (`render()` compares `k:id`).
- **`addSlot(name, (...args) => html)`** adds to `SLOTS[name]`; **`slot(name, ...args)`** returns the joined HTML of
  every function registered for `name` ("" when none; `null`/`false` returns are skipped). Escape anything from the
  league with `esc()`.
- **`on(evt, fn)`** returns a function that removes the listener; **`emit(evt, ...args)`** calls listeners in order.
  With no listeners `emit` is one property lookup (`gameEnd` fires for every game). Timed: a full 2016 regular season,
  main 430 / 659 ms vs branch 482 / 654 ms (two runs each, noise).
- **`MIGRATIONS.push((g) => …)`** – run in order at the very end of `migrate(g)` (after the built-in steps, before it
  returns), for every save that loads, is imported or restored. Must be idempotent (it runs on every load), must work on
  saves from `old/v20` and `old/v21`, and gets `g`, which may not be `G` yet. Any change to the save shape still needs
  a test loading an older save (see t26, t27, mig).

- **`addHomeCard(id, pri, () => card)`** (integration item 13) – a story or advice card on Home. `card` is `null` or
  `{ title, small, line, body, cls }` (HTML; escape league text). One card shows whole, as a section with its heading
  (`data-hc="<id>"`). Two or more share one section "Stories and advice": a row each (title, `small` next to it,
  `line` under it while closed; at least 56 px tall), lower `pri` first, one open at a time under its row
  (`UI.hc`, action `hcopen`); the open card stays open through renders until it leaves Home. Failure-isolated like
  a slot. In use: press 10, locker 20, deadline 30, series 35, tonight 40, preview 60, yearbook 60, retiring 70.
  Tests open a card as the player does with `openCard(page, id)` / `cardText(page, id)` (tests/lib.mjs).

### Slots

| name | where | args |
|---|---|---|
| `home-top` | Home, under the team header (record, rank, rating), above the story and advice cards: for things to act on now (play-in game, backup reminder, owner's goals, summer plan) | – |
| `home-bottom` | Home, under News, above Leagues | – |
| `roster-mine` | Roster, your own team, under the player table | `tid` |
| `roster-team` | Roster, another team, under the player table | `tid` |
| `player-top` | Player sheet, under the name line and development line, above prospect/contract boxes | `p` |
| `player-stats` | Player sheet, after shooting / advanced lines, before awards | `p, st` (stats row shown: `p.s`, or `p.ls` in the offseason) |
| `player-bottom` | Player sheet, end (after the playoff table) | `p` |
| `trade-top` / `trade-bottom` | Moves > Trade, above and below the trade section (also when trading is shut) | `tid` of the other team |
| `draft-top` / `draft-bottom` | Moves > Draft (draft phase) or Scouting (rest of the year) | `live` (true during the draft) |
| `resign-top` | Moves > Re-sign, under the offseason steps | – |
| `fa-top` | Moves > Free agents, under the offseason steps | – |
| `offsteps` | Inside the offseason steps banner (draft, re-sign, free agency only) | `phase` |
| `box-bottom` | Your box score sheet (`k: "box"`), end | `i` (index in `G.log`), `g` (the log entry) |
| `coach-side` | Coach mode sheet, under the panel (redrawn on full renders only, not every minute) | `C` (`UI.coach`) |
| `standings-bottom` | League > Standings, under both conferences | – |
| `awards-bottom` | League > Awards, at the end | – |
| `league-bottom` | League, every tab, at the end | `UI.league` (tab key) |
| `history-season` | Season sheet (League > History > a season), end | `s` (season), `x` (the `G.history` row) |
| `office-owner`, `office-money`, `office-leagues`, `office-settings`, `office-auto`, `office-career`, `office-about` | Office is seven pages (`UI.more`; nav.md): each page's own slot, at its end (`office-career`: at the top of Career, above Achievements; `office-auto`: inside the Auto-play section) | – |
| `office-top` / `office-bottom` | Office › Owner (the page Office opens on), at its top / its end. Kept for old registrations; a new one should name its page | – |
| `leagues-box` | Inside the Leagues box (Home bottom and Office › Leagues), at its end | – |
| `prog-bottom` | Development report sheet, end (only when there is a report) | – |
| `compare-bottom` | Side by side block on a player sheet | `o` (the player compared with), `p` |
| `cap-bottom` | Cap and contracts sheet, end | – |
| `play-sheet` | Play / Next sheet, under the options | `G.phase` |
| `ai-actions` | Under every finished Claude reply (state `done` only, and not under one its `show` marked `r.unusable`: a reply the game could not use), inside its `[data-aikey]` box | `key`, `r` (`AI[key]`: `{ st, text, data }`) |

`ai-actions` was added with the Claude function (see `claude-plumbing.md`).

### Events

| event | when | args |
|---|---|---|
| `gameEnd` | every game, after box score and scores are stored (regular season: also after records, injuries) | `h, a, hs, as, kind ("regular" / "playin" / "playoffs"), dk, gi` – `G.sc[dk][gi]`, `BX.day(dk)[gi]` |
| `dayEnd` | after each regular-season day (`G.day` already advanced) and each playoff day (before a round advances or the season ends); not for the play-in games, which `startPlayoffs` plays before the first playoff day | `day, "regular"` (0-based day just played) or `G.po.pd, "playoffs"` (1-based) |
| `seriesEnd` | a playoff series is decided | `series {a, b, wa, wb, n}, round (1–4, 4 = Finals), winner, loser` |
| `playoffsEnd` | the Finals end, before `endSeason` | `champ, finals series (with r)` |
| `seasonEnd` | inside `endSeason`, after awards, history rows, career totals and retirement decisions, before retirees leave `G.players`, before `checkAch`, the timeline and the draft | `season, champ, gone` (Set of retiring player ids) |
| `draftStart` | draft order set (`startDraft`), and a fantasy draft starting | `G.draft` (`fantasy` true for a fantasy draft) |
| `draftPick` | each pick | `p, tid, n` (pick number) |
| `draftEnd` | start of `endDraft` (log complete, before undrafted players leave) | `G.draft` |
| `faDay` | end of each AI free-agency day (`aiFreeAgencyDay`, also during auto-play) | `G.faDay` (auto-play runs the remaining days without advancing `G.faDay`, so there the number repeats) |
| `seasonStart` | `startSeason` after the new schedule (before its save), `newGame` (not fantasy), end of a fantasy draft | `season, first` (true for a league's first season) |
| `trade` | any trade, yours or between AI teams | `{ user, a, b, toA: [ids], toB: [ids], picksToA: [pick], picksToB: [pick] }` (yours: `a` is you) |
| `sign` | every `sign()`: free agents, re-signings, draft picks, roster fills | `p, tid, sal, years, prev` (`prev` -1 free agent, -2 prospect, same tid = re-sign) |
| `release` | you release a player | `p, tid` (his team before) |
| `save` | every `save()`, after localStorage and the index are written | `G` |
| `load` | a league was loaded and migrated into `G`: startup, opening a league, import, cloud restore (not `HG.load()` alone); and a new league was started (`newGame`, fantasy included: once the league is built, before its first news line, the fantasy draft's `draftStart` and its first `seasonStart`; only the starting roster fill's `sign` / `release` events come before it). Listeners start their per-league memory over; they must not assume the league has played a game or kept anything (verify-aiplumb, aiplumb-1/2/10) | `G` |
| `leagueDelete` | a league is deleted from the leagues list (after its save, box scores and KEEP entries are dropped) | `id` |
| `news` | every `news()` line | `text` |
| `keepOpen` | the keep store's database opened late and what was kept meanwhile is written (integration item 11) | – |
| `keepStuck` | once, while something kept this visit has been only in memory for over 8 s | – |

## KEEP store (app.js, section "saving", next to BX)

Its own IndexedDB database `hardwoodgm-keep`, version 1, store `keep` (out-of-line keys). `BX`'s database `hardwoodgm`
is untouched. Record key: `"<leagueId>|<kind>|<key>"`. Every call returns a promise; `id` defaults to `G.id`.

- `KEEP.put(kind, key, value, id?)` → true. The value is copied (structured clone), so later changes to your object do
  not leak in. Memory is updated at once; IndexedDB in the background.
- `KEEP.get(kind, key, id?)` → a copy of the value, or `undefined`.
- `KEEP.list(kind, id?)` → `[{ key, value }]`, sorted by key (string order: pad numbers if order matters).
- `KEEP.del(kind, key, id?)` → true.
- `KEEP.dropLeague(id)` → true. Called when a league is deleted and when `newGame` gives a new league an id that was
  used before ("1").
- Memory fallback: if IndexedDB is missing, refuses, or does not open within 2 s, everything works from memory and the
  store keeps trying to open it in the background (after 2, 4, 8, 16 s, then every 30 s). Writes made meanwhile are
  noted (`KEEP.dirty`, `KEEP.drops`) and written in one transaction once it opens (`KEEP.flush`); then the event
  `keepOpen` fires and the screen is drawn again, so features read again what they found missing. A kind whose value
  grows during a visit registers `KEEP.merge[kind] = (stored, mine, k) => value` (news, summer: `keepLines`;
  adv-locker: the cooldown objects joined); otherwise the newer value wins. `KEEP.stuck()` is true while something kept
  this visit has been only in memory for over 8 s (`keepStuck` fires once; phone shows a line with Back up now).
  (Integration item 11; test plumb-keep.) Keys must not contain `|` in `kind`.
- Kinds in use: `season` (snapshot, key = season), `news` (this season's notable news lines, key = season; removed
  when the next season starts). Export and backups should include KEEP (builder 2).
- `KEEP.get` answers with the newest value, including one `put` in this visit that has not reached IndexedDB yet. A
  reader that merges stored data with new data must not write before its first read is back: the `news` collector
  (`SNEWS.ready`) holds its writes after a `load` until the kept lines are read and merged (t31 checks it).

## Season snapshot (app.js, section "season snapshot")

`seasonSnap(S, champ, gone)` runs on `seasonEnd` (registered first, so it runs before any feature's listener) and puts
KEEP kind `season`, key `S` (the season's year: 2016 = 2015–16). The draft then fills in `draft`. Read it with
`await KEEP.get("season", S)` or `KEEP.list("season")`. Leagues played before this change have no snapshots for old
seasons: readers must handle `undefined` and fall back to `G.history`.

```
{
  v: 1, s: 2016, id: "<league id>", made: <ms>, start: <league's first season>, fake: false,
  champ:  { tid, ab, region, name },                       // from t.hist round code 5, not G.history's abbreviation
  finals: { w: tid, l: tid, wins: [4, 2] } | null,
  series: [{ r, a, b, wa, wb, n, w, l }],                  // every series in G.po.done; r: 1 first round … 4 Finals
                                                           //   (with 4 playoff teams a conference, rounds start at 2)
  teams:  [{ tid, ab, region, name, cid, w, l, pf, pa, rank, playoffs, reached, titles }],
                                                           //   rank in conference; reached: t.hist code 0 missed / not
                                                           //   past the play-in, 1–3 lost in that round, 4 lost the
                                                           //   Finals, 5 champion; titles after this season
  awards: { "MVP": [who], "Finals MVP": [who], "Defensive Player of the Year": [who], "Rookie of the Year": [who],
            "Sixth Man": [who], "Most Improved": [who], "All-League": [5 who], "All-League 2nd team": [...],
            "All-League 3rd team": [...], "All-Defensive": [...], "All-Rookie": [...] },
                                                           //   who = { id, n, tid, ab }, teams in vote order;
                                                           //   a missing award has no key
  history: <copy of the G.history row: names, line, rec, res, as (All-Star game)>,
  leaders: { pts, reb, ast, stl, blk, tp, min: [5 × { id, n, tid, ab, gp, v }] },
                                                           //   per game from p.h, players with ≥ 60% of the games
  records: [{ kind: "game" | "season", stat: "pts" | "reb" | "ast" | "stl" | "blk" | "tp", v, n, ab }],
                                                           //   league records set this season (G.rec)
  retired: [{ id, n, age, tid, ab, gp, pts, reb, ast, mvp, hof, mine }],
                                                           //   career totals include this season; tid -1 = free agent;
                                                           //   ids are gone from G.players afterwards
  news:   ["…", …],                                        // this season's lines, oldest first, injuries left out,
                                                           //   up to 400 (collected past the 150-line G.news cap)
  user:   { tid, ab, w, l, res, fin: { s, rev, exp, tax, cash } | null },
  owner:  { w, p, m, g, yrs, total, fired },               // after this season's review; total = ownerTot + money again under Shoestring
  draft:  null → { lot: [{ tid, seed, pick, w, l }], order: [tid per pick], picks: null → [{ n, tid, ab, name, ovr, pot }] }
                                                           //   lot = lottery teams (seed/pick from 1); filled at
                                                           //   draftStart and draftEnd (not for fantasy drafts)
}
```

Measured (t31, 2016 league): 15 series, 30 teams, 57 retirements (free agents included), 32 news lines.

## Tests

- `node tests/t31.mjs` (in run-all): registries on `window.HG`; every slot above appears on its real screen; hook counts
  and argument types over 10 days (dayEnd 10, gameEnd = games) and a full season (seriesEnd 15, playoffsEnd, seasonEnd,
  draftStart/Pick/End, faDay, seasonStart, sign, release, save); a throwing slot / hook / action / sheet does not break
  the screen or the sim and is logged; KEEP put / get / list / del / dropLeague, after a reload (from IndexedDB), without
  IndexedDB (memory fallback), and on league delete; the snapshot's shape and the draft fill-in.
- Full regression: `CHROME=/opt/pw-browsers/chromium JOBS=4 RETRY=1 npm run test:all` – 31 of 31 pass, 1.1 min.
- One test: `ONLY=t31 npm run test:all` (starts its own servers) or `node tests/t31.mjs` with a server on PORT.
