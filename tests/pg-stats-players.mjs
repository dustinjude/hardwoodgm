// Stage 29: Stats > Player stats and Player ratings for any season and for whole careers. A 2016 league is auto-played
// two seasons and 30 days into the third, with a player moved between two computer teams on day 20. Every number the
// pages show is recounted here by another route: the league's own season lines (p.s), each player's season rows
// (p.h, kept by the engine, not by the archive), the box scores of this season and the last (game logs), the archive's
// raw records read by this test's own code, and the advanced formulas run on the league's players.
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet, tblSort } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); }, id, q || {}); await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 8000 }).catch(() => {}); await settle(page); };
const allRows = () => ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });
const table = () => ev(() => { const t = document.querySelector("main .tb"), rows = t ? [...t.querySelectorAll("table tr")].slice(1) : [];
	return { heads: t ? [...t.querySelectorAll("th")].map((h) => h.innerText.trim().toUpperCase()) : [], n: rows.length, foot: t ? (t.querySelector(".tb-n") || {}).innerText || "" : "", names: rows.map((r) => (r.querySelector(".nm") || r.children[0]).innerText.replace(/^\d+\.\s*/, "").trim()), ids: rows.map((r) => +r.dataset.id), subs: rows.map((r) => (r.querySelector(".sub") || {}).innerText || ""), cells: rows.map((r) => [...r.children].slice(1).map((c) => c.innerText.trim())), cls: rows.map((r) => r.className), none: t ? (t.querySelector(".tb-none") || {}).innerText || "" : "" }; });
const total = (foot) => +(foot.match(/of (\d+)/) || [0, 0])[1];
const col = (t, key) => t.heads.findIndex((h) => h.replace(/[▲▼ ]/g, "") === key) - 1; // a column's place among the cells

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const moved = await ev(async () => {
	localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open();
	H.autoSeason(); H.autoSeason(); H.playDays(20, true);
	const G = H.G, a = G.teams.find((t) => t.tid !== G.userTid), b = G.teams.find((t) => t.tid !== G.userTid && t.tid !== a.tid), p = G.players.filter((x) => x.tid === a.tid && x.s[0] >= 15).sort((x, y) => y.s[2] - x.s[2])[0];
	const before = p.s[0]; p.tid = b.tid; H.playDays(10, true); H.UI.sheet = null; H.save(true); await new Promise((r) => setTimeout(r, 800));
	return { id: p.id, n: p.n, from: a.tid, fromAb: a.ab, to: b.tid, toAb: b.ab, before, season: G.season };
});
check(moved.season === 2018, "a league two seasons old, 30 days into its third", JSON.stringify(moved));

