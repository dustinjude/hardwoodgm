// Stage 29, re-check: what an independent second pass over the Stats pages found, each counted again by another route.
// A 2008 league (the Seattle SuperSonics, your team, so their games keep their box scores) played two seasons on, so the
// team is Oklahoma City by now; 12 days into the third season.
// 1. A franchise's playoff single-game records: every player's best playoff game with that team (the raw ratings
//    records' HO rows), not only the league's five best of each playoffs, which left most teams with "Nobody yet".
// 2. Advanced numbers that do not exist (no shot taken: true shooting and effective shooting) show "–" and sort last,
//    instead of "-1.0".
// 3. A box score of a past season names the teams as they were (SuperSonics, at Seattle), not as they are now.
// 4. Regulars of a past season are 60% of that season's own games, also after the games-per-team setting changed.
// 5. Big games in time order: a day with more than ten games, and seasons that do not run into each other.
// 6. The whole-career list holds only players with some of that stat.
// 7. A quick second tap after choosing a stat in "Every stat's leader" does not open a player of the new list.
// 8. The menu's search finds Player stats by "rookies".
// 9. A long visit does not pile up worked-out lists in memory (each day's were kept: about 1 MB a day).
import { GAME, launch, phonePage, watchErrors, sleep, settle, tblSort } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; delete H.PG_Q[id]; H.go(id, q); }, id, q || {}); await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 15000 }).catch(() => {}); await sleep(80); };
// Every row of the table on screen (all rows: the rows-per-page choice set to All).
const rows = () => ev(() => { const H = window.HG; for (const el of document.querySelectorAll("main .tb[data-tb]")) { const st = H.TB_S[el.dataset.tb]; if (st && st.per !== 0) { st.per = 0; H.render(); } }
	const t = document.querySelector("main .tb table"); if (!t) return { keys: [], rows: [] }; const tr = [...t.querySelectorAll("tr")];
	return { keys: [...tr[0].querySelectorAll("th")].map((h, i) => { const b = h.querySelector("button"); return b ? b.dataset.k : "#" + i; }), rows: tr.slice(1).map((r) => ({ ds: Object.assign({}, r.dataset), pid: +((r.querySelector('.lk[data-a="player"]') || { dataset: {} }).dataset.id), cells: [...r.querySelectorAll("td")].map((d) => d.innerText.replace(/\s+/g, " ").trim()) })) }; });
const cell = (T, r, k) => r.cells[T.keys.indexOf(k)];
const num = (s) => (s == null || s === "–" ? null : parseFloat(String(s).replace(/,/g, "").replace("−", "-")));

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const L = await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2008; H.newGame(2008, H.DATA.s2008.teams.findIndex((t) => t[0] === "SEA")); await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(12, true); H.UI.sheet = null; H.save(true); await new Promise((r) => setTimeout(r, 1500)); const G = H.G; return { season: G.season, first: G.ar.first, last: G.ar.last, me: G.userTid, name: G.teams[G.userTid].name, region: G.teams[G.userTid].region }; });
check(L.season === 2010 && L.first === 2008 && L.last === 2009 && L.name !== "SuperSonics", "a 2008 league two seasons on; your Seattle team has moved since", JSON.stringify(L));
await settle(page);

// ---------- 1. a franchise's playoff single-game records ----------
const HI = [[1, "Points"], [2, "Rebounds"], [3, "Assists"], [4, "Steals"], [5, "Blocks"], [6, "Threes made"], [12, "Offensive rebounds"], [7, "Shots made"], [10, "Free throws made"], [0, "Minutes"]];
const po = await ev(async (HI) => { const H = window.HG, out = {}; for (const S of [2008, 2009]) { const q = await H.ARCH.load("ar-q", S); for (const r of q.HO || []) { const t = (out[r[1]] = out[r[1]] || {}); for (const [i] of HI) if (r[2 + i] > 0 && !(t[i] >= r[2 + i])) t[i] = r[2 + i]; } } return out; }, HI);
const poTeams = Object.keys(po).map(Number);
let poBad = [], poRows = 0;
for (const tid of poTeams) {
	await go("stats/records", { v: "game", ph: "p", t: tid }); const T = await rows();
	for (const [i, label] of HI) { const r = T.rows.find((x) => x.cells[0] === label + " in a game"); poRows++; const v = r ? num(r.cells[1]) : undefined; if (v !== (po[tid][i] || null)) poBad.push([tid, label, v, po[tid][i]]); }
}
check(poTeams.length >= 16 && !poBad.length, `every playoff team's single-game playoff records equal its players' best playoff games with it (${poTeams.length} teams, ${poRows} records)`, JSON.stringify(poBad.slice(0, 5)));
const note = await ev(() => document.querySelector("main .note").innerText);
check(!/five best/.test(note), "and the page no longer says only the five best games of each playoffs count", note);

