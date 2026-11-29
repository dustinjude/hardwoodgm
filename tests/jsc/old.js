// Saves from an older version. With make=1 (and game=old/v21) it plays a few weeks in that version and prints the save
// as one line "SAVE {…}". Without it, it loads that save (file=…) into this version, which must migrate it, draw every
// screen, give it a lasting id, play on and save.
JSC_loadGame();
if (JSC_OPT.make) {
	localStorage.clear(); newGame(2003, 5); playDays(30); save(true);
	JSC_print("SAVE " + JSON.stringify(G));
} else {
	var JSC_g = JSON.parse(JSC_read(JSC_OPT.file));
	localStorage.setItem("hardwoodgm1", JSON.stringify(JSC_g)); localStorage.setItem("hardwoodgm:cur", "1");
	G = load(); loaded();
	if (!G) JSC_fail("the older save did not load");
	else {
		JSC_print("loaded " + G.teams[G.userTid].region + " " + G.teams[G.userTid].name + ", " + seasonName(G.season) + " day " + (G.day + 1) + (G.uid ? ", lasting id " + G.uid : ", no lasting id"));
		if (!G.uid) JSC_fail("the older save got no lasting id");
		JSC_drawAll("older save");
		playDays(10, true); if (!save(true)) JSC_fail("could not save the migrated league");
		var JSC_back = JSON.parse(localStorage.getItem("hardwoodgm1"));
		if (JSC_back.uid !== G.uid || JSC_back.day !== G.day) JSC_fail("the saved league does not match");
	}
}
JSC_done();
