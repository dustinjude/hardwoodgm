// League history and stats (builder 4). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS; season facts come from KEEP kind "season".
"use strict";
/* League history and stats (builder 4).
   F3  Real life next to your league: REAL_SEASONS (real-seasons.js) on the season sheet, the player page ("What
       really happened"), and the team page (the real roster of this season and where they are now).
   F7  Milestones, records and franchise legends: news lines for league records, career milestones and moves up this
       league's career points list; franchise leaders on the team page (G.legends), and Honor him for retired greats.
   P2  Season in review: a one-time page after the Finals, before the draft (SHEETS.review), with the real season
       and Honor him for your retired greats.
   F8  Playoff history and rivalries: every series kept (G.poHist), a team's series on its page, series records on the
       head-to-head sheet, Rival tags in Coming up and the schedule, and news for rematches and revenge.
   Private names start with HI_. NOTES-pending/history.md has the details. */

const HI = {
	realOn: false, rosterOn: false, gone: null,                 // F3: player-page toggle, team-page toggle, retirements read from KEEP
	f7: null, recG: null, recS: null, cp: new Map(), top: null, // F7: whose caches these are, game / season records, careers, top 10
	memo: new Map(), leave: null, leg: 1,                       // F7: season|ab -> tid, players who may leave the league, stat shown
	rev: null, revLoad: null, pend: null, cap: null,            // P2: the review, its loading state, the one-time flag, owner lines
	phSeen: new Set(), riv: null, phAll: null                   // F8: series starts already looked at, rivals by team, team with every series shown
};
const HI_dash = (r) => String(r == null ? "" : r).replace(/-/g, "–");
const HI_off = (ph) => ph === "draft" || ph === "resign" || ph === "fa";
const HI_yours = '<span class="tag ok">yours</span>';

/* ---------- F3: real results (window.REAL_SEASONS from real-seasons.js) ---------- */
function HI_realRow(S) { if (!G || G.fake) return null; const R = window.REAL_SEASONS; return (R && R[S]) || null; }
function HI_realHtml(S) {
	const r = HI_realRow(S); if (!r) return "";
	return `<section class="hi-real"><h2 class="d hi-h3">In real life</h2><p>The real ${seasonName(S)} Finals: the <b>${esc(r.champ)}</b> beat the ${esc(r.runnerUp)} ${esc(HI_dash(r.result))}.</p><div class="list"><div><span class="mute">MVP</span><b class="hi-r">${esc(r.mvp)}</b></div><div><span class="mute">Finals MVP</span><b class="hi-r">${esc(r.finalsMvp)}</b></div></div><p class="note">What happened in the real league that season. Your league plays out on its own.</p></section>`;
}
addSlot("history-season", (s) => HI_realHtml(s));

/* ---------- F3: the player page (What really happened) ---------- */
function HI_realPlayer(p) {
	if (!G || G.fake || p.gen || !HIST || !PIDX) return "";
	const i = PIDX[p.n + "|" + p.born]; if (i == null) return "";
	const all = HIST[i] || [], end = Math.min(G.season, 2026), real = new Map(all.filter((x) => x[0] >= G.start && x[0] <= end).map((x) => [x[0], x]));
	const here = new Map((p.h || []).filter((x) => x[0] >= G.start && x[0] <= end).map((x) => [x[0], x]));
	const live = (G.phase === "regular" || G.phase === "playoffs") && p.s[0] > 0 && G.season <= 2026 && p.tid >= 0 && !here.has(G.season);
	if (!here.size && !live) return "";
	const lastReal = all.reduce((m, x) => Math.max(m, x[0]), 0), seasons = [...new Set([...here.keys(), ...real.keys(), ...(live ? [G.season] : [])])].filter((s) => s <= end).sort((a, b) => b - a);
	const head = `<h2 class="d">Real life <small>next to this league</small></h2><div class="chips"><button class="chip" aria-pressed="${HI.realOn}" data-a="hireal">What really happened</button></div>`;
	if (!HI.realOn) return `${head}<p class="note">Tap to see his real seasons next to the ones he has played in this league.</p>`;
	const pg = (v, g) => (g ? f1(v / g) : "–"), line = (x) => [x[1], x[3], pg(x[5], x[3]), pg(x[6], x[3]), pg(x[7], x[3]), x[2] || "–"];
	const tr = (lab, cells, cls) => `<tr class="${cls || ""}"><td>${lab}</td>${cells.map((c, k) => `<td>${k === 2 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join("")}</tr>`;
	const gap = (lab, why, cls) => `<tr class="${cls || ""}"><td>${lab}</td><td colspan="6" class="hi-gap"><span class="mute">${why}</span></td></tr>`;
	const body = seasons.map((s) => {
		const h = here.get(s), r = real.get(s), now = live && s === G.season, lab = `${seasonName(s)}<span class="sub">${now ? "here, so far" : "here"}</span>`;
		const hRow = now ? tr(lab, [team(p.tid).ab, p.s[0], pg(p.s[2], p.s[0]), pg(p.s[3], p.s[0]), pg(p.s[4], p.s[0]), p.ovr]) : h ? tr(lab, line(h)) : gap(lab, "Did not play in this league");
		return hRow + (r ? tr('<span class="sub">Real</span>', line(r), "hi-rl") : gap('<span class="sub">Real</span>', s > lastReal ? "Retired in real life" : "Did not play", "hi-rl"));
	}).join("");
	return `${head}${HI_realChart(p, here, real, live)}<div class="scroll"><table class="hi-rt"><tr><th>Season</th><th>Tm</th><th>GP</th><th>Pts</th><th>Reb</th><th>Ast</th><th>Ovr</th></tr>${body}</table></div><p class="note">"Here" is this league and "Real" is what he really did that season, per game.${lastReal && lastReal < end ? ` His last real season was ${seasonName(lastReal)}.` : ""} Real seasons go up to ${seasonName(2026)}.</p>`;
}
// Overall rating by season: this league (solid) and real life (faint, dashed).
function HI_realChart(p, here, real, live) {
	const a = [...here.values()].map((x) => [x[0], x[2]]); if (live) a.push([G.season, p.ovr]);
	const b = [...real.values()].filter((x) => x[2]).map((x) => [x[0], x[2]]); a.sort((x, y) => x[0] - y[0]); b.sort((x, y) => x[0] - y[0]);
	if (a.length + b.length < 3 || !a.length) return "";
	const all = [...a, ...b], s0 = Math.min(...all.map((x) => x[0])), s1 = Math.max(...all.map((x) => x[0])), lo = Math.min(...all.map((x) => x[1])) - 3, hi = Math.max(...all.map((x) => x[1])) + 3;
	const W = 320, H = 92, X = (s) => (s1 === s0 ? W / 2 : 14 + (s - s0) * (W - 28) / (s1 - s0)), Y = (v) => 10 + (hi - v) * (H - 32) / (hi - lo), pts = (l) => l.map((x) => X(x[0]).toFixed(1) + "," + Y(x[1]).toFixed(1)).join(" ");
	const dot = (l, c) => l.map((x) => `<circle cx="${X(x[0]).toFixed(1)}" cy="${Y(x[1]).toFixed(1)}" r="${l.length === 1 ? 3.5 : 2.4}" fill="${c}"/>`).join(""), la = a[a.length - 1], lb = b[b.length - 1];
	return `<svg class="hi-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Overall rating by season: ${la[1]} in this league in ${seasonName(la[0])}${lb ? `, ${lb[1]} in real life in ${seasonName(lb[0])}` : ""}">${b.length > 1 ? `<polyline fill="none" stroke="var(--mute)" stroke-width="2" stroke-dasharray="5 4" opacity=".6" points="${pts(b)}"/>` : ""}${dot(b, "var(--mute)")}${a.length > 1 ? `<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" points="${pts(a)}"/>` : ""}${dot(a, "var(--accent)")}<text x="14" y="${H - 4}" font-size="11" fill="var(--mute)">${seasonName(s0)}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end" font-size="11" fill="var(--mute)">${seasonName(s1)}</text></svg><p class="note hi-key"><span class="hi-k1"></span>Overall in this league <span class="hi-k2"></span>Real life</p>`;
}
addSlot("player-bottom", (p) => HI_realPlayer(p));
ACTS.hireal = () => { HI.realOn = !HI.realOn; };

