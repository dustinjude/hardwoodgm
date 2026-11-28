// Playing on a phone (part 2 of builder 2): H8 set the lineup by tapping two players, H10 keep the screen on while a
// live or coached game plays, P7 shooting and turnovers in coach mode's box and End of Q1 / Halftime on its clock.
// The browser's screen wake lock is replaced by a stand-in that records what was asked.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const click = async (sel, n = 0) => { const ok = await ev((sel, n) => { const e = document.querySelectorAll(sel)[n]; if (!e) return false; e.click(); return true; }, sel, n); await sleep(60); return ok; };
const txt = (sel) => ev((sel) => (document.querySelector(sel)?.innerText || "").replace(/\s+/g, " "), sel);
const shot = async (name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

// A screen wake lock that records requests and releases; window.__wakeMode = "refuse" makes it refuse, as the Claude
// app's frame would. document.visibilityState can be switched with window.__setVis("hidden" | "visible").
await page.evaluateOnNewDocument(() => {
	window.__wake = []; window.__wakeMode = "ok"; window.__held = 0;
	Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request: (type) => { window.__wake.push("req:" + type); if (window.__wakeMode === "refuse") return Promise.reject(new DOMException("Not allowed here", "NotAllowedError")); const l = new EventTarget(); l.released = false; l.release = () => { if (!l.released) { l.released = true; window.__held--; window.__wake.push("rel"); l.dispatchEvent(new Event("release")); } return Promise.resolve(); }; window.__held++; return Promise.resolve(l); } } });
	let vis = "visible"; Object.defineProperty(document, "visibilityState", { configurable: true, get: () => vis });
	window.__setVis = (v) => { vis = v; document.dispatchEvent(new Event("visibilitychange")); };
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
await ev(() => { const H = window.HG; localStorage.clear(); H.UI.season = 2024; H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.playDays(6); H.UI.toast = ""; H.UI.tab = "roster"; H.render(); });

// ---------- H8: Change lineup ----------
const lineup = () => ev(() => [...document.querySelectorAll('main table tr[data-a]')].map((r) => +r.dataset.id));
check(await ev(() => window.HG.G.auto === true), "a new league starts with the coach setting the lineup");
await click('[data-a="phswap"]');
const on = await ev(() => ({ auto: window.HG.G.auto, btn: document.querySelector('main [data-a="phswap"]:not(tr)').innerText, rows: document.querySelectorAll('main tr[data-a="phswap"]').length, note: document.querySelector(".ph-swapnote")?.innerText }));
check(!on.auto && on.btn === "Done" && on.rows >= 13 && /Tap a starter, then a bench player/.test(on.note), "Change lineup takes over the lineup and makes every row swappable", JSON.stringify(on));
const L0 = await lineup(), order0 = await ev(() => window.HG.G.order.slice());
check(JSON.stringify(L0) === JSON.stringify(order0.filter((id) => L0.includes(id))), "the table shows the lineup order");
await click('main tr[data-a="phswap"]', 1);
const sel = await ev(() => ({ cls: document.querySelectorAll('main tr[data-a="phswap"]')[1].className, note: document.querySelector(".ph-swapnote").innerText }));
check(/phsel/.test(sel.cls) && /selected\. Now tap the player to swap him with/.test(sel.note), "the first tap marks the player", JSON.stringify(sel));
await shot("h8-selected");
await click('main tr[data-a="phswap"]', 7);
const L1 = await lineup(), toast1 = await txt(".toast"), saved1 = await ev(() => { const H = window.HG; return JSON.parse(localStorage.getItem(H.G.id === "1" ? "hardwoodgm1" : "hardwoodgm1:" + H.G.id) || "null")?.order?.slice(0, 8); });
check(L1[1] === L0[7] && L1[7] === L0[1] && L1.filter((x, i) => i !== 1 && i !== 7).join() === L0.filter((x, i) => i !== 1 && i !== 7).join(), "the second tap swaps the two, nobody else moves", `${L0.slice(0, 8)} -> ${L1.slice(0, 8)}`);
check(/moves into the starting five; .* goes to the bench\./.test(toast1), "the message says who starts now", toast1);
check(saved1 && saved1[1] === L0[7], "the new lineup is saved", JSON.stringify(saved1));
check(await ev(() => document.querySelectorAll("main tr")[5].classList.contains("cut")), "the line under the starting five stays under the fifth row");
await click('main tr[data-a="phswap"]', 3); await click('main tr[data-a="phswap"]', 3);
check(!(await ev(() => !!document.querySelector("tr.phsel"))) && (await lineup()).join() === L1.join(), "tapping the same player twice lets go of him");
await click('main tr[data-a="phswap"]', 9); await click('main tr[data-a="phswap"]', 8);
check(/swap places/.test(await txt(".toast")) && (await lineup())[8] === L1[9], "two bench players can trade places too", await txt(".toast"));
await click('[data-a="lsort"][data-k="pts"]', 0);
check(!(await ev(() => !!document.querySelector('main tr[data-a="phswap"]'))) && (await ev(() => !window.HG.UI.swap)), "sorting by another column ends the swapping (it works on the lineup order only)");
await click('[data-a="lsort"][data-k="lineup"]', 0); await click('[data-a="phswap"]'); await click('[data-a="phswap"]:not(tr)');
check(!(await ev(() => !!document.querySelector('main tr[data-a="phswap"]'))) && (await ev(() => window.HG.G.auto === false)), "Done ends it and the lineup stays yours");
await click('[data-a="auto"]'); check(await ev(() => window.HG.G.auto === true), "the coach can take the lineup back as before");
await click('[data-a="phswap"]'); check(await ev(() => window.HG.G.auto === false && !!window.HG.UI.swap), "Change lineup works again after that"); await click('[data-a="phswap"]:not(tr)');

