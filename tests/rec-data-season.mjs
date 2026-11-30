// The archive, what one season leaves behind (Stage 28a, archive.js): every player's rows (one per team for a traded
// player), games started and highs, the season's teams with their split records, every result with overtimes, the
// notable games and the box scores kept for good, the draft with ids, every transaction and injury, and an index entry
// for everyone who left. Each is checked against a count the test keeps itself from the game's own events.
// node tests/rec-data-season.mjs (server on PORT). Fails on the code before the archive (no ARCH, nothing kept).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); }, check = (ok, what, extra) => { if (ok) console.log("ok  ", what); else fail(what + (extra === undefined ? "" : ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 300))); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
if (!(await page.evaluate(() => !!(window.HG && window.HG.ARCH)))) { fail("there is no archive (window.HG.ARCH)"); console.log("ERRORS", JSON.stringify(errors)); await browser.close(); process.exit(0); }

// ---------- a season, with a trade, a release, a signing and an extension on day 30 ----------
const r1 = await page.evaluate(() => {
	const HG = window.HG, T = (window.__t = { reg: new Map(), po: new Map(), games: [], nb: [], inj: 0, ids: new Set(), end: null });
	HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "CHI"));
	const G = HG.G, me = G.userTid;
	// the test's own count of every game, from the box lines
	const acc = (m, pid, tid, r, i) => { const k = pid + ":" + tid; let x = m.get(k); if (!x) m.set(k, x = { pid, tid, gp: 0, gs: 0, st: new Array(16).fill(0), hi: null }); x.gp++; if (i < 5) x.gs++; x.st[0] += r[1]; for (let j = 0; j < 15; j++) x.st[1 + j] += r[2 + j]; const h = [r[1], ...r.slice(2, 15), r[16]]; if (!x.hi) x.hi = h; else h.forEach((v, j) => { if (v > x.hi[j]) x.hi[j] = v; }); };
	HG.on("gameBox", (h, a, g, kind, ctx, dk, gi) => {
		T.games.push([dk, h, a, g.hs, g.as, Math.max(g.qh.length, g.qa.length) - 4]);
		for (const [tid, ln] of [[h, g.bh], [a, g.ba]]) ln.forEach((r, i) => {
			if (!(r[1] > 0)) return;
			if (kind === "regular") acc(T.reg, r[17], tid, r, i); else if (kind === "playoffs") acc(T.po, r[17], tid, r, i);
			const d = [r[2], r[3], r[4], r[5], r[6]].filter((v) => v >= 10).length;
			if (r[2] >= 50 || d >= 3 || r[3] >= 20 || r[4] >= 20 || r[5] >= 8 || r[6] >= 8 || r[7] >= 10) T.nb.push(dk + ":" + gi + ":" + r[17]);
		});
	});
	HG.on("injury", () => { T.inj++; });
	HG.on("seasonEnd", (S, champ, gone) => { T.end = { S, champ, gone: [...gone], rostered: HG.G.players.filter((p) => p.tid >= 0).map((p) => p.id), teams: HG.G.teams.map((t) => [t.w, t.l, t.pf, t.pa]), log: HG.G.log.length, sc: JSON.parse(JSON.stringify(HG.G.sc)), series: (HG.G.po.done || []).length, working: HG.G.players.filter((p) => p.g || p.gp || p.sp).length }; });
	HG.playDays(30, true);
	// a player with a long career: 24 seasons already behind him (the old cap was 22 rows)
	const old = G.players.filter((p) => p.tid >= 0 && p.tid !== me && p.s[0] > 20).sort((a, b) => a.born - b.born)[0]; old.exp = G.season + 3;
	old.h = Array.from({ length: 24 }, (_, i) => [1992 + i, "XXX", 70, 60, 1500, 600, 200, 100, 40, 20, 30, 220, 500, 90, 130, 170, 50, 80, 120, 0]); old.hp = Array.from({ length: 23 }, (_, i) => [1992 + i, "XXX", 8, 200, 80, 30, 12, 5, 3, 4, 30, 70, 12, 16, 20, 6, 10, 15, 0]);
	// the trade: my best player with games for theirs
	const other = G.teams.find((t) => t.tid !== me && t.cid !== G.teams[me].cid).tid;
	const mine = G.players.filter((p) => p.tid === me && p.s[0] >= 20).sort((a, b) => b.ovr - a.ovr), theirs = G.players.filter((p) => p.tid === other && p.s[0] >= 20 && p !== old).sort((a, b) => b.ovr - a.ovr);
	const A = mine[0], B = theirs[0]; T.A = { id: A.id, gp: A.s[0], pts: A.s[2] }; T.B = { id: B.id, gp: B.s[0], pts: B.s[2] }; T.other = other; T.me = me; T.old = old.id;
	G.god = true; HG.UI.tradeTid = other; HG.UI.tradeA = [A.id]; HG.UI.tradeB = [B.id]; HG.UI.tradePA = []; HG.UI.tradePB = []; HG.act("forcetrade", {});
	T.traded = A.tid === other && B.tid === me;
	// a release: he played for me and is then on no roster
	const C = mine[mine.length - 1]; T.C = { id: C.id, gp: C.s[0], pts: C.s[2] }; HG.act("release", { id: String(C.id) }); HG.UI.relT = Date.now() - 1000; HG.act("release", { id: String(C.id) }); T.released = C.tid === -1; // (the second tap counts after a moment)
	C.ask = 30; C.askY = 1; // (too dear for anyone to sign him again this season)
	// a signing and, if he agrees, an extension
	const fa = G.players.filter((p) => p.tid === -1 && p !== C).sort((a, b) => b.ovr - a.ovr).find((p) => HG.canSignAt(p, 1)); if (fa) { HG.act("sign", { id: String(fa.id), y: "1" }); T.signed = fa.tid === me ? fa.id : null; }
	const ex = G.players.find((p) => p.tid === me && p.exp === G.season && !HG.mood(p).no); if (ex) { HG.act("extend", { id: String(ex.id), y: "1" }); T.extended = ex.ext ? ex.id : null; }
	T.txDay30 = G.ar.tx.filter((r) => r[1] === 30).map((r) => r.slice());
	HG.UI.sheet = null; HG.playDays(999, true);
	T.ids0 = G.nextId; T.live = { R: HG.ARCH.players(2016).R.length, live: HG.ARCH.players(2016).live, sp: HG.ARCH.splits()[me].slice(), seasons: HG.ARCH.seasons() };
	T.prospects = G.players.filter((p) => p.tid === -2).map((p) => [p.id, p.ovr]); T.workBefore = G.players.filter((p) => p.g).length;
	HG.playPlayoffs("all"); HG.UI.sheet = null;
	return { traded: T.traded, released: T.released, signed: T.signed, extended: T.extended, phase: HG.G.phase, live: T.live, tx30: T.txDay30, ar: { on: G.ar.on, first: G.ar.first, last: G.ar.last, nb: G.ar.nb.length, x: G.ar.x.length } };
});
check(r1.traded && r1.released, "day 30: a forced trade and a release went through", r1);
check(r1.phase === "draft" && r1.ar.last === 2016 && r1.ar.first === 2016 && r1.ar.on === 2016, "the season ended and the archive has it, whole from the league's first game", r1.ar);
check(r1.live.live === true && r1.live.R > 300 && r1.live.seasons[0].live && r1.live.seasons[0].s === 2016, "while it was being played, the season was answered from the league itself", r1.live);
check(r1.live.sp[0] + r1.live.sp[1] === 41 && r1.live.sp[2] + r1.live.sp[3] === 41, "the user's 41 home and 41 road games are in the live split records", r1.live.sp);
{
	const k = r1.tx30.map((r) => r[2]).sort().join();
	check(r1.tx30.filter((r) => r[2] === 5).length === 2 && r1.tx30.filter((r) => r[2] === 5).every((r) => r[8] === r1.tx30.find((x) => x[2] === 5)[0]), "the trade is two rows of one group", r1.tx30);
	check(r1.tx30.some((r) => r[2] === 6) && (!r1.signed || r1.tx30.some((r) => r[2] === 2 && r[3] === r1.signed)) && (!r1.extended || r1.tx30.some((r) => r[2] === 4 && r[3] === r1.extended)), "the release, the signing and the extension are in the log, with day 30", k);
}

