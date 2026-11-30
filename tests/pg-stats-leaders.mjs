// Stage 29: Stats > Leaders, Each season's leader and All-time leaders. A 2016 league auto-played two seasons and 30
// days into the third. Recounted by other routes: the leaders the archive stored when each season ended (ARCH.season(S).ld,
// worked out by archive.js, not by the pages), the league's own season lines, each player's season rows (p.h) and real
// career totals (p.c), the index entries of those who left, and the archive's raw player records summed by this test.
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); }, id, q || {}); await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
// The tables on the page: [{ heads, rows: [{ id, name, cells, cls }] }].
const tables = () => ev(() => [...document.querySelectorAll("main .tb")].map((t) => ({ heads: [...t.querySelectorAll("th")].map((h) => h.innerText.trim().toUpperCase()), foot: (t.querySelector(".tb-n") || {}).innerText || "", none: (t.querySelector(".tb-none") || {}).innerText || "", rows: [...t.querySelectorAll("table tr")].slice(1).map((r) => ({ id: +(r.dataset.id || (r.querySelector('.nm .lk[data-a="player"]') || { dataset: {} }).dataset.id), k: r.dataset.k, name: (r.querySelector(".nm") || r.children[0]).innerText.replace(/^\d+\.\s*/, "").trim(), cells: [...r.children].map((c) => c.innerText.trim()), cls: r.className })) })));
const last = (r) => r.cells[r.cells.length - 1];

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(30, true); H.UI.sheet = null; H.save(true); });
await settle(page);

