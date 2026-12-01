// Stage 32: Team > Draft picks, Team > Moves and Team > Money. A 2016 Warriors league: on day 20 a trade (one player and
// next year's first-round pick for one of theirs) and a release are forced, then two seasons are auto-played and ten days
// of the third. Recounted by other routes: picks against the game's own pick list and its own price and outlook
// (pickVal, pkProj); picks made against every raw draft record (ar-d) and each player's games from the raw player records
// (ar-p) plus his lines now; moves against the raw transaction records (ar-t, and the save's list for the season under
// way); money against the players' contracts, the game's own committed() and the raw ratings records' salaries (ar-q)
// and books (ar-s). node tests/pg-team-money.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const allRows = async () => { await ev(() => { for (const s of document.querySelectorAll('main select[data-a="tbper"]')) if (s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(120); };
const table = (id) => ev((id) => { const t = document.querySelector(`main [data-tb="${id}"]`); if (!t) return null; const heads = [...t.querySelectorAll("th")].map((h) => h.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()); return { heads, rows: [...t.querySelectorAll("table tr")].slice(1).map((r) => ({ cells: [...r.querySelectorAll("td")].map((c) => c.innerText.replace(/\s+/g, " ").trim()), ids: [...r.querySelectorAll('.lk[data-a="player"]')].map((b) => +b.dataset.id), tids: [...r.querySelectorAll('.lk[data-a="viewteam"]')].map((b) => +b.dataset.tid) })) }; }, id);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const L = await ev(async () => {
	localStorage.clear(); const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); const G = H.G, me = G.userTid; await H.BX.open();
	H.playDays(20, true);
	const other = G.teams.find((t) => t.tid !== me && t.ab !== "GSW").tid, A = G.players.filter((p) => p.tid === me && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[2], B = G.players.filter((p) => p.tid === other && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[2];
	const pick = G.picks.find((k) => k.t === me && k.o === me && k.y === G.season + 1 && k.r === 1);
	A.exp = B.exp = G.season + 4; G.god = true; H.UI.tradeTid = other; H.UI.tradeA = [A.id]; H.UI.tradeB = [B.id]; H.UI.tradePA = [pkKey(pick)]; H.UI.tradePB = []; H.act("forcetrade", {});
	const R = G.players.filter((p) => p.tid === me).sort((a, b) => a.ovr - b.ovr)[0]; release(R);
	H.UI.sheet = null; H.autoSeason(); H.UI.sheet = null; H.autoSeason(); G.god = false; H.UI.sheet = null; H.playDays(10, true); H.UI.sheet = null; H.save(true);
	return { me, other, A: A.id, B: B.id, R: R.id, pickY: pick.y, season: G.season };
});
await sleep(1200);
check(L.season === 2018, "a league with two archived seasons and a third under way", L);

// ---------- Draft picks ----------
await ev(() => { window.HG.go("team/picks"); }); await ready(); await allRows();
let T = await table("tp-picks");
const own = await ev(() => { const G = window.HG.G, me = G.userTid; return G.picks.filter((k) => k.t === me && pickOpen(k)).sort((a, b) => a.y - b.y || a.r - b.r).map((k) => ({ y: k.y, r: k.r, o: k.o, v: pickVal(k).toFixed(1), p: pkProj(k) })); });
check(T && T.rows.length === own.length, "coming drafts: every pick the team owns, from the game's own pick list", [T && T.rows.length, own.length]);
let bad = own.filter((k, i) => { const r = T.rows[i]; return !r || !r.cells[0].startsWith(`${k.y} ${k.r === 1 ? "1st" : "2nd"}`) || r.cells[3] !== k.v || (k.p && r.cells[2] !== k.p); });
check(!bad.length, "each pick's draft, round, the game's own outlook and trade value", bad.slice(0, 2));
const away = await ev(() => (document.querySelector("main").innerText.match(/Traded away:[^\n]*/) || [""])[0]);
const owedNow = await ev((y) => { const G = window.HG.G; return G.picks.some((k) => k.o === G.userTid && k.t !== G.userTid && k.y === y && pickOpen(k)); }, L.pickY);
check(!owedNow || away.includes(`${L.pickY} 1st`), "a pick traded away is listed with the team that has it", away);
// Picks made: every pick in the raw draft records, and what each became.
T = await table("tp-picks-made");
const made = await ev(async () => {
	const H = window.HG, G = H.G, me = G.userTid, out = [];
	for (let S = G.start; S < G.season; S++) { const d = await H.ARCH.load("ar-d", S); for (const x of (d && d.picks) || []) if (x[1] === me) out.push({ S, no: x[0], pid: x[3] }); }
	const gp = new Map(); for (let S = G.start; S < G.season; S++) { const p = await H.ARCH.load("ar-p", S); for (const r of p.R) gp.set(r[0], (gp.get(r[0]) || 0) + r[3]); }
	for (const p of G.players) if (p.s && p.s[0] > 0 && G.ar.last !== G.season) gp.set(p.id, (gp.get(p.id) || 0) + p.s[0]);
	return out.map((x) => Object.assign(x, { gp: gp.get(x.pid) || 0, tid: (G.players.find((p) => p.id === x.pid) || {}).tid }));
});
check(T && made.length >= 2 && T.rows.length === made.length, "picks made: every pick the team made in the drafts kept, from the raw draft records", [T && T.rows.length, made.length]);
const gcol = T.heads.indexOf("GP");
bad = made.filter((x) => { const r = T.rows.find((y) => y.ids[0] === x.pid && y.cells[0].startsWith(String(x.S))); return !r || (x.gp ? +r.cells[gcol] !== x.gp : !(r.cells[gcol] === "–" || r.cells[gcol] === "0")); });
check(!bad.length, "what each became: his games in this league, recounted from every raw player record and his line now", bad.slice(0, 2));
// Another team's page: the pick it got from you says whose it was.
await pickSet(page, "t", L.other); await ready(); T = await table("tp-picks");
check(!owedNow || T.rows.some((r) => r.cells[0].startsWith(`${L.pickY} 1st`) && r.tids.includes(L.me)), "the team that has your pick lists it as yours", T && T.rows.map((r) => r.cells.join(" ")).slice(0, 4));

// ---------- Moves ----------
const S = 2016;
await ev((S) => { window.HG.go("team/moves", { t: window.HG.G.userTid, s: S, k: "all" }); }, S); await ready(); await allRows();
T = await table("tp-moves");
const tx = await ev(async (S) => { const H = window.HG, me = H.G.userTid, t = await H.ARCH.load("ar-t", S); return t.tx.filter((r) => r[4] === me || r[5] === me || (r[2] === 11 && r[7] === me)).map((r) => ({ id: r[0], kind: r[2], pid: r[3], g: r[8] || r[0], party: r[4] === me || r[5] === me })); }, S);
// (Stage 33a: a trade is one row, as on League > Transactions: its players and picks are counted once, by the deal)
const rowsFor = (l) => l.filter((x) => !((x.kind === 5 || x.kind === 11) && x.party)).length + new Set(l.filter((x) => (x.kind === 5 || x.kind === 11) && x.party).map((x) => x.g)).size;
check(T.rows.length === rowsFor(tx) && tx.length > 5 && rowsFor(tx) < tx.length, `${S - 1}–${String(S).slice(2)}: every move that names the team, from the raw transaction record`, [T.rows.length, tx.length]);
const rowOf = (pid) => T.rows.find((r) => r.ids.includes(pid));
const nm = await ev((a, b) => [a, b].map((id) => (window.HG.G.players.find((p) => p.id === id) || {}).n || ""), L.A, L.B), deal = (rowOf(L.A) || { cells: ["", ""] }).cells[1], at = (w) => deal.indexOf(w);
check(rowOf(L.A) === rowOf(L.B) && /^Trade with/.test(deal) && at("Gets") >= 0 && at("Gets") < at(nm[1]) && at(nm[1]) < at("Sends") && at("Sends") < at(nm[0]), "the trade is one row, told from this team's side: who it gets, then who it sends", [deal, nm]);
check(/Released/.test((rowOf(L.R) || { cells: [""] }).cells[1]), "the release", rowOf(L.R));
check(/Sends .*first-round pick/.test(deal) && rowOf(L.A).tids.includes(L.other), "the pick that went in the trade is in the same row, with a link to the team that got it", deal);
await pickSet(page, "k", "trade"); await ready(); await allRows(); T = await table("tp-moves");
check(T.rows.length === rowsFor(tx.filter((x) => [5, 10, 11, 13].includes(x.kind))), "Trades only", T.rows.length);
await ev(() => { window.HG.go("team/moves", { s: window.HG.G.season, k: "all" }); }); await ready(); await allRows(); T = await table("tp-moves");
const live = await ev(() => { const G = window.HG.G, me = G.userTid; const l = G.ar.tx.filter((r) => r[4] === me || r[5] === me || (r[2] === 11 && r[7] === me)), tr = (r) => (r[2] === 5 || r[2] === 11) && (r[4] === me || r[5] === me); return l.filter((r) => !tr(r)).length + new Set(l.filter(tr).map((r) => r[8] || r[0])).size; });
check((T ? T.rows.length : 0) === live, "this season so far: the moves in the save's own list", [T && T.rows.length, live]);

// ---------- Money ----------
await ev(() => { window.HG.go("team/money"); }); await ready(); await allRows();
T = await table("tp-money");
const pay = await ev(() => { const G = window.HG.G, me = G.userTid, cy = capYear(); return { cy, ps: G.players.filter((p) => p.tid === me).map((p) => ({ id: p.id, sal: p.sal, exp: p.exp, ext: p.ext || null })), com: [0, 1, 2, 3, 4].map((k) => committed(cy + k, me)), cap: opt("cap") }; });
const m = (x) => "$" + Math.round(x * 10) / 10 + "M";
bad = pay.ps.filter((p) => { const r = T.rows.find((y) => y.ids[0] === p.id); return !r || r.cells[1] !== m(p.sal) || [1, 2, 3, 4].some((k) => { const y = pay.cy + k, v = p.exp >= y ? p.sal : p.ext && p.ext.exp >= y ? p.ext.sal : 0; return r.cells[1 + k] !== (v ? m(v) : "–"); }); });
check(T.rows.length === pay.ps.filter((p) => p.exp >= pay.cy || (p.ext && p.ext.exp >= pay.cy)).length && !bad.length, "every contract: what he is paid this season and each season ahead, from the players' own contracts", bad.slice(0, 2));
const A2 = await table("tp-money-ahead");
bad = pay.com.filter((c, k) => !A2.rows[k] || A2.rows[k].cells[1] !== m(c));
check(!bad.length, "each season ahead: the salaries signed, as the game's own committed() counts them", [A2.rows.map((r) => r.cells[1]), pay.com.map(m)]);
const P2 = await table("tp-money-past");
const past = await ev(async () => { const H = window.HG, G = H.G, me = G.userTid, out = []; for (let S = G.start; S < G.season; S++) { const q = await H.ARCH.load("ar-q", S), s = await H.ARCH.load("ar-s", S); out.push({ S, pay: q.P.filter((r) => r[1] === me).reduce((a, r) => a + r[5] / 10, 0), prof: s.user[0] === me && s.fin ? s.fin[0] - s.fin[1] : null }); } return out; });
bad = past.filter((x) => { const r = P2.rows.find((y) => y.cells[0].startsWith(`${x.S - 1}–`)); return !r || r.cells[1] !== m(x.pay) || (x.prof != null && !r.cells.includes(m(x.prof).replace("$-", "−$"))); });
check(P2.rows.length === past.length && !bad.length, "past seasons: the payroll at each season's end from the raw ratings records, and your profit from the season records", [bad.slice(0, 2), P2.rows.slice(0, 2)]);
check(await ev(() => !!document.querySelector('main [data-a="pg"][data-p="office/money"]')), "your team: a link to Office › Money");
await pickSet(page, "t", L.other); await ready();
check(await ev(() => !document.querySelector('main [data-a="pg"][data-p="office/money"]') && !/Profit/i.test(document.querySelector('main [data-tb="tp-money-past"]').innerText)), "another team: no link to your books, no profit column");

// ---------- 320 px ----------
await page.setViewport({ width: 320, height: 700, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
for (const id of ["team/picks", "team/moves", "team/money"]) { await ev((id) => { window.HG.go(id); }, id); await ready(); check((await ev(() => document.documentElement.scrollWidth)) <= 320, `${id} at 320 px: nothing wider than the screen`); }

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