// ---------- the season's records against the test's own count ----------
const r2 = await page.evaluate(async () => {
	const HG = window.HG, A = HG.ARCH, T = window.__t, G = HG.G, S = 2016, out = { bad: [] }, bad = (m) => { if (out.bad.length < 12) out.bad.push(m); };
	const p = A.players(S), q = A.ratings(S), s = A.season(S), g = A.games(S), b = A.get("ar-b", S);
	out.sync = !!(p && q && s && g && b); if (!out.sync) return out;
	out.part = [p.part, q.part, s.part, g.part];
	// player rows: one per player and team, equal to the count
	const seen = new Set();
	for (const r of p.R) { const x = T.reg.get(r[0] + ":" + r[1]); seen.add(r[0] + ":" + r[1]); if (!x) { bad("a row nobody played: " + r.slice(0, 4)); continue; } if (r[3] !== x.gp || r[2] !== x.gs) bad(`games ${r[0]}: ${r[3]}/${r[2]} against ${x.gp}/${x.gs}`); for (let j = 0; j < 16; j++) if (r[4 + j] !== x.st[j]) { bad(`stat ${j} of ${r[0]}: ${r[4 + j]} against ${x.st[j]}`); break; } }
	for (const k of T.reg.keys()) if (!seen.has(k)) bad("no row for " + k);
	out.rows = p.R.length; out.count = T.reg.size;
	for (const r of q.H) { const x = T.reg.get(r[0] + ":" + r[1]); if (!x || r.slice(2).join() !== x.hi.join()) bad("highs of " + r[0] + ": " + r.slice(2).join() + " against " + (x && x.hi.join())); }
	out.H = q.H.length;
	const po = new Set(); for (const r of p.O) { const x = T.po.get(r[0] + ":" + r[1]); po.add(r[0] + ":" + r[1]); if (!x || r[3] !== x.gp || r[2] !== x.gs || r[5] !== x.st[1]) bad("playoff row of " + r[0]); } for (const k of T.po.keys()) if (!po.has(k)) bad("no playoff row for " + k);
	out.O = p.O.length; out.HO = q.HO.length;
	// games started: five a team a game
	out.gs = G.teams.map((t) => p.R.filter((r) => r[1] === t.tid).reduce((a, r) => a + r[2], 0) - 5 * (T.end.teams[t.tid][0] + T.end.teams[t.tid][1])).filter((v) => v !== 0).length;
	// the traded player: two rows in the order he played, summing to his season; the released one: a row under my team
	const rowsA = p.R.filter((r) => r[0] === T.A.id), rowsC = p.R.filter((r) => r[0] === T.C.id);
	out.A = { rows: rowsA.map((r) => [r[1], r[3], r[5]]), was: T.A, me: T.me, other: T.other }; out.C = { rows: rowsC.map((r) => [r[1], r[3], r[5]]), was: T.C };
	out.rowsOf = A.rowsOf(p.R, T.A.id).map((x) => [x.tot, x.tid, x.st[0]]);
	// ratings: everyone on a roster at the end, 17 ratings each
	const P = new Map(q.P.map((r) => [r[0], r])); out.rostered = T.end.rostered.filter((id) => !P.has(id)).length; out.Plen = [...new Set(q.P.map((r) => r.length))]; out.P = q.P.length;
	const pa = P.get(T.A.id); out.PA = pa && [pa[1], pa[2], pa[3]];
	// the season: teams, splits, head-to-head, league totals, bracket, awards
	out.T = s.T.length; let hw = 0, rl = 0;
	for (const t of s.T) { const e = T.end.teams[t[0]]; if (t[8] !== e[0] || t[9] !== e[1] || t[10] !== e[2] || t[11] !== e[3]) bad("team record " + t[1]); if (t[16] + t[17] + t[18] + t[19] !== e[0] + e[1] || t[16] + t[18] !== e[0]) bad("home and road of " + t[1]); if (t[20] + t[21] > e[0] + e[1] || t[22] + t[23] > t[20] + t[21]) bad("conference and division of " + t[1]); hw += t[16]; rl += t[19]; }
	out.hwrl = hw === rl; out.div = s.T.filter((t) => t[5] >= 0 && t[22] + t[23] > 0).length;
	const n = s.hh[0]; let hh = 0; for (let i = 1; i < s.hh.length; i++) hh += s.hh[i]; out.hh = [n, hh, T.end.teams.reduce((a, e) => a + e[0], 0)];
	out.lgPts = [s.lg[2], T.end.teams.reduce((a, e) => a + e[2], 0), s.lg[0], T.end.teams.reduce((a, e) => a + e[0] + e[1], 0)];
	out.po = [s.po.length, T.end.series]; out.champ = [s.champ, T.end.champ, s.finals && s.finals[0]]; out.user = s.user; out.ret = [s.ret.length, T.end.gone.length];
	{ const f = G.fin.hist[0]; out.money = [s.fin && s.fin.join() === [f.rev, f.exp, f.tax, f.cash].join() && f.s === S, Array.isArray(s.own) && s.own.length === 3 && s.user[0] === T.me && s.user[1] === T.end.teams[T.me][0]]; }
	const H = G.history[0], mvp = s.aw.find((x) => x[0] === 1), idx = await A.indexLoad(); out.mvp = [mvp && idx.get(mvp[1]) && idx.get(mvp[1]).n, H.mvp]; out.aw = s.aw.length; out.all = s.aw.filter((x) => x[0] === 7).map((x) => idx.get(x[1]).n).join() === H.all.join();
	out.ld = s.ld.filter((x) => x[0] === 2).length; { const top = s.ld.find((x) => x[0] === 2), bestPts = [...T.reg.values()].reduce((m, x) => { const k = x.pid; m.set(k, [(m.get(k) || [0, 0])[0] + x.gp, (m.get(k) || [0, 0])[1] + x.st[1]]); return m; }, new Map()); let b2 = null; for (const [pid, v] of bestPts) if (v[0] >= .6 * 82 && (!b2 || v[1] / v[0] > b2[1])) b2 = [pid, v[1] / v[0]]; out.scorer = [top[1], b2[0]]; }
	{ const top = s.hi.find((x) => x[0] === 1), mx = Math.max(...[...T.reg.values()].map((x) => x.hi[1])); out.high = [top[1], mx]; }
	out.tb = s.tb.length; out.tl = s.tl.length; out.ts = !!(s.ts && s.ts.r && s.ts.r.length === G.teams.length);
	// every result, in order, with overtimes; the notable games by the plain rule
	out.games = [g.g.length / 6, T.games.length]; let same = true; T.games.forEach((x, i) => { for (let j = 0; j < 6; j++) if (g.g[i * 6 + j] !== x[j]) same = false; }); out.sameGames = same; out.ot = T.games.filter((x) => x[5] > 0).length;
	out.nb = [g.nb.length, T.nb.length, g.nb.map((x) => x[0] + ":" + x[1] + ":" + x[2]).join() === T.nb.join()]; out.nb0 = g.nb[0];
	out.flags = g.nb.every((x) => x[9] === A.flagsOf(["", x[10], ...x.slice(11, 26), x[2]]) && x[9] > 0);
	// the box scores kept for good: the user's games, the Finals, every notable game
	const keys = new Map(b.b.map((x) => [x[0] + ":" + x[1], x])); out.kept = [b.b.length, b.n, b.part];
	out.mineKept = T.end.log; out.mine = b.b.filter((x) => x[10] & 1).length; out.finals = b.b.filter((x) => x[10] & 2).length; out.finalsWant = s.finals[2] + s.finals[3];
	out.nbKept = g.nb.every((x) => keys.has(x[0] + ":" + x[1]) && (keys.get(x[0] + ":" + x[1])[10] & 4));
	{ const x = b.b.find((y) => y[10] & 4), sc = T.end.sc[x[0]][x[1]], line = x[8].concat(x[9]).find((l) => A.flagsOf(["", l[1], ...l.slice(2, 17), l[0]])); out.box = [x[2] === sc[0] && x[3] === sc[1] && x[4] === sc[2] && x[5] === sc[3], !!line, x[8].length >= 8 && x[8].every((l) => l.length === 17 && l[1] > 0), x[8].reduce((a, l) => a + l[2], 0) === x[4]]; }
	// the long career keeps every row; working lines are closed; career games started counted
	const old = G.players.find((x) => x.id === T.old) || null; out.old = old ? [old.h.length, old.hp.length] : "retired";
	out.working = [T.workBefore, G.players.filter((x) => x.g || x.gp || x.sp).length]; { const a = G.players.find((x) => x.id === T.A.id); out.cgs = a ? [a.cgs, [...T.reg.values()].filter((x) => x.pid === T.A.id).reduce((m, x) => m + x.gs, 0)] : null; }
	out.hof = G.hof.filter((h) => h.y === S).every((h) => h.id != null && idx.get(h.id) && idx.get(h.id).n === h.n); out.hofN = G.hof.filter((h) => h.y === S).length;
	const c = G.players.find((x) => x.id === T.C.id); out.Ch = c ? (c.h || []).filter((x) => x[0] === S).map((x) => [x[1], x[3]]) : "gone";
	out.Cidx = idx.get(T.C.id) && [idx.get(T.C.id).last, idx.get(T.C.id).on];
	return out;
});
check(r2.sync, "right after the season its records answer at once (they were just written)");
if (r2.sync) {
	check(r2.bad.length === 0, "every row, high and team number equals the test's own count", r2.bad);
	check(r2.part.join() === "0,0,0,0", "the records are marked whole (part 0)", r2.part);
	check(r2.rows === r2.count && r2.H === r2.rows && r2.O > 100 && r2.HO === r2.O, `player stats: ${r2.rows} regular-season rows and ${r2.O} playoff rows, each with its highs`, r2);
	check(r2.gs === 0, "games started: five a team a game, for every team", r2.gs);
	check(r2.A.rows.length === 2 && r2.A.rows[0][0] === r2.A.me && r2.A.rows[1][0] === r2.A.other && r2.A.rows[0][1] === r2.A.was.gp && r2.A.rows[0][2] === r2.A.was.pts, "the traded player has a row for each team, in order, the first with what he had on day 30", r2.A);
	check(r2.rowsOf.length === 3 && r2.rowsOf[0][0] === 1 && r2.rowsOf[0][2] === r2.A.rows[0][1] + r2.A.rows[1][1] && r2.rowsOf[1][0] === 2, "ARCH.rowsOf gives his total first, then each team", r2.rowsOf);
	check(r2.C.rows.length === 1 && r2.C.rows[0][0] === r2.A.me && r2.C.rows[0][1] === r2.C.was.gp, "the released player, on no roster at the end, still has his row", r2.C);
	check(r2.Ch === "gone" ? r2.Cidx && r2.Cidx[0] === 2016 : r2.Ch.length === 1 && r2.Ch[0][0] === "CHI" && r2.Ch[0][1] === r2.C.was.gp, "and his own season row (p.h) under the team he last played for", [r2.Ch, r2.Cidx]);
	check(r2.rostered === 0 && r2.Plen.join() === "24" && r2.PA && r2.PA[0] === r2.A.other, `ratings: all ${r2.P} players on a roster or who played, 17 ratings each, the team at season's end`, [r2.rostered, r2.Plen, r2.PA]);
	check(r2.T === 30 && r2.hwrl && r2.hh[0] === 30 && r2.hh[1] === r2.hh[2] && r2.div >= 20, "teams: home wins equal road losses league-wide, head-to-head wins equal all wins, division records for the real divisions", [r2.hwrl, r2.hh, r2.div]);
	check(r2.lgPts[0] === r2.lgPts[1] && r2.lgPts[2] === r2.lgPts[3], "league totals equal the teams' points and games", r2.lgPts);
	check(r2.po[0] === r2.po[1] && r2.po[0] === 15 && r2.champ[0] === r2.champ[1] && r2.champ[2] === r2.champ[0] && r2.ret[0] === r2.ret[1], "bracket, champion, Finals and the retirement list", [r2.po, r2.champ, r2.ret]);
	check(r2.money.every(Boolean), "the user's record, the season's money and the owner's verdict", r2.money);
	check(r2.mvp[0] === r2.mvp[1] && r2.all && r2.aw > 40, "awards carry ids: the MVP and the All-League team match the history row", [r2.mvp, r2.aw]);
	check(r2.ld === 10 && r2.scorer[0] === r2.scorer[1] && r2.high[0] === r2.high[1] && r2.tb === 30 && r2.tl === 30 && r2.ts, "season leaders, best single games (league and per team) and team stats are in the season record", [r2.ld, r2.scorer, r2.high, r2.tb, r2.tl, r2.ts]);
	check(r2.games[0] === r2.games[1] && r2.sameGames && r2.ot > 5, `every result in order (${r2.games[0]} games), ${r2.ot} with overtime`, r2.games);
	check(r2.nb[0] === r2.nb[1] && r2.nb[2] && r2.nb[0] > 20 && r2.flags && r2.nb0.length === 26, `notable games by the plain rule: ${r2.nb[0]}, each with its stat line`, [r2.nb, r2.nb0]);
	check(r2.kept[0] === r2.kept[1] && r2.kept[2] === 0 && r2.mine === r2.mineKept && r2.finals === r2.finalsWant && r2.nbKept && r2.box.every(Boolean), `box scores kept for good: ${r2.kept[0]} (the user's ${r2.mine}, the Finals' ${r2.finals}, every notable game)`, [r2.kept, r2.mine, r2.mineKept, r2.finals, r2.finalsWant, r2.nbKept, r2.box]);
	check(r2.old === "retired" || (r2.old[0] === 25 && r2.old[1] >= 23), "a 25th season row is kept (no cap on season rows)", r2.old);
	check(r2.working[0] > 300 && r2.working[1] === 0 && (!r2.cgs || r2.cgs[0] === r2.cgs[1]), "the season's working lines are closed and career games started go on", [r2.working, r2.cgs]);
	check(r2.hof, `Hall of Fame rows carry the player's id (${r2.hofN} this season)`);
}

