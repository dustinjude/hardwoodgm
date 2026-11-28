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

## H1, F1, H4: league files and backups (one design)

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