/* ---------- F3: the team page (the real roster of this season, and where they are now) ---------- */
// Players who retired in this league, name|born -> season, read once per league from KEEP kind "gone" (written below).
on("load", () => { HI.gone = null; });
function HI_goneMap() {
	if (HI.gone && HI.gone.id === G.id) return HI.gone.m;
	const st = { id: G.id, m: null }; HI.gone = st;
	KEEP.list("gone").then((rows) => { if (HI.gone !== st) return; const m = new Map(); for (const r of rows) for (const k of r.value || []) m.set(k, +r.key); st.m = m; if (G && G.id === st.id && UI.tab === "roster" && HI.rosterOn) { UI.keepScroll = true; render(); } });
	return null;
}
on("seasonEnd", (S, champ, gone) => {
	const ks = [...(gone || [])].map(byId).filter(Boolean).map((p) => p.n + "|" + p.born); KEEP.put("gone", S, ks);
	if (HI.gone && HI.gone.id === G.id && HI.gone.m) for (const k of ks) HI.gone.m.set(k, S);
});
function HI_realRoster(tid) {
	if (!G || G.fake || G.season > 2026) return "";
	const t = team(tid), snap = DATA["s" + G.season]; if (!t || !snap) return "";
	const ti = snap.teams.findIndex((d) => d[8] === t.fr); if (ti < 0) return "";
	const d = snap.teams[ti], rows = snap.rows.filter((r) => r[1] === ti).sort((a, b) => b[2] - a[2]); if (!rows.length) return "";
	const byKey = new Map(G.players.map((p) => [p.n + "|" + p.born, p])), gm = HI.rosterOn ? HI_goneMap() : null, hof = new Map((G.hof || []).map((h) => [h.n, h.y]));
	const where = (b) => {
		const p = byKey.get(b[0] + "|" + b[1]);
		if (p) return [p, p.tid === tid ? (tid === G.userTid ? "With you" : "With them here too") : p.tid === G.userTid ? "On your team" : p.tid >= 0 ? "With " + team(p.tid).ab : p.tid === -1 ? "Free agent" : "Draft prospect", p.tid === tid ? "same" : "else"];
		const y = (gm && gm.get(b[0] + "|" + b[1])) || hof.get(b[0]);
		return [null, y ? `Retired in ${seasonName(y)}` : "Out of the league", "out"];
	};
	const list = rows.map((r) => { const b = DATA.players[r[0]], hs = HIST && HIST[r[0]] ? HIST[r[0]].find((x) => x[0] === G.season) : null; return { r, b, w: where(b), hs }; });
	const n = (k) => list.filter((x) => x.w[2] === k).length;
	const head = `<section class="hi-rr"><h2 class="d">The real ${seasonName(G.season)} ${esc(d[2])} <small>${rows.length} players</small></h2><p class="note">In your league, ${n("same")} of them ${n("same") === 1 ? "plays" : "play"} for the ${esc(t.name)}, ${n("else")} ${n("else") === 1 ? "is" : "are"} on other teams or free agents, and ${n("out")} ${n("out") === 1 ? "is" : "are"} out of the league.</p><div class="chips"><button class="chip" aria-pressed="${HI.rosterOn}" data-a="hiroster">${HI.rosterOn ? "Hide the real roster" : "Show the real roster"}</button></div>`;
	if (!HI.rosterOn) return head + "</section>";
	return `${head}<div class="list">${list.map(({ r, b, w, hs }) => `<div ${w[0] ? `data-a="player" data-id="${w[0].id}" style="cursor:pointer"` : ""}><span><b>${esc(b[0])}</b><span class="sub">${esc(b[2])} · real overall ${r[2]}${hs && hs[3] ? ` · ${f1(hs[5] / hs[3])} pts a game` : ""}</span></span><span class="hi-r ${w[2] === "same" ? "good" : "mute"}">${esc(w[1])}${w[0] ? " ›" : ""}</span></div>`).join("")}</div><p class="note">That season's real roster, best first, and where each player is in your league now.</p></section>`;
}
ACTS.hiroster = () => { HI.rosterOn = !HI.rosterOn; };
addSlot("roster-mine", (tid) => HI_realRoster(tid));
addSlot("roster-team", (tid) => HI_realRoster(tid));