// ---------- the season under way ----------
await go("stats/players", { t: "all", v: "tot" }); await allRows();
let t = await table();
const live = await ev((id) => { const G = window.HG.G, ps = G.players.filter((p) => p.s && p.s[0] > 0 && p.tid >= -1), p = G.players.find((x) => x.id === id); return { n: ps.length, gp: p.s[0], pts: Math.round(p.s[2]) }; }, moved.id);
let i = t.ids.indexOf(moved.id);
check(total(t.foot) === live.n && t.n === live.n, "everyone with a game this season is a row", `${t.foot} / ${live.n}`);
check(i >= 0 && +t.cells[i][col(t, "GP")] === live.gp && +t.cells[i][col(t, "PTS")] === live.pts && t.subs[i].startsWith(`${moved.fromAb}, ${moved.toAb}`), "the moved player is one row: his season's total (as the league counts it), every team he played for named in order", JSON.stringify({ cells: i >= 0 && t.cells[i].slice(0, 3), sub: t.subs[i], live }));
const parts = [];
for (const tid of [moved.from, moved.to]) { await pickSet(page, "t", tid); await allRows(); t = await table(); i = t.ids.indexOf(moved.id); parts.push(i >= 0 ? [+t.cells[i][col(t, "GP")], +t.cells[i][col(t, "PTS")], t.subs[i]] : null); }
check(parts[0] && parts[1] && parts[0][0] === moved.before && parts[0][0] + parts[1][0] === live.gp && parts[0][1] + parts[1][1] === live.pts && parts[0][2].startsWith(moved.fromAb) && parts[1][2].startsWith(moved.toAb), "with one team chosen, his part with that team: the two parts add up to his season", JSON.stringify(parts));
// Games started: five a team a game, team by team.
const gsTeam = await ev(() => { const G = window.HG.G, t = G.teams.find((x) => x.tid !== G.userTid); return { tid: t.tid, games: t.w + t.l }; });
await pickSet(page, "t", gsTeam.tid); await allRows(); t = await table();
const gsSum = t.cells.reduce((a, c) => a + (+c[col(t, "GS")] || 0), 0);
check(gsSum === 5 * gsTeam.games, "games started add up to five a game for a team", `${gsSum} / ${5 * gsTeam.games}`);
// Advanced, against the formulas run on the league's own players.
await pickSet(page, "t", "q"); await pickSet(page, "v", "adv"); t = await table();
const adv = await ev((id) => { const H = window.HG, G = H.G, lines = G.players.filter((p) => p.s && p.s[0] > 0 && p.tid >= -1).map((p) => p.s), A = H.advCtx(lines), p = G.players.find((x) => x.id === id); return { per: H.ADV.per(p.s, A).toFixed(1), usg: H.ADV.usg(p.s, A).toFixed(1) }; }, t.ids[0]);
check(t.cells[0][col(t, "PER")] === adv.per && t.cells[0][col(t, "USG%")] === adv.usg && /PER ▼/.test(t.heads.join(" ")), "advanced: the top PER and his usage, as the formulas give them on the league's own lines", JSON.stringify({ got: [t.cells[0][col(t, "PER")], t.cells[0][col(t, "USG%")]], want: adv }));
// Best games, against this season's box scores (game logs).
await pickSet(page, "v", "best"); await pickSet(page, "t", "all"); await allRows(); t = await table();
const bestIds = t.ids.slice(0, 3).concat([moved.id]);
const logs = await ev((ids) => ids.map((id) => { const gl = window.HG.gameLog(id) || []; return gl.length ? Math.max(...gl.map((g) => g.r[2])) : null; }), bestIds);
const shown = bestIds.map((id) => { const k = t.ids.indexOf(id); return k >= 0 ? +t.cells[k][col(t, "PTS")] : null; });
check(JSON.stringify(shown) === JSON.stringify(logs) && /PTS ▼/.test(t.heads.join(" ")), "best games: each player's most points in one game, as this season's box scores have it", JSON.stringify({ shown, logs }));

// ---------- a past season: 2016-17 ----------
await go("stats/players", { s: 2017, t: "all", v: "tot" }); await allRows(); t = await table();
const past = await ev(async (ids) => { const H = window.HG, R = (await H.ARCH.load("ar-p", 2017)).R, gp = new Map(); for (const r of R) gp.set(r[0], (gp.get(r[0]) || 0) + r[3]);
	const mine = H.G.players.filter((p) => (p.h || []).some((x) => x[0] === 2017)).slice(0, 40).map((p) => { const x = p.h.find((y) => y[0] === 2017); return [p.id, x[3], x[5], x[1]]; });
	return { n: [...gp.values()].filter((g) => g > 0).length, mine }; });
