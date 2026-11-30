// The shell (Stage 28b): every page has a name, a group and an address; one drawer lists them; one kit draws their
// pickers and tables. Loaded right after app.js and before the other feature files, so they can call addPage().
// Private names start with PG_ and TB_. Nothing here is saved in the league. notes/stage-28-records-shell.md has the
// whole design, every function another file may call, and what is left for the later stages.
"use strict";

/* ---------- groups and pages ----------
   A group is one area of the game: its word in addresses (k), the bottom-bar key it has always had inside the game
   (tab: UI.tab), its name, and the UI field that holds which of its pages is up (f) with the page it opens on (def).
   PAGES lists every page. The built-in screens are registered without `draw`: app.js still draws them (vHome, vRoster,
   vLeague, vMoves, vMore). A page with `draw` is drawn here: its group's chip row, its picker row, its see-also line,
   then draw(P), where P holds the picker values.
     addPage({ id, name, chip, ord, hint, words, when, pickers, also, draw, nav })
       id       "<group>/<key>", for example "league/seasons"; the group must be one of PG_GROUPS
       name     the page's name: in the drawer, at the top of the page and on its chip (chip: a shorter word for the chip)
       ord      its place inside the group, lower first (the built-in pages sit on 0, 10, 20 ...)
       hint, words   one short line for the search results, and more words the search should find it by
       when     as for addNav: () => true, a sentence why it is closed now, or false to leave it out
       pickers  what the top of the page offers: "team", "season", "phase", or { pick: "team", all: "All teams" },
                { pick: "view", opts: [["pg", "Per game"], ...] }, or a picker of your own { k, label, opts, def };
                or a function returning that list (it may depend on the league)
       also     the see-also links: [["league/playoffs", "Playoffs"], ...] or (P) => that list
       draw     (P, page) => HTML; it must escape league text with esc()
       nav      the id of its menu row (default: the page id); false when a row is added by hand
   Example (a feature file):
     addPage({ id: "league/seasons", name: "Seasons", ord: 70, hint: "Every season of this league, one row each",
       pickers: ["season"], also: [["league/standings", "Standings"]], draw: (P) => `<section>…${P.s}…</section>` }); */
const PG_GROUPS = [
	{ k: "home", tab: "home", name: "Home" },
	{ k: "team", tab: "roster", name: "Team", f: "rpage", def: "roster" },
	{ k: "league", tab: "league", name: "League", f: "league", def: "standings" },
	{ k: "players", tab: "moves", name: "Players", f: "moves", def: "fa" },
	{ k: "stats", tab: "stats", name: "Stats", f: "stats", def: "players" },
	{ k: "office", tab: "more", name: "Office", f: "more", def: "owner" } ];
const PAGES = [];
const PG = { addr: null, pid: "", i: 0, over: false, wait: 0, waitT: 0, fix: false, lg: "standings", pm: "stat", y: 0, chk: false, off: false, tap: false };
const PG_group = (k) => PG_GROUPS.find((g) => g.k === k) || null, PG_tab = (tab) => PG_GROUPS.find((g) => g.tab === tab) || null;
const PG_page = (id) => PAGES.find((p) => p.id === id) || null;
const PG_txt = (o, k) => { try { const v = typeof o[k] === "function" ? o[k]() : o[k]; return v == null ? "" : String(v); } catch (e) { featureFailed("page " + o.id, e); return ""; } };
const PG_num = (o, k) => { try { const v = typeof o[k] === "function" ? o[k]() : o[k]; return +v || 0; } catch (e) { return 0; } };
// true: open now. A sentence: closed, and why. false: left out.
function PG_when(pg) { if (!pg.when) return true; try { const w = pg.when(); return w === true ? true : typeof w === "string" && w ? w : false; } catch (e) { featureFailed("page " + pg.id, e); return false; } }
function addPage(spec) {
	const parts = String(spec.id || "").split("/"), g = PG_group(parts[0]);
	if (!g || (g.f && !parts[1])) { featureFailed("page " + spec.id, new Error("a page id is <group>/<key>, with a group from PG_GROUPS")); return null; }
	const pg = Object.assign({ ord: 100 }, spec, { group: g.k, key: g.f ? parts[1] : g.k });
	const i = PAGES.findIndex((p) => p.id === pg.id); if (i >= 0) PAGES[i] = pg; else PAGES.push(pg);
	if (pg.nav !== false) addNav({ id: pg.nav || pg.id, area: g.tab, ord: typeof pg.ord === "number" ? pg.ord : 100, page: true, label: () => PG_txt(pg, "name"), hint: pg.hint, words: pg.words, when: pg.when, to: { page: pg.id } });
	return pg;
}
// The page on screen now, from the old fields (UI.tab and the group's own field).
function PG_here() { const g = PG_tab(UI.tab) || PG_GROUPS[0], key = g.f ? UI[g.f] || g.def : g.k; return PAGES.find((p) => p.group === g.k && p.key === key) || null; }
// The page a menu row stands for (rows made by addPage name it; the older rows say it with tab and chip).
function PG_rowPage(r) { const t = r.to || {}; if (t.page) return t.page; const g = PG_tab(t.tab || r.area); return g ? (g.f ? g.k + "/" + (t[g.f] || g.def) : g.k) : ""; }
// A group's page chips, in order: [[key, label], ...]. Draft comes first during the draft and Re-sign shows only while
// re-signing, as before (each built-in page says so with ord and chipWhen).
function PG_chips(tab) {
	const g = PG_tab(tab); if (!g) return [];
	return PAGES.filter((p) => p.group === g.k && (p.chipWhen ? !!p.chipWhen() : PG_when(p) !== false)).map((p, i) => [p, PG_num(p, "ord"), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([p]) => [p.key, PG_txt(p, "chip") || PG_txt(p, "name")]);
}
// The old ways of naming a screen still work: the Stats chip League once had (UI.league "leaders", with UI.pmode for
// its mode) is the Stats group now, and a menu "pop-up" is the drawer.
function PG_norm() {
	if (UI.sheet && UI.sheet.k === "menu") { UI.sheet = null; if (!UI.dw && !menuShut()) UI.dw = {}; }
	if (!PG_tab(UI.tab)) UI.tab = "home";
	if (UI.tab === "league" && UI.league === "leaders") { UI.tab = "stats"; UI.league = PG.lg; if (UI.stats !== "ratings") UI.stats = "players"; PG.pm = null; }
	else if (UI.tab === "league") PG.lg = UI.league || "standings";
	const pm = UI.pmode || "stat";
	if (pm !== PG.pm) {
		if (pm === "rat") UI.stats = "ratings";
		else { if (UI.stats === "ratings") UI.stats = "players"; (PG_Q["stats/players"] = PG_Q["stats/players"] || {}).v = { stat: "pg", tot: "tot", p36: "p36", adv: "adv" }[pm] || "pg"; }
	}
	for (const k of ["stats", "rpage"]) { const g = PG_GROUPS.find((x) => x.f === k); if (!PAGES.some((p) => p.group === g.k && p.key === (UI[k] || g.def))) UI[k] = g.def; }
	if (UI.tab === "stats") UI.pmode = PG.pm = UI.stats === "ratings" ? "rat" : { pg: "stat", tot: "tot", p36: "p36", adv: "adv" }[(PG_Q["stats/players"] || {}).v] || "stat"; else PG.pm = pm;
}
// What goes inside <main>: render() calls this.
function PG_main() {
	PG.y = typeof window.scrollY === "number" ? window.scrollY : 0; // where the page being left was scrolled to
	PG.draw = (PG.draw || 0) + 1;
	PG_norm();
	const pg = PG_here();
	if (pg && pg.draw) return PG_frame(pg);
	const t = UI.tab, h = t === "roster" ? vRoster() : t === "league" ? vLeague() : t === "moves" ? vMoves() : t === "more" ? vMore() : vHome();
	if (t === "roster") { const c = PG_chips("roster"); if (c.length > 1) return subNav("rpage", UI.rpage || "roster", c) + h; }
	return h;
}
function PG_frame(pg) {
	const g = PG_group(pg.group), chips = g.f ? PG_chips(g.tab) : [], w = PG_when(pg); let body = "";
	if (w !== true) body = `<section><h2 class="d">${esc(PG_txt(pg, "name"))}</h2><p class="mute">${esc(typeof w === "string" ? w : "This page is not open right now.")}</p></section>`;
	else { try { const P = PG_params(pg); body = pickRow(pg, P) + (pg.draw(P, pg) || ""); } catch (e) { featureFailed("page " + pg.id, e); body = `<section><h2 class="d">${esc(PG_txt(pg, "name"))}</h2><p class="note">This page could not be shown. Choose another page from the menu and carry on.</p></section>`; } }
	return (chips.length > 1 ? subNav(g.f, pg.key, chips) : "") + body;
}
// Chips of the two groups that had none before.
ACTS.stats = (d) => { if (UI.stats !== d.k) UI.keepScroll = false; UI.stats = d.k; };
ACTS.rpage = (d) => { if (UI.rpage !== d.k) UI.keepScroll = false; UI.rpage = d.k; };

/* ---------- picker values ----------
   PG_Q[page id] holds what the page's pickers are set to (memory only; emptied when another league loads). A page
   reads them as P in draw(P): P.t team id (or "all"), P.s season, P.ph "r" or "p", P.v view, P.g grouping, plus its
   own keys. A value that is not among the picker's choices right now falls back to the picker's default. */
const PG_Q = Object.create(null);
// The seasons a page can show: the one being played, and every season the archive (Stage 28a, ARCH) has kept.
function PG_seasons() {
	const A = PG_arch(), out = new Set();
	try { if (A && typeof A.seasons === "function") for (const x of A.seasons() || []) { const s = +(x && typeof x === "object" ? x.s : x); if (Number.isFinite(s)) out.add(s); } } catch (e) { /* not ready: the current season only */ }
	if (G) out.add(G.season);
	return [...out].sort((a, b) => a - b);
}
const PG_PICK = {
	team: (o) => ({ k: "t", label: "Team", arrows: true, wrap: true, opts: [...(o.all ? [["all", o.all === true ? "All teams" : o.all]] : []), ...G.teams.slice().sort((a, b) => { const x = a.region + " " + a.name, y = b.region + " " + b.name; return x < y ? -1 : x > y ? 1 : 0; }).map((t) => [t.tid, `${t.region} ${t.name}`, t.ab])], def: o.all ? "all" : G.userTid }),
	season: () => ({ k: "s", label: "Season", arrows: true, opts: PG_seasons().map((s) => [s, seasonName(s)]), def: G.season }),
	phase: () => ({ k: "ph", label: "Regular season or playoffs", opts: [["r", "Regular season"], ["p", "Playoffs"]], def: "r" }),
	view: () => ({ k: "v", label: "Which numbers", opts: [] }),
	group: () => ({ k: "g", label: "Grouped by", opts: [] }) };
function PG_picks(pg) {
	let list = pg.pickers; if (typeof list === "function") list = list(pg);
	return (list || []).map((x) => {
		const o = typeof x === "string" ? { pick: x } : x, base = o.pick && PG_PICK[o.pick] ? PG_PICK[o.pick](o) : {}, pk = Object.assign({}, base, o);
		pk.opts = (typeof pk.opts === "function" ? pk.opts() : pk.opts) || [];
		if (pk.def == null || !pk.opts.some((y) => String(y[0]) === String(pk.def))) pk.def = pk.opts.length ? pk.opts[0][0] : "";
		return pk;
	}).filter((pk) => pk.k);
}
function PG_params(pg, picks) {
	const st = PG_Q[pg.id] || {}, P = {};
	for (const pk of picks || PG_picks(pg)) { const o = st[pk.k] == null ? null : pk.opts.find((y) => String(y[0]) === String(st[pk.k])); P[pk.k] = o ? o[0] : pk.def; }
	return P;
}
function PG_set(id, k, v) { (PG_Q[id] = PG_Q[id] || {})[k] = v; }
// "t=5&v=adv" <-> { t: "5", v: "adv" }
const PG_qEnc = (q) => Object.keys(q || {}).filter((k) => q[k] != null && q[k] !== "").map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(q[k])).join("&");
function PG_qDec(s) { const q = {}; for (const kv of String(s || "").split("&")) { if (!kv) continue; const i = kv.indexOf("="); try { q[decodeURIComponent(i < 0 ? kv : kv.slice(0, i))] = i < 0 ? "" : decodeURIComponent(kv.slice(i + 1)); } catch (e) { /* a broken escape: skip it */ } } return q; }
// The part of a page's address after "?": the pickers that are not on their default; another team's roster.
function PG_query(pg) {
	if (pg.id === "team/roster") return UI.viewTid != null ? "t=" + UI.viewTid : "";
	if (!pg.draw) return "";
	let picks; try { picks = PG_picks(pg); } catch (e) { return ""; }
	const P = PG_params(pg, picks), q = {}; for (const pk of picks) if (String(P[pk.k]) !== String(pk.def)) q[pk.k] = P[pk.k];
	return PG_qEnc(q);
}

