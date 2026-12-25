// The Stats pages (Stage 29): every number, for any season and for all time. Player stats, Leaders, Team stats,
// Player ratings, All-time leaders, Each season's leader, Records, Big games, League averages, Injuries.
// notes/stage-29-stats-pages.md has the design, every formula and minimum, and the functions other files may call.
// Loaded right after archive.js. Private names start with SP_. Nothing here is saved in the league: picker values
// live in the shell's PG_Q, table state in its kit, and what is worked out from the archive in SP (memory).
"use strict";

/* ---------- shared: the archive, seasons, names ----------
   Every reader follows the archive's pattern: the value, undefined while it is being read (the screen is drawn again
   when it arrives: say "Loading…"), or null when nothing is kept. */
const SP = { c: new Map(), k: new Map(), p: new Map(), wm: new WeakMap(), ids: null };
on("load", () => { SP.c.clear(); SP.k.clear(); SP.p.clear(); SP.wm = new WeakMap(); SP.ids = null; });
// Keeps a worked-out list under key, in place of the last one of the same kind: lists of the league as it stands (their
// keys carry the day, SP_now) or of the archive as it stands (its last season and size) are made again when those
// move on, and the older ones must not pile up over a long visit (a day's lists of every career weigh about 1 MB).
function SP_keep(kind, key, v) { const was = SP.k.get(kind); if (was != null && was !== key) SP.c.delete(was); SP.k.set(kind, key); SP.c.set(key, v); return v; }
const SP_A = () => (typeof ARCH !== "undefined" && ARCH ? ARCH : null);
// Calls into the archive: a throw is logged (tests count it) and the page goes on without that piece.
function SP_get(where, f, dflt) { try { return f(); } catch (e) { featureFailed("stats " + where, e); return dflt === undefined ? null : dflt; } }
const SP_q = (id) => PG_Q[id] || {};
// The season under way (its numbers come from the league itself, live); in an offseason the season just played is stored.
const SP_live = (S) => !!G && S === G.season && !(G.ar && G.ar.last === S);
const SP_ab = (S, tid) => { if (!(tid >= 0)) return ""; const A = SP_A(), now = G.teams[tid] ? G.teams[tid].ab : ""; try { return (A && A.ab(S, tid)) || now; } catch (e) { return now; } };
const SP_kept = () => SP_get("kept line", () => (SP_A() ? SP_A().keptLine() || "" : ""), "");
// What changes the league's live numbers: a key for caches of the season under way.
const SP_now = () => [G.id, G.season, G.phase, G.day, (G.po && G.po.pd) || 0, G.players.length, G.ar ? G.ar.last : "", G.ar ? G.ar.x.length : 0, G.ar ? (G.ar.nb || []).length : 0].join("|");
const SP_ids = () => { const k = SP_now(); if (SP.ids && SP.ids.k === k) return SP.ids.m; const m = new Map(); for (const p of G.players) m.set(p.id, p); SP.ids = { k, m }; return m; };
// One player ever: { id, n, pos, dy, hof, on, ... } (the archive's index entry, or the league's own player); null:
// nobody; undefined: the index is being read.
function SP_who(id) {
	const p = SP_ids().get(id); if (p) return { id, n: p.n, pos: p.pos, dy: p.dy, hof: 0, on: true, tid: p.tid, p };
	const A = SP_A(); return A ? SP_get("who", () => A.who(id)) : null;
}
const SP_say = (cls, text) => `<section><p class="${cls}">${text}</p></section>`;
const SP_loading = () => SP_say("note", "Loading…");
// The games a team has played in the season under way (the most of any team).
const SP_liveNg = () => Math.max(1, ...G.teams.map((t) => t.w + t.l));
// A page's sentence about a season with nothing in it yet.
const SP_none = (S) => (SP_live(S) ? "No games have been played yet this season. The numbers start with the first game." : `Nothing is kept for ${esc(seasonName(S))}.`);
// Worked out from every stored season of some kinds, once per league and archived season. fn gets { kind: [records,
// oldest first] }. undefined while the records are read (then the screen is drawn again), null without an archive.
// Each record is read once and not held afterwards (only the result is), so a long league costs little memory.
function SP_over(name, kinds, fn) {
	const A = SP_A(); if (!A || !G || !G.ar) return null;
	const key = `${name}|${G.id}|${G.ar.first}|${G.ar.last}|${G.ar.back ? 1 : 0}|${G.ar.b || 0}`; if (SP.c.has(key)) return SP.c.get(key); if (SP.p.has(key)) return undefined;
	const ss = []; if (G.ar.first != null && G.ar.last != null) for (let s = G.ar.first; s <= G.ar.last; s++) ss.push(s);
	const id = G.id, jobs = []; for (const k of kinds) for (const s of ss) jobs.push(Promise.resolve().then(() => A.load(k, s)).catch(() => null));
	SP.p.set(key, Promise.all(jobs).then((got) => {
		SP.p.delete(key); if (!G || G.id !== id) return;
		const by = {}; kinds.forEach((k, i) => { by[k] = got.slice(i * ss.length, (i + 1) * ss.length).filter((r) => r && typeof r === "object"); });
		let v = null; try { v = fn(by); } catch (e) { featureFailed("stats " + name, e); v = null; }
		SP_keep("over|" + name, key, v); setTimeout(() => { if (G && G.id === id) keepRedraw(); }, 0);
	}));
	return undefined;
}
// The teams a picker offers for season S, named as they were then (the short name from the archive, the full name from
// the real league of that season where the game follows it).
function SP_teamOpts(S, all) {
	const past = S != null && S !== "car" && +S !== G.season;
	const out = G.teams.map((t) => { const ab = past ? SP_ab(+S, t.tid) : t.ab; let th = null; if (past && typeof teamThen === "function") { try { th = teamThen(+S, t.tid, ab); } catch (e) { th = null; } } return [t.tid, th ? `${th.region} ${th.name}` : `${t.region} ${t.name}`, ab]; }).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
	return all ? [["all", all === true ? "All teams" : all], ...out] : out;
}
// A number with a fixed count of decimals ("–" for none).
const SP_f = (v, dp) => (v == null || !Number.isFinite(v) ? "–" : v.toFixed(dp == null ? 1 : dp));

/* ---------- player rows: one season, or whole careers ----------
   SP_seasonRows(S, po): every player who played in season S (po: the playoffs), one row each: his total, under the
   last team he played for; teams lists every team he played for that season, in order, with his part there.
     { rows: [{ id, n, pos, tid, ab, S, s: [17 stats], gs, teams: [{ tid, ab, s, gs }], hof, rook, p }], all: [totals],
       part, live } | { wait: true } | { none: true }
   The season under way comes from the archive's live answer (the same shape), so a player traded this season has one
   row per team there too. Without an archive the season under way comes from the league's players. */
function SP_seasonRows(S, po) {
	const A = SP_A();
	if (!A) return S === G.season ? SP_leagueRows(po) : { none: true };
	const T = SP_get("season " + S, () => A.players(S), null);
	if (T === undefined) return { wait: true }; if (!T) return { none: true };
	let m = SP.wm.get(T); if (!m) SP.wm.set(T, (m = {})); const k = po ? "p" : "r"; if (m[k]) return m[k];
	const by = new Map(); for (const r of (po ? T.O : T.R) || []) { let x = by.get(r[0]); if (!x) by.set(r[0], (x = [])); x.push(r); }
	const rows = [], all = []; let wait = false;
	for (const [pid, rs] of by) {
		const s = Z(); let gs = 0; for (const r of rs) { for (let i = 0; i < 17; i++) s[i] += r[3 + i] || 0; gs = gs < 0 || r[2] < 0 ? -1 : gs + r[2]; }
		if (!(s[0] > 0)) continue; all.push(s);
		const w = SP_who(pid); if (w === undefined) { wait = true; continue; }
		const last = rs[rs.length - 1][1];
		rows.push({ id: pid, n: w ? w.n : "Player " + pid, pos: (w && w.pos) || "", tid: last, ab: last >= 0 ? SP_ab(S, last) : "FA", S, s, gs, teams: rs.map((r) => ({ tid: r[1], ab: r[1] >= 0 ? SP_ab(S, r[1]) : "FA", s: r.slice(3, 20), gs: r[2] })), hof: !!(w && w.hof), rook: !!(w && w.dy === S - 1), p: (w && w.p) || null });
	}
	if (wait) return { wait: true };
	return (m[k] = { rows, all, part: T.part || 0, live: !!T.live, S });
}
// The season under way from the league's players (no archive): as the shell's first Player stats page drew it.
function SP_leagueRows(po) {
	const S = G.season, st = (p) => (po ? p.ps : off() && p.ls ? p.ls : p.s), rows = [], all = [];
	for (const p of G.players) { const s = st(p); if (p.tid < -1 || !s || !(s[0] > 0)) continue; all.push(s); const ab = p.tid >= 0 ? team(p.tid).ab : "FA"; rows.push({ id: p.id, n: p.n, pos: p.pos, tid: p.tid, ab, S, s, gs: -1, teams: [{ tid: p.tid, ab, s, gs: -1 }], hof: false, rook: p.dy === S - 1, p }); }
	return { rows, all, part: 0, live: !off(), S };
}
// Whole careers: one row per player ever (t "all": the archive's index, his totals in this league) or for one franchise
// (his totals with that team, ARCH.franchise). { rows: [{ id, n, pos, tid, ab, s, gs, on, hof, first, last, car: true,
// e, c }] } | { wait } | { none }.
function SP_careerRows(po, t) {
	const A = SP_A(); if (!A) return { none: true };
	const key = ["car", po ? 1 : 0, t, SP_now()].join("|"); if (SP.c.has(key)) return SP.c.get(key);
	const src = [];
	if (t === "all") {
		const ix = SP_get("index", () => A.index()); if (ix === undefined) return { wait: true }; if (!ix) return { none: true };
		for (const e of ix.values()) { const st = po ? e.o : e.t; if (st && st[1] > 0) src.push({ id: e.id, e, gs: st[0], s: st.slice(1, 18) }); }
	} else {
		const fr = SP_get("franchise", () => A.franchise(+t)); if (fr === undefined) return { wait: true };
		for (const x of fr || []) { const st = po ? x.o : x.st; if (st && st[0] > 0) src.push({ id: x.id, e: null, gs: po ? -1 : x.gs, s: st.slice(0, 17), from: x.from, to: x.to }); }
	}
	const rows = [];
	for (const x of src) {
		const e = x.e || SP_who(x.id); if (e === undefined) return { wait: true };
		const on = !!(e && e.on), tid = t === "all" ? (e ? e.tid : -1) : +t, last = x.to || (e && (on ? G.season : e.last)) || 0;
		rows.push({ id: x.id, n: e ? e.n : "Player " + x.id, pos: (e && e.pos) || "", tid, ab: tid >= 0 ? (on && t === "all" ? team(tid).ab : (e && t === "all" && e.ab) || SP_ab(last, tid)) : "", s: x.s, gs: x.gs, on, hof: !!(e && e.hof), first: x.from || (e && e.first) || 0, last, car: true, e, p: (e && e.p) || SP_ids().get(x.id) || null, c: e && e.c });
	}
	return SP_keep(["car", po ? 1 : 0, t].join("|"), key, { rows });
}
// Best single games: season S's (Map pid -> { all: [15], t: Map tid -> [15] }, from ARCH.ratings(S)), or whole careers.
function SP_seasonHighs(S, po) {
	const A = SP_A(); if (!A) return null;
	const Q = SP_get("ratings " + S, () => A.ratings(S)); if (!Q) return Q;
	let m = SP.wm.get(Q); if (!m) SP.wm.set(Q, (m = {})); const k = po ? "hp" : "hr"; if (m[k]) return m[k];
	return (m[k] = SP_highsOf((po ? Q.HO : Q.H) || [], new Map(), S));
}
function SP_highsOf(rows, M, S) {
	for (const r of rows) {
		let x = M.get(r[0]); if (!x) M.set(r[0], (x = { all: null, s: null, t: new Map() }));
		const h = r.slice(2, 17); if (!x.all) { x.all = h.slice(); x.s = h.map(() => S); } else for (let i = 0; i < 15; i++) if (h[i] > x.all[i]) { x.all[i] = h[i]; x.s[i] = S; }
		const y = x.t.get(r[1]); if (!y) x.t.set(r[1], h.slice()); else for (let i = 0; i < 15; i++) if (h[i] > y[i]) y[i] = h[i];
	}
	return M;
}
// Career bests: every stored season's ratings record once (cached), then the season under way added on top.
function SP_careerHighs(po) {
	const A = SP_A(); if (!A) return null;
	const base = SP_over("highs", ["ar-q"], (by) => { const r = new Map(), p = new Map(); for (const Q of by["ar-q"]) { SP_highsOf(Q.H || [], r, Q.s); SP_highsOf(Q.HO || [], p, Q.s); } return { r, p }; });
	if (base === undefined) return undefined; const M0 = base ? (po ? base.p : base.r) : new Map();
	if (!SP_live(G.season)) return M0;
	const key = "highs-live|" + (po ? 1 : 0) + "|" + SP_now(); if (SP.c.has(key) && SP.c.get(key).b === M0) return SP.c.get(key).m;
	const Q = SP_get("ratings live", () => A.ratings(G.season)); if (!Q) return M0;
	const M = new Map(); for (const [id, x] of M0) M.set(id, { all: x.all.slice(), s: x.s.slice(), t: new Map([...x.t].map(([t, h]) => [t, h.slice()])) });
	SP_highsOf((po ? Q.HO : Q.H) || [], M, G.season); SP_keep("highs-live|" + (po ? 1 : 0), key, { b: M0, m: M }); return M;
}