check(total(t.foot) === past.n && past.n > 300, "2016-17 from the archive: every player who played that season", `${t.foot} / ${past.n}`);
let bad = past.mine.filter(([id, gp, pts]) => { const k = t.ids.indexOf(id); return k < 0 || +t.cells[k][col(t, "GP")] !== gp || +t.cells[k][col(t, "PTS")] !== pts; });
check(past.mine.length >= 30 && !bad.length, "40 players still in the league: games and points equal their own 2016-17 season rows (p.h)", JSON.stringify(bad.slice(0, 3)));
// Best games of 2016-17, against that season's box scores (still on the device for the season before this one).
await pickSet(page, "v", "best"); t = await table();
const pastLogs = await ev(async (ids) => { const A = window.HG.ARCH, out = []; for (const id of ids) { let gl; for (let k = 0; k < 40 && (gl = A.gameLog(id, 2017)) === undefined; k++) await new Promise((r) => setTimeout(r, 100)); out.push(gl && gl.length ? Math.max(...gl.map((g) => g.r[2])) : null); } return out; }, t.ids.slice(0, 3));
check(JSON.stringify(t.ids.slice(0, 3).map((id, k) => +t.cells[k][col(t, "PTS")])) === JSON.stringify(pastLogs), "best games of 2016-17: each one's most points, as that season's box scores have it", JSON.stringify({ shown: t.cells.slice(0, 3).map((c) => c[col(t, "PTS")]), pastLogs }));
// The playoffs of that season, from the archive.
await pickSet(page, "ph", "p"); await pickSet(page, "v", "tot"); await allRows(); t = await table();
const poN = await ev(async () => { const O = (await window.HG.ARCH.load("ar-p", 2017)).O, s = new Set(O.filter((r) => r[3] > 0).map((r) => r[0])); return s.size; });
check(total(t.foot) === poN && poN > 50, "its playoffs: every player with a playoff game", `${t.foot} / ${poN}`);

// ---------- whole careers ----------
await go("stats/players", { s: "car", v: "tot" }); await allRows(); t = await table();
const car = await ev(async () => { const H = window.HG, G = H.G, ix = await H.ARCH.indexLoad(), n = [...ix.values()].filter((e) => e.t && e.t[1] > 0).length;
	const mine = G.players.filter((p) => (p.h || []).length >= 2).slice(0, 40).map((p) => [p.id, p.h.reduce((a, x) => a + x[3], 0) + p.s[0], Math.round(p.h.reduce((a, x) => a + x[5], 0) + p.s[2])]);
	const gone = [...ix.values()].filter((e) => !e.on && e.t && e.t[1] > 0).slice(0, 20).map((e) => [e.id, e.t[1], e.t[3]]);
	return { n, mine, gone }; });
check(total(t.foot) === car.n && car.n > 400, "whole careers: one row for everyone who ever played in this league", `${t.foot} / ${car.n}`);
bad = car.mine.filter(([id, gp, pts]) => { const k = t.ids.indexOf(id); return k < 0 || +t.cells[k][col(t, "GP")] !== gp || +t.cells[k][col(t, "PTS")] !== pts; });
check(car.mine.length >= 30 && !bad.length, "40 players in the league: career games and points equal their season rows plus this season", JSON.stringify(bad.slice(0, 3)));
bad = car.gone.filter(([id, gp, pts]) => { const k = t.ids.indexOf(id); return k < 0 || +t.cells[k][col(t, "GP")] !== gp || +t.cells[k][col(t, "PTS")] !== pts; });
check(car.gone.length >= 5 && !bad.length, "players who have left: their career line as the archive's index keeps it", JSON.stringify({ n: car.gone.length, bad: bad.slice(0, 3) }));
for (const [w, test, words] of [["on", (id, G) => G.players.some((p) => p.id === id), "Still playing: everyone in the league"], ["gone", (id, G) => !G.players.some((p) => p.id === id), "Left the league: nobody in the league"]]) {
	await pickSet(page, "t", w); await allRows(); const x = await table(); const ok = await ev((ids, src) => { const G = window.HG.G, f = eval(src); return ids.every((id) => f(id, G)); }, x.ids, test.toString());
	check(x.n > 5 && ok, words, x.foot);
}
// Career bests: every season's ratings record, then this one.
await pickSet(page, "t", "all"); await pickSet(page, "v", "best"); t = await table();
const cb = await ev(async (id) => { const H = window.HG; let m = 0; for (const S of [2016, 2017]) { const q = await H.ARCH.load("ar-q", S); for (const r of q.H) if (r[0] === id && r[3] > m) m = r[3]; } const gl = H.gameLog(id) || []; for (const g of gl) if (g.r[2] > m) m = g.r[2]; return m; }, t.ids[0]);
check(+t.cells[0][col(t, "PTS")] === cb && cb >= 50, "career bests: the most points in one game of anyone, from every season kept", `${t.cells[0][col(t, "PTS")]} / ${cb}`);