// ---------- Leaders, a past season, against the leaders the archive stored ----------
const ld = await ev(async () => { const s = await window.HG.ARCH.load("ar-s", 2017); return s.ld; });
const want = (code, f) => ld.filter((r) => r[0] === code).map(f);
await go("stats/leaders", { s: 2017 });
let T = await tables();
const ppg = T[0].rows.map((r) => last(r)), ppgWant = want(2, (r) => (r[4] / r[3]).toFixed(1));
check(T.length === 2 && T[0].rows.length === 10 && JSON.stringify(ppg) === JSON.stringify(ppgWant), "2016-17 points a game: the top ten, as the archive stored them when the season ended", JSON.stringify({ ppg, ppgWant }));
check(T[1].rows.length === 13 && /Points/.test(T[1].rows[0].cells[0]) && /sp-on/.test(T[1].rows[0].cls) && last(T[1].rows[0]) === ppg[0], "under it one row per stat, the chosen one marked, each with its leader", JSON.stringify(T[1].rows.map((r) => r.cells[0])));
await pickSet(page, "v", "tot"); T = await tables();
check(JSON.stringify(T[0].rows.map((r) => last(r).replace(/,/g, ""))) === JSON.stringify(want(202, (r) => String(r[4]))), "totals: the season's most points, as stored", JSON.stringify(T[0].rows.map(last).slice(0, 3)));
await pickSet(page, "k", "fgp"); T = await tables();
const fg = T[0].rows.map((r) => last(r)), fgWant = want(100, (r) => (100 * r[3] / r[4]).toFixed(1));
check(JSON.stringify(fg) === JSON.stringify(fgWant) && T[0].rows.every((r) => /^\d+–\d+$/.test(r.cells[2])), "FG%: the stored top ten with the 300-made minimum, made and tried shown", JSON.stringify({ fg, fgWant }));
await pickSet(page, "ph", "p"); await pickSet(page, "k", "pts"); T = await tables();
check(JSON.stringify(T[0].rows.slice(0, 5).map((r) => last(r).replace(/,/g, ""))) === JSON.stringify(want(302, (r) => String(r[4]))), "the playoffs: most points, as stored (its five best)", JSON.stringify(T[0].rows.slice(0, 5).map(last)));
// A tap on a stat's row shows its top ten; the link opens the whole table sorted by it.
await go("stats/leaders", { s: 2017 });
await ev(() => document.querySelector('main tr[data-a="spld"][data-k="ast"] td').click()); await settle(page); T = await tables();
const astWant = want(4, (r) => (r[4] / r[3]).toFixed(1));
check((await ev(() => location.hash)) === "#/stats/leaders?s=2017&k=ast" && JSON.stringify(T[0].rows.map(last)) === JSON.stringify(astWant), "a tap on Assists shows the assists top ten (and the address says so)", await ev(() => location.hash));
await ev(() => document.querySelector('main .sp-more .lk[data-p="stats/players"]').click()); await settle(page); await sleep(450);
const full = await ev(() => ({ hash: location.hash, head: [...document.querySelectorAll("main th")].map((h) => h.innerText).join(" "), first: (document.querySelector("main .tb tr + tr .nm") || {}).innerText || "" }));
check(/^#\/stats\/players\?s=2017/.test(full.hash) && /AST ▼/i.test(full.head), "Every player, sorted by assists: the whole table of that season, sorted by assists", JSON.stringify(full));
// The season under way: rebounds a game among players with 60% of the games so far.
await go("stats/leaders", { k: "reb" }); T = await tables();
const rebWant = await ev(() => { const G = window.HG.G, ng = Math.max(...G.teams.map((t) => t.w + t.l)); return G.players.filter((p) => p.s && p.s[0] >= .6 * ng && p.tid >= -1).map((p) => p.s[3] / p.s[0]).sort((a, b) => b - a).slice(0, 10).map((v) => v.toFixed(1)); });
check(JSON.stringify(T[0].rows.map(last)) === JSON.stringify(rebWant), "this season: rebounds a game, counted from the league's own lines", JSON.stringify({ got: T[0].rows.map(last), rebWant }));
const len = await ev(() => document.documentElement.scrollHeight / 844);
check(len < 2.6, "the whole Leaders page is under two and a half screens (twenty lists of ten would be about six)", len.toFixed(2));

// ---------- Each season's leader ----------
await go("stats/byyear"); T = await tables();
const by = await ev(async () => { const H = window.HG, out = {}, cum = new Map();
	for (const S of [2016, 2017]) { const s = await H.ARCH.load("ar-s", S), p = await H.ARCH.load("ar-p", S), top = s.ld.find((r) => r[0] === 2); for (const r of p.R) cum.set(r[0], (cum.get(r[0]) || 0) + r[5]); let b = null; for (const [id, v] of cum) if (!b || v > b[1]) b = [id, v]; out[S] = { lead: (top[4] / top[3]).toFixed(1), leadId: top[1], car: b }; }
	return out; });
const row = (S) => T[0].rows.find((r) => r.cells[0].startsWith(S));
check(T[0].rows.length === 3 && /so far/.test(T[0].rows[0].cells[0]) && row("2016–17") && row("2016–17").cells[2] === by[2017].lead && row("2015–16").cells[2] === by[2016].lead, "one row per season, newest first (this one so far): each season's leader in points a game, as stored", JSON.stringify(T[0].rows.map((r) => r.cells.slice(0, 3))));
await pickSet(page, "v", "tot"); T = await tables();
const carCell = (S) => { const r = row(S); return r ? r.cells[3] : ""; };
check(carCell("2015–16").includes(by[2016].car[1].toLocaleString()) && carCell("2016–17").includes(by[2017].car[1].toLocaleString()), "totals: the career leader in this league when each season ended, from the raw records summed here", JSON.stringify({ got: [carCell("2015–16"), carCell("2016–17")], want: [by[2016].car, by[2017].car] }));
const leads = await ev(async () => { const H = window.HG, G = H.G, ix = await H.ARCH.indexLoad(); let a = null, b = null;
	for (const p of G.players) { const v = (p.h || []).reduce((s, x) => s + x[5], 0) + Math.round(p.s[2]); if (!a || v > a[1]) a = [p.n, v]; }
	b = a.slice(); for (const e of ix.values()) if (!e.on && e.t && e.t[3] > b[1]) b = [e.n, e.t[3]]; return { now: a, ever: b, text: document.querySelector("main .sp-lead").innerText }; });
check(leads.text.includes(leads.now[0]) && leads.text.includes(leads.now[1].toLocaleString()) && leads.text.includes(leads.ever[0]), "above the table: who leads among players in the league now and who leads all time, counted from season rows and the index", JSON.stringify(leads));

// ---------- All-time leaders ----------
await go("stats/alltime"); await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); s.value = "25"; s.dispatchEvent(new Event("change", { bubbles: true })); }); T = await tables();
const at = await ev(async () => { const H = window.HG, G = H.G, ix = await H.ARCH.indexLoad(), all = [], whole = [];
	for (const p of G.players) { const v = (p.h || []).reduce((s, x) => s + x[5], 0) + Math.round(p.s[2]); if (v > 0) all.push(v); whole.push(p.c[1] + Math.round(p.s[2])); }
	for (const e of ix.values()) if (!e.on) { if (e.t && e.t[3] > 0) all.push(e.t[3]); if (e.c && e.c[0] > 0) whole.push(e.c[1]); }
	return { all: all.sort((a, b) => b - a).slice(0, 25), whole: whole.sort((a, b) => b - a).slice(0, 10) }; });
