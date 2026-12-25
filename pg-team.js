// The Team pages (Stage 32): any team, in any season. Roster, Games, History, Players, Records, Draft picks, Moves,
// Money. notes/stage-32-team-pages.md has the design, where every number comes from, and what other files may call.
// Loaded right after pg-players.js. Private names start with TP_. Nothing here is saved in the league: which team and
// season are on screen live in UI.viewTid and UI.teamS (memory), the pickers in the shell's PG_Q, worked-out lists in TP.
"use strict";

/* ---------- which team, which season ----------
   UI.viewTid (null = your team) and UI.teamS (null = the season being played) say what the Team pages show; every Team
   page's team picker (t) and season picker (s) follow them. TP_sync runs before each drawing (the render event): a
   picker the player changed, an address or go() with values wins; otherwise the two UI fields win, so code that sets
   UI.viewTid and draws (the old way to show another team) still works. */
const TP = { wt: undefined, ws: undefined, c: new Map(), gp: new Map() };
on("load", () => { TP.wt = undefined; TP.ws = undefined; TP.c.clear(); TP.gp.clear(); if (typeof UI !== "undefined") UI.teamS = null; });
const TP_A = () => (typeof ARCH !== "undefined" && ARCH ? ARCH : null);
// Calls into the archive and other files: a throw is logged (tests count it) and the page goes on without that piece.
function TP_get(where, f, dflt) { try { return f(); } catch (e) { featureFailed("team " + where, e); return dflt === undefined ? null : dflt; } }
const TP_pages = () => PAGES.filter((p) => p.group === "team" && p.draw).map((p) => p.id);
function TP_sync() {
	if (!G) return;
	const here = PG_here();
	// Off the Team pages (Back to Home, any other page): the Team tab, a story's team link (stteam) or any other old way
	// in must land on a team's roster as it is now, not on the page and season last seen there (a Back to that page
	// brings them from its address).
	if (!here || here.group !== "team") {
		UI.teamS = null; UI.rpage = "roster"; TP.wt = TP.ws = undefined;
		for (const id of TP_pages()) if (PG_Q[id]) { delete PG_Q[id].t; delete PG_Q[id].s; }
		return;
	}
	const ut = UI.viewTid == null || !G.teams[+UI.viewTid] ? G.userTid : +UI.viewTid, us = UI.teamS == null ? G.season : +UI.teamS;
	const q = here.draw ? PG_Q[here.id] || {} : null;
	// What the page on screen holds now, against what was written into it last time: a difference was made by a picker,
	// an address or go(). An address that names no season (or team) means the default.
	const moved = (v, w) => (v !== undefined ? String(v) !== String(w) : w !== undefined);
	let t = ut, s = us;
	if (q && moved(q.t, TP.wt)) { const v = q.t == null || q.t === "" ? G.userTid : +q.t; if (G.teams[v]) t = v; }
	if (q && moved(q.s, TP.ws)) { const v = q.s == null || q.s === "" ? G.season : +q.s; if (Number.isFinite(v)) s = v; }
	UI.viewTid = t === G.userTid ? null : t; UI.teamS = s === G.season ? null : s;
	for (const id of TP_pages()) { const o = (PG_Q[id] = PG_Q[id] || {}); o.t = t; o.s = s; }
	TP.wt = t; TP.ws = s;
}
on("render", TP_sync);
const TP_team = () => (TP.wt != null && G.teams[TP.wt] ? TP.wt : G.userTid);
// The first season a team played in this league (an expansion team joins later): its oldest season row, or the league's start.
function TP_first(tid) { const t = G.teams[tid], h = (t && t.hist) || []; return h.length && h.length < 60 ? Math.min(h[0][0], G.season) : h.length ? G.start : G.season; }
// The team picker: every team, named as it was in the season chosen (Stage 29's helper when it is there).
function TP_teamOpts(S0) {
	const S = S0 != null ? S0 : TP.ws == null ? G.season : TP.ws;
	if (typeof SP_teamOpts === "function") { const o = TP_get("team names", () => SP_teamOpts(S)); if (o && o.length) return o; }
	return G.teams.map((t) => [t.tid, `${t.region} ${t.name}`, t.ab]).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
}
// The season picker: the seasons this league has kept (and the one under way), from the team's first. back = 1 (Moves)
// also offers the season before it: an expansion team's expansion draft, first draft and first signings are that
// season's moves (a season's moves run to the eve of the next opening day).
function TP_seasonOpts(back) { const f = TP_first(TP_team()) - (back || 0); const ss = PG_seasons().filter((s) => s >= f); return (ss.length ? ss : [G.season]).map((s) => [s, seasonName(s)]); }
// The season a page will show: the one chosen when its picker offers it, else the season under way (as PG_params does).
const TP_shownS = (back) => { const s = TP.ws == null ? G.season : +TP.ws; return TP_seasonOpts(back).some((o) => +o[0] === s) ? s : G.season; };
const TP_PT = { pick: "team", opts: () => TP_teamOpts() }, TP_PS = { pick: "season", opts: () => TP_seasonOpts(0) };
// The team picker of a page about every season (History, Players, Records, Picks, Money): the teams as they are now.
const TP_PT0 = { pick: "team", opts: () => TP_teamOpts(G.season) };
// A team's short name in season S (the archive knows what it was called then).
const TP_ab = (S, tid) => { if (!(tid >= 0) || !G.teams[tid]) return ""; const A = TP_A(); if (A && S !== G.season) { const a = TP_get("short name", () => A.ab(S, tid), ""); if (a) return a; } return G.teams[tid].ab; };
// The team as it was in season S: { ab, region, name } (data.json's team of that season where the league follows it).
function TP_then(S, tid) { const ab = TP_ab(S, tid), t = G.teams[tid]; let th = null; if (S !== G.season && typeof teamThen === "function") th = TP_get("team then", () => teamThen(S, tid, ab)); return th || { ab, region: t.region, name: t.name }; }
// One player ever: { n, pos, hof, ... } (the league's own player, or the archive's entry); undefined while it is read.
function TP_who(id) {
	const p = byId(id); if (p) return { id, n: p.n, pos: p.pos, hof: 0, on: true, p, tid: p.tid };
	const A = TP_A(); return A ? TP_get("who", () => A.who(id)) : null;
}
const TP_say = (cls, text) => `<section><p class="${cls}">${text}</p></section>`;
const TP_loading = () => TP_say("note", "Loading…");
const TP_kept = () => { const A = TP_A(); return A ? TP_get("kept line", () => A.keptLine() || "", "") : ""; };
// Is season S the one being played (its numbers come from the league itself), or one the archive holds?
const TP_now = (S) => S === G.season;
const TP_sign = (v, dp) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(dp == null ? 1 : dp);
const TP_RES = ["Missed the playoffs", "Lost in the first round", "Lost in the conference semifinals", "Lost in the conference finals", "Lost in the Finals", "Won the title"];
const TP_SHORT = ["Missed", "First round", "Semifinals", "Conf. finals", "Finals", "Champions"];
// A link to a Team page for a team in a season (other files may use it): TP_link(5, 2019, "BOS", "team/games").
function TP_link(tid, S, words, page) { const q = { t: tid }; if (S != null && S !== G.season) q.s = S; return pglink(page || "team/roster", words, q); }

/* ---------- the summary at the top of the roster ----------
   Ten small figures in two rows: what the team is now (this season), or what it was (a past season, from the archive). */
