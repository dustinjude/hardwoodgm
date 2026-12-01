// Stage 31: Award history, Draft history, Transactions, News, Head-to-head and League money. A 2016 league
// auto-played three seasons and 30 days into the fourth, with a trade forced on day 10. Every number is recounted
// another way: G.history (names), the raw records of the archive read here (ar-p, ar-d, ar-t, ar-q, ar-s and the kept
// news), the players' own season rows (p.h), the team's results pop-up and its series table (head-to-head), payroll().
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…|being worked out/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); window.scrollTo(0, 0); }, id, q || {}); await ready(); await allRows(); };
const allRows = async () => { await ev(() => { for (const s of document.querySelectorAll('main select[data-a="tbper"]')) if (s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(50); };
const table = () => ev(() => { const t = document.querySelector("main .tb"); return t ? { heads: [...t.querySelectorAll("th")].map((x) => x.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()), rows: [...t.querySelectorAll("table tr")].slice(1).map((r) => ({ cells: [...r.children].map((c) => c.innerText.replace(/\s+/g, " ").trim()), html: r.innerHTML, a: r.dataset.a, id: +r.dataset.id, tid: +r.dataset.tid, o: r.dataset.o, cls: r.className })) } : { heads: [], rows: [] }; });

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(async () => {
	localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open();
	H.autoSeason(); H.playDays(10, true);
	// a trade between two computer teams: two players one way, one the other
	const G = H.G, a = G.teams[3].tid, b = G.teams[7].tid, pa = G.players.filter((p) => p.tid === a).sort((x, y) => y.ovr - x.ovr), pb = G.players.filter((p) => p.tid === b).sort((x, y) => y.ovr - x.ovr);
	window.__trade = { a, b, toB: [pa[4].id, pa[5].id], toA: [pb[4].id] };
	for (const id of window.__trade.toB) G.players.find((p) => p.id === id).tid = b; for (const id of window.__trade.toA) G.players.find((p) => p.id === id).tid = a;
	H.emit("trade", { a, b, toA: window.__trade.toA, toB: window.__trade.toB, picksToA: [], picksToB: [] });
	H.autoSeason(); H.autoSeason(); H.playDays(30, true); H.UI.sheet = null; H.save(true);
});
await settle(page);
const S0 = await ev(() => window.HG.G.season);

// ---------- Award history ----------
const aw = await ev(async () => { const H = window.HG, G = H.G, out = { mvp: [], lines: {} };
	for (const h of G.history) { out.mvp.push([h.s, h.mvp]); const p = await H.ARCH.load("ar-p", h.s), mv = (await H.ARCH.load("ar-s", h.s)).aw.find((x) => x[0] === 1), t = [0, 0, 0, 0]; for (const r of p.R) if (r[0] === mv[1]) { t[0] += r[3]; t[1] += r[5]; t[2] += r[6]; t[3] += r[7]; } out.lines[h.s] = [(t[1] / t[0]).toFixed(1), (t[2] / t[0]).toFixed(1), (t[3] / t[0]).toFixed(1)]; }
	// MVPs and All-League first teams by name, from G.history
	const cnt = {}; for (const h of G.history) { cnt[h.mvp] = cnt[h.mvp] || { mvp: 0, a1: 0 }; cnt[h.mvp].mvp++; for (const n of h.all || []) { cnt[n] = cnt[n] || { mvp: 0, a1: 0 }; cnt[n].a1++; } }
	out.cnt = cnt; out.all = G.history.map((h) => [h.s, h.all]); return out; });
await go("league/awardlist", { v: "award", k: 1 });
let t = await table();
let bad = aw.mvp.filter(([s, n]) => { const r = t.rows.find((x) => x.cells[0].startsWith(`${s - 1}–`)); return !r || r.cells[1] !== n || r.cells[3] !== aw.lines[s][0] || r.cells[4] !== aw.lines[s][1] || r.cells[5] !== aw.lines[s][2]; });
check(t.rows.length === 3 && !bad.length, "MVP, one row a season: the winner (G.history) and his points, rebounds and assists a game (summed here from the raw season rows)", JSON.stringify({ bad, rows: t.rows.map((r) => r.cells), lines: aw.lines }));
await go("league/awardlist", { v: "player" }); t = await table();
const ci = (h) => t.heads.indexOf(h);
bad = Object.entries(aw.cnt).filter(([n, c]) => { const r = t.rows.find((x) => x.cells[0].split(" ").slice(0, -3).join(" ") === n || x.cells[0].startsWith(n + " ")); if (!r) return true; const v = (h) => (r.cells[ci(h)] === "–" ? 0 : +r.cells[ci(h)]); return v("MVP") !== c.mvp || v("1ST") !== c.a1; });
check(t.rows.length > 20 && !bad.length && t.rows.every((r) => r.a === "player"), "by player: every MVP and All-League first team counted per player (G.history's names), each row opens the player", JSON.stringify(bad.slice(0, 3)));
await go("league/awardlist", { v: "teams", k: 7 }); t = await table();
bad = aw.all.filter(([s, all]) => { const r = t.rows.find((x) => x.cells[0].startsWith(`${s - 1}–`)); return !r || all.some((n, i) => !r.cells[1 + i].startsWith(n)); });
check(!bad.length, "All-League first team by season: the five in the order of the vote", JSON.stringify(bad));

// ---------- Draft history ----------
const dr = await ev(async () => { const H = window.HG, G = H.G, d = await H.ARCH.load("ar-d", 2017), out = [];
	for (const k of d.picks) { const p = G.players.find((x) => x.id === k[3]); let gp = 0, pts = 0; if (p) { for (const h of p.h || []) { gp += h[3]; pts += h[5]; } gp += p.s[0]; pts += p.s[2]; } out.push({ n: k[0], tid: k[1], id: k[3], name: k[7], ovr: k[4], pot: k[5], gp, ppg: gp ? (pts / gp).toFixed(1) : "–", on: !!p }); }
	return { picks: out, lot: d.lot, user: (G.history.find((h) => h.s === 2017) || {}).ut }; });
await go("league/drafts", { s: 2017 }); t = await table();
const di = (h) => t.heads.indexOf(h);
bad = dr.picks.filter((k) => { const r = t.rows.find((x) => x.id === k.id); return !r || !r.cells[0].startsWith(k.name) || !r.cells[0].includes("No. " + k.n) || +r.cells[di("OVR")] !== k.ovr || +r.cells[di("POT")] !== k.pot || (k.on && k.gp && (+r.cells[di("GP")] !== k.gp || r.cells[di("PTS")] !== k.ppg)); });
check(t.rows.length === dr.picks.length && t.rows.length >= 58 && !bad.length, "the 2017 draft: every pick, his ratings then, and his games and points a game in this league since (his own season rows)", JSON.stringify({ n: t.rows.length, bad: bad.slice(0, 2) }));
check(t.rows.filter((r) => /\bme\b/.test(r.cls)).length === dr.picks.filter((k) => k.tid === dr.user).length && t.rows.filter((r) => /lp-best/.test(r.cls)).length === 1, "your picks tinted, the best of the class marked once");
await pickSet(page, "v", "lot"); await ready(); t = await table();
bad = dr.lot.filter((l) => { const r = t.rows.find((x) => x.tid === l[0]); return !r || +r.cells[0] !== l[2] + 1 || r.cells[di("BEFORE")] === undefined; });
check(t.rows.length === dr.lot.length && t.rows.length >= 10 && !bad.length, "the lottery: every team that missed the playoffs, the pick it won and its place before the draw", JSON.stringify({ n: t.rows.length, bad: bad.slice(0, 2) }));

// ---------- Transactions ----------
const tx = await ev(async () => { const H = window.HG, m = await H.ARCH.load("ar-t", 2017), grp = new Set(m.tx.filter((r) => r[2] === 5 || r[2] === 11).map((r) => r[8] || r[0])); return { trades: grp.size, signed: m.tx.filter((r) => r[2] === 2).length, ret: m.tx.filter((r) => r[2] === 7).length, all: m.tx.length, inj: m.inj.length, names: window.__trade.toB.concat(window.__trade.toA).map((id) => H.ARCH.name(id)), a: H.G.teams[window.__trade.a].ab, b: H.G.teams[window.__trade.b].ab }; });
await go("league/moves", { s: 2017, k: "trade" }); t = await table();
const mine = t.rows.find((r) => tx.names.every((n) => r.cells[0].includes(n)));
check(t.rows.length === tx.trades && mine && mine.cells[0].includes(`${tx.a} get`) && mine.cells[0].includes(`${tx.b} get`) && (mine.html.match(/data-a="player"/g) || []).length >= 3, "trades: one row each (the raw moves grouped), both sides named, every name and team a link", JSON.stringify({ n: t.rows.length, want: tx.trades, mine: mine && mine.cells[0] }));
await pickSet(page, "k", "sign"); await ready(); await allRows(); t = await table();
check(t.rows.length === tx.signed && t.rows.every((r) => /Signed with/.test(r.cells[0])), "signings: as many as the raw moves have", `${t.rows.length} / ${tx.signed}`);
await pickSet(page, "k", "ret"); await ready(); await allRows(); t = await table();
check(t.rows.length === tx.ret, "retirements: as many as the raw moves have", `${t.rows.length} / ${tx.ret}`);
await pickSet(page, "k", "inj"); await ready(); await allRows(); t = await table();
check(t.rows.length === tx.inj, "injuries: as many as the raw list", `${t.rows.length} / ${tx.inj}`);
await pickSet(page, "t", await ev(() => window.__trade.a)); await pickSet(page, "k", "trade"); await ready(); t = await table();
check(t.rows.some((r) => tx.names.every((n) => r.cells[0].includes(n))), "one team's moves: its trade is there");

// ---------- News ----------
const nw = await ev(async () => { const x = await window.HG.KEEP.get("season", 2017); return { n: x.news.length, trades: x.news.filter((l) => /^Trade|offer for/.test(l)).length, first: x.news[x.news.length - 1] }; });
await go("league/news", { s: 2017 }); t = await table();
check(t.rows.length === nw.n && t.rows[0].cells[0] === nw.first.replace(/\s+/g, " ").trim(), "a past season's news: every kept line, newest first", JSON.stringify({ n: t.rows.length, want: nw.n, first: t.rows[0] && t.rows[0].cells[0], wantFirst: nw.first }));
await ev(() => document.querySelector('main [data-a="lpnews"][data-k="trade"]').click()); await ready(); await allRows(); t = await table();
check(t.rows.length === nw.trades && /k=trade/.test(await ev(() => location.hash)), "the Trades chip: as many lines as Home's rule finds, kept in the address", `${t.rows.length} / ${nw.trades}`);
await ev(() => document.querySelector('main [data-a="lpnews"][data-k="inj"]').click()); await ready(); await allRows(); t = await table();
check(t.rows.length === tx.inj, "the Injuries chip: the season's injuries, from its moves", `${t.rows.length} / ${tx.inj}`);

// ---------- Head-to-head, against the team's results pop-up and its series table ----------
await go("league/h2h"); t = await table();
const me = await ev(() => window.HG.G.userTid);
await ev((tid) => { const H = window.HG; H.UI.sheet = { k: "tlog", tid }; H.render(); }, me); await settle(page);
const tlog = await ev(() => { const s = document.querySelector(".sheet"), tabs = [...s.querySelectorAll("table")]; const h = tabs[0], out = {}; for (const r of [...h.querySelectorAll("tr")].slice(1)) out[+r.dataset.tid] = { now: r.children[1].innerText.trim(), all: r.children[2].innerText.trim() }; const ser = {}; if (tabs[1]) for (const r of [...tabs[1].querySelectorAll("tr")].slice(1)) ser[+r.dataset.tid] = r.children[1].innerText.trim(); return { out, ser }; });
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });
const oi = (h) => t.heads.indexOf(h);
const z = (v) => (v === "–" ? "0–0" : v);
bad = t.rows.filter((r) => { const o = +r.o, x = tlog.out[o]; return !x || z(r.cells[oi("REGULAR")]) !== x.all || z(r.cells[oi("SERIES")]) !== (tlog.ser[o] || "0–0"); });
check(t.rows.length === 29 && !bad.length, "all seasons: every opponent's regular-season record and series equal the team's results pop-up and its series table", JSON.stringify(bad.slice(0, 2).map((r) => [r.cells, tlog.out[+r.o], tlog.ser[+r.o]])));
await go("league/h2h", { s: S0 }); t = await table();
bad = t.rows.filter((r) => z(r.cells[oi("REGULAR")]) !== tlog.out[+r.o].now);
check(!bad.length, "this season: every opponent's record equals the results pop-up's This season", JSON.stringify(bad.slice(0, 2).map((r) => r.cells)));
// one season against one opponent: the games themselves, counted from the raw results
const pair = await ev(async (me) => { const H = window.HG, g = await H.ARCH.load("ar-g", 2017), out = {}; for (let k = 0; k < g.g.length; k += 6) { const [d, h, a, hs, as] = g.g.slice(k, k + 5); if (d >= 999 || (h !== me && a !== me)) continue; const o = h === me ? a : h, w = (h === me ? hs > as : as > hs) ? 1 : 0; out[o] = out[o] || [0, 0]; out[o][w ? 0 : 1]++; } return out; }, me);
const o1 = +Object.keys(pair)[0];
await go("league/h2h", { s: 2017, o: o1 });
const pg = await ev(() => ({ n: document.querySelectorAll("main .list > div").length, text: document.querySelector("main").innerText }));
check(pg.n >= pair[o1][0] + pair[o1][1] && pg.text.includes(`Regular season ${pair[o1][0]}–${pair[o1][1]}`), "one season against one team: its games and its record (the raw results)", JSON.stringify({ n: pg.n, want: pair[o1] }));
await go("league/h2h", { o: o1 }); t = await table();
const r17 = t.rows.find((r) => r.cells[0] === "2016–17");
check(r17 && r17.cells[1] === `${pair[o1][0]}–${pair[o1][1]}`, "all seasons against one team: each season's record", JSON.stringify(r17 && r17.cells));

// ---------- League money ----------
await go("league/money"); t = await table();
// (counted here: the salaries of every player on the team, and what the cap counts against it beyond them: money still
// owed to players it released, as the cap's own count of this season, committed(), has it)
const pay = await ev(() => { const H = window.HG, G = H.G, y = H.capYear(); return Object.fromEntries(G.teams.map((t) => { const ps = G.players.filter((p) => p.tid === t.tid), sal = ps.reduce((a, p) => a + p.sal, 0), dead = H.committed(y, t.tid) - ps.filter((p) => (p.exp || 0) >= y).reduce((a, p) => a + p.sal, 0); return [t.ab, "$" + Math.round((sal + dead) * 10) / 10 + "M"]; })); });
bad = t.rows.filter((r) => r.cells[1] !== pay[r.cells[0].split(" ").pop()]);
check(t.rows.length === 30 && !bad.length, "this season: every team's payroll (its players' salaries and money owed to players it released)", JSON.stringify(bad.slice(0, 2).map((r) => r.cells)));
const past = await ev(async () => { const q = await window.HG.ARCH.load("ar-q", 2017), m = {}; for (const r of q.P) if (r[1] >= 0) m[r[1]] = (m[r[1]] || 0) + r[5] / 10; return Object.fromEntries(Object.entries(m).map(([k, v]) => [window.HG.ARCH.ab(2017, +k), "$" + Math.round(v * 10) / 10 + "M"])); });
await go("league/money", { s: 2017 }); t = await table();
bad = t.rows.filter((r) => r.cells[1] !== past[r.cells[0].split(" ").pop()]);
check(t.rows.length === 30 && !bad.length && /Your team that season/.test(await ev(() => document.querySelector("main").innerText)), "2016-17: payrolls at the season's end (the raw salaries summed here), and your own money that season", JSON.stringify(bad.slice(0, 2).map((r) => r.cells)));
check(!/revenue|attendance|profit/i.test(await ev(() => [...document.querySelectorAll("main .tb th")].map((h) => h.innerText).join(" "))), "no revenue, crowd or profit column for computer teams (the game keeps none)");

// the pages are in the menu and found by typing; nothing wider than the screen
const rows = await ev(() => { const H = window.HG; return ["awardlist", "drafts", "moves", "news", "h2h", "leaguemoney", "seasons", "teams"].map((id) => [id, !!H.NAV.find((r) => r.id === id)]); });
check(rows.every((r) => r[1]), "every page has a menu row", JSON.stringify(rows));
for (const w of [390, 320]) {
	await page.setViewport({ width: w, height: 760, isMobile: true, hasTouch: true }); const wide = [];
	for (const [id, q] of [["league/awardlist", { v: "player" }], ["league/drafts", {}], ["league/moves", {}], ["league/news", {}], ["league/h2h", {}], ["league/money", {}]]) { await go(id, q); if (await ev(() => document.documentElement.scrollWidth > window.innerWidth + 1)) wide.push(id); }
	check(!wide.length, `nothing wider than the screen at ${w} px`, wide.join());
}

console.log(fails.length ? `${fails.length} FAILED: ${fails.join(" | ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, ...fails] : errors));
await browser.close();