/* ---------- going to a page ----------
   go("stats/players", { t: 5, v: "adv" }) from code; in HTML, pglink("stats/players", "Player stats", { t: 5 }) or any
   element with data-a="pg" data-p="<id>" data-q="t=5&v=adv". Returns false (and goes nowhere) when there is no such
   page, no league, or a game or a long sim must not be left. */
const PG_locked = () => !!(UI.simHold || (UI.longSim && UI.longSim.run) || (UI.sheet && ((UI.sheet.k === "coach" && UI.coach && !UI.coach.done) || (SHEETS[UI.sheet.k] && SHEETS[UI.sheet.k].modal))));
function PG_show(pg, q) {
	const g = PG_group(pg.group);
	UI.tab = g.tab; if (g.f) UI[g.f] = pg.key;
	if (g.k === "team") { const t = q && q.t != null && q.t !== "" ? +q.t : null; UI.viewTid = t == null || !G || t === G.userTid || !G.teams[t] ? null : t; }
	else UI.viewTid = null;
	if (pg.draw && q) { const st = (PG_Q[pg.id] = PG_Q[pg.id] || {}); for (const k of Object.keys(q)) if (q[k] != null) st[k] = q[k]; }
	if (pg.id === "stats/players" || pg.id === "stats/ratings") PG.pm = UI.pmode = pg.id === "stats/ratings" ? "rat" : { pg: "stat", tot: "tot", p36: "p36", adv: "adv" }[(PG_Q["stats/players"] || {}).v] || "stat";
}
function go(id, q, o) {
	const pg = PG_page(id); if (!pg || !G || PG_locked()) return false;
	stopLive(); stopCoach(); if (UI.sheet && UI.sheet.k === "coach") UI.coach = null;
	UI.sheet = null; UI.dw = null; UI.navTo = null; UI.keepScroll = false;
	PG_show(pg, q);
	if (!(o && o.quiet)) render();
	return true;
}
// A tap or a choice made on screen (boot.js's listeners call this): the action runs with PG.tap set, so the drawing it
// asks for knows a person asked for it (render() keeps a table's search box in the keyboard only through other redraws).
function PG_tapAct(el) { const was = PG.tap; PG.tap = true; try { act(el.dataset.a, el.dataset, el); } finally { PG.tap = was; } }
ACTS.pg = (d) => { go(d.p, PG_qDec(d.q), { quiet: true }); };
ACTS.pgpick = (d, el) => { PG_set(d.p, d.k, el.value); };
ACTS.pgstep = (d) => {
	const pg = PG_page(d.p) || PG_ADHOC[d.p]; if (!pg) return false;
	const pk = PG_picks(pg).find((x) => x.k === d.k); if (!pk || !pk.opts.length) return false;
	const cur = PG_params(pg, [pk])[pk.k], i = pk.opts.findIndex((y) => String(y[0]) === String(cur)), n = pk.opts.length; let j = i + (+d.d || 0);
	j = pk.wrap ? (j + n) % n : Math.max(0, Math.min(n - 1, j));
	PG_set(d.p, d.k, pk.opts[j][0]);
};
on("load", () => { for (const k of Object.keys(PG_Q)) delete PG_Q[k]; for (const k of Object.keys(TB_S)) { TB_S[k].page = 0; TB_S[k].q = ""; } for (const k of Object.keys(TB_QID)) delete TB_QID[k]; PG_NM.key = ""; });

/* ---------- addresses and Back (the router) ----------
   The address is the part after "#": /<group>/<key>?<pickers>, and ~<kind>:<k>=<v>,... while a pop-up is open (~menu
   for the drawer). Browser history holds one entry for each page visited and at most ONE more on top while anything is
   open over the page. PG_sync() runs after every drawing and brings the address and that top entry in line with the
   screen; PG_pop() answers Back, Forward, the back swipe and an address typed or set by code. */
// Pop-ups a reload (or an address) may bring back, each with the fields it is rebuilt from and nothing else. A feature's
// pop-up joins them with SHEETS[k].addr = true: it must draw from its own short fields alone.
const PG_SH_OK = { player: (s) => (Number.isInteger(s.id) ? { k: "player", id: s.id } : null), season: (s) => (Number.isInteger(s.s) && G.history.some((y) => y.s === s.s) ? { k: "season", s: s.s } : null),
	tlog: (s) => (Number.isInteger(s.tid) && G.teams[s.tid] ? { k: "tlog", tid: s.tid, id: s.tid } : null), sched: () => ({ k: "sched" }), cap: () => ({ k: "cap" }), strat: () => ({ k: "strat" }), settings: () => ({ k: "settings" }), prog: () => (G.prog ? { k: "prog" } : null),
	box: (s) => (Number.isInteger(s.i) && G.log[s.i] && G.log[s.i].b ? { k: "box", i: s.i } : null), gbox: (s) => (Number.isInteger(s.d) && Number.isInteger(s.i) && ((G.sc || {})[s.d] || [])[s.i] ? { k: "gbox", d: s.d, i: s.i, id: s.d + "-" + s.i } : null) };
