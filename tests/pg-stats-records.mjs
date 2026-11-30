// Stage 29: Stats > Records and Big games, and the box score of any kept game. A 2016 league auto-played two seasons
// and 30 days into the third. Recounted by other routes: every box score of this season (BX), the archive's raw ratings
// records (each player's best game per stat and team, not the season record's top ten that ARCH.bests reads), the raw
// player records summed here, every result of every season (streaks counted here), and the kept box scores themselves.
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet, tblFind } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); }, id, q || {}); await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const recs = () => ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => ({ what: r.children[0].innerText.trim(), v: r.children[1].innerText.trim().replace(/,/g, ""), who: r.children[2].innerText.trim(), id: +((r.querySelector('.lk[data-a="player"]') || { dataset: {} }).dataset.id), box: !!r.querySelector('[data-a="spbox"]') })));
const table = () => ev(() => { const t = document.querySelector("main .tb"), rows = t ? [...t.querySelectorAll("table tr")].slice(1) : []; return { foot: t ? (t.querySelector(".tb-n") || {}).innerText || "" : "", heads: t ? [...t.querySelectorAll("th")].map((h) => h.innerText.trim().toUpperCase()) : [], rows: rows.map((r) => ({ name: (r.querySelector(".nm") || {}).innerText || "", cells: [...r.children].map((c) => c.innerText.trim()), d: r.dataset })) }; });
const total = (foot) => +(foot.match(/of (\d+)/) || [0, 0])[1];

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(30, true); H.UI.sheet = null; H.save(true); await new Promise((r) => setTimeout(r, 600)); });
await settle(page);
// Every single-game best, by another route: the raw ratings records' highs (each player's best per team and season) and
// every box score of the season under way. HI: min 0, pts 1, reb 2, ast 3, stl 4, blk 5, 3pm 6, fgm 7, ftm 10, orb 12.
const raw = await ev(async () => {
	const H = window.HG, G = H.G, me = G.userTid, best = {}, mine = {}, put = (o, i, v) => { if (!(o[i] >= v)) o[i] = v; };
	for (const S of [2016, 2017]) { const q = await H.ARCH.load("ar-q", S); for (const r of q.H) for (let i = 0; i < 15; i++) { put(best, i, r[2 + i]); if (r[1] === me) put(mine, i, r[2 + i]); } }
	await H.BX.loadSeason();
	for (const dk of Object.keys(G.sc).map(Number).filter((d) => d < 999)) (H.BX.day(dk) || []).forEach((g) => { if (!g || !g.b) return; [0, 1].forEach((side) => { const tid = side ? g.a : g.h; for (const r of g.b[side]) { if (!(r[1] > 0)) continue; const h = [r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[16]]; for (let i = 0; i < 15; i++) { put(best, i, h[i]); if (tid === me) put(mine, i, h[i]); } } }); });
	return { best, mine, rec: G.rec };
});

// ---------- single games ----------
await go("stats/records"); let R = await recs();
const order = [1, 2, 3, 4, 5, 6, 12, 7, 10, 0];
check(R.length === 10 && R.every((r, k) => +r.v === raw.best[order[k]]) && R.every((r) => r.id > 0), "single games, regular season: ten records, each equal to the best in every box score and highs record, each with its holder", JSON.stringify(R.map((r) => r.v + "/" + raw.best[order[R.indexOf(r)]])));
check(+R[0].v <= raw.rec.g[0][0] && !R.some((r) => /before the full records/.test(r.what)), "points in a game is at most the mark kept since the league began (any game); a league recorded from its start shows no older marks", `${R[0].v} / ${raw.rec.g[0][0]}`);
check(R[0].box && +R[0].v >= 50, "a 50-point record opens its box score (every big game is kept)", JSON.stringify(R[0]));
await ev(() => document.querySelector('main [data-a="spbox"]').click()); await settle(page); await sleep(300);
const box = await ev((id) => { const s = document.querySelector(".sheet"), r = [...(s ? s.querySelectorAll("tr") : [])].find((x) => x.querySelector(`[data-id="${id}"]`) || x.dataset.id === String(id)); return { k: window.HG.UI.sheet && window.HG.UI.sheet.k, line: r ? [...r.children].map((c) => c.innerText.trim()) : null }; }, R[0].id);
check(box.k === "spbox" && box.line && box.line.includes(R[0].v), "the box score shows his line with those points", JSON.stringify(box));
await ev(() => { history.back(); }); await sleep(300);
// One franchise: its own best games.
const me = await ev(() => window.HG.G.userTid);
await pickSet(page, "t", me); R = await recs();
check(R.length === 10 && R.every((r, k) => +r.v === raw.mine[order[k]]), "one franchise: its own best single games (box scores and highs records counted here)", JSON.stringify(R.map((r) => r.v + "/" + raw.mine[order[R.indexOf(r)]])));