/* ---------- Stats > Player stats ---------- */
const SP_VIEWS = [["pg", "Per game"], ["tot", "Totals"], ["p36", "Per 36 minutes"], ["adv", "Advanced"], ["best", "Best games"]];
// The columns of each view. A: the season's league totals for the advanced numbers (advCtx); car: whole careers
// (advanced numbers that need a season's league totals are left out there).
function SP_statCols(v, A, car) {
	const per = (i) => (s) => s[i] / s[0], q8 = (s, x) => (s[1] >= 8 * s[0] ? x : null), nn = (x) => (x == null || x < 0 ? null : x), c = (k, t, f, dp, tip) => ({ k, t, v: (r) => f(r.s), dp, tip });
	const name = { k: "name", t: "Player", text: true, sv: (r) => r.n, html: (r, n) => `<span class="nm">${plink(r.id, n + ". " + r.n)}</span><span class="sub">${SP_sub(r)}</span>` };
	const gp = c("gp", "GP", (s) => s[0], 0, "Games played"), min = c("min", "Min", per(1), 1, "Minutes a game");
	const ts = c("ts", "TS%", (s) => (s[9] >= 3 * s[0] ? 100 * s[2] / (2 * (s[9] + .44 * s[12])) : null), 1, "True shooting: points per two shots, with free throws counted in");
	if (v === "tot") return [name, gp, c("tmin", "Min", (s) => Math.round(s[1]), 0, "Minutes"), c("tpts", "Pts", (s) => s[2], 0, "Points"), c("treb", "Reb", (s) => s[3], 0, "Rebounds"), c("torb", "OReb", (s) => s[13], 0, "Offensive rebounds"), c("tast", "Ast", (s) => s[4], 0, "Assists"), c("tstl", "Stl", (s) => s[5], 0, "Steals"), c("tblk", "Blk", (s) => s[6], 0, "Blocks"),
		c("tfgm", "FGM", (s) => s[8], 0, "Shots made"), c("tfga", "FGA", (s) => s[9], 0, "Shots taken"), c("ttpm", "3PM", (s) => s[7], 0, "Threes made"), c("ttpa", "3PA", (s) => s[10], 0, "Threes taken"), c("tftm", "FTM", (s) => s[11], 0, "Free throws made"), c("tfta", "FTA", (s) => s[12], 0, "Free throws taken"), c("ttov", "TO", (s) => s[14], 0, "Turnovers"), c("tpf", "PF", (s) => s[15], 0, "Fouls"), c("tpm", "+/−", (s) => s[16], 0, "Team's points margin while he played"),
		{ k: "gs", t: "GS", v: (r) => (r.gs >= 0 ? r.gs : null), tip: "Games started (– where they were not recorded)" }];
	if (v === "p36") return [name, gp, min, ...[["pts", "Pts", 2, "Points"], ["reb", "Reb", 3, "Rebounds"], ["ast", "Ast", 4, "Assists"], ["stl", "Stl", 5, "Steals"], ["blk", "Blk", 6, "Blocks"], ["tpm", "3PM", 7, "Threes made"], ["tov", "TO", 14, "Turnovers"], ["pf", "PF", 15, "Fouls"]].map(([k, t, i, tip]) => c(k, t, (s) => q8(s, 36 * s[i] / s[1]), 1, tip + " per 36 minutes"))];
	if (v === "adv" && car) return [name, gp, min, ts, c("efg", "eFG%", (s) => (s[9] >= 3 * s[0] ? ADV.efg(s) : null), 1, "Shooting with threes counted one and a half times"), c("tovp", "TOV%", (s) => (s[1] >= 8 * s[0] ? nn(ADV.tov(s)) : null), 1, "Turnovers per 100 plays"),
		c("tpr", "3PA rate", (s) => (s[9] >= 3 * s[0] ? 100 * s[10] / s[9] : null), 1, "Threes taken per 100 shots"), c("ftr", "FT rate", (s) => (s[9] >= 3 * s[0] ? 100 * s[12] / s[9] : null), 1, "Free throws taken per 100 shots"), c("ato", "Ast/TO", (s) => (s[14] > 0 ? s[4] / s[14] : null), 2, "Assists for each turnover")];
	if (v === "adv") return [name, gp, min, c("per", "PER", (s) => q8(s, ADV.per(s, A)), 1, "All-round production per minute; 15 is the league average"), c("ewa", "EWA", (s) => ADV.ewa(s, A), 1, "Wins added over a bench-level player"), c("ts", "TS%", (s) => q8(s, nn(ADV.ts(s))), 1, "True shooting: points per two shots, with free throws counted in"), c("efg", "eFG%", (s) => q8(s, nn(ADV.efg(s))), 1, "Shooting with threes counted one and a half times"), c("usg", "USG%", (s) => q8(s, ADV.usg(s, A)), 1, "Share of the team's plays he uses"),
		c("astp", "AST%", (s) => q8(s, ADV.ast(s, A)), 1, "Share of teammates' baskets he assists"), c("rebp", "REB%", (s) => q8(s, ADV.reb(s, A)), 1, "Share of rebounds he takes"), c("stlp", "STL%", (s) => q8(s, ADV.stl(s, A)), 1, "Share of opponents' plays he ends with a steal"), c("blkp", "BLK%", (s) => q8(s, ADV.blk(s, A)), 1, "Share of opponents' two-point shots he blocks"), c("tovp", "TOV%", (s) => q8(s, nn(ADV.tov(s))), 1, "Turnovers per 100 plays")];
	if (v === "best") { const h = (k, t, i, tip) => ({ k: "b" + k, t, v: (r) => (r.hi ? r.hi[i] : null), tip: "Most " + tip + " in one game" }); return [name, gp, h("pts", "Pts", 1, "points"), h("reb", "Reb", 2, "rebounds"), h("ast", "Ast", 3, "assists"), h("stl", "Stl", 4, "steals"), h("blk", "Blk", 5, "blocks"), h("tpm", "3PM", 6, "threes made"), h("fgm", "FGM", 7, "shots made"), h("ftm", "FTM", 10, "free throws made"), h("orb", "OReb", 12, "offensive rebounds"), h("min", "Min", 0, "minutes"), h("pm", "+/−", 14, "points his team won by while he played")]; }
	return [name, gp, min, c("pts", "Pts", per(2), 1, "Points a game"), c("reb", "Reb", per(3), 1, "Rebounds"), c("ast", "Ast", per(4), 1, "Assists"), c("stl", "Stl", per(5), 1, "Steals"), c("blk", "Blk", per(6), 1, "Blocks"), c("tpm", "3PM", per(7), 1, "Threes made"), c("tov", "TO", per(14), 1, "Turnovers"), c("pm", "+/−", per(16), 1, "Team's points margin while he played"),
		c("fgp", "FG%", (s) => (s[9] >= 3 * s[0] ? 100 * s[8] / s[9] : null), 1, "Shots made, of shots taken"), c("tpp", "3P%", (s) => (s[10] >= s[0] ? 100 * s[7] / s[10] : null), 1, "Threes made, of threes taken"), c("ftp", "FT%", (s) => (s[12] >= 1.5 * s[0] ? 100 * s[11] / s[12] : null), 1, "Free throws made"), ts, c("eff", "Eff", (s) => (s[2] + s[3] + s[4] + s[5] + s[6] - (s[9] - s[8]) - (s[12] - s[11]) - s[14]) / s[0], 1, "The box score added up, minus misses and turnovers")];
}
// The line under a player's name: the team or teams he played for (a traded player: every one, in order), his position;
// for a career, where he is now or when he played.
function SP_sub(r) {
	if (r.car) { const yrs = r.first ? `${r.first - 1}–${r.on ? "now" : r.last}` : ""; return [r.tid >= 0 ? (r.on ? "Now " : "") + tlink(r.tid, r.ab || SP_ab(G.season, r.tid)) : r.on ? (r.tid === -2 ? "Prospect" : "Free agent") : "", yrs, esc(r.pos)].filter(Boolean).join(" · "); }
	const ts = (r.teams || [{ tid: r.tid, ab: r.ab }]).map((x) => (x.tid >= 0 ? tlink(x.tid, x.ab, r.S) : esc(x.ab || "FA"))).join(", ");
	return ts + (r.pos ? " · " + esc(r.pos) : "");
}
// Are there playoff numbers for the choice on screen? (this season: the league's; another: the archive's; careers: any
// season with playoffs.)
function SP_hasPO(S) {
	if (S === "car") return (!!G.ar && G.ar.last != null) || G.players.some((p) => (p.ps && p.ps[0] > 0) || (p.hp || []).length > 0);
	if (G.players.some((p) => p.ps && p.ps[0] > 0) && S === G.season) return true;
	const A = SP_A(); if (!A || (S === G.season && SP_live(S))) return false;
	const T = SP_get("players", () => A.players(S)); return T === undefined || !!(T && T.O && T.O.length);
}
const SP_season = (id) => { const s = SP_q(id).s; return s === "car" ? "car" : s != null && PG_seasons().includes(+s) ? +s : G.season; };
// The phase picker: "Season" and "Playoffs" on the closed picker (the wheel says "Regular season"), so three pickers
// fit one line at 390 px.
const SP_phase = (po) => ({ pick: "phase", opts: po ? [["r", "Regular season", "Season"], ["p", "Playoffs"]] : [["r", "Regular season", "Season"]] });
// One picker for whose numbers: a group of players (regulars, everyone, rookies, the watch list; for careers: everyone,
// still playing, left the league, the Hall of Fame) or one team (the teams as they were that season). Its key is the
// shell's team key t, so a link with t=5 from any page opens that team's rows.
function SP_whose(S) {
	const g = S === "car" ? [["all", "Everyone"], ["on", "Still playing", "Playing"], ["gone", "Left the league", "Gone"], ["hof", "Hall of Fame"]] : [["q", "Regulars"], ["all", "Everyone"], ["rook", "Rookies"], ["watch", "Watch list"]];
	return { k: "t", label: "Which players", opts: () => [...g, ...SP_teamOpts(S, false)], def: g[0][0] };
}
// An address from before (w=… for the players, t=… for the team) is read into the one picker.
function SP_fold(id) { const q = PG_Q[id]; if (!q || q.w == null) return; if (q.t == null || q.t === "all" || q.t === "") q.t = q.w; delete q.w; }
// The team a see-also link carries: the chosen team, or none (a group is not a team).
const SP_keepT = (P) => ({ t: typeof P.t === "number" ? P.t : "" });
// Sort a table once by the column a link asked for (go("stats/players", { o: "pts" }): the leaders page uses it).
function SP_once(pid, tid) { const q = PG_Q[pid]; if (!q || !q.o) return null; const k = String(q.o); delete q.o; const st = tblState(tid); if (st) { st.k = k; st.dir = -1; st.page = 0; } return k; }
addPage({ id: "stats/players", nav: "leaders", name: "Player stats", ord: 0, hint: "Every player's numbers, any season or whole careers: tap a column to sort", words: "stats leaders points rebounds assists scoring per game totals career best games highs rookies rookie",
	pickers: () => { SP_fold("stats/players"); const S = SP_season("stats/players"); return [{ pick: "season", opts: () => [...PG_seasons().map((s) => [s, seasonName(s)]), ["car", "Whole careers"]] }, SP_whose(S), SP_phase(SP_hasPO(S)), { pick: "view", opts: SP_VIEWS, def: "pg" }]; },
	also: (P) => [...(hid() ? [] : [["stats/ratings", "Player ratings", SP_keepT(P)]]), ["stats/leaders", "Leaders"], ["stats/teams", "Team stats"], ["stats/alltime", "All-time leaders", { s: "" }], ["league/standings", "Standings"]],
	draw: (P) => {
		const car = P.s === "car", S = car ? null : +P.s, po = P.ph === "p", tm = typeof P.t === "number" ? P.t : null, w = tm == null ? P.t : "all";
		const D = car ? SP_careerRows(po, tm == null ? "all" : tm) : SP_seasonRows(S, po);
		if (D.wait) return SP_loading(); if (D.none) return SP_say("mute", car ? "Careers are kept by the archive, which this league does not have yet." : SP_none(S));
		let rows = D.rows;
		if (!car && tm != null) rows = rows.flatMap((r) => { const x = r.teams.find((y) => y.tid === tm); return x ? [Object.assign({}, r, { tid: x.tid, ab: x.ab, s: x.s, gs: x.gs, teams: [x] })] : []; });
		const ngS = !car && !D.live && w === "q" && !po ? SP_ng(S) : NG(); if (ngS === undefined) return SP_loading();
		const most = car ? 0 : Math.min(ngS, Math.max(1, ...D.all.map((s) => s[0]))), games = (r) => (!D.live ? most : r.tid >= 0 ? team(r.tid).w + team(r.tid).l : NG()), reg = !car && w === "q" && !po;
		rows = rows.filter((r) => (w === "on" ? r.on : w === "gone" ? !r.on : w === "hof" ? r.hof : w === "rook" ? r.rook : w === "watch" ? !!(r.p && r.p.w) : !reg || r.s[0] >= Math.max(1, .6 * games(r))));
		let note = "";
		if (P.v === "best") {
			const H = car ? SP_careerHighs(po) : SP_seasonHighs(S, po); if (H === undefined) return SP_loading();
			rows = rows.map((r) => { const x = H && H.get(r.id), hi = !x ? null : tm != null ? x.t.get(tm) || null : x.all; return Object.assign({}, r, { hi }); });
			note = (car ? "His best game in each column over his career here" : "His best game in each column that season") + (tm != null ? ", with this team." : ".") + " Games before the records were kept are not counted.";
		}
		const A = P.v === "adv" && !car ? advCtx(D.all) : null, id = "pstats-" + P.v + (car ? "-c" : "");
		const want = SP_once("stats/players", id);
		const words = (reg ? "Regulars have played in 60% of their team's games. " : "") + (P.v === "adv" ? (car ? "TS% is true shooting, eFG% counts a three as one and a half shots, TOV% is turnovers per 100 plays, 3PA rate and FT rate are threes and free throws taken per 100 shots. PER, usage and the other shares need each season's league totals, so they are on a season's table, not here. Shooting rates need 3 shots a game, TOV% 8 minutes a game." : "PER rates all-round production per minute, with 15 as the league average. EWA estimates wins added over a bench-level player. USG% is the share of team plays a player uses. Rates need 8 minutes a game.") : P.v === "p36" ? "What each player produces per 36 minutes on the floor. Needs 8 minutes a game." : P.v === "tot" ? (car ? "Career totals in this league. GS is games started, – where some were not recorded." : "Season totals. GS is games started, – where they were not recorded.") : P.v === "best" ? note : "FG% needs 3 shots a game, 3P% one three a game, FT% 1.5 free throws a game. TS% is true shooting; Eff adds up the box score, minus misses and turnovers.") + (car ? " Only seasons played in this league count; real seasons before it are on All-time leaders." : "");
		const kept = car || D.part ? SP_kept() : "";
		const sort = want || (P.v === "adv" ? (car ? "ts" : "per") : P.v === "tot" ? "tpts" : P.v === "best" ? "bpts" : "pts");
		return `<section>${tbl({ id, qid: "pstats", cols: SP_statCols(P.v, A, car), rows, sort, findWord: "Find a player", tap: (r) => (PG_can(r.id) ? { a: "player", id: r.id } : null), tint: (r) => (r.hof ? "hof" : r.tid === G.userTid && (!car || r.on) ? "me" : ""),
			empty: car ? "Nobody here yet." : !SP_live(S) ? "Nobody here that season." : po ? "No playoff games have been played yet." : w === "watch" ? "Nobody on your watch list has played yet. Open a player and tap Watch to add him." : "No games played yet." })}<p class="note">Tap a column to sort; tap it again to turn the order round. ${esc(words)}${kept ? " " + esc(kept) : ""}</p></section>`;
	} });
