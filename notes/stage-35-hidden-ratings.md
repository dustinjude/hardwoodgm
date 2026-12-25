# Stage 35: hide the ratings

A choice when a new league starts (step "Player ratings"). In such a league no screen shows a rating: players are judged by their stats and by what four scouts say, in words. Ordinary and older leagues are untouched (seeded seasons give identical saves before and after).

## Save

`G.hr = { seed, n: [4 names], who: [players, prospects], acc: [[season, players, [right x4, all four]]], dr: [[draft year, [5 x [id, name]] x4]] }`. Missing means the ratings show. `who` 0 is all four, 1 to 4 one scout. Set only by `newGame(…, { hide: true })`; deleted for good by Office › Settings › Show the ratings (two taps). A `MIGRATIONS` step repairs or drops a broken one. Saves always hold the true ratings (`gText`).

## Three views of a player (app.js, "hidden ratings")

- `ovrT/potT/skT`: the truth. Games, lineups, awards, development.
- `ovrM/potM`: the league's opinion. Every price, trade value, computer signing and pick.
- `ovrU/potU`: your people. Your coaches for your own players (error sd 1), the chosen scout or all four for the rest.

`opin(p)` makes the opinions from the truth and errors seeded by `G.hr.seed` (no Math.random, nothing stored); knobs in `HRK`. They tighten with minutes. Errors in October: league sd about 2.8, all four scouts 2.1. The best scout is right (same level) for about 82% of players, the four together 74%, the worst 48% (30 seeds, 2016). Rookies count as prospects until their first season starts.

`look(view, fn)` runs `fn` with every player's numbers replaced by a view and puts them back. `render()`, the table kit and Claude facts run inside `look("u")`, so a number a screen forgets is an opinion, never the truth. Events and sims run on the truth. **New code**: a price uses `ovrM`; a new place that draws outside `render()` wraps itself in `look("u", …)`.

## Words

`LVW`: 92 Superstar, 86 Star, 80 Good starter, 73 Starter, 66 Bench, 60 Deep bench, below Fringe (Not ready at 23 or younger). "could be …" for 25 and younger, from potential minus 4. Helpers: `say`, `say2`, `sayCell`, `ovrTag` (list rows), `ovrIn`, `ovrIn2` (lines of text), `hrCol()` (the table column), `hrMarW` (point margin instead of the team rating), `hrDv` (a summer's change, your own players only).

## Screens

- `scouts.js`: `SC_player` (a player's Scouts part), Players › Scouts (whose word to use, their record, their draft lists), the Settings switch.
- Off: Player ratings page, rating columns, charts, commissioner edits of overall and potential, "Why did he change?".
- `ARCH` hides stored ratings while `hid()` (read as not kept). The archive itself keeps them, so they return when the ratings are shown.
- A real prospect's real draft slot shows only after he is drafted.
- Free agents show last season's numbers until they have played ten games.

## Claude

`facts.hid = true`; the numbers sent are your scouts' estimates and `claude.mjs` adds a rule to every prompt: never write them, use words.

## Left as is

- The award races follow what players really do, so their order is a small true hint.
- Famous names are recognisable in real draft classes; an invented league avoids that.
- "Coach sets the lineup" uses the truth: your coaches know their own players.

## Tests

`tests/hide-ratings.mjs`: the start choice; every page, pop-up and player part in six phases has no rating word; all true ratings moved by 9 with the opinions held still changes no page and no Claude facts; the scouts' record; saves; the switch; an ordinary league.
