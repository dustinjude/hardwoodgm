## Stage 19: Groundwork for the 84 ideas (feature files, extension points, keep store, season snapshot, the Claude function)

Branch claude/all-ideas-tfnb1v: built before the six builders (commits 2f05d81 to 266af5d), then changed by integration (9901458, d8592b6, 6c732c6, 2b334e4) and the verification fixes (d85d34a, 9ac0be4). For the player, only two things changed: Claude replies stream in, with a line for every way one can end, and Home's cards share one section. The save shape did not change, so there is no `migrate()` step. KEEP lives outside the save, and Claude replies and `UI.hc` are memory only.

- **Tests on any port, in parallel.**
  - Ports: every test reads `PORT` (default 3400). `tests/servers.mjs` `startServers(port, "all" | "old")` serves old/v20 at `PORT+20` and old/v21 at `PORT+21`.
  - `run-all.mjs` starts its own servers and takes `ONLY=a,b`, `JOBS=n`, `RETRY=n` (a pass on retry is marked) and `TIMEOUT` (seconds, default 1200). It strips these from the tests' environment, because mc.mjs reads `ONLY`.
  - `tests/lib.mjs` has `GAME` / `OLD20` / `OLD21` (the URLs on `PORT`), `launch()` (honours `CHROME`), `phonePage()` (390×844), `watchErrors()`, `openCard(page, id)` / `cardText(page, id)` (open a Home card as the player does) and `settle(page)`.
  - Trap: `settle(page)` waits until `#app` has gone 250 ms without a full redraw (5 s at most). Use it before a tap that follows a long sim run in one `page.evaluate`. KEEP reads queued during the sim answer just after it and redraw the screen, so the tap can land on a replaced node.
  - `stubClaude(page, handler, {live})` answers `POST /api/claude`. The handler gets `{kind, facts, body, n}` and returns `"text"` (old `{text}`), `{stream, chunk, stop, delay, cut, drop}` (NDJSON), `{ndjson}`, `{status, body}`, any object (200 JSON) or `null` (404). With `live`, fetch is replaced and the reply really streams, a line every 60 ms. Call it before the first `goto`. Text lines use `x`.
  - Measured: `JOBS=4 RETRY=1 npm run test:all` ran the 31 tests of the time in 1.1 min, no retries.

- **Feature files and load order.**
  - `index.html` loads `app.js`, `real-seasons.js` (F3 data), `phone.js`, `office.js`, `history.js`, `ai-stories.js`, `ai-advisors.js`, then `boot.js`. The five feature `.css` files follow the built-in `<style>`. Each file starts with a comment naming its owner.
  - `boot.js` holds the old end of app.js: the click / change / keydown listeners, the colour-scheme and `data-theme` watchers, the `data.json` fetch, `G = load(); loaded(); render(); connectCloud();` and the lazy `hist.json` fetch. `window.HG` stays at the end of app.js.
  - Feature files are classic `"use strict"` scripts. They see app.js's top-level names and later files see theirs, so prefix private names (`PH_`, `OF_`, `HI_`, `ST_`/`st`, `AD_`).
  - Trap: a top-level name declared twice across files is a load error that stops every later file.
  - Register at load time only, and don't touch `G` then; boot.js runs the first migrate and render once all files have registered. Ask for a new slot or event (one line in app.js) instead of editing another area's screens or the sim.
  - CSS uses the existing tokens (`--ink`, `--card`, `--rule`) and classes (`section`, `.note`, `.btn`, `.chip`, `.list`, `.kv`), so light and dark mode work; design phone first at 390 px.