addNav({ id: "stats-tot", area: "stats", ord: 1, label: "Season totals", hint: "Total points, rebounds and the rest, instead of per game", words: "totals sum whole season", to: { page: "stats/players", q: { v: "tot" } } });
addNav({ id: "stats-p36", area: "stats", ord: 2, label: "Stats per 36 minutes", words: "per 36 rate", to: { page: "stats/players", q: { v: "p36" } } });
addNav({ id: "stats-adv", area: "stats", ord: 3, label: "Advanced stats", hint: "PER, true shooting, usage and more", words: "per ewa ts efg usg advanced efficiency", to: { page: "stats/players", q: { v: "adv" } } });
addNav({ id: "stats-best", area: "stats", ord: 4, label: "Best games of each player", hint: "His most points, rebounds and the rest in one game", words: "highs career highs season highs best game most", to: { page: "stats/players", q: { v: "best" } } });
addNav({ id: "stats-careers", area: "stats", ord: 6, label: "Career stats of every player", hint: "One row per player who ever played in this league", words: "career totals all players ever history", to: { page: "stats/players", q: { s: "car" } } });

// League > History's career points list became All-time leaders, whole careers (the row keeps its id).
addNav({ id: "career-pts", area: "stats", ord: 21, label: "Career points", hint: "The highest scorers ever, real seasons before this league counted too", words: "all time scoring list career points", to: { page: "stats/alltime", q: { k: "pts", c: "all", t: "all", ph: "r" } } });

/* ---------- Stats > Player ratings ---------- */
const SP_RAT = [["cre", "Cre", 0, "Shot creation"], ["ins", "Ins", 7, "Inside scoring"], ["tp", "3pt", 8, "Three-point shot"], ["ft", "FT", 9, "Free throws"], ["pas", "Pas", 2, "Passing"], ["hnd", "Hnd", 10, "Ball security"], ["orb", "OReb", 11, "Offensive rebounding"], ["drb", "DReb", 12, "Defensive rebounding"], ["def", "Def", 4, "Defense"], ["rim", "Rim", 13, "Rim protection"], ["stl", "Stl", 14, "Steals"], ["sta", "Sta", 5, "Stamina"]];
// A past season's ratings (as they were at its end): { rows, part } | { wait } | { none }.
function SP_ratRows(S) {
	const A = SP_A(); if (!A) return { none: true };
	const Q = SP_get("ratings " + S, () => A.ratings(S)); if (Q === undefined) return { wait: true }; if (!Q) return { none: true };
	let m = SP.wm.get(Q); if (!m) SP.wm.set(Q, (m = {})); if (m.rat) return m.rat;
	const rows = [];
	for (const x of Q.P || []) { const w = SP_who(x[0]); if (w === undefined) return { wait: true }; rows.push({ id: x[0], n: w ? w.n : "Player " + x[0], pos: (w && w.pos) || "", tid: x[1], age: x[2], ovr: x[3], pot: x[4] >= 0 ? x[4] : null, r: x.length > 7 ? x.slice(7) : null, rook: !!(w && w.dy === S - 1), hof: !!(w && w.hof), p: (w && w.p) || null, S }); }
	return (m.rat = { rows, part: Q.part || 0 });
}
addPage({ id: "stats/ratings", nav: "stats-rat", name: "Player ratings", ord: 10, when: () => !hid(), hint: "Every player's ratings, any season; type a name to find him", words: "overall potential ovr pot ratings skills find player search",
	pickers: () => { const S = SP_season("stats/ratings"), now = S === G.season; return [{ pick: "season" }, { pick: "team", all: "All teams", arrows: false, opts: () => SP_teamOpts(S, true) }, { k: "w", label: "Which players", opts: [["any", "Everyone"], ["team", "On a team"], ["fa", "Free agents"], ...(now ? [["pro", "Draft prospects"]] : []), ["rook", "Rookies"], ["watch", "Watch list"]], def: "any" }]; },
	also: [["stats/players", "Player stats"], ["players/fa", "Free agents"], ["players/draft"]],
	draw: (P) => {
		const S = +P.s, now = S === G.season;
		let rows;
		if (now) { const plus = off() ? 1 : 0; rows = G.players.filter((p) => p.tid >= -2).map((p) => ({ id: p.id, n: p.n, pos: p.pos, tid: p.tid, age: age(p) + plus, ovr: p.ovr, pot: p.pot, r: p.r, rook: p.tid >= 0 && p.dy === G.season - 1, p, S })); }
		else { const D = SP_ratRows(S); if (D.wait) return SP_loading(); if (D.none) return SP_say("mute", SP_none(S)); rows = D.rows; }
		rows = rows.filter((x) => (P.t === "all" || x.tid === +P.t) && (P.w === "fa" ? x.tid === -1 : P.w === "pro" ? x.tid === -2 : P.w === "rook" ? x.rook : P.w === "watch" ? !!(x.p && x.p.w) : P.w === "any" ? true : x.tid >= 0));
		const cols = [{ k: "name", t: "Player", text: true, sv: (x) => x.n, html: (x, n) => `<span class="nm">${plink(x.id, n + ". " + x.n)}</span><span class="sub">${x.tid >= 0 ? tlink(x.tid, SP_ab(S, x.tid), now ? null : S) : x.tid === -1 ? "Free agent" : "Prospect"} · ${esc(x.pos)}</span>` },
			{ k: "ovr", t: "Ovr", v: (x) => x.ovr, tip: "Overall" }, { k: "pot", t: "Pot", v: (x) => x.pot, tip: "Potential" }, { k: "age", t: "Age", v: (x) => x.age }, ...SP_RAT.map(([k, t, i, tip]) => ({ k, t, v: (x) => (x.r ? x.r[i] : null), tip }))];
		const gaps = !now && rows.some((x) => !x.r);
		return `<section>${tbl({ id: "pratings", cols, rows, sort: "ovr", findWord: "Find a player by name", tap: (x) => (PG_can(x.id) ? { a: "player", id: x.id } : null), tint: (x) => (x.hof ? "hof" : x.tid === G.userTid ? "me" : ""), empty: P.w === "watch" ? "Your watch list is empty. Open a player and tap Watch to add him." : "Nobody here." })}<p class="note">Tap a column to sort. ${now ? "" : `Ratings as they were at the end of ${esc(seasonName(S))}. `}${SP_RAT.map((x) => x[3].toLowerCase()).join(", ")}.${gaps ? " Players whose ratings were not kept that season show only overall and age." : ""}</p></section>`;
	} });

/* ---------- leaders: the stats, their minimums, the lists ----------
   SP_LD: the stats a leaders list can be about. i: the stat's place in a stat line (a count: per game or a total);
   m, a: made and tried (a percentage); ts: true shooting; adv: an advanced number (needs the season's league totals).
   Minimums (the archive's own rule, so its stored leaders agree): per game and advanced 60% of the season's games
   (advanced also 8 minutes a game); FG% 300 made, 3P% 82, FT% 125, true shooting 300 shots made, over 82 games (scaled
   to the season's length, or to the games played so far). Playoffs: 4 games (or the most anyone has played), FG% and
   true shooting 30 made, 3P% 10, FT% 15. */
const SP_LD = [
	{ k: "pts", n: "Points", s: "Points", h: "Pts", i: 2 }, { k: "reb", n: "Rebounds", s: "Rebounds", h: "Reb", i: 3 }, { k: "ast", n: "Assists", s: "Assists", h: "Ast", i: 4 },
	{ k: "stl", n: "Steals", s: "Steals", h: "Stl", i: 5 }, { k: "blk", n: "Blocks", s: "Blocks", h: "Blk", i: 6 }, { k: "tpm", n: "Threes made", s: "Threes", h: "3PM", i: 7 }, { k: "min", n: "Minutes", s: "Minutes", h: "Min", i: 1 },
	{ k: "fgp", n: "Field goal percentage", s: "FG%", h: "FG%", m: 8, a: 9, need: 300, needP: 30, car: 3000, carP: 300 }, { k: "tpp", n: "Three-point percentage", s: "3P%", h: "3P%", m: 7, a: 10, need: 82, needP: 10, car: 750, carP: 80 },
	{ k: "ftp", n: "Free throw percentage", s: "FT%", h: "FT%", m: 11, a: 12, need: 125, needP: 15, car: 1000, carP: 120 }, { k: "ts", n: "True shooting", s: "TS%", h: "TS%", ts: true, need: 300, needP: 30, car: 3000, carP: 300 },
	{ k: "per", n: "PER (all-round rating)", s: "PER", h: "PER", adv: "per" }, { k: "ewa", n: "Wins added (EWA)", s: "Wins added", h: "EWA", adv: "ewa" }];
const SP_LDK = Object.fromEntries(SP_LD.map((d) => [d.k, d]));
// Career minimums: per game 300 games (regular season, over 82-game seasons, scaled to the league's length) or 50
// playoff games; percentages d.car shots, threes or free throws tried (d.carP in the playoffs): a season's lists count
// what was made, as the archive's stored leaders do; a career's count what was tried.
const SP_CAR_GP = 300, SP_CAR_GPP = 50;
const SP_carGp = (po) => (po ? SP_CAR_GPP : Math.round(SP_CAR_GP * NG() / 82));
const SP_carNeed = (d, po) => (po ? d.carP : Math.round(d.car * NG() / 82));
// The value of stat d for a stat line s (17 numbers), or null when the line does not qualify. Q: { po, view, ng (the
// season's games), most (the most games anyone played), A (advCtx), car (a career) }.
function SP_val(d, s, Q) {
	if (!s || !(s[0] > 0)) return null;
	const gpNeed = Q.car ? SP_carGp(Q.po) : Q.po ? Math.min(4, Q.most) : .6 * Q.ng, sc = Q.ng / 82;
	if (d.i != null) return Q.view === "tot" ? s[d.i] : s[0] >= gpNeed ? s[d.i] / s[0] : null;
	if (d.m != null) { if (Q.car) return s[d.a] >= SP_carNeed(d, Q.po) && s[d.a] > 0 ? 100 * s[d.m] / s[d.a] : null; const need = Q.po ? d.needP : d.need * sc; return s[d.m] >= need && s[d.a] > 0 ? 100 * s[d.m] / s[d.a] : null; }
	if (d.ts) { if (Q.car) return s[9] >= SP_carNeed(d, Q.po) ? 100 * s[2] / (2 * (s[9] + .44 * s[12])) : null; const need = Q.po ? d.needP : d.need * sc; return s[8] >= need && s[9] + s[12] > 0 ? 100 * s[2] / (2 * (s[9] + .44 * s[12])) : null; }
	if (d.adv && Q.A) return s[0] >= gpNeed && s[1] >= 8 * s[0] ? ADV[d.adv](s, Q.A) : null;
	return null;
}
const SP_fmt = (d, v, view) => (v == null ? "–" : d.i != null && view === "tot" ? Math.round(v).toLocaleString() : v.toFixed(d.m != null || d.ts || d.i != null || d.adv ? 1 : 0));
// The season's games a team plays (a finished season: its record's; the season under way: the most played so far).
function SP_ng(S) {
	if (SP_live(S)) return SP_liveNg();
	const A = SP_A(); if (!A) return NG();
	const x = SP_get("season " + S, () => A.season(S)); if (x === undefined) return undefined; return (x && x.ng) || NG();
}
// Every stat's qualified list for one season, phase and view, best first: Map key -> [{ r, v }] (cached per record).
function SP_leadAll(D, S, po, view, ng) {
	let m = SP.wm.get(D); if (!m) SP.wm.set(D, (m = {})); const key = view + "|" + ng; if (m[key]) return m[key];
	const most = Math.max(1, ...D.rows.map((r) => r.s[0])), Q = { po, view, ng, most, A: advCtx(D.all) }, out = new Map();
	for (const d of SP_LD) { const l = []; for (const r of D.rows) { const v = SP_val(d, r.s, Q); if (v != null && Number.isFinite(v)) l.push({ r, v }); } l.sort((a, b) => b.v - a.v); out.set(d.k, l); }
	return (m[key] = out);
}
// What the minimums are, in words, for the note under a list.
function SP_minWords(po, ng, live) {
	if (po) return "Per game and advanced lists need 4 playoff games (or the most anyone has played). FG% and true shooting need 30 shots made, 3P% 10 threes, FT% 15 free throws.";
	const sc = ng / 82, n = (x) => Math.round(x * sc);
	return `Per game and advanced lists need 60% of ${live ? "the games played so far" : "the season's games"} (${Math.ceil(.6 * ng)} of ${ng}); PER and wins added also 8 minutes a game. FG% needs ${n(300)} shots made, 3P% ${n(82)} threes, FT% ${n(125)} free throws, true shooting ${n(300)} shots made.`;
}
// A stat's column in Player stats, and the view it is on, for "every player, sorted by this".
const SP_PSCOL = { pts: ["pts", "tpts"], reb: ["reb", "treb"], ast: ["ast", "tast"], stl: ["stl", "tstl"], blk: ["blk", "tblk"], tpm: ["tpm", "ttpm"], min: ["min", "tmin"], fgp: ["fgp"], tpp: ["tpp"], ftp: ["ftp"], ts: ["ts"], per: ["per"], ewa: ["ewa"] };
function SP_fullLink(d, S, po, view) {
	const c = SP_PSCOL[d.k], tot = view === "tot" && c.length > 1, v = d.adv ? "adv" : tot ? "tot" : "pg";
	return pglink("stats/players", `Every player, sorted by ${d.adv ? d.s : d.n.toLowerCase()} ›`, { s: S === G.season ? "" : S, ph: po ? "p" : "", v: v === "pg" ? "" : v, t: tot ? "all" : "", o: tot ? c[1] : c[0] });
}
const SP_nameCol = (S, extra) => ({ k: "name", t: "Player", text: true, sort: false, sv: (x) => x.r.n, html: (x, n) => `<span class="nm">${plink(x.r.id, n + ". " + x.r.n)}</span><span class="sub">${extra ? extra(x) : SP_sub(x.r)}</span>` });

