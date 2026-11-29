# Phone, saving and everyday screens (builder 2)

To be folded into NOTES.md as stage entries. Part 1: B2, B6, H1, F1, H4, H3, H2, H5, B8. Part 2 (from "Part 2" below):
H12, H9, P11, H7, H6, P9, H8, H10, P7, P3, P8, B7, P10, all in the same worktree (`/home/user/wt/phone`, branch
`build/phone`).

Code: `phone.js` / `phone.css` (UI, private names `PH_`), and app.js section "saving" (save, league files, import,
backups, storage sizes, KEEP additions), plus the leagues lists (`leaguesBox`, `vStart`), Office's "Your league" box and
the act() lines for export / import / leagues.

## B2: a refused save stays on screen (commit 9cac407)

- `save(now)` returns `true`/`false`. It writes the league first; the leagues list (`hardwoodgm:index`) and `CUR` only
  after that worked, so the list never shows a season that is not stored. `ok` = league, index and CUR all stored.
- `SAVE = { fail, since, auto }` (app.js): refused saves in a row, time of the first, whether auto-play was stopped.
  `saved(ok)`: the first refusal schedules one render (30 ms; `playDays` draws before it saves) and, if auto-play runs,
  sets `UI.autoN = null` (auto-play stops after the current season) and `SAVE.auto = true`; every refusal emits
  **`saveFail`** `(count)`. The first save that works again clears it and toasts "Saved again…". Replaces the old
  one-per-visit `UI.warned` toast.
- `emit("save", G, ok)`: the `save` event now also fires for a refused save, with a second argument `ok`.
- New slot **`top-bar`** inside the sticky header (`render()`), after the Play button; `.top` wraps so the slot's
  content takes a full line. phone.js draws the red "Not saved since 3:42 PM…" line there with Back up now and Fix it.
- Sheet `room` (Fix it): what happened, three steps, Back up now, the storage line, the other leagues with size and a
  two-tap Delete (`phdel` → `deleteLeague(id)`, then saves again at once), Try saving again (`phretry`). With one
  league: a line about private windows.
- Leaving a league that will not save (`leagues`, `openleague`, `newleague`) opens sheet `leave` instead: Back up now,
  Make room, Leave without saving (same action with `data-force="1"`). Leaving resets `SAVE`; so does every `load`.
- `deleteLeague(id)` (app.js) is the one delete: save, backup note, box scores (`BX.prune`), KEEP, `leagueDelete`.
- Test `tests/phone-saves.mjs`: a quota stand-in on `Storage.prototype.setItem`; the line appears on the first refusal
  and stays through later refusals, screens and 3.5 s; the index is untouched and the stored league keeps its last day;
  leaving asks; Fix it lists the other league; delete makes room and saves at once; auto-play (3 seasons) stops after
  one; Try again; Leave without saving; reload agrees with the list.

## B6: how much room each league takes (commit 9cac407)

- Each index entry has `size` (characters of the save) and `uid`; older entries are measured once (`ROOM.sizes`).
- `ROOM = { cap: 5 MB, warn: .8, used, sizes }`, `leagueBytes(l)` = 2 × characters (browsers count UTF-16),
  `roomUsed()` = every localStorage key and value × 2, kept until the next save or delete, `mb(bytes)`,
  `roomLine(all)`: the total line ("Using 0.8 MB of about 5.0 MB in this browser", All leagues and the room sheet only)
  and, from 80 %, "Storage is almost full … Your biggest league is X (1.3 MB) …" (every leagues list).
- Leagues box (Home bottom, Office top) and All leagues show "2015–16 · 0.4 MB" per league.
- Measured: a new 2016 league 191k characters (0.4 MB), a 2003 league after 20 days 203k. Box scores and KEEP live in
  IndexedDB and are not counted (they have their own, much larger, quota).

## H1, F1, H4: league files and backups (one design, commit 683ea18)

### The file
- A league file is the save itself (`JSON.stringify(G)`) plus `"hgKeep": { v: 1, recs: [["kind|key", value], …] }`,
  the league's KEEP records (scrapbook, yearbooks, season snapshots, …). Any version can import it (older ones keep
  `hgKeep` in their save as an unused field). Box scores are not included (one season's, too big).
- All leagues: `{ "hgm": "leagues", "v": 1, "made": ms, "leagues": [league file, …] }` (only with two or more; one
  league gets the plain league file). Older versions cannot read this wrapper.
- Names: `hardwood-gm-Boston-Celtics-2015-16-2026-11-28.json`, `hardwood-gm-all-leagues-2026-11-28.json`.
- `G.uid` (new save field): the league's lasting id, kept through export and import (G.id is only where it is stored
  in this browser). `save()` adds one; MIGRATIONS (phone.js) adds one to older saves on load. In the index entry too.

### Saving the file (app.js)
- `exportLeague(all, at)` → `save()`, then `giveFile(leagueFile(all))` inside the tap (`at`: see the wait below). Order of ways out in `giveFile`:
  Claude app (`window.claude.use("downloads")`, as before) → on a phone or tablet only (`touchFirst()`: iPhone, iPad,
  Android, or a coarse main pointer), `navigator.share({ files: [File] })` when `navigator.canShare({ files })` says yes
  (iPhone share sheet: Save to Files, AirDrop) → `<a download>` with a blob URL (every computer: a Mac's or Windows'
  share menu has no way to just keep the file; review fix).
  Share results: done → backup recorded, "Backup file saved."; `AbortError` → "No file was saved.", nothing recorded;
  `NotAllowedError` (the tap no longer counts) → `UI.file` ready, a "Save the file" button (`filego`) asks for one
  more tap; anything else → download. Download → "Backup file downloaded. It is in the Files app, under Downloads"
  (the last part on iPhone/iPad only).
