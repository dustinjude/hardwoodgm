// The archive, the hard cases found by the re-check of Stage 28a (archive.js, BX in app.js):
//   1. a box database that opens late (after the game stopped waiting for it): the box scores played meanwhile are
//      written once it opens, and last season's are still there after the next season starts;
//   2. a player traded away and back in one season has one row per team (his two spells added up), the team he ended
//      with last; the plain sheet says Total;
//   3. a save from an older version arriving in the middle of a season: the season is completed from the box scores
//      the device still has (games started, highs, a traded player's rows, notable games), and counts as whole;
//   4. the same in an offseason: the season just ended gets everyone's rows, its results and its kept box scores;
//   5. when box scores are missing nothing is guessed: the season stays marked as partly recorded.
// node tests/rec-data-edge.mjs (servers on PORT and PORT+20). Fails on the code before the re-check.
import { GAME, OLD20, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); }, check = (ok, what, extra) => { if (ok) console.log("ok  ", what); else fail(what + (extra === undefined ? "" : ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 340))); };
const fresh = async (url, prefix, before) => { const ctx = await browser.createBrowserContext(), p = await ctx.newPage(); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); watchErrors(p, errors, { prefix }); if (before) await p.evaluateOnNewDocument(before); await p.goto(url, { waitUntil: "networkidle2" }); await sleep(600); return p; };
{ const p = await phonePage(browser); await p.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500); if (!(await p.evaluate(() => !!(window.HG && window.HG.ARCH)))) { fail("there is no archive (window.HG.ARCH)"); console.log("ERRORS", JSON.stringify(errors)); await browser.close(); process.exit(0); } await p.close(); }

// ---------- 1. the box database opens 2.6 s late ----------
{
	// (the request for the box database answers 2.6 s after the browser had it ready; the game waits 2 s)
	const slow = () => {
		const real = IDBFactory.prototype.open;
		IDBFactory.prototype.open = function (name, v) {
			const rq = real.call(this, name, v); if (name !== "hardwoodgm") return rq;
			const fake = { result: undefined, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
			rq.onupgradeneeded = () => { fake.result = rq.result; if (fake.onupgradeneeded) fake.onupgradeneeded(); };
			rq.onsuccess = () => setTimeout(() => { fake.result = rq.result; window.__bxOpen = Date.now(); if (fake.onsuccess) fake.onsuccess(); }, 2600);
			rq.onerror = () => { if (fake.onerror) fake.onerror(); };
			return fake;
		};
	};
	const page = await fresh(GAME, "[slow box] ", slow);
	const keys = () => page.evaluate(() => new Promise((res) => { const HG = window.HG; if (!HG.BX.db) return res(null); const rq = HG.BX.db.transaction("box").objectStore("box").getAllKeys(); rq.onsuccess = () => res(rq.result.map(String)); rq.onerror = () => res(null); }));
	const a = await page.evaluate(async () => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "CHI")); HG.playDays(5, true); HG.UI.sheet = null; HG.save(true); const first = await HG.BX.open(); return { first, db: !!HG.BX.db, pend: HG.BX.pend.size, mem: HG.BX.mem.size }; });
	check(a.first === false && a.pend === 5 && a.mem === 5, "while the box database is not open the game carries on, and the five days played stay waiting to be written", a);
	for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.__bxOpen)); i++) await sleep(100);
	const settled = async (n) => { for (let i = 0; i < 80; i++) { const k = await keys(); if (k && k.length >= n && !(await page.evaluate(() => window.HG.BX.pend.size))) return; await sleep(100); } };
	await settled(5);
	const b = await page.evaluate(async () => ({ open: await window.HG.BX.open(), pend: window.HG.BX.pend.size }));
	const k1 = await keys();
	check(b.open === true && k1 && k1.length === 5 && b.pend === 0, "when it opens after all, later calls get it and the days played meanwhile are written", { b, keys: k1 && k1.length });
	const c = await page.evaluate(async () => {
		const HG = window.HG, A = HG.ARCH; HG.playDays(3, true); HG.UI.sheet = null; HG.autoSeason(); HG.UI.sheet = null; HG.playDays(2, true); HG.UI.sheet = null; HG.save(true);
		// (box scores are written in the background after a save: wait until nothing waits and the database has them)
		for (let i = 0; i < 80; i++) { const n = await new Promise((res) => { const rq = HG.BX.db.transaction("box").objectStore("box").count(); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(0); }); if (n >= 100 && !HG.BX.pend.size) break; await new Promise((r) => setTimeout(r, 100)); }
		const wait = async (f) => { let v; for (let i = 0; i < 80 && (v = f()) === undefined; i++) await new Promise((r) => setTimeout(r, 30)); return v; };
		const g = (await wait(() => A.games(2016))).g, box = await wait(() => A.box(2016, g[0], 0));
		return { season: HG.G.season, box: box && [box.h === g[1] && box.a === g[2] && box.hs === g[3], box.b[0].length >= 8], mem16: [...HG.BX.mem.keys()].filter((k) => String(k).includes("|2016|")).length };
	});
	const k2 = await keys(), n16 = (k2 || []).filter((k) => k.includes("|2016|")).length, n17 = (k2 || []).filter((k) => k.includes("|2017|")).length;
	check(c.season === 2017 && n16 > 100 && n17 === 2 && c.mem16 === 0, `after the next season started, every day of last season is in the box database (${n16}) and out of memory`, { n16, n17, c });
	check(c.box && c.box.every(Boolean), "and a game of last season's first day opens", c.box);
	await page.browserContext().close();
}