/* ---------- Stats > Leaders ----------
   The chosen stat's top ten, then one row per stat with its leader (a tap shows that stat's ten). Twenty lists of ten
   would be six screens; this is under two, and every list is one tap away. */
addPage({ id: "stats/leaders", name: "Leaders", ord: 5, hint: "Who leads the league in each stat, any season", words: "leaders top ten best scorers rebounding assists league leaders season",
	pickers: () => { const S = SP_season("stats/leaders"); return [{ pick: "season" }, SP_phase(SP_hasPO(S)), { pick: "view", opts: [["pg", "Per game"], ["tot", "Totals"]], def: "pg" }, { k: "k", label: "Which stat", opts: SP_LD.map((d) => [d.k, d.n, d.s]), def: "pts" }]; },
	also: [["stats/byyear", "Each season's leader"], ["stats/alltime", "All-time leaders", { s: "" }], ["stats/players", "Player stats"], ["stats/records", "Records", { s: "" }]],
	draw: (P) => {
		const S = +P.s, po = P.ph === "p", D = SP_seasonRows(S, po);
		if (D.wait) return SP_loading(); if (D.none || !D.rows.length) return SP_say("mute", D.none ? SP_none(S) : po ? "No playoff games have been played yet." : SP_none(S));
		const ng = SP_ng(S); if (ng === undefined) return SP_loading();
		const L = SP_leadAll(D, S, po, P.v, ng), d = SP_LDK[P.k] || SP_LD[0], list = L.get(d.k) || [], pct = d.m != null;
		const top = tbl({ id: "lead-top", pager: false, find: false, cols: [SP_nameCol(S), { k: "gp", t: "GP", sort: false, v: (x) => x.r.s[0], tip: "Games played" }, ...(pct ? [{ k: "ma", t: "Made", sort: false, v: (x) => `${x.r.s[d.m]}–${x.r.s[d.a]}`, tip: "Made and tried" }] : []), { k: "v", t: d.h, sort: false, v: (x) => x.v, fmt: (v) => `<b>${SP_fmt(d, v, P.v)}</b>`, tip: d.n }],
			rows: list.slice(0, 10), tap: (x) => (PG_can(x.r.id) ? { a: "player", id: x.r.id } : null), tint: (x) => (x.r.hof ? "hof" : x.r.tid === G.userTid ? "me" : ""), empty: "Nobody has reached the minimum yet." });
		const every = tbl({ id: "lead-all", pager: false, find: false, cols: [{ k: "stat", t: "Stat", sort: false, html: (x) => `<span class="nm">${esc(x.d.n)}</span>` }, { k: "who", t: "Leader", sort: false, cls: "sp-l", html: (x) => (x.top ? `<span class="nm">${plink(x.top.r.id, x.top.r.n)}</span><span class="sub">${SP_sub(x.top.r)}</span>` : '<span class="mute">Nobody yet</span>') }, { k: "v", t: "Best", sort: false, html: (x) => `<b>${x.top ? SP_fmt(x.d, x.top.v, P.v) : "–"}</b>` }],
			rows: SP_LD.map((x) => ({ d: x, top: (L.get(x.k) || [])[0] || null })), tap: (x) => ({ a: "spld", k: x.d.k }), rowCls: (x) => (x.d.k === d.k ? "sp-on" : "") });
		const kept = D.part ? SP_kept() : "";
		return `<section><h2 class="d sp-h">${esc(d.n)} <small>${esc(seasonName(S))}${po ? " playoffs" : ""}${d.i != null ? (P.v === "tot" ? ", totals" : ", a game") : ""}</small></h2>${top}<p class="sp-more">${SP_fullLink(d, S, po, P.v)}</p></section>
		<section><h2 class="d sp-h">Every stat's leader</h2>${every}<p class="note">Tap a stat to see its top ten. ${esc(SP_minWords(po, ng, SP_live(S)))}${kept ? " " + esc(kept) : ""}</p></section>`;
	} });
// A stat chosen in "Every stat's leader": its top ten, at the top of the page. The page jumps up under the finger, so
// taps are ignored for a moment (a second quick tap would land on a player of the new list and open him).
ACTS.spld = (d) => { PG_set("stats/leaders", "k", d.k); UI.keepScroll = false; if (typeof NAVQUIET !== "undefined") NAVQUIET = Date.now() + NAV_QUIET_MS; };

/* ---------- careers: every player ever, for the all-time lists ----------
   From the archive's index: in-league totals (t regular season, o playoffs, each [gs, ...17]) and c, the whole career
   with real seasons before this league ([games, points, rebounds, assists]); or, for one franchise, his totals there. */
function SP_everyone(po, t) {
	if (typeof t === "number") return SP_careerRows(po, t);
	const A = SP_A(); if (!A) return { none: true };
	const key = ["every", po ? 1 : 0, SP_now()].join("|"); if (SP.c.has(key)) return SP.c.get(key);
	const ix = SP_get("index", () => A.index()); if (ix === undefined) return { wait: true }; if (!ix) return { none: true };
	const rows = [];
	for (const e of ix.values()) {
		const st = po ? e.o : e.t; if (!(st && st[1] > 0) && !(e.c && e.c[0] > 0)) continue;
		rows.push({ id: e.id, n: e.n, pos: e.pos || "", tid: e.tid, ab: e.on && e.tid >= 0 ? team(e.tid).ab : e.ab || "", s: st && st[1] > 0 ? st.slice(1, 18) : null, gs: st ? st[0] : -1, on: !!e.on, hof: !!e.hof, first: e.first, last: e.on ? G.season : e.last, car: true, c: e.c || null, e, p: e.on ? SP_ids().get(e.id) || null : null });
	}
	return SP_keep("every|" + (po ? 1 : 0), key, { rows });
}
// The all-time stats: SP_LD's counts as totals ("pts") and per game ("pts-g"), the percentages, games and a few more
// totals, and the whole-career choices that count real seasons before this league ("c-pts": games, points, rebounds,
// assists only; regular season and the whole league only).
const SP_AT = [
	{ k: "gp", n: "Games", s: "Games", h: "GP", i: 0, tot: 1 }, ...SP_LD.filter((d) => d.i != null).map((d) => Object.assign({}, d, { tot: 1 })),
	{ k: "orb", n: "Offensive rebounds", s: "Off. rebounds", h: "OReb", i: 13, tot: 1 }, { k: "fgm", n: "Shots made", s: "Shots made", h: "FGM", i: 8, tot: 1 }, { k: "ftm", n: "Free throws made", s: "Free throws", h: "FTM", i: 11, tot: 1 }, { k: "tov", n: "Turnovers", s: "Turnovers", h: "TO", i: 14, tot: 1 }, { k: "gs", n: "Games started", s: "Starts", h: "GS", gs: 1, tot: 1 },
	...SP_LD.filter((d) => d.i != null).map((d) => Object.assign({}, d, { k: d.k + "-g", n: d.n + " a game", s: d.s + " a game" })),
	...SP_LD.filter((d) => d.m != null || d.ts)];
// Whole careers, real seasons before this league counted too: only games, points, rebounds and assists are kept that
// way (the index's c), so only those four have the choice, and only for the regular season and the whole league.
const SP_WHOLE = { gp: 0, pts: 1, reb: 2, ast: 3 };
const SP_ATK = Object.fromEntries(SP_AT.map((d) => [d.k, d]));
// A career row's value for stat d (null: not on the list). whole: count real seasons before this league (SP_WHOLE).
function SP_carVal(d, r, po, whole) {
	if (whole) return r.c && r.c[0] > 0 && r.c[SP_WHOLE[d.k]] > 0 ? r.c[SP_WHOLE[d.k]] : null;
	if (!r.s) return null;
	if (d.gs) return r.gs > 0 ? r.gs : null;
	if (d.tot) return r.s[d.i] > 0 ? r.s[d.i] : null;
	return SP_val(d, r.s, { po, view: "pg", ng: NG(), most: 1, car: true });
}
// The all-time list for one stat, best first: [{ r, v }] (cached per league state).
function SP_atList(d, po, t, whole) {
	const D = SP_everyone(po, t); if (D.wait || D.none) return D;
	let m = SP.wm.get(D); if (!m) SP.wm.set(D, (m = {})); const k = d.k + (whole ? "|w" : ""); if (m[k]) return m[k];
	const l = []; for (const r of D.rows) { const v = SP_carVal(d, r, po, whole); if (v != null && Number.isFinite(v)) l.push({ r, v }); }
	l.sort((a, b) => b.v - a.v || a.r.n.localeCompare(b.r.n)); return (m[k] = { list: l });
}
const SP_atFmt = (d, v) => (v == null ? "–" : d.tot ? Math.round(v).toLocaleString() : v.toFixed(1));
function SP_atWords(d, po, team, whole) {
	const where = whole ? "Whole careers: real seasons before this league are counted too." : `In this league only${team ? ", with this team" : ""}: real seasons before the league are not counted.`;
	const min = d.i != null && !d.tot ? ` Per game lists need ${SP_carGp(po)} ${po ? "playoff " : ""}games.` : d.m != null || d.ts ? ` ${d.s} needs ${SP_carNeed(d, po).toLocaleString()} ${d.k === "tpp" ? "threes" : d.k === "ftp" ? "free throws" : "shots"} taken.` : "";
	return where + min;
}

/* ---------- Stats > All-time leaders ---------- */
const SP_atPick = () => ({ k: "k", label: "Which stat", opts: SP_AT.map((d) => [d.k, d.n, d.s && d.s.length < d.n.length ? d.s : undefined].filter((x) => x !== undefined)), def: "pts" });
// The whole-career choice, offered only where it applies (a stat SP_WHOLE keeps, regular season, the whole league).
function SP_wholePick(id) {
	const q = SP_q(id), ok = SP_WHOLE[q.k || "pts"] != null && q.ph !== "p" && !(q.t != null && q.t !== "" && Number.isFinite(+q.t) && G.teams[+q.t]);
	return { k: "c", label: "Which seasons count", opts: ok ? [["here", "In this league only", "This league"], ["all", "Whole career, real seasons too", "Whole career"]] : [["here", "In this league only", "This league"]], def: "here" };
}
addPage({ id: "stats/alltime", name: "All-time leaders", chip: "All-time", ord: 20, hint: "Career leaders of everyone who ever played in this league", words: "all time career leaders most points ever history greatest whole career",
	pickers: () => { SP_fold("stats/alltime"); return [SP_atPick(), SP_whose("car"), SP_phase(!!(G.ar && G.ar.last != null) || G.players.some((p) => p.ps && p.ps[0] > 0)), SP_wholePick("stats/alltime")]; },
	also: [["stats/records", "Records"], ["stats/byyear", "Each season's leader"], ["stats/players", "Every career", { s: "car" }], ["stats/leaders", "This season's leaders"]],
	draw: (P) => {
		const po = P.ph === "p", tm = typeof P.t === "number" ? P.t : null, w = tm == null ? P.t : "all", d = SP_ATK[P.k] || SP_ATK.pts, whole = P.c === "all", L = SP_atList(d, po, tm == null ? "all" : tm, whole);
		if (L.wait) return SP_loading(); if (L.none) return SP_say("mute", "The all-time lists are kept by the archive, which this league does not have yet.");
		const list = L.list.filter((x) => (w === "on" ? x.r.on : w === "gone" ? !x.r.on : w === "hof" ? x.r.hof : true)), pct = d.m != null;
		const cols = [SP_nameCol(null), { k: "gp", t: "GP", v: (x) => (whole ? x.r.c[0] : x.r.s ? x.r.s[0] : null), tip: whole ? "Games, real seasons included" : "Games played in this league" }, ...(pct ? [{ k: "ma", t: "Made", sort: false, v: (x) => `${x.r.s[d.m].toLocaleString()}–${x.r.s[d.a].toLocaleString()}`, tip: "Made and tried" }] : []), { k: "v", t: d.h, v: (x) => x.v, fmt: (v) => `<b>${SP_atFmt(d, v)}</b>`, tip: d.n }];
		const none = !L.list.length ? (G.ar && G.ar.last == null && !G.players.some((p) => p.s && p.s[0] > 0) ? "Nobody has played a game in this league yet. The lists start with the first game." : "Nobody has reached the minimum yet.") : "Nobody here.";
		const kept = SP_kept();
		return `<section><h2 class="d sp-h">${esc(d.n)} <small>${tm != null ? esc(team(tm).region + " " + team(tm).name) + ", " : ""}${po ? "playoffs" : "regular season"}</small></h2><p class="note sp-scope">${esc(SP_atWords(d, po, tm != null, whole))}</p>${tbl({ id: "alltime", cols, rows: list, sort: "v", findWord: "Find a player", find: (x) => x.r.n, tap: (x) => (PG_can(x.r.id) ? { a: "player", id: x.r.id } : null), tint: (x) => (x.r.hof ? "hof" : ""), empty: none })}<p class="note">Players still in the league say "Now" and their team. ${kept ? esc(kept) : ""}</p></section>`;
	} });

/* ---------- Stats > Each season's leader ----------
   One row per season: that season's leader, and who led all careers (in this league) when it ended. Worked out once from
   every season's player record and season record (SP_over), then the season under way is added from the league. */