function PG_shEnc(s) {
	const kv = []; for (const k of Object.keys(s)) { if (k === "k") continue; const v = s[k]; if ((typeof v === "number" && Number.isFinite(v)) || (typeof v === "string" && /^[\w.\-]{1,24}$/.test(v))) kv.push(k + "=" + v); }
	return String(s.k).replace(/[^\w\-]/g, "") + (kv.length ? ":" + kv.join(",") : "");
}
function PG_shDec(str) {
	const i = str.indexOf(":"), k = i < 0 ? str : str.slice(0, i); if (!k || k === "menu") return null;
	const own = Object.prototype.hasOwnProperty.call(PG_SH_OK, k); if (!own && !(SHEETS[k] && SHEETS[k].addr)) return null;
	const s = { k }; for (const kv of (i < 0 ? "" : str.slice(i + 1)).split(",")) { const j = kv.indexOf("="), key = j > 0 ? kv.slice(0, j) : "", v = kv.slice(j + 1); if (/^[a-z][\w]{0,11}$/i.test(key) && key !== "k" && /^[\w.\-]{1,24}$/.test(v)) s[key] = /^-?\d{1,9}$/.test(v) ? +v : v; }
	// A built-in pop-up is rebuilt from its checked fields; a feature that draws it may name a few more short fields to
	// keep (SHEETS[k].keep, for example the player page's section, ["sec"]): they come back as they were written, already
	// checked above as short words or numbers, so the drawing must treat a value it does not know as its default.
	try { const r = own ? PG_SH_OK[k](s) : s; if (r && own && SHEETS[k] && Array.isArray(SHEETS[k].keep)) for (const f of SHEETS[k].keep) if (f !== "k" && s[f] != null) r[f] = s[f]; return r; } catch (e) { return null; }
}
// What the address should be for the screen as it is.
function PG_now() {
	if (!G) return { pid: "", page: "", over: "" };
	const pg = PG_here(), g = PG_tab(UI.tab) || PG_GROUPS[0], pid = pg ? pg.id : g.k; let q = "";
	try { q = pg ? PG_query(pg) : ""; } catch (e) { q = ""; }
	return { pid, page: "/" + pid + (q ? "?" + q : ""), over: UI.dw ? "~menu" : UI.sheet && !G.fired ? "~" + PG_shEnc(UI.sheet) : "" };
}
// "#/league/standings?g=all~player:id=4" -> { pid, q, sheet }
function PG_parse(hash) {
	let h = String(hash || "").replace(/^#/, ""); if (h[0] !== "/") return null;
	let sh = ""; const t = h.indexOf("~"); if (t >= 0) { sh = h.slice(t + 1); h = h.slice(0, t); }
	const qi = h.indexOf("?"), path = (qi < 0 ? h : h.slice(0, qi)).slice(1).replace(/\/+$/, ""), q = PG_qDec(qi < 0 ? "" : h.slice(qi + 1));
	const pid = PG_page(path) ? path : PG_group(path) ? (PG_group(path).f ? path + "/" + PG_group(path).def : path) : "";
	return { pid, q, sheet: sh };
}
// Puts a parsed address on screen (state only; the caller draws).
function PG_apply(a, withSheet) {
	const pg = PG_page(a.pid) || PG_page("home"); if (!pg) return false;
	if (pg.draw) PG_Q[pg.id] = {};
	PG_show(pg, a.q);
	UI.sheet = null; UI.dw = null; UI.shStack = []; UI.navTo = null;
	if (withSheet && a.sheet) { const s = PG_shDec(a.sheet); if (s) { UI.sheet = s; PG.chk = true; } }
	return true;
}
const PG_histOK = () => !PG.off && typeof history !== "undefined" && history && typeof history.pushState === "function" && typeof history.replaceState === "function";
// One history call, checked: a browser may refuse it (too many in a short time). Refused: the address lags until the next drawing.
function PG_hist(kind, addr, over, pid) {
	if (!PG_histOK()) return false;
	const n = kind === "push" ? PG.i + 1 : PG.i, st = { hg: 1, i: n, o: over ? 1 : 0 };
	try {
		const url = addr ? "#" + addr : location.pathname + location.search;
		if (kind === "push") { const cur = history.state; if (cur && cur.hg === 1 && !cur.o) history.replaceState(Object.assign({}, cur, { y: Math.round(PG.y) || 0 }), ""); history.pushState(st, "", url); }
		else history.replaceState(st, "", url);
	} catch (e) { return false; }
	const got = history.state; if (!got || got.hg !== 1 || got.i !== n || !!got.o !== !!over) return false;
	PG.i = n; PG.over = !!over; PG.addr = addr; PG.pid = pid; return true;
}
// A pop-up or the drawer closed while the page stayed: step back off its entry. The answer (popstate) comes a moment later.
function PG_back() {
	PG.over = false; PG.addr = null;
	if (typeof history.back !== "function") return;
	PG.wait = 1; clearTimeout(PG.waitT);
	try { history.back(); } catch (e) { PG.wait = 0; return; }
	// No answer after 0.6 s: if the browser is still on the pop-up's entry the step back has not happened yet (a busy
	// phone), so keep waiting, up to about 4 s. Writing an entry now would let the late step back land on whatever was
	// opened in the meantime and close it. Only when the step is done, or never comes, does the address catch up.
	let n = 0;
	const late = () => {
		if (!PG.wait) return;
		const st = history.state;
		if (st && st.hg === 1 && st.o && ++n <= 12) { PG.waitT = setTimeout(late, 300); return; }
		PG.wait = 0; PG_sync();
	};
	PG.waitT = setTimeout(late, 600);
}
function PG_sync() {
	if (!PG_histOK() || PG.wait) return;
	// A season auto-played in one go draws the draft, re-signing, free agency and Home on its way, screens nobody sees:
	// they get no entries (five a season would bury the page Back should return to). The drawing after it brings the
	// address in line.
	if (typeof AUTO !== "undefined" && AUTO.on) return;
	if (PG.chk) { PG.chk = false; if (UI.sheet && typeof document.querySelector === "function" && !document.querySelector(".sheet")) UI.sheet = null; } // a pop-up from an address that draws nothing is not open
	const now = PG_now(), full = now.page + now.over, has = !!now.over;
	if (PG.bootBack) { PG.bootBack = false; return PG_back(); }
	if (PG.addr === full && PG.over === has) { PG.fix = false; return; }
	if (PG.addr == null || PG.fix) { // the entry we are on is to be rewritten (the first drawing, after a Back, an address put on screen)
		PG.fix = false;
		if (has && !PG.over) { PG_hist("replace", now.page, false, now.pid); PG_hist("push", full, true, now.pid); }
		else PG_hist("replace", full, has, now.pid);
	} else if (PG.over && !has) {
		if (now.pid !== PG.pid) PG_hist("replace", full, false, now.pid); // a row of the menu, a button in a pop-up that goes to a page: its entry becomes the page's
		else PG_back();
	} else if (!PG.over && has) { if (now.pid !== PG.pid) PG_hist("push", now.page, false, now.pid); PG_hist("push", full, true, now.pid); }
	else if (!has && now.pid !== PG.pid) PG_hist("push", full, false, now.pid);
	else PG_hist("replace", full, has, now.pid);
}
function PG_pop() {
	const st = typeof history !== "undefined" ? history.state : null, mine = !!(st && st.hg === 1), raw = String(location.hash || "").replace(/^#/, "");
	if (PG.wait) { PG.wait = 0; clearTimeout(PG.waitT); if (mine) PG.i = st.i; PG.addr = null; PG_sync(); return; } // our own step back
	if (mine && st.i === PG.i && raw === (PG.addr || "")) return; // nothing moved (popstate and hashchange both report one change)
	const dir = !mine ? "new" : st.i < PG.i ? "back" : "fwd", hadOver = PG.over;
	if (!G) { if (mine) PG.i = st.i; PG.over = false; PG.addr = null; return; }
	if (dir === "new") { // an address typed, or set by code: a new entry the browser has already made
		if (PG_locked()) { PG.wait = 1; clearTimeout(PG.waitT); try { history.back(); } catch (e) { PG.wait = 0; } PG.waitT = setTimeout(() => { PG.wait = 0; }, 600); return; }
		const a = PG_parse(raw); PG.i += 1; PG.over = false; PG.addr = null; PG.fix = true;
		stopLive(); stopCoach(); if (UI.sheet && UI.sheet.k === "coach") UI.coach = null;
		PG_apply(a || { pid: "home", q: {}, sheet: "" }, true); UI.keepScroll = false; render(); return;
	}
	PG.i = st.i;
	if (hadOver && dir === "back") { // Back with the drawer or a pop-up open
		PG.over = false; PG.addr = null;
		if (PG_locked()) { PG_sync(); if (UI.sheet && UI.sheet.k === "coach") toast("Finish the game first: play it out, or tap Sim to the end."); return; } // the game or the sim stays; its entry is put back
		if (UI.dw) { PG_dwClose(true); PG_sync(); return; }
		if (UI.sheet) { act((UI.shStack || []).length ? "shback" : "close", {}); return; }
		PG_sync(); return;
	}
	if (PG_locked()) { PG.over = false; PG.addr = null; PG_sync(); return; }
	// From one page to another.
	const a = PG_parse(raw) || { pid: "home", q: {}, sheet: "" };
	stopLive(); stopCoach(); if (UI.sheet && UI.sheet.k === "coach") UI.coach = null;
	PG_apply(a, !!st.o);
	if (st.o && !UI.sheet) { PG.over = false; PG.addr = null; UI.keepScroll = false; render(); PG_back(); return; } // an entry of a pop-up that cannot come back: step off it
	PG.over = !!st.o; PG.addr = raw; PG.pid = a.pid; PG.fix = true;
	UI.keepScroll = false; render();
	if (!st.o && st.y && typeof window.scrollTo === "function") window.scrollTo(0, st.y);
}
// At startup, before the first drawing: the address the page was loaded with (a reload stays where you were).
function PG_boot() {
	try { if ("scrollRestoration" in history) history.scrollRestoration = "manual"; } catch (e) { /* not there: nothing to do */ }
	if (!PG_histOK()) return;
	const st = history.state, mine = !!(st && st.hg === 1), raw = String(location.hash || "").replace(/^#/, "");
	PG.i = mine ? st.i : 0; PG.over = false; PG.addr = null;
	if (!G) return;
	const a = PG_parse(raw); if (!a) return;
	PG_apply(a, true);
	if (UI.sheet && mine && st.o) { PG.over = true; PG.addr = raw; PG.pid = a.pid; PG.fix = true; }
	else if (!UI.sheet && mine && st.o) PG.bootBack = true; // loaded on the entry of a pop-up that cannot come back
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function") { window.addEventListener("popstate", PG_pop); window.addEventListener("hashchange", PG_pop); }

/* ---------- the drawer ----------
   The menu: a panel that slides in from the left over whatever is on screen. app.js's navigation section builds its
   list (navList); this file opens and closes it, folds its groups and follows a finger that swipes it away.
   UI.dw is an object while it is open. Opening and closing do not redraw the page behind it. */
const PG_LS = "hardwoodgm:shell"; // this viewer's conveniences on this device: { fold: { group: 1 }, per: { table: n } }
let PG_lsv = null;
function PG_ls() { if (PG_lsv) return PG_lsv; let v = null; try { v = JSON.parse(localStorage.getItem(PG_LS) || "null"); } catch (e) { v = null; } PG_lsv = v && typeof v === "object" ? v : {}; PG_lsv.fold = PG_lsv.fold && typeof PG_lsv.fold === "object" ? PG_lsv.fold : {}; PG_lsv.per = PG_lsv.per && typeof PG_lsv.per === "object" ? PG_lsv.per : {}; return PG_lsv; }
function PG_lsSave() { try { localStorage.setItem(PG_LS, JSON.stringify(PG_ls())); } catch (e) { /* no room or no storage: it is only a convenience */ } }
function PG_drawer(still) {
	UI.navRows = navRows(); // worked out once for each drawing of the menu; typing filters these
	return `<div class="dw${still ? " still" : ""}" data-a="dwclose"><nav class="dw-p" role="dialog" aria-modal="true" aria-label="Menu: every page of the game"><div class="nav-top"><input type="text" id="navq" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="40" placeholder="Find a page, a player or a team" aria-label="Find a page, a player or a team" value="${esc(UI.navQ || "")}"><button class="shb" data-a="navclear">Clear</button><button class="shb dw-x" data-a="dwclose">Close</button></div><div id="navlist" class="nav-list">${navList()}</div></nav></div>`;
}
const PG_dwEl = () => (typeof document.querySelector === "function" ? document.querySelector(".dw") : null);
const PG_dwY = () => { const p = typeof document.querySelector === "function" ? document.querySelector(".dw-p") : null; return p ? p.scrollTop : 0; };
// Opens it in place: the page behind is not drawn again.
function PG_dwOpen() {
	const app = $("#app"), old = PG_dwEl(); if (old) old.remove();
	if (!app || typeof app.insertAdjacentHTML !== "function") return render();
	app.insertAdjacentHTML("beforeend", PG_drawer(false)); PG_dwTouch(); PG_sync();
}
function PG_dwClose(quiet) {
	UI.dw = null; const el = PG_dwEl();
	if (el) { const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches; if (calm) el.remove(); else { el.classList.add("out"); el.style.pointerEvents = "none"; setTimeout(() => el.remove(), 170); } }
	if (!quiet) PG_sync();
}
ACTS.dwclose = () => { PG_dwClose(); return false; };
ACTS.dwfold = (d, el) => {
	const f = PG_ls().fold, shut = !f[d.k]; if (shut) f[d.k] = 1; else delete f[d.k]; PG_lsSave();
	if (el && el.setAttribute) { el.setAttribute("aria-expanded", String(!shut)); const g = el.nextElementSibling; if (g) g.hidden = shut; }
	return false;
};
// A finger that drags the panel to the left takes it along; let go past a third of the way (or with a flick) and it closes.
function PG_dwTouch() {
	const el = PG_dwEl(), p = el && el.querySelector(".dw-p"); if (!p || p.dataset.sw) return; p.dataset.sw = "1";
	let x0 = 0, y0 = 0, t0 = 0, dx = 0, on = 0; // on: 0 not decided, 1 dragging sideways, -1 scrolling
	p.addEventListener("touchstart", (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); dx = 0; on = 0; }, { passive: true });
	p.addEventListener("touchmove", (e) => {
		const t = e.touches[0], mx = t.clientX - x0, my = t.clientY - y0;
		if (!on && (Math.abs(mx) > 10 || Math.abs(my) > 10)) on = Math.abs(mx) > Math.abs(my) * 1.3 && mx < 0 ? 1 : -1;
		if (on === 1) { dx = Math.min(0, mx); p.style.transition = "none"; p.style.transform = `translateX(${dx}px)`; }
	}, { passive: true });
	const end = () => {
		if (on !== 1) return; on = 0; p.style.transition = "";
		if (dx < -p.offsetWidth / 3 || (dx < -40 && Date.now() - t0 < 300)) { NAVQUIET = Date.now() + NAV_QUIET_MS; PG_dwClose(); } else p.style.transform = "";
	};
	p.addEventListener("touchend", end, { passive: true }); p.addEventListener("touchcancel", end, { passive: true });
}

/* ---------- links ----------
   plink(id, name): a player's name that opens his page (any player ever, once the archive answers for those who have
   left). tlink(tid, text, season): a team's short name that opens that team. pglink(page, text, params): a link to a
   page. All return HTML and escape the text themselves. With no id they return the plain escaped text. */
function plink(id, name, cls) { return !PG_can(id) ? esc(name == null ? "" : name) : `<button class="lk${cls ? " " + cls : ""}" data-a="player" data-id="${+id}">${esc(name == null ? "" : name)}</button>`; }
function tlink(tid, text, season) { const t = G && tid != null && tid !== "" ? G.teams[tid] : null; if (!t) return esc(text == null ? "" : text); return `<button class="lk" data-a="viewteam" data-tid="${t.tid}"${season != null ? ` data-s="${+season}"` : ""}>${esc(text == null ? t.ab : text)}</button>`; }
// A team's badge and short name as one link (a bracket, a list of teams).
function tbadge(tid, size) { const t = G && G.teams[tid]; return t ? `<button class="lk team" data-a="viewteam" data-tid="${t.tid}">${badge(t, size || 22)}<span>${esc(t.ab)}</span></button>` : ""; }
// The team that has this short name now (history rows keep the short name a team had then; a team that has moved since
// is not found, and its name stays plain text).
function PG_tid(ab) { if (!G || ab == null) return null; const t = G.teams.find((x) => x.ab === ab); return t ? t.tid : null; }
// Can this player's page be opened: he is in the league, or the archive knows him.
function PG_can(id) { if (id == null || id === "" || !Number.isFinite(+id) || !G) return false; try { PG_names(); return PG_NM.ids.has(+id) || PG_archHas(+id); } catch (e) { return false; } }
function pglink(id, text, q) { const pg = PG_page(id); return pg ? `<button class="lk" data-a="pg" data-p="${esc(id)}"${q ? ` data-q="${esc(PG_qEnc(q))}"` : ""}>${esc(text == null ? PG_txt(pg, "name") : text)}</button>` : esc(text == null ? "" : text); }
// Names that are only text in the league's records (history rows, the Hall of Fame, records, news): the id of the
// player with exactly that name, when one and only one is known. Players in the league first; with the archive, also
// everyone who has left.
const PG_NM = { key: "", map: null, ids: null, max: 1, at: -1 };
function PG_names() {
	if (PG_NM.at === PG.draw && PG_NM.map && PG_NM.key) return PG_NM.map; // asked many times in one drawing: looked at once
	const gone = PG_gone(), key = G.id + "|" + G.season + "|" + G.phase + "|" + G.players.length + "|" + gone.length; PG_NM.at = PG.draw;
	if (PG_NM.key === key && PG_NM.map) return PG_NM.map;
	const m = new Map(), put = (n, id) => { if (!n) return; m.set(n, m.has(n) && m.get(n) !== id ? null : id); }; let max = 1;
	const ids = new Set(); for (const p of G.players) { ids.add(p.id); put(p.n, p.id); const w = p.n.split(" ").length; if (w > max) max = w; }
	const old = new Map(); for (const x of gone) if (x && x.n != null && x.id != null && !m.has(x.n)) old.set(x.n, old.has(x.n) ? null : x.id); // two former players of one name: neither is linked by name
	for (const [n, id] of old) { m.set(n, id); const w = String(n).split(" ").length; if (w > max) max = w; }
	PG_NM.key = key; PG_NM.map = m; PG_NM.ids = ids; PG_NM.max = Math.min(max, 5); return m;
}
function PG_pid(name) { try { const id = PG_names().get(String(name)); return id == null ? null : id; } catch (e) { return null; } }
// A name as a link when the league knows whose it is, else as plain text.
function pname(name) { return plink(PG_pid(name), name); }
// A list of names ("A, B, C") with each known one a link. A comma stays on the line of the name before it.
function pnames(list) { const a = list || []; return a.map((n, i) => (i < a.length - 1 ? `<span class="lk-w">${pname(n)},</span>` : pname(n))).join(" "); }
// A line of text (a news line) with every known player's name in it made a link. The text is escaped here.
function PG_linkText(text) {
	let m; try { m = PG_names(); } catch (e) { return esc(text); }
	const words = String(text).split(" "), out = []; let i = 0;
	while (i < words.length) {
		let hit = 0, id = null, nm = "", tail = "";
		if (/^[A-ZÀ-Þ]/.test(words[i])) for (let n = Math.min(PG_NM.max, words.length - i); n >= 2 && !hit; n--) {
			const raw = words.slice(i, i + n).join(" "), t = /[.,;:!?)]+$/.exec(raw), base = t ? raw.slice(0, t.index) : raw;
			for (const cand of [raw, base, base.replace(/['’]s$/, "")]) { const v = m.get(cand); if (v != null) { hit = n; id = v; nm = cand; tail = raw.slice(cand.length); break; } }
		}
		if (hit) { out.push(tail ? `<span class="lk-w">${plink(id, nm)}${esc(tail)}</span>` : plink(id, nm)); i += hit; } else { out.push(esc(words[i])); i++; }
	}
	return out.join(" ");
}
// The archive (Stage 28a, archive.js), when it is loaded. Every use is guarded: without it the shell shows the season
// being played and the players in the league, and nothing else changes. What is called: ARCH.seasons() -> [{ s }],
// ARCH.gone() -> everyone who has left [{ id, n, first, last, hof, c: [games, points, ...] }] (undefined while it is
// read; the archive draws the screen again when it has arrived), ARCH.who(id) -> one player ever, ARCH.players(S) ->
// { R, O, part } with rows [pid, tid, gs, ...17 stats], ARCH.ab(S, tid), ARCH.keptLine().
const PG_arch = () => (typeof ARCH !== "undefined" && ARCH ? ARCH : null);
function PG_gone() { const A = PG_arch(); try { const g = A && typeof A.gone === "function" ? A.gone() : null; return Array.isArray(g) ? g : []; } catch (e) { return []; } }
function PG_archHas(id) { const A = PG_arch(); try { return !!(A && typeof A.who === "function" && A.who(id)); } catch (e) { return false; } }

/* ---------- the top of a page: its name, its pickers, its see-also line ----------
   pickRow(page) draws the page's name and, on the same line, its pickers: native selects (the phone's own wheel),
   44 px tall, with previous / next arrows where the list is in an order (teams go round, seasons stop at the ends).
   Changing one sets PG_Q[page][key], draws the page again in place and rewrites the address. The shell calls it for
   every page with `draw`; any other screen may call it too with an object of its own:
     const me = { id: "x/compare", name: "Compare", pickers: [{ pick: "team", all: "All teams" }, "season"] };
     html = pickRow(me) + mine(PG_params(me));
   seeAlso(page, P) is the line of links under it; team and season carry over to the pages it names. */
const PG_ADHOC = Object.create(null);
function pickRow(page, P) {
	const pg = typeof page === "string" ? PG_page(page) : page; if (!pg) return "";
	if (!PG_page(pg.id)) PG_ADHOC[pg.id] = pg;
	const picks = PG_picks(pg), id = esc(pg.id); P = P || PG_params(pg, picks);
	const one = (pk) => {
		const i = pk.opts.findIndex((y) => String(y[0]) === String(P[pk.k])), n = pk.opts.length, word = String(pk.label || pk.k), low = word.charAt(0).toLowerCase() + word.slice(1);
		// The closed picker shows its choice as text of our own (as wide as the words, the short form when a choice has
		// one); the real select lies over it, unseen, so a tap opens the phone's own wheel.
		const cur = i < 0 ? null : pk.opts[i], sel = `<span class="pk-m"><span class="pk-v">${esc(cur ? (cur[2] != null ? cur[2] : cur[1]) : "")}<i class="pk-c" aria-hidden="true"></i></span><select data-a="pgpick" data-p="${id}" data-k="${esc(pk.k)}" aria-label="${esc(word)}">${pk.opts.map((y, j) => `<option value="${esc(y[0])}"${j === i ? " selected" : ""}>${esc(y[1])}</option>`).join("")}</select></span>`;
		if (!pk.arrows) return `<span class="pk">${sel}</span>`;
		const arrow = (d, ch, w) => `<button class="pk-a" data-a="pgstep" data-p="${id}" data-k="${esc(pk.k)}" data-d="${d}" aria-label="${w} ${esc(low)}"${n < 2 || (!pk.wrap && (d < 0 ? i <= 0 : i >= n - 1)) ? " disabled" : ""}>${ch}</button>`;
		return `<span class="pk pk-arr">${arrow(-1, "‹", "Previous")}${sel}${arrow(1, "›", "Next")}</span>`;
	};
	// (A picker with hide: true is not drawn: the page chooses its value in its own way, and the picker only carries
	// it, checked against its choices, in the address and in PG_Q. Compare's two players are such pickers.)
	return `<div class="pg-head" data-pg="${id}"><div class="pg-row"><h2 class="d pg-name">${esc(PG_txt(pg, "name"))}</h2>${picks.filter((pk) => !pk.hide && (pk.opts.length > 1 || pk.k === "s")).map(one).join("")}</div>${seeAlso(pg, P)}</div>`;
}
function seeAlso(page, P) {
	const pg = typeof page === "string" ? PG_page(page) : page; if (!pg) return "";
	let list = pg.also; try { if (typeof list === "function") list = list(P || {}); } catch (e) { featureFailed("page " + pg.id, e); list = null; }
	const keep = {}; if (P && P.t != null && P.t !== "all") keep.t = P.t; if (P && P.s != null && G && +P.s !== G.season) keep.s = P.s;
	const out = (list || []).map((x) => { const a = Array.isArray(x) ? x : [x], to = PG_page(a[0]); return !to || PG_when(to) === false ? "" : pglink(a[0], a[1], Object.assign({}, keep, a[2] || {})); }).filter(Boolean);
	return out.length ? `<p class="pg-also"><span>See also</span> ${out.join('<i aria-hidden="true"> · </i>')}</p>` : "";
}

/* ---------- the table kit ----------
   tbl(cfg) returns the HTML of one table that sorts, pages and searches by itself:
     id      a name for this table; its sort, page, rows per page and search are remembered under it while the game is open
     cols    [{ k, t, v, dp, fmt, html, sv, tip, cls, sort }]
               k     the column's key (the sort is remembered by key, so views that share a column keep the sort)
               t     the heading
               v     (row) => the value: a number or text; null, undefined or NaN draws as "–" and sorts last either way
               dp    decimals for a number;  fmt (value, row) => HTML instead
               html  (row, rank) => the cell's HTML (the first column: a name with a link); then sv (row) => what to sort by
               tip   what the heading means (the heading's title);  cls a class for the column's cells;  sort: false = not sortable
               text  true for a column of words: its first tap sorts A to Z;  dir  1 or -1: the first tap's direction, when
                     the usual one (numbers largest first) is wrong for it (a place in the standings: 1st on top)
     rows    any array; the kit never changes it
     sort    the key of the column to start sorted by;  dir  1 smallest first, -1 largest first (default: numbers
             largest first, text A to Z). Tapping a heading sorts by it; tapping again turns it round (an arrow shows which).
     per     rows per page to start with: 10, 25, 50 or 0 for all (default 10);  pager: false = always every row, no choice
     find    (row) => the text the search box looks in (default: the first column's sv); false = no search box
     findWord  the search box's placeholder;  qid  a name shared by tables that are views of one list (Player stats per
             game, totals, ...): what is typed in the search box of one is there in the next one drawn
     tap     (row) => { a: "player", id: 5 }: what a tap on the row does (data-a and its data)
     tint    (row) => "me" | "hof" | "": the row's tint; a one-line legend names the tints that occur
     rowCls  (row, rank) => more classes for the row;  empty: the line shown when there are no rows
   Sorting, turning a page, rows per page and typing in the search box draw only the table again (TB_paint), never the
   page: with 600 rows only the visible page is built. Example:
     tbl({ id: "champs", sort: "w", cols: [{ k: "n", t: "Team", html: (r) => tlink(r.tid), sv: (r) => r.ab }, { k: "w", t: "Wins", v: (r) => r.w }],
           rows: G.teams, tap: (r) => ({ a: "viewteam", tid: r.tid }), tint: (r) => (r.tid === G.userTid ? "me" : "") }) */
const TB = Object.create(null), TB_S = Object.create(null), TB_QID = Object.create(null), TB_PER = [10, 25, 50, 0], TB_TINT = { me: "Your team", hof: "In the Hall of Fame" };
const TB_can = (c) => c.sort !== false && !!(c.sv || c.v);
const TB_bad = (v) => v == null || (typeof v === "number" && !Number.isFinite(v));
const TB_dir = (c) => c.dir || (c.text ? 1 : -1); // which way a column sorts on its first tap
function TB_state(cfg) {
	let st = TB_S[cfg.id];
	if (!st) { const per = PG_ls().per[cfg.id]; st = TB_S[cfg.id] = { k: null, dir: 0, page: 0, per: TB_PER.includes(per) ? per : TB_PER.includes(cfg.per) ? cfg.per : 10, q: "" }; }
	if (!cfg.cols.some((c) => c.k === st.k && TB_can(c))) { const d = cfg.cols.find((c) => c.k === cfg.sort && TB_can(c)); st.k = d ? d.k : null; st.dir = d ? cfg.dir || TB_dir(d) : 0; }
	return st;
}
// The rows in the chosen order, each with its place in that order, then only those the search box asks for.
function TB_rows(cfg, st) {
	const rows = cfg.rows || [], col = cfg.cols.find((c) => c.k === st.k); let ord = rows.map((r, i) => i);
	if (col) {
		const f = col.sv || col.v, vals = rows.map((r) => { try { return f(r); } catch (e) { return null; } });
		ord.sort((a, b) => { const x = vals[a], y = vals[b], bx = TB_bad(x), by = TB_bad(y); if (bx || by) return bx && by ? a - b : bx ? 1 : -1; const c = typeof x === "string" || typeof y === "string" ? String(x).localeCompare(String(y)) : x - y; return c * st.dir || a - b; });
	}
	let list = ord.map((i, n) => ({ r: rows[i], n: n + 1 }));
	const q = navNorm(st.q).trim();
	if (q && cfg.find !== false) { const c0 = cfg.cols[0], text = cfg.find || ((r) => (c0.sv ? c0.sv(r) : c0.v ? c0.v(r) : "")), ws = q.split(/\s+/); list = list.filter((x) => { let t = ""; try { t = navNorm(text(x.r)); } catch (e) { t = ""; } return ws.every((w) => t.includes(w)); }); }
	return list;
}
function TB_cell(c, r, n, on) {
	if (c.html) return c.html(r, n);
	let v = null; try { v = c.v(r); } catch (e) { v = null; }
	const h = TB_bad(v) ? "–" : c.fmt ? c.fmt(v, r) : typeof v === "number" ? (c.dp != null ? v.toFixed(c.dp) : String(v)) : esc(v);
	return on ? `<b>${h}</b>` : h;
}
function TB_box(cfg, st) {
	const id = esc(cfg.id), list = TB_rows(cfg, st), n = list.length, all = cfg.pager === false || !st.per, per = all ? Math.max(1, n) : st.per, pages = Math.max(1, Math.ceil(n / per));
	st.page = Math.max(0, Math.min(pages - 1, st.page || 0));
	const from = st.page * per, show = list.slice(from, from + per);
	const head = `<tr>${cfg.cols.map((c) => `<th${c.cls || TB_can(c) ? ` class="${[TB_can(c) ? "ths" : "", c.cls || ""].filter(Boolean).join(" ")}"` : ""}>${TB_can(c) ? `<button class="thb" data-a="tbsort" data-id="${id}" data-k="${esc(c.k)}" aria-pressed="${st.k === c.k}"${c.tip ? ` title="${esc(c.tip)}"` : ""}>${esc(c.t)}${st.k === c.k ? (st.dir > 0 ? " ▲" : " ▼") : ""}</button>` : esc(c.t)}</th>`).join("")}</tr>`;
	const body = show.map(({ r, n: rank }) => {
		const tap = cfg.tap ? cfg.tap(r) : null, cls = [cfg.tint ? cfg.tint(r) : "", cfg.rowCls ? cfg.rowCls(r, rank) : ""].filter(Boolean).join(" ");
		return `<tr${tap ? Object.keys(tap).map((k) => ` data-${k}="${esc(tap[k])}"`).join("") : ""}${cls ? ` class="${cls}"` : ""}>${cfg.cols.map((c) => `<td${c.cls ? ` class="${c.cls}"` : ""}>${TB_cell(c, r, rank, st.k === c.k)}</td>`).join("")}</tr>`;
	}).join("");
	let pager = "";
	if (pages > 1) {
		const cur = st.page, nums = [...new Set([0, cur - 1, cur, cur + 1, pages - 1].filter((p) => p >= 0 && p < pages))], btn = (p, t, l, off) => `<button class="tb-p${t !== "‹" && t !== "›" && p !== cur && p !== 0 && p !== pages - 1 ? " tb-nb" : ""}" data-a="tbpage" data-id="${id}" data-k="${p}" aria-label="${l}"${off ? " disabled" : ""}${p === cur && t !== "‹" && t !== "›" ? ' aria-current="page"' : ""}>${t}</button>`;
		// The two arrows sit at the two ends of the line and never move, whatever page numbers lie between them: tapping
		// "next" (or "before") again and again always finds the arrow under the finger.
		pager = `<div class="tb-pg">${btn(cur - 1, "‹", "Page before", cur <= 0)}<span class="tb-nums">${nums.map((p, i) => (i && p - nums[i - 1] > 1 ? '<span class="tb-gap" aria-hidden="true">…</span>' : "") + btn(p, String(p + 1), "Page " + (p + 1))).join("")}</span>${btn(cur + 1, "›", "Next page", cur >= pages - 1)}</div>`;
	}
	const tints = cfg.tint ? [...new Set((cfg.rows || []).map((r) => cfg.tint(r)).filter((t) => TB_TINT[t]))] : [];
	const leg = tints.length ? `<p class="note tb-leg">${tints.map((t) => `<span class="tb-key ${t}"></span> ${TB_TINT[t]}`).join(" &nbsp; ")}</p>` : "";
	const none = `<p class="mute tb-none">${esc(n || !st.q ? cfg.empty || "Nothing to show yet." : `Nothing here matches “${st.q}”.`)}</p>`;
	// A last page with fewer rows keeps the height of a full one, so the page buttons under it stay where they are
	// (ten rows a page only: with 25 or 50 the empty space would be longer than the screen).
	const fill = pages > 1 && per <= 10 && show.length < per ? `<div class="tb-fill" style="height:${(per - show.length) * (st.rh || 45)}px" aria-hidden="true"></div>` : "";
	return `${n ? `<div class="scroll"><table class="tb-t">${head}${body}</table>${fill}</div>` : none}${n && cfg.pager !== false ? `<div class="tb-foot"><span class="tb-n">${from + 1}–${Math.min(n, from + per)} of ${n}</span>${pager}</div>` : ""}${n ? leg : ""}`;
}
function tbl(cfg) {
	TB[cfg.id] = cfg; const st = TB_state(cfg), id = esc(cfg.id);
	// Tables that are views of one list (the same qid) share what is typed in the search box: the one drawn now takes
	// over the words of the one drawn before it.
	if (cfg.qid != null) { const last = TB_QID[cfg.qid], ls = last != null && last !== cfg.id ? TB_S[last] : null; if (ls && ls.q !== st.q) { st.q = ls.q; st.page = 0; } TB_QID[cfg.qid] = cfg.id; }
	const find = cfg.find !== false ? `<input type="text" class="tb-q" id="tbq-${id}" data-tbq="${id}" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="30" placeholder="${esc(cfg.findWord || "Find in this table")}" aria-label="${esc(cfg.findWord || "Find in this table")}" value="${esc(st.q)}">` : "";
	const per = cfg.pager !== false ? `<label class="tb-per"><span>Rows</span><select data-a="tbper" data-id="${id}" aria-label="Rows on a page">${TB_PER.map((p) => `<option value="${p}"${st.per === p ? " selected" : ""}>${p || "All"}</option>`).join("")}</select></label>` : "";
	let box; try { box = TB_box(cfg, st); } catch (e) { featureFailed("table " + cfg.id, e); box = '<p class="note">This table could not be shown.</p>'; }
	return `<div class="tb" data-tb="${id}">${find || per ? `<div class="tb-bar">${find}${per}</div>` : ""}<div class="tb-box">${box}</div></div>`;
}
// What a table is sorted by now: { k, dir, page, per, q } (a page may draw something that depends on it).
function tblState(id) { return TB_S[id] || null; }
// Draws one table again in place (its sideways scroll stays where it was).
function TB_paint(id, top) {
	const cfg = TB[id], st = TB_S[id], el = cfg && st && typeof document.querySelector === "function" ? document.querySelector(`[data-tb="${String(id).replace(/"/g, "")}"] .tb-box`) : null; if (!el) return;
	const sc = el.querySelector(".scroll"), x = sc ? sc.scrollLeft : 0, pg0 = top ? el.querySelector(".tb-pg") : null, y0 = pg0 ? pg0.getBoundingClientRect().top : null;
	try { el.innerHTML = TB_box(cfg, st); } catch (e) { featureFailed("table " + id, e); return; }
	const ns = el.querySelector(".scroll"); if (ns && x) ns.scrollLeft = x;
	const row = el.querySelector("table tr + tr"); if (row && row.offsetHeight) st.rh = row.offsetHeight; // a row's height, for the space under a short last page
	// After a page turn. A short table (ten rows) stays where it is: the page buttons stay under the finger, so tapping
	// "next" again and again works, also on the last page (it keeps a full page's height; should the buttons move all
	// the same, the screen follows them). A long one (more than a screen and a half between the bars) starts at its
	// top, since its first rows are far above; the buttons then move away, so taps are ignored for a moment (a second
	// quick tap would land on a row that has just come under the finger and open that player).
	if (top) {
		const bar = $(".top"), sub = $("main > .subnav"), tabs = $(".tabs"), lim = (bar ? bar.offsetHeight : 0) + (sub ? sub.offsetHeight : 0) + 8, box = el.parentNode.getBoundingClientRect(), room = window.innerHeight - lim - (tabs ? tabs.offsetHeight : 0);
		if (box.top < lim && box.height > 1.5 * room) { window.scrollBy(0, box.top - lim); NAVQUIET = Date.now() + NAV_QUIET_MS; }
		else { const pg1 = el.querySelector(".tb-pg"), d = y0 != null && pg1 ? pg1.getBoundingClientRect().top - y0 : 0; if (d) { window.scrollBy(0, d); const left = pg1.getBoundingClientRect().top - y0; if (Math.abs(left) > 4) NAVQUIET = Date.now() + NAV_QUIET_MS; } } // (the page's end may not let the screen follow all the way)
	}
}
ACTS.tbsort = (d) => { const cfg = TB[d.id], st = TB_S[d.id], c = cfg && st && cfg.cols.find((x) => x.k === d.k); if (!c) return false; if (st.k === c.k) st.dir = -st.dir || -1; else { st.k = c.k; st.dir = TB_dir(c); } st.page = 0; TB_paint(d.id); return false; };
ACTS.tbpage = (d) => { const st = TB_S[d.id]; if (!st) return false; st.page = Math.max(0, +d.k || 0); TB_paint(d.id, true); return false; };
ACTS.tbper = (d, el) => { const st = TB_S[d.id], v = +el.value; if (!st || !TB_PER.includes(v)) return false; st.per = v; st.page = 0; PG_ls().per[d.id] = v; PG_lsSave(); TB_paint(d.id); return false; };
// Typing in a table's search box filters its rows at once; the box keeps the keyboard because only the table is drawn again.
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
	document.addEventListener("input", (e) => { const i = e.target, id = i && i.dataset ? i.dataset.tbq : null; if (id == null || !TB_S[id]) return; TB_S[id].q = String(i.value || "").slice(0, 30); TB_S[id].page = 0; TB_paint(id); });
	document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target && e.target.dataset && e.target.dataset.tbq != null) e.target.blur(); });
}

/* ---------- the built-in screens as pages ----------
   Drawn by app.js as before; registered here so each has an address, a chip and a place in the drawer. Their menu
   rows are the ones app.js has always had (nav: false). */
for (const [id, name, ord, more] of [
	["home", "Home", 0], ["team/roster", "Roster", 0],
	["league/scores", "Scores", 10], ["league/teams", "Teams", 20], ["league/awards", "Awards", 40], ["league/playoffs", "Playoffs", 50], ["league/history", "History", 60],
	["players/resign", "Re-sign", 5, { chipWhen: () => G.phase === "resign" }], ["players/fa", "Free agents", 10], ["players/trade", "Trade", 20],
	["players/draft", () => (G.phase === "draft" ? "Draft" : "Scouting"), () => (G.phase === "draft" ? 0 : 30)],
	...MORE.map(([k, l], i) => ["office/" + k, l, i * 10])]) addPage(Object.assign({ id, name, ord, nav: false }, more || {}));

/* ---------- Stats > Player stats and Player ratings ----------
   The current season comes straight from the league (p.s, or p.ls in the offseason; p.ps for the playoffs). Other
   seasons come from the archive when it is there (PG_archSeason); until then the season picker lists only this one. */
const PG_VIEWS = [["pg", "Per game"], ["tot", "Totals"], ["p36", "Per 36 minutes"], ["adv", "Advanced"]];
// Are there playoff numbers for the season the page is on (this season: from the league; another: from the archive)?
function PG_hasPO() {
	const s = +((PG_Q["stats/players"] || {}).s || G.season);
	if (s === G.season || !PG_seasons().includes(s)) return G.players.some((p) => p.ps && p.ps[0] > 0);
	try { const A = PG_arch(), T = A && typeof A.players === "function" ? A.players(s) : null; return !!(T && T.O && T.O.length); } catch (e) { return false; }
}
function PG_statCols(v, A) {
	const per = (i) => (s) => s[i] / s[0], q8 = (s, x) => (s[1] >= 8 * s[0] ? x : null), c = (k, t, f, dp, tip) => ({ k, t, v: (r) => f(r.s), dp, tip });
	const name = { k: "name", t: "Player", text: true, sv: (r) => r.n, html: (r, n) => `<span class="nm">${plink(r.id, n + ". " + r.n)}</span><span class="sub">${r.tid >= 0 ? tlink(r.tid, r.ab, r.sea) : esc(r.ab)}${r.pos ? " · " + esc(r.pos) : ""}</span>` };
	const gp = c("gp", "GP", (s) => s[0], 0, "Games played"), min = c("min", "Min", per(1), 1, "Minutes a game");
	if (v === "tot") return [name, gp, c("tmin", "Min", (s) => Math.round(s[1]), 0, "Minutes"), c("tpts", "Pts", (s) => s[2], 0, "Points"), c("treb", "Reb", (s) => s[3], 0, "Rebounds"), c("torb", "OReb", (s) => s[13], 0, "Offensive rebounds"), c("tast", "Ast", (s) => s[4], 0, "Assists"), c("tstl", "Stl", (s) => s[5], 0, "Steals"), c("tblk", "Blk", (s) => s[6], 0, "Blocks"),
		c("tfgm", "FGM", (s) => s[8], 0, "Shots made"), c("tfga", "FGA", (s) => s[9], 0, "Shots taken"), c("ttpm", "3PM", (s) => s[7], 0, "Threes made"), c("ttpa", "3PA", (s) => s[10], 0, "Threes taken"), c("tftm", "FTM", (s) => s[11], 0, "Free throws made"), c("tfta", "FTA", (s) => s[12], 0, "Free throws taken"), c("ttov", "TO", (s) => s[14], 0, "Turnovers"), c("tpf", "PF", (s) => s[15], 0, "Fouls"), c("tpm", "+/−", (s) => s[16], 0, "Team's points margin while he played")];
	if (v === "p36") return [name, gp, min, ...[["pts", "Pts", 2, "Points"], ["reb", "Reb", 3, "Rebounds"], ["ast", "Ast", 4, "Assists"], ["stl", "Stl", 5, "Steals"], ["blk", "Blk", 6, "Blocks"], ["tpm", "3PM", 7, "Threes made"], ["tov", "TO", 14, "Turnovers"], ["pf", "PF", 15, "Fouls"]].map(([k, t, i, tip]) => c(k, t, (s) => q8(s, 36 * s[i] / s[1]), 1, tip + " per 36 minutes"))];
	if (v === "adv") return [name, gp, min, c("per", "PER", (s) => q8(s, ADV.per(s, A)), 1, "All-round production per minute; 15 is the league average"), c("ewa", "EWA", (s) => ADV.ewa(s, A), 1, "Wins added over a bench-level player"), c("ts", "TS%", (s) => q8(s, ADV.ts(s)), 1, "True shooting"), c("efg", "eFG%", (s) => q8(s, ADV.efg(s)), 1, "Shooting with threes counted one and a half times"), c("usg", "USG%", (s) => q8(s, ADV.usg(s, A)), 1, "Share of the team's plays he uses"),
		c("astp", "AST%", (s) => q8(s, ADV.ast(s, A)), 1, "Share of teammates' baskets he assists"), c("rebp", "REB%", (s) => q8(s, ADV.reb(s, A)), 1, "Share of rebounds he takes"), c("stlp", "STL%", (s) => q8(s, ADV.stl(s, A)), 1, "Share of opponents' plays he ends with a steal"), c("blkp", "BLK%", (s) => q8(s, ADV.blk(s, A)), 1, "Share of opponents' two-point shots he blocks"), c("tovp", "TOV%", (s) => q8(s, ADV.tov(s)), 1, "Turnovers per 100 plays")];
	return [name, gp, min, c("pts", "Pts", per(2), 1, "Points a game"), c("reb", "Reb", per(3), 1, "Rebounds"), c("ast", "Ast", per(4), 1, "Assists"), c("stl", "Stl", per(5), 1, "Steals"), c("blk", "Blk", per(6), 1, "Blocks"), c("tpm", "3PM", per(7), 1, "Threes made"), c("tov", "TO", per(14), 1, "Turnovers"), c("pm", "+/−", per(16), 1, "Team's points margin while he played"),
		c("fgp", "FG%", (s) => (s[9] >= 3 * s[0] ? 100 * s[8] / s[9] : null), 1, "Shots made, of shots taken"), c("tpp", "3P%", (s) => (s[10] >= s[0] ? 100 * s[7] / s[10] : null), 1, "Threes made, of threes taken"), c("ftp", "FT%", (s) => (s[12] >= 1.5 * s[0] ? 100 * s[11] / s[12] : null), 1, "Free throws made"), c("ts", "TS%", (s) => (s[9] >= 3 * s[0] ? 100 * s[2] / (2 * (s[9] + .44 * s[12])) : null), 1, "True shooting"), c("eff", "Eff", (s) => (s[2] + s[3] + s[4] + s[5] + s[6] - (s[9] - s[8]) - (s[12] - s[11]) - s[14]) / s[0], 1, "The box score added up, minus misses and turnovers")];
}
// This season's rows: everyone with a game, [{ id, n, pos, tid, ab, s, p }].
function PG_statRows(po) {
	const st = (p) => (po ? p.ps : off() && p.ls ? p.ls : p.s), out = [];
	for (const p of G.players) { const s = st(p); if (p.tid < -1 || !s || !(s[0] > 0)) continue; out.push({ id: p.id, n: p.n, pos: p.pos, tid: p.tid, ab: p.tid >= 0 ? team(p.tid).ab : "FA", s, p, rook: p.dy === G.season - 1 }); }
	return out;
}
addPage({ id: "stats/players", nav: "leaders", name: "Player stats", ord: 0, hint: "Every player's numbers: tap a column to sort", words: "stats leaders points rebounds assists scoring per game totals",
	pickers: () => ["season", { pick: "team", all: "All teams", arrows: false }, { pick: "phase", opts: PG_hasPO() ? [["r", "Regular season"], ["p", "Playoffs"]] : [["r", "Regular season"]] }, { pick: "view", opts: PG_VIEWS, def: "pg" },
		{ k: "w", label: "Which players", opts: [["q", "Regulars"], ["all", "Everyone"], ["rook", "Rookies"], ["watch", "Watch list"]], def: "q" }],
	also: [["stats/ratings", "Player ratings"], ["league/standings", "Standings"], ["league/teams", "Team stats"], ["league/awards"]],
	draw: (P) => {
		const past = +P.s !== G.season, po = P.ph === "p", old = past ? PG_archRows(+P.s, po, P.t) : null;
		if (past && !old.rows) return `<section><p class="${old.wait ? "note" : "mute"}">${old.wait ? "Loading…" : `Nothing is kept for ${esc(seasonName(+P.s))}.`}</p></section>`;
		const all = past ? old.rows : PG_statRows(po), A = P.v === "adv" ? advCtx(past ? old.all : G.players.map((p) => (po ? p.ps || Z() : off() && p.ls ? p.ls : p.s))) : null;
		const games = (r) => (past ? old.games : off() || r.tid < 0 ? NG() : team(r.tid).w + team(r.tid).l), reg = P.w === "q" && P.t === "all" && !po;
		const rows = all.filter((r) => (past || P.t === "all" || r.tid === +P.t) && (P.w === "rook" ? r.rook : P.w === "watch" ? !!(r.p && r.p.w) : !reg || r.s[0] >= Math.max(1, .6 * games(r))));
		const note = (reg ? "Regulars have played in 60% of their team's games. " : "") + (P.v === "adv" ? "PER rates all-round production per minute, with 15 as the league average. EWA estimates wins added over a bench-level player. USG% is the share of team plays a player uses. Rates need 8 minutes a game." : P.v === "p36" ? "What each player produces per 36 minutes on the floor. Needs 8 minutes a game." : P.v === "tot" ? "Season totals." : "TS% is true shooting; Eff adds up the box score, minus misses and turnovers.");
		return `<section>${tbl({ id: "pstats-" + P.v, qid: "pstats", cols: PG_statCols(P.v, A), rows, sort: P.v === "adv" ? "per" : P.v === "tot" ? "tpts" : "pts", findWord: "Find a player", tap: (r) => (PG_can(r.id) ? { a: "player", id: r.id } : null), tint: (r) => (r.hof ? "hof" : r.tid === G.userTid ? "me" : ""), empty: past ? "Nobody here that season." : po ? "No playoff games have been played yet." : P.w === "watch" ? "Nobody on your watch list has played yet. Open a player and tap Watch to add him." : "No games played yet." })}<p class="note">Tap a column to sort; tap it again to turn the order round. ${note}${past && old.note ? " " + esc(old.note) : ""}</p></section>`;
	} });
addNav({ id: "stats-tot", area: "stats", ord: 1, label: "Season totals", hint: "Total points, rebounds and the rest, instead of per game", words: "totals sum whole season", to: { page: "stats/players", q: { v: "tot" } } });
addNav({ id: "stats-p36", area: "stats", ord: 2, label: "Stats per 36 minutes", words: "per 36 rate", to: { page: "stats/players", q: { v: "p36" } } });
addNav({ id: "stats-adv", area: "stats", ord: 3, label: "Advanced stats", hint: "PER, true shooting, usage and more", words: "per ewa ts efg usg advanced efficiency", to: { page: "stats/players", q: { v: "adv" } } });
const PG_RAT = [["cre", "Cre", 0, "Shot creation"], ["ins", "Ins", 7, "Inside scoring"], ["tp", "3pt", 8, "Three-point shot"], ["ft", "FT", 9, "Free throws"], ["pas", "Pas", 2, "Passing"], ["hnd", "Hnd", 10, "Ball security"], ["orb", "OReb", 11, "Offensive rebounding"], ["drb", "DReb", 12, "Defensive rebounding"], ["def", "Def", 4, "Defense"], ["rim", "Rim", 13, "Rim protection"], ["stl", "Stl", 14, "Steals"], ["sta", "Sta", 5, "Stamina"]];
addPage({ id: "stats/ratings", nav: "stats-rat", name: "Player ratings", ord: 10, hint: "Every player's ratings; type a name to find him", words: "overall potential ovr pot ratings skills find player search",
	pickers: () => [{ pick: "team", all: "All teams", arrows: false }, { k: "w", label: "Which players", opts: [["any", "Everyone"], ["team", "On a team"], ["fa", "Free agents"], ["pro", "Draft prospects"], ["rook", "Rookies"], ["watch", "Watch list"]], def: "any" }],
	also: [["stats/players", "Player stats"], ["players/fa", "Free agents"], ["players/draft"]],
	draw: (P) => {
		const plus = off() ? 1 : 0, rows = G.players.filter((p) => p.tid >= -2 && (P.t === "all" || p.tid === +P.t) && (P.w === "fa" ? p.tid === -1 : P.w === "pro" ? p.tid === -2 : P.w === "rook" ? p.tid >= 0 && p.dy === G.season - 1 : P.w === "watch" ? !!p.w : P.w === "any" ? true : p.tid >= 0));
		const cols = [{ k: "name", t: "Player", text: true, sv: (p) => p.n, html: (p, n) => `<span class="nm">${plink(p.id, n + ". " + p.n)}</span><span class="sub">${p.tid >= 0 ? tlink(p.tid) : p.tid === -1 ? "Free agent" : "Prospect"} · ${esc(p.pos)}</span>` },
			{ k: "ovr", t: "Ovr", v: (p) => p.ovr, tip: "Overall" }, { k: "pot", t: "Pot", v: (p) => p.pot, tip: "Potential" }, { k: "age", t: "Age", v: (p) => age(p) + plus }, ...PG_RAT.map(([k, t, i, tip]) => ({ k, t, v: (p) => p.r[i], tip }))];
		return `<section>${tbl({ id: "pratings", cols, rows, sort: "ovr", findWord: "Find a player by name", tap: (p) => ({ a: "player", id: p.id }), tint: (p) => (p.tid === G.userTid ? "me" : ""), empty: P.w === "watch" ? "Your watch list is empty. Open a player and tap Watch to add him." : "Nobody here." })}<p class="note">Tap a column to sort. ${PG_RAT.map((x) => x[3].toLowerCase()).join(", ")}.</p></section>`;
	} });
// A season that is not the one being played: its rows from the archive, in the shape of PG_statRows. A player traded
// that season has one row for each team in the archive: with every team shown he is one row, his season's total, under
// the last team he played for; with one team chosen, his row for that team. { rows, all (every line, for the advanced
// numbers), games, note } or { wait } while it is read, { } when nothing is kept.
function PG_archRows(S, po, t) {
	const A = PG_arch(); if (!A || typeof A.players !== "function") return {};
	let T; try { T = A.players(S); } catch (e) { featureFailed("archive players " + S, e); return {}; }
	if (T === undefined) return { wait: true }; if (!T) return {};
	const src = (po ? T.O : T.R) || [], who = (id) => { try { return (typeof A.who === "function" && A.who(id)) || null; } catch (e) { return null; } }, ab = (tid) => { try { return tid >= 0 && typeof A.ab === "function" ? A.ab(S, tid) : ""; } catch (e) { return ""; } };
	const by = new Map(); for (const r of src) { if (!by.has(r[0])) by.set(r[0], []); by.get(r[0]).push(r); }
	const rows = [], all = []; let games = 0;
	for (const [pid, rs] of by) {
		const tot = Array(17).fill(0); for (const r of rs) for (let k = 0; k < 17; k++) tot[k] += r[3 + k] || 0;
		all.push(tot); if (tot[0] > games) games = tot[0];
		const mine = t === "all" ? rs[rs.length - 1] : rs.find((r) => r[1] === +t); if (!mine) continue;
		const s = t === "all" ? tot : mine.slice(3, 20); if (!(s[0] > 0)) continue;
		const w = who(pid), tid = mine[1];
		rows.push({ id: pid, n: w ? w.n : "Player " + pid, pos: w ? w.pos || "" : "", tid, sea: S, ab: ab(tid) || "–", s, p: byId(pid) || null, hof: !!(w && w.hof), rook: !!(w && w.first === S && w.dy === S - 1) });
	}
	let note = ""; try { if (T.part && typeof A.keptLine === "function") note = A.keptLine() || ""; } catch (e) { note = ""; }
	return { rows, all, games: Math.min(games, NG()), note };
}

/* ---------- League > Standings ----------
   By conference (with the playoff line, as before), by division or the whole league in one table. Home, road and
   conference records, the last ten games and the streak are counted from this season's scores (G.sc, regular-season
   days only) and shown only when those scores cover every game played (a save from before scores were kept mid-season
   does not). Divisions are not stored on a team: they are read from data.json for the franchise and season. */
const PG_DIVS = [["Atlantic", "Central", "Midwest", "Pacific"], ["Atlantic", "Central", "Southeast", "Northwest", "Pacific", "Southwest"]];
// Which real season's table says where a team belongs: the season being played (2025-26's after 2026) while the league
// follows real history; the league's first season when it does not (invented players, or "Follow real league history"
// switched off: the teams stay as they were then, so their divisions do too). The rivals card (history.js, HI_div) and
// the archive (AR_div) read divisions by the same rule. In the offseason the teams may already be next season's (a team
// that changed conference, an expansion team): that season's table is tried too.
function PG_divs() {
	const fixed = G.fake || !opt("timeline"), y0 = fixed ? G.start : Math.max(1990, Math.min(G.season, 2026));
	for (const y of fixed ? [y0] : [y0, y0 + 1]) {
		const S = DATA["s" + y], out = {}; if (!S) continue;
		if (!G.teams.every((t) => { const d = S.teams.find((x) => (x[8] || x[0]) === t.fr && x[5] === t.cid); if (!d || d[6] == null) return false; out[t.tid] = d[6]; return true; })) continue;
		const n = new Set(Object.values(out)).size, names = n <= 4 ? PG_DIVS[0] : PG_DIVS[1];
		return { of: out, names, n: names.length };
	}
	return null;
}
const PG_SPL = { key: "", v: null };
function PG_splits() {
	const key = [G.id, G.season, G.phase, G.day, Object.keys(G.sc || {}).length, opt("timeline") ? 1 : 0].join("|"); if (PG_SPL.key === key) return PG_SPL.v;
	const T = G.teams.map(() => ({ h: [0, 0], a: [0, 0], c: [0, 0], d: [0, 0], seq: [] })), div = PG_divs(); let games = 0;
	for (const dk of Object.keys(G.sc || {}).map(Number).filter((d) => d < 999).sort((a, b) => a - b)) for (const g of G.sc[dk]) {
		const h = G.teams[g[0]], a = G.teams[g[1]]; if (!h || !a) continue; games++;
		const hw = g[2] > g[3] ? 0 : 1; T[h.tid].h[hw]++; T[a.tid].a[1 - hw]++; T[h.tid].seq.push(1 - hw); T[a.tid].seq.push(hw);
		if (h.cid === a.cid) { T[h.tid].c[hw]++; T[a.tid].c[1 - hw]++; }
		if (div && div.of[h.tid] === div.of[a.tid] && h.cid === a.cid) { T[h.tid].d[hw]++; T[a.tid].d[1 - hw]++; }
	}
	const want = G.teams.reduce((s, t) => s + t.w + t.l, 0) / 2;
	PG_SPL.key = key; PG_SPL.v = games === want && games > 0 ? T : null; return PG_SPL.v;
}
addPage({ id: "league/standings", nav: "standings", name: "Standings", ord: 0, hint: "Every team's record, and who is in the playoff places", words: "table ranking east west conference division seeds",
	pickers: () => [{ pick: "group", opts: [["conf", "By conference"], ...(PG_divs() ? [["div", "By division"]] : []), ["all", "Whole league"]], def: "conf" }],
	also: [["league/playoffs", "Playoffs"], ["league/scores", "Scores"], ["league/teams", "Power rankings"], ["stats/players", "Player stats"]],
	draw: (P) => {
		const S = PG_splits(), div = P.g === "div" ? PG_divs() : null, rec = (x) => ({ v: (r) => (x(r)[0] + x(r)[1] ? x(r)[0] / (x(r)[0] + x(r)[1]) : null), fmt: (v, r) => `${x(r)[0]}–${x(r)[1]}` });
		const groups = P.g === "all" ? [["", standings()]] : div ? div.names.map((nm, i) => [nm + " division", standings().filter((t) => div.of[t.tid] === i)]) : [0, 1].map((cid) => [cid ? "Western conference" : "Eastern conference", standings(cid)]);
		const cols = [{ k: "team", t: "Team", dir: 1, sv: (r) => r.rank, html: (r) => `<span class="team"><span class="tb-rk">${r.rank}</span>${badge(r.t, 22)}<span>${esc(r.t.ab)}</span></span>` }, { k: "w", t: "W", v: (r) => r.t.w }, { k: "l", t: "L", v: (r) => r.t.l }, { k: "pct", t: "Pct", v: (r) => pct(r.t), fmt: (v) => (v >= 1 ? "1.000" : v.toFixed(3).slice(1)) }, { k: "gb", t: "GB", v: (r) => r.gb, fmt: (v) => (v ? f1(v) : "–"), tip: "Games behind the leader" },
			...(S ? [Object.assign({ k: "home", t: "Home", tip: "Record at home" }, rec((r) => S[r.t.tid].h)), Object.assign({ k: "road", t: "Road", tip: "Record away" }, rec((r) => S[r.t.tid].a)), Object.assign({ k: "conf", t: "Conf", tip: "Record against its own conference" }, rec((r) => S[r.t.tid].c)), ...(div ? [Object.assign({ k: "div", t: "Div", tip: "Record against its own division" }, rec((r) => S[r.t.tid].d))] : [])] : []),
			{ k: "pf", t: "Pts", v: (r) => (r.g ? r.t.pf / r.g : null), dp: 1, tip: "Points scored a game" }, { k: "pa", t: "Opp", v: (r) => (r.g ? r.t.pa / r.g : null), dp: 1, tip: "Points allowed a game" }, { k: "diff", t: "Diff", v: (r) => (r.g ? (r.t.pf - r.t.pa) / r.g : null), fmt: (v) => (v >= 0 ? "+" : "") + f1(v), tip: "Average margin" },
			...(S ? [{ k: "l10", t: "L10", v: (r) => { const q = S[r.t.tid].seq.slice(-10); return q.length ? q.reduce((a, b) => a + b, 0) / q.length : null; }, fmt: (v, r) => { const q = S[r.t.tid].seq.slice(-10), w = q.reduce((a, b) => a + b, 0); return `${w}–${q.length - w}`; }, tip: "Last ten games" },
				{ k: "strk", t: "Strk", v: (r) => { const q = S[r.t.tid].seq; if (!q.length) return null; let n = 0; for (let i = q.length - 1; i >= 0 && q[i] === q[q.length - 1]; i--) n++; return q[q.length - 1] ? n : -n; }, fmt: (v) => (v > 0 ? "W" + v : "L" + -v), tip: "Wins or losses in a row" }] : [])];
		const tables = groups.map(([title, st], gi) => {
			if (!st.length) return ""; const lead = st[0], cut = P.g === "conf" ? poCut(st.length) : null, id = "stand-" + P.g + "-" + gi, rows = st.map((t, i) => ({ t, rank: i + 1, g: t.w + t.l, gb: ((lead.w - t.w) + (t.l - lead.l)) / 2 }));
			const cfg = { id, cols, rows, sort: "team", dir: 1, pager: false, find: false, tap: (r) => ({ a: "viewteam", tid: r.t.tid }), tint: (r) => (r.t.tid === G.userTid ? "me" : ""),
				rowCls: (r) => { const s = tblState(id); return cut && s && s.k === "team" && s.dir === 1 && r.rank < st.length ? (r.rank === cut.top ? "cut" : r.rank === cut.pi ? "picut" : "") : ""; } };
			return `<section>${title ? `<h2 class="d">${title}</h2>` : ""}${tbl(cfg)}</section>`;
		}).join("");
		const c = poCut(standings(0).length);
		return `${tables}<p class="note ph-key"><span class="ph-k1"></span> ${c.pi ? `The top ${c.top} in each conference go to the playoffs. <span class="ph-k2"></span> 7th to 10th play in for the last two places.` : `The top ${c.top} in each conference go to the playoffs.`}${P.g === "conf" ? "" : " The lines show in the view by conference."}</p><p class="note">GB is games behind the leader. ${S ? `Home and Road are the records at home and away, Conf ${div ? "and Div the records against the team's own conference and division" : "the record against the team's own conference"}. ` : ""}Pts and Opp are points scored and allowed a game, Diff the gap between them.${S ? " L10 is the last ten games, Strk the wins or losses in a row." : ""} Tap a column to sort by it; tap Team to put the standings back in order.</p>${slot("standings-bottom")}${slot("league-bottom", "standings")}`;
	} });

Object.assign(window.HG, { PAGES, PG_GROUPS, PG_rowPage, addPage, go, tbl, tblState, pickRow, seeAlso, plink, tlink, tbadge, pglink, pname, pnames, PG_can, PG, PG_Q, PG_here, PG_now, PG_sync, PG_params, PG_chips, PG_names, PG_linkText, TB, TB_S });
