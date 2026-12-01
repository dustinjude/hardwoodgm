// Stage 32's one change to the shell's kit (pages.js, PG_query): the built-in roster had no pickers, so its address
// carried only another team ("t=5"). Once a page draws team/roster with pickers of its own (a season, a view), those
// pickers write the address and come back from it, like any other page's; while the roster has no drawing of its own the
// address is as before. node tests/pg-team-kit.mjs (server on PORT). Fails on the kit before Stage 32.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 300) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { localStorage.clear(); const H = window.HG; H.newGame(2016, 9); H.playDays(3, true); H.UI.sheet = null; H.save(true); });

// A page of the test's own takes the roster's place: a team picker and a view picker of three choices.
const install = () => ev(() => {
	const H = window.HG;
	H.addPage({ id: "team/roster", name: "Roster", nav: false, pickers: ["team", { k: "x", label: "Which view", opts: [["a", "First view"], ["b", "Second view"], ["c", "Third view"]], def: "a" }],
		draw: (P) => `<section id="kt">team ${P.t} view ${P.x}</section>` });
});
// The roster as the shell had it: no drawing of its own.
const builtIn = () => ev(() => { const H = window.HG, i = H.PAGES.findIndex((p) => p.id === "team/roster"); H.PAGES[i] = Object.assign({}, H.PAGES[i], { draw: undefined, pickers: undefined }); });

await builtIn();
await ev(() => { const H = window.HG; H.go("team/roster"); }); await settle(page);
let r = await ev(() => ({ hash: location.hash, t: window.HG.UI.viewTid }));
check(r.hash === "#/team/roster", "the built-in roster: your team's address has nothing after it", r);
await ev(() => { const H = window.HG; H.UI.viewTid = 4; H.render(); }); await sleep(100);
r = await ev(() => location.hash);
check(r === "#/team/roster?t=4", "the built-in roster: another team's address carries only the team, as before", r);

await install();
await ev(() => { const H = window.HG; H.go("team/roster", { t: 4, x: "b" }); }); await settle(page);
r = await ev(() => ({ hash: location.hash, txt: (document.querySelector("#kt") || {}).innerText, t: window.HG.UI.viewTid }));
check(r.hash === "#/team/roster?t=4&x=b" && r.txt === "team 4 view b" && r.t === 4, "a roster drawn by a page: the team and the page's own picker are in the address", r);
await ev(() => { const s = document.querySelector('main select[data-a="pgpick"][data-k="x"]'); s.value = "c"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(150);
r = await ev(() => ({ hash: location.hash, txt: (document.querySelector("#kt") || {}).innerText }));
check(r.hash === "#/team/roster?t=4&x=c" && r.txt === "team 4 view c", "changing its picker rewrites the address", r);
await page.reload({ waitUntil: "networkidle2" }); await sleep(500); await install(); await ev(() => { const H = window.HG; H.PG_Q["team/roster"] = {}; location.hash = "#/team/roster?t=6&x=b"; }); await sleep(300); await settle(page);
r = await ev(() => ({ hash: location.hash, txt: (document.querySelector("#kt") || {}).innerText, t: window.HG.UI.viewTid }));
check(r.txt === "team 6 view b" && r.t === 6, "an address with the picker brings the page back on it", r);
await ev(() => { const H = window.HG; H.go("team/roster", { t: H.G.userTid, x: "a" }); }); await settle(page);
r = await ev(() => location.hash);
check(r === "#/team/roster", "your team with every picker on its default: nothing after the address", r);

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