- KEEP is read from IndexedDB asynchronously, but the share sheet must open within the tap. So `KEEP.all(id)` reads a
  whole league into memory (`KEEP.ready` holds the ids read): on every `load`, on `keepOpen` (a keep store that opened
  late clears `KEEP.ready`; verify-integ integ-4), and for every league once a visit (`warmKeep()`, from the Office box
  and All leagues). If a league is not read yet, the tap shows "Getting the file ready…" and then the Save the file
  button, in the place that was tapped: a Back up now button with `data-at` (the red Not saved line "bar", its Fix it
  sheet "room", the leave sheet "leave", the kept-pages line "keep") carries `at` into `UI.file`, and only
  `fileBox(at)` with the same place draws it; Office, the leagues list and Home's card draw `fileBox()` (no place).
- KEEP additions: `KEEP.range(pre)` (keys and values in one transaction; `list` uses it now, so keys and values can no
  longer come from two different moments), `KEEP.all(id)`, `KEEP.now(id)` (sync, `[kind|key, value]` pairs),
  `KEEP.restore(id, pairs)`, `KEEP.gone` (keys deleted in this visit are not read back from an older transaction).
- New event **`backup`** `(ids, how)`: how = "share" | "dl" | "claude".
- Backup note per league in its own key `hardwoodgm:backup:<id>` = `{ t, s, ph, d, imp, skip }` (`backupOf`,
  `setBackup`; not in the index, which save() rewrites). An imported league gets one (`imp: 1`): the file is a backup.

### On screen
- Office › Leagues, under Back up this league (it was Office › Your league before the menu work, nav.md): "Last backup: Oct 29, before the 2004–05 season." / "…, 2015–16, day 13." / "…, 2004
  offseason" / "Not backed up yet.", a line on what a backup is, **Back up now**, and **Back up all N leagues in one
  file** with two or more leagues (`backupBox()`; replaces "Export this league to a file").
- Home (slot `home-top`): "New season: save a backup of this league" from the second season on, in the regular season,
  until this season has a backup (an offseason backup counts for the next season) or he taps Not now (`skip`). Text:
  "Last backup: last season / N seasons ago" or "This league has no backup yet."
- All leagues: "Back up this league to a file" / "Back up all N leagues in one file" under the list.
- The red Not saved line (B2) has Back up now.

### Import (app.js `importFiles`, phone.js slot `start-top`)
- The file inputs take several files (`multiple`). `readLeagueFile(text)` → `[{ g, keep }]` for a league file or the
  all-leagues file; anything else is "not a Hardwood GM league file".
- `twinOf(g)`: a league here with the same `uid`; for files without one (older versions), the same state
  (`leagueSig`: start, team, season, phase, day, FA day, player count, nextId, every record), compared with the
  stored league or with `src`, the file's state when it was imported (kept in the index entry; save() carries it).
- `addLeague(g, keep, replaceId, copy)`: new id (unique even within one import), `migrate`, store, KEEP restore,
  index entry, backup note. Returns null when there is no room.
