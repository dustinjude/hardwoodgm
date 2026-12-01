// Stage 33a (A2): the draft class on the table kit. The Draft page was 8.9 screens and Scouting 6.4 because every
// prospect was one long table; now it is a kit table (ten a page, 25, 50 or all; search; headings that sort). Checked:
// the page lengths, every sort (rank, potential, overall, age), the position chips, the search box, each row's words,
// a tap that opens the prospect, drafting from the list on your pick, and 320 px.
// node tests/fx-screens-prospects.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep, tblSort, tblFind } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// The rows on the page: the prospect behind each, and the numbers the row shows.
const rows = () => ev(() => { const G = window.HG.G; return [...document.querySelectorAll("main .tb tr[data-a='player']")].map((r) => { const p = G.players.find((x) => x.id === +r.dataset.id), td = [...r.querySelectorAll("td")].map((c) => c.innerText.trim()); return { id: p.id, n: p.n, tid: p.tid, pos: p.pos, ovr: p.ovr, pot: p.pot, born: p.born, rank: +td[1], sOvr: +td[2], sPot: +td[3], sAge: +td[4], text: td[0] }; }); });
const screens = () => ev(() => +(document.documentElement.scrollHeight / innerHeight).toFixed(2));
const all = async () => { await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(60); };
const desc = (l, k) => l.every((x, i) => !i || l[i - 1][k] >= x[k]);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { try { localStorage.removeItem("hardwoodgm:pages"); } catch (e) { /* ignore */ } const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.playDays(3, true); H.UI.sheet = null; H.UI.toast = ""; H.go("players/draft"); }); await settle(page);
const nPros = await ev(() => window.HG.G.players.filter((p) => p.tid === -2).length);

// ---------- Scouting ----------
let r = await rows();
check(await ev(() => !!document.querySelector('main [data-tb="pp-pr-scout"]')) && r.length === 10 && r.every((x) => x.tid === -2), "Scouting: the class is a kit table, ten prospects a page", r.length);
check(r.map((x) => x.rank).join() === "1,2,3,4,5,6,7,8,9,10", "it opens in your scouts' order", r.map((x) => x.rank));
check((await screens()) < 2.6, "Scouting is under 2.6 screens long (it was 6.4)", await screens());
check(r.every((x) => x.sOvr === x.ovr && x.sPot === x.pot && x.sAge === 2026 - x.born && x.text.includes(x.n) && /projected|may go undrafted/.test(x.text) && x.text.includes(x.pos)), "each row: name, position, where he would go, age, overall, potential", r[0]);
check(/1–10 of/.test(await ev(() => document.querySelector("main .tb-foot").innerText)) && (await ev(() => document.querySelector("main .tb-foot .tb-n").innerText)).endsWith("of " + nPros), "the count under the table is the whole class", nPros);
await all(); r = await rows();
check(r.length === nPros && r.every((x, i) => x.rank === i + 1), "Rows: All shows every prospect, in rank order", [r.length, nPros]);
await tblSort(page, "pot"); r = await rows(); check(desc(r, "pot"), "tap Pot: highest potential first");
await tblSort(page, "pot"); r = await rows(); check(desc(r.slice().reverse(), "pot"), "tap Pot again: the order turns round");
await tblSort(page, "ovr"); r = await rows(); check(desc(r, "ovr"), "tap Ovr: best now first");
await tblSort(page, "age"); r = await rows(); check(desc(r, "born"), "tap Age: youngest first");
await tblSort(page, "rank"); r = await rows(); check(r.every((x, i) => x.rank === i + 1), "tap Rank: back to your scouts' order");
await ev(() => document.querySelector('main [data-a="lpos"][data-l="scout"][data-k="C"]').click()); await settle(page); r = await rows();
check(r.length > 0 && r.every((x) => x.pos.includes("C")) && r.length === await ev(() => window.HG.G.players.filter((p) => p.tid === -2 && p.pos.includes("C")).length), "the Centers chip shows every center and only centers", r.length);
await ev(() => document.querySelector('main [data-a="lpos"][data-l="scout"][data-k=""]').click()); await settle(page);
const who = (await rows())[14];
await tblFind(page, who.n.split(" ").pop()); r = await rows(); check(r.length >= 1 && r.some((x) => x.id === who.id) && r.every((x) => x.n.toLowerCase().includes(who.n.split(" ").pop().toLowerCase())), "the search box finds a prospect by name, and he keeps his rank", r.map((x) => x.n));
check(r.find((x) => x.id === who.id).rank === who.rank, "a found prospect keeps his rank");
await ev((id) => document.querySelector(`main .tb tr[data-id="${id}"]`).click(), who.id); await sleep(300); await settle(page);
check(await ev((id) => { const s = window.HG.UI.sheet; return !!s && s.k === "player" && s.id === id; }, who.id), "a tap opens the prospect's page");
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); }); await tblFind(page, "");
check(await ev(() => [...document.querySelectorAll("main .tb .thb, main .tb-q, main .tb-per select, main .tb-p, main .sortbar .chip")].every((e) => e.getBoundingClientRect().height >= 36)) && await ev(() => [...document.querySelectorAll("main .tb tr[data-a='player']")].every((e) => e.getBoundingClientRect().height >= 44)), "rows are at least 44 px tall");

