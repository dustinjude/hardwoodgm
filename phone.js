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

/* ---------- offline copy and updates (H5) ----------
   sw.js keeps a complete set of the game's files. It is registered only on https outside the Claude app, so local
   play and the tests get fresh files (a test can switch it on for localhost with localStorage "hardwoodgm:sw" = "on").
   After each start the page asks it to check the server for a new version; a new version is used from the next start,
   or at once when he taps Update now, never in the middle of a coached or watched game or auto-play. */
const PH_sw = { reg: null, ready: false, waiting: false, signin: false, later: false, last: 0, applied: null };
function PH_swOK() {
	try { if (!("serviceWorker" in navigator) || window.claude) return false; if (location.protocol === "https:") return true; return /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem("hardwoodgm:sw") === "on"; } catch (e) { return false; }
}
const PH_inGame = () => !!((UI.coach && !UI.coach.done) || (UI.live && !UI.live.done) || UI.autoN || (UI.sheet && (UI.sheet.k === "coach" || UI.sheet.k === "live")));
function PH_swPaint() { if (!PH_inGame()) { UI.keepScroll = true; render(); } }
function PH_swCheck() { if (!PH_sw.reg) return; PH_sw.last = Date.now(); navigator.serviceWorker.ready.then((r) => r.active && r.active.postMessage({ t: "check" })).catch(() => {}); }
function PH_swStart() {
	if (!PH_swOK()) return;
	if (/[?&]signin=/.test(location.search)) try { history.replaceState(null, "", location.pathname); } catch (e) { /* ignore */ }
	navigator.serviceWorker.addEventListener("message", (e) => {
		const m = e.data || {}; if (!m.hg) return;
		if (m.t === "ready") { PH_sw.ready = true; PH_swPaint(); }
		else if (m.t === "signin") { PH_sw.signin = true; PH_swPaint(); }
		else if (m.t === "none") { if (PH_sw.signin) { PH_sw.signin = false; PH_swPaint(); } }
		else if (m.t === "applied" && PH_sw.applied) PH_sw.applied();
	});
	navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
		PH_sw.reg = reg;
		// A new sw.js waits until the next start, or until Update now.
		const watch = (w) => { if (w) w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) { PH_sw.waiting = true; PH_swPaint(); } }); };
		if (reg.waiting && navigator.serviceWorker.controller) PH_sw.waiting = true;
		watch(reg.installing); reg.addEventListener("updatefound", () => watch(reg.installing));
		setTimeout(PH_swCheck, 4000);
	}).catch(() => {});
	document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && Date.now() - PH_sw.last > 30 * 60e3) { try { if (PH_sw.reg) PH_sw.reg.update(); } catch (e) { /* ignore */ } PH_swCheck(); } });
}
// Update now: save, put the new set in use (and a new sw.js), then start again.
function PH_swApply() {
	const reg = PH_sw.reg; if (!reg) return location.reload();
	const swap = PH_sw.ready && reg.active ? new Promise((ok) => { PH_sw.applied = ok; reg.active.postMessage({ t: "apply" }); setTimeout(ok, 4000); }) : Promise.resolve();
	swap.then(() => {
		if (!reg.waiting) return location.reload();
		let gone = false; const go = () => { if (!gone) { gone = true; location.reload(); } };
		navigator.serviceWorker.addEventListener("controllerchange", go); reg.waiting.postMessage({ t: "skip" }); setTimeout(go, 4000);
	});
}
addSlot("top-bar", () => {
	if (!G || SAVE.fail || PH_sw.later || PH_inGame()) return "";
	if (PH_sw.ready || PH_sw.waiting) return `<div class="ph-bar info" role="status"><p><b>A new version of the game is ready.</b> Your league is saved; updating takes a second.</p><div class="row"><button class="btn" data-a="phupdate">Update now</button><button class="btn alt" data-a="phlater">Later</button></div></div>`;
	if (PH_sw.signin) return `<div class="ph-bar info" role="status"><p>The site wants you to sign in again before it sends updates or Claude's writing. Your league is saved here.</p><div class="row"><button class="btn" data-a="phsignin">Sign in</button><button class="btn alt" data-a="phlater">Later</button></div></div>`;
	return "";
});
ACTS.phupdate = () => { if (PH_inGame()) return; save(true); PH_swApply(); return false; };
ACTS.phsignin = () => { save(true); location.assign(location.pathname + "?signin=" + Date.now()); return false; };
ACTS.phlater = () => { PH_sw.later = true; };
PH_swStart();