/* ---------- F7: records, milestones and the career list ---------- */
const HI_GV = [["scores", "points"], ["grabs", "rebounds"], ["hands out", "assists"], ["has", "steals"], ["blocks", "shots"], ["makes", "threes"]];
const HI_SV = ["points", "rebounds", "assists"];
const HI_MS = [[0, "points", [20000, 30000, 40000]], [1, "rebounds", [10000, 15000]], [2, "assists", [10000, 15000]]];
const HI_cp = (p) => [p.c[1] + (p.s[2] || 0), p.c[2] + (p.s[3] || 0), p.c[3] + (p.s[4] || 0)];
// This league's career points list: active players (free agents included) and the Hall of Fame, as History shows it.
// Runs every day, so it keeps the best ten in one pass instead of sorting everyone.
function HI_list() {
	const top = [], add = (k, v, n) => { if (top.length === 10 && v <= top[9][1]) return; let i = top.length; while (i > 0 && top[i - 1][1] < v) i--; top.splice(i, 0, [k, v, n]); if (top.length > 10) top.pop(); };
	for (const p of G.players) if (p.tid >= -1) add("p" + p.id, p.c[1] + (p.s[2] || 0), p.n);
	for (const h of G.hof || []) add("h" + h.n + "|" + h.y, h.pts, h.n);
	return top;
}
// The caches belong to one league: built when it is opened or started (load, seasonStart), or else when first needed.
function HI_f7Sync() {
	if (HI.f7 === G.id && HI.recG) return;
	HI.f7 = G.id; const r = G.rec || { g: [], s: [] };
	HI.recG = [0, 1, 2, 3, 4, 5].map((k) => (r.g[k] ? r.g[k].slice() : null)); HI.recS = [0, 1, 2].map((k) => (r.s[k] ? r.s[k].slice() : null));
	HI.cp = new Map(G.players.filter((p) => p.tid >= -1).map((p) => [p.id, HI_cp(p)])); HI.top = HI_list().map((e) => e[0]);
}
const HI_old = (o, n) => (o[1] === n ? `The old mark, ${o[0]}, was his own.` : `The old mark was ${o[0]}, by ${o[1]} in ${seasonName(o[3])}.`);
on("gameEnd", () => {
	if (!G || !G.rec) return; HI_f7Sync();
	for (let k = 0; k < 6; k++) {
		const r = G.rec.g[k], o = HI.recG[k]; if (!r || (o && r[0] <= o[0])) continue;
		// Record news starts after the league's first season, so the early weeks don't fill the feed.
		if (o && G.season > G.start) news(`League record: ${r[1]} (${r[2]}) ${HI_GV[k][0]} ${r[0]} ${HI_GV[k][1]}, the most in one game since this league began. ${HI_old(o, r[1])}`);
		HI.recG[k] = r.slice();
	}
});
on("dayEnd", (day, kind) => {
	if (kind !== "regular" || !G) return; HI_f7Sync();
	for (const p of G.players) {
		if (p.tid < 0) continue; const c = HI_cp(p), o = HI.cp.get(p.id);
		if (!o) { HI.cp.set(p.id, c); continue; }
		for (const [i, l, ms] of HI_MS) { for (const m of ms) if (o[i] < m && c[i] >= m) news(`Milestone: ${p.n} (${team(p.tid).ab}) reaches ${m.toLocaleString()} career ${l}.`); o[i] = c[i]; }
	}
	const L = HI_list(), prev = HI.top || [];
	L.forEach((e, i) => {
		if (e[0][0] !== "p") return; const was = prev.indexOf(e[0]); if (was >= 0 && was <= i) return;
		const passed = L.slice(i + 1).filter((f) => { const j = prev.indexOf(f[0]); return j >= 0 && (was < 0 || j < was); });
		if (passed.length) news(`${e[2]} passes ${passed[0][2]} for ${ORD(i + 1)} on this league's career points list, with ${e[1].toLocaleString()}.`);
	});
	HI.top = L.map((e) => e[0]);
});
on("seasonEnd", (S) => {
	if (!G.rec) return; HI_f7Sync();
	for (let k = 0; k < 3; k++) {
		const r = G.rec.s[k], o = HI.recS[k]; if (!r || (o && r[0] <= o[0])) continue;
		if (o && S > G.start) news(`Season record: ${r[1]} (${r[2]}) averaged ${r[0]} ${HI_SV[k]} a game in ${seasonName(S)}, the best since this league began. ${HI_old(o, r[1])}`);
		HI.recS[k] = r.slice();
	}
});

/* ---------- F7: franchise legends (G.legends) ----------
   G.legends = { v: 1, since, ab: { season: [ab by tid] }, ret: { tid: [[id, name, gp, pts, reb, ast, from, to, real games for it before the league]] }, hon: { tid: [[id, name, season]] } }
   Active players' totals with a franchise come from their season rows (p.h) and this season; players who leave the
   league (retire, or go unsigned) are kept in ret, pruned to each franchise's top five in every stat (plus anyone
   honored). since: the first season whose departures are counted (null when the league had this from the start). */
