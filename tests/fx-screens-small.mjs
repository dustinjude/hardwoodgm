// Stage 33a (A8), five small things:
//   1. the trade screen's rows: the whole row is the tap target (48 px), the tick box is 24 px, a ticked row is tinted;
//   2. the start screen's "Moving from the Claude version?" box is one folded row under the new-league steps;
//   3. Team > Moves lists a trade as one deal (as League > Transactions does);
//   4. Draft history > The lottery shows each team's chances for drafts from now on (an added field of the archive's
//      draft record), and says plainly that an older draft has none;
//   5. opening a player's page does not draw the page behind again.
// node tests/fx-screens-small.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 6000 }).catch(() => {}); await settle(page); };
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(500);

// ---------- 2. the start screen ----------
const st = await ev(() => { const m = document.querySelector(".ph-move"), b = m && m.querySelector('[data-a="phmove"]'), start = document.querySelector('main [data-a="start"]'), s1 = document.querySelector("main .stepn"); return { row: !!b, h: b ? Math.round(b.getBoundingClientRect().height) : 0, boxH: m ? Math.round(m.getBoundingClientRect().height) : 0, under: !!(m && start && (start.compareDocumentPosition(m) & 4)), step1: s1 ? Math.round(s1.getBoundingClientRect().top + scrollY) : null, steps: !!document.querySelector(".ph-move .ph-steps") }; });
check(st.row && st.h >= 44 && st.boxH < 90 && st.under && !st.steps, "start screen: the moving box is one folded row under the Start button", st);
check(st.step1 != null && st.step1 < 260, "the first step of a new league is on the first screen, near the top", st.step1);
await ev(() => document.querySelector('.ph-move [data-a="phmove"]').click()); await sleep(150);
check(await ev(() => !!document.querySelector(".ph-move .ph-steps") && !!document.querySelector("#imp-top") && /Export this league to a file/.test(document.querySelector(".ph-move").innerText)), "a tap unfolds it: the three steps and the import button");

// ---------- a league, with a trade ----------
const L = await ev(() => { const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.playDays(6, true); H.UI.sheet = null; H.UI.toast = ""; const G = H.G, me = G.userTid, o = G.teams.find((t) => t.tid !== me).tid; H.go("players/trade", { t: o }); return { me, o }; }); await ready();

// ---------- 1. the trade rows ----------
let tr = await ev(() => { const ls = [...document.querySelectorAll('main .list > label')].filter((l) => l.querySelector('input[data-a="tsel"], input[data-a="tpick"]')); return { n: ls.length, minH: Math.min(...ls.map((l) => Math.round(l.getBoundingClientRect().height))), box: Math.min(...ls.map((l) => Math.round(l.querySelector("input").getBoundingClientRect().width))), wide: Math.min(...ls.map((l) => Math.round(l.getBoundingClientRect().width))) }; });
check(tr.n > 20 && tr.minH >= 48 && tr.box >= 24 && tr.wide >= 350, "trade: every row is at least 48 px tall and as wide as the screen, its tick box 24 px", tr);
const spot = await ev(() => { const l = [...document.querySelectorAll('main .list > label')].filter((x) => x.querySelector('input[data-a="tsel"][data-side="A"]:not(:disabled)'))[2]; l.scrollIntoView({ block: "center" }); const r = l.getBoundingClientRect(); return { x: r.right - 24, y: r.top + r.height / 2, id: +l.querySelector("input").dataset.id }; });
await sleep(100); await page.touchscreen.tap(spot.x, spot.y); await sleep(300); await settle(page);
tr = await ev((id) => { const i = document.querySelector(`main input[data-a="tsel"][data-id="${id}"]`), l = i.closest("label"); return { on: i.checked, inA: window.HG.UI.tradeA.includes(id), tint: getComputedStyle(l).backgroundColor, plain: getComputedStyle(l.nextElementSibling || l.previousElementSibling).backgroundColor }; }, spot.id);
check(tr.on && tr.inA && tr.tint !== tr.plain, "a tap at the far end of a row (on the rating) ticks it, and the ticked row is tinted", tr);
await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await ev(() => window.HG.render()); await settle(page);
check(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), "at 320 px the trade screen is not wider than the screen");
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });

// ---------- 3. Team > Moves: a trade is one deal ----------
const T = await ev((o) => { const H = window.HG, G = H.G, me = G.userTid, mine = G.players.filter((p) => p.tid === me).sort((a, b) => a.ovr - b.ovr), theirs = G.players.filter((p) => p.tid === o).sort((a, b) => a.ovr - b.ovr), a = [mine[0], mine[1]], b = [theirs[0]], n0 = G.ar.tx.length;
	H.UI.tradeTid = o; H.UI.tradeA = a.map((p) => p.id); H.UI.tradeB = b.map((p) => p.id); H.UI.tradePA = []; H.UI.tradePB = []; G.god = true; H.act("forcetrade", {}); G.god = false; H.UI.sheet = null; H.UI.toast = "";
	const rows = G.ar.tx.slice(n0).filter((r) => r[2] === 5); H.go("team/moves", { t: me, s: G.season, k: "all" }); return { a: a.map((p) => p.n), b: b.map((p) => p.n), moved: a.every((p) => p.tid === o) && b.every((p) => p.tid === me), rows: rows.length, oab: G.teams[o].ab }; }, L.o); await ready();
