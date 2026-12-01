// Phone, saving and everyday screens (builder 2). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS.
"use strict";
/* The saving itself (save(), league files, backups, the KEEP store) lives in app.js, section "saving"; this file draws
   what the player sees about it and handles its buttons. Private names start with PH_. */

const PH_time = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

/* ---------- not saved (B2) ----------
   save() counts refused saves in SAVE (app.js). While any are outstanding a red line sits in the sticky header, with
   the two ways out: save the league to a file now, or make room and save again. Back up now here, on its two sheets
   and on the kept-pages line names its place (data-at): when the league's kept pieces are still being read (the keep
   store opened late), the box that says "Getting the file ready…" and then offers Save the file appears in that same
   place (fileBox(at), app.js), not on another screen. */
addSlot("top-bar", () => {
	if (!SAVE.fail || !G) return "";
	return `<div class="ph-bar" role="alert"><p><b>Not saved</b> since ${PH_time(SAVE.since)}. This browser is not keeping your moves${SAVE.auto ? ", so auto-play stopped" : ""}.</p>${fileBox("bar")}<div class="row"><button class="btn" data-a="export" data-at="bar">Back up now</button><button class="btn alt" data-a="phroom">Fix it</button></div></div>`;
});
// The keep store (scrapbook, yearbooks, season reviews: KEEP in app.js) cannot reach the browser's database and something
// kept this visit is only in memory: a quieter line says so, with the way to keep it safe. It goes once the store opens
// (and writes what it held), or for this visit with Later.
const PH_keep = { later: false };
addSlot("top-bar", () => {
	if (!G || SAVE.fail || PH_keep.later || !KEEP.stuck() || PH_inGame()) return "";
	return `<div class="ph-bar info" role="status"><p><b>Kept pages not stored yet.</b> This browser isn't answering, so the scrapbook, yearbook and season pages kept this visit are only on this screen. The game keeps trying; a backup file keeps them safe now.</p>${fileBox("keep")}<div class="row"><button class="btn" data-a="export" data-at="keep">Back up now</button><button class="btn alt" data-a="phkeeplater">Later</button></div></div>`;
});
ACTS.phkeeplater = () => { PH_keep.later = true; };
on("keepStuck", () => { if (G && !PH_inGame()) { UI.keepScroll = true; renderKeepTyping(); } });
// What to do when saving fails: back up, make room by deleting another league, save again.
SHEETS.room = () => {
	const others = leagues().filter((l) => l.id !== G.id), when = SAVE.since ? PH_time(SAVE.since) : "";
	return `<h2 class="d">${SAVE.fail ? "Not saved" : "Saved"}</h2>
	${SAVE.fail ? `<p>This browser refused to save your league${when ? ` (first at ${when})` : ""}. What you did since then is only on this screen: if the game closes now, it is lost. The usual reason is that the browser's storage for the game is full.</p>
	<ol class="ph-steps"><li><b>Back up now</b> saves this league, as it is now, to a file you keep.</li><li>Make room: delete a league you no longer play below. Back it up first if you may want it again.</li><li>Tap <b>Try saving again</b>.</li></ol>
	${fileBox("room")}<button class="btn go" data-a="export" data-at="room">Back up now</button>` : `<p>Your league is saved in this browser again.</p>`}
	${roomLine(true)}
	${others.length ? `<div class="list ph-list">${others.map((l) => `<div><span><b>${esc(l.name)}</b><span class="sub">${seasonName(l.season)} · ${mb(leagueBytes(l))}${arSize(l)}</span></span><button class="btn alt" style="flex:none" data-a="phdel" data-id="${esc(l.id)}">${UI.phDel === l.id ? "Tap again to delete" : "Delete"}</button></div>`).join("")}</div>` : `<p class="note">This is your only league, so there is no other league to delete. In a private Safari window nothing can be kept: back up, then open the game in a normal tab or from the Home Screen and import the file there.</p>`}
	${SAVE.fail ? `<button class="btn" data-a="phretry">Try saving again</button>` : ""}`;
};
// Leaving a league that is not saved (for the leagues list, another league or a new one) asks first.
SHEETS.leave = (s) => `<h2 class="d">This league is not saved</h2><p>If you leave it now, everything since ${SAVE.since ? PH_time(SAVE.since) : "the last save"} is lost. Back it up to a file first, or make room so it can be saved.</p>
	${fileBox("leave")}<button class="btn go" data-a="export" data-at="leave">Back up now</button><button class="btn alt" data-a="phroom">Make room</button>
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
// A keep store that opens late writes what it held and forgets what it had read (KEEP.ready): read the open league
// again at once, so the next Back up now still hands the file over within the tap.
on("keepOpen", () => { if (G) KEEP.all(G.id); });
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
	<ol class="ph-steps"><li>Tap <b>Share</b> at the bottom of Safari (on newer iPhones it is in the <b>•••</b> menu).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>${first ? "<li>Open the game from its new icon and start or import your leagues there.</li>" : `<li>Back up your ${leagues().length > 1 ? "leagues here first (Office › Leagues › Back up all leagues in one file)" : "league here first (Office › Leagues › Back up now)"}, then open the game from its new icon and import the file.</li>`}</ol>
	<p class="note">The Home Screen app keeps its own saved games, apart from Safari's: a league in one does not show up in the other.</p><button class="btn alt" data-a="phtip" data-k="install">Got it</button></div>`;
}
// First visit to the website with no leagues: how to bring leagues over from the Claude version.
function PH_moveBox() {
	if (window.claude || UI.newLeague || leagues().length || PH_flag("move")) return "";
	// Stage 33a: under the new-league steps, folded to one row; a tap unfolds the three steps (UI.phMove).
	if (!UI.phMove) return `<section class="ph-move ph-move-shut"><button class="lowjump" data-a="phmove" aria-expanded="false"><span>Moving from the Claude version? Bring your leagues over</span><i aria-hidden="true">›</i></button></section>`;
	return `<section class="ph-move"><h2 class="d">Moving from the Claude version? <button class="linkbtn" style="font-size:14px" data-a="phmove" aria-expanded="true">Hide</button></h2><p>Bring your leagues over in three steps.</p>
	<ol class="ph-steps"><li>In the Claude app, open Hardwood GM and your league, then go to <b>Office › Your league › Export this league to a file</b>.</li><li>Save the file to <b>Files</b> (iCloud Drive is fine). Do the same for each league you want.</li><li>Here, tap <b>Import league files</b> and pick the files. The game says which league arrived and where it stands.</li></ol>
	<label class="btn go" for="imp-top" style="display:flex;align-items:center;justify-content:center;cursor:pointer">Import league files</label><input type="file" id="imp-top" accept=".json,application/json" data-a="import" multiple hidden>
	${PH_ios() && !PH_standalone() ? '<p class="note"><b>On iPhone, do this in the Home Screen app, not in a Safari tab.</b> The two keep separate saved games, so a league imported in a tab would not show up in the app.</p>' : ""}
	<p class="note">If Export shows an error in the Claude app, open Hardwood GM in Claude on a computer, export there, and send the file to your phone with AirDrop or iCloud Drive.</p>
	<button class="btn alt" data-a="phtip" data-k="move">I'm starting fresh: hide this</button></section>`;
}
addSlot("start-top", () => PH_installTip(!leagues().length));
addSlot("start-bottom", () => PH_moveBox()); // (it was above the steps of a new league: Stage 33a)
ACTS.phmove = () => { UI.phMove = !UI.phMove; UI.keepScroll = true; };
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
const PH_inGame = () => !!((UI.coach && !UI.coach.done) || (UI.live && !UI.live.done) || UI.autoN || (UI.longSim && UI.longSim.run) || (UI.sheet && (UI.sheet.k === "coach" || UI.sheet.k === "live" || UI.sheet.k === "lsim")));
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

