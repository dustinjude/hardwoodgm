# Claude story features (builder 5: items C3, C1, C5, C6, C8, C7, C9)

To be folded into NOTES.md as a stage entry. Everything lives in `ai-stories.js` / `ai-stories.css` and new kind files in
`netlify/functions/claude/kinds/`. No change to the save shape: every kept piece is in KEEP (IndexedDB database
`hardwoodgm-keep`), so no `migrate()` step or MIGRATIONS entry was needed, and old saves load as before.

Rules kept throughout: Claude only writes; the game decides every result, rank, tier, grade, odds figure and pick
before Claude is asked, and the screen shows the game's own numbers next to Claude's words. Claude is asked only on a
tap and gets only that feature's facts. Prompts keep `NO_REAL` and `PLAIN` and say what the game decided.

## Shared pieces (ai-stories.js, section "shared")

- `ST` – memory: `cache` (KEEP values read for this league, `"<id>|<kind>|<key>"` → value or null), `scrap` (the
  scrapbook map), `unknown` (names the game didn't know, see below), `odds`, `ed`.
- `stKept(kind, key)` – a KEEP value for the current league: `undefined` while it is read (the screen re-renders once
  it arrives, through `stRender()`), `null` when there is none. `stPut` / `stDel` write through the cache. The cache
  is cleared on `load`, `leagueDelete`, a new league (`seasonStart` with first) and a fantasy draft start.
- `stRender()` – one full render on the next tick, keeping scroll and anything half typed in the assistant GM box;
  skipped while a live or coached game sheet is open.
- `stFit(kind, facts, trims)` – trims the facts until `JSON.stringify({kind, facts})` is at most 15 000 characters
  (the function refuses bodies over 16 000), or returns null.
- `stParse(text)`, `stFolded(text, link, more)` – a reply as headline + sections (short lines without an end stop are
  headings); the first section open and the rest folded (`<details class="st-fold">`), or (`more`) the first
  paragraph and then "Read more".
- `stLinker(key, extraNames)` – returns a function that escapes one line of a reply and links names the game knows:
  players still in the league open their page (`data-a="player"`), teams open their roster (`stteam`, which closes
  the sheet). Capitalised two- or three-word names it doesn't know (not players, Hall of Famers, teams, regions or the
  names in the facts) are logged once per reply in `ST.unknown` and with `console.info` (not an error); the tests
  check that log. A stop list keeps headings and basketball words out of it.
- `stWatch(key, done)` – polls a reply every 500 ms (up to two minutes) and calls `done(r)` once it finished.
- `window.STORIES` – test hooks.

## C3 Scrapbook

- **What**: a **Keep** button (44 px tall, with "Saves it to your scrapbook on this phone.") under every finished
  Claude reply, through the `ai-actions` slot, for every kind including other features'. After Keep the box says
  "Kept in your scrapbook (League › History)." with **Undo**.
- **Stored**: KEEP kind `scrap`, key = the reply key. Value `{ v: 1, key, kind, s (season), title, about, text, data,
  head, by, kept (ms) }`. The season comes from the key for kinds that carry it (`ST_SEASONED`), otherwise `G.season`.
  The title is the headline for headline kinds, else a label per kind (`ST_INFO`: "Scouting report: <name>", "His
  agent on <name>", "Their GM: <team>", "You asked: <question>"). `about`: a recap keeps its final score line
  ("HOU 100, ORL 101 · away · Day 12"), because box scores are pruned when the next season starts. A reply drawn from
  data (a structured kind) keeps `data` and the text of its box (`stDomText`). Kinds can draw a kept piece their own
  way through `ST_SHOW[kind](piece)`; otherwise `aiText`.
- **Where**: League › History, after the built-in sections (slot `league-bottom` with tab `history`): "Scrapbook N
  pieces", grouped by season (newest open, older folded), each row opens a sheet (`SHEETS.stscrap`) with the piece,
  its score line, "Kept on <date>, on this phone only." and **Remove from scrapbook** (asks for a second tap).
- Kinds can opt out of Keep and show their own line instead via `ST_AUTO[kind]` (the yearbook does: it is kept on its
  own).
- Deleting a league drops its pieces (KEEP.dropLeague, already called by `delleague`).
- **Export**: the pieces are in KEEP, which builder 2's export/backup work is to include; until then the screen says
  "on this phone".
- **Test**: `tests/stories-scrap.mjs` (in run-all): Keep on a recap (text, title, score line, finger size), Undo, Keep
  on the newsletter and on a stand-in kind drawn from data, the History list (count, no sideways scroll), the sheet,
  a reload (back from IndexedDB), Remove with two taps, a deleted league dropping its pieces.
- **On the phone**: play a few days, open a box score from Home › Last games, tap Write a game recap, then Keep. Go to
  League › History: the Scrapbook section at the bottom lists it; tap it to read it again.