// ---------- 2. numbers that do not exist ----------
const adv = await ev(() => { const H = window.HG, line = [1, 11, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 1, -15], cols = SP_statCols("adv", H.advCtx([line, [10, 300, 150, 50, 30, 10, 5, 10, 60, 130, 30, 20, 25, 10, 15, 20, 5]]), false), car = SP_statCols("adv", null, true), v = (cs, k) => cs.find((c) => c.k === k).v({ s: line });
	return { ts: v(cols, "ts"), efg: v(cols, "efg"), tov: v(cols, "tovp"), ctov: v(car, "tovp") }; });
check(adv.ts === null && adv.efg === null && adv.tov === 100, "a player with minutes and no shot: no true shooting or effective shooting (\"–\"), not -1", JSON.stringify(adv));
// On the page: a player of the season under way (hurt, so the next day does not change it) given a line of 11 minutes
// in one game without a shot; then a day is played so the page's numbers are counted afresh.
const sid = await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid >= 0 && x.tid !== G.userTid && x.inj >= 3).sort((a, b) => b.inj - a.inj)[0]; return p ? p.id : null; });
if (sid != null) {
	await ev((id) => { const H = window.HG, G = H.G, p = G.players.find((x) => x.id === id); p.s = [1, 11, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, -4]; p.g = [p.tid, 0, 11, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, -4]; delete p.sp; H.playDays(1, true); H.UI.sheet = null; }, sid);
	await go("stats/players", { t: "all", v: "adv" }); let T = await rows(); let r = T.rows.find((x) => x.pid === sid);
	check(r && cell(T, r, "ts") === "–" && cell(T, r, "efg") === "–", "on Player stats, Advanced: his TS% and eFG% are \"–\"", JSON.stringify(r && r.cells));
	await tblSort(page, "ts"); T = await rows(); const a = T.rows.map((x) => cell(T, x, "ts")), firstBlank = a.indexOf("–");
	await tblSort(page, "ts"); T = await rows(); const b = T.rows.map((x) => cell(T, x, "ts")), fb2 = b.indexOf("–");
	check(firstBlank > 0 && a.slice(firstBlank).every((x) => x === "–") && fb2 > 0 && b.slice(fb2).every((x) => x === "–") && !a.concat(b).some((x) => /^-/.test(x)), "sorted by TS% either way, the blanks come last and nothing reads -1", `${a.slice(0, 2)} … ${b.slice(0, 2)}`);
} else check(false, "found a player to give a line without a shot");

// ---------- 3. a box score of a past season ----------
// (a home game of yours among the box scores kept for good that season: the raw record)
const g08 = await ev(async (me) => { const H = window.HG, kept = await H.ARCH.load("ar-b", 2008), g = ((kept && kept.b) || []).find((x) => x[2] === me && x[0] < 999); return g ? { dk: g[0], i: g[1] } : null; }, L.me);
if (g08) {
	await ev((x) => { window.HG.act("spbox", { s: "2008", d: String(x.dk), i: String(x.i) }); }, g08); await sleep(500); await page.waitForFunction(() => !/Loading…/.test((document.querySelector(".sheet") || {}).innerText || "Loading…"), { timeout: 8000 }).catch(() => {});
	const t = await ev(() => document.querySelector(".sheet").innerText);
	check(/supersonics/i.test(t) && /at Seattle/.test(t), "a 2007-08 home game of yours names the team as it was then: the SuperSonics, at Seattle", t.slice(0, 160).replace(/\n/g, " / "));
	check(!t.toLowerCase().includes(L.name.toLowerCase() + " ") && !t.includes("at " + L.region), `and not as it is now (${L.region} ${L.name})`, t.slice(0, 160).replace(/\n/g, " / "));
	await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });
} else check(false, "found a kept box score of a 2007-08 home game of yours");

// ---------- 4. regulars of a past season ----------
const reg = await ev(async () => { const H = window.HG, rec = await H.ARCH.load("ar-p", 2009), sr = await H.ARCH.load("ar-s", 2009), by = new Map(); for (const r of rec.R) by.set(r[0], (by.get(r[0]) || 0) + r[3]); const most = Math.max(...by.values()), need = Math.max(1, .6 * Math.min(sr.ng, most)); return { want: [...by.values()].filter((g) => g >= need).length, ng: sr.ng }; });
await ev(() => { window.HG.G.ng = 50; }); // the games-per-team setting changed since (this season's schedule is 50 games)
await go("stats/players", { s: 2009 }); const R2 = await rows();
await ev(() => { window.HG.G.ng = 82; });
check(reg.ng === 82 && R2.rows.length === reg.want, "regulars of 2008-09 with a 50-game season under way: 60% of that season's 82 games", `${R2.rows.length} rows, ${reg.want} want`);

