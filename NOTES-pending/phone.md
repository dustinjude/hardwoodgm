# Phone, saving and everyday screens (builder 2)

To be folded into NOTES.md as stage entries. Part 1 (this file so far): B2, B6, H1, F1, H4, H3, H2, H5, B8. Part 2 (H6,
H7, H8, H9, H10, H12, P11, B7, P10, P3, P7, P8, P9) is built afterwards in the same worktree (`/home/user/wt/phone`,
branch `build/phone`); see "For part 2" at the end.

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
- `exportLeague(all)` → `save()`, then `giveFile(leagueFile(all))` inside the tap. Order of ways out in `giveFile`:
  Claude app (`window.claude.use("downloads")`, as before) → `navigator.share({ files: [File] })` when
  `navigator.canShare({ files })` says yes (iPhone share sheet: Save to Files, AirDrop) → `<a download>` with a blob URL.
  Share results: done → backup recorded, "Backup file saved."; `AbortError` → "No file was saved.", nothing recorded;
  `NotAllowedError` (the tap no longer counts) → `UI.file` ready, a "Save the file" button (`filego`) asks for one
  more tap; anything else → download. Download → "Backup file downloaded. It is in the Files app, under Downloads"
  (the last part on iPhone/iPad only).
- KEEP is read from IndexedDB asynchronously, but the share sheet must open within the tap. So `KEEP.all(id)` reads a
  whole league into memory (`KEEP.ready` holds the ids read): on every `load`, and for every league once a visit
  (`warmKeep()`, from the Office box and All leagues). If a league is not read yet, the tap shows "Getting the file
  ready…" and then the Save the file button.
- KEEP additions: `KEEP.range(pre)` (keys and values in one transaction; `list` uses it now, so keys and values can no
  longer come from two different moments), `KEEP.all(id)`, `KEEP.now(id)` (sync, `[kind|key, value]` pairs),
  `KEEP.restore(id, pairs)`, `KEEP.gone` (keys deleted in this visit are not read back from an older transaction).
- New event **`backup`** `(ids, how)`: how = "share" | "dl" | "claude".
- Backup note per league in its own key `hardwoodgm:backup:<id>` = `{ t, s, ph, d, imp, skip }` (`backupOf`,
  `setBackup`; not in the index, which save() rewrites). An imported league gets one (`imp: 1`): the file is a backup.

### On screen
- Office › Your league: "Last backup: Oct 29, before the 2004–05 season." / "…, 2015–16, day 13." / "…, 2004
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
Office › Your league › Back up now: the share sheet opens; Save to Files. Then All leagues › Import a league file, pick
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
Open the site in Safari: the tip on Home shows the steps. Back up (Office › Your league), Share › Add to Home Screen,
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
  - Each check ends with `ERRORS []` like the browser tests; run.sh ends "all passed" (exit 0) or "N failed".
- `prelude.js` (all names `JSC_`): options after `--` as name=value (`root`, `game` e.g. old/v21, `seed` for a fixed
  Math.random, `quota`, `n`, `start`); timers on a pretend clock (`JSC_drain`); localStorage with a size limit that
  throws QuotaExceededError (default 2,621,440 characters, about 5 MB); a page with only `#app`; no IndexedDB (the
  game's memory fallback); fetch never answers (data.json is read from disk); `console.error` (every feature failure)
  is an error. It keeps the shell's `load` as `JSC_loadFile` because app.js defines its own `load()`.
  `JSC_drawAll(where)` draws every tab, league and moves sub-tab, a player page, the play sheet and the last box score.
- Checks: `seasons.js` (plays n seasons the auto-play way, draws everything in every phase, prints home games per
  team and the save size per season), `quota.js` (storage full: refused saves counted, auto-play stops, the leagues list
  matches what is stored, recovery), `old.js` (makes a save with old/v20 or old/v21, loads it here: migrates, gets a
  lasting id, draws, plays, saves).
- Measured here (Node fallback, 2016 start): home games per team 29 to 53 in both seasons (uneven: builder 1's B1),
  save 312k then 353k characters; storage full: 5 refused saves, auto-play stopped after one season, list and stored
  league both 2015–16.
- `tests/phone-jsc.mjs` runs `run.sh` inside `run-all` so the harness cannot rot.
- **Not verified:** jsc itself (there is no Mac here). Written for its documented shell functions (`load`, `readFile`,
  `print`, `arguments` after `--`, `globalThis`); the review that proposed B8 ran app.js in that jsc with similar stubs.
  If `arguments` is missing in some jsc build, run.sh still works with the defaults except `root`, which then falls back
  to "." (run.sh already changes to the project folder).
- Limits: no layout, no taps, no IndexedDB, no service worker: the Puppeteer tests stay the real check.

## Extension points and shared files changed (for the merge)

- app.js, outside the saving section: `render()` header gets `${slot("top-bar")}` (new slot, no arguments: a full-width
  line inside the sticky header; `.top` wraps in phone.css). `vMore` "Your league": the Export button is replaced by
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