check(T.rows === 3, "a three-player trade is made (three rows in the transactions record)", T);
const mv = await ev(() => [...document.querySelectorAll('main [data-tb="tp-moves"] table tr')].slice(1).map((r) => r.querySelectorAll("td")[1].innerText.replace(/\s+/g, " ").trim()));
const deal = mv.filter((t) => /^Trade with/.test(t));
check(deal.length === 1 && deal[0].startsWith(`Trade with ${T.oab}`) && T.a.every((n) => deal[0].includes(n)) && T.b.every((n) => deal[0].includes(n)) && deal[0].indexOf("Gets") < deal[0].indexOf(T.b[0]) && deal[0].indexOf(T.b[0]) < deal[0].indexOf("Sends") && deal[0].indexOf("Sends") < deal[0].indexOf(T.a[0]), "Team > Moves: the trade is one row: who the team gets, then who it sends", mv);
check(!mv.some((t) => /Traded to|Came in a trade/.test(t)), "no row a player any more", mv);
await ev((o) => window.HG.go("team/moves", { t: o, k: "trade" }), L.o); await ready();
const mv2 = await ev(() => [...document.querySelectorAll('main [data-tb="tp-moves"] table tr')].slice(1).map((r) => r.querySelectorAll("td")[1].innerText.replace(/\s+/g, " ").trim()));
check(mv2.filter((t) => /^Trade with LAL/.test(t)).length === 1 && mv2.some((t) => t.indexOf("Gets") < t.indexOf(T.a[0]) && t.indexOf(T.a[0]) < t.indexOf("Sends") && t.indexOf("Sends") < t.indexOf(T.b[0])), "the other team's page tells the same deal from its side", mv2);

// ---------- 5. a player's page opens without the page behind being drawn again ----------
await ev(() => window.HG.go("team/roster")); await ready();
const pop = await ev(() => { const H = window.HG, m = document.querySelector("#app > main"), top = document.querySelector("#app > .top"); m.dataset.fx = "same"; window.scrollTo(0, 300); const y = scrollY, row = document.querySelector('main tr[data-a="player"]'), id = +row.dataset.id; row.click(); const s = document.querySelector(".sheet"); return { same: document.querySelector("#app > main") === m && document.querySelector("#app > main").dataset.fx === "same" && document.querySelector("#app > .top") === top, sheet: !!s && H.UI.sheet.k === "player" && H.UI.sheet.id === id, veils: document.querySelectorAll("#app > .veil").length, y: scrollY === y, hash: location.hash }; });
check(pop.same && pop.sheet && pop.veils === 1 && pop.y, "a tap on a roster row opens his page; the page behind is the same, not drawn again, and stays where it was scrolled", pop);
await sleep(450); check(/~player:id=/.test(await ev(() => location.hash)), "the address names the pop-up, as before");
const pop2 = await ev(() => { const H = window.HG, G = H.G, other = G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid); H.act("player", { id: String(other.id) }); return { veils: document.querySelectorAll("#app > .veil").length, name: document.querySelector(".sheet h2").innerText.toLowerCase().includes(other.n.toLowerCase()), same: document.querySelector("#app > main").dataset.fx === "same" }; });
check(pop2.veils === 1 && pop2.name && pop2.same, "another player opened from there replaces the pop-up, still without a new page", pop2);
await ev(() => document.querySelector('.shbar [data-a="close"]').click()); await sleep(450); await settle(page);
check(await ev(() => !document.querySelector(".veil") && document.querySelector("#app > main").dataset.fx !== "same"), "closing draws the page again (what was done in the pop-up shows)");