check(JSON.stringify(T[0].rows.map((r) => +last(r).replace(/,/g, ""))) === JSON.stringify(at.all) && /In this league only/.test(await ev(() => document.querySelector("main .sp-scope").innerText)), "all-time points in this league: the 25 best, counted from season rows and the index, and the page says what it counts", JSON.stringify({ got: T[0].rows.slice(0, 3).map(last), want: at.all.slice(0, 3) }));
await pickSet(page, "c", "all"); T = await tables();
check(JSON.stringify(T[0].rows.slice(0, 10).map((r) => +last(r).replace(/,/g, ""))) === JSON.stringify(at.whole) && /real seasons before this league are counted too/.test(await ev(() => document.querySelector("main .sp-scope").innerText)), "whole careers: real seasons before the league counted too (the old career points list), and the page says so", JSON.stringify({ got: T[0].rows.slice(0, 3).map(last), want: at.whole.slice(0, 3) }));
const nowMark = T[0].rows.filter((r) => /Now /.test(r.cells[0])).length, hofTint = T[0].rows.filter((r) => /\bhof\b/.test(r.cls)).length;
check(nowMark >= 1 && hofTint >= 1, "players still in the league are marked Now, Hall of Fame rows tinted", JSON.stringify({ nowMark, hofTint }));
await pickSet(page, "t", "hof"); T = await tables();
const hofOk = await ev(async (ids) => { const ix = await window.HG.ARCH.indexLoad(); return ids.every((id) => ix.get(id) && ix.get(id).hof); }, T[0].rows.map((r) => r.id));
check(T[0].rows.length >= 1 && hofOk, "Hall of Fame: only players in it", T[0].foot);
// The whole-career choice is offered only where it is true: regular season, the whole league.
await pickSet(page, "t", "all"); await pickSet(page, "ph", "p");
check(!(await ev(() => !!document.querySelector('main select[data-k="c"]'))), "in the playoffs there is no whole-career choice (real playoff totals are not kept)");
await pickSet(page, "ph", "r");
// A franchise: its players' totals with it, from the raw records.
const mineT = await ev(() => window.HG.G.userTid);
await go("stats/alltime", { t: mineT }); T = await tables();
const fr = await ev(async (tid) => { const H = window.HG, m = new Map(); for (const S of [2016, 2017]) for (const r of (await H.ARCH.load("ar-p", S)).R) if (r[1] === tid) m.set(r[0], (m.get(r[0]) || 0) + r[5]); for (const r of H.ARCH.players(H.G.season).R) if (r[1] === tid) m.set(r[0], (m.get(r[0]) || 0) + r[5]); return [...m.values()].sort((a, b) => b - a).slice(0, 10); }, mineT);
check(JSON.stringify(T[0].rows.slice(0, 10).map((r) => +last(r).replace(/,/g, ""))) === JSON.stringify(fr), "one franchise: its ten best scorers with it, from the raw records summed here", JSON.stringify({ got: T[0].rows.map(last), fr }));
// Minimums: per game needs 300 games, which nobody has after two and a half seasons.
await go("stats/alltime", { k: "pts-g" }); T = await tables();
check(T[0].rows.length === 0 && /Nobody has reached the minimum yet/.test(T[0].none) && /Per game lists need 300 games/.test(await ev(() => document.querySelector("main .sp-scope").innerText)), "points a game: nobody has 300 games yet, and the page says so plainly", T[0].none);

// Career percentages count shots tried: 3P% needs 750 threes taken (scaled to the season's length), and says so.
await go("stats/alltime", { k: "tpp" }); T = await tables();
const tpp = await ev(() => ({ scope: document.querySelector("main .sp-scope").innerText, tried: [...document.querySelectorAll("main .tb table tr + tr")].map((r) => +(r.children[2].innerText.split("–")[1] || "0").replace(/,/g, "")) }));
check(/3P% needs 750 threes taken/.test(tpp.scope) && tpp.tried.every((n) => n >= 750), "career 3P%: a minimum of threes taken, stated in words, and every row has it", JSON.stringify(tpp));
console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