const SP_BY = SP_LD.filter((d) => !d.adv);
function SP_byWork(by) {
	const ngOf = new Map(by["ar-s"].map((x) => [x.s, x.ng || NG()])), out = [], C = { r: new Map(), p: new Map() };
	for (const rec of by["ar-p"].slice().sort((a, b) => a.s - b.s)) {
		const S = rec.s, ng = ngOf.get(S) || NG(), row = { s: S, part: rec.part || 0 };
		for (const po of [false, true]) {
			const M = new Map(), cum = C[po ? "p" : "r"];
			for (const r of (po ? rec.O : rec.R) || []) { let x = M.get(r[0]); if (!x) M.set(r[0], (x = { tid: r[1], s: Z() })); x.tid = r[1]; for (let i = 0; i < 17; i++) x.s[i] += r[3 + i] || 0; }
			for (const [pid, x] of M) { let c = cum.get(pid); if (!c) cum.set(pid, (c = Z())); for (let i = 0; i < 17; i++) c[i] += x.s[i]; }
			const most = Math.max(1, ...[...M.values()].map((x) => x.s[0])), L = {}, CL = {};
			for (const d of SP_BY) for (const view of d.i != null ? ["pg", "tot"] : ["pg"]) {
				let b = null; for (const [pid, x] of M) { const v = SP_val(d, x.s, { po, view, ng, most }); if (v != null && Number.isFinite(v) && (!b || v > b[2])) b = [pid, x.tid, v, x.s[0]]; }
				let c = null; for (const [pid, s] of cum) { const v = SP_val(d, s, { po, view, ng: NG(), most: 1, car: true }); if (v != null && Number.isFinite(v) && (!c || v > c[1])) c = [pid, v]; }
				L[d.k + "|" + view] = b; CL[d.k + "|" + view] = c;
			}
			row[po ? "p" : "r"] = { L, C: CL, n: M.size };
		}
		out.push(row);
	}
	return out;
}
addPage({ id: "stats/byyear", name: "Each season's leader", chip: "Each season", ord: 25, hint: "Who led the league in a stat, season after season", words: "leaders every season by season history champion scoring title through the years",
	pickers: () => [{ k: "k", label: "Which stat", opts: SP_BY.map((d) => [d.k, d.n, d.s]), def: "pts" }, { pick: "view", opts: [["pg", "Per game"], ["tot", "Totals"]], def: "pg" }, SP_phase(!!(G.ar && G.ar.last != null) || G.players.some((p) => p.ps && p.ps[0] > 0))],
	also: [["stats/leaders", "Leaders"], ["stats/alltime", "All-time leaders"], ["stats/records", "Records"]],
	draw: (P) => {
		const po = P.ph === "p", d = SP_LDK[P.k] || SP_BY[0], view = d.i != null ? P.v : "pg", key = d.k + "|" + view, ph = po ? "p" : "r";
		const W = SP_over("byyear", ["ar-p", "ar-s"], SP_byWork); if (W === undefined) return SP_loading();
		const atD = d.i != null ? (view === "tot" ? SP_ATK[d.k] : SP_ATK[d.k + "-g"]) : SP_ATK[d.k], at = SP_atList(atD, po, "all"); if (at.wait) return SP_loading();
		const rows = [];
		// The season under way: its leader so far, and the career leader now.
		if (SP_live(G.season)) { const D = SP_seasonRows(G.season, po); if (D.wait) return SP_loading(); if (!D.none && D.rows.length) { const top = (SP_leadAll(D, G.season, po, view, SP_liveNg()).get(d.k) || [])[0], c = at.list ? at.list[0] : null; rows.push({ s: G.season, live: true, b: top ? [top.r.id, top.r.tid, top.v, top.r.s[0]] : null, c: c ? [c.r.id, c.v] : null }); } }
		for (const x of (W || []).slice().reverse()) { const y = x[ph]; if (y && y.n) rows.push({ s: x.s, part: x.part, b: y.L[key], c: y.C[key] }); }
		if (!rows.length) return SP_say("mute", po ? "No playoffs have been played in this league yet." : "No season has been played in this league yet. The first leader shows here once games are played.");
		const nm = (id) => { const w = SP_who(id); return w ? w.n : ""; }, fmt = (v) => SP_fmt(d, v, view);
		const cols = [{ k: "s", t: "Season", dir: -1, v: (x) => x.s, fmt: (v, x) => `<span class="nm">${esc(seasonName(v))}</span>${x.live ? '<span class="sub">so far</span>' : ""}` },
			{ k: "who", t: "Leader", text: true, cls: "sp-l", sv: (x) => (x.b ? nm(x.b[0]) : ""), html: (x) => (x.b ? `<span class="nm">${plink(x.b[0], nm(x.b[0]))}</span><span class="sub">${x.b[1] >= 0 ? tlink(x.b[1], SP_ab(x.s, x.b[1]), x.s) : "FA"}</span>` : '<span class="mute">Nobody</span>') },
			{ k: "v", t: d.h, v: (x) => (x.b ? x.b[2] : null), fmt: (v) => `<b>${fmt(v)}</b>` },
			{ k: "car", t: "Career leader", text: true, cls: "sp-l", sv: (x) => (x.c ? nm(x.c[0]) : ""), html: (x) => (x.c ? `<span class="nm">${plink(x.c[0], nm(x.c[0]))}</span><span class="sub">${SP_atFmt(atD, x.c[1])}</span>` : '<span class="mute">Nobody yet</span>'), tip: "Who led all careers in this league when that season ended" }];
		const act = at.list ? at.list.find((x) => x.r.on) : null, best = at.list ? at.list[0] : null;
		const lead = (x, words) => `<div><span class="mute">${words}</span><b>${x ? `${plink(x.r.id, x.r.n)} <span class="sp-v">${SP_atFmt(atD, x.v)}</span>` : "Nobody yet"}</b></div>`;
		const kept = SP_kept();
		return `<section><h2 class="d sp-h">${esc(d.n)} <small>${d.i != null ? (view === "tot" ? "totals" : "a game") : ""}${po ? (d.i != null ? ", " : "") + "playoffs" : ""}</small></h2><div class="list sp-lead">${lead(act, "Leads among players in the league now")}${lead(best, "Leads all time")}</div>
		${tbl({ id: "byyear", cols, rows, sort: "s", dir: -1, find: (x) => (x.b ? nm(x.b[0]) : "") + " " + (x.c ? nm(x.c[0]) : ""), findWord: "Find a player" })}<p class="note">Career numbers count seasons in this league only. ${esc(SP_atWords(atD, po, false, false).replace(/^In this league only[^.]*\. ?/, ""))} ${esc(SP_minWords(po, NG(), false))}${kept ? " " + esc(kept) : ""}</p></section>`;
	} });

/* ---------- a box score of any season (kept for good: your games, the Finals, every big game; every game of this
   season and the last) ----------
   UI.sheet = { k: "spbox", s, d, i } (season, day code, the game's place in its day), or data-a="spbox" data-s data-d
   data-i on any button or row. ARCH.box answers from memory, the box database or the archive. */
SHEETS.spbox = (s) => {
	const S = +s.s, d = +s.d, i = +s.i, A = SP_A(); if (!A || !Number.isInteger(S) || !Number.isInteger(d) || !Number.isInteger(i)) return "";
	const b = SP_get("box", () => A.box(S, d, i));
	const head = `<h2 class="d">Box score</h2><p class="note">${esc(A.dayName(d))} · ${esc(seasonName(S))}</p>`;
	if (b === undefined) return head + '<p class="note">Loading…</p>';
	if (!b) return head + '<p class="mute">The box score of this game was not kept. The game keeps every box score of this season and the last, and for good your team\'s games, the Finals and every big game.</p>';
	const then = (tid) => { const ab = SP_ab(S, tid); let t = null; try { t = typeof teamThen === "function" ? teamThen(S, tid, ab) : null; } catch (e) { t = null; } return Object.assign({}, team(tid) || {}, t || {}, { ab }); }, th = then(b.h), ta = then(b.a), q = b.q || [[], []];
	return `<h2 class="d">${esc(ta.ab)} ${b.as}, ${esc(th.ab)} ${b.hs}</h2><p class="note">${esc(A.dayName(d))} · ${esc(seasonName(S))} · at ${esc(th.region || th.ab)}</p>
	${q[0] && q[0].length ? `<div class="scroll"><table><tr><th>Team</th>${q[0].map((_, k) => `<th>${k < 4 ? "Q" + (k + 1) : "OT" + (k > 4 ? k - 3 : "")}</th>`).join("")}<th>Final</th></tr>${[[ta, b.a, q[1], b.as], [th, b.h, q[0], b.hs]].map(([t, tid, x, f]) => `<tr><td>${tlink(tid, t.ab, S)}</td>${(x || []).map((v) => `<td>${v}</td>`).join("")}<td><b>${f}</b></td></tr>`).join("")}</table></div>` : ""}
	<h2 class="d">${esc(ta.name || ta.ab)} ${b.as}</h2>${boxTable((b.b[1] || []).filter((r) => r[1] > 0))}<h2 class="d">${esc(th.name || th.ab)} ${b.hs}</h2>${boxTable((b.b[0] || []).filter((r) => r[1] > 0))}<p class="note">Tap a player to open his page.</p>`;
};
SHEETS.spbox.addr = true;
ACTS.spbox = (d) => { UI.sheet = { k: "spbox", s: +d.s, d: +d.d, i: +d.i, id: `spbox${d.s}-${d.d}-${d.i}` }; };
const SP_boxBtn = (S, dk, i, words) => `<button class="lk sp-box" data-a="spbox" data-s="${S}" data-d="${dk}" data-i="${i}">${esc(words || "Box score")}</button>`;

/* ---------- Stats > Team stats ----------
   ARCH.season(S).ts: the 41 numbers G.tstat counts for every team from each game's box score (history.js, Stage 23),
   kept at the season's end; the season under way live. The formulas are Stage 23's (HI_tsCalc): possessions = shots +
   0.44 x free throws - offensive rebounds + turnovers, averaged over the two teams; pace = 48 x possessions / (player
   minutes / 5); offense and defense = 100 x points / possessions. */