// ---------- seasons ----------
await go("stats/records", { v: "season" }); R = await recs();
const sea = await ev(async () => { const H = window.HG, out = { pts: 0, ppg: 0, reb: 0 };
	for (const S of [2016, 2017]) { const p = await H.ARCH.load("ar-p", S), s = await H.ARCH.load("ar-s", S), m = new Map(); for (const r of p.R) { const x = m.get(r[0]) || [0, 0, 0]; x[0] += r[3]; x[1] += r[5]; x[2] += r[6]; m.set(r[0], x); }
		for (const x of m.values()) { out.pts = Math.max(out.pts, x[1]); out.reb = Math.max(out.reb, x[2]); if (x[0] >= .6 * s.ng) out.ppg = Math.max(out.ppg, x[1] / x[0]); } }
	return out; });
const pick = (w) => (R.find((r) => r.what === w) || {}).v;
check(+pick("Points in a season") === sea.pts && +pick("Rebounds in a season") === sea.reb && pick("Points a game, a season") === sea.ppg.toFixed(1), "a season: the most points and rebounds, and the best scoring average (60% of the games), from the raw records summed here", JSON.stringify({ got: [pick("Points in a season"), pick("Rebounds in a season"), pick("Points a game, a season")], sea }));
check(R.length === 15 && R.every((r) => r.id > 0), "fifteen season records, each with its holder", String(R.length));

// ---------- careers ----------
await go("stats/records", { v: "career" }); R = await recs();
const car = await ev(async () => { const H = window.HG, G = H.G, ix = await H.ARCH.indexLoad(); let pts = 0, whole = 0; for (const p of G.players) { pts = Math.max(pts, (p.h || []).reduce((s, x) => s + x[5], 0) + Math.round(p.s[2])); whole = Math.max(whole, p.c[1] + Math.round(p.s[2])); } for (const e of ix.values()) if (!e.on) { if (e.t) pts = Math.max(pts, e.t[3]); whole = Math.max(whole, e.c[1]); } return { pts, whole }; });
check(+pick.call(null, "Points") === car.pts || +(R.find((r) => r.what === "Points") || {}).v === car.pts, "a career in this league: the most points", JSON.stringify({ got: (R.find((r) => r.what === "Points") || {}).v, car }));
check(+(R.find((r) => r.what === "Points, whole career") || {}).v === car.whole, "a whole career with real seasons too: the most points (the old career points list's first)", JSON.stringify({ got: (R.find((r) => r.what === "Points, whole career") || {}).v, car }));

// ---------- teams ----------
await go("stats/records", { v: "team" }); R = await recs();
const tr = await ev(async () => { const H = window.HG, G = H.G; let best = null, most = 0, wst = 0, lst = 0;
	const games = []; for (const S of [2016, 2017]) { const s = await H.ARCH.load("ar-s", S); for (const t of s.T) { const p = t[8] / (t[8] + t[9]); if (!best || p > best[0]) best = [p, t[8] + "–" + t[9]]; } const g = (await H.ARCH.load("ar-g", S)).g; const one = []; for (let k = 0; k < g.length; k += 6) one.push(g.slice(k, k + 6)); games.push(one); }
	const cur = []; for (const dk of Object.keys(G.sc).map(Number).sort((a, b) => a - b)) for (const x of G.sc[dk]) cur.push([dk, x[0], x[1], x[2], x[3]]); games.push(cur);
	for (const one of games) { const run = {}; for (const [dk, h, a, hs, as] of one) { if (dk >= 999) continue; most = Math.max(most, hs, as); for (const [t, w] of [[h, hs > as], [a, as > hs]]) { const r = (run[t] = run[t] || [0, 0]); if (w) { r[0]++; r[1] = 0; } else { r[1]++; r[0] = 0; } wst = Math.max(wst, r[0]); lst = Math.max(lst, r[1]); } } }
	return { best: best[1], most, wst, lst }; });