// ---------- 2. traded away and back ----------
{
	const page = await fresh(GAME, "[there and back] ");
	const r = await page.evaluate(async () => {
		const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "CHI"));
		const G = HG.G, me = G.userTid, S = G.season, cnt = new Map();
		// the test's own count: one line per player and team
		HG.on("gameBox", (h, a, g, kind) => { if (kind !== "regular") return; for (const [tid, ln] of [[h, g.bh], [a, g.ba]]) ln.forEach((r, i) => { if (!(r[1] > 0)) return; const k = r[17] + ":" + tid; let x = cnt.get(k); if (!x) cnt.set(k, x = { gp: 0, gs: 0, pts: 0, hi: 0 }); x.gp++; if (i < 5) x.gs++; x.pts += r[2]; if (r[2] > x.hi) x.hi = r[2]; x.last = cnt.n = (cnt.n || 0) + 1; }); });
		const trade = (tid, give, get) => { G.god = true; HG.UI.tradeTid = tid; HG.UI.tradeA = give.map((p) => p.id); HG.UI.tradeB = get.map((p) => p.id); HG.UI.tradePA = []; HG.UI.tradePB = []; HG.act("forcetrade", {}); G.god = false; HG.UI.sheet = null; };
		const best = (tid, n) => G.players.filter((p) => p.tid === tid && p.s[0] >= 5 && !(p.inj > 0)).sort((a, b) => b.ovr - a.ovr)[n];
		HG.playDays(10, true); const other = G.teams.find((t) => t.tid !== me).tid, X = best(me, 1); X.exp = G.season + 3; trade(other, [X], [best(other, 2)]); const away = X.tid === other;
		HG.playDays(9, true); trade(other, [best(me, 3)], [X]); const back = X.tid === me;
		HG.playDays(999, true); HG.UI.sheet = null;
		const A = HG.ARCH, live = A.rowsOf(A.players(S).R, X.id).map((x) => [x.tot, x.tid, x.gs, x.st[0], x.st[2]]);
		HG.playPlayoffs("all"); HG.UI.sheet = null;
		const P = A.players(S), Q = A.ratings(S), rows = P.R.filter((x) => x[0] === X.id), hs = Q.H.filter((x) => x[0] === X.id), bad = [];
		// every row of the season against the count: no player has two rows for one team
		const seen = new Set(); for (const x of P.R) { const k = x[0] + ":" + x[1], c = cnt.get(k); if (seen.has(k)) bad.push("two rows for " + k); seen.add(k); if (!c || c.gp !== x[3] || c.gs !== x[2] || c.pts !== x[5]) bad.push("row " + k); }
		for (const k of cnt.keys()) if (k !== "n" && !seen.has(k)) bad.push("no row for " + k);
		// (Stage 30: the archive's plain sheet became the player's page; his seasons are its Stats part, his best games
		// are on Overview.)
		HG.UI.sheet = { k: "player", id: X.id }; HG.render(); const ov = document.querySelector(".sheet").innerHTML;
		HG.UI.sheet = { k: "player", id: X.id, sec: "st" }; HG.render(); const html = document.querySelector(".sheet").innerHTML, trs = [...document.querySelectorAll(".sheet .pp-body table tr")], ti = trs.findIndex((r) => r.cells[1] && r.cells[1].textContent === "Total"); HG.UI.sheet = null;
		const mine = cnt.get(X.id + ":" + me), theirs = cnt.get(X.id + ":" + other);
		return { away, back, me, other, live, rows: rows.map((x) => [x[1], x[2], x[3], x[5]]), hs: hs.map((x) => [x[1], x[3]]), mine, theirs, bad: bad.slice(0, 6), nrows: P.R.length, total: /<td>Total<\/td>/.test(html), tot: /TOT/.test(html), one: /(?:^|[^\d.,])1 (points|rebounds|assists|steals|blocks|threes)\b/.test(ov + html), tids: ti < 0 ? [] : trs.slice(ti + 1, ti + 3).filter((r) => r.classList.contains("pp-part")).map((r) => r.cells[1].textContent.trim()), abs: [A.ab(S, other), A.ab(S, me)] };
	});
	check(r.away && r.back, "a player is traded away on day 10 and comes back on day 19", r);
	check(r.rows.length === 2 && r.rows[0][0] === r.other && r.rows[1][0] === r.me, "his season has one row per team, the team he ended with last", r.rows);
	check(r.mine && r.theirs && r.rows.length === 2 && r.rows[1].join() === [r.me, r.mine.gs, r.mine.gp, r.mine.pts].join() && r.rows[0].join() === [r.other, r.theirs.gs, r.theirs.gp, r.theirs.pts].join(), "the two spells with his first team are added up: games, games started and points equal the test's own count", [r.rows, r.mine, r.theirs]);
	check(r.hs.length === 2 && r.hs[1][0] === r.me && r.hs[1][1] === r.mine.hi && r.hs[0][1] === r.theirs.hi, "his best game with each team is the best over both spells", [r.hs, r.mine, r.theirs]);
	check(!r.bad.length && r.nrows > 300, "every row of the season equals the count, and nobody has two rows for one team", r.bad);
	check(r.live.length === 3 && r.live[0][0] === 1 && r.live[0][1] === r.me && r.live[1][1] === r.other && r.live[2][1] === r.me, "while the season was under way it read the same: his total (under his team now), then each team", r.live);
	check(r.total && !r.tot && !r.one && r.tids.join() === r.abs.join(), "the plain sheet says Total, then each team, and writes one block, not 1 blocks", [r.total, r.tot, r.one, r.tids, r.abs]);
	await page.browserContext().close();
}