// ---------- the draft ----------
await ev(() => { const H = window.HG; for (let i = 0; i < 12 && H.G.phase === "regular"; i++) { H.playDays(40, true); H.UI.sheet = null; } H.playPlayoffs("all"); H.UI.sheet = null; H.UI.toast = ""; H.go("players/draft"); }); await settle(page);
check((await screens()) < 5.5, "the Draft page is under 5.5 screens long (it was 8.9)", await screens());
r = await rows(); const left = await ev(() => window.HG.G.players.filter((p) => p.tid === -2).length);
check(await ev(() => !!document.querySelector('main [data-tb="pp-pr-draft"]')) && r.length === 10 && r[0].rank === 1, "the Draft's prospects are a kit table too, best first");
check((await ev(() => document.querySelector("main .tb-foot .tb-n").innerText)).endsWith("of " + left), "it counts everyone left", left);
await ev(() => document.querySelector('main [data-a="draftnext"]').click()); await settle(page);
const gone = await ev(() => window.HG.G.draft.log[0]); r = await rows();
check(!r.some((x) => x.id === gone.id) && (await ev(() => document.querySelector("main .tb-foot .tb-n").innerText)).endsWith("of " + (left - 1)), "a drafted prospect leaves the table", gone);
await ev(() => { const H = window.HG; if (!H.G.draft.order.slice(H.G.draft.i).includes(H.G.userTid)) { H.G.draft.order[H.G.draft.i + 2] = H.G.userTid; } }); // (a league where the Lakers hold no pick: give them one)
await ev(() => document.querySelector('main [data-a="simdraft"][data-k="1"]').click()); await sleep(300); await settle(page);
await ev(() => { if (window.HG.UI.sheet) { window.HG.UI.sheet = null; window.HG.render(); } }); await settle(page);
check(await ev(() => { const d = window.HG.G.draft; return d.order[d.i] === window.HG.G.userTid; }), "Go to my pick stops on your pick");
await tblSort(page, "pot"); r = await rows(); const pick = r[2], at = await ev(() => window.HG.G.draft.i);
await ev((id) => document.querySelector(`main .tb tr[data-id="${id}"]`).click(), pick.id); await sleep(300); await settle(page);
check(await ev(() => !!document.querySelector('.sheet [data-a="draft"]')), "on your pick a tap on a prospect offers Draft");
await ev(() => document.querySelector('.sheet [data-a="draft"]').click()); await sleep(300); await settle(page);
check(await ev((id, at) => { const G = window.HG.G, p = G.players.find((x) => x.id === id); return p.tid === G.userTid && G.draft.i === at + 1; }, pick.id, at), "he is drafted to your team and the draft moves on");
await ev(() => { if (window.HG.UI.sheet) { window.HG.UI.sheet = null; window.HG.render(); } }); await settle(page); r = await rows();
check(!r.some((x) => x.id === pick.id) && desc(r, "pot"), "the table keeps its sort and drops him");
await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await ev(() => window.HG.render()); await settle(page);
check(await ev(() => document.documentElement.scrollWidth <= innerWidth + 1), "at 320 px the page is not wider than the screen");

console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
