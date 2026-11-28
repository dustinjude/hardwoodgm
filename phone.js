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
/* ---------- backups (H1, F1, H4) ----------
   The files themselves are made in app.js (exportLeague, giveFile, importFiles). Here: the Home card at the start of
   each season, the import results on the leagues list, and the lasting league id that tells a copy from a new league. */
// Saves from before lasting ids get one (save() adds one to new leagues). A new id on every load until the league is
// saved once is harmless: only a saved league can be exported.
MIGRATIONS.push((g) => { if (!g.uid) g.uid = newUid(); });
// Read the open league's kept pieces into memory, so Back up now can hand the file over within the tap.
on("load", (g) => { KEEP.all(g.id); UI.imp = null; UI.file = null; });
// The season's backup reminder: from the second season on, until this season has a backup or he says not now.
function PH_backupDue() {
	if (!G || G.phase !== "regular" || G.season <= G.start) return null;
	const b = backupOf(G.id) || {}, from = b.t ? b.s + (b.ph === "draft" || b.ph === "resign" || b.ph === "fa" ? 1 : 0) : 0; // an offseason backup covers the next season's start
	return b.skip === G.season || from >= G.season ? null : b;
}
addSlot("home-top", () => {
	const b = PH_backupDue(); if (!b) return "";
	const ago = b.t ? G.season - b.s : 0;
	return `<div class="ph-card"><p><b>New season: save a backup of this league</b></p><p class="note">${b.t ? `Last backup: ${ago <= 1 ? "last season" : ago + " seasons ago"}.` : "This league has no backup yet."} A backup file in Files or iCloud Drive keeps the league safe if this phone ever clears the game's storage.</p>${fileBox()}<div class="row"><button class="btn go" data-a="export">Save a backup file</button><button class="btn alt" data-a="phbkskip">Not now</button></div></div>`;
});
ACTS.phbkskip = () => { setBackup(G.id, { skip: G.season }); };
// What an import brought in, on the leagues list; a league that is already here waits for an answer.
addSlot("start-top", () => {
	const r = UI.imp; if (!r) return "";
	return `<section class="ph-imp" aria-live="polite"><h2 class="d">Import</h2>
	${r.done.length ? `<div class="list ph-list">${r.done.map((a) => `<div><span>Imported <b>${esc(a.name)}</b>, ${esc(a.where)}</span><button class="btn go" style="flex:none" data-a="openleague" data-id="${esc(a.id)}">Play</button></div>`).join("")}</div>` : ""}
	${r.ask.map((x, i) => `<div class="ph-card"><p><b>${esc(x.name)}</b>, ${esc(x.where)}, is already here (saved at ${seasonName(x.twin.season)}). Add it as a second league?</p><div class="ph-btns"><button class="btn go" data-a="phimp" data-k="copy" data-i="${i}">Add a second copy</button><button class="btn alt" data-a="phimp" data-k="replace" data-i="${i}">${r.confirm === i ? "Tap again: replace the one here" : "Replace the one here with the file"}</button><button class="btn alt" data-a="phimp" data-k="skip" data-i="${i}">Skip this one</button></div></div>`).join("")}
	${r.bad.length ? `<p class="bad">Not a Hardwood GM league file: ${r.bad.map(esc).join(", ")}.</p>` : ""}
	${r.full.length ? `<p class="bad">No room in this browser for ${r.full.map(esc).join(", ")}. Delete a league you no longer play, then import again.</p>` : ""}
	${!r.ask.length && !r.done.length && !r.bad.length && !r.full.length ? '<p class="note">Nothing was imported.</p>' : ""}</section>`;
});
ACTS.phimp = (d) => {
	const r = UI.imp, i = +d.i, x = r && r.ask[i]; if (!x) return;
	if (d.k === "replace" && r.confirm !== i) { r.confirm = i; return; }
	r.confirm = null; r.ask.splice(i, 1); if (d.k === "skip") return;
	const a = addLeague(x.g, x.keep, d.k === "replace" ? x.twin.id : null, d.k === "copy");
	if (a) r.done.push(a); else r.full.push(x.name);
};