- **Extension points (app.js section "extension points").**
  - `ACTS`, `SHEETS`, `SLOTS` and `HOOKS` are `Object.create(null)` (no inherited keys); `MIGRATIONS` and `HCARDS` are arrays; `AIF` is a plain object. `window.HG` exposes all of them with `slot`, `addSlot`, `addHomeCard`, `homeCards`, `on`, `emit`, `KEEP`, `seasonSnap`, `act`, `vSheet`, `AI`, `AIF`, `aiFetch`, `aiBox` and many game functions.
  - Every call into a feature goes through `featureFailed(where, e)`. It logs `console.error("Hardwood GM: a feature failed (<where>): <stack>")` and skips the failing part:
    - a slot adds nothing;
    - a hook's other listeners and the sim go on;
    - a migration or home card is skipped;
    - an action still re-renders;
    - a sheet shows "This page could not be shown. Close it and carry on."

    Tests count console errors, so a failing feature fails its tests.
  - `ACTS[a] = (d, el) => …`. `act()` checks `ACTS` first, so a built-in name can be taken over (only by agreement). `d` is the dataset and `el` the element (`el.value`). `UI.keepScroll` is already true. `render()` follows unless the handler returns `false`; do that after rendering yourself or starting something async. During a long sim (`UI.longSim.run`) only `phsim…` actions run.
  - `SHEETS[k] = (s) => html` draws `UI.sheet = {k, …}`; "" shows nothing, and Close is added for you. Flags:
    - `.full = true` gives full height.
    - `.modal = true` (phone's `lsim`) gives no Close, no veil close and no Back entry.
    - An `id` or `i` keeps the sheet's scroll on re-render (`sheetKey` = `k:id`).
  - `addSlot(name, fn)` registers; `slot(name, ...args)` joins every result (`null` and `false` are skipped). Escape league text with `esc()`.
  - `on(evt, fn)` returns a remover. `emit` calls the listeners in order on a copy of the list; with no listeners it costs one lookup. Measured over a full 2016 regular season: 430 / 659 ms before, 482 / 654 ms after (noise).
  - `MIGRATIONS.push((g) => …)` steps run in order at the very end of `migrate(g)`, for every loaded, imported or restored save. They must be idempotent, work on old/v20 and v21 saves, and use `g` (not always `G` yet). A save-shape change still needs an old-save test (t26, t27, mig).

- **Slots** (args in brackets).
  - Home: `home-top`, under the team header (record, rank, rating) and above the cards, only for things to act on now (play-in game, backup reminder, owner's goals, summer plan line); `home-bottom`, under News, above Leagues.
  - Roster: `roster-mine` / `roster-team` (`tid`), under the player table.
  - Player sheet: `player-top` (`p`, under the name and development lines, above the prospect / contract boxes); `player-stats` (`p, st`, after the shooting / advanced lines, before awards; `st` is the row shown: `p.s`, or the offseason's `p.ls`); `player-bottom` (`p`, after the playoff table); `compare-bottom` (`o` the player compared with, `p`), in the Side by side block.
  - Moves:
    - `trade-top` / `trade-bottom` (`tid`), shown even when trading is shut;
    - `draft-top` / `draft-bottom` (`live`), on Draft or Scouting;
    - `resign-top`, `fa-top`, under the offseason steps;
    - `offsteps` (`phase`), inside the offseason steps banner (draft, re-sign, free agency only). Since Stage 33a what it adds is drawn at the bottom of those screens (`offExtras`), and `fa-top`, `draft-top` and `trade-top` under the list (`notes/stage-33-review-screens.md`).
  - Sheets: `box-bottom` (`i` the index in `G.log`, `g` the log entry), on your box score (`k: "box"`); `coach-side` (`C` = `UI.coach`, under the panel, full renders only, not every minute); `history-season` (`s, x`, the `G.history` row); `prog-bottom` (only when there is a report); `cap-bottom`; `play-sheet` (`G.phase`), under the Play / Next options.
  - Elsewhere: `standings-bottom` (under both conferences), `awards-bottom`, `league-bottom` (`UI.league`, every tab), `office-top` (under Leagues), `office-bottom`, `leagues-box` (inside the Leagues box, on Home and Office).
  - `ai-actions` (`key, r`): only under a `done` reply that `show` did not mark `r.unusable`.
  - Added with the feature files:
    - page: `top-bar`, `start-top`, `start-setup` (`n`), `start-bottom` (under the new-league steps, Stage 33a), `fired`;
    - Claude and owner: `ask-box` (a non-empty return replaces the assistant GM box), `owner-top` / `owner-bottom`, `goal-progress` (`g`), `prog-top`;
    - contracts: `deal-box` (`p, re`), `extend-box` (`p`);
    - trade screen: `trade-team` (`tid`), `trade-verdict` / `trade-bar` (`tid, c`), `trade-talk` (`c`);
    - league and games: `league-teams`, `opp-tag` (`tid, opp`), `tlog-bottom` (`tid`), `live-side` (`L`), `coach-pause` (`C`), `review-bottom` (`S, x`).
    - Team pages (Stage 32, `pg-team.js`): `team-history` (`tid`), on Team › History under the season table (Franchise legends, Playoff history and the Franchise story register there; they were on `roster-mine` / `roster-team`).

- **Events** (args in brackets).
  - `gameEnd` (`h, a, hs, as, kind, dk, gi`) fires after each game's box score and scores are stored; in the regular season also after records and injuries. `kind` is `"regular"`, `"playin"` or `"playoffs"`, and `G.sc[dk][gi]` / `BX.day(dk)[gi]` find the game.
  - `gameBox` (`h, a, g, kind`) fires just before it, with `g.bh`, `g.ba`, `g.pl`.
  - `dayEnd` fires after each regular day (`day`, 0-based, `G.day` already advanced; `"regular"`) and each playoff day, before a round advances or the season ends (`G.po.pd`, 1-based; `"playoffs"`). It does not fire on play-in days (`pinDay`).
  - `seriesEnd` (`series {a, b, wa, wb, n}, round (4 = Finals), winner, loser`). `playoffsEnd` (`champ, Finals series`) comes before `endSeason`.
  - `seasonEnd` (`season, champ, gone`, a Set of retiring ids) fires in `endSeason`, after awards, history rows, career totals and retirement decisions. That is before retirees leave `G.players`, and before `checkAch`, the timeline and the draft.
  - Draft:
    - `draftStart` (`G.draft`): from `startDraft` and when a fantasy draft starts (`G.draft.fantasy`);
    - `draftPick` (`p, tid, n`);
    - `draftEnd` (`G.draft`): at the start of `endDraft`, with the log complete and the undrafted players still there.
  - `faDay` (`G.faDay`) fires at the end of each computer free-agency day (`aiFreeAgencyDay`, auto-play too). Auto-play runs the remaining days without advancing `G.faDay`, so the number repeats there.
  - `seasonStart` (`season, first`) fires in `startSeason` after the schedule, before its save (`first` false). It also fires in `newGame` (not fantasy) and at a fantasy draft's end (`first` true).
  - Transactions:
    - `trade` (`{user, a, b, toA, toB, picksToA, picksToB}`): every trade, pick deals included; `a` is you in yours.
    - `sign` (`p, tid, sal, years, prev`): every `sign()` (free agents, re-signings, draft picks, roster fills); `prev` is -1 for a free agent, -2 for a prospect, the same tid for a re-sign.
    - `release` (`p, tid`, his team before): also for trims of your roster to 15 (auto-play, a new league, a fantasy draft's end).
    - `extend` (`p, sal, years`).
  - Other events:
    - `save` (`G, ok`): every `save()` not held by a long sim (`SAVE.hold`), after localStorage and the leagues index, written or refused;
    - `saveFail` (`SAVE.fail`);
    - `news` (`text`);
    - `render`: before each full render's drawing; a one-time sheet may open here;
    - `liveTick` (`L, e`): each play of a watched game;
    - `backup` (`ids, how`): `how` is `"dl"`, `"share"` or `"claude"`;
    - `leagueDelete` (`id`): after the league's save, box scores and KEEP entries are gone;
    - `keepOpen`: the keep store opened late and wrote what was kept meanwhile;
    - `keepStuck`: once, when something kept this visit has been only in memory for over 8 s.
  - Added with the archive (Stage 28a, `notes/stage-28-records-data.md`): `gameBox` also passes `ctx, dk, gi` (box line i of a team is `ctx.rots[tid][i].p`); `injury` (`p, tid, games, what`); `drop` (`players, why`: "unsigned", "undrafted" or "fantasy", just before they are deleted); `waive` (`p, tid`: a computer team's cut); `expire` (`p, tid`: a contract ran out); `expand` (`p, from, to`); `godMove` (`p, from, to`); `archiveBack` (`league id`: an older league's backfill has finished). Slots `player-gone` (`id`: the player sheet for someone no longer in the league) and `player-gone-bottom` (`id`). KEEP kinds starting `ar-` are cold: stored records leave memory, `KEEP.all` and `KEEP.ready` are about the other kinds, `KEEP.full(id)` / `KEEP.hot` / `KEEP.chill()` hold a league's archive for a file.
  - `load` (`G`) fires when a league has been loaded and migrated into `G` (startup, open, import, cloud restore; not `HG.load()` alone), and when `newGame` builds one. It comes from `loaded()`, which calls `aiForget()` first.
    - `newGame` (fantasy too) calls `loaded()` once rosters, schedule, picks and the draft class exist. That is before its first news line, so the news collector keeps "You take over…", and before the fantasy `draftStart` and the first `seasonStart`. Only the starting roster fill's `sign` / `release` come earlier.
    - Listeners reset per-league memory and must not assume a played game or kept data. `HI_tsFill` and `stDrLoad` return early without `G.tstat` / `G.draft`.
    - There are 30 listeners: app.js 2, phone 2, history 5, stories 8, advisors 13.
    - Trap: `newGame` once fired no `load`. A league started in the same visit then kept the previous league's series odds, edition numbers and assistant GM question, and phone's `KEEP.ready` lacked the new league.

- **Home cards: `addHomeCard(id, pri, () => card)`.**
  - Use it instead of `home-top`, unless the card needs acting on now. `card` is `null` or `{title, small, line, body, cls}`, all HTML (escape league text). A card with no `body` is skipped.
  - One card shows whole (`data-hc`). Two or more share a "Stories and advice" section:
    - one row each (`.hc-row`, min-height 56 px): the title, `small` beside it, and `line` under it while closed;
    - lowest `pri` first;
    - one card open at a time, under its row (`UI.hc`, action `hcopen`); it stays open through renders until it leaves Home, and its line hides while open.
  - Keep in `small` anything that must stay visible: the deadline's days left once vanished with the hidden line.
  - Cards in use (`pri`): press 10, locker 20, deadline 30, series 35, tonight 40, preview 60, yearbook 60, retiring 70. Home lists Last games before Team leaders.
  - Measured at 390×844 (2016 Warriors, through a title), where Last games starts, before → after:
    - regular season: 902 → 713 px;
    - playoffs: 1,521 → 748 px;
    - after the Finals and draft: 1,661 → 660 px;
    - re-signing and free agency: 1,366 → 546 px;
    - next season's first week: 1,653 → 903 px.
  - On his phone: with two or more cards, Home shows one box of rows, and a tap opens a card under its row.

- **KEEP store (app.js section "saving").**
  - IndexedDB `hardwoodgm-keep` v1, store `keep`; BX's `hardwoodgm` is untouched. Keys are `"<leagueId>|<kind>|<key>"`. Trap: a kind must not contain `|`. Values must survive structured cloning. Every call returns a promise, and `id` defaults to `G.id`.
  - API:
    - `put(kind, key, value, id?)` → true. It copies the value, updates memory at once and IndexedDB in the background.
    - `get` → a copy (always the newest, including an unstored put) or `undefined`.
    - `list(kind, id?)` → `[{key, value}]`, in string order (pad numbers).
    - `del` → true.
    - `dropLeague(id)`: on league delete, and when `newGame` reuses an id ("1").
    - `all(id)` reads a league into memory and adds it to `KEEP.ready`.
    - `now(id)` → `[kind|key, value]` pairs at once; `restore(id, pairs)` puts them back.
  - Fallback and retry:
    - Callers wait 2 s at most. After that the game runs from memory while the store retries after 2, 4, 8 and 16 s, then every 30 s. It accepts a late answer to the first request, and if the browser closes the connection later it goes back to retrying.
    - Writes made meanwhile are tracked (`dirty` keys, `drops` prefixes). `flush` writes them in one transaction (drops first, then each key's newest value), clears `KEEP.ready`, fires `keepOpen` and redraws once through `keepRedraw` (not under a watched or coached game).
    - On `keepOpen`, stories drops its cache and re-reads draft ranks; history re-reads retirees and the snapshot; advisors re-read explanations, boards and plans; league files re-read the league.
    - Trap: the store once gave up for the whole visit after 2 s, and a slow first open silently lost everything kept.
  - `KEEP.merge[kind] = (stored, mine, k) => value` joins a value that grew this visit with the stored one; otherwise the newer value wins.
    - In use: `news` (app.js, 400 lines), `summer` (stories, 200), `adv-locker` (advisors, the cooldown objects joined). Each also updates its live copy (`SNEWS.a`, `STSUM.a`, `AD_LK.cd`).
    - `keepLines(stored, mine, max)` = the stored lines, then `mine`'s lines after the longest end of `stored` that `mine` starts with, newest `max` kept.
  - `KEEP.stuck()` means no database, down for over 8 s, with something unwritten. `keepStuck` fires once (`flush` resets it), and phone shows a dark header line with Back up now and Later: "Kept pages not stored yet … a backup file keeps them safe now". That is what Dustin sees. The backup file carries what is in memory.
  - Files:
    - `leagueText(id)` adds `"hgKeep": {v: 1, recs: KEEP.now(id)}` to the save JSON, after `exportLeague` has read the league with `KEEP.all`. Meanwhile it shows "Getting the file ready", then Save the file (`UI.file`).
    - The all-leagues file is `{hgm: "leagues", v: 1, made, leagues: [...]}`, each league with its own records.
    - Import strips `hgKeep` and calls `KEEP.restore`; Replace drops the old records first.
    - `warmKeep()` reads every league once per visit. Box scores stay out of files.
  - Kinds by file:
    - app.js: `season`, `news`;
    - history: `gone`, `tstats`;
    - stories: `scrap`, `yearbook`, `preseason`, `awardrace`, `career`, `plaque`, `realline`, `franchise`, `draftdesk`, `draftrank`, `pressmo`, `summer`;
    - advisors: `adv-board`, `adv-locker`, `adv-prog`, `adv-summer`.

    A 2016 league's file after one season held adv-locker, career, draftrank, gone, news, realline, scrap, season, summer and tstats.
  - News collector (`SNEWS`):
    - It keeps every `news()` line except injuries (`/will miss about/`), up to 400 (`SNAP_NEWS`), past the 150-line `G.news` cap, and writes on `save`. A non-first `seasonStart` deletes last season's list.
    - Trap: after `load`, `SNEWS.ready` holds writes until the kept lines are merged. A save right after opening once overwrote them, and t31 checks this. Any merging reader must not write before its first read is back.

- **Season snapshot (app.js section "season snapshot").**
  - `seasonSnap(S, champ, gone)` is the only writer. It is registered on `seasonEnd` in app.js, so it runs before any feature's listener. It puts KEEP `season` / `S` (2016 = 2015–16).
  - The draft fills `draft` via `snapPatch` (cache `LASTSNAP`).
  - Read it with `await KEEP.get("season", S)` or `KEEP.list("season")`. Seasons before this stage have no snapshot: handle `undefined` and fall back to `G.history`.
  ```
  { v: 1, s, id, made, start, fake,
    champ: { tid, ab, region, name },             // from t.hist round code 5, not G.history's abbreviation (it changes when a team moves)
    finals: { w: tid, l: tid, wins: [winner's, loser's] } | null,
    series: [{ r, a, b, wa, wb, n, w, l }],       // G.po.done; r 1..4 (with 4 playoff teams a conference rounds start at 2)
    teams: [{ tid, ab, region, name, cid, w, l, pf, pa, rank, playoffs, reached, titles }],
                                                  // rank in conference; reached = t.hist code: 0 missed or out in the play-in,
                                                  // 1-3 lost in that round, 4 lost the Finals, 5 champion; titles after this season
    awards: { "MVP", "Finals MVP", "Defensive Player of the Year", "Rookie of the Year", "Sixth Man", "Most Improved",
              "All-League", "All-League 2nd team", "All-League 3rd team", "All-Defensive", "All-Rookie": [who] },
                                                  // who = { id, n, tid, ab }; teams in vote order; a missing award has no key
    history: copy of the G.history row (names, line, rec, res, as),
    leaders: { pts, reb, ast, stl, blk, tp, min: [5 x { id, n, tid, ab, gp, v }] },  // per game from p.h, >= 60% of NG(), v to 0.1
    records: [{ kind, stat, v, n, ab }],          // league records (G.rec) set this season; game: pts reb ast stl blk tp; season: pts reb ast
    retired: [{ id, n, age, tid, ab, gp, pts, reb, ast, mvp, hof, mine }],  // careers include this season; tid -1 = free agent; ids gone from G.players afterwards
    news: [...],                                  // oldest first, no injuries, up to 400
    user: { tid, ab, w, l, res, fin: { s, rev, exp, tax, cash } | null },
    owner: { w, p, m, g, yrs, total, fired },     // after this season's review; total = w+p+m+g, + m again under Shoestring
    draft: null -> { lot: [{ tid, seed, pick, w, l }], order: [tid per pick], picks: null -> [{ n, tid, ab, name, ovr, pot }] } }
                                                  // filled at draftStart / draftEnd; seed and pick from 1; not for fantasy drafts
  ```
  - Measured (t31, 2016): 15 series, 30 teams, 57 retirements (free agents included), 32 news lines.

- **C0 Lock the Claude function to Dustin and fix cut-off replies; C2 replies stream in (the function, `netlify/functions/claude/`).**
  - Files: one function at `/api/claude` (`config.path`). The old `netlify/functions/claude.mjs` is deleted, so nothing else claims the path. Only `claude.mjs` is a function; `lib.mjs` and `kinds/` are modules. It uses `@anthropic-ai/sdk` 1.14.0 and `@netlify/blobs` 11.1.12.
  - Checks, in order, before the API is called:
    - OPTIONS → 204; not POST → 405.
    - Origin not in `ORIGIN_OK` → 403 `origin`. Allowed: the live site, `<name>--hardwoodgm-ug2o.netlify.app` previews and branch deploys, and http localhost / 127.0.0.1 on any port. CORS echoes an allowed origin.
    - No `context.user.id` → 401 `signin`.
    - A 13th call within 60 s from that user → 429 `slow` (`PER_MIN` 12, per instance; the map clears above 500 users).
    - No `ANTHROPIC_API_KEY` → 503 `setup`.
    - Body over 16,000 bytes (`MAX_BODY`) → 413 `big`.
    - Bad JSON, an unknown kind or no facts object → 400 `bad`. `KINDS` is null-prototype, so `__proto__` counts as unknown.
    - The day's spend at or over the cap → 429 `budget`.
    - Facts that throw → 400 `bad`.
  - Exports for tests: `KINDS` (a null-prototype copy of `kinds/index.mjs`, so a test can add a stand-in kind), `settings(kind)` (`{...DEFAULTS, ...kind}`, `stream: false` forced with a schema) and `request(kind, facts)` (the exact request body, minus `stream`).
  - `lib.mjs` holds:
    - the constants above, `FALLBACK_BETA`, and `env(k)` (Netlify.env, then process.env);
    - cleaners: `txt(v, n=40)`, `num(v, lo, hi, dp)` (0 if not finite), `made` ("12-25" or "0-0"), `list`, `money` ("$x.yM") and `freeText(v, 300)`, the only free text (the assistant GM's question, control characters out);
    - prompt rules: `NO_REAL` (names shared with real players get no real-life facts) and `PLAIN` (no markdown, bullets, emoji, hashtags), plus `player(p)`;
    - `PRICES`, `priceOf`, `costOf`, and the cap helpers `capUsd`, `today`, `spentToday`, `addSpend`, `resetSpend`.

    Comments say "the default model"; only `DEFAULTS.model`, `PRICES` and radiofast carry ids.
  - Request:
    - The client is `new Anthropic({apiKey})`; the SDK also reads `ANTHROPIC_BASE_URL`, which only the test sets.
    - Prose uses `client.beta.messages.stream(params, opts)`. Schema kinds and `stream: false` use `.create`.
    - `params = {model, max_tokens, system, messages: [{role: "user", content: facts(b)}], thinking, output_config: {effort, format?: {type: "json_schema", schema}}}`.
    - With `K.fallbacks`, it adds `betas: ["server-side-fallback-2026-07-01"], fallbacks: "default"`: a refused request is re-run server-side on the recommended model.
    - It never sends `temperature`, `top_p` or `top_k`.
    - `opts = {signal, maxRetries: 2}`. The signal aborts the whole call, retries included, after `timeoutMs`.
  - `DEFAULTS`:
    - the default model;
    - `effort: "low"`, always sent, since the default model's own default is medium;
    - `thinking: {type: "adaptive"}`, `fallbacks: true`;
    - `maxTokens: 16000`, counting thinking plus text. Stage 18's 300 to 700 is why replies came back cut off or empty; length is set in each prompt;
    - `timeoutMs: 50000` (Netlify stops at 60 s), `maxChars: 4000`, `stream: true`.
  - The radiofast exception: only a kind on another model may change `thinking` or `fallbacks`.
    - `radiofast` is C16's radio call when the tap comes late or the replay is sped up: `{...radio, model: <the smaller model>, thinking: {type: "disabled"}, fallbacks: false}`, effort low.
    - The smaller model takes thinking off at effort low to high (400 at xhigh or max) and has no server-side fallback (`"default"` does nothing, a list is a 400). So no fallbacks parameter or beta is sent, and a declined call stays declined.
    - The default model refuses disabled thinking at every effort; CLAUDE.md's "never disabled" is about it.
    - fn-claude checks that the 37 other kinds keep adaptive thinking and fallbacks, and that a kind on another model is adaptive, or off at effort high or below.
  - Kinds: 38, one sorted `export { default as <kind> } from './<kind>.mjs';` line each in `kinds/index.mjs`; its header lists the fields. `maxTokens` is 16000 everywhere.
    - Effort `medium`: ask, compare, deadline, draftboard, fashop, pregame, trade, tradefind. All others `low`.
    - One JSON reply `{stop, data}` (has a `schema`): agenttalk, ask, compare, counter, deadline, draftboard, draftdesk, fashop, film, locker, mailbag, offerwords, pregame, pressq, radio, radiofast, realseason, summer, timeout, tradefind.
    - Streamed prose, by `maxChars`:
      - 1200: plaque, voice;
      - 1500: agent, trade;
      - 2000: recap, scout;
      - 2500: owner;
      - 3000: press, progress, series;
      - 3500: awardrace, franchise, seriesstory;
      - 4000: career, draftlookback, news;
      - 9000: preseason, yearbook.
    - `timeoutMs` is 55000 for franchise, preseason and yearbook.
    - Trap: `maxChars` never cuts a schema kind's `data`, so the game's own checks must hold lengths.
  - Streamed replies:
    - 200 `application/x-ndjson; charset=utf-8`, one object a line: `{"t":"text","x":"…"}`, then `{"t":"done","stop":…}` from `finalMessage()` (stop_reason read before the text is trusted). If it broke part way, the last line is `{"t":"error","msg","code":"timeout"|"upstream"}` instead, and the text already sent stands. No last line means the stream was cut on the way.
    - The function waits for the first event before answering, so an immediate failure still gets a real status: 503 `setup` (key rejected), 504 `timeout`, otherwise 502 `upstream`.
    - Text past `maxChars` is not forwarded. If the game hangs up, `cancel()` aborts the upstream call.
    - Errors go only to the function log, as `claude <kind> <class> <status> <message>`.
  - One reply:
    - a refusal → `{stop}`;
    - no schema → `{stop, text}` (cut to `maxChars`);
    - a schema → `{stop, data}`; only `{stop}` if `max_tokens` cut it; 502 `upstream` if it is not JSON.

    The game still checks `data` itself. A refused call answers `{error, code}`.
  - The daily cap:
    - `CLAUDE_DAILY_USD`, in dollars per UTC day: 5 when unset or not a number, 0 turns Claude off, and a change needs a redeploy.
    - Prices per million input / output tokens: the default model $4 / $20, the mid-size model $2 / $10, the smaller model $0.10 / $0.50, anything else (a fallback) $5 / $25. Matched on the id's start. Cache writes are charged ×1.25 of the input price, cache reads ×0.1.
    - With fallbacks, every `usage.iterations` entry (`message` / `fallback_message`) is charged at its own model; otherwise the top-level `usage`. A broken stream is charged its input plus `ceil(chars sent / 3)` output tokens.
    - Stored in Netlify Blobs, store `claude-spend` (strong consistency, site-wide, so production and previews share it). Each reply adds one empty entry keyed `<YYYY-MM-DD>/<millionths of a dollar, 9 digits>-<ms>-<random>`, so no shared entry is ever rewritten (Blobs is last-write-wins). The day's total is one `list({prefix})` summing the keys, plus this instance's memory.
    - Trap: call `getStore` on every request, never keep it in a module variable. It reads the Blobs token from the invocation, and a warm instance serves many.
    - If Blobs fails, totals are kept in memory per instance for 7 days: a softer cap, never none. Old days are never read (`netlify blobs:delete` clears them).
    - The cap is checked before each call, so the last call of a day can go a few cents over.

- **C2 Words appear as Claude writes: the game side (app.js section "Claude features").** Replies live in memory only, never in the save.
  - `AI[key] = {st, text, data}`, where `st` is:
    - `wait`, `writing`, `done`;
    - `cut`: has text, but no done line, an error line, a dropped connection or `max_tokens`;
    - `declined`: a refusal; the partial text is dropped;
    - `budget`;
    - `signin`: 401 or code `signin`;
    - `offline`: `navigator.onLine` false, nothing sent;
    - `slow` (429), `setup` (503), `nofn` (404, as with `npm start`);
    - `err`: anything else, no facts, or no text.
  - `AIF[kind](key)` returns the facts, or `null` when there is nothing to send; feature files add kinds.
  - `aiFetch(key)` is idle while a reply is in flight or done. Otherwise it posts `{kind, facts}`, paints on the first text, then at most every 250 ms (`aiSoon` → `aiPaint`, which redraws only the `[data-aikey]` boxes). It finishes in `aiEnd`. Plain JSON replies (`{stop, text}`, `{stop, data}`, the old `{text}`) work too.
  - `aiEnd` renders once, and only if the box is on screen, via `renderKeepTyping()`. That keeps the scroll, `#askq`, and the focused text field's (an `<input type="text">` with an id) words, focus and cursor. Use it for any render that answers no tap (stories' `stRender` and three advisors renders do).
  - `aiBox(key, {btn, about, wait, by, head, show})` stores its options in `AIO[key]` and returns `<div data-aikey>`.
    - `show(r)` draws a finished reply from `r.data` / `r.text` instead of the text (failure-isolated). It may set `r.unusable = true`, reset before each draw, for a reply the game checked and cannot use (it says so itself); then no `ai-actions` appears, so the reply cannot be kept. Users: advisors' `AD_unusable`, an empty film room, mailbag or radio call; stories' timeout advice draws nothing under it.
    - Defaults: `wait` "Writing…", "Still writing…" under arriving text, `by` "Written by Claude.".
    - `aiText(text, head, partial)`: with `head`, the first line and short lines (under 48 characters, not ending in `. ! ? : ,`) are bold headings. A half-arrived last line is never a heading.
  - Lines:
    - cut: "This was cut short before the end." + Try again;
    - declined: "Claude chose not to write this one. Nothing in your league changed.";
    - budget: "Today's Claude budget is used up. It comes back tomorrow.";
    - signin: "Your sign-in to the site has run out. Reload the page to sign in again; your league is saved." + Reload;
    - offline ("You're offline. Claude needs a connection: try again once you're back online."), slow ("Too many at once. Wait a minute, then try again."), setup ("…Claude isn't set up on this site yet."), nofn ("…These work on the online version, with a connection.") and err ("That couldn't be written just now…") each re-show the box's button. Declined and budget show none.
  - Actions:
    - `ai`: `data-k` is the key.
    - `askgm`: 300 characters; `UI.asks` keeps the last 4 as `{q, key: "ask:<ms>"}`.
    - `aireload`: `save(true)`, then `location.reload()`.
  - Replies belong to their league. Most keys don't name it (`recap:2016:0`), so a new league once showed the last league's recap.
    - `aiForget()` drops every `AI` and `AIO` entry, empties `UI.asks` and `UI.askQ`, and sets `AILG = G.id`. It runs from `loaded()`, so also for `newGame`, and on `leagueDelete` of `AILG`.
    - A stream still running writes only to the `AI[key]` object it started, so a late reply is ignored.
    - Stories' `stDropReplies` resets only its own state.

- **Adding a Claude kind.**
  1. Write `kinds/<kind>.mjs` exporting `{system, facts(b), effort, maxChars, schema?}`.
     - `system` uses `NO_REAL` and `PLAIN`, and keeps "the game decides …" wherever it does.
     - Clean every value with `txt`, `num` or `list`. A missing fact must not throw: fn-claude builds every kind from `{}`.
     - Use `freeText` only when needed.
  2. Add its line to `kinds/index.mjs`, in name order.
  3. Add `AIF.<kind>` in the feature file, sending only what the prompt needs.
  4. Put it in a slot: `addSlot("<slot>", (…) => aiBox("<kind>:<what it is about>", {btn, about, wait, by}))`. The key starts with the kind, and the rest must change whenever the facts do (a new price or offer), so an old reply is never shown for new facts. A structured kind passes `show` and checks `r.data` against the game's rules.
  5. Stub it in the browser test with `stubClaude` (`{stream: "…"}`, or `{stop: "end_turn", data: {…}}` for a structured kind), tap the button, and check the facts sent and the screen.
  6. In fn-claude, the empty-facts loop already covers it. Add checks for its effort and one prompt line, and for a structured kind a reply with `data`.

- **Before Dustin can use it.**
  - Set `ANTHROPIC_API_KEY` in Netlify (Functions scope), then redeploy. Until then every button says Claude isn't set up. `CLAUDE_DAILY_USD` is optional.
  - Set a monthly spend limit on that key in the Anthropic Console. It is the backstop for the daily cap, which an instance only softens when Blobs is down.
  - `context.user` reaches only deploys made after 2026-10-05 behind the team login (this branch's first deploy qualifies). `netlify dev` has no user, so local calls get 401; browser tests stub the function.
  - `netlify.toml` sets `PUPPETEER_SKIP_DOWNLOAD = "true"`.
  - Not checked live (no key): fn-claude shows that the SDK sends a request built from its types and the API reference; radiofast follows the reference. The first taps on a deploy preview are the live check: a recap's words should appear within a second or two, grow in place, and end with "Written by Claude…".

- **Known limits.**
  - Back up now when the keep store is not ready yet ("Getting the file ready…"): the Save the file button appears in the place of the last tap (Office, the start screen, Home's backup card, the red Not saved line, its Fix it sheet, the leave sheet); `exportLeague(all, at)` and `fileBox(at)`, see Stage 21.
  - `renderKeepTyping` keeps only the focused field; words left in a field the player moved away from are redrawn from the feature's own memory, as before.

- Tests:
  - `t31.mjs` (new):
    - registries, and each groundwork slot on its screen;
    - hook counts and arguments over 10 days (dayEnd 10, gameEnd = games) and a season (seriesEnd 15, playoffsEnd, seasonEnd, draft events, faDay, seasonStart, sign, save; release after trimming to `RMAX`, since rosters can hold 16 after the draft);
    - a throwing slot, hook, action or sheet is logged and does no harm;
    - KEEP after a reload, without IndexedDB and on delete;
    - news read-before-write;
    - the snapshot and its draft fill-in.
  - `fn-claude.mjs` (new; no browser, server or key) runs against a local API stand-in (`ANTHROPIC_BASE_URL`) and Blobs' `BlobsServer`. It checks:
    - the request the SDK sends: model, effort, adaptive thinking, no sampling settings, `max_tokens`, fallbacks and the beta header;
    - a streamed kind, `max_tokens`, refusal, a broken stream;
    - a structured kind: data, `max_tokens`, refusal, not JSON;
    - API 400 / 401;
    - lock, origin, every refusal code, the per-minute limit;
    - prices and fallback charging;
    - the cap in memory and in Blobs (shared across instances, reset each day);
    - every kind from empty facts;
    - the radiofast / default-model rule.
  - `t29.mjs` and `t30.mjs`, moved to the new stub format: live streaming, the slot, every ending state, every kind's facts, and a question typed mid-stream that survives.
  - `fix-aiplumb-newleague.mjs`: `load` comes first in a new and in a fantasy league; caches start clean; the ask box is empty; the first Back up now hands over the file. It fails 25 checks on the old code.
  - `plumb-replies.mjs`: replies are per league; a late stream is not stored; deleting a league drops its replies.
  - `plumb-keep.mjs` runs three visits in one profile: a normal one; one with a database that answers only on a later retry (header line, backup file, drop while shut, news join); and a reload.
  - `plumb-files.mjs`: league and all-leagues files restore every record unchanged. It reads `textContent`, because `innerText` gives headings in capitals.
  - `home-cards.mjs`: order, 56 px rows, one card open, an open card surviving a render, every card's button one tap away, dark mode, a lone card, a throwing card; next season, Last games before Team leaders and within about 1.5 screens.
  - Now open their card first: stories-press / -career / -preseason / -yearbook / -series and advisors-deadline / -locker / -pregame.
  - Helpers: `tests/lib.mjs`, `tests/servers.mjs`, `tests/run-all.mjs`.

- Measured:
  - `emit` cost over a 2016 regular season: 430 / 659 ms before, 482 / 654 ms after.
  - A `JOBS=4` run: 31 tests in 1.1 min.
  - 2016 snapshot: 15 series, 30 teams, 57 retirements, 32 news lines.
  - Home: Last games starts at 902–1,661 px before and 546–903 px after.
  - Keep store: retries at 2, 4, 8 and 16 s, then every 30 s; stuck after 8 s.