function SP_tsCalc(x) {
	if (!x || !x[0]) return null;
	const g = x[0], o = (k) => x[k], d = (k) => x[k + 14], P = (o(9) + .44 * o(12) - o(13) + o(14) + d(9) + .44 * d(12) - d(13) + d(14)) / 2, gm = x[1] / 5 || 48 * g;
	const side = (v) => ({ pts: v(2) / g, reb: v(3) / g, orb: v(13) / g, ast: v(4) / g, stl: v(5) / g, blk: v(6) / g, tov: v(14) / g, pf: v(15) / g, tpa: v(10) / g, fta: v(12) / g,
		fg: v(9) ? 100 * v(8) / v(9) : null, efg: v(9) ? 100 * (v(8) + .5 * v(7)) / v(9) : null, p2: v(9) - v(10) ? 100 * (v(8) - v(7)) / (v(9) - v(10)) : null, p3: v(10) ? 100 * v(7) / v(10) : null, ft: v(12) ? 100 * v(11) / v(12) : null,
		tpr: v(9) ? 100 * v(10) / v(9) : null, ftr: v(9) ? 100 * v(12) / v(9) : null, tovp: v(9) + .44 * v(12) + v(14) ? 100 * v(14) / (v(9) + .44 * v(12) + v(14)) : null, rtg: P ? 100 * v(2) / P : null, t: (k) => v(k) });
	const me = side(o), op = side(d);
	me.orbp = o(13) + (d(3) - d(13)) ? 100 * o(13) / (o(13) + d(3) - d(13)) : null; op.orbp = d(13) + (o(3) - o(13)) ? 100 * d(13) / (d(13) + o(3) - o(13)) : null;
	return { g, w: x[40], pace: 48 * P / gm, net: me.rtg - op.rtg, me, op, plan: x.slice(30, 40), planN: x[30] + x[31] + x[32] + x[33] };
}
// The real team's pace that season (real-player leagues, seasons up to 2026), as Stage 23 measures it.
function SP_realPace(tid, S) { const t = team(tid); if (G.fake || S > 2026 || typeof PACE === "undefined" || !PACE[S] || !t) return null; const d = DATA["s" + S] && DATA["s" + S].teams.find((x) => x[8] === t.fr); return d && d[9] ? PACE[S] * d[9] / 1000 : null; }
// Every team's numbers in season S: { rows: [{ tid, t (the team as it was: ab, region, name, colours), c, w, l, pf, pa }],
// ts (true when the team totals were kept), part, games: [counted, played] } | { wait } | { none }.
function SP_tsRows(S, po) {
	const T0 = G.tstat;
	// The season under way, or the one just played (kept until the next one starts): the league's own counts, always fresh.
	if (T0 && T0.s === S && Array.isArray(T0.r)) {
		const src = (po ? T0.p : T0.r) || [], rows = [];
		for (const t of G.teams) { const c = SP_tsCalc(src[t.tid]); if (c) rows.push({ tid: t.tid, t, c, w: t.w, l: t.l, pf: t.pf, pa: t.pa }); }
		const got = rows.reduce((a, r) => a + r.c.g, 0) / 2, want = G.teams.reduce((a, t) => a + t.w + t.l, 0) / 2;
		return { rows, ts: true, part: T0.part || 0, games: !po && got < want ? [got, want] : null, cur: true, po: (T0.p || []).some((y) => y && y[0]) };
	}
	const A = SP_A(); if (!A) return { none: true };
	const rec = SP_get("season " + S, () => A.season(S)); if (rec === undefined) return { wait: true }; if (!rec) return { none: true };
	let m = SP.wm.get(rec); if (!m) SP.wm.set(rec, (m = {})); const k = po ? "p" : "r"; if (m[k]) return m[k];
	const ts = rec.ts, src = ts ? (po ? ts.p : ts.r) || [] : null, rows = [];
	for (const x of rec.T || []) {
		const tid = x[0], c = src ? SP_tsCalc(src[tid]) : null; if (src && !c) continue; if (!src && po) continue;
		const now = team(tid) || {}; rows.push({ tid, t: { tid, ab: x[1], region: x[2], name: x[3], c1: x[6] || now.c1, c2: x[7] || now.c2 }, c, w: x[8], l: x[9], pf: x[10], pa: x[11] });
	}
	const got = src ? rows.reduce((a, r) => a + r.c.g, 0) / 2 : 0, want = rows.reduce((a, r) => a + r.w + r.l, 0) / 2;
	return (m[k] = { rows, ts: !!src, part: ts ? ts.part || 0 : 0, games: !po && src && got < want ? [got, want] : null, cur: false, po: !!(ts && (ts.p || []).some((y) => y && y[0])) });
}
// Ranks for the columns that have a direction (1: more is better, -1: less is better, 0: ranked by most): ties share.
function SP_ranks(rows, cols) {
	const R = new Map();
	for (const c of cols) { if (!c.rk) continue; const vals = rows.map((r) => c.v(r)).filter((v) => v != null && Number.isFinite(v)), m = new Map(); for (const r of rows) { const v = c.v(r); if (v == null || !Number.isFinite(v)) continue; m.set(r, 1 + vals.filter((z) => (c.rk < 0 ? z < v - 1e-9 : z > v + 1e-9)).length); } R.set(c.k, m); }
	return R;
}
const SP_TSV = [["pg", "Per game"], ["tot", "Totals"], ["opp", "Opponents"], ["adv", "Advanced"], ["plan", "Game plans"]];
function SP_tsCols(v, D, S) {
	const me = (f, dp, k, t, rk, tip) => ({ k, t, dp, rk, tip, v: (r) => (r.c ? r.c.me[f] : null) }), op = (f, dp, k, t, rk, tip) => ({ k, t, dp, rk, tip, v: (r) => (r.c ? r.c.op[f] : null) }), tot = (i, k, t, tip) => ({ k, t, dp: 0, tip, v: (r) => (r.c ? r.c.me.t(i) : null) });
	const real = !G.fake && D.rows.some((r) => SP_realPace(r.tid, S));
	if (!D.ts) return [{ k: "w", t: "W", v: (r) => r.w }, { k: "l", t: "L", v: (r) => r.l }, { k: "pts", t: "Pts", dp: 1, rk: 1, v: (r) => (r.w + r.l ? r.pf / (r.w + r.l) : null), tip: "Points a game" }, { k: "opts", t: "Opp", dp: 1, rk: -1, dir: 1, v: (r) => (r.w + r.l ? r.pa / (r.w + r.l) : null), tip: "Points allowed a game" }, { k: "diff", t: "Diff", dp: 1, rk: 1, v: (r) => (r.w + r.l ? (r.pf - r.pa) / (r.w + r.l) : null), tip: "Average margin" }];
	if (v === "tot") return [{ k: "g", t: "G", v: (r) => r.c.g, tip: "Games" }, tot(2, "pts", "Pts", "Points"), { k: "opts", t: "Opp", dp: 0, v: (r) => r.c.op.t(2), tip: "Points allowed", dir: 1 }, tot(8, "fgm", "FGM", "Shots made"), tot(9, "fga", "FGA", "Shots taken"), tot(7, "tpm", "3PM", "Threes made"), tot(10, "tpa", "3PA", "Threes taken"), tot(11, "ftm", "FTM", "Free throws made"), tot(12, "fta", "FTA", "Free throws taken"), tot(3, "reb", "Reb", "Rebounds"), tot(13, "orb", "OReb", "Offensive rebounds"), tot(4, "ast", "Ast", "Assists"), tot(5, "stl", "Stl", "Steals"), tot(6, "blk", "Blk", "Blocks"), tot(14, "tov", "TO", "Turnovers"), tot(15, "pf", "PF", "Fouls")];
	if (v === "opp") return [op("pts", 1, "opts", "Pts", -1, "Points allowed a game"), op("fg", 1, "ofg", "FG%", -1, "Opponents' shooting"), op("p2", 1, "op2", "2P%", -1, "Opponents' two-point shooting"), op("p3", 1, "op3", "3P%", -1, "Opponents' three-point shooting"), op("tpa", 1, "otpa", "3PA", -1, "Threes opponents take a game"), op("fta", 1, "ofta", "FTA", -1, "Free throws opponents take a game"), op("reb", 1, "oreb", "Reb", -1, "Opponents' rebounds a game"), op("orb", 1, "oorb", "OReb", -1, "Opponents' offensive rebounds a game"), op("ast", 1, "oast", "Ast", -1, "Opponents' assists a game"), op("tov", 1, "otov", "TO", 1, "Turnovers opponents make a game")].map((c) => Object.assign(c, { dir: c.rk < 0 ? 1 : -1 }));
	if (v === "adv") return [{ k: "pace", t: "Pace", dp: 1, rk: 0, v: (r) => r.c.pace, tip: "Trips down the floor (possessions) a game" }, ...(real ? [{ k: "real", t: "Real", dp: 1, v: (r) => SP_realPace(r.tid, S), tip: "The real team's pace that season" }] : []), me("rtg", 1, "off", "Off", 1, "Points scored per 100 trips"), op("rtg", 1, "def", "Def", -1, "Points allowed per 100 trips"), { k: "net", t: "Net", dp: 1, rk: 1, v: (r) => r.c.net, fmt: (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1), tip: "Offense minus defense: points per 100 trips" },
		me("efg", 1, "efg", "eFG%", 1, "Shooting with threes counted one and a half times"), me("tpr", 1, "tpr", "3PA%", 0, "Shots taken from three, of every 100"), me("ftr", 1, "ftr", "FT rate", 1, "Free throws taken per 100 shots"), me("tovp", 1, "tovp", "TOV%", -1, "Turnovers per 100 trips"), me("orbp", 1, "orbp", "OReb%", 1, "Share of its own misses the team gets back"), op("efg", 1, "oefg", "Opp eFG%", -1, "Opponents' shooting, threes counted one and a half times")];
	if (v === "plan") return [["bal", "Balanced", 0], ["in", "Inside", 1], ["three", "Threes", 2], ["star", "Star", 3], ["norm", "Normal D", 4], ["press", "Press", 5], ["pack", "Pack", 6]].map(([k, t, i]) => ({ k: "pl-" + k, t, v: (r) => r.c.plan[i], tip: "Games with this plan" }));
	return [{ k: "g", t: "G", v: (r) => r.c.g, tip: "Games" }, { k: "w", t: "W", v: (r) => r.c.w, tip: "Wins" }, me("pts", 1, "pts", "Pts", 1, "Points a game"), op("pts", 1, "opts", "Opp", -1, "Points allowed a game"), { k: "diff", t: "Diff", dp: 1, rk: 1, v: (r) => r.c.me.pts - r.c.op.pts, tip: "Average margin" }, me("fg", 1, "fg", "FG%", 1, "Shots made, of shots taken"), me("p3", 1, "p3", "3P%", 1, "Threes made, of threes taken"), me("ft", 1, "ft", "FT%", 1, "Free throws made"), me("reb", 1, "reb", "Reb", 1, "Rebounds"), me("orb", 1, "orb", "OReb", 1, "Offensive rebounds"), me("ast", 1, "ast", "Ast", 1, "Assists"), me("stl", 1, "stl", "Stl", 1, "Steals"), me("blk", 1, "blk", "Blk", 1, "Blocks"), me("tov", 1, "tov", "TO", -1, "Turnovers"), me("pf", 1, "pf", "PF", -1, "Fouls")].map((c) => (c.k === "opts" ? Object.assign(c, { dir: 1 }) : c));
}
addPage({ id: "stats/teams", nav: "league-teamstats", name: "Team stats", ord: 7, hint: "Every team's numbers, any season: per game, totals, opponents, pace and efficiency", words: "team stats pace offense defense efficiency four factors plans table compare opponents rank",
	pickers: () => { const S = SP_season("stats/teams"), D = SP_tsRows(S === "car" ? G.season : S, false); return [{ pick: "season" }, SP_phase(!!(D && D.po)), { pick: "view", opts: SP_TSV, def: "pg" }]; },
	also: [["league/standings", "Standings"], ["stats/averages", "League averages"], ["stats/players", "Player stats"], ["league/teams", "Power rankings"]],
	draw: (P) => {
		const S = +P.s, po = P.ph === "p", D = SP_tsRows(S, po);
		if (D.wait) return SP_loading(); if (D.none) return SP_say("mute", SP_none(S));
		if (!D.rows.length || (D.ts && !D.rows.some((r) => r.c))) return SP_say("mute", po ? "No playoff games have been played yet." : SP_live(S) ? "No games have been played yet this season. The table fills in with the first game." : `Nothing is kept for ${esc(seasonName(S))}.`);
		const v = D.ts ? P.v : "pg", cols0 = SP_tsCols(v, D, S), R = SP_ranks(D.rows, cols0), cur = D.cur;
		const cols = [{ k: "team", t: "Team", text: true, sv: (r) => r.t.ab, html: (r, n) => `<span class="team"><span class="tb-rk">${n}</span>${badge(r.t, 22)}${tlink(r.tid, r.t.ab, S)}</span>` },
			...cols0.map((c) => Object.assign({}, c, { fmt: (val, r) => { const h = c.fmt ? c.fmt(val, r) : SP_f(val, c.dp == null ? 0 : c.dp), rk = R.get(c.k) && R.get(c.k).get(r); return rk ? `${h}<small class="sp-rk">${rk}</small>` : h; } }))];
		const sort = v === "adv" ? "net" : v === "opp" ? "opts" : v === "plan" ? "pl-bal" : "pts";
		const words = { pg: "Per game, counted for the team each game was played for: a traded player's games stay with his old team.", tot: "Season totals.", opp: "What opponents did against each team, per game. Fewest points allowed first.", adv: "Pace is trips down the floor (possessions) a game" + (cols0.some((c) => c.k === "real") ? "; Real is the real team's pace that season" : "") + ". Off and Def are points scored and allowed per 100 trips, Net the difference. eFG% counts a three as one and a half shots, 3PA% is the share of shots taken from three, FT rate free throws per 100 shots, TOV% turnovers per 100 trips, OReb% the share of its own misses a team gets back, Opp eFG% the opponents' shooting.", plan: "How many games each team played with each plan. Inside is attack the rim, Star is run the offense through one player, Press is pressure the ball, Pack is pack the paint. Computer teams' coaches pick a plan for each opponent; yours follow your Team strategy." }[v];
		const gaps = [!D.ts ? `Team totals were not kept for ${seasonName(S)}: only each team's record and points are known.` : "", D.part === 1 && cur ? "Adding this season's earlier games from the box scores on this device…" : D.games ? `These numbers count ${D.games[0]} of the ${D.games[1]} games played: games from before team stats were kept are not all here.` : "", v === "plan" && D.rows.some((r) => r.c && r.c.planN < r.c.g) ? "Game plans are counted from when this page arrived." : ""].filter(Boolean).join(" ");
		return `<section>${tbl({ id: "tstats-" + v + (D.ts ? "" : "-wl"), cols, rows: D.rows, sort, find: false, tap: (r) => (cur && D.ts ? { a: "spts", tid: r.tid, po: po ? 1 : 0 } : { a: "viewteam", tid: r.tid, s: typeof S === "number" ? S : "" }), tint: (r) => (r.tid === G.userTid ? "me" : "") })}<p class="note">${esc(words)} The small number under each is the team's rank (1 is the best). Tap a column to sort, again to turn it round${cur && D.ts ? "; tap a team for its full line" : ""}.${gaps ? " " + esc(gaps) : ""}</p></section>`;
	} });
ACTS.spts = (d) => { UI.sheet = { k: "hits", tid: +d.tid, po: +d.po ? 1 : 0, id: "hits" + d.tid }; };
// League > Teams keeps its power rankings; where its team stats and injury report went:
// (The line "Also: Team stats · Injuries" this file drew in the slot league-teams is gone: Stage 33a put the page's own
// See also line under its table, right below it, with Team stats twice. Power rankings' See also names both pages now.)

/* ---------- Stats > Records ----------
   Single games (ARCH.bests), seasons (every season's player record), careers (the index or the franchise) and teams
   (every season record and every result). The whole league or one franchise; regular season or playoffs. */