const TP_fig = (v, l, cls) => `<div${cls ? ` class="${cls}"` : ""}><b>${v}</b><span>${l}</span></div>`;
function TP_sumNow(tid) {
	const t = team(tid), conf = standings(t.cid), rank = conf.indexOf(t) + 1, lead = conf[0], g = t.w + t.l, gb = ((lead.w - t.w) + (t.l - lead.l)) / 2;
	const ps = roster(tid), plus = off() ? 1 : 0, ageAvg = ps.length ? ps.reduce((a, p) => a + age(p) + plus, 0) / ps.length : null, pay = payroll(tid), room = opt("cap") - pay;
	let rt = null, rn = null; try { rn = ratingNow(tid); rt = rn.full; } catch (e) { rt = null; } // the rating at full strength; what injuries do to it is said under the figures (Stage 33a)
	const hurt = !!(rn && rn.out.length && rn.full > rn.now); // (re-check: "35 now" under the number; the sentence is under the roster, so an injury does not push the roster down)
	const mine = tid === G.userTid, c = mine && G.fin && G.fin.cur, prof = c ? c.gate + c.merch + c.tv - c.sal - c.bud : null;
	const figs = [TP_fig(`${t.w}–${t.l}`, "Record"), TP_fig(g ? ORD(rank) : "–", t.cid ? "West" : "East"), TP_fig(g && gb > 0 ? f1(gb).replace(/\.0$/, "") : "–", "Behind"), hid() ? "" : TP_fig(rt != null ? rt : "–", "Rating").replace(/<\/div>$/, hurt ? `<span class="tp-now">${rn.now} now</span></div>` : "</div>"), TP_fig(g ? TP_sign((t.pf - t.pa) / g) : "–", "Margin"),
		TP_fig(ageAvg != null ? f1(ageAvg) : "–", "Avg age"), TP_fig(`${ps.length}/${RMAX}`, "Players"), TP_fig(money(pay), "Payroll"), TP_fig(room >= 0 ? money(room) : money(-room), room >= 0 ? "Cap room" : "Over cap", room < 0 ? "bad" : ""),
		mine && prof != null ? TP_fig((prof >= 0 ? "+" : "") + money(prof), "Profit", prof < 0 ? "bad" : "good") : TP_fig(t.titles || 0, t.titles === 1 ? "Title" : "Titles")].filter(Boolean);
	const tip = `${g ? `${ORD(rank)} in the ${t.cid ? "West" : "East"}${gb > 0 ? `, ${f1(gb).replace(/\.0$/, "")} games behind the leader` : ", leading it"}; ` : ""}${hid() ? "" : `rating ${rt != null ? rt : "–"} of 99 at full strength; `}margin is the average points won by; ${RMAX - ps.length > 0 ? `${RMAX - ps.length} roster spot${RMAX - ps.length === 1 ? "" : "s"} open` : "no roster spot open"}; payroll against a ${money(opt("cap"))} cap${mine ? "; profit this season so far (Office › Money has the books)" : ""}.`;
	return `<section class="tp-top"><div class="tp-tn"><b>${esc(t.region)} ${esc(t.name)}</b><span>${esc(seasonName(G.season))}${t.titles ? ` · ${t.titles} title${t.titles === 1 ? "" : "s"}` : ""}</span></div><div class="tp-sum${figs.length < 10 ? " tp-s" + figs.length : ""}" title="${esc(tip)}">${figs.join("")}</div></section>`;
}
// One season's record of a team from the archive: { w, l, rank, cid, gb, reached, po, pf, pa, champ, user, fin, s }.
// undefined while it is read, null when the archive has nothing for it.
function TP_season(tid, S) {
	const A = TP_A(); if (!A) return null;
	const R = TP_get("season " + S, () => A.season(S)); if (!R) return R;
	const T = (R.T || []).find((x) => x[0] === tid); if (!T) return null;
	const same = (R.T || []).filter((x) => x[4] === T[4] && x[8] + x[9] > 0).sort((a, b) => (a[12] > 0 && b[12] > 0 ? a[12] - b[12] : (b[8] / (b[8] + b[9])) - (a[8] / (a[8] + a[9])))), lead = same[0];
	return { s: S, w: T[8], l: T[9], pf: T[10], pa: T[11], rank: T[12], cid: T[4], po: T[13], reached: T[14], gb: lead ? ((lead[8] - T[8]) + (T[9] - lead[9])) / 2 : 0, champ: R.champ === tid, user: R.user ? R.user[0] : null, fin: R.user && R.user[0] === tid ? R.fin : null, ab: T[1], region: T[2], name: T[3], split: T.slice(16, 24), ng: R.ng, part: R.part || 0 };
}
function TP_sumPast(tid, S, rows) {
	const x = TP_season(tid, S), th = TP_then(S, tid); if (x === undefined) return null;
	if (!x) return `<section class="tp-top"><div class="tp-tn"><b>${esc(th.region)} ${esc(th.name)}</b><span>${esc(seasonName(S))}</span></div></section>`;
	const g = x.w + x.l, ages = rows.filter((r) => r.end && r.age > 0), pays = rows.filter((r) => r.end && r.sal >= 0), pay = pays.reduce((a, r) => a + r.sal, 0);
	const figs = [TP_fig(`${x.w}–${x.l}`, "Record"), TP_fig(x.rank > 0 ? ORD(x.rank) : "–", x.cid ? "West" : "East"), TP_fig(g && x.gb > 0 ? f1(x.gb).replace(/\.0$/, "") : "–", "Behind"), TP_fig(g ? TP_sign((x.pf - x.pa) / g) : "–", "Margin"), TP_fig(rows.filter((r) => r.s).length, "Played"),
		TP_fig(ages.length ? f1(ages.reduce((a, r) => a + r.age, 0) / ages.length) : "–", "Avg age"), TP_fig(pays.length && pays.length === rows.filter((r) => r.end).length ? money(pay) : "–", "Payroll"), x.fin ? TP_fig((x.fin[0] - x.fin[1] >= 0 ? "+" : "") + money(x.fin[0] - x.fin[1]), "Profit", x.fin[0] - x.fin[1] < 0 ? "bad" : "good") : ""].filter(Boolean);
	const res = x.reached >= 0 && x.reached <= 5 ? TP_RES[x.reached] : "";
	return `<section class="tp-top"><div class="tp-tn"><b>${esc(th.region)} ${esc(th.name)}</b><span>${esc(seasonName(S))}${x.user === tid ? " · your team" : ""}</span></div><div class="tp-sum tp-s${figs.length}">${figs.join("")}</div>${res ? `<p class="note tp-res">${x.champ ? "<b>Won the title.</b>" : esc(res) + "."}${x.rank > 0 ? ` ${ORD(x.rank)} in the ${x.cid ? "West" : "East"}.` : ""} Ages and payroll as they were at the season's end.</p>` : ""}</section>`;
}

/* ---------- Team > Roster ----------
   This season: the summary, then the roster screen as it has always been (app.js vRoster: your team with every tool,
   another team as before). A past season: the summary from the archive and everyone who played for the team that season. */
