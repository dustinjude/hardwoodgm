// Plays seasons with auto-play's own decisions and reports what the browser tests cannot see quickly: the save's size
// each season, home and away games per team, and every screen and main pop-up drawn in every phase without an error.
//   tests/jsc/run.sh seasons n=3 start=1990 seed=42
JSC_loadGame();
var N = +(JSC_OPT.n || 2), START = +(JSC_OPT.start || 2016);
UI.season = START; newGame(START, 0, JSC_OPT.hide ? { hide: true } : undefined); loaded(); // hide=1: a league with hidden ratings
function JSC_sum(s) { s = s.replace(/"uid":"[^"]*"/, ""); var h = 5381; for (var i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(16); } // of the save: the same seed on two versions gives the same league
// Home games per team (fewest, most), and the teams whose home and road games differ by more than one: every team
// gets as many home games as road games (one more of either with an odd number of games), whatever the setting.
function JSC_homeAway() {
	var h = {}, a = {}; G.sched.forEach(function (day) { day.forEach(function (g) { h[g[0]] = (h[g[0]] || 0) + 1; a[g[1]] = (a[g[1]] || 0) + 1; }); });
	var hs = G.teams.map(function (t) { return h[t.tid] || 0; });
	var off = G.teams.filter(function (t) { return Math.abs((h[t.tid] || 0) - (a[t.tid] || 0)) > 1; }).map(function (t) { return t.ab + " " + (h[t.tid] || 0) + "-" + (a[t.tid] || 0); });
	return [Math.min.apply(null, hs), Math.max.apply(null, hs), off];
}
JSC_drawAll(seasonName(G.season) + " regular season");
for (var JSC_i = 0; JSC_i < N; JSC_i++) {
	var JSC_s = G.season, JSC_ha = JSC_homeAway(), JSC_t0 = Date.now();
	fillRosters(true); playDays(999, true); JSC_drawAll(seasonName(JSC_s) + " " + G.phase);
	if (G.phase === "playoffs") { playPlayoffs("all"); if (G.fired) { JSC_print("fired after " + seasonName(JSC_s) + "; stopping"); break; } JSC_drawAll(JSC_s + " " + G.phase); }
	if (G.phase === "draft") { simDraft(false); JSC_drawAll(JSC_s + " " + G.phase); }
	if (G.phase === "resign") { finishResign(); JSC_drawAll(JSC_s + " " + G.phase); }
	if (G.phase === "fa") { fillRosters(true); for (var JSC_d = G.faDay || 0; JSC_d < FA_DAYS; JSC_d++) aiFreeAgencyDay(); startSeason(); }
	JSC_drain();
	var JSC_stored = localStorage.getItem(keyOf(G.id)) || "";
	JSC_print(seasonName(JSC_s) + ": save " + JSC_sum(JSC_stored) + ", home games per team " + JSC_ha[0] + " to " + JSC_ha[1] + (JSC_ha[2].length ? " (uneven)" : "") + "; save " + Math.round(JSC_stored.length / 1000) + "k characters; " + ((Date.now() - JSC_t0) / 1000).toFixed(1) + " s");
	if (JSC_ha[2].length) JSC_fail(seasonName(JSC_s) + ": home and road games differ by more than one for " + JSC_ha[2].length + " teams (" + JSC_ha[2].slice(0, 4).join(", ") + ")");
	if (G.season !== JSC_s + 1) JSC_fail("the season did not advance from " + JSC_s);
	if (!JSC_stored) JSC_fail("nothing stored after " + JSC_s);
	JSC_drawAll(seasonName(G.season) + " regular season");
}
JSC_done();