/* ---------- Home Screen app (H2) and moving day (H3) ---------- */
const PH_ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const PH_standalone = () => !!(navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches));
// One-time tips remember they were dismissed in their own small keys, outside every save.
function PH_flag(k, v) { try { if (v === undefined) return localStorage.getItem("hardwoodgm:tip:" + k); localStorage.setItem("hardwoodgm:tip:" + k, v); } catch (e) { /* private window: the tip shows again */ } return null; }
// Safari can clear a website's storage after about a week without a visit; Home Screen apps are exempt. Shown on an
// iPhone or iPad in a Safari tab until dismissed. first: on the start screen, before any league exists.
function PH_installTip(first) {
	if (window.claude || !PH_ios() || PH_standalone() || PH_flag("install")) return "";
	return `<div class="ph-card ph-tip"><p><b>Keep your leagues safe: put the game on your Home Screen</b></p><p class="note">iPhone can clear a website's saved games after about a week without a visit, but not a Home Screen app's.</p>
	<ol class="ph-steps"><li>Tap <b>Share</b> at the bottom of Safari (on newer iPhones it is in the <b>•••</b> menu).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>${first ? "<li>Open the game from its new icon and start or import your leagues there.</li>" : `<li>Back up your ${leagues().length > 1 ? "leagues here first (Office › Your league › Back up all leagues in one file)" : "league here first (Office › Your league › Back up now)"}, then open the game from its new icon and import the file.</li>`}</ol>
	<p class="note">The Home Screen app keeps its own saved games, apart from Safari's: a league in one does not show up in the other.</p><button class="btn alt" data-a="phtip" data-k="install">Got it</button></div>`;
}
// First visit to the website with no leagues: how to bring leagues over from the Claude version.
function PH_moveBox() {
	if (window.claude || UI.newLeague || leagues().length || PH_flag("move")) return "";
	return `<section class="ph-move"><h2 class="d">Moving from the Claude version?</h2><p>Bring your leagues over in three steps.</p>
	<ol class="ph-steps"><li>In the Claude app, open Hardwood GM and your league, then go to <b>Office › Your league › Export this league to a file</b>.</li><li>Save the file to <b>Files</b> (iCloud Drive is fine). Do the same for each league you want.</li><li>Here, tap <b>Import league files</b> and pick the files. The game says which league arrived and where it stands.</li></ol>
	<label class="btn go" for="imp-top" style="display:flex;align-items:center;justify-content:center;cursor:pointer">Import league files</label><input type="file" id="imp-top" accept=".json,application/json" data-a="import" multiple hidden>
	${PH_ios() && !PH_standalone() ? '<p class="note"><b>On iPhone, do this in the Home Screen app, not in a Safari tab.</b> The two keep separate saved games, so a league imported in a tab would not show up in the app.</p>' : ""}
	<p class="note">If Export shows an error in the Claude app, open Hardwood GM in Claude on a computer, export there, and send the file to your phone with AirDrop or iCloud Drive.</p>
	<button class="btn alt" data-a="phtip" data-k="move">I'm starting fresh: hide this</button></section>`;
}
addSlot("start-top", () => PH_installTip(!leagues().length) + PH_moveBox());
addSlot("home-top", () => PH_installTip(false));
ACTS.phtip = (d) => { PH_flag(d.k, "1"); };
// Ask the browser to keep the game's storage (harmless if refused; Safari decides on its own).
try { if (!window.claude && navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((p) => (p ? p : navigator.storage.persist())).catch(() => {}); } catch (e) { /* ignore */ }

// For the tests.
Object.assign(window.HG, { SAVE, ROOM, roomUsed, leagueBytes, deleteLeague, backupOf, setBackup, leagueText, leagueFile, readLeagueFile, twinOf, addLeague, importFiles, giveFile });
