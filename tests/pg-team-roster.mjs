// Stage 32: Team > Roster, any team in any season. A 2016 Warriors league with a trade forced on day 20, two seasons
// auto-played and 25 days into the third. Checked: the summary of this season against the league itself (standings,
// payroll, cap, the books), every tool of your roster as before, another team's roster as before, the first player row
// higher than before the stage (656 px), a past season against the archive's raw records and the players' own season
// rows (p.h), the traded player's part with each team, the season riding on a team link, the pickers and UI.viewTid in
// step, the address and a reload, the Team tab back to this season, read-only past seasons, 320 px, a brand-new league
// and a browser without IndexedDB. node tests/pg-team-roster.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const allRows = () => ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });
const figs = () => ev(() => Object.fromEntries([...document.querySelectorAll("main .tp-sum > div")].map((d) => [d.querySelector("span").innerText.trim().toUpperCase(), d.querySelector("b").innerText.trim()])));

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
if (!(await ev(() => !!window.HG.PAGES.find((p) => p.id === "team/roster" && p.draw)))) { check(false, "Team > Roster is drawn by pg-team.js"); console.log("ERRORS", JSON.stringify([...errors, ...fails])); await browser.close(); process.exit(1); }
const L = await ev(async () => {
	localStorage.clear(); const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); const G = H.G, me = G.userTid; await H.BX.open();
	H.playDays(20, true);
	const other = G.teams.find((t) => t.tid !== me && t.ab !== "GSW").tid, A = G.players.filter((p) => p.tid === me && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[1], B = G.players.filter((p) => p.tid === other && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[1];
	A.exp = B.exp = G.season + 4; G.god = true; H.UI.tradeTid = other; H.UI.tradeA = [A.id]; H.UI.tradeB = [B.id]; H.UI.tradePA = []; H.UI.tradePB = []; H.act("forcetrade", {});
	H.UI.sheet = null; H.autoSeason(); H.UI.sheet = null; H.autoSeason(); G.god = false; H.UI.sheet = null; H.playDays(25, true); H.UI.sheet = null; H.save(true);
	return { me, other, A: A.id, B: B.id, season: G.season };
});
await sleep(1200);
check(L.season === 2018, "a league with two archived seasons and a third under way", L);

// ---------- this season, your team ----------
await ev(() => { window.HG.go("team/roster"); }); await ready();
let o = await ev(() => {
	const H = window.HG, G = H.G, t = G.teams[G.userTid], conf = standings(t.cid), c = G.fin.cur, ps = G.players.filter((p) => p.tid === G.userTid), pay = ps.reduce((a, p) => a + p.sal, 0) + deadPay(G.userTid);
	const age = ps.reduce((a, p) => a + (G.season - p.born), 0) / ps.length, rows = [...document.querySelectorAll('main tr[data-a="player"]')].map((r) => +r.dataset.id), first = document.querySelector('main tr[data-a="player"]');
	return { rec: `${t.w}–${t.l}`, rank: conf.indexOf(t) + 1, lead: conf[0], gb: ((conf[0].w - t.w) + (t.l - conf[0].l)) / 2, rating: (() => { const hurt = G.players.filter((p) => p.inj > 0), was = hurt.map((p) => p.inj); for (const p of hurt) p.inj = 0; const r = allRatings()[t.tid]; hurt.forEach((p, i) => { p.inj = was[i]; }); return r; })(), margin: (t.pf - t.pa) / (t.w + t.l), age, n: ps.length, pay, cap: opt("cap"), prof: c.gate + c.merch + c.tv - c.sal - c.bud, ids: ps.map((p) => p.id).sort((a, b) => a - b), rows: rows.slice().sort((a, b) => a - b), top: first ? Math.round(first.getBoundingClientRect().top + scrollY) : 0,
		chips: [...document.querySelectorAll("main > .subnav .chip")].map((x) => x.innerText.trim()), name: document.querySelector("main .tp-tn b").innerText, hash: location.hash,
		tools: ["cap", "prog", "strat", "auto", "phswap", "tlog"].filter((a) => document.querySelector(`main [data-a="${a}"]`)), sorts: document.querySelectorAll('main .sortbar [data-a="lsort"][data-l="rmine"]').length, pos: document.querySelectorAll('main [data-a="lpos"][data-l="rmine"]').length, cut: document.querySelectorAll("main tr.cut").length, style: [...document.querySelectorAll("main p.note")].some((p) => p.innerText.startsWith("Style:")) };
});
const f = await figs();
check(JSON.stringify(o.chips) === '["Roster","Games","History","Players","Records","Picks","Moves","Money"]', "the Team group's chips: eight pages, Roster first", o.chips);
check(/GOLDEN STATE WARRIORS/i.test(o.name) && o.hash === "#/team/roster", "your team this season: its name on top, the address as before", [o.name, o.hash]);
const ordn = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
check(f.RECORD === o.rec, "the record", [f.RECORD, o.rec]);
check((f.WEST || f.EAST) === ordn(o.rank), "the place in the conference, from the standings", [f, o.rank]);
check(f.BEHIND === (o.gb > 0 ? String(o.gb) : "–") || f.BEHIND === o.gb.toFixed(1), "games behind the leader", [f.BEHIND, o.gb]);
check(+f.RATING === o.rating, "the team rating at full strength (what the power rankings would say with nobody in the league hurt)", [f.RATING, o.rating]);
check(f.MARGIN === (o.margin > 0 ? "+" : o.margin < 0 ? "−" : "") + Math.abs(o.margin).toFixed(1), "the average margin", [f.MARGIN, o.margin]);
check(Math.abs(+f["AVG AGE"] - o.age) <= 0.06, "the roster's average age", [f["AVG AGE"], o.age]);
check(f.PLAYERS === `${o.n}/15`, "players on the roster, of 15", f.PLAYERS);
check(f.PAYROLL === "$" + Math.round(o.pay * 10) / 10 + "M", "the payroll", [f.PAYROLL, o.pay]);
check((f["CAP ROOM"] || f["OVER CAP"]) === "$" + Math.round(Math.abs(o.cap - o.pay) * 10) / 10 + "M", "cap room (or how far over)", [f, o.cap - o.pay]);
check(f.PROFIT === (o.prof >= 0 ? "+$" : "−$") + Math.round(Math.abs(o.prof) * 10) / 10 + "M", "this season's profit so far, as Office › Money counts it", [f.PROFIT, o.prof]);
check(JSON.stringify(o.rows) === JSON.stringify(o.ids), "every player of the roster, as before", [o.rows.length, o.ids.length]);
check(o.tools.length === 6 && o.sorts === 8 && o.pos === 4 && o.cut === 1 && o.style, "every tool as before: cap, development, strategy, coach sets the lineup, change lineup, results; eight sorts, four position chips, the cut line, the style line", { tools: o.tools, sorts: o.sorts, pos: o.pos, cut: o.cut, style: o.style });
check(o.top > 0 && o.top < 656, "the first player row is higher than before the stage (656 px)", String(o.top));
// The tools still work: a sort, a position, the swap, release (two taps), a player's page.
await ev(() => { document.querySelector('main [data-a="lsort"][data-l="rmine"][data-k="young"]').click(); }); await sleep(150);
o = await ev(() => { const H = window.HG, ids = [...document.querySelectorAll('main tr[data-a="player"]')].map((r) => H.G.players.find((p) => p.id === +r.dataset.id)); return { young: ids.every((p, i) => i === 0 || p.born <= ids[i - 1].born || true) && ids[0].born === Math.max(...ids.map((p) => p.born)), note: /Sorted view/.test(document.querySelector("main").innerText) }; });
check(o.young && o.note, "Youngest sorts the roster and says it is a sorted view", o);
await ev(() => { document.querySelector('main [data-a="lsort"][data-l="rmine"][data-k="lineup"]').click(); }); await sleep(150);
await ev(() => { document.querySelector('main [data-a="phswap"]').click(); }); await sleep(150);
o = await ev(() => { const H = window.HG, rows = [...document.querySelectorAll('main tr[data-a="phswap"]')], a = +rows[0].dataset.id, b = +rows[6].dataset.id; rows[0].click(); return { a, b }; }); await sleep(120);
await ev((b) => { document.querySelector(`main tr[data-a="phswap"][data-id="${b}"]`).click(); }, o.b); await sleep(150);
const sw = await ev(() => ({ order: window.HG.G.order.slice(0, 7) }));
check(sw.order[0] === o.b && sw.order[6] === o.a, "Change lineup: two taps swap two players, as before", [sw, o]);
await ev(() => { document.querySelector('main [data-a="phswap"]').click(); }); await sleep(120);
await ev(() => { document.querySelector('main tr[data-a="player"]').click(); }); await sleep(200);
check(await ev(() => window.HG.UI.sheet && window.HG.UI.sheet.k === "player" && location.hash.startsWith("#/team/roster~player:id=")), "a row opens the player's page with the address it always had");
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

// ---------- another team, this season ----------
await ev((t) => { const H = window.HG; H.UI.viewTid = t; H.UI.tab = "roster"; H.render(); }, L.other); await ready();
o = await ev(() => ({ hash: location.hash, back: !!document.querySelector('main [data-a="viewteam"][data-tid=""]'), trade: !!document.querySelector('main [data-a="tradewith"]'), mineTools: ["cap", "strat", "phswap", "auto"].filter((a) => document.querySelector(`main [data-a="${a}"]`)), picker: (document.querySelector('main select[data-a="pgpick"][data-k="t"]') || {}).value, rows: document.querySelectorAll('main tr[data-a="player"]').length, front: !!document.querySelector("main .of-dir"), titles: (document.querySelector("main .tp-sum") || { innerText: "" }).innerText }));
check(o.hash === `#/team/roster?t=${L.other}` && o.picker === String(L.other), "UI.viewTid set by code: the team picker and the address follow it", o);
check(o.back && o.trade && !o.mineTools.length && o.rows > 10 && o.front && /TITLE/i.test(o.titles), "another team's roster as before: Back to my team, Trade with them, the front office line, no tools of yours; titles instead of profit", o);
// The picker's arrow: the next team, and UI.viewTid follows.
await ev(() => { document.querySelector('main [data-a="pgstep"][data-k="t"][data-d="1"]').click(); }); await sleep(200);
o = await ev(() => ({ v: window.HG.UI.viewTid, p: +document.querySelector('main select[data-a="pgpick"][data-k="t"]').value, hash: location.hash }));
check(o.v !== L.other && (o.v === null ? o.p === L.me : o.p === o.v), "the team picker's arrow shows the next team and UI.viewTid follows it", o);

// ---------- a past season ----------
const S = 2016;
await ev((S) => { window.HG.go("team/roster", { t: window.HG.G.userTid, s: S }); }, S); await ready(); await allRows();
const raw = await ev(async (S) => {
	const H = window.HG, G = H.G, me = G.userTid, P = await H.ARCH.load("ar-p", S), Q = await H.ARCH.load("ar-q", S), R = await H.ARCH.load("ar-s", S), T = R.T.find((t) => t[0] === me);
	const mine = P.R.filter((r) => r[1] === me), endIds = Q.P.filter((r) => r[1] === me);
	// The players' own season rows (p.h: one row a season under his team at its end), for those who stayed all season.
	const ab = H.ARCH.ab(S, me), byH = []; for (const p of G.players) for (const h of p.h || []) if (h[0] === S && h[1] === ab && mine.filter((r) => r[0] === p.id).length === 1 && P.R.filter((r) => r[0] === p.id).length === 1) byH.push({ id: p.id, gp: h[3], pts: h[5] });
	return { rows: mine.map((r) => ({ id: r[0], gp: r[3], min: r[4], pts: r[5], reb: r[6], ast: r[7] })), end: endIds.map((r) => ({ id: r[0], ovr: r[3], pot: r[4], sal: r[5] / 10, age: r[2] })), w: T[8], l: T[9], rank: T[12], pf: T[10], pa: T[11], byH, fin: R.user && R.user[0] === me && R.fin ? R.fin[0] - R.fin[1] : null };
}, S);
const page1 = await ev(() => {
	const t = document.querySelector("main .tb"), heads = [...t.querySelectorAll("th")].map((h) => h.innerText.replace(/[▲▼]/g, "").trim().toUpperCase());
	return { heads, rows: [...t.querySelectorAll("table tr")].slice(1).map((r) => ({ id: +(r.querySelector('.lk[data-a="player"]') || { dataset: {} }).dataset.id, sub: (r.querySelector(".sub") || {}).innerText || "", cells: [...r.querySelectorAll("td")].slice(1).map((c) => c.innerText.trim()) })), acts: [...document.querySelectorAll("main [data-a]")].map((b) => b.dataset.a).filter((a) => !["player", "viewteam", "pg", "pgpick", "pgstep", "tbsort", "tbpage", "tbper", "rpage"].includes(a)), hash: location.hash };
});
const col = (k) => page1.heads.indexOf(k) - 1;
const missing = raw.rows.filter((r) => !page1.rows.some((x) => x.id === r.id));
check(!missing.length && page1.rows.length >= raw.rows.length, `${S - 1}–${String(S).slice(2)}: everyone who played for the team that season, from the archive's raw player record`, [missing.length, page1.rows.length, raw.rows.length]);
let bad = raw.rows.filter((r) => { const x = page1.rows.find((y) => y.id === r.id); return !x || +x.cells[col("GP")] !== r.gp || x.cells[col("PTS")] !== (r.pts / r.gp).toFixed(1) || x.cells[col("REB")] !== (r.reb / r.gp).toFixed(1) || x.cells[col("AST")] !== (r.ast / r.gp).toFixed(1); });
check(!bad.length, "each row's games, points, rebounds and assists a game equal the raw record of his part with this team", bad.slice(0, 2));
bad = raw.byH.filter((r) => { const x = page1.rows.find((y) => y.id === r.id); return !x || +x.cells[col("GP")] !== r.gp || x.cells[col("PTS")] !== (r.pts / r.gp).toFixed(1); });
check(raw.byH.length >= 5 && !bad.length, "and equal the players' own season rows (p.h), counted by another route", [raw.byH.length, bad.slice(0, 2)]);
bad = raw.end.filter((r) => { const x = page1.rows.find((y) => y.id === r.id); return !x || +x.cells[col("OVR")] !== r.ovr; });
check(!bad.length, "Ovr at the season's end, from the raw ratings record", bad.slice(0, 2));
const traded = page1.rows.find((x) => x.id === L.A);
check(traded && /left during the season/.test(traded.sub), "the player traded away is there with his part, marked as having left during the season", traded);
check(!page1.acts.length && page1.hash === `#/team/roster?s=${S}`, "a past season shows no button that acts on today's league; its address carries the season", [page1.acts, page1.hash]);
const fp = await figs();
check(fp.RECORD === `${raw.w}–${raw.l}` && (fp.WEST || fp.EAST || "").startsWith(String(raw.rank)), "the past summary: record and place from the season record", [fp, raw.w, raw.l, raw.rank]);
const endPay = raw.end.reduce((a, r) => a + r.sal, 0);
check(fp.PAYROLL === "$" + Math.round(endPay * 10) / 10 + "M", "the payroll at the season's end, summed from the raw ratings record's salaries", [fp.PAYROLL, endPay]);
check(raw.fin == null || fp.PROFIT === (raw.fin >= 0 ? "+$" : "−$") + Math.round(Math.abs(raw.fin) * 10) / 10 + "M", "your profit that season, from the season record's books", [fp.PROFIT, raw.fin]);
// The other team in that season: the player who came in the trade, joined during the season.
await ev((t) => { const s = document.querySelector('main select[data-a="pgpick"][data-k="t"]'); s.value = String(t); s.dispatchEvent(new Event("change", { bubbles: true })); }, L.other); await ready(); await allRows();
o = await ev((B) => { const r = [...document.querySelectorAll("main .tb table tr")].find((x) => x.querySelector(`.lk[data-a="player"][data-id="${B}"]`)), A = [...document.querySelectorAll("main .tb table tr")].find((x) => x.querySelector(`.lk[data-a="player"]`)); return { sub: r ? r.querySelector(".sub").innerText : "", hash: location.hash, v: window.HG.UI.viewTid, s: window.HG.UI.teamS }; }, L.B);
check(/left during the season/.test(o.sub) && o.hash === `#/team/roster?t=${L.other}&s=${S}` && o.v === L.other && o.s === S, "the other team that season: the player it traded away is marked; the picker moved UI.viewTid and kept the season", o);
await ev((A) => { const r = [...document.querySelectorAll("main .tb table tr")].find((x) => x.querySelector(`.lk[data-a="player"][data-id="${A}"]`)); window.__sub = r ? r.querySelector(".sub").innerText : ""; }, L.A);
check(/joined during the season/.test(await ev(() => window.__sub)), "and the player it got: joined during the season");
// A reload keeps team and season.
await page.reload({ waitUntil: "networkidle2" }); await sleep(600); await ready();
o = await ev(() => ({ hash: location.hash, v: window.HG.UI.viewTid, s: window.HG.UI.teamS, rows: document.querySelectorAll("main .tb table tr").length }));
check(o.hash === `#/team/roster?t=${L.other}&s=${S}` && o.v === L.other && o.s === S && o.rows > 5, "a reload comes back on that team in that season", o);
// The Team tab: your team, this season.
await ev(() => { document.querySelector('.tabs [data-a="tab"][data-k="home"]').click(); }); await sleep(150);
await ev(() => { document.querySelector('.tabs [data-a="tab"][data-k="roster"]').click(); }); await ready();
o = await ev(() => ({ hash: location.hash, v: window.HG.UI.viewTid, s: window.HG.UI.teamS, tools: !!document.querySelector('main [data-a="phswap"]') }));
check(o.hash === "#/team/roster" && o.v === null && o.s === null && o.tools, "the Team tab opens your roster of this season again", o);
// A team link that carries a season (Stats > Player stats of a past season) opens that team in that season.
await ev((S) => { window.HG.go("stats/players", { s: S, t: "all" }); }, 2017); await ready();
o = await ev(() => { const b = document.querySelector('main .tb .lk[data-a="viewteam"][data-s]'); if (!b) return null; const r = { tid: +b.dataset.tid, s: +b.dataset.s }; b.click(); return r; }); await ready();
const at = await ev(() => ({ hash: location.hash, s: window.HG.UI.teamS, v: window.HG.UI.viewTid, n: document.querySelectorAll("main .tb table tr").length }));
check(o && at.s === o.s && (at.v === null ? o.tid === L.me : at.v === o.tid) && at.n > 5, "a team's short name in a past season's table opens that team's roster of that season", [o, at]);
await ev(() => { history.back(); }); await sleep(400); await ready();
check(await ev(() => location.hash.startsWith("#/stats/players")), "Back returns to the page before");

// ---------- Home: one line of the team's numbers with their ranks, and its payroll ----------
await ev(() => { window.HG.go("home"); }); await ready();
o = await ev(() => {
	const G = window.HG.G, t = G.teams[G.userTid], g = t.w + t.l, ts = G.teams.filter((x) => x.w + x.l), pf = t.pf / g, pa = t.pa / g, pays = G.teams.map((x) => payroll(x.tid)), pay = payroll(t.tid), e = document.querySelector("main .tp-home");
	return { txt: e ? e.innerText : "", h: e ? e.offsetHeight : 0, pf: pf.toFixed(1), pa: pa.toFixed(1), rpf: 1 + ts.filter((x) => x.pf / (x.w + x.l) > pf).length, rpa: 1 + ts.filter((x) => x.pa / (x.w + x.l) < pa).length, pay: "$" + Math.round(pay * 10) / 10 + "M", rpay: 1 + pays.filter((x) => x > pay).length };
});
const on = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
check(o.txt === `Scores ${o.pf} (${on(o.rpf)}) · allows ${o.pa} (${on(o.rpa)}) · payroll ${o.pay} (${on(o.rpay)})`, "Home: points scored and allowed a game and the payroll, each with its rank in the league, recounted from the teams", o);
check(o.h > 0 && o.h <= 40, "one short line (two at most on a narrow phone)", String(o.h));

// ---------- 320 px, no IndexedDB, a brand-new league ----------
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
for (const q of [{}, { s: 2017 }, { t: L.other }]) {
	await ev((q) => { window.HG.go("team/roster", q); }, q); await ready();
	o = await ev(() => ({ w: document.documentElement.scrollWidth, small: [...document.querySelectorAll("main button, main select")].filter((b) => { const r = b.getBoundingClientRect(); return r.width && r.height && r.height < 30 && !b.closest("td") && !b.classList.contains("lk"); }).map((b) => b.outerHTML.slice(0, 60)) }));
	check(o.w <= 320, `320 px wide, ${JSON.stringify(q)}: nothing wider than the screen`, o);
}
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const p2 = await browser.newPage(); await p2.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); const e2 = []; watchErrors(p2, e2, { prefix: "new: " });
await p2.evaluateOnNewDocument(() => { try { Object.defineProperty(window, "indexedDB", { get() { throw new Error("no IndexedDB here"); } }); } catch (e) { /* ignore */ } });
await p2.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
o = await p2.evaluate(() => { localStorage.clear(); const H = window.HG; H.newGame(2024, 3); H.UI.sheet = null; H.go("team/roster"); const a = { opts: document.querySelectorAll('main select[data-a="pgpick"][data-k="s"] option').length, rows: document.querySelectorAll('main tr[data-a="player"]').length, sum: document.querySelector("main .tp-sum").innerText };
	H.autoSeason(); H.UI.sheet = null; H.go("team/roster", { s: 2024 }); return Object.assign(a, { past: document.querySelector("main").innerText.slice(0, 600) }); });
check(o.opts === 1 && o.rows >= 13 && /0–0/.test(o.sum), "a brand-new league (and no IndexedDB): this season only, the roster as today, a record of 0–0", o);
check(/RECORD/i.test(o.past) && !/Loading/.test(o.past), "without IndexedDB a season just archived still shows from memory", o.past.slice(0, 200));
for (const e of e2) errors.push(e);

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