- One new league → opens at once with "Imported Detroit Pistons, 2002–03, day 41." (one bad file alone: "That file is
  not a Hardwood GM league." as before). Otherwise the leagues list shows an Import box: "Imported …" with Play, a
  question for each league already here (Add a second copy / Replace the one here with the file, two taps / Skip this
  one), bad files by name, and leagues with no room.
- Test `tests/phone-files.mjs`: share within the tap, file name and type, file = stored save + KEEP, Office line,
  NotAllowedError → Save the file, AbortError records nothing, download fallback, KEEP not read yet, the Home card
  (2 seasons ago, cleared by a backup, offseason backup counts, Not now), import asks, Add a second copy (new uid, KEEP
  restored), Replace (two taps, the file's day and KEEP), the all-leagues file into an empty browser with a bad file
  alongside, a v20 file (opens with the message; asks again after playing on; Skip), and a v20 save in localStorage
  gets a uid that survives a save.

### How Dustin checks it on his phone
Office › Leagues › Back up now: the share sheet opens; Save to Files. Then All leagues › Import a league file, pick
it: the game asks because the league is already here. Skip.

## H3: moving day from the Claude version (commit e2c3604)

- First visit with no leagues, outside the Claude app, until dismissed: a box at the top of the start screen (slot
  `start-top`, above the setup steps): "Moving from the Claude version?", three steps (Claude app › Office › Your league
  › Export this league to a file; save to Files; here, Import league files, several at once), its own file input
  `#imp-top` (same `import` action), an iPhone-in-a-tab line ("do this in the Home Screen app, not in a Safari tab: the
  two keep separate saved games"), a fallback line (export from Claude on a computer and AirDrop the file), and "I'm
  starting fresh: hide this" (`hardwoodgm:tip:move`).
- Import messages and the duplicate question are the H1/H4 import above ("Imported Detroit Pistons, 2002–03, day 41.").
- **Not verified:** that Export works inside the Claude app on the iPhone (NOTES Stage 7b says it was never tested
  there). The steps match the wording of old/v20 and old/v21 (Office tab, "Your league", "Export this league to a
  file"). Dustin should try it once before relying on the steps; the computer fallback is in the box.

## H2: a real Home Screen app (commit e2c3604)

- `index.html` head: `viewport-fit=cover`; `manifest.json` (fetched with `crossorigin="use-credentials"`, or the
  site's team login would refuse it); `icons/icon.svg` as the page icon; `apple-touch-icon` `icons/icon-180.png`;
  `apple-mobile-web-app-capable`, `mobile-web-app-capable`, title "Hardwood GM", status bar `default`; `theme-color`
  light `#f2f3ef` / dark `#101317`.
- `manifest.json`: name and short name "Hardwood GM", `start_url` and `scope` "./", `display: standalone`, colours of
  the paper; icons 192, 512 (also as maskable) and the SVG.
- Icons: original artwork drawn for this game, `icons/icon.svg` (a ball on a maple floor with a court circle; the ball
  and its shadow sit inside the middle 80 % so a round mask keeps them). PNGs 180, 192, 512 drawn from it with
  `node tools/icons.mjs` (Puppeteer). No logos.
- Safe areas (phone.css): header top/left/right, main left/right/bottom (`96px + inset`), tabs left/right, toast
  bottom (`72px + inset`), veil top, sheet left/right. The old tab-bar and sheet bottom insets now work too. All insets
  are 0 in a Safari tab, so nothing moves there.
- Install tip (slot `home-top` and `start-top`): only on iPhone/iPad (`PH_ios`), only in a Safari tab
  (`navigator.standalone` / `display-mode: standalone`), never in the Claude app, until "Got it"
  (`hardwoodgm:tip:install`). Steps: Share (in the ••• menu on newer iPhones) › Add to Home Screen › Add; then, with no
  leagues, "start or import your leagues there", otherwise "back up … then open the game from its new icon and import
  the file", and that the app keeps its own saved games apart from Safari's.
- `navigator.storage.persist()` once a visit when not already persisted (not in the Claude app); harmless if refused.
- Test `tests/phone-app.mjs`: viewport, manifest fields and credentials, every icon's real size (PNG header),
  apple-touch-icon 180 × 180, the safe-area rules, no tip on a computer, the moving box above the setup, importing from
  it, gone once a league exists, dismissed for good; with an iPhone user agent: both tip versions, the box's Home Screen
  line, Got it survives a reload; standalone: no tip; Claude app: neither box.
- **Not verified here:** how it looks on a real iPhone (Puppeteer cannot show the home bar, notch or Home Screen mode).

### How Dustin checks H2 and H3 on his phone
Open the site in Safari: the tip on Home shows the steps. Back up (Office › Leagues), Share › Add to Home Screen,
open the new icon (full screen, the ball icon), import the file on the first screen. The bottom tabs sit just above
the home bar.

## H5: opens at once and plays offline (commit e7dad32)

### Fonts
- Archivo and Big Shoulders Display are now served from `fonts/` (variable weight, Latin and Latin Extended, woff2,
  132 KB in all), declared in phone.css with the same unicode ranges; the two Latin files are preloaded in index.html.
  The Google Fonts links are gone, so nothing is asked of a font service. Source and licences: `fonts/README.txt`,
  `fonts/OFL-*.txt` (SIL OFL 1.1, from the `@fontsource-variable` npm packages 5.3.0).

### The service worker (`sw.js`, registered by phone.js)
- Registered only on https outside the Claude app (`PH_swOK`); on localhost only when a test sets localStorage
  `hardwoodgm:sw` = "on". So `npm start`, every other test and the Claude artifact never see it.
- Keeps one complete set of files in Cache Storage `hg-set-<ms>`, with a pointer in `hg-meta` (`__hg/live`,
  `__hg/next`: `{ name, files: { path: sha256-prefix } }`). The set is `FIXED` (data.json, hist.json, manifest, icons,
  fonts) plus every `<script src>` and `<link href>` in index.html, so a new feature file is picked up by itself.
- Never keeps the sign-in page: an answer is kept only if it is a 200, `type` basic, not redirected (fetched with
  `redirect: "manual"`), and of the expected Content-Type (a portal's HTML in place of app.js is refused); the page must
  contain `id="app"`. The page is fetched as the folder (`./`), not `index.html`, in case the host redirects that name.
- No-cache: the kept set is used without asking (that is the offline part), but after every start (4 s) and when the
  game comes back after 30 minutes away, the page asks for a check: every file is fetched with `cache: "no-cache"`
  (the server is asked, ETag → 304), hashed and compared. A change → the whole new set is fetched and kept as `next`,
  and the page shows "A new version of the game is ready" (Update now / Later).
- Never swaps mid-game: the set in use changes only (a) on Update now (`apply`, after `save(true)`), or (b) when a page
  loads (a navigation promotes `next` first). The bar is hidden while coaching or watching a game, during auto-play and
  while the Not saved line shows. A new `sw.js` waits too: Update now also activates it (`skip`), else it takes over
  at the next start.
- The page itself: network first for 3 s (30 s after a Sign in tap, `?signin=`), so the site's sign-in (401, a
  redirect, or a 200 page that is not the game) is shown by the browser; otherwise the kept page, so page, scripts and
  data always come from one version. No connection or no answer in 3 s → the kept page.
- A check that meets the sign-in keeps nothing and shows "The site wants you to sign in again…" with Sign in
  (`phsignin`: save, then load `?signin=…`).
- Only GET requests inside the folder are answered; POST `/api/claude` and anything with a query string go to the
  network as before.
- Not changed: boot.js still fetches hist.json at every start (now from the kept set, so it costs no download).
- Test `tests/phone-offline.mjs` with its own Netlify-like server at **PORT+7** (no-cache, ETags, 304; modes: down,
  401, slow): no worker on localhost by default; a full set on the first visit (24 files); no connection → the league
  and both fonts, player pages; a pushed app.js is not used by the open game, found by the check, offered on the bar,
  not while coaching, Update now runs it with the league as it was and drops the old set; a second push used at the
  next start without a tap; the 401 page shows and is never kept; a check meeting the sign-in asks to sign in and keeps
  nothing; a 6 s server → the copy opens in about 3.1 s.
- **Not verified here:** a real iPhone Home Screen app, and Netlify's real team-login answers (the test assumes 401 or
  a redirect, as the build plan says). If the site's sign-in comes back as a 200 page without the game's `id="app"`,
  the worker shows it too.

### How Dustin checks it on his phone
Open the game from the Home Screen once with signal. Then turn on Airplane Mode and open it again: it opens with the
league, same fonts. After the next push, a dark bar says a new version is ready; tap Update now (or just open the
game again later).

## B8: a test runner with nothing installed (macOS JavaScriptCore, commit a46254d)

- `tests/jsc/run.sh` (POSIX sh): runs the real app.js and every feature file named in index.html (not boot.js) headless
  in `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`, with `tests/jsc/prelude.js` loaded
  first. Without jsc it runs the same files with Node (`tests/jsc/node-jsc.mjs`, a stand-in for the jsc shell's
  `print`, `readFile`, `load`, `arguments`, one shared global scope). `JSC=/path/to/jsc` picks another engine.
  - `run.sh` (all, about 10 s with Node here), `run.sh seasons n=5 start=1990 seed=42`, `run.sh quota`, `run.sh old`.
  - Each check ends with `ERRORS []` like the browser tests; run.sh ends "all passed" (exit 0) or "N failed". A check
    counts as passed only with an `ERRORS []` line and no other ERRORS line; each old version is its own check
    (`run oldsave old/v20`, `run oldsave old/v21`). Verify fix: before, any `ERRORS []` line hid a failing one. An
    old version's make step that makes no save, or makes it with errors on the way, fails that check ("made no save",
    "made its save with errors", with the make step's own ERRORS line shown).
- `prelude.js` (all names `JSC_`): options after `--` as name=value (`root`, `game` e.g. old/v21, `seed` for a fixed
  Math.random, `quota`, `n`, `start`); timers on a pretend clock (`JSC_drain`); localStorage with a size limit that
  throws QuotaExceededError (default 2,621,440 characters, about 5 MB); a page with only `#app`; no IndexedDB (the
  game's memory fallback); fetch never answers (data.json is read from disk); `console.error` (every feature failure)
  is an error. It keeps the shell's `load` as `JSC_loadFile` because app.js defines its own `load()`.
  `JSC_drawAll(where)` draws every tab, league and moves sub-tab, a player page, the play sheet and the last box score.
- Checks: `seasons.js` (plays n seasons the auto-play way, draws everything in every phase, prints home games per
  team and the save size per season, and fails when a team's home and road games differ by more than one), `quota.js` (storage full: refused saves counted, auto-play stops, the leagues list
  matches what is stored, recovery), `autoswitch.js` (review fix, from the item's list: two leagues, auto-play in the
  first, the second opened after one season; fails if the second league moved once auto-play remembers its league
  (builder 1's B3, `UI.autoN.id`); before B3 it reports the old behaviour, "the second league played two seasons",
  and passes; against the engine branch's files it passes with the second league untouched), `old.js` (makes a save
  with old/v20 or old/v21, loads it here: migrates, gets a lasting id, draws, plays, saves).
- Measured here (Node fallback, 2016 start): home games per team 29 to 53 in both seasons before builder 1's B1, 41
  to 41 with it (1990 start too), save 312k then 353k characters; storage full: 5 refused saves, auto-play stopped after one season, list and stored
  league both 2015–16.
- `tests/phone-jsc.mjs` runs `run.sh` inside `run-all` so the harness cannot rot, and since the verify fixes also runs it
  in a copy of the project with one check broken (an old version's make step that makes no save, for v20 and for v21;
  v20's make step with an error on the way; `homeAway` turned off): each must end "1 failed" with a non-zero exit.
- **Not verified:** jsc itself (there is no Mac here). Written for its documented shell functions (`load`, `readFile`,
  `print`, `arguments` after `--`, `globalThis`); the review that proposed B8 ran app.js in that jsc with similar stubs.
  If `arguments` is missing in some jsc build, run.sh still works with the defaults except `root`, which then falls back
  to "." (run.sh already changes to the project folder).
- Limits: no layout, no taps, no IndexedDB, no service worker: the Puppeteer tests stay the real check.

## Extension points and shared files changed (for the merge)

- app.js, outside the saving section: `render()` header gets `${slot("top-bar")}` (new slot, no arguments: a full-width
  line inside the sticky header; `.top` wraps in phone.css). `vMore` "Your league" (now the Back up this league section on Office › Leagues): the Export button is replaced by
  `${backupBox()}`. `vStart`: `${slot("start-top")}` after the first section (new slot, no arguments), `multiple` on
  `#imp`, sizes and `roomLine()`, a Back up button and `fileBox()`. `leaguesBox`: sizes and `roomLine(false)`. act():
  the leave guard for `leagues` / `openleague` / `newleague`, `SAVE.fail = 0` and `UI.imp/UI.file = null` on leaving,
  `delleague` → `deleteLeague`, `export` (data-k="all"), `filego`, `import` (several files).
- New events: **`saveFail`** `(count)`, **`backup`** `(ids, how)`; `save` now passes `(G, ok)` and fires for a refused
  save too. `save()` returns a boolean.
- Builder 1 (auto-play, B3): a refused save stops auto-play by setting `UI.autoN = null` inside `saved(false)`
  (app.js saving section). If B3 replaces `UI.autoN`, keep that stop working (listen to `saveFail`, or keep the field).
- Save shape: `G.uid` (lasting league id; MIGRATIONS step in phone.js; save() also sets it). Leagues index entries:
  `size`, `uid`, `src` (optional). Outside the save: `hardwoodgm:backup:<id>`, `hardwoodgm:tip:install`,
  `hardwoodgm:tip:move`, and for tests only `hardwoodgm:sw`.
- index.html head: viewport-fit=cover, manifest, icons, Home Screen and theme-color tags, font preloads; the Google
  Fonts links are removed (the fonts are in `fonts/`, declared in phone.css). New files: `manifest.json`, `icons/`,
  `fonts/`, `sw.js`, `tools/icons.mjs`, `tests/jsc/`.
- **Anything new the page needs at start must be reachable offline:** scripts and stylesheets named in index.html are
  picked up by sw.js automatically; any other file the game fetches (a new data file, an image) must be added to
  `FIXED` in sw.js, or it only works online.
- KEEP: `list()` now reads keys and values in one transaction (`KEEP.range`); `KEEP.all/now/restore`, `KEEP.ready`,
  `KEEP.gone`. Export and import carry every KEEP kind of a league (scrapbook, yearbooks, snapshots…): builders 4–6
  need do nothing for their kept pieces to be backed up.
- Tests added to the end of `LIST`: phone-saves, phone-files, phone-app, phone-offline (its own server at PORT+7),
  phone-jsc. Full regression on this branch: 37 of 37 passed in 3.2 min (JOBS=2, PORT=4500).

## For part 2 (H6, H7, H8, H9, H10, H12, P11, B7, P10, P3, P7, P8, P9)

- The `top-bar` slot is the place for anything that must stay visible at the top (B7/P10 progress could use it); it
  holds the Not saved line (B2) and the update / sign-in bar (H5), in that order, and the update bar hides while
  `PH_inGame()` (coach, live game, auto-play).
- H10 (keep the screen on) can reuse `PH_inGame()` in phone.js.
- H7 (Close and Back at the top of pop-ups): the sheets added here (`room`, `leave`) rely on the Close button vSheet
  adds; `.sheet .ph-list .btn` keeps list buttons narrow inside sheets.
- H9 (no zoom into fields): the new file inputs are hidden behind labels; no new text fields were added.
- B7/P10 (long sims): auto-play already stops on a refused save; a progress display should not hide the Not saved line.
- Screens changed in part 1 were checked at 390 × 844 (light and dark): Not saved line, room and leave sheets, leagues
  list with sizes and warning, Office backup box, Home backup card, import question and results, iPhone install tip
  (start and Home), moving-day box, update and sign-in bars, offline Home.


---------------------------------------------------------------------------------------------------------------------

# Part 2: everyday screens and long sims

Commits: `a17da77` H12, H9, P11, H7 · `821c90e` H6, P9 · `438ad75` H8, H10 · `b96665d` P7 · `141f35d` P3, P8 ·
`10401bf` B7, P10 (with P3's sim summary) · `58acbd5` B7 (save when hidden mid-sim, header follows).
New tests (end of `LIST`): `phone-screens` (H12, H9, P11, H7, H6, P9), `phone-play` (H8, H10, P7), `phone-sims`
(B7, P10, P3, P8).

## H12: the Playoffs tab during the regular season (a17da77)
- vLeague playoffs branch: the "top N teams qualify…" text was a single-quoted string, so `${opt("pot")}` printed as
  code. Now a template string. No other quoted string in app.js holds `${`.
- Phone: League › Playoffs before the playoffs reads "The top 8 teams in each conference qualify… From 2020-21 on,
  seeds seven to ten play in first…".

## H9: no zoom into fields, finger-size chips (a17da77, CSS only, phone.css)
- `input[type=text|search|number]`, untyped inputs, `select`, `textarea`: 16px (iPhone Safari zooms into anything
  smaller and stays zoomed). `.chip` and `.thb` (tappable column headers): min-height 44px (was 38 and 36). The League
  and Moves sub-tabs and coach-mode tactic chips are chips, so they grow too.
- Phone: Stats › Ratings › Find a player by name, and Moves › Trade's team picker: no zoom.

## P11: pop-ups slide up once (a17da77)
- The slide-up (`.sheet { animation: up .18s }`, only without Reduce Motion) replayed on every tap because render()
  redraws the sheet. vSheet adds class `still` when the sheet's key (`sheetKey(s)`: k + id or i) is the one drawn
  last time (`UI.shk`); phone.css `.sheet.still { animation: none }`. A new or different sheet still slides up.
- Phone: Roster › Team strategy, tap Shoot threes: the sheet stays still.

## H7: Close and Back at the top of every pop-up (a17da77)
- vSheet: a bar `.shbar` as the sheet's first child, `position: sticky; top: -16px` inside the scrolling sheet: Close
  on the right (in coach mode while the game runs it keeps today's "Sim to the end"), "‹ Back" on the left when this
  sheet was opened by a tap inside another sheet. The bottom Close stays (t17 clicks `.sheet > button[data-a=close]`).
  Bar buttons are `.shb`, not `.btn`, so tests that read `.sheet .btn` see what they saw before.
- History (screen state only, never saved): act() notes `UI.shFrom` (the sheet the tapped element was in). render()
  calls `sheetNav(ost)` before drawing: when UI.sheet changes to a sheet with a different key and the tap came from
  the previous sheet, the previous one goes on `UI.shStack` with its scroll (`{ s, y }`, at most 8); a sheet opened
  from the main screen, or closed (null), empties it. Not pushed: the Play sheet (a menu, so a watched or coached game
  has no Back to it) and modal sheets. act `shback` pops: `UI.shPop`/`UI.shPopY`, and render restores the scroll.
- New sheet option for feature files: `SHEETS[k].modal = true`: no bar, no bottom Close, the dark area does not close
  it (used by the long-sim sheet).
- Not built: the optional iPhone back swipe (it would need history entries, which the Claude version and the service
  worker's navigation handling make risky). Close at the top covers the need.
- Phone: Home › Last games › a game › tap a player › ‹ Back returns to the same box score at the same place.

## H6: the name column fits again (821c90e)
- `tags()` shows one style word (the first of styleOf); the player page keeps them all. phone.css:
  `td:first-child .sub { max-width: min(46vw, 330px); white-space: normal }` (the line under a name wraps within the
  name's width), and at 480px or narrower table cells have 5px side padding instead of 7. Roster tables (playerRows
  option `fit`, `tr.fit`) also let a long name or a name with its OUT tag wrap, so the browser gives the name column
  what the numbers leave (without it, an injured player's tag pushed Ast off the screen in about one league in five).
  The free-agent list does the same (review fix: with one line per name, a long name made the column 157px and pushed
  Ast off the screen in 2016 and 2024 leagues).
- Measured at 390px (2023-24 Lakers): name column 127px (was about 280 with two style words), and Ovr, Pot, Min, Pts,
  Reb and Ast all in view; free agents 114px with all six in view (1990, 1996, 2003, 2016, 2024 and 2026 leagues).
- Phone: Roster: all six number columns show next to the names without sliding.

## P9: your box score: tappable players and a Team row (821c90e)
- `boxTable(rows)` (app.js, before vSheet) draws both box scores (`box`, your games from G.log; `gbox`, League ›
  Scores from BX). Rows whose id (r[17]) is still a player open his page; a `tr.tot` Team row sums minutes, points,
  rebounds, assists, steals, blocks, FG, 3P, FT, OR, TO and PF, with "FG 47.9% · 3P 23.1% · FT 64.0% · 14 TO" in its
  second line. Rows from older saves (13 fields, no id) show plain, and the Team row leaves out what they lack.
- Your box score now says "Tap a player to open his page." like the Scores one.

## H8: set the lineup by tapping two players (438ad75)
- Roster (your team): "Change lineup" next to the "Coach sets the lineup" chip. ACTS.phswap (phone.js): turning it on
  does what the chip does when switched off (G.auto = false, G.order by overall) and sets the Lineup sort; rows get
  `data-a="phswap"` (playerRows option `swap`), the first tap marks a row (`tr.phsel`), the second swaps the two in
  G.order (built from sortRoster, so nobody else moves) and saves. Message: "X moves into the starting five; Y goes
  to the bench." or "X and Y swap places." Tap the same player again to let go. Done ends it; sorting by another
  column, another team's roster or the coach taking the lineup back also end it. No save change (G.order).
- Phone: Roster › Change lineup › tap a starter › tap a bench player.

## H10: keep the screen on during a game (438ad75)
- phone.js `PH_wake`: every second `PH_wakeSync()` asks `navigator.wakeLock.request("screen")` while a live game is
  playing (UI.live with a timer, not done) or a coached game is running (not paused, not done), and releases it
  otherwise. Released on hidden, asked again on visible (the browser drops it while hidden). Refused or missing (the
  Claude app's frame, older Safari): asks again at most every 30 s, no errors.
- A running coached game pauses when the page is hidden; coming back shows "Paused while you were away. Tap Resume to
  carry on." The live replay is not paused (it has no pause; the browser slows its timer in the background).
- Phone: Play › Watch your next game live: the screen does not dim. In coach mode, switch apps and come back: paused.

## P7: coach mode and Watch live show shooting and turnovers (b96665d)
- **Engine line changed (makeGame, builder 1's area, one line):** `snap()` rows now carry
  `[on, min, pts, reb, ast, pf, fgm, fga, 3pm, 3pa, ftm, fta, or, to]` (was the first six). Memory only: G.log box
  rows are unchanged.
- `liveTables(e, sides, foot)` (app.js, next to liveBox) draws both running boxes: a team line per side (FG and 3P
  made-tried with a percentage, FT, TO, OR) and each player's line with FG, 3P and TO. Snapshots with only six fields
  show the old columns. The note under the team line: "FG, 3P and FT are shots made and taken: 9-14 means 9 of 14. TO
  is turnovers, OR offensive rebounds." (review: was "made of tried").
- coachScore: when every play is on screen and the game sits at a period's end (`g.slice` 12, 24, 36, 48, then every
  5), the clock reads "Q1 / End of Q1", "Half / Halftime", "Q3 / End of Q3", "Q4 / End of Q4", "OT / End of OT".
- Phone: coach a game, Box tab: "they're 9 of 14 from three" is visible during the game.

## P3: injuries and the team rating on Home, and the sim summary (141f35d, 10401bf)
- Home (`homeTeamLines`): "Team rating 57: 14th of 30, 75 when everyone is healthy. 50 is an average team." and
  "Out: LeBron James, broken foot, about 36 more games; …" (up to three, names open the player page).
  `healthyRating(tid)`: the team's net with every injured player back (`{ ...p, inj: 0 }`), against today's league.
- Ratings: `rateOf(v, avg)`: x = 50 + 6 × (net − average) as before, kept from 20 to 80; below 20 it becomes
  20·e^((x−20)/20), above 80 100 − 20·e^((80−x)/20), then 1 to 99. Same order as before (monotonic), so the fantasy
  draft order and AI facts that read allRatings are unchanged except ties. Examples (net − average → rating): −20 → 1,
  −10 → 4, −6 → 15, 0 → 50, +4 → 74, +9 → 94, +20 → 99. `teamNets()` is shared by allRatings and healthyRating.
- Sim summary (`PH_simSummary`, phone.js): after any Play › days stretch, "9–17 over the last 26 games." (or "Regular
  season over. You finished 50–32.", the game's own last-day message, kept as `S.end`) plus each of his players hurt
  during the stretch and still out, once each: "LeBron James has a broken foot: out about 60 games." (two named, then
  "N more hurt"). After playoff days (`PH_poLine`, review fix): "First round: you lead the Hawks 3–1.", "First round:
  you beat the Hawks 4–1. Next: the Celtics in the conference semifinals.", "First round: the Hawks beat you 4–2. The
  playoffs go on." (was "Conference semifinals: CHI 0–0 ATL."). Free agency that ends in a new season: no message
  (the days' own "Day 29 of free agency…" is cleared, review fix).
- Phone: after Play a month, the message names who got hurt; Home's card says who is out.
- How long a message stays (verify fix, `toastMs` next to `toast()` in app.js): 1.2 s plus 0.3 s a word, 3.2 s at
  least and 10 s at most (the 22-word summary above stays 7.8 s). phone.css: the message lets taps through
  (`pointer-events: none`) and takes the width it needs up to the screen less 16 px a side (`width: max-content`:
  centred at `left: 50%` it wrapped at half the screen, the 22-word summary in six lines 195 px wide; now three lines,
  359 px).

## P8: the standings' playoff lines (141f35d)
- `poCut(n)` (app.js, next to the ratings) mirrors startPlayoffs: top = 6 with the play-in (8 teams a conference and
  play-in on, or by era from 2020-21, and 10+ teams), else opt("pot"); pi = 10 with the play-in. Standings: `tr.cut`
  (solid) under the last playoff place, `tr.picut` (dashed, phone.css) under 10th, and a key under both
  conferences. Home's place adds "· play-in" for 7th to 10th in the regular season.
- Phone: League › Standings in a 2023-24 league: solid under 6th, dashed under 10th.

## B7 and P10: long sims with progress, Stop and stops for big news (10401bf, 58acbd5)
- Route: act `go` sends `days`, `po` and `fa` to `simGo(k, v)` (app.js), which calls `PH_simStart` (phone.js), or
  without phone.js the old one-go functions.
- `PH_simStart`: same roster checks and messages as before. A week or less of days, one playoff day, or up to 7 free
  agency days that do not reach day 30 play at once ("quick"), still with the summary. Longer: sheet `lsim` (modal),
  then `PH_simStep` every 0 ms: `PH_simRun(S, 70)` plays whole days with the game's own `playDays(1, true)`,
  `playPlayoffs("day")` or `faAdvance(1)` until 70 ms have passed, then the sheet is painted in place
  (`PH_simPaint`: `#phsim`, and the header's record and day). The last free-agency day (startSeason, the heavy part)
  gets its own step after the sheet says "Last day of free agency… then the 2024-25 season starts… This takes a
  moment."
- Same results: per-day calls do exactly what the multi-day loop did (its body is per day; the end-of-stretch parts
  are startPlayoffs, which playDays(1) runs on the last day, and the save). Checked with a seeded Math.random: a month
  in steps and in one go give the same league (records, points, injuries, news). If a day does not move the league
  (a refusal), the stretch stops instead of spinning.
- Holds (app.js): `render()` returns at once while `UI.simHold` (only during a step's days; renders between steps are
  normal); `save()` returns true without saving while `SAVE.hold` and notes `SAVE.held`; the stretch saves once at the
  end (one `save` event), and also when the page is hidden or closed mid-stretch (`PH_simKeep`: always between days).
- No stray taps: the sheet is modal (no Close, the dark area does nothing); act() refuses every action but `phsim*`
  while `UI.longSim.run`; when the stretch ends, the sheet is painted once more and the next screen comes a task
  later (`setTimeout(fin, 0)`, with `run` still true), so taps made in the last moments hit the progress sheet. A
  stretch played at once (a week) does the same since the review: the next screen comes a task later, so a tap made
  while the page froze is refused instead of landing on the next screen.
- Stop: "Stop after this day" (`phsimstop`) ends after the day being played; message adds "Stopped.".
- P10 stops (regular-season stretches only, checked after each day, only when days remain): one of his five best
  players (overall) newly hurt for 10+ games; a new trade offer (one not on `G.offers` when the stretch began, kept in
  `S.offers`; review fix: comparing `G.offers[0]` stopped for an old offer moving up when the first ran out);
  `G.day === DEADLINE() − 1`
  with the deadline on. Sheet "Stopped for news": the news, the progress, "See his page" / "Review the offer" (opens
  that offer on the trade screen, as Home's Review button does; verify fix) / "Go to trades", "Keep playing (N more days)" (same stretch, same summary), "Done for now" (summary message).
- Timings here (headless Chrome, Linux): a whole regular season 0.2-0.8 s in one go and 0.55-0.67 s in steps (same
  within noise); the playtester measured about 3 s on a Mac in Safari, more on older phones.
- Auto-play (autoSeason), coach mode, watch, and every test hook still call playDays / playPlayoffs / faAdvance
  directly and synchronously.
- Tests: `phone-sims` (identical league with a seed, progress mid-way, taps ignored, one save, Stop, rest of season,
  a playoff round, all playoffs, a week of FA at once, finishing FA with the days shown then the development report,
  the injury / offer / deadline stops with Keep playing and Done for now, a bench injury in the message only,
  switching apps mid-stretch saves; since the review also: the first-round message, no leftover FA message, a player
  hurt twice named once, a tap during a week played at once refused, an offer running out does not stop it).
  `t11`, `t19`, `t22c` and `click` now wait in their tap helper until a long sim has finished (one added
  `waitForFunction`).
- Phone: Play › Play to the end of the regular season: the days count up with the record, Stop works; it stops by
  itself for a bad injury, an offer, or the day before the deadline.

## Part 2: changes in app.js outside my own code (for the merge)
- makeGame `snap()` (one line, P7; builder 1's engine): six more fields at the end of each row.
- act(): first line also sets `UI.shFrom` (H7); second line refuses actions during a long sim (B7); new action
  `shback`; `go` routes `days` / `po` / `fa` to `simGo`.
- render(): `if (UI.simHold) return;` first; `sheetKey`/`sheetNav` for the sheet key and history.
- No new slots or events in part 2. New sheet option `SHEETS[k].modal`. New UI fields (never saved): `shStack`,
  `shPrev`, `shFrom`, `shPop`, `shPopY`, `swap`, `longSim`, `simHold`. `SAVE.hold`, `SAVE.held`.
- In code I own: vSheet's chrome, boxTable, playerRows (`swap` option, one style word), vRoster's lineup row, vHome's
  card, the standings, liveTables, coachScore, coachPanel's box, liveBox, allRatings/rateOf/healthyRating/poCut.
- CSS that reaches other builders' screens: `.chip` and `.thb` 44px tall; table cells 5px side padding at ≤480px;
  `td:first-child .sub` wraps within 46vw; 16px fields.

## Part 2: for builder 1 (engine, auto-play)
- B4 (play-by-play guard): if `snap()` changes, keep the 14-field rows when events are recorded, or coach mode's Box
  falls back to the six old columns (it checks the row length).
- The long-sim runner relies on `playDays(1, true)`, `playPlayoffs("day")` and `faAdvance(1)` each playing exactly one
  day and doing their own end-of-stretch work (startPlayoffs, endSeason, startSeason). If B3 or B4 change those
  signatures, keep the one-day calls working (or tell the merger: PH_simRun in phone.js is the only caller).
- P4 (coach or watch the play-in): new `go` keys are fine; only `days:`, `po:` and `fa:` go through simGo.
- A refused save still stops auto-play (part 1). A long sim saves once at its end; a refusal there shows the red
  Not saved line as before.

## Part 2: not verified
- A real iPhone: the wake lock (Safari 16.4+ supports it; the Claude app's frame probably refuses, which is handled),
  the 16px no-zoom fix, the sticky pop-up bar, and how long a season takes there (only headless Chrome timings here).
- The optional iPhone back swipe was not built (see H7).
- The P10 stops can be tuned (five best players, 10 games): they come from the item and were not playtested.


---------------------------------------------------------------------------------------------------------------------

# Review (adversarial pass over all 22 items)

Every item's full entry in items.json (idea, evidence, skeptic check) was read again against the code, then tried:
leagues from 1990, 1996, 2003, 2016, 2024 and 2026 at 390 × 844, full seasons into the next one with long sims (Stop,
news stops, Keep playing), v20 and v21 saves in mid-season, the playoffs and free agency (every screen, box scores,
Change lineup, long sims into the next season), rapid taps during sims, and light and dark screenshots of the changed
screens (Home card, standings key, Playoffs tab, roster swap, free agents, box score Team row, player page with Back,
long-sim progress and news sheets, coach box and tactics, and the part 1 screens through the tests' SHOTS).

## Fixed in the review
- `16b0e4a` **B7, P10, P3:** finishing free agency left "Day 29 of free agency…" on screen over the new season; the
  playoff message read "Conference semifinals: CHI 0–0 ATL" and now says how his series went and who is next
  (`PH_poLine`); the last regular-season day keeps the game's own message (`S.end`), so what the engine adds there
  (builder 1's play-in "Next: the play-in, at Phoenix (44–38).") reaches the summary; a player hurt, healed and hurt
  again is named once; a week played at once now also defers the next screen one task with `run` still true, so a
  tap made while the page froze is refused instead of landing on the next screen (B7's "taps no longer pile up").
- `a180570` **H6:** the free-agent list kept one line per name, so in 2016 and 2024 leagues Ast was off screen
  (name column 157px). It wraps names like the roster (114px, all six number columns in view in every era tried).
  phone-screens now checks the free-agent list for Ovr to Ast too.
- `3941194` **H1:** a computer got a share menu instead of a download wherever the browser accepts files in
  navigator.share (Mac Safari, Windows). The item says a computer downloads; the share sheet is now for phones and
  tablets only (`touchFirst()`). phone-files: a desktop-sized page with sharing available downloads.
- `c808a90` **F1:** inside the Claude app, Office said a league "backs up to your Claude account" even at 900,000+
  characters, which cloudSave skips (the skeptic's one remaining point). It now says the league is too big for that
  copy and points to the backup file (size from the leagues index).
- `177155d` **B8:** the item lists "auto-play while switching leagues" among the runner's checks; added
  `tests/jsc/autoswitch.js` (see B8 above).
- `b2a7031` **P7:** plain words under the team line.
- `b6f7fcc` **P10:** an offer running out made an older offer the first on the list, which counted as a new offer and
  stopped the sim. New offers are now the ones not there when the stretch began.

## Verdicts
- Done and checked: B2, B6, H4, H2, H3, H5, H7 (back swipe left out, as the item allows: it is optional, iPhone Home
  Screen apps have no back swipe, and history entries would fight the service worker's navigation handling), H8, H9,
  H10, H12, P11, P8, P9.
- Fixed in the review: H1, F1, H6, B7, P10, P3, P7, B8.
- Still not verifiable here (no iPhone): the wake lock in Safari and inside the Claude app, the 16px no-zoom fix, the
  sticky pop-up bar, safe areas and Home Screen mode, the share sheet, and real timings.

## Flaky tests seen (not this area's code)
- `t19` line 17 takes the best player to re-sign with `[0].n`; when his team has nobody to re-sign it throws (failed
  once in the baseline run, passed on retry; 6 of 6 passed alone).
- `t31` "release and sign events" signs the cheapest free agent through act("sign"), which returns quietly when
  `canSignAt` says no; random state. No long sim runs in that step.

## For the merge (review additions)
- No new slot or emit calls in the review. app.js lines changed in the review, all in this area's code: `giveFile`
  and the new `touchFirst` (saving), vMore's "Your league" line (saving; now on Office › Leagues), the free-agent `playerRows` call (`fit:
  true`, H6), liveTables' note (P7).
- **Builder 1, P4:** the long-sim summary now takes playDays' own last-day message, so "Next: the play-in, …" shows
  after Play to the end of the regular season. P4's Home buttons (`go` `po:day`) go through simGo and play at once.
  During the play-in (round 0, no series) `PH_poLine` says nothing unless his season is over.
- **Builder 1, B3:** `tests/jsc/autoswitch.js` starts asserting once `UI.autoN.id` exists. (Done at integration, item 16: it now fails without `UI.autoN.id`, if the other league moved, or if auto-play still runs.)
- **Builder 3, F4:** `PV` blends `R[t.tid] / 100` with the record; ratings above 80 or below 20 now bend (P3), so a
  very strong or weak team's blended value moves slightly. Orders by rating alone are unchanged.
- **Builder 4:** its `emit("render")` (in render(), before the screen is drawn) must stay after this branch's first
  line `if (UI.simHold) return;`. Its hook opens Season in review only when no sheet is up; the progress sheet is up
  between steps, so the review opens after the stretch, as intended.
- Shared tests: `tests/phone-files.mjs` gained a desktop page; `tests/phone-sims.mjs` and `tests/phone-screens.mjs`
  more checks; `tests/jsc/run.sh` runs autoswitch. LIST in run-all is unchanged by the review.