// ---------- H10: keep the screen on ----------
const held = () => ev(() => window.__held);
await ev(() => { const H = window.HG, G = H.G; let n = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && n++ < 5) H.playDays(1); H.UI.tab = "home"; H.render(); window.__wake.length = 0; });
await click('[data-a="play"]'); await click('.sheet [data-a="go"][data-k="watch"]'); await sleep(1300);
check((await held()) === 1 && (await ev(() => window.__wake.join())) === "req:screen", "watching a game live keeps the screen on", await ev(() => window.__wake.join()));
await click('[data-a="liveskip"]'); await sleep(1200);
check((await held()) === 0, "it lets go when the game is over", await ev(() => window.__wake.join()));
await click('.shbar [data-a="close"]');
await ev(() => { const H = window.HG, G = H.G; let n = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && n++ < 5) H.playDays(1); H.startCoach(false); window.__wake.length = 0; });
await sleep(1200); check((await held()) === 0, "coach mode before Start: no lock (the game is not running)");
await click('[data-a="cgo"]'); await sleep(1200); check((await held()) === 1, "coach mode running: the screen stays on");
await click('[data-a="cgo"]'); await sleep(1200); check((await held()) === 0, "paused: normal auto-lock again", await ev(() => window.__wake.join()));
await click('[data-a="cgo"]'); await sleep(1200);
await ev(() => window.__setVis("hidden")); await sleep(300);
const away = await ev(() => ({ paused: window.HG.UI.coach.paused, held: window.__held }));
await ev(() => window.__setVis("visible")); await sleep(300);
const back = await ev(() => ({ msg: document.querySelector(".sheet p.note b")?.innerText, btn: document.querySelector('[data-a="cgo"]').innerText, held: window.__held }));
check(away.paused && away.held === 0 && /Paused while you were away/.test(back.msg) && back.btn === "Resume" && back.held === 0, "switching away pauses a coached game and lets the screen go; coming back says so", JSON.stringify({ away, back }));
await shot("h10-away");
await click('[data-a="cgo"]'); await sleep(1200); check((await held()) === 1, "Resume keeps the screen on again");
await ev(() => window.__setVis("hidden")); await ev(() => window.__setVis("visible")); await click('[data-a="cgo"]'); await sleep(1200);
check((await held()) === 1, "after coming back, the lock is asked for again (the browser drops it while hidden)", await ev(() => window.__wake.join()));
await click('.shbar [data-a="close"]'); await sleep(1300);
check((await held()) === 0 && (await ev(() => window.HG.UI.coach.done)), "Sim to the end: the game finishes and the lock goes");
await click('.shbar [data-a="close"]');
// A frame that refuses: no errors and no asking every second.
await ev(() => { window.__wakeMode = "refuse"; const H = window.HG, G = H.G; let n = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && n++ < 5) H.playDays(1); window.__wake.length = 0; H.render(); });
await click('[data-a="play"]'); await click('.sheet [data-a="go"][data-k="watch"]'); await sleep(3200);
check((await ev(() => window.__wake.length)) === 1, "where the screen lock is refused, the game plays on and asks once", await ev(() => window.__wake.join()));
await click('[data-a="liveskip"]'); await click('.shbar [data-a="close"]');

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