/* ---------- long sims: progress, Stop, stopping for big news (B7, P10), and the summary (P3) ----------
   A month, the rest of the season, a playoff round or the rest of free agency used to run in one go and freeze the
   page. Here they run a day at a time, in steps of about 70 ms, with a progress sheet in between: the day, the record,
   who got hurt, and a Stop button. The days are played by the game's own playDays(1), playPlayoffs("day") and
   faAdvance(1), so the results are the same as before. While it plays, the screen is not redrawn after every day
   (UI.simHold) and the league is saved once, at the end (SAVE.hold), as before. Nothing else can be tapped (a modal
   sheet, and act() refuses other actions), and taps made in the last moments land on the progress sheet, not on the
   next screen. A week or less runs at once, as before, but still gets the summary. Regular-season stretches stop by
   themselves when one of his five best players is hurt for 10 games or more, a trade offer arrives, or the trade
   deadline is a day away, so he can decide; Keep playing carries on. Auto-play, coach mode and the test hooks still
   call the game's functions directly. */
const PH_STEP_MS = 70;
const PH_simLive = () => !!(UI.longSim && UI.longSim.run);
function PH_simStart(k, v) {
	if (PH_simLive() || !G) return;
	if (k === "days") { if (G.phase !== "regular") return; const bad = rosterProblem(); if (bad) return toast(bad); }
	if (k === "po" && G.phase !== "playoffs") return;
	if (k === "fa") { if (G.phase !== "fa") return; if (+v >= FA_DAYS) { const bad = rosterProblem(); if (bad) return toast(bad + " Then free agency can finish."); } }
	const t = team(G.userTid), n = k === "days" ? Math.min(+v, G.sched.length - G.day) : k === "fa" ? Math.max(1, Math.min(+v, FA_DAYS - (G.faDay || 0))) : 0;
	const S = UI.longSim = { k, v, n, did: 0, run: true, stop: false, why: null, w0: t.w, l0: t.l, inj: new Map(roster(G.userTid).map((p) => [p.id, p.inj || 0])), hurt: [], round: G.po ? G.po.round : 0, fa0: G.players.filter((p) => p.tid === -1).length, offers: new Set(G.offers || []), season: G.season, t0: Date.now() };
	const quick = k === "days" ? n <= 7 : k === "po" ? v === "day" : (G.faDay || 0) + n < FA_DAYS && n <= 7;
	SAVE.hold = true;
	if (quick) { PH_simRun(S, Infinity); return PH_simEnd(S); }
	UI.sheet = { k: "lsim" }; UI.toast = ""; UI.keepScroll = true; render();
	setTimeout(PH_simStep, 30); // let the progress sheet show before the first stretch
	return false;
}
// Is there more to play?
function PH_simMore(S) {
	if (S.stop || S.why || S.err) return false;
	if (S.k === "days") return G.phase === "regular" && S.did < S.n;
	if (S.k === "po") return G.phase === "playoffs" && S.did < 200 && (S.v === "all" || (S.v === "round" ? G.po.round === S.round : S.did === 0));
	return G.phase === "fa" && S.did < S.n;
}
// Play days until the time is up or something needs a decision. Each day is the game's own one-day step.
function PH_simRun(S, ms) {
	const t0 = Date.now(); UI.simHold = true;
	try {
		while (PH_simMore(S)) {
			const mark = G.phase + ":" + G.day + ":" + (G.faDay || 0) + ":" + (G.po ? G.po.pd || 0 : "");
			if (S.k === "days") { // the last day of the season keeps the game's own message ("Regular season over…", and what comes next)
				const last = G.day + 1 >= G.sched.length; playDays(1, !last);
				if (last && G.phase !== "regular") S.end = UI.toast;
			} else if (S.k === "po") playPlayoffs("day"); else faAdvance(1);
			S.did++;
			if (G.phase + ":" + G.day + ":" + (G.faDay || 0) + ":" + (G.po ? G.po.pd || 0 : "") === mark) { S.err = true; break; } // nothing moved: stop rather than spin
			PH_simCheck(S);
			if (Date.now() - t0 >= ms) break;
			if (S.k === "fa" && G.phase === "fa" && (G.faDay || 0) + 1 >= FA_DAYS && ms !== Infinity) break; // show "starting the season" first
		}
	} catch (e) { featureFailed("long sim", e); S.err = true; }
	UI.simHold = false;
}
// After each day: new injuries on his team (for the summary), and the three reasons to stop.
function PH_simCheck(S) {
	const mine = roster(G.userTid), top = new Set(mine.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 5).map((p) => p.id)), left = S.k === "days" && G.phase === "regular" && S.did < S.n;
	for (const p of mine) {
		const was = S.inj.get(p.id) || 0; S.inj.set(p.id, p.inj || 0);
		if (p.inj > 0 && !was) { if (!S.hurt.includes(p.id)) S.hurt.push(p.id); if (left && p.inj >= 10 && top.has(p.id) && !S.why) S.why = { k: "inj", id: p.id, text: `${p.n} has a ${p.injN || "injury"} and will miss about ${p.inj} games.` }; }
	}
	const o = (G.offers || []).find((x) => !S.offers.has(x)); // a new offer (an old one leaving the list is not news)
	if (o) { S.offers.add(o); if (left && !S.why) S.why = { k: "offer", o, text: `The ${team(o.tid).name} have made you an offer: ${offerText(o, 0)} for ${offerText(o, 1)}.` }; }
	if (left && !S.why && opt("deadline") && G.day === DEADLINE() - 1) S.why = { k: "deadline", text: "The trade deadline is a day away. You can still trade today; trading closes after the next day's games." };
}
function PH_simStep() {
	const S = UI.longSim; if (!S || !S.run) return;
	try { PH_simRun(S, PH_STEP_MS); if (PH_simMore(S)) { PH_simPaint(); setTimeout(PH_simStep, 0); return; } }
	catch (e) { featureFailed("long sim", e); S.err = true; }
	PH_simEnd(S);
}
// The progress sheet is updated in place; the screen under it is redrawn only at the end (or if the sheet went away).
function PH_simPaint() {
	if (!UI.sheet || UI.sheet.k !== "lsim") { UI.sheet = { k: "lsim" }; UI.keepScroll = true; render(); return; }
	const e = $("#phsim"); if (e) e.innerHTML = PH_simBody(UI.longSim);
	const r = $(".top .rec"), d = $(".top .ph"), t = team(G.userTid); if (r) r.textContent = `${t.w}–${t.l}`; // the header keeps up too
	if (d && G.phase === "regular") d.textContent = `${seasonName(G.season)} · day ${Math.min(G.day + 1, G.sched.length)} of ${G.sched.length}`;
}
function PH_simEnd(S) {
	SAVE.hold = false; const held = SAVE.held; SAVE.held = false;
	if (held || S.did) save(); // the one save, as the game did at the end of a stretch
	const fin = () => {
		try {
			S.run = false;
			if (S.why) { UI.sheet = { k: "lsim" }; UI.keepScroll = true; return render(); }
			UI.longSim = null; if (UI.sheet && UI.sheet.k === "lsim") UI.sheet = null;
			const msg = PH_simSummary(S); UI.keepScroll = S.k !== "fa" || G.phase === "fa";
			// One game of your own in the stretch (Play one day): its result in plain words, and a tap opens the box score.
			const one = S.k === "days" && typeof lastGameSay === "function" && team(G.userTid).w - S.w0 + team(G.userTid).l - S.l0 === 1 && !(S.season === G.season && G.phase !== "regular") ? lastGameSay() : null;
			if (one) toast(one[0] + PH_simTail(S), one[1]); else if (msg) toast(msg); else { UI.toast = ""; render(); } // the days' own messages ("Day 29 of free agency…") are not the summary
		} catch (e) { featureFailed("long sim", e); UI.longSim = null; UI.sheet = null; UI.simHold = false; render(); }
	};
	if (UI.sheet && UI.sheet.k === "lsim") { try { PH_simPaint(); } catch (e) { /* drawn again below */ } }
	// The next screen comes a moment later, and the stretch counts as running until then: taps made while the days played
	// (a week played at once freezes the page for a moment too) land on the screen they were aimed at, and are refused.
	setTimeout(fin, 0);
}
// What follows the result of one game: that the stretch was stopped, and who got hurt in it (as PH_simSummary says it).
function PH_simTail(S) {
	const out = S.hurt.map(byId).filter((p) => p && p.tid === G.userTid && p.inj > 0), bits = [];
	if (S.stop && G.phase === "regular" && S.did < S.n) bits.push("Stopped."); if (S.err) bits.push("Stopped early: tap Play to carry on.");
	for (const p of out.slice(0, 2)) bits.push(`${p.n} has a ${p.injN || "injury"}: out about ${p.inj} game${p.inj === 1 ? "" : "s"}.`); if (out.length > 2) bits.push(`${out.length - 2} more hurt.`);
	return bits.length ? "\n" + bits.join(" ") : "";
}
// P3: the message when a stretch ends: the record since, and who got hurt (still out).
function PH_simSummary(S) {
	const t = team(G.userTid), w = t.w - S.w0, l = t.l - S.l0, g = w + l, out = S.hurt.map(byId).filter((p) => p && p.tid === G.userTid && p.inj > 0);
	const hurt = out.length ? " " + out.slice(0, 2).map((p) => `${p.n} has a ${p.injN || "injury"}: out about ${p.inj} game${p.inj === 1 ? "" : "s"}.`).join(" ") + (out.length > 2 ? ` ${out.length - 2} more hurt.` : "") : "";
	if (S.k === "days") return (S.season === G.season && G.phase !== "regular" ? S.end || `Regular season over. You finished ${t.w}–${t.l}.` : g ? `${w}–${l} over the last ${g} game${g === 1 ? "" : "s"}.` : "No game for you today.") + (S.stop && G.phase === "regular" && S.did < S.n ? " Stopped." : "") + (S.err ? " Stopped early: tap Play to carry on." : "") + hurt;
	if (S.k === "po") return G.phase === "playoffs" ? PH_poLine(S) + hurt : "";
	if (G.phase !== "fa") return "";
	const signed = S.fa0 - G.players.filter((p) => p.tid === -1).length;
	return `Day ${G.faDay} of free agency. ${signed > 0 ? `${signed} player${signed === 1 ? "" : "s"} signed elsewhere.` : "Nobody else signed."}${G.faDay >= FA_DAYS && rosterProblem() ? " " + rosterProblem() + " Then the season can start." : ""}${S.stop && S.did < S.n ? " Stopped." : ""}`;
}
// After playoff days: how his series stands, or how the one just decided went and who is next.
function PH_poLine(S) {
	const u = G.userTid, po = G.po, opp = (x) => team(x.a === u ? x.b : x.a).name, sc = (x) => (x.a === u ? [x.wa, x.wb] : [x.wb, x.wa]);
	const s = (po.series || []).find((x) => x.a === u || x.b === u), need = s ? s.n || 4 : 0;
	const was = (po.done || []).filter((x) => x.r >= S.round && x.r < po.round && (x.a === u || x.b === u)).pop(); // decided in this stretch, in an earlier round
	const res = (x, r) => { const [w, l] = sc(x); return w > l ? `${ROUND[r]}: you beat the ${opp(x)} ${w}–${l}.` : `${ROUND[r]}: the ${opp(x)} beat you ${l}–${w}.`; };
	if (!s) return was ? res(was, was.r) + " The playoffs go on." : G.ures ? `${G.ures}. The playoffs go on.` : "";
	const [w, l] = sc(s);
	if (w === need || l === need) return res(s, po.round) + (w === need ? " The next round starts when this one is over." : " The playoffs go on.");
	if (!w && !l) return (was ? res(was, was.r) + " " : "") + `Next: the ${opp(s)} in the ${ROUND[po.round].toLowerCase()}.`;
	return `${ROUND[po.round]}: ${w > l ? `you lead the ${opp(s)} ${w}–${l}` : w < l ? `the ${opp(s)} lead ${l}–${w}` : `${w}–${l} with the ${opp(s)}`}.`;
}
function PH_simBody(S) {
	if (!S) return "";
	const t = team(G.userTid), w = t.w - S.w0, l = t.l - S.l0, bar = (x) => `<div class="bar ph-simbar"><i style="width:${Math.round(100 * Math.min(1, x))}%"></i></div>`;
	const hurt = S.hurt.map(byId).filter((p) => p && p.tid === G.userTid && p.inj > 0).map((p) => `${esc(p.n)} (${esc(p.injN || "injury")}, about ${p.inj} games)`);
	let h = "";
	if (S.k === "days") h = `<p class="ph-simbig d">${G.phase !== "regular" ? "Regular season over" : S.run ? `Day ${Math.min(G.day + 1, G.sched.length)} of ${G.sched.length}` : `After day ${G.day} of ${G.sched.length}`}</p>${bar(S.did / (S.n || 1))}<p><b>${esc(t.region)} ${t.w}–${t.l}</b> · ${w}–${l} since you tapped Play</p>`;
	else if (S.k === "po") { const s = G.po && G.po.series.find((x) => x.a === G.userTid || x.b === G.userTid); h = `<p class="ph-simbig d">${G.phase === "playoffs" ? esc(ROUND[G.po.round]) : "The season is over"}</p><p>${s ? `Your series: <b>${esc(team(s.a).ab)} ${s.wa}–${s.wb} ${esc(team(s.b).ab)}</b>` : G.ures ? esc(G.ures) + "." : ""}</p>`; }
	else { const last = G.phase === "fa" && (G.faDay || 0) + 1 >= FA_DAYS; h = `<p class="ph-simbig d">${G.phase !== "fa" ? `The ${seasonName(G.season)} season starts` : last ? `Last day of free agency` : `Free agency, day ${G.faDay || 0} of ${FA_DAYS}`}</p>${bar((G.phase === "fa" ? G.faDay || 0 : FA_DAYS) / FA_DAYS)}<p>${last ? `Then the ${seasonName(G.season + 1)} season starts: the other teams fill their rosters and every player develops. This takes a moment.` : (() => { const k = Math.max(0, S.fa0 - G.players.filter((p) => p.tid === -1).length); return `${k} player${k === 1 ? "" : "s"} signed elsewhere so far.`; })()}</p>`; }
	return h + (hurt.length ? `<p class="note"><b class="bad">Hurt:</b> ${hurt.join("; ")}.</p>` : "");
}
SHEETS.lsim = () => {
	const S = UI.longSim; if (!S) return "";
	if (S.run || !S.why) return `<h2 class="d">${S.stop ? "Stopping…" : "Playing…"}</h2><div id="phsim" aria-live="polite">${PH_simBody(S)}</div><button class="btn alt" data-a="phsimstop" ${S.stop ? "disabled" : ""}>Stop after this day</button><p class="note">Your league is saved when this stretch ends.</p>`;
	const left = S.n - S.did, go = { inj: ["See his page", "player"], offer: ["Review the offer", "offer"], deadline: ["Go to trades", "trade"] }[S.why.k];
	return `<h2 class="d">Stopped for news</h2><p><b>${esc(S.why.text)}</b></p><div id="phsim">${PH_simBody(S)}</div>
	<button class="btn go" data-a="phsimend" data-k="${go[1]}" ${S.why.id != null ? `data-id="${S.why.id}"` : ""}>${go[0]}</button>
	${left > 0 && G.phase === "regular" ? `<button class="btn alt" data-a="phsimgo">Keep playing (${left} more day${left === 1 ? "" : "s"})</button>` : ""}
	<button class="btn alt" data-a="phsimend">Done for now</button><p class="note">A long stretch stops for big news: one of your five best players hurt for 10 games or more, a trade offer, or the trade deadline a day away.</p>`;
};
SHEETS.lsim.modal = true;
// Switching apps or closing the page in the middle of a long stretch: save the days played so far (the stretch is
// always between two days here), so nothing is lost if the phone closes the game in the background.
function PH_simKeep() { if (!PH_simLive()) return; SAVE.hold = false; SAVE.held = false; save(); SAVE.hold = true; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") PH_simKeep(); });
addEventListener("pagehide", PH_simKeep);
ACTS.phsimstop = () => { const S = UI.longSim; if (S && S.run) { S.stop = true; PH_simPaint(); } return false; };
ACTS.phsimgo = () => { const S = UI.longSim; if (!S || S.run || !S.why) return; S.why = null; S.run = true; SAVE.hold = true; UI.sheet = { k: "lsim" }; setTimeout(PH_simStep, 30); };
ACTS.phsimend = (d) => {
	const S = UI.longSim; UI.longSim = null; UI.sheet = null;
	if (d.k === "player" && byId(+d.id)) UI.sheet = { k: "player", id: +d.id };
	else if (d.k === "offer") { // the offer that stopped the stretch, opened on the trade screen the way Home's Review button does
		const o = S && S.why && S.why.o, i = o ? (G.offers || []).indexOf(o) : -1;
		if (i >= 0 && offerLive(o)) { act("offer", { i: String(i) }); return false; }
		UI.tab = "home"; UI.keepScroll = false; toast("That offer is no longer on the table."); return false;
	}
	else if (d.k === "trade") { UI.tab = "moves"; UI.moves = "trade"; UI.keepScroll = false; }
	if (S && !d.k) { const m = PH_simSummary(S); if (m) { toast(m); return false; } }
};

// For the tests.
Object.assign(window.HG, { PH_sw, PH_swCheck, PH_wake, PH_simStart, SAVE, ROOM, roomUsed, leagueBytes, deleteLeague, backupOf, setBackup, leagueText, leagueFile, readLeagueFile, twinOf, addLeague, importFiles, giveFile });

/* ---------- menu rows (addNav in app.js; notes/stage-26-navigation-and-verification.md lists every row) ---------- */
// Only while saving fails (the red Not saved line is up): the same pop-up its Make room button opens.
addNav({ id: "room", area: "more", ord: 24, label: "Make room so the game can save", hint: "This league is not saved right now", words: "storage full not saved room delete space", when: () => SAVE.fail > 0, to: { sheet: () => { UI.phDel = null; return { k: "room" }; } } });