// Everyone who played for team tid in season S (his part with this team), and anyone on its roster at the end who did not.
function TP_pastRows(tid, S) {
	const A = TP_A(); if (!A) return { none: true };
	const T = TP_get("players " + S, () => A.players(S)); if (T === undefined) return { wait: true }; if (!T) return { none: true };
	const Q = TP_get("ratings " + S, () => A.ratings(S)); if (Q === undefined) return { wait: true };
	const key = "ros|" + tid + "|" + S, was = TP.c.get(key); if (was && was.T === T && was.Q === Q) return was.v;
	const end = new Map(); for (const r of (Q && Q.P) || []) end.set(r[0], r);
	const mine = new Map(), others = new Map();
	for (const r of T.R || []) { if (r[1] === tid) mine.set(r[0], r); else { if (!others.has(r[0])) others.set(r[0], []); others.get(r[0]).push(r); } }
	const lastTid = new Map(); for (const r of T.R || []) lastTid.set(r[0], r[1]); // the team he played for last comes last
	const ids = new Set(mine.keys()); for (const [id, r] of end) if (r[1] === tid) ids.add(id);
	const rows = [];
	for (const id of ids) {
		const w = TP_who(id); if (w === undefined) return { wait: true };
		const r = mine.get(id), e = end.get(id), atEnd = !!e && e[1] === tid;
		let note = "";
		if (r && !atEnd) note = "left during the season"; else if (r && others.has(id) && lastTid.get(id) === tid) note = "joined during the season"; else if (!r) note = others.has(id) ? "joined, did not play here" : "did not play";
		rows.push({ id, n: w ? w.n : "Player " + id, pos: (w && w.pos) || "", hof: !!(w && w.hof), s: r ? r.slice(3, 20) : null, gs: r ? r[2] : -1, end: atEnd, age: e ? e[2] : 0, ovr: e && e[3] >= 0 ? e[3] : null, pot: e && e.length > 7 && e[4] >= 0 ? e[4] : null, sal: e && e.length > 7 && e[5] >= 0 ? e[5] / 10 : -1, exp: e && e.length > 7 ? e[6] : 0, note });
	}
	const v = { rows, part: T.part || 0 }; TP.c.set(key, { T, Q, v }); return v;
}
function TP_rosterPast(tid, S) {
	const D = TP_pastRows(tid, S); if (D.wait) return TP_loading();
	if (D.none) return TP_say("mute", `Nothing is kept for ${esc(seasonName(S))}.`);
	const head = TP_sumPast(tid, S, D.rows); if (head === null) return TP_loading();
	const per = (i) => (r) => (r.s && r.s[0] ? r.s[i] / r.s[0] : null);
	const cols = [{ k: "n", t: "Player", text: true, sv: (r) => r.n, html: (r) => `<span class="nm">${plink(r.id, r.n)}</span><span class="sub">${[esc(r.pos), r.age ? r.age : "", r.sal >= 0 ? money(r.sal) + (r.exp ? " to " + r.exp : "") : "", r.note].filter(Boolean).join(" · ")}</span>` },
		...(hid() ? [] : [{ k: "ovr", t: "Ovr", v: (r) => r.ovr, tip: "Overall rating at the season's end" }, { k: "pot", t: "Pot", v: (r) => r.pot, tip: "Potential at the season's end" }]), { k: "gp", t: "GP", v: (r) => (r.s ? r.s[0] : 0), tip: "Games played for this team" },
		{ k: "min", t: "Min", v: per(1), dp: 1, tip: "Minutes a game for this team" }, { k: "pts", t: "Pts", v: per(2), dp: 1, tip: "Points a game" }, { k: "reb", t: "Reb", v: per(3), dp: 1, tip: "Rebounds a game" }, { k: "ast", t: "Ast", v: per(4), dp: 1, tip: "Assists a game" }];
	// It starts with whoever played the most minutes for the team in all (the rotation first, those who did not play last);
	// a heading sorts by what its column shows.
	const byMin = D.rows.slice().sort((a, b) => (b.s ? b.s[1] : -1) - (a.s ? a.s[1] : -1) || (b.s ? b.s[0] : 0) - (a.s ? a.s[0] : 0));
	const t = tbl({ id: "tp-ros-past", cols, rows: byMin, sort: null, pager: false, find: false, tint: (r) => (r.hof ? "hof" : ""), empty: "Nobody played for this team that season." });
	const kept = D.part ? TP_kept() : "";
	return `${head}<section>${t}<p class="note">Everyone who played for the team that season, starting with whoever played the most minutes for it: a player traded during it shows only his games here.${hid() ? "" : " Ovr and Pot are his ratings at the season's end; a dash where they were not kept."}${kept ? " " + esc(kept) : ""}</p><p class="note">${pglink("stats/players", "Every number of these players", { t: tid, s: S, ph: "r" })}</p></section>${TP_key(true)}`;
}
// The figures at the top in words (a phone shows no tips): under the roster, where its other notes are.
const TP_key = (past, tid) => `<section>${(() => { if (past || tid == null) return ""; try { const rn = ratingNow(tid); return rn.out.length && rn.full > rn.now ? `<p class="note tp-rate">${ratingWords(tid)}</p>` : ""; } catch (e) { return ""; } })()}<p class="note"><b>At the top:</b> Behind is games behind the conference's leader; Margin, the points a game the team wins or loses by${past ? "; Played, the players who played for it that season" : "; Rating is the team at full strength, from 1 to 99 (50 is an average team: it is not a player rating); the small number under it, when somebody is hurt, and the power rankings show the team as it is today, injuries counted"}.</p></section>`;
function TP_rosterNow(tid) {
	return TP_sumNow(tid) + vRoster({ bare: true }) + TP_key(false, tid);
}
// The links under the roster (the chips above it name the other Team pages): head-to-head once the League pages have
// it, this team's player stats and every team's numbers.
const TP_also = (P) => [["league/h2h", "Head-to-head"], ["stats/players", "Player stats", { t: P.t }], ["stats/teams", "Team stats"], ...(+P.t === G.userTid ? [["office/money", "Your finances"]] : [])];
addPage({ id: "team/roster", name: "Roster", ord: 0, nav: false, hint: "Any team's players, in any season", words: "roster players lineup team",
	pickers: () => [TP_PT, TP_PS],
	draw: (P) => {
		const tid = +P.t, S = +P.s, body = TP_now(S) ? TP_rosterNow(tid) : TP_rosterPast(tid, S);
		return body + seeAlso({ id: "team/roster", also: TP_also }, P);
	} });

/* ---------- Team > Games: the schedule and every result ----------
   The season under way from the league (G.sc: played; G.sched: still to play); another season from the archive
   (ARCH.gameRows). A row opens its box score when it is kept: every game of the season under way and the one before
   (the box database), and for an older season the games the archive keeps for good (ar-b: your games, the Finals, big
   games). */