// For the tests.
Object.assign(window.HG, { PH_sw, PH_swCheck, SAVE, ROOM, roomUsed, leagueBytes, deleteLeague, backupOf, setBackup, leagueText, leagueFile, readLeagueFile, twinOf, addLeague, importFiles, giveFile });

/* ---------- set the lineup by tapping two players (H8) ----------
   Roster › Change lineup: tap one player, then another, and the two trade places in the lineup order (G.order, already
   in the save). Turning it on takes the lineup from the coach the same way the "Coach sets the lineup" chip does. */
ACTS.phswap = (d) => {
	if (d.id == null) {
		if (UI.swap) { UI.swap = null; return; }
		if (G.auto) { G.auto = false; G.order = roster(G.userTid).sort((x, y) => y.ovr - x.ovr).map((p) => p.id); save(); }
		(UI.ls = UI.ls || {}).rmine = { k: "lineup", pos: "", rev: false };
		UI.swap = { sel: null }; return;
	}
	const sw = UI.swap, id = +d.id; if (!sw) return;
	if (sw.sel == null || sw.sel === id || !byId(sw.sel)) { sw.sel = sw.sel === id ? null : id; return; }
	const ids = sortRoster(G.userTid).map((p) => p.id), i = ids.indexOf(sw.sel), j = ids.indexOf(id); sw.sel = null;
	if (i < 0 || j < 0) return;
	[ids[i], ids[j]] = [ids[j], ids[i]]; G.order = ids; save();
	const a = byId(ids[j]), b = byId(ids[i]), lo = Math.min(i, j), hi = Math.max(i, j); // a was at i, now at j
	toast(lo < 5 && hi >= 5 ? `${(i < j ? b : a).n} moves into the starting five; ${(i < j ? a : b).n} goes to the bench.` : `${a.n} and ${b.n} swap places.`);
	return false;
};

/* ---------- keep the screen on during a live or coached game (H10) ----------
   A watched game is about 220 plays at 0.55 s each, longer than most auto-lock settings. While a live game plays or a
   coached game runs (not paused), the page asks the browser to keep the screen on; when it is paused, finished or
   closed, the lock is let go and normal auto-lock returns. The browser drops the lock whenever the page is hidden, so
   it is asked for again when the game comes back. A coached game pauses when he switches away. Browsers or frames that
   refuse (the Claude app's frame, older Safari) are simply left alone. */
const PH_wake = { lock: null, asking: false, retry: 0, away: false };
const PH_playing = () => !!((UI.live && !UI.live.done && UI.live.timer && UI.sheet && UI.sheet.k === "live") || (UI.coach && !UI.coach.done && !UI.coach.paused && UI.sheet && UI.sheet.k === "coach"));
function PH_wakeFree() { const l = PH_wake.lock; PH_wake.lock = null; try { if (l) l.release().catch(() => {}); } catch (e) { /* already gone */ } }
function PH_wakeSync() {
	const want = PH_playing() && document.visibilityState === "visible";
	if (!want) { if (PH_wake.lock) PH_wakeFree(); return; }
	if (PH_wake.lock || PH_wake.asking || Date.now() < PH_wake.retry) return;
	try {
		if (!navigator.wakeLock || !navigator.wakeLock.request) { PH_wake.retry = Infinity; return; }
		PH_wake.asking = true;
		navigator.wakeLock.request("screen").then((l) => {
			PH_wake.asking = false; PH_wake.lock = l;
			l.addEventListener("release", () => { if (PH_wake.lock === l) PH_wake.lock = null; });
			if (!PH_playing()) PH_wakeFree();
		}).catch(() => { PH_wake.asking = false; PH_wake.retry = Date.now() + 30000; });
	} catch (e) { PH_wake.asking = false; PH_wake.retry = Date.now() + 30000; }
}
setInterval(PH_wakeSync, 1000);
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState === "hidden") {
		const C = UI.coach;
		if (C && !C.done && !C.paused && UI.sheet && UI.sheet.k === "coach") { C.paused = true; stopCoach(); C.msg = "Paused while you were away. Tap Resume to carry on."; PH_wake.away = true; }
		PH_wakeFree();
	} else {
		if (PH_wake.away) { PH_wake.away = false; UI.keepScroll = true; render(); }
		PH_wake.retry = 0; PH_wakeSync();
	}
});
