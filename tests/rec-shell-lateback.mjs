// Stage 28b follow-up: the browser's answer to the game's own step back can come late on a busy phone.
// Closing a pop-up steps back off its history entry (history.back(), answered a moment later). The shell used to
// stop waiting after 0.6 s and write the address again; a pop-up opened in that time was then closed by the late
// step back. Now it keeps waiting while the browser is still on the pop-up's entry, and gives up only after about 4 s.
// 1. An answer on time: close a pop-up, open another at once: it stays, one entry.
// 2. An answer 0.9 s and 2.5 s late: the same.
// 3. An answer that never comes (a refused call): the pop-up stays, nothing breaks, and the address catches up.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, 9); H.playDays(5); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await settle(page);
const ids = await ev(() => window.HG.G.players.filter((p) => p.tid === window.HG.G.userTid).slice(0, 2).map((p) => p.id));
const state = () => ev(() => ({ sheet: !!document.querySelector(".sheet"), id: window.HG.UI.sheet && window.HG.UI.sheet.id, hash: location.hash, len: history.length, o: !!(history.state && history.state.o) }));
// delay: ms the browser takes to step back; -1: it never does.
const setBack = (delay) => ev((d) => { if (!window.__ob) window.__ob = history.back.bind(history); history.back = d < 0 ? () => {} : d ? () => setTimeout(window.__ob, d) : window.__ob; }, delay);

for (const delay of [0, 900, 2500]) {
	await setBack(delay);
	await ev((id) => { window.HG.act("player", { id: String(id) }); }, ids[0]); await sleep(400);
	const a = await state();
	await ev(() => { document.querySelector('.sheet [data-a="close"]').click(); }); await sleep(100);
	await ev((id) => { window.HG.act("player", { id: String(id) }); }, ids[1]); await sleep(delay + 1500);
	const b = await state();
	check(a.sheet && b.sheet && b.id === ids[1] && b.hash === `#/home~player:id=${ids[1]}` && b.o && b.len === a.len, `a step back answered after ${delay} ms: the pop-up opened meanwhile stays, on one entry`, JSON.stringify({ a, b }));
	await ev(() => { document.querySelector('.sheet [data-a="close"]').click(); }); await sleep(delay + 1200);
	const c = await state();
	check(!c.sheet && c.hash === "#/home" && !c.o, `after ${delay} ms: closing it leaves the page with its own address`, JSON.stringify(c));
}

await setBack(-1);
await ev((id) => { window.HG.act("player", { id: String(id) }); }, ids[0]); await sleep(400);
await ev(() => { document.querySelector('.sheet [data-a="close"]').click(); }); await sleep(100);
await ev((id) => { window.HG.act("player", { id: String(id) }); }, ids[1]); await sleep(1500);
const mid = await state();
check(mid.sheet && mid.id === ids[1], "a step back that never comes: the pop-up opened meanwhile is on screen", JSON.stringify(mid));
await sleep(4200);
const end = await state();
check(end.sheet && end.id === ids[1] && end.hash === `#/home~player:id=${ids[1]}`, "and after the wait the address names it", JSON.stringify(end));
await setBack(0);
await ev(() => { document.querySelector('.sheet [data-a="close"]').click(); }); await sleep(900);
const fin = await state();
check(!fin.sheet && fin.hash === "#/home", "with the browser answering again, closing works as before", JSON.stringify(fin));

console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