const TP_bxk = new Map(); // "S" -> Set of "day|index" kept for good in that season
function TP_keptSet(S) {
	if (S >= G.season - 1) return "all";
	if (TP_bxk.has(S)) return TP_bxk.get(S);
	const A = TP_A(); if (!A) return null;
	const B = TP_get("kept boxes " + S, () => A.get("ar-b", S)); if (B === undefined) return undefined;
	const set = new Set(((B && B.b) || []).map((g) => g[0] + "|" + g[1])); TP_bxk.set(S, set); return set;
}
on("load", () => TP_bxk.clear());
// { rows: [{ n, dk, i, home, o, us, them, ot, po, pin, fut, rec, ser, box }], next } | { wait } | { none }
function TP_games(tid, S) {
	const live = TP_now(S), A = TP_A();
	const key = ["g", tid, S, live ? [G.phase, G.day, (G.po && G.po.pd) || 0, Object.keys(G.sc || {}).length, (G.sc[Object.keys(G.sc || {}).pop()] || []).length, G.log.length].join(":") : ""].join("|");
	if (TP.gp.has(key)) return TP.gp.get(key);
	let src = [];
	if (live) { for (const dk of Object.keys(G.sc || {}).map(Number).sort((a, b) => a - b)) (G.sc[dk] || []).forEach((g, i) => src.push({ dk, i, h: g[0], a: g[1], hs: g[2], as: g[3], ot: g[4] || 0 })); }
	else { if (!A) return { none: true }; const g = TP_get("results " + S, () => A.gameRows(S)); if (g === undefined) return { wait: true }; if (!g) return { none: true }; src = g; }
	const kept = live ? "all" : TP_keptSet(S); if (kept === undefined) return { wait: true };
	const rows = []; let w = 0, l = 0, n = 0; const ser = new Map(), rds = new Map(); // series by opponent; its round (the team's 1st, 2nd... series)
	for (const g of src) {
		if (g.h !== tid && g.a !== tid) continue;
		const home = g.h === tid, us = home ? g.hs : g.as, them = home ? g.as : g.hs, o = home ? g.a : g.h, po = g.dk >= 1000, pin = g.dk === 999, win = us > them;
		const r = { dk: g.dk, i: g.i, home, o, us, them, ot: g.ot || 0, po, pin, fut: false };
		if (!po && !pin) { n++; r.n = n; if (win) w++; else l++; r.rec = `${w}–${l}`; }
		else if (po) { if (!rds.has(o)) rds.set(o, rds.size + 1); const x = ser.get(o) || [0, 0]; x[win ? 0 : 1]++; ser.set(o, x); r.ser = `${x[0]}–${x[1]}`; r.gn = x[0] + x[1]; r.rd = rds.get(o); }
		if (live && tid === G.userTid) { const j = G.log.findIndex((e) => e.d === g.dk && e.gi === g.i && e.b); if (j >= 0) r.box = { a: "box", i: j }; }
		if (!r.box && (kept === "all" || (kept && kept.has(g.dk + "|" + g.i)))) r.box = live ? { a: "gbox", d: g.dk, i: g.i } : { a: "spbox", s: S, d: g.dk, i: g.i };
		rows.push(r);
	}
	const played = rows.length;
	if (live && G.phase === "regular") for (let d = G.day; d < (G.sched || []).length; d++) { const g = (G.sched[d] || []).find((x) => x[0] === tid || x[1] === tid); if (g) { n++; rows.push({ n, dk: d, home: g[0] === tid, o: g[0] === tid ? g[1] : g[0], fut: true }); } }
	rows.forEach((r, k) => { r.k = k; });
	const v = { rows, played, S, live }; TP.gp.clear(); TP.gp.set(key, v); return v;
}
const TP_otW = (ot) => (ot ? (ot > 1 ? ` ${ot}OT` : " OT") : "");
function TP_gamesDraw(P) {
	const tid = +P.t, S = +P.s, D = TP_games(tid, S); if (D.wait) return TP_loading();
	if (D.none) return TP_say("mute", `Nothing is kept for ${esc(seasonName(S))}.`);
	const w = P.w, rows = D.rows.filter((r) => (w === "next" ? r.fut : w === "r" ? !r.po && !r.fut : w === "p" ? r.po : true)), dn = (dk) => (typeof ARCH !== "undefined" ? TP_get("day", () => ARCH.dayName(dk), "") : "");
	const pl = D.rows.filter((r) => !r.fut && !r.pin && !r.po), hw = pl.filter((r) => r.home && r.us > r.them).length, hl = pl.filter((r) => r.home).length - hw, aw = pl.filter((r) => !r.home && r.us > r.them).length, al = pl.filter((r) => !r.home).length - aw;
	const last10 = pl.slice(-10), l10 = last10.filter((r) => r.us > r.them).length; let strk = 0; for (let k = pl.length - 1; k >= 0 && (pl[k].us > pl[k].them) === (pl[pl.length - 1].us > pl[pl.length - 1].them); k--) strk++;
	const ots = pl.filter((r) => r.ot), otw = ots.filter((r) => r.us > r.them).length, pos = D.rows.filter((r) => r.po), pw = pos.filter((r) => r.us > r.them).length;
	const head = pl.length ? `<p class="note tp-lines"><b>${hw + aw}–${hl + al}</b> in the regular season${D.live && D.rows.some((r) => r.fut) ? " so far" : ""}: ${hw}–${hl} at home, ${aw}–${al} away${ots.length ? `, ${otw}–${ots.length - otw} in overtime` : ""}; ${l10}–${last10.length - l10} in the last ${last10.length}, ${pl[pl.length - 1].us > pl[pl.length - 1].them ? "won" : "lost"} the last ${strk}.${pos.length ? ` Playoffs: ${pw}–${pos.length - pw} in games.` : ""}</p>` : "";
	const cols = [
		{ k: "n", t: "Game", dir: 1, sv: (r) => r.k, html: (r) => `<span class="nm">${r.pin ? "Play-in" : r.po ? `Round ${r.rd}, game ${r.gn}` : r.n}</span><span class="sub">${esc(r.fut ? "Day " + (r.dk + 1) : dn(r.dk))}</span>`, tip: "The game's number in the regular season (in the playoffs: the round and the game of that series), and its day" },
		{ k: "o", t: "Opponent", text: true, cls: "tp-l", sv: (r) => TP_ab(S, r.o), html: (r) => `${r.home ? "vs" : "at"} ${tlink(r.o, TP_ab(S, r.o), S)}${D.live ? slot("opp-tag", tid, r.o) : ""}`, tip: "vs: at home; at: away" },
		{ k: "res", t: "Result", sv: (r) => (r.fut ? null : r.us - r.them), html: (r) => (r.fut ? `<span class="mute">${(() => { const t = team(r.o); return t ? `${t.w}–${t.l}` : ""; })()}</span>` : `<b class="${r.us > r.them ? "good" : "bad"}">${r.us > r.them ? "W" : "L"}</b> ${r.us}–${r.them}${TP_otW(r.ot)}${r.box ? ' <span class="mute">›</span>' : ""}`), tip: "Won or lost, the score (overtimes after it); a game still to play shows the opponent's record" },
		{ k: "rec", t: "Record", sort: false, html: (r) => (r.fut ? "–" : r.po ? `<span class="sub">series</span> ${r.ser}` : r.pin ? "–" : r.rec), tip: "The record after the game; in the playoffs, the series" }];
	// Open on the page that holds the latest game played, once for each team, season and choice (the kit's own state:
	// { k, dir, page, per, q }, made here when the table has none yet, with the rows per page this device chose).
	const id = "tp-games", mark = tid + "|" + S + "|" + w;
	if (TP.gmark !== mark) {
		TP.gmark = mark; let per = 10; try { const v = PG_ls().per[id]; if ([10, 25, 50, 0].includes(v)) per = v; } catch (e) { per = 10; }
		const st = (TB_S[id] = TB_S[id] || { k: "n", dir: 1, page: 0, per, q: "" }), at = rows.findIndex((r) => r.fut), last = at >= 0 ? at - 1 : D.live ? rows.length - 1 : 0;
		st.k = "n"; st.dir = 1; st.q = ""; st.page = st.per && last > 0 ? Math.floor(last / st.per) : 0;
	}
	const t = tbl({ id, cols, rows, sort: "n", dir: 1, find: false, tap: (r) => r.box || null, empty: w === "next" ? "No games left to play." : D.live && !D.played ? "No games played yet this season." : "No games of this kind that season." });
	const keptNote = D.live ? "A game opens its box score." : S >= G.season - 1 ? "A game opens its box score." : "A game with › opens its box score: for a season before last the game keeps your team's games, the Finals and the big games.";
	return `<section>${head}${t}<p class="note">${keptNote} Rival tags, where shown, are this season's.</p></section>`;
}
addPage({ id: "team/games", name: "Games", ord: 10, hint: "A team's schedule and results, any season; tap a game for its box score", words: "schedule results game log calendar fixtures scores box score games played still to play",
	pickers: () => {
		const D = TP_games(TP_team(), TP_shownS(0)), rows = D.rows || []; // (the choices of the season the page shows)
		return [TP_PT, TP_PS, { k: "w", label: "Which games", opts: [["all", "Every game"], ["r", "Regular season", "Season"], ...(rows.some((r) => r.po) ? [["p", "Playoffs"]] : []), ...(rows.some((r) => r.fut) ? [["next", "Still to play", "To play"]] : [])], def: "all" }];
	},
	also: (P) => [["league/h2h", "Head-to-head"], ["stats/teams", "Team stats"], ["league/scores", "Every score"]],
	draw: TP_gamesDraw });

/* ---------- Team > History: the franchise season by season ----------
   One row per season for every team, worked out once from every stored season record (Stage 29's SP_over over ar-s: the
   record, place, how far it went, the awards and the team's top scorer), the season under way on top from the league. Seasons
   the archive does not have (a backfill still running) come from the team's own t.hist rows (record and round only). */