// ---------- 3 to 5. a save from v20 arrives: in the middle of a season, in an offseason, and with box scores missing ----------
const DUMP = async () => {
	const dump = (name, store) => new Promise((res) => { let rq; try { rq = indexedDB.open(name); } catch (e) { return res([]); } rq.onsuccess = () => { const db = rq.result; if (!db.objectStoreNames.contains(store)) { db.close(); return res([]); } const st = db.transaction(store).objectStore(store), ks = st.getAllKeys(), vs = st.getAll(); vs.onsuccess = () => { res(ks.result.map((k, i) => [k, vs.result[i]])); db.close(); }; }; rq.onerror = () => res([]); });
	return { save: localStorage.getItem("hardwoodgm1"), box: await dump("hardwoodgm", "box") };
};
const RESTORE = async (d) => {
	localStorage.clear(); localStorage.setItem("hardwoodgm1", d.save);
	return new Promise((res) => { const rq = indexedDB.open("hardwoodgm", 1); rq.onupgradeneeded = () => rq.result.createObjectStore("box"); rq.onsuccess = () => { const db = rq.result, t = db.transaction("box", "readwrite"), st = t.objectStore("box"); for (const [k, v] of d.box) st.put(v, k); t.oncomplete = () => { db.close(); res(d.box.length); }; }; });
};
// On v20: a season, then 30 days of the next with a trade on day 12; `off` plays it out and stops in the draft.
// (v20 has no test hook for a trade: two computer teams swap a player each.)
const MAKE = (off) => {
	const HG = window.HG; localStorage.clear(); HG.newGame(2004, HG.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); HG.autoSeason();
	const G = HG.G, S = G.season; HG.playDays(12);
	const [me, other] = G.teams.filter((t) => t.tid !== G.userTid).map((t) => t.tid), best = (tid, n) => G.players.filter((p) => p.tid === tid && p.s[0] >= 5 && !(p.inj > 0)).sort((a, b) => b.ovr - a.ovr)[n], X = best(me, 1), Y = best(other, 1), before = X.s[0];
	X.tid = other; Y.tid = me;
	HG.playDays(18); HG.UI.sheet = null; const traded = X.tid === other && X.s[0] > before;
	if (off) { HG.playDays(999); HG.UI.sheet = null; HG.playPlayoffs("all"); HG.UI.sheet = null; }
	HG.save(true);
	return { S, me, other, X: X.id, traded, before, phase: G.phase, players: G.players.length, days: Object.keys(G.sc).length, games: Object.values(G.sc).reduce((m, d) => m + d.length, 0) };
};
// The league's own box scores, counted by the test: per player and team (regular season), starts, notable lines.
const COUNT = (box, S) => {
	const reg = new Map(), po = new Set(); let nb = 0, ot = 0, games = 0;
	for (const [k, day] of box) { const parts = String(k).split("|"); if (+parts[1] !== S) continue; const dk = +parts[2];
		for (const gm of day) { games++; if (Math.max(gm.q[0].length, gm.q[1].length) > 4) ot++;
			for (const [tid, ln] of [[gm.h, gm.b[0]], [gm.a, gm.b[1]]]) ln.forEach((r, i) => { if (!(r[1] > 0)) return; if (dk < 999) { const key = r[17] + ":" + tid, x = reg.get(key) || [0, 0, 0, 0]; x[0]++; if (i < 5) x[1]++; x[2] += r[2]; if (r[2] > x[3]) x[3] = r[2]; reg.set(key, x); } else if (dk >= 1000) po.add(r[17]);
				const d = [r[2], r[3], r[4], r[5], r[6]].filter((v) => v >= 10).length; if (r[2] >= 50 || d >= 3 || r[3] >= 20 || r[4] >= 20 || r[5] >= 8 || r[6] >= 8 || r[7] >= 10) nb++; }); } }
	return { reg: [...reg], po: po.size, nb, ot, games };
};
const LOOK = async (was, cnt) => {
	const HG = window.HG, A = HG.ARCH, G = HG.G, S = was.S; for (let i = 0; i < 200 && G.ar && (G.ar.back || G.ar.bx); i++) await new Promise((r) => setTimeout(r, 50));
	const wait = async (f) => { let v; for (let i = 0; i < 80 && (v = f()) === undefined; i++) await new Promise((r) => setTimeout(r, 30)); return v; };
	const a = G.ar, out = { ar: { on: a.on, mid: a.mid, bx: a.bx, bk: a.bk, back: a.back }, seasons: A.seasons().map((x) => [x.s, x.part, x.live ? 1 : 0]).join(" "), kept: A.keptLine(), bad: [] };
	const p = await wait(() => A.players(S)), q = await wait(() => A.ratings(S)), g = await wait(() => A.games(S)), s = await wait(() => A.season(S)), b = await wait(() => A.get("ar-b", S));
	out.parts = [p && p.part, q && q.part, g && g.part, s && s.part, b ? b.part : null];
	if (!p || !q || !g || !s) return out;
	const reg = new Map(cnt.reg), seen = new Set();
	for (const r of p.R) { const k = r[0] + ":" + r[1], c = reg.get(k); seen.add(k); if (!c || c[0] !== r[3] || c[1] !== r[2] || c[2] !== r[5]) { if (out.bad.length < 5) out.bad.push([k, r.slice(2, 6), c]); } }
	out.missing = [...reg.keys()].filter((k) => !seen.has(k)).length; out.rows = p.R.length; out.gsKnown = p.R.filter((r) => r[2] >= 0).length;
	for (const h of q.H) { const c = reg.get(h[0] + ":" + h[1]); if (!c || c[3] !== h[3]) { if (out.bad.length < 5) out.bad.push(["high", h.slice(0, 4), c]); } } out.H = q.H.length;
	out.X = A.rowsOf(p.R, was.X).map((x) => [x.tot, x.tid, x.st[0]]);
	out.five = s.T.filter((t) => p.R.filter((r) => r[1] === t[0]).reduce((m, r) => m + Math.max(0, r[2]), 0) !== 5 * (t[8] + t[9])).length;
	out.g = [g.g.length / 6, g.nb.length, (() => { let n = 0; for (let k = 5; k < g.g.length; k += 6) if (g.g[k] > 0) n++; return n; })()];
	out.s = { hh: !!s.hh, home: s.T.every((t) => t[16] + t[17] + t[18] + t[19] === t[8] + t[9] && t[16] + t[18] === t[8]), hi: s.hi.length };
	out.b = b && [b.b.length, b.n, b.b.filter((x) => x[10] & 4).length, g.nb.every((x) => b.b.some((y) => y[0] === x[0] && y[1] === x[1]))];
	const idx = await A.indexLoad(); out.unnamed = p.R.filter((r) => !idx.has(r[0]) || !idx.get(r[0]).n).length; out.O = p.O.length;
	return out;
};
let made = null;
for (const mode of ["mid", "off", "nobox"]) {
	const old = await fresh(OLD20, `[v20 ${mode}] `);
	// (v20 gives up on its box database for the whole visit when its first open falls inside a long sim: open it first;
	// and it writes box scores in the background after a save: wait until every day is there before copying)
	await old.evaluate(() => window.HG.BX.open());
	const was = await old.evaluate(MAKE, mode === "off");
	for (let i = 0; i < 100; i++) { const n = await old.evaluate(() => new Promise((res) => { const B = window.HG.BX; if (!B.db) return res(-1); const rq = B.db.transaction("box").objectStore("box").count(); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(-1); })); if (n >= was.days) break; await sleep(100); }
	const d = await old.evaluate(DUMP); await old.browserContext().close();
	const cnt = await (async () => { const p = await phonePage(browser); const c = await p.evaluate(COUNT, d.box, was.S); await p.close(); return c; })();
	if (mode === "nobox") d.box = d.box.filter((x, i) => i !== 3); // (one day's box scores are gone)
	const page = await fresh(GAME, `[v20 ${mode} save] `);
	await page.evaluate(RESTORE, d); await page.reload({ waitUntil: "networkidle2" }); await sleep(1200);
	const r = await page.evaluate(LOOK, was, cnt);
	if (!r.X) { fail(`v20 ${mode}: the season's results and rows are not all there to look at`); await page.browserContext().close(); continue; }
	if (mode === "mid") {
		check(was.traded && was.phase === "regular" && cnt.games === was.games && d.box.length === was.days, `v20, day 31: a save with a trade on day 12 and all ${was.games} box scores on the device`, was);
		check(r.ar.on === was.S && r.ar.mid === was.S && r.ar.bx === undefined && r.parts.slice(0, 4).join() === "0,0,0,0", "the season under way counts as recorded from its first game (its moves stay marked partial)", [r.ar, r.parts]);
		check(!r.bad.length && !r.missing && r.rows === cnt.reg.length && r.gsKnown === r.rows && r.H === r.rows, `every player's row per team, games started and best game equal the count from the old box scores (${r.rows} rows)`, [r.bad, r.missing, r.rows, cnt.reg.length]);
		check(r.X.length === 3 && r.X[1][1] === was.me && r.X[1][2] === was.before && r.X[2][1] === was.other, "the player traded before the update has a row for each team", [r.X, was]);
		check(r.five === 0 && r.g[1] === cnt.nb && r.g[2] === cnt.ot && r.g[0] === cnt.games, `five starters a team a game; the notable games (${cnt.nb}) and overtime games (${cnt.ot}) of the whole season are there`, [r.five, r.g, cnt.nb, cnt.ot]);
		check(r.kept === "Kept from 2004–05 on. Earlier seasons show only the players who were still in the league then.", "the page line now says the records are whole from this season on", r.kept);
		// playing the season out: the records are whole, the moves partial
		const end = await page.evaluate(async (S) => { const HG = window.HG, A = HG.ARCH; HG.UI.sheet = null; HG.autoSeason(); HG.UI.sheet = null; await new Promise((r) => setTimeout(r, 600)); const p = await A.load("ar-p", S), s = await A.load("ar-s", S), t = await A.load("ar-t", S), b = await A.load("ar-b", S), g = await A.load("ar-g", S); return { season: HG.G.season, parts: [p.part, s.part, g.part, b.part, t.part], five: s.T.filter((tm) => p.R.filter((r) => r[1] === tm[0]).reduce((m, r) => m + r[2], 0) !== 5 * (tm[8] + tm[9])).length, kept: b.b.length, n: b.n, nbKept: g.nb.every((x) => b.b.some((y) => y[0] === x[0] && y[1] === x[1])), seasons: A.seasons().map((x) => [x.s, x.part].join(":")).join(" "), mid: HG.G.ar.mid }; }, was.S);
		check(end.season === was.S + 1 && end.parts.join() === "0,0,0,0,2" && end.five === 0 && end.kept === end.n && end.nbKept && end.mid === undefined, "played to its end: the season is whole (five starters a game, every notable game's box score kept), its transactions marked as partial", end);
		made = { was, d, cnt };
	} else if (mode === "off") {
		check(was.phase === "draft" && cnt.games === was.games, `v20, in the draft: the season just ended has all ${was.games} box scores on the device`, was);
		check(r.parts.join() === "0,1,0,1,0" && r.ar.bx === undefined && r.ar.on === null && r.seasons.startsWith(`${was.S},1,0`), "its player rows, results and kept box scores are written whole; the season stays listed as from before the archive", [r.parts, r.ar, r.seasons]);
		check(!r.bad.length && !r.missing && r.rows === cnt.reg.length && r.gsKnown === r.rows && r.H === r.rows && r.O === cnt.po && r.unnamed === 0, `everyone who played has his rows, retirees too, each with a name (${r.rows} rows, ${r.O} in the playoffs)`, [r.bad, r.missing, r.rows, cnt.reg.length, r.O, cnt.po, r.unnamed]);
		check(r.X.length === 3 && r.five === 0 && r.g[0] === cnt.games && r.g[1] === cnt.nb && r.g[2] === cnt.ot && r.s.hh && r.s.home && r.s.hi > 100, "a row per team for the traded player, five starters a game, every result with its overtimes, home and road records that add up, best games", [r.X, r.five, r.g, r.s]);
		check(r.b && r.b[0] === r.b[1] && r.b[2] > 0 && r.b[3], `the box scores worth keeping are kept (${r.b && r.b[0]}), every notable game among them`, r.b);
	} else {
		check(r.ar.bx === undefined && r.ar.on === null && r.ar.mid === was.S && r.parts.slice(0, 4).join() === "2,2,2,2" && r.gsKnown === 0, "with one day's box scores missing nothing is guessed: the season stays marked as partly recorded, games started unknown", [r.ar, r.parts, r.gsKnown]);
	}
	await page.browserContext().close();
}
console.log("ERRORS", JSON.stringify(errors.slice(0, 8))); await browser.close();
