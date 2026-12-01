// Stage 31 re-check: what the independent second pass over the League pages found and fixed.
// 1. The kit: go(id, q, { push: true }) and a tap with data-push open the same page with other choices as a step of
//    its own (Back returns to the choices before); without it a choice still rewrites the entry (Back leaves the page).
// 2. Seasons: a season opened from the list is a step of its own: Back returns to the list where it was left.
// 3. Head-to-head: an opponent, and a season against him, are steps of their own; "Every opponent" steps back to the list.
// 4. The bracket's team links are 44 px tall (a thumb's tap), at 390 and 320 px.
// 5. Words: League money in a league without a cap says so without a stray full stop and says what Room and To tax are;
//    Power rankings says what its short headings mean; "salary cap" in the menu's search finds League money.
// 6. The tint of your team's rows stays on the League pages' own lists.
// 7. Blank cells (the season under way has no champion yet) sort last both ways.
import { GAME, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${!ok && extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…|being worked out/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const hash = () => ev(() => location.hash);
const back = async () => { await ev(() => history.back()); await sleep(500); await ready(); };
// A tap as a finger makes it: the element is brought into view, then touched in its middle.
const tap = async (sel) => { const b = await ev((sel) => { const e = document.querySelector(sel); if (!e) return null; e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel); if (!b) return false; await page.touchscreen.tap(b.x, b.y); await sleep(500); await ready(); return true; };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); await H.BX.open(); H.autoSeason(); H.autoSeason(); H.autoSeason(); H.playDays(12, true); H.UI.sheet = null; H.save(true); H.render(); });
await ready();
const seasons = await ev(() => window.HG.G.history.map((h) => h.s));

// ---------- 1. the kit ----------
await ev(() => window.HG.go("league/standings")); await ready();
await ev(() => window.HG.go("league/playoffs", { s: window.HG.G.history[0].s })); await ready();
const k0 = await ev(() => history.length);
await ev(() => window.HG.go("league/playoffs", { s: window.HG.G.history[1].s })); await ready();
check((await ev(() => history.length)) === k0, "a choice on the same page without push rewrites the entry (no new step)", await ev(() => history.length) + " vs " + k0);
await ev(() => window.HG.go("league/playoffs", { s: window.HG.G.history[2].s }, { push: true })); await ready();
check((await ev(() => history.length)) === k0 + 1 && (await hash()) === `#/league/playoffs?s=${seasons[2]}`, "go(id, q, { push: true }) on the same page adds a step", await hash());
await back();
check((await hash()) === `#/league/playoffs?s=${seasons[1]}`, "Back returns to the choice before it", await hash());
await back();
check((await hash()) === "#/league/standings", "and Back again leaves the page", await hash());

// ---------- 2. Seasons: list, a season, Back ----------
await ev(() => window.HG.go("league/seasons", { s: "all" })); await ready();
const row = `main tr[data-a="pg"][data-q="s=${seasons[1]}"] td:first-child`;
await page.setViewport({ width: 390, height: 520, isMobile: true, hasTouch: true }); await sleep(100);
await ev((r) => document.querySelector(r).scrollIntoView({ block: "center" }), row); await sleep(150);
const y0 = await ev(() => Math.round(scrollY));
check(await ev((r) => { const tr = document.querySelector(r).parentElement; return tr.dataset.push === "1"; }, row), "a season's row in the list opens it as a step of its own (data-push)");
await tap(row);
check((await hash()) === `#/league/seasons?s=${seasons[1]}`, "a tap on a season's row opens its page", await hash());
await back();
const atList = await ev(() => ({ h: location.hash, rows: document.querySelectorAll('main tr[data-a="pg"][data-p="league/seasons"]').length, y: Math.round(scrollY) }));
check(atList.h === "#/league/seasons" && atList.rows >= 3 && y0 > 0 && Math.abs(atList.y - y0) <= 5, "Back from the season returns to the list, scrolled where it was", JSON.stringify({ ...atList, y0 }));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await back();
check((await hash()) === "#/league/standings", "Back again leaves Seasons for the page before it", await hash());

// ---------- 3. Head-to-head: opponent, a season against him, Every opponent ----------
await ev(() => window.HG.go("league/power")); await ready();
await ev(() => window.HG.go("league/h2h", { s: "all", o: "" })); await ready();
await tap('main .tb tr[data-a="lph2h"]:nth-child(3) td:nth-child(2)');
const opp = await hash();
check(/^#\/league\/h2h\?o=\d+$/.test(opp), "a tap on an opponent opens the games against him", opp);
await tap('main .tb tr[data-a="lph2h"][data-s] td:first-child');
const oppS = await hash();
check(/^#\/league\/h2h\?s=\d+&o=\d+$/.test(oppS), "a tap on a season against him opens that season's games", oppS);
await back();
check((await hash()) === opp, "Back returns to the opponent's seasons", await hash());
await tap('main [data-a="lph2h"][data-o=""]');
check((await hash()) === "#/league/h2h", "Every opponent returns to the list", await hash());
await back();
check((await hash()) === "#/league/power", "and Back from the list leaves the page (Every opponent stepped back, it did not add a step)", await hash());

// ---------- 4. the bracket's team links ----------
for (const w of [390, 320]) {
	await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true });
	await ev((s) => window.HG.go("league/playoffs", { s }), seasons[0]); await ready();
	const h = await ev(() => [...document.querySelectorAll("main .lp-sers .lk.team")].map((b) => Math.round(b.getBoundingClientRect().height)));
	check(h.length >= 30 && Math.min(...h) >= 44, `the bracket's team links are at least 44 px tall at ${w} px`, JSON.stringify([h.length, Math.min(...h)]));
	check(await ev(() => document.documentElement.scrollWidth <= innerWidth), `the bracket fits ${w} px`);
}
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });

