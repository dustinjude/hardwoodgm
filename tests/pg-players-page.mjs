// Stage 30: the player's page for anyone who ever played (pg-players.js). At 390x844 on a league with two archived
// seasons and a third under way (with a trade forced in the first): the page opens on Overview with the address it always
// had; the five parts by their chips, each in the address (and back with a reload and with Back from a box score); the
// numbers of every part recounted by another route (the archive's raw records, the league's own lines, the box scores);
// a traded season as its total and each team; a retired player, a free agent, a draft prospect and an unknown id; Trade
// for him; a brand-new league; no sideways scroll at 390 and 320 px; a browser without IndexedDB.
// node tests/pg-players-page.mjs (server on PORT). Fails on the code before Stage 30: the page has no parts.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch({ protocolTimeout: 600000 });
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const open = async (id, sec) => { await ev((id, sec) => { const H = window.HG; H.UI.sheet = Object.assign({ k: "player", id }, sec ? { sec } : {}); H.render(); }, id, sec); await sleep(150); await settle(page); };
// the rows of the first kit table in the part on screen: [class, cells…]
const rows = (n = 0) => ev((n) => { const t = document.querySelectorAll(".pp-body .tb table")[n]; return t ? [...t.rows].slice(1).map((r) => [r.className, ...[...r.cells].map((c) => c.innerText.replace(/\s+/g, " ").trim())]) : null; }, n);
const heads = (n = 0) => ev((n) => { const t = document.querySelectorAll(".pp-body .tb table")[n]; return t ? [...t.rows[0].cells].map((c) => c.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()) : null; }, n);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
if (!(await ev(() => typeof window.HG.SHEETS.player === "function"))) { check(false, "the player's page is drawn by pg-players.js (SHEETS.player)"); console.log("ERRORS", JSON.stringify([...errors, ...fails])); await browser.close(); process.exit(1); }
const L = await ev(async () => {
	const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); const G = H.G, me = G.userTid; await H.BX.open();
	H.playDays(20, true);
	const other = G.teams.find((t) => t.tid !== me).tid, A = G.players.filter((p) => p.tid === me && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[1], B = G.players.filter((p) => p.tid === other && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[1];
	A.exp = B.exp = G.season + 4; G.god = true; H.UI.tradeTid = other; H.UI.tradeA = [A.id]; H.UI.tradeB = [B.id]; H.UI.tradePA = []; H.UI.tradePB = []; H.act("forcetrade", {});
	H.UI.sheet = null; H.autoSeason(); H.UI.sheet = null; H.autoSeason(); G.god = false; H.UI.sheet = null; H.playDays(25, true); H.UI.sheet = null; H.save(true);
	return { me, other, A: A.id, B: B.id, season: G.season };
});
await sleep(1500);
check(L.season === 2018, "a league with two archived seasons and a third under way", L);

// ---------- Overview: what the page opens on ----------
const star = await ev(() => { const G = window.HG.G; return G.players.filter((p) => p.tid === G.userTid && (p.h || []).length >= 2).sort((a, b) => b.ovr - a.ovr)[0].id; });
await ev(() => { window.HG.go("team/roster"); }); await settle(page);
await ev((id) => { document.querySelector(`main tr[data-a="player"][data-id="${id}"]`).click(); }, star); await sleep(200); await settle(page);
let o = await ev(() => { const s = document.querySelector(".sheet"); return { hash: location.hash, chips: [...s.querySelectorAll(".pp-secs .chip")].map((c) => [c.innerText.trim(), c.getAttribute("aria-pressed")]), first: s.querySelector("p.note").textContent, kv: !!s.querySelector(".pp-body .kv"), bars: s.querySelectorAll(".pp-body .rt").length, how: /How he plays/i.test(s.innerText), watch: !!s.querySelector('.pp-btns [data-a="watch"]'), cmp: !!s.querySelector('.pp-btns [data-a="cmp"]'), rel: !!s.querySelector('[data-a="release"]'), trade: !!s.querySelector('[data-a="pptrade"]'), team: (s.querySelector('h2 .lk[data-a="viewteam"]') || {}).textContent || "", career: /Career: [\d,]+ games/.test(s.innerText), pt: !!s.querySelector('.pp-body [data-a="pt"]') }; });
check(o.hash === `#/team/roster~player:id=${star}`, "a tap on a roster row opens the page with the address it always had", o.hash);
check(JSON.stringify(o.chips) === JSON.stringify([["Overview", "true"], ["Stats", "false"], ["Ratings", "false"], ["Games", "false"], ["Moves", "false"]]), "five parts, chosen by one row of chips; Overview first", o.chips);
check(/age \d+/.test(o.first) && /healthy|out \d+ games/.test(o.first) && /season/.test(o.first) && /a year through/.test(o.first), "the facts line: age, seasons here, contract, hurt or healthy", o.first);
check(o.kv && o.bars >= 13 && o.how && o.career && o.pt, "Overview: the numbers strip, every rating bar, How he plays, the career line, playing time", o);
check(o.watch && o.cmp && !o.rel && !o.trade && /golden state/i.test(o.team), "your player: watch and compare on top, no Trade for him; the team is a link; Release is on the Moves part (Stage 33a: tests/fx-screens-release.mjs)", o);

// ---------- Stats: every season, true numbers ----------
await ev(() => document.querySelector('.pp-secs [data-k="st"]').click()); await sleep(150); await settle(page);
check((await ev(() => location.hash)) === `#/team/roster~player:id=${star},sec=st`, "a part is in the address", await ev(() => location.hash));
const truth = await ev(async (id) => {
	const H = window.HG, A = H.ARCH, out = {};
	for (const S of [2016, 2017]) { const P = await A.load("ar-p", S); const mine = P.R.filter((r) => r[0] === id); out[S] = mine.reduce((t, r) => [t[0] + r[3], t[1] + r[5], t[2] + r[6]], [0, 0, 0]); }
	const p = H.G.players.find((x) => x.id === id); out[2018] = [p.s[0], p.s[2], p.s[3]]; return out;
}, star);
let st = await rows(), hd = await heads();
const col = (k) => hd.indexOf(k) + 1; // (row[0] is the class)
const seasonRow = (txt) => st.find((r) => r[1] === txt && r[0] === "");
const pg = (v, g) => (Math.round(v / g * 10) / 10).toFixed(1);
check(hd[0] === "SEASON" && hd[1] === "TEAM" && hd.includes("GP") && hd.includes("PTS") && hd.includes("TS%"), "the season table: season, team, then Player stats' own columns", hd);
check([2018, 2017, 2016].every((S) => { const r = seasonRow(`${S - 1}–${String(S).slice(2)}`); return r && +r[col("GP")] === truth[S][0] && r[col("PTS")] === pg(truth[S][1], truth[S][0]); }), "each season's games and points a game equal the archive's own rows (and this season's the league's)", [st.slice(0, 4), truth]);
check(st[0][1] === "2017–18" && st[st.length - 1][0] === "pp-car" && /Career/.test(st[st.length - 1][1]), "newest season first, the career row last", st.map((r) => r[1]));
// totals: the career row adds up the seasons, and equals the index of everyone ever
await ev(() => { const s = document.querySelector('.pp-body select[data-a="pgpick"][data-k="v"]'); s.value = "tot"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(150); await settle(page);
st = await rows(); hd = await heads();
const idx = await ev((id) => { const e = window.HG.ARCH.who(id); return [e.t[1], e.t[3]]; }, star), car = st[st.length - 1], sumGP = [2016, 2017, 2018].reduce((a, S) => a + truth[S][0], 0), sumPts = [2016, 2017, 2018].reduce((a, S) => a + truth[S][1], 0);
check(+car[col("GP")] === sumGP && +car[col("PTS")] === sumPts && sumGP === idx[0] && sumPts === idx[1], "totals: the career row is the sum of his seasons and equals the index", [car, sumGP, sumPts, idx]);
// playoffs, per 36, advanced: drawn, numbers only where the minimums are met
for (const v of ["p36", "adv"]) { await ev((v) => { const s = document.querySelector('.pp-body select[data-a="pgpick"][data-k="v"]'); s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }, v); await sleep(120); await settle(page); }
st = await rows(); hd = await heads();
check(hd.includes("PER") && hd.includes("EWA") && st.length >= 4 && st.every((r) => !/NaN|undefined/.test(r.join(" "))) && /\d/.test(st[0][col("PER")]), "advanced: PER and the rest against each season's league", [hd, st[0]]);
const per = await ev(async (id) => { const H = window.HG, A = H.ARCH, P = await A.load("ar-p", 2017), by = new Map(); for (const r of P.R) { let t = by.get(r[0]); if (!t) by.set(r[0], (t = Array(17).fill(0))); for (let i = 0; i < 17; i++) t[i] += r[3 + i]; } const C = H.advCtx([...by.values()]), s = by.get(id); return (Math.round(H.ADV.per(s, C) * 10) / 10).toFixed(1); }, star);
check(seasonRow("2016–17")[col("PER")] === per, "2016-17's PER equals one worked out from that season's rows here", [seasonRow("2016–17")[col("PER")], per]);
await ev(() => { const s = document.querySelector('.pp-body select[data-a="pgpick"][data-k="v"]'); s.value = "pg"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(120); await settle(page);
// a reload keeps the part
await page.reload({ waitUntil: "networkidle2" }); await sleep(1200); await settle(page);
o = await ev(() => ({ hash: location.hash, sec: window.HG.UI.sheet && window.HG.UI.sheet.sec, on: (document.querySelector('.pp-secs .chip[aria-pressed="true"]') || {}).textContent }));
check(o.sec === "st" && o.on === "Stats" && /sec=st/.test(o.hash), "a reload brings the page back on the same part", o);

// ---------- the traded season: its total, then each team ----------
await open(L.A, "st"); st = await rows(); hd = await heads();
const tr = await ev(async (id) => { const H = window.HG, A = H.ARCH, P = await A.load("ar-p", 2016); return P.R.filter((r) => r[0] === id).map((r) => [A.ab(2016, r[1]), r[3], r[5]]); }, L.A);
const at = st.findIndex((r) => r[1] === "2015–16"), part = st.slice(at, at + 3);
check(tr.length === 2 && part[0][2] === "Total" && part[1][0] === "pp-part" && part[2][0] === "pp-part" && part[1][2] === tr[0][0] && part[2][2] === tr[1][0] && +part[0][col("GP")] === tr[0][1] + tr[1][1] && +part[1][col("GP")] === tr[0][1], "a traded season: Total, then a quieter row for each team in the order he played for them, adding up", [part, tr]);
await ev(() => { const b = [...document.querySelectorAll(".pp-body th .thb")].find((x) => x.innerText.startsWith("PTS")); b.click(); }); await sleep(100);
st = await rows(); const at2 = st.findIndex((r) => r[1] === "2015–16");
check(st[at2 + 1][0] === "pp-part" && st[at2 + 2][0] === "pp-part" && st[st.length - 1][0] === "pp-car", "sorted by points, each team's part stays under its total and the career row stays last", st.map((r) => r[0] + ":" + r[1]));

// ---------- Ratings: each season's from the archive ----------
await open(star, "rt"); st = await rows(); hd = await heads();
const rq = await ev(async (id) => { const A = window.HG.ARCH, out = {}; for (const S of [2016, 2017]) { const Q = await A.load("ar-q", S), r = Q.P.find((x) => x[0] === id); out[S] = [r[3], r[4], r[7 + 8]]; } return out; }, star);
check([2016, 2017].every((S) => { const r = st.find((x) => x[1] === `${S - 1}–${String(S).slice(2)}`); return r && +r[col("OVR") + 0] === rq[S][0] && +r[hd.indexOf("POT") + 1] === rq[S][1] && +r[hd.indexOf("3PT") + 1] === rq[S][2]; }) && (await ev(() => !!document.querySelector(".pp-body svg.pp-chart"))), "ratings by season: overall, potential and each rating equal the archive's; the chart is there", [st.slice(0, 3), rq]);

// ---------- Games: the log of this season, from the box scores ----------
await open(star, "gm");
await ev(() => { const s = document.querySelector('.pp-body select[data-a="tbper"]'); if (s) { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(150); await settle(page);
st = await rows(); hd = await heads();
const lg = await ev((id) => { const p = window.HG.G.players.find((x) => x.id === id); return [p.s[0], p.s[2], p.s[3]]; }, star);
check(st.length === lg[0] && st.reduce((a, r) => a + +r[hd.indexOf("PTS") + 1], 0) === lg[1] && st.reduce((a, r) => a + +r[hd.indexOf("REB") + 1], 0) === lg[2], "the game log has every game he played this season; its points and rebounds add up to his season line", [st.length, lg]);
// a game opens its box score, and Back returns to the same part
await ev(() => document.querySelector(".pp-body .tb table tr[data-a]").click()); await sleep(150); await settle(page);
o = await ev(() => ({ k: window.HG.UI.sheet.k, back: !!document.querySelector('.shbar [data-a="shback"]') }));
await ev(() => document.querySelector('.shbar [data-a="shback"]').click()); await sleep(150); await settle(page);
const after = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, sec: window.HG.UI.sheet && window.HG.UI.sheet.sec }));
check(o.k === "gbox" && o.back && after.k === "player" && after.sec === "gm", "a game opens its box score; Back returns to his Games", [o, after]);
// last season (still in the box database): the season picker lists it; every game
await ev(() => { const s = document.querySelector('.pp-body select[data-a="pgpick"][data-k="s"]'); s.value = "2017"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(600); await settle(page);
st = await rows(); hd = await heads();
check(st && st.length === truth[2017][0] + (await ev(async (id) => { const P = await window.HG.ARCH.load("ar-p", 2017); return P.O.filter((r) => r[0] === id).reduce((a, r) => a + r[3], 0); }, star)), "last season's log: every regular season and playoff game", [st && st.length, truth[2017]]);
await ev(() => document.querySelector(".pp-body .tb table tr[data-a]").click()); await sleep(500); await settle(page);
o = await ev(() => ({ k: window.HG.UI.sheet.k, s: window.HG.UI.sheet.s, txt: document.querySelector(".sheet").innerText.slice(0, 200) }));
check(o.k === "spbox" && o.s === 2017 && /2016–17/.test(o.txt) && !/not kept/.test(o.txt), "a game of last season opens its box score from the archive", o);
await ev(() => document.querySelector('.shbar [data-a="shback"]').click()); await sleep(150); await settle(page);

// ---------- Moves: salary by season and every move, from the archive ----------
await open(L.A, "mm");
const mv = await ev(async (id) => { const A = window.HG.ARCH, G = window.HG.G, out = { tx: 0, sal: {} }; for (const S of [2016, 2017]) { const T = await A.load("ar-t", S); out.tx += T.tx.filter((r) => r[3] === id).length; const Q = await A.load("ar-q", S), r = Q.P.find((x) => x[0] === id); if (r) out.sal[S] = r[5] / 10; } out.tx += G.ar.tx.filter((r) => r[3] === id).length; return out; }, L.A);
const mt = await ev(() => { const ts = [...document.querySelectorAll(".pp-body .tb")], txt = document.querySelector(".pp-body").innerText; return { n: ts.length, txt, moves: [...document.querySelectorAll(".pp-body .tb")].map((t) => [...t.querySelectorAll("table tr")].slice(1).map((r) => r.innerText.replace(/\s+/g, " "))) }; });
const traded = mt.moves.find((m) => m.some((r) => /Traded from/.test(r))) || [];
check(/Contract/i.test(mt.txt) && traded.length === mv.tx && traded.some((r) => /2015–16/.test(r) && /Traded from GSW to/.test(r)), "Moves: every move on record for him (the archive's count), the trade with its day", [traded, mv.tx]);
const salRows = mt.moves[0] || [];
check([2016, 2017].every((S) => !mv.sal[S] || salRows.some((r) => r.includes(`${S - 1}–${String(S).slice(2)}`) && r.includes("$" + (Math.round(mv.sal[S] * 10) / 10) + "M"))), "salary by season equals the archive's", [salRows, mv.sal]);

// ---------- a player who has left ----------
const gone = await ev(async () => { const m = await window.HG.ARCH.indexLoad(); const e = [...m.values()].filter((x) => !x.on && x.why === 1 && x.t && x.t[1] > 20).sort((a, b) => b.t[1] - a.t[1])[0]; return e ? { id: e.id, n: e.n, left: e.left } : null; });
await open(gone.id);
o = await ev(() => { const s = document.querySelector(".sheet"); return { txt: s.textContent, btns: [...s.querySelectorAll(".pp-btns button")].map((b) => b.dataset.a), acts: [...s.querySelectorAll('[data-a="watch"], [data-a="release"], [data-a="pptrade"], [data-a="sign"], [data-a="extend"], [data-a="pt"], [data-a="move"]')].map((x) => x.dataset.a + " " + x.outerHTML.slice(0, 80)) }; });
check(o.txt.includes(gone.n) && /Retired after/.test(o.txt) && /Career: [\d,]+ games/.test(o.txt) && !o.acts.length && o.btns.join() === "pg", "a retired player: why he left, his career, no action on him, only Compare", [o.btns, o.acts, o.txt.slice(0, 300)]);
for (const sec of ["st", "rt", "gm", "mm"]) { await open(gone.id, sec); await sleep(300); await settle(page); const t = await ev(() => document.querySelector(".pp-body").innerText); check(t.length > 30 && !/Loading/.test(t) && !/NaN|undefined/.test(t), `his ${sec} part draws`, t.slice(0, 160)); }
await open(987654);
check(/not in the league's records/.test(await ev(() => document.querySelector(".sheet").innerText)), "an id the league never had says so");

// ---------- a free agent, a prospect, another team's player ----------
o = await ev(() => { const H = window.HG, G = H.G, fa = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr)[0], th = G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid); H.UI.sheet = { k: "player", id: fa.id }; H.render(); const a = { deal: !!document.querySelector('.pp-body [data-a="sign"]'), small: (document.querySelector(".sheet h2 small") || {}).textContent, trade: !!document.querySelector('[data-a="pptrade"]') }; H.UI.sheet = { k: "player", id: th.id }; H.render(); a.tbtn = !!document.querySelector('.pp-btns [data-a="pptrade"]'); a.rel = !!document.querySelector('[data-a="release"]'); a.th = th.id; a.tt = th.tid; return a; });
check(o.deal && o.small === "Free agent" && !o.trade, "a free agent: what he wants and the year buttons on Overview", o);
check(o.tbtn && !o.rel, "another team's player: Trade for him, no Release", o);
await ev(() => document.querySelector('.pp-btns [data-a="pptrade"]').click()); await sleep(150); await settle(page);
o = await ev(() => ({ hash: location.hash, tid: window.HG.UI.tradeTid, b: window.HG.UI.tradeB, sheet: !!window.HG.UI.sheet, checked: [...document.querySelectorAll('input[data-side="B"]:checked')].map((x) => +x.dataset.id) }));
check(o.hash.startsWith("#/players/trade") && !o.sheet && o.b.join() === String(o.checked[0]) && o.checked.length === 1, "Trade for him: the trade screen with his team chosen and him ticked", o);

// ---------- phone widths: nothing scrolls sideways ----------
for (const w of [390, 320]) {
	await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true });
	for (const sec of ["ov", "st", "rt", "gm", "mm"]) { await open(star, sec === "ov" ? null : sec); const r = await ev(() => ({ doc: document.documentElement.scrollWidth, sheet: document.querySelector(".sheet").scrollWidth, win: innerWidth })); check(r.doc <= r.win && r.sheet <= r.win, `${w} px, ${sec}: nothing wider than the screen`, r); }
}
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

// ---------- a brand-new league: plain words, never an empty box ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.newGame(2024, 3); H.render(); });
const nid = await ev(() => window.HG.G.players.find((p) => p.tid === 3).id);
for (const sec of ["st", "rt", "gm", "mm"]) { await open(nid, sec); const t = await ev(() => document.querySelector(".pp-body").innerText.trim()); check(t.length > 20 && !/NaN|undefined/.test(t), `a new league, ${sec}: says what there is`, t.slice(0, 160)); }

// ---------- a browser without IndexedDB: the archive runs from memory, nothing may crash ----------
const p2 = await phonePage(browser); watchErrors(p2, errors, { prefix: "no-idb " });
await p2.evaluateOnNewDocument(() => { Object.defineProperty(window, "indexedDB", { get() { throw new Error("blocked"); } }); });
await p2.goto(GAME, { waitUntil: "networkidle2" }); await sleep(700);
const nidb = await p2.evaluate(async () => {
	const H = window.HG; H.newGame(2016, 4); H.G.god = true; H.autoSeason(); H.G.god = false; H.UI.sheet = null; H.playDays(12, true); H.UI.sheet = null;
	const G = H.G, p = G.players.filter((x) => x.tid >= 0 && (x.h || []).length).sort((a, b) => b.ovr - a.ovr)[0], out = [];
	for (const sec of [null, "st", "rt", "gm", "mm"]) { H.UI.sheet = Object.assign({ k: "player", id: p.id }, sec ? { sec } : {}); H.render(); await new Promise((r) => setTimeout(r, 250)); H.render(); out.push((document.querySelector(".pp-body") || { innerText: "" }).innerText.replace(/\s+/g, " ").slice(0, 60)); }
	H.UI.sheet = null; for (const id of ["players/all", "players/hof", "players/compare"]) { H.go(id); await new Promise((r) => setTimeout(r, 250)); out.push(document.querySelector("main").innerText.replace(/\s+/g, " ").slice(0, 40)); }
	return out;
});
check(nidb.length === 8 && nidb.every((t) => t.length > 10 && !/NaN|undefined/.test(t)), "without IndexedDB every part and page draws (memory only)", nidb);
await p2.close();

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((x) => "CHECK " + x));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
