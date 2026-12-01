// Stage 31 re-check: what the independent second pass over the League pages found and fixed.
// 1. The kit: go(id, q, { push: true }) and a tap with data-push open the same page with other choices as a step of
//    its own (Back returns to the choices before); without it a choice still rewrites the entry (Back leaves the page).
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

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