// ---------- 5. words ----------
await ev(() => { const H = window.HG; H.G.set = Object.assign({}, H.G.set || {}, { capType: "none", taxOver: 999 }); H.go("league/money", { s: H.G.season }); }); await ready();
let t = await ev(() => document.querySelector("main").innerText);
check(/no salary cap; there is no luxury tax\./.test(t) && !/\.;/.test(t), "League money without a cap: one plain sentence", t.slice(0, 300));
await ev(() => { const H = window.HG; H.G.set = Object.assign({}, H.G.set, { capType: "soft", taxOver: 20 }); H.go("league/money", { s: H.G.season }); }); await ready();
t = await ev(() => document.querySelector("main").innerText);
check(/Room is what is left under the cap/.test(t) && /To tax is how far below the tax line/.test(t), "League money says what Room and To tax are", t.slice(0, 400));
await ev(() => window.HG.go("league/power")); await ready();
t = await ev(() => document.querySelector("main").innerText);
check(/Rating is that strength/.test(t) && /L10 the last ten games/.test(t), "Power rankings says what Rating and L10 are", t.slice(-400));
await ev((s) => window.HG.go("league/power", { s }), seasons[1]); await ready();
t = await ev(() => document.querySelector("main").innerText);
check(/Place the place in its conference, Went how far it went/.test(t), "a past season's power rankings say what Place and Went are", t.slice(-300));
const found = await ev(async () => { document.querySelector('[data-a="menu"]').click(); await new Promise((r) => setTimeout(r, 300)); const i = document.querySelector("#navq"); i.value = "salary cap"; i.dispatchEvent(new Event("input", { bubbles: true })); await new Promise((r) => setTimeout(r, 150)); const r = [...document.querySelectorAll('.dw button[data-a="nav"]')].map((b) => b.innerText.trim().split("\n")[0]); document.querySelector('.dw [data-a="dwclose"]').click(); return r; });
check(found.includes("League money"), "the menu's search finds League money by \"salary cap\"", JSON.stringify(found));

// ---------- 7. blanks sort last ----------
// The season under way has no champion, runner-up or MVP yet: sorted by any of them, its row goes last both ways.
await ev(() => window.HG.go("league/seasons", { s: "all" })); await ready();
for (const k of ["ch", "ru", "mvp"]) for (let n = 1; n <= 2; n++) {
	const last = await ev((k) => { document.querySelector(`main .tb [data-a="tbsort"][data-k="${k}"]`).click(); const rows = [...document.querySelectorAll("main .tb table tr")].slice(1); return rows.length ? rows[rows.length - 1].children[0].innerText : ""; }, k); await sleep(60);
	check(/under way/.test(last), `Seasons sorted by ${k} (tap ${n}): the season under way, with nothing to show yet, is last`, last);
}

// ---------- 6. a style kept to its own pages ----------
// The League pages tint your team's rows in their lists; the rule must not reach lists of other screens (the draft
// board, the play-in), which had no tint before.
const tint = await ev(() => { const H = window.HG; H.go("home"); const m = document.querySelector("main"), d = document.createElement("div"); d.className = "list"; d.innerHTML = '<div class="me"><span>x</span></div><div><span>y</span></div>'; m.appendChild(d); const a = getComputedStyle(d.children[0]).backgroundColor, b = getComputedStyle(d.children[1]).backgroundColor; d.remove(); return [a, b]; });
check(tint[0] === tint[1], "a list row marked as yours outside the League pages keeps its own look", JSON.stringify(tint));
await ev((s) => window.HG.go("league/scores", { s }), seasons[0]); await ready();
await ev((s) => { const H = window.HG, u = H.LP_user ? H.LP_user(s) : H.G.userTid, g = H.LP_games(s) || [], x = g.find((r) => r.dk < 999 && (r.h === u || r.a === u)); if (x) H.go("league/scores", { s, d: x.dk }); }, seasons[0]); await ready();
const day = await ev(() => { const me = document.querySelector("main .lp-day > div.me"), other = document.querySelector("main .lp-day > div:not(.me)"); return me && other ? [getComputedStyle(me).backgroundColor, getComputedStyle(other).backgroundColor] : null; });
check(!!day && day[0] !== day[1], "Scores still tint your team's game", JSON.stringify(day));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