const HI_LN = 5, HI_STATS = [["Games", 0], ["Points", 1], ["Rebounds", 2], ["Assists", 3]];
function HI_legInit(g) {
	if (!g.legends || typeof g.legends !== "object") {
		// In the offseason this season's retirements are already gone, so counting starts with next season's.
		const h = g.history || [], since = HI_off(g.phase) && !(g.draft && g.draft.fantasy) && h.some((x) => x.s === g.season) ? g.season + 1 : h.some((x) => x.s < g.season) ? g.season : null;
		g.legends = { v: 1, since, ab: {}, ret: {}, hon: {} };
	}
	const L = g.legends; for (const k of ["ab", "ret", "hon"]) if (!L[k] || typeof L[k] !== "object") L[k] = {}; if (L.v == null) L.v = 1;
	return L;
}
MIGRATIONS.push((g) => { HI_legInit(g); });
const HI_leg = () => HI_legInit(G);
// Which team (tid) wore abbreviation ab in season S: what this league recorded, else the real league's franchise that
// season (real leagues through 2026), else the team that wears it now.
function HI_tidOf(S, ab) {
	const key = S + "|" + ab; if (HI.memo.has(key)) return HI.memo.get(key);
	let tid = null; const a = G.legends && G.legends.ab && G.legends.ab[S];
	if (Array.isArray(a) && a.indexOf(ab) >= 0) tid = a.indexOf(ab);
	if (tid == null && !G.fake && S <= 2026 && DATA["s" + S]) { const d = DATA["s" + S].teams.find((t) => t[0] === ab), t = d && G.teams.find((x) => x.fr === d[8]); if (t) tid = t.tid; }
	if (tid == null) { const t = G.teams.find((x) => x.ab === ab); tid = t ? t.tid : null; }
	HI.memo.set(key, tid); return tid;
}
// A player's totals with each team in this league: tid -> [gp, pts, reb, ast, from, to].
function HI_frTotals(p, live) {
	const m = new Map(), add = (tid, s, gp, pts, reb, ast) => { if (tid == null) return; const a = m.get(tid) || [0, 0, 0, 0, s, s]; a[0] += gp; a[1] += pts; a[2] += reb; a[3] += ast; a[4] = Math.min(a[4], s); a[5] = Math.max(a[5], s); m.set(tid, a); };
	for (const x of p.h || []) if (x[0] >= G.start) add(HI_tidOf(x[0], x[1]), x[0], x[3], x[5], x[6], x[7]);
	if (live && p.tid >= 0 && p.s && p.s[0] > 0 && (G.phase === "regular" || G.phase === "playoffs")) add(p.tid, G.season, p.s[0], p.s[2], p.s[3], p.s[4]);
	return m;
}
// Games he played for this team in his real seasons before the league began (they count toward Honor him). hist.json
// names each real team by a franchise code that stays the same through moves; six differ from data.json's.
const HI_HFR = { BKN: "BRK", CHA: "CHO", GS: "GSW", NOL: "NOP", NYC: "NYK", SA: "SAS" };
function HI_realGp(p, tid) { const t = team(tid); if (p.gen || !t || !HIST || !PIDX) return 0; const i = PIDX[p.n + "|" + p.born]; return i == null ? 0 : (HIST[i] || []).filter((x) => x[0] < G.start && (HI_HFR[x[1]] || x[1]) === t.fr).reduce((s, x) => s + (x[3] || 0), 0); }
function HI_keep(L, tid, p, a) {
	const k = String(tid), l = (L.ret[k] || []).filter((r) => r[0] !== p.id); l.push([p.id, p.n, a[0], a[1], a[2], a[3], a[4], a[5], HI_realGp(p, tid)]);
	const keep = new Set((L.hon[k] || []).map((h) => h[0]));
	for (const [, i] of HI_STATS) l.slice().sort((x, y) => y[2 + i] - x[2 + i]).slice(0, HI_LN).forEach((r) => keep.add(r[0]));
	L.ret[k] = l.filter((r) => keep.has(r[0]));
}
function HI_depart(p) { const L = HI_leg(); for (const [tid, a] of HI_frTotals(p, false)) if (a[0] > 0) HI_keep(L, tid, p, a); }
on("seasonEnd", (S, champ, gone) => {
	const L = HI_leg(); L.ab[S] = G.teams.map((t) => t.ab); HI.memo.clear();
	for (const id of gone || []) { const p = byId(id); if (p) HI_depart(p); }
	HI_leaveCache(gone);
});
// Free agents nobody signs leave the league when the next season starts (startSeason), without retiring: remember
// everyone during the offseason, then keep the totals of those who are gone once the season has started.
function HI_leaveCache(skip) { HI.leave = { id: G.id, m: new Map(G.players.filter((p) => p.tid >= -1 && (p.h || []).length && !(skip && skip.has(p.id))).map((p) => [p.id, p])) }; }
on("draftStart", () => { HI.memo.clear(); }); // the real league's moves and renames arrive just before the draft
on("seasonStart", (season, first) => {
	HI.memo.clear();
	if (first) { HI.leave = null; HI.f7 = null; HI_legInit(G); HI_f7Sync(); return; }
	const lv = HI.leave; HI.leave = null; if (!lv || lv.id !== G.id) return;
	const here = new Set(G.players.map((p) => p.id)); for (const [id, p] of lv.m) if (!here.has(id)) HI_depart(p);
});
// A league was opened: start the caches from it now, so the first games played count against it.
on("load", (g) => {
	HI.f7 = null; HI.memo.clear(); HI.leave = null;
	HI_f7Sync(); if (HI_off(g.phase)) HI_leaveCache(null);
});
// Everyone who has played for this franchise in this league: { id, n, v: [gp, pts, reb, ast], from, to, p } where p is
// the player if he is still in the league, null if he has left it.
function HI_legends(tid) {
	const L = HI_leg(), out = new Map();
	for (const r of L.ret[String(tid)] || []) out.set(r[0], { id: r[0], n: r[1], v: r.slice(2, 6), from: r[6], to: r[7], p: null });
	for (const p of G.players) { const a = HI_frTotals(p, true).get(tid); if (a && a[0] > 0) out.set(p.id, { id: p.id, n: p.n, v: a.slice(0, 4), from: a[4], to: a[5], p }); }
	return [...out.values()];
}
const HI_top = (all, i) => all.slice().sort((a, b) => b.v[i] - a.v[i]).slice(0, HI_LN);
const HI_isGreat = (tid, id, all) => { all = all || HI_legends(tid); return HI_STATS.some(([, i]) => HI_top(all, i).some((r) => r.id === id)); };
const HI_honored = (tid, id) => (HI_leg().hon[String(tid)] || []).some((h) => h[0] === id);
// Honor him: for a player who has left the league and is one of your franchise's top five in any of the four stats,
// with about two full seasons for it in this league, or five counting his real seasons with it before the league began.
const HI_HON_GP = 160, HI_HON_ALL = 400;
function HI_canHonor(id, all) {
	const tid = G.userTid, r = (HI_leg().ret[String(tid)] || []).find((x) => x[0] === id);
	return !!r && !byId(id) && !HI_honored(tid, id) && (r[2] >= HI_HON_GP || r[2] + (r[8] || 0) >= HI_HON_ALL) && HI_isGreat(tid, id, all);
}
const HI_honorBtn = (id, all) => (HI_canHonor(id, all) ? `<button class="btn alt hi-hon" data-a="hihonor" data-id="${id}">Honor him</button>` : "");
ACTS.hihonor = (d) => {
	const tid = G.userTid, id = +d.id, L = HI_leg(), r = (L.ret[String(tid)] || []).find((x) => x[0] === id); if (!r || !HI_canHonor(id)) return;
	const t = team(tid); (L.hon[String(tid)] = L.hon[String(tid)] || []).push([id, r[1], G.season]);
	news(`The ${t.region} ${t.name} honor ${r[1]}: his name goes up in their arena with the franchise's greats.`); save(); toast(`${r[1]} is honored.`); return false;
};
function HI_legendsHtml(tid) {
	const all = HI_legends(tid); if (!all.length) return "";
	const L = HI_leg(), k = HI.leg, i = HI_STATS[k][1], top = HI_top(all, i), hon = L.hon[String(tid)] || [];
	const yrs = (r) => (r.from === r.to ? seasonName(r.from) : `${seasonName(r.from)} to ${seasonName(r.to)}`);
	const status = (r) => (!r.p ? "retired" : r.p.tid === tid ? "with the team now" : r.p.tid >= 0 ? "now with " + esc(team(r.p.tid).ab) : r.p.tid === -1 ? "free agent" : "");
	const can = tid === G.userTid ? (L.ret[String(tid)] || []).filter((r) => HI_canHonor(r[0], all)) : [];
	return `<section class="hi-leg"><h2 class="d">Franchise legends <small>since ${seasonName(G.start)}</small></h2><div class="chips">${HI_STATS.map(([l], j) => `<button class="chip" aria-pressed="${j === k}" data-a="hileg" data-k="${j}">${l}</button>`).join("")}</div>
	<div class="list">${top.map((r, j) => `<div ${r.p ? `data-a="player" data-id="${r.id}" style="cursor:pointer"` : ""}><span>${j + 1}. <b>${esc(r.n)}</b>${hon.some((h) => h[0] === r.id) ? ' <span class="tag ok">honored</span>' : ""}<span class="sub">${yrs(r)}${status(r) ? " · " + status(r) : ""}</span></span><b class="hi-r">${r.v[i].toLocaleString()}</b></div>`).join("")}</div>
	<p class="note">${HI_STATS[k][0]} for this franchise, counting only seasons played in this league (this season included).${L.since ? ` Players who left before ${seasonName(L.since)} are not counted.` : ""}</p>
	${hon.length ? `<p class="note"><b>Honored:</b> ${hon.map((h) => `${esc(h[1])} (${seasonName(h[2])})`).join(", ")}.</p>` : ""}
	${can.length ? `<p class="note"><b>Retired greats.</b> Honor one and he is marked on this page for good.</p><div class="list">${can.map((r) => `<div><span><b>${esc(r[1])}</b><span class="sub">${yrs({ from: r[6], to: r[7] })} · ${r[3].toLocaleString()} points for the team</span></span>${HI_honorBtn(r[0], all)}</div>`).join("")}</div>` : ""}</section>`;
}
ACTS.hileg = (d) => { HI.leg = Math.max(0, Math.min(HI_STATS.length - 1, +d.k || 0)); };
addSlot("roster-mine", (tid) => HI_legendsHtml(tid));
addSlot("roster-team", (tid) => HI_legendsHtml(tid));