function TP_histWork(by) {
	const M = new Map(), add = (tid, x) => { if (!M.has(tid)) M.set(tid, new Map()); M.get(tid).set(x.s, x); };
	for (const R of by["ar-s"] || []) {
		// The top scorer: the season record's own per-team leader in points a game (60% of the team's games), as kept.
		const top = new Map(); for (const x of R.tl || []) if (x[1]) top.set(x[0], [x[1], x[3], x[2]]);
		const ser = new Map(); for (const x of R.po || []) { const win = x[3] > x[4] ? x[1] : x[2], lose = win === x[1] ? x[2] : x[1]; for (const [t, k] of [[win, 0], [lose, 1]]) { const a = ser.get(t) || [0, 0]; a[k]++; ser.set(t, a); } }
		const aw = new Map(); for (const a of R.aw || []) { if (!(a[2] >= 0)) continue; if (!aw.has(a[2])) aw.set(a[2], []); aw.get(a[2]).push([a[0], a[1]]); }
		for (const T of R.T || []) add(T[0], { s: R.s, w: T[8], l: T[9], pf: T[10], pa: T[11], rank: T[12], cid: T[4], reached: T[14], champ: R.champ === T[0], ser: ser.get(T[0]) || [0, 0], aw: aw.get(T[0]) || [], top: top.get(T[0]) || null, user: R.user ? R.user[0] : null, ab: T[1], part: R.part || 0 });
	}
	return M;
}
// Every season of team tid, newest first: [{ s, w, l, rank, cid, reached, champ, ser, aw, top, user, now }] | undefined while read.
function TP_hist(tid) {
	const t = team(tid), A = TP_A(), W = A && typeof SP_over === "function" ? TP_get("history", () => SP_over("tp-hist", ["ar-s"], TP_histWork)) : null;
	if (W === undefined) return undefined;
	const by = new Map(W && W.get(tid) ? W.get(tid) : []);
	// The season under way: from the league (its record so far, its place, its top scorer).
	if (!by.has(G.season)) {
		const conf = standings(t.cid), g = t.w + t.l, L = A ? TP_get("season so far", () => A.season(G.season)) : null, tl = L && (L.tl || []).find((x) => x[0] === tid);
		const ps = G.players.filter((p) => p.tid === tid && p.s && p.s[0] >= .6 * g && p.s[0] > 0), pb = ps.sort((a, c) => c.s[2] / c.s[0] - a.s[2] / a.s[0])[0], b = tl && tl[1] ? { id: tl[1], s: [tl[2], 0, tl[3]] } : pb;
		if (g || G.phase === "regular") by.set(G.season, { s: G.season, w: t.w, l: t.l, pf: t.pf, pa: t.pa, rank: g ? conf.indexOf(t) + 1 : 0, cid: t.cid, reached: -1, champ: false, ser: [0, 0], aw: [], top: b ? [b.id, b.s[2], b.s[0]] : null, user: G.userTid, now: true });
	}
	for (const h of t.hist || []) if (!by.has(h[0])) by.set(h[0], { s: h[0], w: h[1], l: h[2], rank: 0, cid: t.cid, reached: h[3], champ: h[3] === 5, ser: null, aw: [], top: null, user: null, old: true });
	// Your seasons as GM: the season record's user, or the history row's team (rows from before that was kept say nothing).
	const ut = new Map((G.history || []).filter((h) => h.ut != null).map((h) => [h.s, h.ut]));
	return [...by.values()].map((x) => Object.assign({}, x, { you: ut.has(x.s) ? ut.get(x.s) === tid : x.user === tid })).sort((a, b) => b.s - a.s);
}
function TP_awHtml(aw, S) {
	const named = new Map(); let stars = 0;
	for (const [c, pid] of aw) { const l = typeof ARCH !== "undefined" ? ARCH.awLabel(c) : String(c); if (l === "All-Star") { stars++; continue; } if (!named.has(l)) named.set(l, []); named.get(l).push(pid); }
	const nm = (pid) => { const w = TP_who(pid); return plink(pid, w ? w.n : ""); };
	const out = [...named].map(([l, ids]) => `${esc(l)}: ${ids.map(nm).join(", ")}`); if (stars) out.push(`${stars} All-Star${stars === 1 ? "" : "s"}`);
	return out.join(" · ");
}
function TP_histDraw(P) {
	const tid = +P.t, t = team(tid), rows = TP_hist(tid);
	// The legends, playoff history and story under the table do not wait for the archive.
	if (rows === undefined) return `<section class="tp-hist"><p class="note">Loading…</p></section>${slot("team-history", tid)}`;
	const done = rows.filter((x) => !x.now), g = (x) => x.w + x.l, W = done.reduce((a, x) => a + x.w, 0), L = done.reduce((a, x) => a + x.l, 0), trips = done.filter((x) => x.reached >= 1).length, titles = done.filter((x) => x.champ).length;
	const ser = done.filter((x) => x.ser).reduce((a, x) => [a[0] + x.ser[0], a[1] + x.ser[1]], [0, 0]), you = rows.filter((x) => x.you), yd = you.filter((x) => !x.now);
	const best = done.filter((x) => g(x)).sort((a, b) => b.w / g(b) - a.w / g(a))[0];
	const figs = [TP_fig(done.length, done.length === 1 ? "Season" : "Seasons"), TP_fig(`${W}–${L}`, "Record"), TP_fig(trips, "Playoffs"), TP_fig(`${ser[0]}–${ser[1]}`, "Series"), TP_fig(titles, titles === 1 ? "Title" : "Titles")];
	const youLine = you.length ? `You ran the team in ${you.length} season${you.length === 1 ? "" : "s"}${yd.length ? `: ${yd.reduce((a, x) => a + x.w, 0)}–${yd.reduce((a, x) => a + x.l, 0)} in the ones finished, ${yd.filter((x) => x.reached >= 1).length} playoff trip${yd.filter((x) => x.reached >= 1).length === 1 ? "" : "s"}, ${yd.filter((x) => x.champ).length} title${yd.filter((x) => x.champ).length === 1 ? "" : "s"}` : ""} (marked).` : "";
	const cols = [
		{ k: "s", t: "Season", dir: -1, v: (x) => x.s, fmt: (v, x) => `<span class="nm">${esc(seasonName(x.s))}${x.you ? '<span class="tp-tag">You</span>' : ""}</span><span class="sub">${x.now ? "so far" : x.rank > 0 ? `${ORD(x.rank)} in the ${x.cid ? "West" : "East"}` : ""}</span>` },
		{ k: "w", t: "W", v: (x) => x.w }, { k: "l", t: "L", v: (x) => x.l },
		{ k: "pct", t: "Pct", v: (x) => (g(x) ? x.w / g(x) : null), fmt: (v) => (v >= 1 ? "1.000" : v.toFixed(3).slice(1)), tip: "Share of games won" },
		{ k: "po", t: "Playoffs", cls: "tp-l", sv: (x) => (x.now ? null : x.reached), v: (x) => (x.now ? null : x.reached), fmt: (v, x) => (x.champ ? "<b>Champions</b>" : esc(TP_SHORT[v] || "–")), tip: "How far the team went" },
		{ k: "top", t: "Top scorer", cls: "tp-l", sort: false, html: (x) => { if (!x.top) return "–"; const w = TP_who(x.top[0]); return `<span class="nm">${plink(x.top[0], w ? w.n : "")}</span><span class="sub">${x.top[2] ? f1(x.top[1] / x.top[2]) + " pts a game" : ""}</span>`; }, tip: "Who scored the most points a game for the team that season (60% of its games played)" },
		{ k: "aw", t: "Awards", cls: "tp-w", sort: false, html: (x) => TP_awHtml(x.aw, x.s) || "–", tip: "Awards its players won that season" }];
	const t2 = tbl({ id: "tp-hist", cols, rows, sort: "s", dir: -1, find: false, rowCls: (x) => (x.you ? "tp-mine" : ""), empty: "This team has no seasons yet: its first starts with the league's next opening day." });
	const kept = TP_kept(), old = rows.some((x) => x.old);
	return `<section class="tp-hist"><div class="tp-tn"><b>${esc(t.region)} ${esc(t.name)}</b><span>since ${esc(seasonName(Math.min(...rows.map((x) => x.s), G.season)))}</span></div><div class="tp-sum tp-s5">${figs.join("")}</div>
	<p class="note">${best ? `Best season: ${esc(seasonName(best.s))}, ${best.w}–${best.l}. ` : ""}${youLine}</p>${t2}<p class="note">Top scorer: the most points a game for this team that season, among players who played 60% of its games (a player traded during it counts only his games here). Series: playoff series won and lost.${old ? " Seasons from before the full records show the record and the playoffs only." : ""}${kept ? " " + esc(kept) : ""}</p></section>
	${slot("team-history", tid)}`;
}
addPage({ id: "team/history", nav: "fran-hist", name: "History", ord: 20, hint: "A franchise season by season: records, playoffs, top scorers, awards, legends", words: "franchise history past seasons titles legends playoff history rivals story records by year",
	pickers: () => [TP_PT0],
	also: (P) => [["team/records", "Franchise records"], ["league/history", "League history"], ["league/h2h", "Head-to-head"]],
	draw: TP_histDraw });

/* ---------- Team > Players: everyone who ever played for the franchise ----------
   ARCH.franchise(tid): one row a player with his seasons there and his numbers for this team (regular season or
   playoffs), in this league only. The number columns are Stats > Player stats' own (SP_statCols), so a number reads the
   same in both places. */