// ---------- 5. big games in time order ----------
await go("stats/games", { s: "all" }); await tblSort(page, "when"); let T5 = await rows(); if (T5.rows.length > 1 && cell(T5, T5.rows[0], "when") > cell(T5, T5.rows[T5.rows.length - 1], "when")) { await tblSort(page, "when"); T5 = await rows(); }
const keys5 = T5.rows.map((r) => [+r.ds.s, +r.ds.d, +r.ds.i]), ord = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const sorted = keys5.slice().sort(ord), same = JSON.stringify(sorted) === JSON.stringify(keys5) || JSON.stringify(sorted.slice().reverse()) === JSON.stringify(keys5);
check(keys5.length > 50 && same, `big games sorted by When are in time order, season, day and game (${keys5.length} games)`, JSON.stringify(keys5.slice(0, 3)));
// and the key itself: a day's eleventh game comes before the next day's first; a late playoff day before next season
const key = await ev(() => { const col = window.HG.TB.biggames.cols.find((c) => c.k === "when"); return [col.sv({ S: 2009, dk: 5, i: 12 }) < col.sv({ S: 2009, dk: 6, i: 1 }), col.sv({ S: 2009, dk: 1030, i: 0 }) < col.sv({ S: 2010, dk: 0, i: 0 })]; });
check(key[0] && key[1], "the time order holds for a day of more than ten games and across seasons", JSON.stringify(key));

// ---------- 6. whole careers: no one with none of the stat ----------
await go("stats/alltime", { k: "ast", c: "all" }); const T6 = await rows();
check(T6.rows.length > 100 && T6.rows.every((r) => num(r.cells[r.cells.length - 1]) > 0), "whole careers, assists: every row has some", `${T6.rows.length} rows, last ${T6.rows.length ? T6.rows[T6.rows.length - 1].cells.slice(-1) : ""}`);

// ---------- 7. a quick second tap after choosing a stat ----------
await go("stats/leaders", {}); await sleep(450);
const at = await ev(() => { const e = document.querySelectorAll('main [data-tb="lead-all"] tr[data-a="spld"]')[5]; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; });
await page.touchscreen.tap(at.x, at.y); await sleep(90); await page.touchscreen.tap(at.x, at.y); await sleep(700);
const t7 = await ev(() => ({ sheet: window.HG.UI.sheet && window.HG.UI.sheet.k, k: (window.HG.PG_Q["stats/leaders"] || {}).k, y: Math.round(window.scrollY) }));
check(t7.k === "tpm" && !t7.sheet && t7.y < 5, "a double tap on Threes made in \"Every stat's leader\": its top ten at the top, and no player opened by the second tap", JSON.stringify(t7));
await sleep(450); const top = await ev(() => { const e = document.querySelector('main [data-tb="lead-top"] tr[data-a="player"] .lk[data-a="player"]'), r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, id: +e.dataset.id }; });
await page.touchscreen.tap(top.x, top.y); await sleep(600);
const t7b = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, id: window.HG.UI.sheet && window.HG.UI.sheet.id }));
check(t7b.k === "player" && +t7b.id === top.id, "a tap a moment later works as usual: the first of the new top ten opens", JSON.stringify([t7b, top]));
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

// ---------- 8. the menu's search ----------
const found = await ev(() => { const H = window.HG, r = H.navSearch("rookies", H.navRows()); return [...r.pages, ...r.more].map((x) => (x.r.to && x.r.to.page) || x.r.id); });
check(found.includes("stats/players") || found.includes("leaders"), "the menu's search finds Player stats by \"rookies\"", JSON.stringify(found));

// ---------- 9. a long visit does not pile up worked-out lists ----------
const mem = await ev(async () => { const H = window.HG, n = []; for (let d = 0; d < 5; d++) { for (const [id, q] of [["stats/players", { s: "car", t: "all" }], ["stats/players", { s: "car", t: "all", v: "best" }], ["stats/alltime", {}], ["stats/games", { s: "all" }]]) { H.UI.sheet = null; delete H.PG_Q[id]; H.go(id, q); for (let k = 0; k < 100 && /Loading…/.test(document.querySelector("main").innerText); k++) await new Promise((r) => setTimeout(r, 40)); } H.go("home"); H.playDays(1, true); n.push(SP.c.size); } return n; });
check(mem[4] === mem[0], "five days of visits to the all-time pages keep the same number of worked-out lists (a day's lists of every career weigh about 1 MB)", JSON.stringify(mem));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
