// Phone, saving and everyday screens (builder 2). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS.
"use strict";
/* The saving itself (save(), league files, backups, the KEEP store) lives in app.js, section "saving"; this file draws
   what the player sees about it and handles its buttons. Private names start with PH_. */

const PH_time = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/* ---------- not saved (B2) ----------
   save() counts refused saves in SAVE (app.js). While any are outstanding a red line sits in the sticky header, with
   the two ways out: save the league to a file now, or make room and save again. */
addSlot("top-bar", () => {
	if (!SAVE.fail || !G) return "";
	return `<div class="ph-bar" role="alert"><p><b>Not saved</b> since ${PH_time(SAVE.since)}. This browser is not keeping your moves${SAVE.auto ? ", so auto-play stopped" : ""}.</p><div class="row"><button class="btn" data-a="export">Back up now</button><button class="btn alt" data-a="phroom">Fix it</button></div></div>`;
});
// What to do when saving fails: back up, make room by deleting another league, save again.
SHEETS.room = () => {
	const others = leagues().filter((l) => l.id !== G.id), when = SAVE.since ? PH_time(SAVE.since) : "";
	return `<h2 class="d">${SAVE.fail ? "Not saved" : "Saved"}</h2>
	${SAVE.fail ? `<p>This browser refused to save your league${when ? ` (first at ${when})` : ""}. What you did since then is only on this screen: if the game closes now, it is lost. The usual reason is that the browser's storage for the game is full.</p>
	<ol class="ph-steps"><li><b>Back up now</b> saves this league, as it is now, to a file you keep.</li><li>Make room: delete a league you no longer play below. Back it up first if you may want it again.</li><li>Tap <b>Try saving again</b>.</li></ol>
	<button class="btn go" data-a="export">Back up now</button>` : `<p>Your league is saved in this browser again.</p>`}
	${roomLine(true)}
	${others.length ? `<div class="list ph-list">${others.map((l) => `<div><span><b>${esc(l.name)}</b><span class="sub">${seasonName(l.season)} · ${mb(leagueBytes(l))}</span></span><button class="btn alt" style="flex:none" data-a="phdel" data-id="${esc(l.id)}">${UI.phDel === l.id ? "Tap again to delete" : "Delete"}</button></div>`).join("")}</div>` : `<p class="note">This is your only league, so there is no other league to delete. In a private Safari window nothing can be kept: back up, then open the game in a normal tab or from the Home Screen and import the file there.</p>`}
	${SAVE.fail ? `<button class="btn" data-a="phretry">Try saving again</button>` : ""}`;
};
// Leaving a league that is not saved (for the leagues list, another league or a new one) asks first.
SHEETS.leave = (s) => `<h2 class="d">This league is not saved</h2><p>If you leave it now, everything since ${SAVE.since ? PH_time(SAVE.since) : "the last save"} is lost. Back it up to a file first, or make room so it can be saved.</p>
	<button class="btn go" data-a="export">Back up now</button><button class="btn alt" data-a="phroom">Make room</button>
	<button class="btn alt" data-a="${esc(s.a)}" ${s.id != null ? `data-id="${esc(s.id)}"` : ""} data-force="1">Leave without saving</button>`;
ACTS.phroom = () => { UI.phDel = null; UI.sheet = { k: "room" }; };
ACTS.phretry = () => { if (save(true)) UI.sheet = null; else toast("Still not saved. Delete another league, or back this one up."); };
ACTS.phdel = (d) => {
	if (UI.phDel !== d.id) { UI.phDel = d.id; return; }
	UI.phDel = null; deleteLeague(d.id);
	if (SAVE.fail && save(true)) UI.sheet = null; // room made: save straight away
};
// A league that was just opened starts with a clean slate.
on("load", () => { SAVE.fail = 0; SAVE.auto = false; });
// For the tests.
Object.assign(window.HG, { SAVE, ROOM, roomUsed, leagueBytes, deleteLeague, backupOf, setBackup });