check((R.find((r) => r.what === "Best record") || {}).v === tr.best && +(R.find((r) => r.what === "Most points in a game") || {}).v === tr.most && +(R.find((r) => r.what === "Longest winning streak") || {}).v === tr.wst && +(R.find((r) => r.what === "Longest losing streak") || {}).v === tr.lst, "teams: best record, most points in a game, longest winning and losing streaks, from every result counted here", JSON.stringify({ got: R.map((r) => r.what + " " + r.v), tr }));

// ---------- Big games ----------
await go("stats/games", { s: 2017 }); let T = await table();
const nb = await ev(async () => { const g = await window.HG.ARCH.load("ar-g", 2017); return { n: g.nb.length, fifty: g.nb.filter((x) => x[9] & 1).length, all: (await Promise.all([2016, 2017].map((S) => window.HG.ARCH.load("ar-g", S)))).reduce((a, x) => a + x.nb.length, 0) + window.HG.G.ar.nb.length }; });
check(total(T.foot) === nb.n && nb.n > 50, "Big games of 2016-17: every game the archive's rule kept", `${T.foot} / ${nb.n}`);
await pickSet(page, "k", "1"); T = await table();
check(total(T.foot) === nb.fifty && T.rows.every((r) => +r.cells[1] >= 50 && /50\+ points/.test(r.cells[r.cells.length - 1])), "50 points: only those, each says why it is listed", `${T.foot} / ${nb.fifty}`);
// Its box score, from the box scores kept for good: his line has those points.
const first = T.rows[0];
await ev(() => document.querySelector("main .tb table tr + tr td:nth-child(2)").click()); await settle(page); await sleep(300);
const bx = await ev((name) => { const s = document.querySelector(".sheet"); const r = s ? [...s.querySelectorAll("tr")].find((x) => (x.innerText || "").includes(name)) : null; return { k: window.HG.UI.sheet && window.HG.UI.sheet.k, line: r ? [...r.children].map((c) => c.innerText.trim()) : null, head: s ? s.querySelector("h2").innerText : "" }; }, first.name.split("\n")[0]);
check(bx.k === "spbox" && bx.line && bx.line.includes(first.cells[1]), "a tap opens that game's box score, with his line", JSON.stringify({ bx, first: first.cells.slice(0, 2) }));
await ev(() => { history.back(); }); await sleep(300);
await go("stats/games", { s: "all" }); T = await table();
check(total(T.foot) === nb.all, "all seasons, this one included", `${T.foot} / ${nb.all}`);
await tblFind(page, first.name.split("\n")[0].split(" ").pop()); T = await table();
check(T.rows.length >= 1 && T.rows.every((r) => r.name.toLowerCase().includes(first.name.split("\n")[0].split(" ").pop().toLowerCase()) || r.cells[0].toLowerCase().includes(first.name.split("\n")[0].split(" ").pop().toLowerCase())), "the search box finds a player's big games", T.foot);
// A game whose box score was not kept says so.
await ev(() => { window.HG.act("spbox", { s: "2016", d: "3", i: "0" }); }); await settle(page);
const nk = await ev(async () => { for (let k = 0; k < 30 && /Loading/.test((document.querySelector(".sheet") || {}).innerText || ""); k++) await new Promise((r) => setTimeout(r, 100)); const s = document.querySelector(".sheet"); return s ? s.innerText : ""; });
const kept03 = await ev(async () => { const b = await window.HG.ARCH.load("ar-b", 2016); return b.b.some((g) => g[0] === 3 && g[1] === 0); });
check(kept03 ? /Box score|[A-Z]{2,3} \d+/.test(nk) : /was not kept/.test(nk), "a game whose box score was not kept says so in plain words", nk.slice(0, 120));
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
