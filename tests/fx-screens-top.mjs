// Stage 33a (A4): a page's table starts higher. The see-also line is under the page, not over the table; the search
// box is behind a Find button in the table's first heading (it opens above the table, takes the keyboard, and stays
// open while it holds words); Rows on a page is under the table, next to the count; a page's name that only repeats
// the pressed chip is out of sight. Checked: where the first row sits on the pages that lost 100 px, every tap target
// in the head and the kit at 44 px, Find in full, Rows under the table, see-also links, 320 px.
// node tests/fx-screens-top.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep, tblFind } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const go = async (id, q) => { await ev((id, q) => window.HG.go(id, q), id, q || null); await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 6000 }).catch(() => {}); await settle(page); };
const firstRow = () => ev(() => { const r = document.querySelector("main .tb table tr:nth-child(2)"); return r ? Math.round(r.getBoundingClientRect().top + scrollY) : null; });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { try { localStorage.removeItem("hardwoodgm:pages"); } catch (e) { /* ignore */ } const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.playDays(30, true); H.UI.sheet = null; H.UI.toast = ""; H.render(); }); await settle(page);

// ---------- where the first row sits (before: Player stats 395, Standings 381, Leaders 350, Team stats 393, Records 311) ----------
const WAS = { "stats/players": 395, "stats/ratings": 395, "stats/leaders": 350, "stats/teams": 393, "stats/records": 311, "stats/injuries": 395, "league/standings": 381, "league/power": 341, "league/news": 409, "team/players": 395, "team/games": 437 };
const now = {}; for (const id of Object.keys(WAS)) { await go(id); now[id] = await firstRow(); }
check(Object.keys(WAS).every((id) => now[id] != null && WAS[id] - now[id] >= 80), "the first row is at least 80 px higher on each of these pages", Object.keys(WAS).map((id) => `${id} ${WAS[id]}>${now[id]}`).join(", "));
console.log("    " + Object.keys(WAS).map((id) => `${id} ${WAS[id]} -> ${now[id]}`).join(", "));

// ---------- the head of the page ----------
await go("stats/players");
let h = await ev(() => { const head = document.querySelector("main .pg-head"), nm = head.querySelector(".pg-name"), also = document.querySelector("main .pg-also"), tb = document.querySelector("main .tb"), r = nm.getBoundingClientRect(); return { name: nm.innerText, nameW: Math.round(r.width), chip: (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText, alsoIn: !!head.querySelector(".pg-also"), alsoAfter: !!(also && (tb.compareDocumentPosition(also) & 4)), links: also ? [...also.querySelectorAll(".lk")].map((b) => b.innerText.trim()) : [], small: [...document.querySelectorAll("main .pg-head button, main .pg-head .pk-v, main .tb .thb, main .tb-find, main .tb-foot select, main .tb-foot button")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height < 43.5; }).map((e) => e.className + " " + Math.round(e.getBoundingClientRect().height)) }; });
check(!h.alsoIn && h.alsoAfter && h.links.length >= 3, "See also is under the table, with its links", h);
check(/player stats/i.test(h.name) && h.nameW <= 1 && /player stats/i.test(h.chip), "the page's name is out of sight when the pressed chip says it (still on the page for a screen reader)", h);
check(!h.small.length, "pickers, headings, Find, Rows and the page buttons are 44 px tall", h.small);
await ev(() => document.querySelector('main .pg-also .lk[data-p="stats/leaders"]').click()); await sleep(450); await settle(page);
check(await ev(() => /stats\/leaders/.test(location.hash)), "a see-also link still goes to its page");
await go("league/teams"); h = await ev(() => ({ w: Math.round(document.querySelector("main .pg-name").getBoundingClientRect().width), name: document.querySelector("main .pg-name").innerText, chip: document.querySelector('main > .subnav .chip[aria-pressed="true"]').innerText }));
check(h.w > 50 || h.name.toLowerCase() === h.chip.toLowerCase(), "a name that says more than its chip stays in sight", h);