// ---------- 4. the lottery's chances ----------
const od = await ev(() => { const o = AR_lotOdds(14, "top3"), f = AR_lotOdds(14, "flat"), n = AR_lotOdds(14, "none"), sum = (l) => l.reduce((a, b) => a + b, 0); return { p1: sum(o.p1), p3: sum(o.p3), first: o.p1[0], last: o.p1[13], top0: o.p3[0], desc: o.p1.every((x, i) => !i || o.p1[i - 1] >= x) && o.p3.every((x, i) => !i || o.p3[i - 1] >= x), flat: [f.p1[0], f.p1[13], f.p3[5]], none: n.how + n.p1.length }; });
check(Math.abs(od.p1 - 1000) <= 8 && Math.abs(od.p3 - 3000) <= 10 && od.desc && od.first === Math.round(196 / 1015 * 1000) && od.last === 1, "the chances add up (first pick 100%, top three 300%), worst record best, by the draw's own weights", od);
check(od.flat[0] === 71 && od.flat[1] === 71 && od.flat[2] === 214 && od.none === "none0", "even odds give every team 1 in 14 and 3 in 14; no lottery gives none", od);
await ev(() => { const H = window.HG; for (let i = 0; i < 12 && H.G.phase === "regular"; i++) { H.playDays(40, true); H.UI.sheet = null; } H.playPlayoffs("all"); H.UI.sheet = null; H.simDraft(false); H.UI.sheet = null; H.UI.toast = ""; H.go("league/drafts", { s: H.G.season, v: "lot" }); }); await ready(); await sleep(400); await ready();
const lot = await ev(async () => { const H = window.HG, d = await H.ARCH.load("ar-d", H.G.season), t = document.querySelector('main [data-tb="lp-lot"]'); return { odds: d && d.odds, n: d ? d.lot.length : 0, heads: t ? [...t.querySelectorAll("th")].map((h) => h.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()) : [], rows: t ? [...t.querySelectorAll("table tr")].slice(1).map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText.trim())) : [], note: (document.querySelector("main section p.note") || {}).innerText || "" }; });
const iB = lot.heads.indexOf("BEFORE"), i1 = lot.heads.indexOf("1ST PICK"), i3 = lot.heads.indexOf("TOP 3");
check(lot.odds && lot.odds.how === "top3" && lot.odds.p1.length === lot.n && lot.n > 3, "the draft just held keeps each team's chances in the archive (an added field)", lot.odds);
check(i1 > 0 && i3 > 0 && lot.rows.length === lot.n && lot.rows.every((r) => { const seed = parseInt(r[iB], 10) - 1, want = lot.odds.p1[seed] / 10, w3 = lot.odds.p3[seed] / 10; return Math.abs(parseFloat(r[i1]) - want) <= .5 && Math.abs(parseFloat(r[i3]) - w3) <= .5; }), "Draft history > The lottery shows them: the first pick and a top-three pick, by each team's place before the draw", [lot.heads, lot.rows.slice(0, 3)]);
check(/chances each team had before the draw/.test(lot.note), "and says what the two columns are", lot.note);
// an older draft: the same record without the field
await ev(async () => { const H = window.HG, S = H.G.season, d = await H.ARCH.load("ar-d", S); delete d.odds; H.go("league/standings"); H.go("league/drafts", { s: S, v: "lot" }); }); await ready();
const old = await ev(() => { const t = document.querySelector('main [data-tb="lp-lot"]'); return { heads: t ? [...t.querySelectorAll("th")].map((h) => h.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()) : [], note: (document.querySelector("main section p.note") || {}).innerText || "" }; });
check(old.heads.length >= 5 && !old.heads.includes("1ST PICK") && /were not kept for this draft/.test(old.note), "a draft kept before this shows its lottery as before and says its chances were not kept", old);

// (re-check) A tap on a player that is not drawn (a long sim holds the screen) must not make the NEXT drawing a
// pop-up-only one: the page behind would stay as it was while the league had moved on.
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const held = await ev(() => { const H = window.HG, G = H.G, UI = H.UI; UI.sheet = null; H.go("home"); const m0 = document.querySelector("#app > main"); m0.dataset.fx2 = "old"; UI.simHold = true; H.act("player", { id: String(G.players.find((p) => p.tid === G.userTid).id) }); UI.simHold = false; H.render(); const fresh = document.querySelector("#app > main").dataset.fx2 !== "old"; UI.sheet = null; H.render(); return fresh; });
check(held, "a tap swallowed while a long sim holds the screen does not leave the next drawing half done");
// (re-check) A double tap on a player's row: the second tap lands on whatever the pop-up put under the finger (on
// Player stats' first row that is "Add to watch list"). It is dropped. Two quick taps on the same button still count twice.
await ev(() => { const H = window.HG; H.UI.sheet = null; H.go("stats/players"); }); await settle(page); await sleep(300);
const two = async (sel, gap = 90) => { const pt = await ev((sel) => { const e = document.querySelector(sel); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel); await page.touchscreen.tap(pt[0], pt[1]); await sleep(gap); await page.touchscreen.tap(pt[0], pt[1]); await sleep(500); };
await ev(() => scrollTo(0, 0)); await two("main .tb table tr:nth-child(2) td:first-child");
const dt = await ev(() => { const H = window.HG, s = H.UI.sheet, p = s && H.G.players.find((x) => x.id === s.id); return { k: s && s.k, sec: s && s.sec, w: p ? p.w || 0 : null, cmp: H.UI.cmp == null ? null : H.UI.cmp }; });
check(dt.k === "player" && !dt.sec && !dt.w && dt.cmp == null, "a double tap on a player's row opens his page and does nothing else (he is not put on the watch list)", dt);
await ev(() => { const H = window.HG; for (const p of H.G.players) p.w = 0; H.UI.sheet = null; H.render(); }); await settle(page);
await two('main .tb-foot [data-a="tbpage"][aria-label^="Next"]', 120);
const pg2 = await ev(() => document.querySelector("main .tb-n").innerText);
check(/^21–30 of/.test(pg2), "two quick taps on the next-page button still turn two pages", pg2);
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
