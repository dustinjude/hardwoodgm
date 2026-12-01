// Stage 29: Stats > Team stats for any season, League averages and Injuries. A 2016 league auto-played two seasons and
// 30 days into the third. Recounted by other routes: each season's standings (wins, losses, points for and against in
// the season record, kept apart from the team totals), the players' raw season records summed per team, the team totals
// run through this test's own possession formula, the raw ratings records' ages, the raw injury lists and the league's
// players now.
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const allRows = () => ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); }, id, q || {}); await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); await allRows(); };
// A table's rows: the team (or player) and each cell's number without the rank under it.
const table = () => ev(() => { const t = document.querySelector("main .tb"), rows = t ? [...t.querySelectorAll("table tr")].slice(1) : []; const val = (d) => { const c = d.cloneNode(true); for (const x of c.querySelectorAll(".sp-rk, .sub")) x.remove(); return c.textContent.trim(); };
	return { foot: t ? (t.querySelector(".tb-n") || {}).innerText || "" : "", heads: t ? [...t.querySelectorAll("th")].map((h) => h.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()) : [], rows: rows.map((r) => ({ ab: ((r.querySelector('.lk[data-a="viewteam"]') || {}).innerText || "").trim(), tid: +((r.querySelector('.lk[data-a="viewteam"]') || { dataset: {} }).dataset.tid), id: +r.dataset.id, a: r.dataset.a, cells: [...r.children].slice(1).map(val), rk: [...r.children].slice(1).map((c) => (c.querySelector(".sp-rk") || {}).innerText || "") })) }; });
const col = (t, key) => t.heads.indexOf(key) - 1;
const total = (foot) => +(foot.match(/of (\d+)/) || [0, 0])[1];

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(30, true); H.UI.sheet = null; H.save(true); });
await settle(page);
const raw = await ev(async () => { const H = window.HG, s = await H.ARCH.load("ar-s", 2017), p = await H.ARCH.load("ar-p", 2017), pts = {};
	for (const r of p.R) pts[r[1]] = (pts[r[1]] || 0) + r[5];
	const me = H.G.userTid, x = s.ts.r[me], P = (x[9] + .44 * x[12] - x[13] + x[14] + x[23] + .44 * x[26] - x[27] + x[28]) / 2;
	return { T: s.T.map((t) => ({ tid: t[0], ab: t[1], w: t[8], l: t[9], pf: t[10], pa: t[11] })), pts, me, off: (100 * x[2] / P).toFixed(1), def: (100 * x[16] / P).toFixed(1), pace: (48 * P / (x[1] / 5)).toFixed(1), po: s.ts.p.filter((y) => y && y[0]).length }; });

// ---------- Team stats of a past season ----------
await go("stats/teams", { s: 2017 }); let t = await table();
let bad = raw.T.filter((x) => { const r = t.rows.find((y) => y.tid === x.tid); return !r || r.cells[col(t, "PTS")] !== (x.pf / (x.w + x.l)).toFixed(1) || r.cells[col(t, "OPP")] !== (x.pa / (x.w + x.l)).toFixed(1) || +r.cells[col(t, "W")] !== x.w || (raw.pts[x.tid] / (x.w + x.l)).toFixed(1) !== r.cells[col(t, "PTS")]; });
check(t.rows.length === 30 && !bad.length, "2016-17 per game: 30 teams; points and points allowed equal the standings, and the players' own points added up per team", JSON.stringify(bad.slice(0, 2)));
check(t.rows[0].rk[col(t, "PTS")] === "1" && t.rows.every((r) => r.a === "viewteam") && /tb-?/.test("tb"), "sorted by points, ranks under the numbers (1 the best); a past season's row opens the team", JSON.stringify(t.rows[0]));
await pickSet(page, "v", "tot"); await allRows(); t = await table();
bad = raw.T.filter((x) => { const r = t.rows.find((y) => y.tid === x.tid); return !r || +r.cells[col(t, "PTS")] !== x.pf || +r.cells[col(t, "OPP")] !== x.pa; });
check(!bad.length && t.heads.join(",") === "TEAM,G,PTS,OPP,FGM,FGA,3PM,3PA,FTM,FTA,REB,OREB,AST,STL,BLK,TO,PF", "totals: every team's points and points allowed equal the standings", t.heads.join(","));
await pickSet(page, "v", "adv"); await allRows(); t = await table();
const mine = t.rows.find((r) => r.tid === raw.me);
check(mine && mine.cells[col(t, "PACE")] === raw.pace && mine.cells[col(t, "OFF")] === raw.off && mine.cells[col(t, "DEF")] === raw.def, "advanced: your pace, offense and defense per 100 trips, from the team totals by this test's own formula", JSON.stringify({ got: mine && mine.cells.slice(0, 4), raw }));
await pickSet(page, "ph", "p"); await allRows(); t = await table();
check(t.rows.length === raw.po && raw.po === 16, "the playoffs of 2016-17: the sixteen playoff teams", String(t.rows.length));
// This season: a row opens the team's full line.
await go("stats/teams", {}); t = await table();
check(t.rows.length === 30 && t.rows.every((r) => r.a === "spts"), "this season: every row opens the team's full line");
await ev(() => document.querySelector("main .tb table tr + tr td:nth-child(3)").click()); await settle(page);
check(await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k === "hits" && /regular season/.test(document.querySelector(".sheet h2").innerText)), "the full line opens, regular season");
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