function TP_frRows(tid, po) {
	const A = TP_A(); if (!A) return { none: true };
	const F = TP_get("franchise", () => A.franchise(tid)); if (F === undefined) return { wait: true }; if (!F) return { none: true };
	const key = "fr|" + tid + "|" + (po ? 1 : 0), was = TP.c.get(key); if (was && was.F === F) return was.v;
	const rows = [];
	for (const x of F) {
		const st = po ? x.o : x.st; if (!st || !(st[0] > 0)) continue;
		const w = TP_who(x.id); if (w === undefined) return { wait: true };
		const p = byId(x.id);
		rows.push({ id: x.id, n: w ? w.n : "Player " + x.id, pos: (w && w.pos) || "", s: st.slice(0, 17), gs: po ? -1 : x.gs, from: x.from, to: x.to, ns: x.n, hof: !!(w && w.hof), now: !!(p && p.tid === tid) });
	}
	const v = { rows }; TP.c.set(key, { F, v }); return v;
}
function TP_playersDraw(P) {
	const tid = +P.t, po = P.ph === "p", D = TP_frRows(tid, po); if (D.wait) return TP_loading();
	if (D.none) return TP_say("mute", "The franchise's players are kept by the archive, which this league does not have yet.");
	const yrs = (r) => (r.from === r.to ? seasonName(r.from) : `${r.from - 1}–${String(r.to).slice(-2)}`);
	const name = { k: "name", t: "Player", text: true, sv: (r) => r.n, html: (r) => `<span class="nm">${plink(r.id, r.n)}${r.now ? '<span class="tp-tag">Now</span>' : ""}</span><span class="sub">${esc(yrs(r))}${r.pos ? " · " + esc(r.pos) : ""}</span>` };
	const ns = { k: "ns", t: "Seasons", v: (r) => r.ns, tip: "Seasons he played for this team, in the regular season or the playoffs" };
	const sc = typeof SP_statCols === "function" ? TP_get("columns", () => SP_statCols(P.v, null, true), []).slice(1).filter((c) => !["ts", "eff", "pm", "tpm2"].includes(c.k)) : [];
	const cols = [name, ns, ...sc];
	const t = tbl({ id: "tp-pl-" + P.v, qid: "tp-pl", cols, rows: D.rows, sort: P.v === "tot" ? "tpts" : "gp", find: (r) => r.n, findWord: "Find a player", tint: (r) => (r.hof ? "hof" : ""), empty: po ? "Nobody has played a playoff game for this team in this league yet." : "Nobody has played for this team in this league yet." });
	const kept = TP_kept();
	return `<section>${t}<p class="note">His numbers for this team only, in this league (real seasons before it are not counted). Seasons: every season he played for the team, in the regular season or the playoffs. Now: on the team today. ${P.v === "tot" ? "Totals." : "A game: FG% needs 3 shots a game, 3P% one three, FT% 1.5 free throws."}${kept ? " " + esc(kept) : ""}</p></section>`;
}
addPage({ id: "team/players", name: "Players", chip: "Players", ord: 30, hint: "Everyone who ever played for a franchise, with his numbers there", words: "franchise players all time everyone who played for the team career with team",
	pickers: () => [TP_PT0, { pick: "phase", opts: [["r", "Regular season", "Season"], ["p", "Playoffs"]] }, { pick: "view", opts: [["pg", "A game"], ["tot", "Totals"]], def: "pg" }],
	also: (P) => [["team/records", "Franchise records"], ["stats/alltime", "All-time leaders", { t: P.t }], ["players/hof", "Hall of Fame"]],
	draw: TP_playersDraw });

/* ---------- Team > Records: the franchise's best, by Stats > Records itself with the team fixed ---------- */
addPage({ id: "team/records", name: "Records", ord: 40, hint: "A franchise's records: single games, seasons, careers and the team's own", words: "franchise records most ever best single game season career team streak",
	pickers: () => [TP_PT0, { k: "v", label: "Which records", opts: [["game", "Single game"], ["season", "A season"], ["career", "A career"], ["team", "Teams"]], def: "game" }, { pick: "phase", opts: [["r", "Regular season", "Season"], ["p", "Playoffs"]] }],
	also: (P) => [["team/players", "Everyone who played here"], ["team/history", "Season by season"]],
	draw: (P) => {
		const rec = PG_page("stats/records"); if (!rec || !rec.draw) return TP_say("mute", "Records come with the Stats pages, which are not here.");
		const body = rec.draw({ v: P.v, ph: P.ph, t: +P.t }, rec);
		return `${body}<section><p class="note">${pglink("stats/records", "The league's records", { v: P.v, ph: P.ph, t: "all" })} · ${pglink("stats/alltime", "All-time leaders of this franchise", { t: +P.t, ph: P.ph })}</p></section>`;
	} });

/* ---------- Team > Draft picks: the picks it owns for the coming drafts, and every pick it made ----------
   Coming: G.picks (the game's own pick list) with the game's own outlook (pkProj) and trade value (pickVal), read only.
   Made: every stored draft (ar-d, once for all seasons), and what each player became (the archive's index). */