// ---------- Find ----------
await go("stats/players");
const st = () => ev(() => { const tb = document.querySelector("main .tb"), bar = tb.querySelector(".tb-bar"), q = tb.querySelector(".tb-q"), f = tb.querySelector(".tb-find"); return { bar: bar ? Math.round(bar.getBoundingClientRect().height) : -1, find: !!f, open: f ? f.getAttribute("aria-expanded") : "", inHead: !!(f && f.closest("th") && f.closest("tr").querySelector("th") === f.closest("th")), focus: document.activeElement === q, q: q ? q.value : null, rows: tb.querySelectorAll("tr[data-a]").length, count: (tb.querySelector(".tb-n") || {}).innerText || "", per: !!tb.querySelector(".tb-foot select[data-a='tbper']"), perBar: !!tb.querySelector(".tb-bar select") }; });
let s = await st();
check(s.bar === 0 && s.find && s.inHead && s.open === "false" && s.rows === 10, "the search box is shut; Find is in the table's first heading", s);
check(s.per && !s.perBar, "Rows on a page is under the table, next to the count", s);
await page.tap("main .tb .tb-find"); await sleep(200); s = await st();
check(s.bar >= 44 && s.open === "true" && s.focus, "a tap on Find opens the box above the table and gives it the keyboard", s);
await page.keyboard.type("lebron"); await sleep(200); s = await st();
check(s.q === "lebron" && s.rows === 1 && /^1–1 of 1/.test(s.count) && s.focus, "typing filters the table and the box keeps the keyboard", s);
await go("stats/leaders"); await go("stats/players"); s = await st();
check(s.bar >= 44 && s.q === "lebron" && s.rows === 1, "the box stays open while it holds words, also after leaving the page and coming back", s);
await page.tap("main .tb .tb-find"); await sleep(200); s = await st();
check(s.bar === 0 && s.q === "" && s.rows === 10 && s.open === "false", "a second tap on Find shuts the box and clears the words", s);
await tblFind(page, "zzzzqq"); await sleep(100); s = await st();
check(s.bar >= 44 && s.rows === 0 && /Nothing here matches/.test(await ev(() => document.querySelector("main .tb").innerText)), "when nothing matches the box is there to change the words", s);
await tblFind(page, ""); await sleep(100);
await ev(() => { const x = document.querySelector('main .tb-foot select[data-a="tbper"]'); x.value = "25"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(100); s = await st();
check(s.rows === 25 && /^1–25 of/.test(s.count), "Rows: 25 from under the table", s);
await ev(() => { const x = document.querySelector('main .tb-foot select[data-a="tbper"]'); x.value = "10"; x.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(100);
// a short table has no Find; All players (a page for finding) keeps its box open
await go("league/seasons"); s = await ev(() => ({ find: !!document.querySelector("main .tb .tb-find"), th: Math.round(document.querySelector("main .tb th").getBoundingClientRect().height) }));
check(!s.find && s.th <= 46, "a table of ten rows or fewer has no Find, and its heading is one line", s);
await go("players/all"); s = await st(); check(s.bar >= 44 && !s.find, "All players keeps its search box open", s);

// ---------- 320 px ----------
await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const narrow = {}; for (const id of ["stats/players", "league/standings", "players/fa", "team/players"]) { await go(id); narrow[id] = await ev(() => ({ wide: document.documentElement.scrollWidth > innerWidth + 1, th: Math.round((document.querySelector("main .tb th") || document.body).getBoundingClientRect().height) })); }
check(Object.values(narrow).every((x) => !x.wide && x.th <= 46), "at 320 px no page is wider than the screen and the headings stay on one line", narrow);

// (re-check) With See also under the table, Power rankings had two lines of links one under the other, Team stats in both.
const two = []; for (const id of await ev(() => window.HG.PAGES.map((p) => p.id))) { await ev((id) => window.HG.go(id), id); await settle(page); const r = await ev(() => { const ls = [...document.querySelectorAll("main .pg-also")], names = ls.flatMap((l) => [...l.querySelectorAll(".lk")].map((b) => b.innerText.trim())); return { n: ls.length, twice: names.filter((x, i) => names.indexOf(x) !== i) }; }); if (r.n > 1 || r.twice.length) two.push([id, r]); }
check(!two.length, "no page has two lines of links, or the same link twice", two);
await ev(() => window.HG.go("league/power")); await settle(page);
const pw = await ev(() => [...document.querySelectorAll("main .pg-also .lk")].map((b) => b.dataset.p));
check(pw.includes("stats/teams") && pw.includes("stats/injuries"), "Power rankings still links to Team stats and Injuries", pw);
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