// ---------- League averages ----------
await go("stats/averages"); t = await table();
const avg = await ev(async () => { const H = window.HG, out = {}; for (const S of [2016, 2017]) { const s = await H.ARCH.load("ar-s", S), q = await H.ARCH.load("ar-q", S); const g = s.T.reduce((a, t) => a + t.w, 0); const pf = s.T.reduce((a, t) => a + t[10], 0), gp = s.T.reduce((a, t) => a + t[8] + t[9], 0); let fgm = 0, fga = 0; for (const x of s.ts.r) if (x) { fgm += x[8]; fga += x[9]; } const ages = q.P.filter((x) => x[1] >= 0).map((x) => x[2]); out[S] = { pts: (pf / gp).toFixed(1), fg: (100 * fgm / fga).toFixed(1), age: (ages.reduce((a, b) => a + b, 0) / ages.length).toFixed(1) }; } return out; });
const arow = (S) => t.rows.find((r) => false) || null;
const rows = await ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => [...r.children].map((c) => c.innerText.split("\n")[0].trim())));
const r17 = rows.find((r) => r[0] === "2016–17"), r16 = rows.find((r) => r[0] === "2015–16"), heads = t.heads;
check(rows.length === 3 && /so far/.test(await ev(() => document.querySelector("main .tb table tr + tr").innerText)), "one row per season, the season under way first (so far)", JSON.stringify(rows.map((r) => r[0])));
check(r17 && r17[heads.indexOf("PTS")] === avg[2017].pts && r16[heads.indexOf("PTS")] === avg[2016].pts, "points per team a game equal the standings' points over games", JSON.stringify({ got: [r16 && r16[heads.indexOf("PTS")], r17 && r17[heads.indexOf("PTS")]], avg }));
check(r17[heads.indexOf("FG%")] === avg[2017].fg && r17[heads.indexOf("AGE")] === avg[2017].age, "shooting equals the team totals', age the rosters' at the season's end", JSON.stringify({ got: [r17[heads.indexOf("FG%")], r17[heads.indexOf("AGE")]], avg: avg[2017] }));

// ---------- Injuries ----------
await go("stats/injuries"); t = await table();
const hurt = await ev(() => window.HG.G.players.filter((p) => p.tid >= 0 && p.inj > 0).map((p) => [p.id, p.inj]));
bad = hurt.filter(([id, n]) => { const r = t.rows.find((x) => x.id === id); return !r || +r.cells[1] !== n; });
check(t.rows.length === hurt.length && !bad.length, "hurt now: everyone on a team who is injured, with the games he still has to miss", JSON.stringify({ n: t.rows.length, hurt: hurt.length, bad }));
await pickSet(page, "v", "all"); await allRows(); t = await table();
const liveInj = await ev(() => window.HG.G.ar.inj.length);
check(total(t.foot) === liveInj && liveInj > 5, "every injury of this season so far", `${t.foot} / ${liveInj}`);
await go("stats/injuries", { s: 2017 }); t = await table();
const inj17 = await ev(async () => { const x = await window.HG.ARCH.load("ar-t", 2017); return { n: x.inj.length, g: x.inj.reduce((a, r) => a + r[3], 0) }; });
check(total(t.foot) === inj17.n && !(await ev(() => [...document.querySelectorAll('main select[data-k="v"] option')].some((o) => o.value === "now"))), "2016-17: every injury of that season, and no 'hurt now' for a past season", `${t.foot} / ${inj17.n}`);
await pickSet(page, "v", "teams"); await allRows(); t = await table();
const sums = t.rows.reduce((a, r) => [a[0] + +r.cells[0], a[1] + +r.cells[1]], [0, 0]);
check(sums[0] === inj17.n && sums[1] === inj17.g, "by team: the injuries and the games they were expected to cost add up to the season's", JSON.stringify({ sums, inj17 }));

// ---------- League > Teams keeps a line to the pages that left it ----------
await ev(() => window.HG.go("league/teams")); await settle(page);
const lt = await ev(() => ({ power: /POWER RANKINGS/i.test(document.querySelector("main").innerText), links: [...document.querySelectorAll('main .lk[data-a="pg"]')].map((b) => b.dataset.p), inj: /Injury report/i.test(document.querySelector("main").innerText) }));
check(lt.power && lt.links.includes("stats/teams") && lt.links.includes("stats/injuries") && !lt.inj, "League > Teams: power rankings, and one line of links to Team stats and Injuries", JSON.stringify(lt));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