const SP_RG = [[1, "Points"], [2, "Rebounds"], [3, "Assists"], [4, "Steals"], [5, "Blocks"], [6, "Threes made"], [12, "Offensive rebounds"], [7, "Shots made"], [10, "Free throws made"], [0, "Minutes"]];
// Where a single game sits in its season's notable list (for its box score): [day, index] or null; undefined: being read.
function SP_findGame(S, id, tid, hi, v, po) {
	const A = SP_A(); if (!A) return null; const N = SP_get("notable " + S, () => A.notable(S)); if (N === undefined) return undefined; if (!N) return null;
	const g = N.find((x) => x.id === id && x.tid === tid && (po ? x.dk >= 1000 : x.dk < 999) && (hi === 0 ? x.min === v : hi === 14 ? x.st[14] === v : x.st[hi - 1] === v)); return g ? [g.dk, g.i] : null;
}
// A franchise's best playoff game in each stat (the order of ARCH.HI), from every season's ratings record (HO: each
// player's best playoff game with each team), worked out once; the season under way added on top. [{ v, id, tid, s }]
// (ARCH.bests keeps only each season's five best playoff games of the whole league, which misses most teams' marks.)
function SP_teamPoBest(tm) {
	const A = SP_A(); if (!A) return null;
	const up = (out, r, S) => { for (let i = 0; i < 15; i++) { const v = r[2 + i]; if (v > 0 && (!out[i] || v > out[i].v)) out[i] = { v, id: r[0], tid: r[1], s: S }; } };
	const base = SP_over("pohigh", ["ar-q"], (by) => { const M = new Map(); for (const Q of by["ar-q"].slice().sort((a, b) => a.s - b.s)) for (const r of Q.HO || []) { let t = M.get(r[1]); if (!t) M.set(r[1], (t = [])); up(t, r, Q.s); } return M; });
	if (base === undefined) return undefined;
	const out = ((base && base.get(tm)) || []).slice();
	if (SP_live(G.season)) { const Q = SP_get("ratings live", () => A.ratings(G.season)); if (Q === undefined) return undefined; for (const r of (Q && Q.HO) || []) if (r[1] === tm) up(out, r, G.season); }
	return out;
}
// Season records, worked out once from every season (finished seasons only).
const SP_RS = [...[2, 3, 4, 5, 6, 7].map((i) => ({ k: "t" + i, i, tot: 1 })), ...[2, 3, 4, 5, 6, 7].map((i) => ({ k: "g" + i, i })), ...SP_LD.filter((d) => d.m != null)];
const SP_STN = ["Games", "Minutes", "Points", "Rebounds", "Assists", "Steals", "Blocks", "Threes made"];
function SP_srWork(by) {
	const ngOf = new Map(by["ar-s"].map((x) => [x.s, x.ng || NG()])), out = { r: { L: {}, T: {} }, p: { L: {}, T: {} } };
	const put = (o, k, v, pid, tid, S, gp) => { if (v != null && Number.isFinite(v) && (!o[k] || v > o[k][0])) o[k] = [v, pid, tid, S, gp]; };
	for (const rec of by["ar-p"]) {
		const S = rec.s, ng = ngOf.get(S) || NG();
		for (const po of [false, true]) {
			const O = out[po ? "p" : "r"], M = new Map(), rows = (po ? rec.O : rec.R) || [];
			for (const r of rows) { let x = M.get(r[0]); if (!x) M.set(r[0], (x = { tid: r[1], s: Z() })); x.tid = r[1]; for (let i = 0; i < 17; i++) x.s[i] += r[3 + i] || 0; }
			const most = Math.max(1, ...[...M.values()].map((x) => x.s[0])), mostT = Math.max(1, ...rows.map((r) => r[3]));
			for (const d of SP_RS) {
				const Q = { po, view: d.tot ? "tot" : "pg", ng, most }; const dd = d.m != null ? d : { i: d.i };
				for (const [pid, x] of M) put(O.L, d.k, SP_val(dd, x.s, Q), pid, x.tid, S, x.s[0]);
				const QT = { po, view: Q.view, ng, most: mostT };
				for (const r of rows) { if (r[1] < 0) continue; const T = (O.T[r[1]] = O.T[r[1]] || {}); put(T, d.k, SP_val(dd, r.slice(3, 20), QT), r[0], r[1], S, r[3]); }
			}
		}
	}
	return out;
}
// Team records, worked out once from every season record and every result; the season under way's results added.
function SP_trGames(g, S, acc) {
	const run = new Map();
	for (let k = 0; k + 5 < g.length + 0; k += 6) {
		const dk = g[k], h = g[k + 1], a = g[k + 2], hs = g[k + 3], as = g[k + 4]; if (dk === 999) continue; const po = dk >= 1000, O = acc[po ? "p" : "r"];
		for (const [t, us, them, o] of [[h, hs, as, a], [a, as, hs, h]]) {
			const T = (O[t] = O[t] || {}), L = O.L, win = us > them;
			const best = (o2, key, v, x) => { if (!o2[key] || v > o2[key][0]) o2[key] = [v, ...x]; };
			best(T, "most", us, [t, S, o]); best(L, "most", us, [t, S, o]); best(T, "fewest", -us, [t, S, o]); best(L, "fewest", -us, [t, S, o]);
			if (win) { best(T, "win", us - them, [t, S, o, us, them]); best(L, "win", us - them, [t, S, o, us, them]); }
			if (!po) { const r = run.get(t) || [0, 0]; if (win) { r[0]++; r[1] = 0; } else { r[1]++; r[0] = 0; } run.set(t, r); best(T, "wst", r[0], [t, S]); best(L, "wst", r[0], [t, S]); best(T, "lst", r[1], [t, S]); best(L, "lst", r[1], [t, S]); }
		}
	}
}
function SP_trWork(by) {
	const acc = { r: { L: {} }, p: { L: {} } }, titles = new Map(), recs = { L: {} };
	for (const x of by["ar-s"]) {
		if (x.champ >= 0) titles.set(x.champ, (titles.get(x.champ) || 0) + 1);
		for (const t of x.T || []) { const g = t[8] + t[9]; if (!g) continue; const p = t[8] / g, T = (recs[t[0]] = recs[t[0]] || {}); for (const o of [T, recs.L]) { if (!o.best || p > o.best[0]) o.best = [p, t[0], x.s, t[8], t[9]]; if (!o.worst || -p > o.worst[0]) o.worst = [-p, t[0], x.s, t[8], t[9]]; } }
	}
	for (const x of by["ar-g"]) SP_trGames(x.g || [], x.s, acc);
	return { acc, titles, recs };
}
addPage({ id: "stats/records", nav: "records", name: "Records", ord: 30, hint: "The best ever in this league: single games, seasons, careers and teams", words: "records most ever best single game season career franchise team streak",
	pickers: () => [{ k: "v", label: "Which records", opts: [["game", "Single game"], ["season", "A season"], ["career", "A career"], ["team", "Teams"]], def: "game" }, SP_phase(!!(G.ar && G.ar.last != null) || G.players.some((p) => p.ps && p.ps[0] > 0)), { pick: "team", all: "Whole league", arrows: false, opts: () => SP_teamOpts(G.season, "Whole league") }],
	also: [["stats/alltime", "All-time leaders"], ["stats/games", "Big games"], ["stats/byyear", "Each season's leader"], ["league/history", "History"]],
	draw: (P) => {
		const A = SP_A(); if (!A) return SP_say("mute", "Records are kept by the archive, which this league does not have yet.");
		const po = P.ph === "p", tm = P.t === "all" ? null : +P.t, rows = [], kept = SP_kept(), on = SP_get("since", () => A.since().on); // (the first season recorded whole)
		const who = (id, tid, S, extra) => { const w = SP_who(id); return `<span class="nm">${plink(id, w ? w.n : "")}</span><span class="sub">${tid >= 0 ? tlink(tid, SP_ab(S, tid), S) : "FA"}${S ? " · " + esc(seasonName(S)) : ""}${extra || ""}</span>`; };
		if (P.v === "game") {
			const TPB = po && tm != null ? SP_teamPoBest(tm) : null; if (TPB === undefined) return SP_loading();
			for (const [i, label] of SP_RG) {
				const b = TPB ? (TPB[i] ? [TPB[i]] : []) : SP_get("bests", () => A.bests(i, { tid: tm == null ? undefined : tm, po, n: 1 })); if (b === undefined) return SP_loading();
				const x = b && b[0]; let box = "";
				if (x && x.v > 0) { const at = SP_findGame(x.s, x.id, x.tid, i, x.v, po); if (at) box = " · " + SP_boxBtn(x.s, at[0], at[1]); }
				rows.push({ what: label + " in a game", v: x && x.v > 0 ? x.v : null, who: x && x.v > 0 ? who(x.id, x.tid, x.s, box) : null });
				// A mark kept since the league began (G.rec, any game) that beats every game the archive has: an older league's
				// record from before the archive.
				const hk = [1, 2, 3, 4, 5, 6].indexOf(i), old = hk >= 0 && tm == null && G.rec && G.rec.g && G.rec.g[hk];
				if (old && on != null && old[3] < on && (!x || old[0] > x.v)) rows.push({ what: label + " in a game, before the full records", v: old[0], who: `<span class="nm">${pname(old[1])}</span><span class="sub">${esc(old[2])} · ${esc(seasonName(old[3]))} · any game</span>` });
			}
		} else if (P.v === "season") {
			const W = SP_over("seasonrec", ["ar-p", "ar-s"], SP_srWork); if (W === undefined) return SP_loading();
			const O = W ? (tm == null ? W[po ? "p" : "r"].L : W[po ? "p" : "r"].T[tm] || {}) : {};
			for (const d of SP_RS) {
				const x = O[d.k], label = d.m != null ? d.n : d.tot ? SP_STN[d.i] + " in a season" : SP_STN[d.i] + " a game, a season";
				rows.push({ what: label, v: x ? x[0] : null, fmt: d.m != null || !d.tot ? 1 : 0, who: x ? who(x[1], x[2], x[3], ` · ${x[4]} games`) : null });
				if (!po && tm == null && !d.tot && [2, 3, 4].includes(d.i)) { const old = G.rec && G.rec.s && G.rec.s[d.i - 2]; if (old && on != null && old[3] < on && (!x || old[0] > x[0])) rows.push({ what: label + ", before the full records", v: old[0], fmt: 1, who: `<span class="nm">${pname(old[1])}</span><span class="sub">${esc(old[2])} · ${esc(seasonName(old[3]))}</span>` }); }
			}
		} else if (P.v === "career") {
			for (const [k, label, whole] of [["gp", "Games"], ["min", "Minutes"], ["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"], ["stl", "Steals"], ["blk", "Blocks"], ["tpm", "Threes made"], ["pts-g", "Points a game"], ["reb-g", "Rebounds a game"], ["ast-g", "Assists a game"], ...(tm == null && !po ? [["gp", "Games, whole career", 1], ["pts", "Points, whole career", 1], ["reb", "Rebounds, whole career", 1], ["ast", "Assists, whole career", 1]] : [])]) {
				const d = SP_ATK[k], L = SP_atList(d, po, tm == null ? "all" : tm, !!whole); if (L.wait) return SP_loading(); if (L.none) break;
				const x = L.list[0];
				rows.push({ what: label, v: x ? x.v : null, fmt: d.tot ? 0 : 1, who: x ? `<span class="nm">${plink(x.r.id, x.r.n)}</span><span class="sub">${SP_sub(x.r)}</span>` : null });
			}
		} else {
			const W = SP_over("teamrec", ["ar-s", "ar-g"], SP_trWork); if (W === undefined) return SP_loading();
			const acc = { r: { L: {} }, p: { L: {} } }; if (W) for (const ph of ["r", "p"]) { acc[ph].L = Object.assign({}, W.acc[ph].L); for (const k of Object.keys(W.acc[ph])) if (k !== "L") acc[ph][k] = Object.assign({}, W.acc[ph][k]); }
			if (SP_live(G.season)) { const g = SP_get("games live", () => A.games(G.season)); if (g && g.g) SP_trGames(g.g, G.season, acc); }
			const O = acc[po ? "p" : "r"][tm == null ? "L" : tm] || {}, R = W ? W.recs[tm == null ? "L" : tm] || {} : {}, tn = (tid, S) => `<span class="nm">${tlink(tid, SP_ab(S, tid), S)}</span><span class="sub">${esc(seasonName(S))}</span>`;
			if (!po) { for (const [k, label] of [["best", "Best record"], ["worst", "Worst record"]]) { const x = R[k]; rows.push({ what: label, v: x ? `${x[3]}–${x[4]}` : null, who: x ? tn(x[1], x[2]) : null }); } }
			for (const [k, label, neg] of [["most", "Most points in a game"], ["fewest", "Fewest points in a game", 1], ["win", "Biggest win"], ...(!po ? [["wst", "Longest winning streak"], ["lst", "Longest losing streak"]] : [])]) {
				const x = O[k]; rows.push({ what: label, v: x ? (neg ? -x[0] : x[0]) : null, who: x ? `<span class="nm">${tlink(x[1], SP_ab(x[2], x[1]), x[2])}</span><span class="sub">${esc(seasonName(x[2]))}${x[3] != null && k !== "wst" && k !== "lst" ? ` · against ${esc(SP_ab(x[2], x[3]))}${k === "win" ? ` ${x[4]}–${x[5]}` : ""}` : ""}</span>` : null });
			}
			if (po) { const ts = W ? W.titles : new Map(); let b = null; for (const [tid, n] of ts) if (tm == null ? !b || n > b[1] : tid === tm) b = [tid, n]; rows.push({ what: tm == null ? "Most titles" : "Titles", v: b ? b[1] : tm == null ? null : 0, who: b ? `<span class="nm">${tlink(b[0], SP_ab(G.season, b[0]))}</span>` : null }); }
		}
		const cols = [{ k: "what", t: "Record", sort: false, html: (r) => `<span class="nm sp-w">${esc(r.what)}</span>` }, { k: "v", t: "", sort: false, html: (r) => `<b>${r.v == null ? "–" : typeof r.v === "number" ? (r.fmt ? r.v.toFixed(1) : r.v.toLocaleString()) : esc(r.v)}</b>` }, { k: "who", t: "Held by", sort: false, cls: "sp-l", html: (r) => r.who || '<span class="mute">Nobody yet</span>' }];
		const words = { game: "The most in one game" + (po ? " of the playoffs" : " of the regular season") + (tm != null ? ", for this team" : "") + ". A box score opens when the game was kept (every big game's is).", season: "Finished seasons only. Averages need 60% of the season's games (4 in the playoffs); percentages the season minimums of the Leaders page.", career: "Careers in this league" + (tm != null ? " with this team" : "") + "; the whole-career lines count real seasons before the league too. Per game records need " + SP_carGp(po) + " games.", team: "Streaks are counted inside one regular season." }[P.v];
		const empty = G.ar && G.ar.last == null && !G.players.some((p) => p.s && p.s[0] > 0);
		return `<section>${empty ? '<p class="mute">No games have been played in this league yet. The records start with the first game.</p>' : tbl({ id: "records", cols, rows, pager: false, find: false })}<p class="note">${esc(words)}${kept ? " " + esc(kept) : ""}</p></section>`;
	} });

/* ---------- Stats > Big games ----------
   The archive's notable games (ARCH.NBW: 50 points, a triple-double, 20 rebounds, 20 assists, 8 steals, 8 blocks, 10
   threes): one season's from ARCH.notable(S), every season's worked out once. A tap opens the box score (kept for good). */
