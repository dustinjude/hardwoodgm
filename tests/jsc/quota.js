// A browser that runs out of room: localStorage gets the new league's size plus 60k characters, then auto-play runs
// three seasons. Expected: refused saves are counted (SAVE.fail), auto-play stops at the first one, the leagues list
// still shows the season that is really stored, and the first save after room is made clears it.
JSC_loadGame();
UI.season = 2016; newGame(2016, 0); loaded(); save(true);
localStorage.cap = localStorage.used() + 60000;
autoPlay(3); JSC_drain();
var JSC_idx = JSON.parse(localStorage.getItem("hardwoodgm:index") || "[]")[0] || {}, JSC_st = JSON.parse(localStorage.getItem(keyOf(G.id)) || "{}");
JSC_print("refused saves " + localStorage.refused + "; on screen " + seasonName(G.season) + " " + G.phase + "; stored " + seasonName(JSC_st.season) + " " + JSC_st.phase + "; leagues list " + seasonName(JSC_idx.season) + "; auto-play " + (UI.autoN ? "still running" : "stopped"));
if (!localStorage.refused) JSC_fail("no save was refused");
if (!SAVE.fail) JSC_fail("the refused saves were not noted (SAVE.fail)");
if (UI.autoN) JSC_fail("auto-play did not stop");
if (G.season > 2017) JSC_fail("auto-play went on to " + G.season);
if (JSC_idx.season !== JSC_st.season) JSC_fail("the leagues list says " + JSC_idx.season + " but the stored league is " + JSC_st.season);
localStorage.cap = Infinity; save(true); JSC_drain();
var JSC_idx2 = JSON.parse(localStorage.getItem("hardwoodgm:index"))[0];
if (SAVE.fail || JSC_idx2.season !== G.season) JSC_fail("saving did not recover once there was room");
JSC_done();