const TP_rd = (r) => (r === 1 ? "1st" : r === 2 ? "2nd" : r + "th");
function TP_draftWork(by) { const M = new Map(); for (const D of by["ar-d"] || []) { const n = (D.picks || []).length, half = Math.ceil(n / 2); for (const x of D.picks || []) { if (!M.has(x[1])) M.set(x[1], []); M.get(x[1]).push({ S: D.s, no: x[0], rd: x[0] > half && half > 0 ? 2 : 1, from: x[2], pid: x[3], ovr: x[4], pot: x[5], age: x[6], name: x[7] }); } } return M; }
function TP_picksDraw(P) {
	const tid = +P.t, mine = (G.picks || []).filter((k) => k.t === tid && (typeof pickOpen !== "function" || pickOpen(k) || k.y > G.season)).sort((a, b) => a.y - b.y || a.r - b.r), owed = (G.picks || []).filter((k) => k.o === tid && k.t !== tid && (typeof pickOpen !== "function" || pickOpen(k) || k.y > G.season)).sort((a, b) => a.y - b.y || a.r - b.r);
	const val = (k) => TP_get("pick value", () => pickVal(k), null), proj = (k) => TP_get("pick outlook", () => pkProj(k), "");
	const cols = [{ k: "y", t: "Draft", dir: 1, v: (k) => k.y * 10 + k.r, fmt: (v, k) => `<span class="nm">${k.y} ${TP_rd(k.r)}</span><span class="sub">${k.r === 1 ? "first round" : "second round"}</span>` },
		{ k: "o", t: "Whose", text: true, cls: "tp-l", sv: (k) => (k.o === tid ? "" : team(k.o).ab), html: (k) => (k.o === tid ? "Own" : `${tlink(k.o)}'s`), tip: "Whose pick it was" },
		{ k: "p", t: "Outlook", cls: "tp-w", sort: false, html: (k) => esc(proj(k) || (k.r === 2 ? "second round" : "")) || "–", tip: "Where the game expects it to land" },
		{ k: "v", t: "Value", v: (k) => val(k), dp: 1, tip: "The game's own trade value for it: about 10 is what a 73-rated player in his prime is worth" }];
	const t1 = mine.length ? tbl({ id: "tp-picks", cols, rows: mine, sort: "y", dir: 1, pager: false, find: false }) : `<p class="mute">${tid === G.userTid ? "You have" : "They have"} no picks in the coming drafts.</p>`;
	const away = owed.length ? `<p class="note"><b>Traded away:</b> ${owed.map((k) => `${k.y} ${TP_rd(k.r)} to ${tlink(k.t)}`).join(", ")}.</p>` : "";
	// Past drafts.
	const A = TP_A(), W = A && typeof SP_over === "function" ? TP_get("drafts", () => SP_over("tp-draft", ["ar-d"], TP_draftWork)) : null;
	let past = "";
	if (W === undefined) past = '<p class="note">Loading…</p>';
	else {
		const rows = ((W && W.get(tid)) || []).slice(), ix = A ? TP_get("index", () => A.index()) : null;
		if (ix === undefined) past = '<p class="note">Loading…</p>';
		else {
			const e = (r) => (r.pid && ix ? ix.get(r.pid) || null : null), st = (r) => { const x = e(r); if (!x) return r.pid ? "" : "–"; if (x.on) { const p = byId(r.pid); return p && p.tid === tid ? "On the team" : p && p.tid >= 0 ? "With " + team(p.tid).ab : typeof PP_status === "function" ? PP_status(x) : "Playing"; } return typeof PP_status === "function" ? PP_status(x) : x.hof ? "Hall of Fame" : "Gone"; };
			const pc = [{ k: "S", t: "Draft", dir: -1, v: (r) => r.S * 1000 + (1000 - r.no), fmt: (v, r) => `<span class="nm">${r.S}</span><span class="sub">pick ${r.no}${r.from !== tid ? ` · ${esc(TP_ab(r.S, r.from))}'s` : ""}</span>` },
				{ k: "n", t: "Player", text: true, cls: "tp-l", sv: (r) => r.name || "", html: (r) => `<span class="nm">${r.pid ? plink(r.pid, (e(r) || {}).n || r.name) : esc(r.name || "–")}</span><span class="sub">${[r.age ? "age " + r.age : "", r.ovr >= 0 && r.ovr != null ? `${r.ovr} at the draft` : ""].filter(Boolean).join(" · ")}</span>` },
				{ k: "ss", t: "Seasons", v: (r) => { const x = e(r); return x && x.first ? Math.max(0, (x.on ? G.season : x.last) - x.first + 1) : null; }, tip: "Seasons in this league, from his first to his last (or this one)" },
				{ k: "gp", t: "GP", v: (r) => { const x = e(r); return x && x.t ? x.t[1] : null; }, tip: "Games in this league, any team" },
				{ k: "pts", t: "Pts", v: (r) => { const x = e(r); return x && x.t && x.t[1] ? x.t[3] / x.t[1] : null; }, dp: 1, tip: "Points a game in this league" },
				...(hid() ? [] : [{ k: "best", t: "Best", v: (r) => { const x = e(r); return x ? x.peak || null : null; }, tip: "His best overall rating in a season" }]),
				{ k: "now", t: "Now", text: true, cls: "tp-l", sv: st, html: (r) => esc(st(r)) || "–", tip: "Where he is now" }];
			past = rows.length ? tbl({ id: "tp-picks-made", cols: pc, rows, sort: "S", dir: -1, find: (r) => (e(r) || {}).n || r.name || "", findWord: "Find a player", tint: (r) => ((e(r) || {}).hof ? "hof" : "") }) : `<p class="mute">${A && G.ar && G.ar.last != null ? "No picks made in the drafts kept so far." : "No draft has been held in this league yet. The first comes after the first season's playoffs."}</p>`;
		}
	}
	const kept = TP_kept();
	return `<section><h2 class="d">Coming drafts</h2>${t1}${away}<p class="note">Outlook and value are the game's own, as the trade screen uses them: a value of 10 is about what a 73-rated player in his prime is worth in a trade. A pick's value changes as the season goes on.</p></section>
	<section><h2 class="d">Picks made</h2>${past}<p class="note">What each became: seasons and numbers in this league, his best rating, and where he is now.${kept ? " " + esc(kept) : ""}</p></section>`;
}
addPage({ id: "team/picks", name: "Draft picks", chip: "Picks", ord: 50, hint: "A team's picks in the coming drafts, and every pick it made", words: "draft picks first round second round owed traded lottery drafted who became",
	pickers: () => [TP_PT0],
	also: (P) => [["league/drafts", "Every draft"], ["players/draft", "The draft"], ["players/trade", "Trade"]],
	draw: TP_picksDraw });

/* ---------- Team > Moves: every transaction of a season that names the team ----------
   ARCH.moves(S).tx rows [id, day, kind, pid, tid, tid2, a, b, group] (the season under way from the save), told from
   the team's side in words of our own; every name and team a link. */
const TP_MK = { trade: [5, 10, 11, 13], sign: [2, 3, 4, 6, 8], draft: [1, 12] };
function TP_txWords(r, tid, S) {
	const k = r[2], a = r[6], b = r[7], tl = (x) => (x >= 0 ? tlink(x, TP_ab(S, x), S) : "nobody"), yrs = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, pay = `${money(a / 10)} a year for ${yrs(b, "year")}`;
	if (k === 1) return `Drafted ${ORD(a)}`;
	if (k === 2) return `Signed: ${pay}`;
	if (k === 3) return `Re-signed: ${pay}`;
	if (k === 4) return `Extended: ${money(a / 10)} a year for ${yrs(b, "more season")}`;
	if (k === 5) return r[4] === tid ? `Traded to ${tl(r[5])}` : `Came in a trade from ${tl(r[4])}`;
	if (k === 6) return "Released";
	if (k === 7) return "Retired";
	if (k === 8) return "His contract ran out";
	if (k === 9) return "Left the league: nobody signed him";
	if (k === 10) return r[4] === tid ? `Taken by ${tl(r[5])} in the expansion draft` : `Taken from ${tl(r[4])} in the expansion draft`;
	if (k === 11) { const y = Math.floor(a / 10), rd = a % 10 === 1 ? "first" : "second", whose = b === tid ? "Their own" : `${tl(b)}'s`; return r[4] === tid ? `${whose} ${y} ${rd}-round pick goes to ${tl(r[5])}` : `Gets ${b === tid ? "back its own" : tl(b) + "'s"} ${y} ${rd}-round pick${b === r[4] ? "" : ` from ${tl(r[4])}`}`; }
	if (k === 12) return `Picked ${ORD(a)} in the fantasy draft`;
	if (k === 13) return r[4] === tid ? `Moved to ${tl(r[5])} by the commissioner` : `Moved here from ${tl(r[4])} by the commissioner`;
	return "";
}
function TP_movesDraw(P) {
	const tid = +P.t, S = +P.s, A = TP_A(); if (!A) return TP_say("mute", "Moves are kept by the archive, which this league does not have yet.");
	const M = TP_get("moves " + S, () => A.moves(S)); if (M === undefined) return TP_loading();
	if (!M) return TP_say("mute", `No moves are kept for ${esc(seasonName(S))}.`);
	const kinds = P.k === "all" ? null : TP_MK[P.k] || null;
	// Stage 33a: a trade is one row (as on League > Transactions): every player and pick of the deal, told from this
	// team's side ("Trade with BOS: gets …; sends …"). The archive keeps one row a player or pick, tied by a group id.
	const rows = [], deals = new Map(), isTr = (r) => r[2] === 5 || r[2] === 11;
	for (const r of M.tx || []) {
		if (!(r[4] === tid || r[5] === tid || (r[2] === 11 && r[7] === tid))) continue;
		if (kinds && !kinds.includes(r[2])) continue;
		let w = null; if (r[3]) { w = TP_who(r[3]); if (w === undefined) return TP_loading(); }
		const n = r[3] ? (w ? w.n : "Player " + r[3]) : "";
		if (isTr(r) && (r[4] === tid || r[5] === tid)) {
			const g = r[8] || r[0]; let d = deals.get(g);
			if (!d) { d = { r, n: "", deal: { get: [], send: [], with: [] } }; deals.set(g, d); rows.push(d); }
			const mine = r[5] === tid, o = mine ? r[4] : r[5], y = Math.floor(r[6] / 10), rd = r[6] % 10 === 1 ? "first" : "second";
			const what = r[2] === 5 ? plink(r[3], n) : `${r[7] === tid ? (mine ? "its own" : "its") : tlink(r[7], TP_ab(S, r[7]), S) + "'s"} ${y} ${rd}-round pick${mine && r[7] === tid ? " back" : ""}`;
			(mine ? d.deal.get : d.deal.send).push(what); if (o >= 0 && !d.deal.with.includes(o)) d.deal.with.push(o); if (n) d.n += (d.n ? " " : "") + n;
			continue;
		}
		rows.push({ r, n });
	}
	const and = (l) => (l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l[0] || "nothing"), tls = (l) => and(l.map((x) => tlink(x, TP_ab(S, x), S)));
	const dealHtml = (x) => `<span class="nm">Trade with ${tls(x.deal.with)}</span><span class="sub tp-wh"><b>Gets</b> ${and(x.deal.get)}. <b>Sends</b> ${and(x.deal.send)}.</span>`;
	const dn = (d) => TP_get("day", () => A.dayName(d), "");
	const cols = [{ k: "d", t: "When", dir: 1, v: (x) => x.r[0], fmt: (v, x) => `<span class="nm">${esc(x.r[2] === 10 ? "Expansion draft" : dn(x.r[1]))}</span>`, tip: "When it happened" },
		{ k: "n", t: "Move", text: true, cls: "tp-w", sv: (x) => (x.deal ? "Trade " + x.n : x.n), html: (x) => x.deal ? dealHtml(x) : `${x.r[3] ? `<span class="nm">${plink(x.r[3], x.n)}</span>` : '<span class="nm mute">A draft pick</span>'}<span class="sub tp-wh">${TP_txWords(x.r, tid, S)}${x.r[8] ? " (part of a trade)" : ""}</span>`, tip: "Who, and what happened" }];
	const t = tbl({ id: "tp-moves", cols, rows, sort: "d", dir: 1, find: (x) => x.n, findWord: "Find a player", empty: M.live ? "No moves yet this season." : "No moves of this kind that season." });
	const kept = M.part === 2 ? ` In ${seasonName(S)} moves were kept only from when the full records began.` : M.part === 1 ? " Moves from before the full records are not kept." : "";
	return `<section>${t}<p class="note">A season's moves run from its opening day to the next one: the draft and the summer's signings count with the season before them.${esc(kept)}</p></section>`;
}
addPage({ id: "team/moves", name: "Moves", ord: 60, hint: "A team's trades, signings, releases and draft picks, any season", words: "transactions moves trades signings releases waived contracts extensions log",
	pickers: () => [TP_PT, { pick: "season", opts: () => TP_seasonOpts(1) }, { k: "k", label: "Which moves", opts: [["all", "Every move", "All"], ["trade", "Trades"], ["sign", "Signings and releases", "Signings"], ["draft", "The draft"]], def: "all" }],
	also: (P) => [["league/moves", "Every team's moves"], ["stats/injuries", "Injuries", { s: P.s, t: P.t }], ["team/picks", "Draft picks"]],
	draw: TP_movesDraw });

/* ---------- Team > Money: payroll ahead and behind ----------
   This season and ahead: every contract by season (the cap sheet's rules: his salary through his contract's last season,
   then an extension he signed), money still owed to released players, room under the cap. Past seasons: the payroll at
   each season's end (ar-q salaries, once for all seasons); for your team the books from the season records. */
function TP_payWork(by) { const M = new Map(); for (const Q of by["ar-q"] || []) { const sum = new Map(); for (const r of Q.P || []) { if (!(r[1] >= 0)) continue; const x = sum.get(r[1]) || { pay: 0, n: 0, miss: 0 }; if (r.length > 7 && r[5] >= 0) { x.pay += r[5] / 10; x.n++; } else x.miss++; sum.set(r[1], x); } for (const [tid, x] of sum) { if (!M.has(tid)) M.set(tid, []); M.get(tid).push({ s: Q.s, pay: x.pay, n: x.n, miss: x.miss }); } } const F = new Map(); for (const R of by["ar-s"] || []) if (R.user && R.fin) F.set(R.s, { tid: R.user[0], rev: R.fin[0], exp: R.fin[1] }); M.fin = F; return M; }
function TP_moneyDraw(P) {
	const tid = +P.t, mine = tid === G.userTid, cy = capYear(), cap = opt("cap"), ps = roster(tid), years = [cy, cy + 1, cy + 2, cy + 3, cy + 4];
	const salIn = (p, y) => ((p.exp || 0) >= y ? p.sal : p.ext && p.ext.exp >= y ? p.ext.sal : 0), ends = (p) => (p.ext && p.ext.exp > (p.exp || 0) ? p.ext.exp : p.exp || 0);
	const pay = ps.reduce((a, p) => a + salIn(p, cy), 0) + deadFor(cy, tid), next = committed(cy + 1, tid), tax = typeof TAXL === "function" ? TAXL() : 1e9, hasTax = tax < 1e8;
	const figs = [TP_fig(money(pay), "Payroll"), TP_fig(money(cap), "Cap"), TP_fig(money(Math.abs(cap - pay)), cap - pay >= 0 ? "Cap room" : "Over cap", cap - pay < 0 ? "bad" : ""), TP_fig(hasTax ? money(tax) : "None", "Tax line"), TP_fig(money(next), "Next season")];
	const cols = [{ k: "n", t: "Player", text: true, sv: (p) => p.n, html: (p) => `<span class="nm">${plink(p.id, p.n)}</span><span class="sub">${esc(p.pos)} · ${ovrIn(p)} · ends ${esc(seasonName(ends(p)))}${p.ext ? " (extended)" : ""}</span>` },
		...years.map((y) => ({ k: "y" + y, t: seasonName(y).replace(/^\d\d/, ""), v: (p) => salIn(p, y) || null, fmt: (v) => money(v), tip: `Salary in ${seasonName(y)}` }))];
	const sumRows = years.map((y) => ({ y, c: committed(y, tid), d: deadFor(y, tid), n: ps.filter((p) => salIn(p, y) > 0).length }));
	const scol = [{ k: "y", t: "Season", dir: 1, v: (x) => x.y, fmt: (v) => esc(seasonName(v)) }, { k: "c", t: "Signed", v: (x) => x.c, fmt: (v) => money(v), tip: "Salaries already signed for that season" }, { k: "n", t: "Players", v: (x) => x.n, tip: "Players under contract" }, { k: "d", t: "Released", v: (x) => x.d || null, fmt: (v) => money(v), tip: "Owed to released players (when the league has that rule)" }, { k: "r", t: "Room", v: (x) => cap - x.c, fmt: (v) => `<span class="${v < 0 ? "bad" : ""}">${money(v)}</span>`, tip: "Room under today's cap" }];
	const t1 = tbl({ id: "tp-money", cols, rows: ps.filter((p) => years.some((y) => salIn(p, y) > 0)), sort: "y" + cy, pager: false, find: false, tap: (p) => ({ a: "player", id: p.id }), empty: "Nobody is under contract." });
	const t2 = tbl({ id: "tp-money-ahead", cols: scol, rows: sumRows, sort: "y", dir: 1, pager: false, find: false });
	// Past seasons.
	const A = TP_A(), W = A && typeof SP_over === "function" ? TP_get("payrolls", () => SP_over("tp-pay", ["ar-q", "ar-s"], TP_payWork)) : null;
	let past = "";
	if (W === undefined) past = '<p class="note">Loading…</p>';
	else {
		const fin = new Map(); for (const h of (G.fin && G.fin.hist) || []) fin.set(h.s, h);
		const F = (W && W.fin) || new Map(), rows = ((W && W.get(tid)) || []).slice().map((x) => { const R = F.get(x.s), u = (G.history || []).find((h) => h.s === x.s), f = R ? (R.tid === tid ? R : null) : mine && (!u || u.ut == null || u.ut === tid) ? fin.get(x.s) || null : null; return Object.assign({}, x, { rev: f ? f.rev : null, prof: f ? f.rev - f.exp : null }); });
		const pc = [{ k: "s", t: "Season", dir: -1, v: (x) => x.s, fmt: (v) => esc(seasonName(v)) }, { k: "pay", t: "Payroll", v: (x) => (x.miss && !x.n ? null : x.pay), fmt: (v, x) => money(v) + (x.miss ? ' <span class="mute">*</span>' : ""), tip: "Salaries of the players on the roster at the season's end" }, { k: "n", t: "Players", v: (x) => x.n + x.miss },
			...(rows.some((x) => x.prof != null) ? [{ k: "rev", t: "Revenue", v: (x) => x.rev, fmt: (v) => money(v) }, { k: "prof", t: "Profit", v: (x) => x.prof, fmt: (v) => `<span class="${v < 0 ? "bad" : "good"}">${money(v)}</span>` }] : [])];
		past = rows.length ? tbl({ id: "tp-money-past", cols: pc, rows, sort: "s", dir: -1, find: false }) + (rows.some((x) => x.miss) ? '<p class="note">* Some salaries of that season were not kept (seasons rebuilt from an older save).</p>' : "") : '<p class="mute">No season has finished yet: the first payroll is kept when this season ends.</p>';
	}
	return `<section class="tp-top"><div class="tp-tn"><b>${esc(team(tid).region)} ${esc(team(tid).name)}</b><span>${esc(seasonName(cy))}</span></div><div class="tp-sum tp-s5">${figs.join("")}</div></section>
	<section><h2 class="d">Contracts</h2>${t1}<p class="note">What each player is paid, season by season, until his contract ends; an extension he has signed counts from the season after it.</p>${t2}${deadFor(cy, tid) ? `<p class="note">${money(deadFor(cy, tid))} of this season's payroll goes to released players.</p>` : ""}${mine ? `<p class="note">${pglink("office/money", "Your books: revenue, costs, tickets and staff")} · <button class="lk" data-a="cap">Cap and contracts</button></p>` : ""}</section>
	<section><h2 class="d">Past seasons</h2>${past}</section>`;
}
addPage({ id: "team/money", name: "Money", ord: 70, hint: "A team's payroll by season, every contract and the cap", words: "money payroll salary salaries cap room contracts luxury tax finances budget",
	pickers: () => [TP_PT0],
	also: (P) => [["league/money", "Every team's money"], ...(+P.t === G.userTid ? [["office/money", "Your finances"]] : [])],
	draw: TP_moneyDraw });

/* ---------- Home: one line of the team's main numbers with their league rank, and its payroll ----------
   Drawn by app.js's homeTeamLines under the team rating (one short line): points scored and allowed a game with their
   rank among the league's teams (1st: the most scored, the fewest allowed), and the payroll with its rank (1st: the
   highest). Before the season's first game only the payroll is shown. */
function TP_homeLine(t) {
	const ts = G.teams.filter((x) => x.w + x.l > 0), g = t.w + t.l, rk = (v, all, low) => 1 + all.filter((x) => (low ? x < v : x > v)).length;
	const pays = G.teams.map((x) => payroll(x.tid)), pay = payroll(t.tid), bits = [];
	if (g && ts.length) { const pf = t.pf / g, pa = t.pa / g; bits.push(`scores <b>${f1(pf)}</b> (${ORD(rk(pf, ts.map((x) => x.pf / (x.w + x.l))))})`, `allows <b>${f1(pa)}</b> (${ORD(rk(pa, ts.map((x) => x.pa / (x.w + x.l)), true))})`); }
	bits.push(`payroll <b>${money(pay)}</b> (${ORD(rk(pay, pays))})`);
	const s = bits.join(" · "); return `<p class="note tp-home">${s.charAt(0).toUpperCase() + s.slice(1)}</p>`;
}