const SP_NBK = [["all", "Every big game"], ["1", "50 or more points", "50 points"], ["2", "Triple-doubles"], ["4", "20 or more rebounds", "20 rebounds"], ["8", "20 or more assists", "20 assists"], ["16", "8 or more steals", "8 steals"], ["32", "8 or more blocks", "8 blocks"], ["64", "10 or more threes", "10 threes"]];
const SP_NBW = { 1: "50+ points", 2: "triple-double", 4: "20+ rebounds", 8: "20+ assists", 16: "8+ steals", 32: "8+ blocks", 64: "10+ threes" };
const SP_nbRow = (S) => (x) => Object.assign({ S }, x);
function SP_bigGames(S) {
	const A = SP_A(); if (!A) return null;
	if (S !== "all") { const N = SP_get("notable " + S, () => A.notable(S)); if (!N) return N; let m = SP.wm.get(N); if (!m) SP.wm.set(N, (m = {})); return m.rows || (m.rows = N.map(SP_nbRow(S))); }
	const W = SP_over("biggames", ["ar-g"], (by) => { const out = []; for (const g of by["ar-g"]) for (const x of g.nb || []) out.push({ S: g.s, dk: x[0], i: x[1], id: x[2], tid: x[3], opp: x[4], home: !!x[5], won: !!x[6], us: x[7], them: x[8], why: x[9], min: x[10], st: x.slice(11, 26) }); return out; });
	if (W === undefined) return undefined; const base = W || [];
	if (!SP_live(G.season)) return base;
	const N = SP_get("notable live", () => A.notable(G.season)) || [], key = "bg-live|" + SP_now(); if (SP.c.has(key) && SP.c.get(key).b === base) return SP.c.get(key).v;
	const v = base.concat(N.map(SP_nbRow(G.season))); SP_keep("bg-live", key, { b: base, v }); return v;
}
const SP_nbName = (x) => { if (x.n) return x.n; const w = SP_who(x.id); if (w) x.n = w.n; return w ? w.n : ""; };
addPage({ id: "stats/games", name: "Big games", ord: 40, hint: "Every 50-point game, triple-double and other huge night, any season", words: "big games fifty 50 points triple double notable best performances feats huge night",
	pickers: () => { const S = SP_q("stats/games").s; return [{ pick: "season", opts: () => [...PG_seasons().map((s) => [s, seasonName(s)]), ["all", "All seasons"]] }, { k: "k", label: "Which games", opts: SP_NBK, def: "all" }, { pick: "team", all: "All teams", arrows: false, opts: () => SP_teamOpts(S === "all" || S == null ? G.season : +S, true) }]; },
	also: [["stats/records", "Records"], ["stats/players", "Best games of each player", { v: "best" }], ["stats/leaders", "Leaders"]],
	draw: (P) => {
		const S = P.s === "all" ? "all" : +P.s, L = SP_bigGames(S);
		if (L === undefined) return SP_loading(); if (!L) return SP_say("mute", S === "all" ? "Big games are kept by the archive, which this league does not have yet." : SP_none(S));
		const bit = P.k === "all" ? 127 : +P.k, tm = P.t === "all" ? null : +P.t, rows = L.filter((x) => x.why & bit && (tm == null || x.tid === tm));
		const st = (k, t, i, tip) => ({ k, t, v: (x) => x.st[i], tip });
		const cols = [{ k: "name", t: "Player", text: true, sv: (x) => SP_nbName(x), html: (x) => `<span class="nm">${plink(x.id, SP_nbName(x) || "Player " + x.id)}</span><span class="sub">${tlink(x.tid, SP_ab(x.S, x.tid), x.S)} ${x.home ? "vs" : "at"} ${tlink(x.opp, SP_ab(x.S, x.opp), x.S)}</span>` },
			st("pts", "Pts", 0, "Points"), st("reb", "Reb", 1, "Rebounds"), st("ast", "Ast", 2, "Assists"), st("stl", "Stl", 3, "Steals"), st("blk", "Blk", 4, "Blocks"), st("tpm", "3PM", 5, "Threes made"), { k: "min", t: "Min", v: (x) => x.min, tip: "Minutes" },
			{ k: "score", t: "Score", sort: false, html: (x) => `${x.won ? "W" : "L"} ${x.us}–${x.them}`, tip: "His team's result and the score" },
			{ k: "when", t: "When", sv: (x) => x.S * 1e6 + x.dk * 100 + x.i, html: (x) => `${esc(seasonName(x.S))}<span class="sub">${esc(SP_A().dayName(x.dk))}</span>`, tip: "The season and day" },
			{ k: "why", t: "Why", sort: false, cls: "sp-why", html: (x) => esc(Object.keys(SP_NBW).filter((b) => x.why & b).map((b) => SP_NBW[b]).join(", ")) }];
		const sort = P.k === "1" || P.k === "all" ? "pts" : { 2: "pts", 4: "reb", 8: "ast", 16: "stl", 32: "blk", 64: "tpm" }[P.k] || "when";
		const none = S !== "all" && SP_live(S) && !L.length ? "No big games yet this season." : "No game of that kind" + (S === "all" ? " yet." : " that season.");
		const kept = SP_kept();
		return `<section>${tbl({ id: "biggames", cols, rows, sort, findWord: "Find a player", find: (x) => SP_nbName(x) + " " + SP_ab(x.S, x.tid), tap: (x) => ({ a: "spbox", s: x.S, d: x.dk, i: x.i }), tint: (x) => (x.tid === G.userTid ? "me" : ""), empty: none })}<p class="note">A game is here when one player had 50 or more points, a triple-double (10 or more in three of points, rebounds, assists, steals and blocks), 20 or more rebounds or assists, 8 or more steals or blocks, or 10 or more threes. Tap a game for its box score.${kept ? " " + esc(kept) : ""}</p></section>`;
	} });

/* ---------- Stats > League averages ----------
   One row per season: what a team did in an average game (ARCH.season(S).lg: league totals over every team's games),
   pace as Team stats counts it, and the average age of players on a roster at the season's end (ARCH.ratings(S).P). */
function SP_avgRow(S, lg, P, live) {
	const r = { S, live, ok: !!(lg && lg[0] > 0) }; if (!r.ok) return r;
	const g = lg[0], per = (k) => lg[k] / g, poss = lg[9] + .44 * lg[12] - lg[13] + lg[14];
	Object.assign(r, { pts: per(2), reb: per(3), orb: per(13), ast: per(4), stl: per(5), blk: per(6), tpm: per(7), tpa: per(10), fta: per(12), tov: per(14), pf: per(15), fg: lg[9] ? 100 * lg[8] / lg[9] : null, tp: lg[10] ? 100 * lg[7] / lg[10] : null, ft: lg[12] ? 100 * lg[11] / lg[12] : null, efg: lg[9] ? 100 * (lg[8] + .5 * lg[7]) / lg[9] : null, pace: lg[1] ? 48 * poss / (lg[1] / 5) : null });
	const ages = (P || []).filter((x) => x[1] >= 0).map((x) => x[2]); r.age = ages.length ? ages.reduce((a, b) => a + b, 0) / ages.length : null;
	return r;
}
addPage({ id: "stats/averages", name: "League averages", chip: "Averages", ord: 50, hint: "What a team did in an average game, season by season", words: "league averages eras pace scoring trends history seasons compare",
	also: [["stats/teams", "Team stats"], ["stats/leaders", "Leaders"], ["stats/byyear", "Each season's leader"]],
	draw: () => {
		const W = SP_over("averages", ["ar-s", "ar-q"], (by) => { const q = new Map(by["ar-q"].map((x) => [x.s, x.P])); return by["ar-s"].map((x) => SP_avgRow(x.s, x.lg, q.get(x.s), false)); });
		if (W === undefined) return SP_loading();
		const rows = (W || []).slice();
		if (SP_live(G.season)) { const A = SP_A(), x = A ? SP_get("season live", () => A.season(G.season)) : null; if (x && x.lg && x.lg[0] > 0) rows.push(SP_avgRow(G.season, x.lg, G.players.filter((p) => p.tid >= 0).map((p) => [p.id, p.tid, age(p)]), true)); }
		if (!rows.length) return SP_say("mute", "No season has been played in this league yet. A row for each season shows here once games are played.");
		const c = (k, t, dp, tip) => ({ k, t, dp, tip, v: (r) => (r.ok ? r[k] : null) });
		const cols = [{ k: "S", t: "Season", v: (r) => r.S, fmt: (v, r) => `<span class="nm">${esc(seasonName(v))}</span>${r.live ? '<span class="sub">so far</span>' : ""}` }, c("pts", "Pts", 1, "Points a team scored a game"), c("pace", "Pace", 1, "Trips down the floor (possessions) a team made a game"), c("fg", "FG%", 1, "Shots made, of shots taken"), c("tp", "3P%", 1, "Threes made, of threes taken"), c("ft", "FT%", 1, "Free throws made"), c("efg", "eFG%", 1, "Shooting with threes counted one and a half times"),
			c("tpa", "3PA", 1, "Threes a team took a game"), c("tpm", "3PM", 1, "Threes a team made a game"), c("fta", "FTA", 1, "Free throws a team took a game"), c("reb", "Reb", 1, "Rebounds"), c("orb", "OReb", 1, "Offensive rebounds"), c("ast", "Ast", 1, "Assists"), c("stl", "Stl", 1, "Steals"), c("blk", "Blk", 1, "Blocks"), c("tov", "TO", 1, "Turnovers"), c("pf", "PF", 1, "Fouls"), c("age", "Age", 1, "Average age of players on a roster at the season's end")];
		const gaps = rows.some((r) => !r.ok), kept = SP_kept();
		return `<section>${tbl({ id: "averages", cols, rows, sort: "S", dir: -1, find: false })}<p class="note">Per team, per game, regular season. Pace is counted as on Team stats.${gaps ? " Seasons with dashes were rebuilt from older saves: their league totals were not kept." : ""}${kept ? " " + esc(kept) : ""}</p></section>`;
	} });

/* ---------- Stats > Injuries ----------
   Who is hurt now (the season under way), every injury of a season (ARCH.moves(S).inj: [pid, day, tid, games he was
   expected to miss, what]), and a count per team. */
const SP_injWhat = (w) => (typeof w === "number" ? (SP_A() ? SP_A().INJ[w] || "" : "") : String(w || ""));
addPage({ id: "stats/injuries", nav: "injuries", name: "Injuries", ord: 60, hint: "Who is hurt now, and every injury of any season", words: "injuries injured hurt out injury report health",
	pickers: () => { const S = SP_season("stats/injuries"), now = S === G.season; return [{ pick: "season" }, { pick: "view", label: "Which list", opts: [...(now ? [["now", "Hurt now"]] : []), ["all", "Every injury"], ["teams", "By team"]], def: now ? "now" : "all" }, { pick: "team", all: "All teams", arrows: false, opts: () => SP_teamOpts(S, true) }]; },
	also: [["team/roster", "Your roster"], ["stats/players", "Player stats"], ["league/standings", "Standings"]],
	draw: (P) => {
		const S = +P.s, tm = P.t === "all" ? null : +P.t, A = SP_A();
		if (P.v === "now") {
			const rows = G.players.filter((p) => p.tid >= 0 && p.inj > 0 && (tm == null || p.tid === tm));
			const cols = [{ k: "name", t: "Player", text: true, sv: (p) => p.n, html: (p, n) => `<span class="nm">${plink(p.id, n + ". " + p.n)}</span><span class="sub">${tlink(p.tid)} · ${esc(p.pos)}</span>` }, { k: "what", t: "Injury", text: true, cls: "sp-l", v: (p) => p.injN || "injury" }, { k: "inj", t: "Out", v: (p) => p.inj, tip: "Games he is still expected to miss" }, hid() ? hrCol() : { k: "ovr", t: "Ovr", v: (p) => p.ovr, tip: "Overall" }];
			return `<section>${tbl({ id: "inj-now", cols, rows, sort: "ovr", findWord: "Find a player", tap: (p) => ({ a: "player", id: p.id }), tint: (p) => (p.tid === G.userTid ? "me" : ""), empty: "Nobody is hurt right now." })}<p class="note">Out is how many more games he is expected to miss.</p></section>`;
		}
		if (!A) return SP_say("mute", "Past injuries are kept by the archive, which this league does not have yet.");
		const M = SP_get("moves " + S, () => A.moves(S)); if (M === undefined) return SP_loading(); if (!M) return SP_say("mute", SP_none(S));
		const inj = (M.inj || []).map((r) => ({ id: r[0], dk: r[1], tid: r[2], g: r[3], what: SP_injWhat(r[4]) }));
		if (inj.some((x) => !SP_nbName(x) && SP_who(x.id) === undefined)) return SP_loading();
		const part = M.part ? " Injuries from before the records began that season are not listed." : "";
		if (P.v === "teams") {
			const by = new Map(); for (const x of inj) { if (x.tid < 0) continue; const t = by.get(x.tid) || { tid: x.tid, n: 0, g: 0, now: 0 }; t.n++; t.g += x.g; by.set(x.tid, t); }
			if (S === G.season) for (const p of G.players) if (p.tid >= 0 && p.inj > 0) { const t = by.get(p.tid) || { tid: p.tid, n: 0, g: 0, now: 0 }; t.now++; by.set(p.tid, t); }
			const rows = [...by.values()].filter((t) => tm == null || t.tid === tm), cols = [{ k: "team", t: "Team", text: true, sv: (t) => SP_ab(S, t.tid), html: (t, n) => `<span class="team"><span class="tb-rk">${n}</span>${tlink(t.tid, SP_ab(S, t.tid), S)}</span>` }, { k: "n", t: "Injuries", v: (t) => t.n }, { k: "g", t: "Games out", v: (t) => t.g, tip: "Games his injuries were expected to cost, added up" }, ...(S === G.season ? [{ k: "now", t: "Hurt now", v: (t) => t.now }] : [])];
			return `<section>${tbl({ id: "inj-teams", cols, rows, sort: "g", find: false, tap: (t) => ({ a: "viewteam", tid: t.tid }), tint: (t) => (t.tid === G.userTid ? "me" : ""), empty: "No injuries that season." })}<p class="note">Games out adds up how many games each injury was expected to cost when it happened.${esc(part)}</p></section>`;
		}
		const rows = inj.filter((x) => tm == null || x.tid === tm);
		const cols = [{ k: "name", t: "Player", text: true, sv: (x) => SP_nbName(x), html: (x, n) => `<span class="nm">${plink(x.id, n + ". " + (SP_nbName(x) || "Player " + x.id))}</span><span class="sub">${x.tid >= 0 ? tlink(x.tid, SP_ab(S, x.tid), S) : "Free agent"}</span>` }, { k: "what", t: "Injury", text: true, cls: "sp-l", v: (x) => x.what }, { k: "g", t: "Out", v: (x) => x.g, tip: "Games he was expected to miss when he was hurt" }, { k: "dk", t: "When", sv: (x) => x.dk, html: (x) => esc(A.dayName(x.dk)), dir: 1 }];
		return `<section>${tbl({ id: "inj-all", cols, rows, sort: "g", findWord: "Find a player", find: (x) => SP_nbName(x), tap: (x) => (PG_can(x.id) ? { a: "player", id: x.id } : null), tint: (x) => (x.tid === G.userTid ? "me" : ""), empty: SP_live(S) ? "No injuries yet this season." : "No injuries that season." })}<p class="note">Out is how many games he was expected to miss when he was hurt.${esc(part)}</p></section>`;
	} });