// ---------- the draft, the summer, and the next opening day ----------
const r3 = await page.evaluate(async () => {
	const HG = window.HG, A = HG.ARCH, T = window.__t, S = 2016, out = {};
	HG.simDraft(false);
	const d = A.draft(S), G = HG.G; out.d = d && { picks: d.picks.length, lot: d.lot.length, und: d.und.length, part: d.part };
	out.picksOk = d.picks.every((x) => { const p = G.players.find((y) => y.id === x[3]); return p && p.n === x[7] && p.dp && p.dp[0] === S && p.dp[1] === x[0] && p.dp[2] === x[1] && x[6] === S - p.born; });
	out.undOk = d.und.length === T.prospects.length - d.picks.length && d.und.every((x) => T.prospects.some((y) => y[0] === x[0]));
	out.dropped = T.prospects.filter((x) => !G.players.some((p) => p.id === x[0])).length; out.x3 = G.ar.x.filter((e) => e[7] === 3).length; out.logIds = d.picks.length && HG.G.drafts[0] ? true : false;
	if (HG.G.phase === "resign") HG.finishResign();
	{ const g = HG.G; let mine = g.players.filter((p) => p.tid === g.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) HG.act("release", { id: String(mine[0].id) }), (HG.UI.relT = Date.now() - 1000), HG.act("release", { id: String(mine.shift().id) }); HG.fillMine(); }
	const before = new Set(HG.G.players.map((p) => p.id));
	HG.faAdvance(30); out.season = HG.G.season; out.phase = HG.G.phase;
	const t = A.moves(S), x = A.get("ar-x", S); out.sync = !!(t && x); if (!out.sync) return out;
	out.kinds = t.tx.reduce((m, r) => { m[A.TX[r[2]]] = (m[A.TX[r[2]]] || 0) + 1; return m; }, {});
	out.ids = t.tx.every((r, i) => !i || r[0] > t.tx[i - 1][0]); out.days = [...new Set(t.tx.map((r) => (r[1] < 999 ? "reg" : r[1] < 2000 ? "po" : r[1])))].join();
	out.inj = [t.inj.length, T.inj]; out.inj0 = t.inj[0];
	out.retired = T.end.gone.every((id) => x.x.some((e) => e[0] === id && e[7] === 1 && e[21] === S) && t.tx.some((r) => r[2] === 7 && r[3] === id && r[1] === 2000));
	const left = [...before].filter((id) => !HG.G.players.some((p) => p.id === id)); out.left = left.length; out.leftOk = left.every((id) => x.x.some((e) => e[0] === id && e[7] === 2)) && left.every((id) => t.tx.some((r) => r[2] === 9 && r[3] === id));
	out.why = x.x.reduce((m, e) => { m[e[7]] = (m[e[7]] || 0) + 1; return m; }, {});
	// nobody is ever forgotten: every id the league ever gave out is a player now or in the index
	const idx = await A.indexLoad(); let lost = 0; for (let id = 1; id < HG.G.nextId; id++) if (!idx.has(id)) lost++; out.lost = lost; out.nextId = HG.G.nextId; out.idx = idx.size;
	out.working = [HG.G.ar.tx.length, HG.G.ar.x.length, HG.G.ar.inj.length, HG.G.ar.nb.length]; out.b = HG.G.ar.b;
	const e = idx.get(T.end.gone[0]); out.e = e && { n: e.n, why: e.why, left: e.left, on: e.on, c: e.c };
	out.seasons = A.seasons(); out.kept = A.keptLine(); out.ab = A.ab(2016, T.me);
	// box scores: last season's are still all in the box database; this season's are kept as before
	await new Promise((r) => setTimeout(r, 400));
	out.bxMem = [...HG.BX.mem.keys()].filter((k) => k.startsWith(HG.G.id + "|2016|")).length;
	const keys = await new Promise((res) => { const rq = HG.BX.db.transaction("box").objectStore("box").getAllKeys(); rq.onsuccess = () => res(rq.result); rq.onerror = () => res([]); });
	out.bxDb = keys.filter((k) => String(k).startsWith(HG.G.id + "|2016|")).length; out.scDays = Object.keys(T.end.sc).length;
	return out;
});
check(r3.d && r3.d.picks === 60 && r3.d.lot === 14 && r3.picksOk && r3.undOk && r3.d.part === 0, "the draft: 60 picks with the player's id, name and age, the lottery, and the prospects nobody picked", r3.d);
check(r3.dropped > 0 && r3.x3 === r3.dropped, `the ${r3.dropped} undrafted prospects the league let go have an index entry`, [r3.dropped, r3.x3]);
check(r3.season === 2017 && r3.phase === "regular" && r3.sync, "the next season started and the cycle's transactions and departures were written");
if (r3.sync) {
	check(r3.kinds.drafted === 60 && r3.kinds.retired > 5 && r3.kinds.signed > 20 && r3.kinds["re-signed"] > 10 && r3.kinds.released >= 1 && r3.kinds.traded >= 2 && r3.kinds["contract ran out"] > 5 && r3.ids, "one log for every kind of move, the computer teams' too, ids in order", r3.kinds);
	check(/reg/.test(r3.days) && /2000/.test(r3.days) && /2001/.test(r3.days) && /21\d\d/.test(r3.days), "moves carry their day: regular season, after the season, the draft, free agency", r3.days);
	check(r3.inj[0] === r3.inj[1] && r3.inj[0] > 40 && r3.inj0.length === 5, `injuries: all ${r3.inj[0]} of the cycle`, r3.inj);
	check(r3.retired && r3.left > 0 && r3.leftOk, `everyone who retired and the ${r3.left} free agents nobody signed have an index entry and a log row`, r3.why);
	check(r3.lost === 0, `nobody is forgotten: all ${r3.nextId - 1} ids the league ever gave out are in the index (${r3.idx})`, r3.lost);
	check(r3.working.join() === "0,0,0,0" || (r3.working[1] === 0 && r3.working[3] === 0), "the working lists start over with the new season", r3.working);
	check(r3.e && r3.e.why === 1 && r3.e.left === 2016 && r3.e.on === false, "a retired player's index entry says so", r3.e);
	check(r3.seasons.length === 2 && r3.seasons[0].live && r3.seasons[1].s === 2016 && r3.seasons[1].part === 0 && r3.kept === "" && r3.ab === "CHI", "the season list has both seasons; nothing is said about missing records in a league recorded from its start", [r3.seasons, r3.kept]);
	check(r3.bxDb === r3.scDays && r3.bxMem === 0, `last season's ${r3.bxDb} days of box scores are still in the box database (and out of memory)`, [r3.bxDb, r3.scDays, r3.bxMem]);
	check(r3.b > 200000, `the archive's size is counted: ${(r3.b / 1024).toFixed(0)} KB after one season`);
}
console.log("ERRORS", JSON.stringify(errors.slice(0, 8))); await browser.close();
