// Stage 33a (A1): the main thing first. On the screens with a list or controls, the advice cards (Plan my summer, Make
// me a shopping list, Build my draft board, Who's selling, Find me a trade), the season-in-review chip and the long
// explanations are drawn under the list; one row at the top names them and jumps there. Checked at 390 x 844: the first
// free agent, the first prospect, the draft's buttons and the first trade tick box are on the first screen; every card
// is still on the page, once, with its line saying what it sends; the radio call is one row.
// node tests/fx-screens-first.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const FOLD = 844 - 54; // the bottom bar covers the last 54 px
// Where things are on the page (from the top of the page, in px), and how often.
const look = () => ev(() => {
	const y = (e) => (e ? Math.round(e.getBoundingClientRect().top + scrollY) : null), yb = (e) => (e ? Math.round(e.getBoundingClientRect().bottom + scrollY) : null);
	const btn = (re) => [...document.querySelectorAll("main button")].filter((b) => re.test(b.innerText.trim())), row = document.querySelector("main .tb table tr[data-a]"), tb = document.querySelector("main .tb");
	const one = (re) => { const l = btn(re); return { n: l.length, y: y(l[0]), note: l[0] && l[0].parentNode.querySelector(".note") ? l[0].parentNode.querySelector(".note").innerText : "" }; };
	return { row: y(row), rowEnd: yb(row), tbEnd: yb(tb), jump: one(/^(Under|At) the /), summer: one(/^Plan my summer$/), shop: one(/^Make me a shopping list$/), board: one(/^Build my draft board$/), review: { n: document.querySelectorAll('main [data-a="hirev"]').length, y: y(document.querySelector('main [data-a="hirev"]')) }, sell: one(/^Who's selling/), find: one(/^Find me a trade$/), pickbtn: one(/^Trade a pick$/), next: { y: y(btn(/^Next pick$|^Draft /)[0]), end: yb(btn(/^Finish the draft/)[0]) }, clock: y(document.querySelector("main .clock")), tick: y(document.querySelector('main input[data-a="tsel"]')), lastTick: yb([...document.querySelectorAll('main input[data-a="tsel"], main input[data-a="tpick"]')].pop()), wide: document.documentElement.scrollWidth > innerWidth + 1 };
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.playDays(12, true); H.UI.sheet = null; H.UI.toast = ""; H.go("players/draft"); }); await settle(page);

// ---------- Scouting, during the season ----------
let m = await look();
check(m.row != null && m.rowEnd <= FOLD && m.row < 480, "Scouting: the first prospect is on the first screen", m);
check(m.board.n === 1 && m.board.y > m.tbEnd && /Claude sees their ratings but not their names/.test(m.board.note), "Scouting: Build my draft board is under the class, with its line saying what it sends", m.board);
check(m.jump.n === 1 && m.jump.y < m.row, "Scouting: one row above the class names what is under it", m.jump);
await ev(() => document.querySelector("main .lowjump").click()); await sleep(200);
check(await ev(() => { const r = document.querySelector("#lowhelp").getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }), "the row jumps to the cards");

// ---------- Trade ----------
await ev(() => window.HG.go("players/trade")); await settle(page); m = await look();
check(m.tick != null && m.tick < 470, "Trade: the first tick box is higher than before (474)", m.tick);
check(m.sell.n === 1 && m.find.n === 1 && m.sell.y > m.lastTick && m.find.y > m.lastTick, "Trade: Who's selling and Find me a trade are under the two lists", [m.sell, m.find, m.lastTick]);
check(m.jump.n === 1 && /selling/.test(await ev(() => document.querySelector("main .lowjump").innerText)), "Trade: a row above the lists names them");
await ev(() => document.querySelector('main [data-a="adtfopen"]').click()); await settle(page);
check(await ev(() => /The game builds offers other teams would accept, then Claude picks/.test(document.querySelector("#lowhelp").innerText)), "Find me a trade opens in place and still says what Claude gets");
await ev(() => document.querySelector('main [data-a="adtfopen"]').click()); await settle(page);

// ---------- the live game: the radio call is one row ----------
await ev(() => { window.HG.go("home"); window.HG.watchNext(false); }); await sleep(700);
const live = await ev(() => { const b = document.querySelector(".sheet .st-radiobox"), f = document.querySelector("#lvfeed"); return b ? { h: Math.round(b.getBoundingClientRect().height), btn: Math.round(b.querySelector("button").getBoundingClientRect().height), note: b.querySelector(".note").innerText, feed: Math.round(f.getBoundingClientRect().top) } : null; });
check(!live || (live.h <= 50 && live.btn >= 44 && /Claude/.test(live.note) && live.feed < 290), "the live game: the radio call is one row (button 44 px, one short line) and the plays start higher", live);
if (!live) console.log("    (this game has no finish worth a radio call: nothing to measure)");
await ev(() => { const H = window.HG; H.act("liveskip", {}); H.UI.sheet = null; H.UI.live = null; H.render(); }); await sleep(300);

// ---------- the draft ----------
await ev(() => { const H = window.HG; for (let i = 0; i < 12 && H.G.phase === "regular"; i++) { H.playDays(40, true); H.UI.sheet = null; } H.playPlayoffs("all"); H.UI.sheet = null; H.UI.toast = ""; H.go("players/draft"); }); await settle(page);
m = await look();
check(m.clock != null && m.clock < 330 && m.next.y != null && m.next.end <= FOLD, "the draft: the clock and its three buttons are on the first screen", [m.clock, m.next]);
check(m.row != null && m.row < 844 * 1.2, "the draft: the first prospect follows the buttons", m.row);
check(m.board.n === 1 && m.pickbtn.n === 1 && m.board.y > m.tbEnd && m.pickbtn.y > m.tbEnd, "the draft: Trade a pick and Build my draft board are under the prospects", [m.board, m.pickbtn, m.tbEnd]);
check(m.summer.n === 1 && m.review.n === 1 && m.summer.y > m.tbEnd && /Sends your roster, the contracts that are up/.test(m.summer.note), "the draft: Plan my summer and the season in review are at the bottom, the plan with its line", [m.summer, m.review]);
check(m.jump.n === 1 && m.jump.y < m.clock, "the draft: one row at the top names them", m.jump);
check(!m.wide, "the draft is not wider than the screen");

// ---------- re-signing ----------
await ev(() => { const H = window.HG; H.simDraft(false); H.UI.sheet = null; H.UI.toast = ""; H.go("players/resign"); }); await settle(page);
m = await look();
const rs = await ev(() => { const s = [...document.querySelectorAll("main section")].find((x) => /Re-sign your players/i.test((x.querySelector("h2") || {}).innerText || "")); return s ? Math.round(s.getBoundingClientRect().top + scrollY) : null; });
check((rs != null && rs < 330 && m.summer.n === 1 && m.summer.y > rs && m.review.n === 1), "Re-sign: the players come first, the plan and the review after them", [rs, m.summer, m.review]);

// ---------- free agency, day 0 ----------
await ev(() => { const H = window.HG; H.finishResign(); H.UI.sheet = null; H.UI.toast = ""; H.go("players/fa"); }); await settle(page);
m = await look();
check(m.row != null && m.rowEnd <= FOLD, "Free agents: the first free agent is on the first screen", m);
check(m.shop.n === 1 && m.shop.y > m.tbEnd && /Sends your cap room, roster and the free agents/.test(m.shop.note), "Free agents: Make me a shopping list is under the list, with its line", m.shop);
check(m.summer.n === 1 && m.summer.y > m.tbEnd && m.review.n === 1 && m.review.y > m.tbEnd, "Free agents: Plan my summer and the season in review are under the list", [m.summer, m.review]);
check(await ev(() => !!document.querySelector('main [data-a="cap"]') && /Sign anyone whose yearly price fits/.test(document.querySelector("main").innerText)), "Free agents: the cap button and the rules are still on the page");
check(m.jump.n === 1 && /summer plan, shopping list and season in review/.test(await ev(() => document.querySelector("main .lowjump").innerText)), "Free agents: one row at the top names all three");
await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await ev(() => window.HG.render()); await settle(page);
m = await look(); check(!m.wide && await ev(() => document.querySelector("main .lowjump").getBoundingClientRect().height >= 44), "at 320 px the row is 44 px tall and nothing is wider than the screen");

console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