/* ---------- P2: Season in review ---------- */
// The owner's lines written while the season closes (ownerReview runs inside endSeason) are the verdict if there are any.
on("playoffsEnd", () => { HI.cap = []; });
on("news", (t) => { if (HI.cap && /^The owner/.test(t)) HI.cap.push(t); });
on("seasonEnd", (S) => {
	const x = typeof LASTSNAP !== "undefined" && LASTSNAP && LASTSNAP.id === G.id && LASTSNAP.s === S ? LASTSNAP.x : null;
	HI.rev = { id: G.id, s: S, x, own: HI.cap && HI.cap.length ? HI.cap.join(" ") : "" }; HI.revLoad = x ? { id: G.id, s: S, done: true } : null; HI.cap = null;
	// One time, before the draft; not during auto-play and not when the owner has just fired you.
	HI.pend = !UI.autoN && !G.fired ? { id: G.id, s: S } : null;
});
on("load", () => { HI.pend = null; HI.cap = null; });
on("render", () => {
	const p = HI.pend; if (!p) return;
	if (!G || p.id !== G.id || G.season !== p.s || G.phase !== "draft") { HI.pend = null; return; }
	if (UI.sheet || UI.autoN || G.fired) return;
	HI.pend = null; UI.sheet = { k: "review", s: p.s };
});
// The review's facts: the season snapshot kept at the end of the season (from memory, or KEEP after a reload).
// Returns null while it is loading; d.x is null for a season played before snapshots were kept.
function HI_revData(S) {
	if (HI.rev && HI.rev.id === G.id && HI.rev.s === S && HI.revLoad && HI.revLoad.id === G.id && HI.revLoad.s === S && HI.revLoad.done) return HI.rev;
	if (!HI.revLoad || HI.revLoad.id !== G.id || HI.revLoad.s !== S) {
		const id = G.id, st = { id, s: S, done: false }; HI.revLoad = st;
		KEEP.get("season", S).then((x) => {
			if (HI.revLoad !== st || !G || G.id !== id) return;
			HI.rev = { id, s: S, x: x || null, own: HI.rev && HI.rev.id === id && HI.rev.s === S ? HI.rev.own : "" }; st.done = true;
			if (UI.sheet && UI.sheet.k === "review") { UI.keepScroll = true; render(); }
		});
	}
	return null;
}
function HI_ownerLine(o, own) {
	if (own) return own; if (!o) return "";
	const t = o.total != null ? o.total : o.w + o.p + o.m;
	return t < -2.5 ? "The owner is furious with how things are going." : t < -1.5 ? "The owner is losing patience. Your job is at risk." : t < 0 ? "The owner wants to see more from the team." : t < 1.5 ? "The owner is satisfied with the season." : "The owner is thrilled with the job you are doing.";
}
function HI_review(S) {
	const H = G.history.find((h) => h.s === S); if (!H) return "";
	const d = HI_revData(S); if (!d) return `<h2 class="d">Season in review <small>${seasonName(S)}</small></h2><p class="mute">Loading…</p>`;
	const x = d.x, cur = S === G.season && HI_off(G.phase), utid = x ? x.user.tid : G.userTid, tm = (tid) => (x && x.teams[tid]) || team(tid);
	const mineByName = cur ? new Set(roster(G.userTid).map((p) => p.n)) : new Set(), isMine = (w) => (w.tid != null ? w.tid === utid : mineByName.has(w.n));
	const who = (w) => `${esc(w.n)}${w.ab ? ` <span class="mute">${esc(w.ab)}</span>` : ""}${isMine(w) ? " " + HI_yours : ""}`;
	const aw = (label, f) => (x && x.awards && x.awards[label] ? x.awards[label] : (Array.isArray(H[f]) ? H[f] : H[f] ? [H[f]] : []).map((n) => ({ n })));
	const out = [];
	// The champion
	const ct = x ? x.champ : G.teams.find((t) => t.ab === H.champ), cobj = ct ? team(ct.tid) : null, fin = x && x.finals, fm = aw("Finals MVP", "fmvp")[0];
	out.push(`<h2 class="d">Season in review <small>${seasonName(S)}</small></h2>`);
	out.push(`<section class="hi-champ"><div class="hi-champ-top">${cobj ? badge(cobj, 52) : ""}<div><span class="hi-kick">Champions</span><b class="d">${esc(ct ? ct.region + " " + ct.name : H.champ)}</b></div></div>${fin ? `<p>They beat the ${esc(tm(fin.l).region + " " + tm(fin.l).name)} ${fin.wins[0]}–${fin.wins[1]} in the Finals.</p>` : ""}${fm ? `<p>Finals MVP: <b>${who(fm)}</b></p>` : ""}</section>`);
	// Your season
	const ut = x ? x.teams[utid] : null, rank = ut && ut.rank ? `, ${ORD(ut.rank)} in the ${ut.cid ? "West" : "East"}` : "", ol = HI_ownerLine(x ? x.owner : S === G.season ? G.owner : null, d.own);
	out.push(`<section><h2 class="d hi-h3">Your season</h2><div class="list"><div><span class="mute">Record</span><b class="hi-r">${esc(H.rec)}${rank}</b></div><div><span class="mute">How far you went</span><b class="hi-r">${esc(H.res || "–")}</b></div></div>${ol ? `<p><b>${esc(ol)}</b></p>` : ""}</section>`);
	// Awards, your players marked
	const rows = [["MVP", "MVP", "mvp"], ["Defensive Player", "Defensive Player of the Year", "dpoy"], ["Rookie of the Year", "Rookie of the Year", "roy"], ["Sixth Man", "Sixth Man", "six"], ["Most Improved", "Most Improved", "mip"], ["All-League first team", "All-League", "all"], ["Second team", "All-League 2nd team", "all2"], ["Third team", "All-League 3rd team", "all3"]].map(([l, k, f]) => [l, aw(k, f)]).filter((r) => r[1].length);
	if (rows.length) out.push(`<section><h2 class="d hi-h3">Awards</h2><div class="list">${rows.map(([l, ws]) => `<div class="${ws.length > 1 ? "hi-stack" : ""}"><span class="mute">${l}</span><span class="hi-r">${ws.map(who).join(", ")}${l === "MVP" && H.line ? `<span class="sub">${esc(H.line)}</span>` : ""}</span></div>`).join("")}</div></section>`);
	// Retirements: yours first
	if (x && x.retired && x.retired.length) {
		const rk = (r) => (r.tid === utid ? 0 : r.mine ? 1 : 2), shown = x.retired.filter((r) => r.tid === utid || r.mine || r.pts >= 10000 || r.mvp || r.hof).sort((a, b) => rk(a) - rk(b) || b.pts - a.pts).slice(0, 10), more = x.retired.length - shown.length;
		out.push(`<section><h2 class="d hi-h3">Retiring</h2>${shown.length ? `<div class="list">${shown.map((r) => `<div><span><b>${esc(r.n)}</b>${r.tid === utid ? " " + HI_yours : r.mine ? ' <span class="tag q">you drafted him</span>' : ""}<span class="sub">age ${r.age}${r.ab ? " · " + esc(r.ab) : " · free agent"} · ${(r.pts || 0).toLocaleString()} career points${r.mvp ? ` · ${r.mvp}× MVP` : ""}${r.hof ? " · Hall of Fame" : ""}</span></span>${HI_honorBtn(r.id)}</div>`).join("")}</div>` : ""}${more > 0 ? `<p class="note">${shown.length ? "And " : ""}${more} other player${more === 1 ? "" : "s"} retired.</p>` : ""}</section>`);
	}
	// Contracts ending and the draft: only for the season that just ended
	if (cur && (G.phase === "draft" || G.phase === "resign")) {
		const ex = roster(G.userTid).filter((p) => p.exp <= S).sort((a, b) => b.ovr - a.ovr);
		out.push(`<section><h2 class="d hi-h3">Contracts ending</h2>${ex.length ? `<div class="list">${ex.map((p) => `<div><span><b>${esc(p.n)}</b><span class="sub">${esc(p.pos)} · age ${age(p) + 1} next season · ${money(p.sal)} a year</span></span><span class="ovr">${p.ovr}</span></div>`).join("")}</div><p class="note">You can re-sign them after the draft. Anyone you don't keep becomes a free agent.</p>` : '<p class="note">None of your contracts end this summer.</p>'}</section>`);
	}
	if (cur) { const dl = HI_draftLine(S, x); if (dl) out.push(`<section><h2 class="d hi-h3">The draft</h2><p>${dl}</p></section>`); }
	out.push(HI_realHtml(S));
	if (S === G.season && G.phase === "draft") out.push('<button class="btn go" data-a="hirevgo">On to the draft</button>');
	out.push(slot("review-bottom", S, x));
	return out.join("");
}
function HI_draftLine(S, x) {
	const u = G.userTid, d = G.draft;
	if (G.phase === "draft" && d && !d.fantasy && G.season === S) {
		const mine = []; d.order.forEach((t, i) => { if (t === u) mine.push(i + 1); });
		const took = (n) => { const r = (d.log || []).find((y) => y.n === n); return r ? ` (you took ${esc(r.name)})` : ""; };
		let s = mine.length ? `Your pick${mine.length > 1 ? "s" : ""}: ${mine.map((n) => `number ${n}${n > d.n ? " in the second round" : ""}${took(n)}`).join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "You have no picks in this draft.";
		const lot = (d.lot || []).find((r) => r[0] === u);
		if (lot && d.order[lot[2]] === u) s += lot[2] < lot[1] ? ` The lottery moved you up from ${ORD(lot[1] + 1)} to ${ORD(lot[2] + 1)}.` : lot[2] > lot[1] ? ` The lottery dropped you from ${ORD(lot[1] + 1)} to ${ORD(lot[2] + 1)}.` : ` You kept the ${ORD(lot[2] + 1)} spot in the lottery.`;
		return s;
	}
	const ps = x && x.draft && x.draft.picks ? x.draft.picks.filter((k) => k.tid === u) : [];
	return ps.length ? `You drafted ${ps.map((k) => `${esc(k.name)} (pick ${k.n})`).join(", ")}.` : "";
}
SHEETS.review = (s) => HI_review(+s.s);
addSlot("history-season", (s) => `<button class="btn alt" data-a="hirev" data-s="${+s}">Season in review</button>`);
ACTS.hirev = (d) => { UI.sheet = { k: "review", s: +d.s }; };
ACTS.hirevgo = () => { UI.sheet = null; UI.tab = "moves"; UI.moves = "draft"; };
// Open it again from the offseason steps, for the season that just ended.
addSlot("offsteps", () => (G.history.some((h) => h.s === G.season) ? `<div class="row"><button class="chip" data-a="hirev" data-s="${G.season}">${seasonName(G.season)} season in review ›</button></div>` : ""));

/* ---------- F8: playoff history and rivalries ----------
   G.poHist = { v: 1, since, l: [[season, round, winner tid, loser tid, winner's wins, loser's wins], …] }: every playoff
   series in this league, oldest first (round 1 first round … 4 Finals; with fewer playoff teams the rounds start
   later). since: the first season whose playoffs are all in the list (null when it has been there from the start).
   Teams are franchises (tid), so a series stays with a team that moves. */
const HI_RW = ["", "first round", "conference semifinals", "conference finals", "Finals"];
const HI_NTH = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const HI_nth = (n) => HI_NTH[n] || ORD(n);
const HI_phRow = (S, r, x) => { const w = x.wa > x.wb ? x.a : x.b; return [S, r, w, w === x.a ? x.b : x.a, Math.max(x.wa, x.wb), Math.min(x.wa, x.wb)]; };
function HI_phInit(g) {
	if (!g.poHist || typeof g.poHist !== "object" || !Array.isArray(g.poHist.l)) {
		const l = [], po = g.po, inPo = g.phase === "playoffs", off = HI_off(g.phase) && !(g.draft && g.draft.fantasy);
		// A save from before this still has this season's finished series in g.po (until the next season starts).
		if (po && (inPo || off)) {
			for (const x of po.done || []) if (x && x.r) l.push(HI_phRow(g.season, x.r, x));
			if (inPo) for (const x of po.series || []) { const n = x.n || 4; if (x.wa === n || x.wb === n) l.push(HI_phRow(g.season, po.round, x)); }
		}
		const full = g.phase === "regular" || (po && (inPo || (off && (po.done || []).length))), since = full ? g.season : g.season + 1;
		g.poHist = { v: 1, since: (g.history || []).some((h) => h.s < since) ? since : null, l };
	}
	if (g.poHist.v == null) g.poHist.v = 1;
	return g.poHist;
}
MIGRATIONS.push((g) => { HI_phInit(g); });
const HI_ph = () => HI_phInit(G);
const HI_tn = (tid) => { const t = team(tid); return t ? `${t.region} ${t.name}` : "?"; };
// The meetings of two teams, oldest first.
const HI_meet = (a, b) => HI_ph().l.filter((r) => (r[2] === a && r[3] === b) || (r[2] === b && r[3] === a));
// How many seasons in a row, going back from season S - 1, these two met in the playoffs (in the Finals, with fin).
function HI_run(a, b, S, fin) { const ss = new Set(HI_meet(a, b).filter((r) => !fin || r[1] === 4).map((r) => r[0])); let c = 0; while (ss.has(S - 1 - c)) c++; return c; }
// News when a series starts: a rematch with your team, or a Finals rematch between two others.
function HI_rematch(u, o, S) {
	const m = HI_meet(u, o).filter((r) => r[0] < S); if (!m.length) return "";
	const last = m[m.length - 1], c = HI_run(u, o, S), beat = last[2] === u;
	if (c) return `Playoff rematch: you face the ${HI_tn(o)} for the ${HI_nth(c + 1)} year running. ${beat ? "You beat them" : "They knocked you out"} last year.`;
	return `Playoff rematch: you meet the ${HI_tn(o)} in the playoffs again. ${beat ? "You beat them" : "They knocked you out"} in the ${seasonName(last[0])} ${HI_RW[last[1]]}.`;
}
function HI_finalsAgain(a, b, S) { const c = HI_run(a, b, S, true); return c ? `Finals rematch: the ${HI_tn(a)} and the ${HI_tn(b)} meet in the Finals for the ${HI_nth(c + 1)} year running.` : ""; }
// Series start without an event of their own: checked when the game saves (right after the playoffs start or a round
// is set) and after each playoff day (when a whole round is played at once, after its first game).
function HI_phStart() {
	const po = G && G.po; if (!po || G.phase !== "playoffs" || !Array.isArray(po.series)) return;
	const S = G.season, u = G.userTid;
	for (const s of po.series) {
		const n = s.n || 4; if (s.wa + s.wb > 1 || s.wa === n || s.wb === n) continue;
		const k = `${G.id}|${S}|${po.round}|${s.a}|${s.b}`; if (HI.phSeen.has(k)) continue; HI.phSeen.add(k);
		const line = s.a === u || s.b === u ? HI_rematch(u, s.a === u ? s.b : s.a, S) : po.round === 4 ? HI_finalsAgain(s.a, s.b, S) : "";
		// After a reload in the first game or two of a series, the line may already be there.
		if (line && !G.news.some((x) => x.s === S && x.t === line)) news(line);
	}
}
on("save", () => { HI_phStart(); });
on("dayEnd", (d, kind) => { if (kind === "playoffs") HI_phStart(); });
on("seriesEnd", (s, round, W, Lo) => {
	const L = HI_ph(), S = G.season, u = G.userTid;
	if (L.l.some((r) => r[0] === S && r[1] === round && r[2] === W && r[3] === Lo)) return;
	// Revenge: you knock out the team that beat you the last time you met in the playoffs.
	if (W === u) { const m = HI_meet(u, Lo), last = m[m.length - 1]; if (last && last[2] === Lo) news(`Revenge: you knock out the ${HI_tn(Lo)}, who ended your season ${last[0] === S - 1 ? "last year" : "in " + seasonName(last[0])}.`); }
	L.l.push([S, round, W, Lo, Math.max(s.wa, s.wb), Math.min(s.wa, s.wb)]); HI.riv = null;
});
on("seasonStart", (season, first) => { if (first) { HI.riv = null; HI_phInit(G); } });
on("load", () => { HI.riv = null; });

/* ---------- F8: rivals ----------
   A rival is a team you keep meeting in the playoffs (twice in the last five seasons, or three times in all with the
   last within six seasons), or an evenly matched division rival (same division, both with a winning record last season,
   at most four wins apart). Two at most, playoff rivals first. Divisions come from the real league's table for the
   season (today's for invented-player leagues and seasons after 2026). */
const HI_RIV_N = 2, HI_RIV_WIN = 5, HI_RIV_GAP = 4;
function HI_div(t) { const s = DATA["s" + (G.fake ? 2026 : Math.min(G.season, 2026))], d = s && t && s.teams.find((x) => x[8] === t.fr); return d && d[5] === t.cid ? d[6] : null; }
function HI_rivals(tid) {
	const L = HI_ph(), S = G.season, key = `${G.id}|${S}|${G.phase}|${G.day}|${L.l.length}|${G.history.length}`;
	if (!HI.riv || HI.riv.key !== key) HI.riv = { key, m: new Map() };
	if (HI.riv.m.has(tid)) return HI.riv.m.get(tid);
	const met = new Map(), out = [];
	for (const r of L.l) {
		if (r[2] !== tid && r[3] !== tid) continue; const o = r[2] === tid ? r[3] : r[2], a = met.get(o) || { n: 0, n5: 0, from: 0, last: 0, w: 0 };
		a.n++; if (r[0] > S - HI_RIV_WIN) { a.n5++; if (!a.from) a.from = r[0]; } a.last = Math.max(a.last, r[0]); if (r[2] === tid) a.w++; met.set(o, a);
	}
	for (const [o, a] of met) if (team(o) && (a.n5 >= 2 || (a.n >= 3 && a.last > S - 7))) out.push({ o, po: a, sc: (a.n5 >= 2 ? 1000 : 0) + a.n * 10 + a.last / 1e4 });
	const t = team(tid), dv = HI_div(t), h1 = t && t.hist && t.hist[t.hist.length - 1];
	if (dv != null && h1 && h1[0] >= S - 1 && h1[1] > h1[2]) for (const o of G.teams) {
		if (o.tid === tid || out.some((x) => x.o === o.tid)) continue; const h2 = o.hist && o.hist[o.hist.length - 1];
		if (h2 && h2[0] === h1[0] && h2[1] > h2[2] && Math.abs(h1[1] - h2[1]) <= HI_RIV_GAP && HI_div(o) === dv) out.push({ o: o.tid, dv: { S: h1[0], a: h1.slice(1, 3), b: h2.slice(1, 3) }, sc: -Math.abs(h1[1] - h2[1]) });
	}
	out.sort((x, y) => (x.po ? 0 : 1) - (y.po ? 0 : 1) || y.sc - x.sc);
	const m = new Map(out.slice(0, HI_RIV_N).map((x) => [x.o, x])); HI.riv.m.set(tid, m); return m;
}
const HI_rivTag = '<span class="tag hi-riv">Rival</span>';
// The Rival tag next to an opponent in Coming up (Home) and the schedule.
addSlot("opp-tag", (tid, o) => (HI_rivals(tid).has(o) ? HI_rivTag : ""));
// Why a team is a rival, from the point of view of team tid.
function HI_rivWhy(tid, x) {
	const nm = esc(team(tid).ab);
	if (x.po) { const a = x.po; return a.n5 >= 2 ? `${a.n5} playoff meetings since ${seasonName(a.from)}` : `${a.n} playoff meetings, the last in ${seasonName(a.last)}`; }
	return `division rival: ${nm} ${x.dv.a[0]}–${x.dv.a[1]}, ${esc(team(x.o).ab)} ${x.dv.b[0]}–${x.dv.b[1]} in ${seasonName(x.dv.S)}`;
}

/* ---------- F8: the team page (Playoff history) and the head-to-head sheet (series records) ---------- */
const HI_PH_N = 8;
function HI_phHtml(tid) {
	const L = HI_ph(), rows = L.l.filter((r) => r[2] === tid || r[3] === tid), riv = [...HI_rivals(tid).values()];
	if (!rows.length && !riv.length) return "";
	const won = rows.filter((r) => r[2] === tid).length, titles = rows.filter((r) => r[1] === 4 && r[2] === tid).length, by = new Map();
	for (const r of rows) { const o = r[2] === tid ? r[3] : r[2], a = by.get(o) || [0, 0]; a[r[2] === tid ? 0 : 1]++; by.set(o, a); }
	const most = [...by].sort((x, y) => y[1][0] + y[1][1] - (x[1][0] + x[1][1]))[0], all = HI.phAll === tid, shown = rows.slice().reverse().slice(0, all ? 999 : HI_PH_N);
	const sum = [titles ? `${titles} title${titles === 1 ? "" : "s"}` : "", most && most[1][0] + most[1][1] > 1 ? `Most often met: the ${esc(HI_tn(most[0]))}, ${most[1][0] + most[1][1]} times (${most[1][0]}–${most[1][1]} in series)` : ""].filter(Boolean).join(" · ");
	const then = (S, o) => { const a = G.legends && G.legends.ab && G.legends.ab[S]; return a && a[o] && a[o] !== team(o).ab ? ` <span class="mute">(then ${esc(a[o])})</span>` : ""; };
	const row = (r) => {
		const w = r[2] === tid, o = w ? r[3] : r[2], ttl = w && r[1] === 4;
		return `<div data-a="viewteam" data-tid="${o}" style="cursor:pointer"><span><b>${seasonName(r[0])}</b> ${esc(HI_RW[r[1]][0].toUpperCase() + HI_RW[r[1]].slice(1))}<span class="sub">${w ? `Beat the ${esc(HI_tn(o))} ${r[4]}–${r[5]}` : `Lost ${r[5]}–${r[4]} to the ${esc(HI_tn(o))}`}${then(r[0], o)}</span></span>${ttl ? '<span class="tag ok">Champions</span>' : `<b class="${w ? "good" : "bad"}">${w ? "W" : "L"}</b>`}</div>`;
	};
	return `<section class="hi-ph"><h2 class="d">Playoff history <small>${rows.length ? `${won}–${rows.length - won} in series` : "no series yet"}</small></h2>
	${riv.map((x) => `<p class="note">${HI_rivTag} <b>${esc(HI_tn(x.o))}</b>: ${HI_rivWhy(tid, x)}.</p>`).join("")}
	${rows.length ? `${sum ? `<p class="note">${sum}.</p>` : ""}<div class="list">${shown.map(row).join("")}</div>${rows.length > HI_PH_N ? `<button class="btn alt" data-a="hiphall" data-tid="${tid}">${all ? "Show fewer" : `Show all ${rows.length} series`}</button>` : ""}` : ""}
	${L.since && L.since > G.start ? `<p class="note">Series are counted from ${seasonName(L.since)}, when this page arrived. Earlier playoff runs are in Franchise history.</p>` : ""}</section>`;
}
ACTS.hiphall = (d) => { HI.phAll = HI.phAll === +d.tid ? null : +d.tid; };
addSlot("roster-mine", (tid) => HI_phHtml(tid));
addSlot("roster-team", (tid) => HI_phHtml(tid));
// Results and head-to-head: series records against each team met in the playoffs.
addSlot("tlog-bottom", (tid) => {
	const L = HI_ph(), by = new Map();
	for (const r of L.l) { if (r[2] !== tid && r[3] !== tid) continue; const o = r[2] === tid ? r[3] : r[2], a = by.get(o) || { w: 0, l: 0, last: null }; a[r[2] === tid ? "w" : "l"]++; a.last = r; by.set(o, a); }
	if (!by.size) return "";
	const riv = HI_rivals(tid), rows = [...by].sort((x, y) => y[1].w + y[1].l - (x[1].w + x[1].l) || y[1].last[0] - x[1].last[0]);
	return `<h2 class="d">Playoff series</h2><div class="scroll"><table class="hi-pst"><tr><th>Opponent</th><th>Series</th><th>Last met</th></tr>${rows.map(([o, a]) => `<tr data-a="tlog" data-tid="${o}"><td>${tname(team(o))}${riv.has(o) ? HI_rivTag : ""}</td><td class="${a.w > a.l ? "good" : a.w < a.l ? "bad" : ""}">${a.w}–${a.l}</td><td>${a.last[2] === tid ? "Won" : "Lost"} ${seasonName(a.last[0])}<span class="sub">${esc(HI_RW[a.last[1]])}</span></td></tr>`).join("")}</table></div><p class="note">Playoff series won and lost${L.since && L.since > G.start ? `, counted from ${seasonName(L.since)}` : ""}.</p>`;
});