// ---------- arriving from Leaders: sorted by the stat asked for ----------
await go("stats/players", { v: "tot", t: "all", o: "treb" }); t = await table();
const reb = await ev(() => Math.max(...window.HG.G.players.filter((p) => p.s && p.s[0] > 0).map((p) => Math.round(p.s[3]))));
check(/REB ▼/.test(t.heads.join(" ")) && +t.cells[0][col(t, "REB")] === reb, "go(…, { o: \"treb\" }) opens the table sorted by total rebounds", `${t.heads.join(" ")} / ${t.cells[0][col(t, "REB")]} ${reb}`);
// An address from before Stage 29 (w=…) still works.
await ev(() => { location.hash = "#/stats/players?w=rook"; }); await sleep(300); await settle(page);
const rk = await ev(() => document.querySelector('main select[data-k="t"]').value);
check(rk === "rook", "an older address with w=rook opens the rookies", rk);

// ---------- Player ratings, any season ----------
await go("stats/ratings", { s: 2017 }); await allRows(); t = await table();
const rat = await ev(async () => { const H = window.HG, P = (await H.ARCH.load("ar-q", 2017)).P, mine = H.G.players.filter((p) => (p.h || []).some((x) => x[0] === 2017)).slice(0, 40).map((p) => [p.id, p.h.find((x) => x[0] === 2017)[2]]); return { n: P.length, mine }; });
check(total(t.foot) === rat.n && /PLAYER OVR ▼ POT AGE CRE INS 3PT FT PAS HND OREB DREB DEF RIM STL STA/.test(t.heads.join(" ")), "ratings of 2016-17: everyone on a roster at its end or who played, every rating a column", `${t.foot} / ${rat.n}`);
bad = rat.mine.filter(([id, ovr]) => { const k = t.ids.indexOf(id); return k < 0 || +t.cells[k][0] !== ovr; });
check(!bad.length, "overall at the end of 2016-17, as each player's season row has it", JSON.stringify(bad.slice(0, 3)));
check(/Ratings as they were at the end of 2016–17/.test(await ev(() => document.querySelector("main").innerText)) && !(await ev(() => [...document.querySelectorAll('main select[data-k="w"] option')].some((o) => o.value === "pro"))), "it says when the ratings are from, and offers no draft prospects for a past season");

// ---------- a season still being read says Loading, then draws ----------
await page.reload({ waitUntil: "networkidle2" }); await sleep(500);
const first = await ev(() => { window.HG.go("stats/players", { s: 2016, t: "all" }); return document.querySelector("main").innerText; });
await settle(page); await page.waitForFunction(() => !!document.querySelector("main .tb table"), { timeout: 8000 }).catch(() => {});
check(/Loading…/.test(first) && (await table()).n === 10, "after a reload a past season says Loading…, then draws when the archive answers");

// ---------- the phone: two lines of pickers, nothing wider than the screen ----------
for (const w of [390, 320]) {
	await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true }); await go("stats/players", { s: 2017, ph: "p", v: "best", t: "watch" });
	const lay = await ev(() => { const pk = [...document.querySelectorAll("main .pg-row .pk")].map((p) => Math.round(p.getBoundingClientRect().top)); return { lines: new Set(pk).size, wide: document.documentElement.scrollWidth, tall: Math.min(...[...document.querySelectorAll("main .pg-row select")].map((s) => s.getBoundingClientRect().height)) }; });
	check(lay.lines <= (w === 390 ? 2 : 3) && lay.wide <= w && lay.tall >= 44, `at ${w} px: the pickers take ${w === 390 ? "two lines" : "three lines at most"}, 44 px tall, no sideways page`, JSON.stringify(lay));
}

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
