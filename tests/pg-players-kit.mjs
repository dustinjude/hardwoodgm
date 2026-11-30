// Stage 30's two small changes to the shell's kit (pages.js), each on its own:
//   1. a built-in pop-up rebuilt from an address keeps the extra fields its drawing names in SHEETS[k].keep (the player
//      page's part, "sec"), and only those: anything else in the address is still dropped;
//   2. a picker with hide: true is not drawn on the page, but its value rides in the address and is checked against its
//      choices like any other (Compare's two players).
// node tests/pg-players-kit.mjs (server on PORT). Fails on the kit before Stage 30.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 300) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
const id = await ev(() => { const H = window.HG; H.newGame(2016, 9); H.playDays(5, true); H.UI.sheet = null; H.save(true); return H.G.players.find((p) => p.tid === 9).id; });
const at = async (hash) => { await page.goto(GAME + hash, { waitUntil: "networkidle2" }); await sleep(500); await settle(page); return ev(() => ({ sheet: window.HG.UI.sheet, hash: location.hash })); };

// ---------- 1. a pop-up keeps the fields its feature names ----------
let r = await at(`#/home~player:id=${id},sec=gm`);
check(r.sheet && r.sheet.k === "player" && r.sheet.id === id && r.sheet.sec === "gm", "an address with a part brings the player's page back on that part", r);
r = await at(`#/home~player:id=${id},sec=gm,x=5,cmp=3`);
check(r.sheet && Object.keys(r.sheet).sort().join() === "id,k,sec", "fields the drawing does not name are dropped", r);
r = await at(`#/home~player:id=${id},sec=nonsense`);
const on = await ev(() => (document.querySelector('.pp-secs .chip[aria-pressed="true"]') || {}).textContent);
check(r.sheet && on === "Overview", "a part the page does not know opens on Overview", [r, on]);
r = await at("#/home~player:id=1,k=evil");
check(!r.sheet || (r.sheet.k === "player" && Object.keys(r.sheet).length === 2), "k cannot be overwritten", r);
r = await at("#/home~tlog:tid=3,sec=gm");
check(r.sheet && r.sheet.k === "tlog" && r.sheet.sec === undefined, "a pop-up whose drawing names nothing keeps nothing more", r);
const kp = await ev(() => { const S = window.HG.SHEETS, was = S.tlog; S.tlog = Object.assign(() => "<p>A stand-in</p>", { keep: ["sec"] }); location.hash = "#/home~tlog:tid=3,sec=gm"; return new Promise((ok) => setTimeout(() => { const s = window.HG.UI.sheet; S.tlog = was; ok(s); }, 400)); });
check(kp && kp.k === "tlog" && kp.sec === "gm", "any built-in pop-up drawn by a feature can name fields to keep", kp);

// ---------- 2. a hidden picker ----------
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
const h = await ev(async () => {
	const H = window.HG; H.addPage({ id: "players/kittest", name: "Kit test", ord: 999, pickers: [{ k: "x", hide: true, opts: [["", "Nobody"], [5, "Five"], [7, "Seven"]], def: "" }, { k: "y", label: "Shown", opts: [["a", "A"], ["b", "B"]], def: "a" }], draw: (P) => `<section><p id="kitx">x=${P.x} y=${P.y}</p></section>` });
	H.go("players/kittest", { x: 7 }); await new Promise((ok) => setTimeout(ok, 300));
	const out = { shown: [...document.querySelectorAll('main .pg-head select[data-a="pgpick"]')].map((s) => s.dataset.k), text: document.getElementById("kitx").textContent, hash: location.hash };
	H.go("players/kittest", { x: 6 }); await new Promise((ok) => setTimeout(ok, 300)); out.bad = document.getElementById("kitx").textContent; out.hash2 = location.hash;
	return out;
});
check(h.shown.join() === "y", "a hidden picker is not drawn; the others are", h);
check(h.text === "x=7 y=a" && h.hash === "#/players/kittest?x=7", "its value reaches the page and rides in the address", h);
check(h.bad === "x= y=a" && h.hash2 === "#/players/kittest", "a value that is not among its choices falls back to the default", h);
const back = await at("#/players/kittest?x=5&y=b");
check((await ev(() => document.getElementById("kitx").textContent)) === "x=5 y=b", "a reload on such an address gives the page its value", back);

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((x) => "CHECK " + x));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
