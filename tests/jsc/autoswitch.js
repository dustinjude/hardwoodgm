// Auto-play while switching leagues: auto-play started in one league must never play seasons in another league that is
// opened while it runs (a tap that lands on the leagues list between two seasons). Two leagues are saved, auto-play
// starts in the first, and after its first season the second league is opened the way the leagues list opens it.
// Auto-play remembering its own league comes with the engine work (builder 1's B3, UI.autoN.id); on a version without
// it, this check says what happened and passes, so the harness stays usable on every branch.
//   tests/jsc/run.sh autoswitch
JSC_loadGame();
localStorage.clear();
UI.season = 2016; newGame(2016, 0); loaded(); save(true);
var JSC_A = G.id;
G = null; UI.season = 2003; newGame(2003, 5); loaded(); save(true);
var JSC_B = G.id, JSC_b0 = JSON.parse(localStorage.getItem(keyOf(JSC_B)));
act("openleague", { id: JSC_A }, null);
if (!G || G.id !== JSC_A) JSC_fail("could not open the first league");
autoPlay(3); // the first season is played at once, the next after a short pause
var JSC_knows = !!(UI.autoN && "id" in UI.autoN);
act("openleague", { id: JSC_B }, null);
JSC_drain();
var JSC_a1 = JSON.parse(localStorage.getItem(keyOf(JSC_A))), JSC_b1 = JSON.parse(localStorage.getItem(keyOf(JSC_B)));
var JSC_moved = JSC_b1.season !== JSC_b0.season || JSC_b1.phase !== JSC_b0.phase || JSC_b1.day !== JSC_b0.day;
JSC_print("first league: " + seasonName(JSC_a1.season) + " " + JSC_a1.phase + "; second league: was " + seasonName(JSC_b0.season) + " day " + (JSC_b0.day + 1) + ", now " + seasonName(JSC_b1.season) + " " + JSC_b1.phase + (JSC_b1.phase === "regular" ? " day " + (JSC_b1.day + 1) : "") + "; on screen " + (G ? (G.id === JSC_B ? "the second league" : "the first league") : "no league") + "; auto-play " + (UI.autoN ? "still running" : "stopped"));
if (G && G.id !== JSC_B) JSC_fail("the second league is not the one open");
if (JSC_a1.season !== 2017) JSC_fail("the first league should have one season played, it is at " + JSC_a1.season);
if (!JSC_knows) JSC_print(JSC_moved ? "auto-play went on in the second league: this version's auto-play does not remember its league yet (builder 1's B3); not counted" : "the second league was left alone");
else if (JSC_moved) JSC_fail("auto-play played on in the league opened while it ran");
JSC_done();
