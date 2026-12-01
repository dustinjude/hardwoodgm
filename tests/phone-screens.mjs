// Everyday screens on a phone (part 2 of builder 2): H12 the Playoffs tab text, H9 no zoom into fields and finger-size
// chips, P11 pop-ups that slide up once, H7 Close and Back at the top of every pop-up, H6 narrow name column on the
// roster and free-agent tables, P9 tappable players and a Team row in box scores.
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

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
await ev(() => { const H = window.HG; localStorage.clear(); H.UI.season = 2024; H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); H.playDays(8); H.UI.toast = ""; H.UI.tab = "home"; H.render(); });

// ---------- H12: the Playoffs tab during the regular season ----------
await click('[data-a="tab"][data-k="league"]'); await click('[data-a="league"][data-k="playoffs"]');
const po = await txt("main section");
check(/The top 8 teams in each conference qualify/.test(po) && /From 2020-21 on, seeds seven to ten play in first/.test(po) && !/\$\{|opt\(/.test(po), "League > Playoffs reads as a sentence, not code", po);

// ---------- H9: fields at 16px (no zoom on iPhone), chips and sort headers a fingertip tall ----------
await click('[data-a="tab"][data-k="stats"]'); await click('main > .subnav [data-a="stats"][data-k="ratings"]');
const sizes = await ev(() => { const fs = (e) => (e ? parseFloat(getComputedStyle(e).fontSize) : 0), h = (sel) => Math.min(...[...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().height)); return { search: fs(document.querySelector("main .tb-q")), pick: Math.min(...[...document.querySelectorAll("main .pk select, main .tb-per select")].map(fs)), chip: h("main .chip"), thb: h("main .thb") }; });
check(sizes.search >= 16 && sizes.pick >= 16, "the player search box and the pickers have 16px text (no zoom on an iPhone)", JSON.stringify(sizes));
check(sizes.chip >= 44 && sizes.thb >= 44, "chips and tappable column headers are at least 44px tall", JSON.stringify(sizes));
await click('[data-a="tab"][data-k="moves"]'); await click('[data-a="moves"][data-k="trade"]');
const sel = await ev(() => [...document.querySelectorAll("select")].map((e) => parseFloat(getComputedStyle(e).fontSize)));
check(sel.length && sel.every((x) => x >= 16), "the trade team picker has 16px text", JSON.stringify(sel));

// ---------- P11: a pop-up slides up when it opens, and stays still while tapping inside ----------
await click('[data-a="tab"][data-k="roster"]'); await click('[data-a="strat"]');
const anim0 = await ev(() => { const s = document.querySelector(".sheet"); return { still: s.classList.contains("still"), name: getComputedStyle(s).animationName }; });
await click('.sheet [data-a="stset"]', 1);
const anim1 = await ev(() => { const s = document.querySelector(".sheet"); return { still: s.classList.contains("still"), name: getComputedStyle(s).animationName }; });
check(!anim0.still && anim0.name === "up", "the strategy pop-up slides up when it opens", JSON.stringify(anim0));
check(anim1.still && anim1.name === "none", "tapping a chip inside it does not replay the slide", JSON.stringify(anim1));
await click('.shbar [data-a="close"]');
check(!(await ev(() => !!document.querySelector(".sheet"))), "Close in the top bar closes the pop-up");

// ---------- H7: Close at the top, Back to the pop-up it came from ----------
await click('[data-a="tab"][data-k="home"]'); await click('main [data-a="box"]');
const bar0 = await ev(() => ({ close: !!document.querySelector('.shbar [data-a="close"]'), back: !!document.querySelector('.shbar [data-a="shback"]'), first: document.querySelector(".sheet").firstElementChild.className }));
check(bar0.close && !bar0.back && bar0.first === "shbar", "a box score opened from Home has Close at the top and no Back", JSON.stringify(bar0));
await ev(() => { document.querySelector(".sheet").scrollTop = 260; });
const barTop = await ev(() => { const s = document.querySelector(".sheet").getBoundingClientRect(), b = document.querySelector(".shbar").getBoundingClientRect(); return Math.round(b.top - s.top); });
check(barTop >= 0 && barTop <= 6, "the top bar stays in place while the pop-up scrolls", "bar " + barTop + "px below the sheet's top");
await shot("h7-box");
const boxTitle = await txt(".sheet h2");
const who = await ev(() => { const r = document.querySelectorAll('.sheet tr[data-a="player"]')[2]; const n = r.querySelector(".nm").innerText; r.click(); return n; }); await sleep(60);
const pl = await ev(() => ({ k: window.HG.UI.sheet.k, h2: document.querySelector(".sheet h2").innerText, back: !!document.querySelector('.shbar [data-a="shback"]') }));
check(pl.k === "player" && pl.h2.toUpperCase().includes(who.toUpperCase()) && pl.back, "P9: tapping a player in your own box score opens his page, with Back", JSON.stringify(pl));
await shot("h7-player-back");
await click('.shbar [data-a="shback"]');
const back = await ev(() => ({ k: window.HG.UI.sheet.k, y: document.querySelector(".sheet").scrollTop, back: !!document.querySelector('.shbar [data-a="shback"]') }));
check(back.k === "box" && back.y === 260 && !back.back && (await txt(".sheet h2")) === boxTitle, "Back returns to the same box score at the same place", JSON.stringify(back));
// Two levels: box > player > results > box of another game > Back > Back > Back.
await click('.sheet tr[data-a="player"]', 0); await click('.sheet .pp-secs [data-k="gm"]'); await click('.sheet [data-a="gbox"]', 0); // (Stage 30: his games are the Games part of his page)
const depth = await ev(() => window.HG.UI.shStack.length);
await click('.shbar [data-a="shback"]'); const k1 = await ev(() => window.HG.UI.sheet.k); await click('.shbar [data-a="shback"]'); const k2 = await ev(() => window.HG.UI.sheet.k);
check(depth === 2 && k1 === "player" && k2 === "box", "Back walks back through each pop-up in turn", `${depth} deep, then ${k1}, ${k2}`);
await click('.veil'); check(!(await ev(() => !!document.querySelector(".sheet"))) && (await ev(() => window.HG.UI.shStack.length)) === 0, "tapping outside closes it and forgets the trail");
// A pop-up opened from the main screen never has Back, even right after another one closed.
await click('[data-a="sched"]'); check(!(await ev(() => !!document.querySelector('.shbar [data-a="shback"]'))), "a pop-up opened from a screen has no Back");
await click('.shbar [data-a="close"]');
// The Play sheet is a menu: a game watched from it has Close only.
await ev(() => { const H = window.HG, G = H.G; let n = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && n++ < 5) H.playDays(1); H.render(); });
await click('[data-a="play"]'); await click('.sheet [data-a="go"][data-k="watch"]'); await sleep(100);
const live = await ev(() => ({ k: window.HG.UI.sheet.k, back: !!document.querySelector('.shbar [data-a="shback"]'), close: document.querySelector('.shbar [data-a="close"]')?.innerText }));
check(live.k === "live" && !live.back && live.close === "Close", "a live game has Close at the top and no Back to the Play menu", JSON.stringify(live));
await click('.shbar [data-a="close"]');
await ev(() => { const H = window.HG, G = H.G; let n = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && n++ < 5) H.playDays(1); H.startCoach(false); });
const coach = await ev(() => ({ top: document.querySelector('.shbar [data-a="close"]')?.innerText, veil: document.querySelector(".veil").hasAttribute("data-a") }));
check(coach.top === "Sim to the end" && !coach.veil, "coach mode's top button keeps its Sim to the end meaning", JSON.stringify(coach));
await click('.shbar [data-a="close"]'); await sleep(100);
const done = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, done: window.HG.UI.coach && window.HG.UI.coach.done }));
check(done.k === "coach" && done.done, "and it sims the game to the end", JSON.stringify(done));
await click('.sheet [data-a="box"]'); await click('.shbar [data-a="shback"]');
check((await ev(() => window.HG.UI.sheet.k)) === "coach", "box score from a finished coached game: Back returns to the final score");
await click('.shbar [data-a="close"]');

// ---------- P9: a Team row in both box scores ----------
const tot = await ev(() => { const H = window.HG, G = H.G, i = G.log.length - 1, g = G.log[i]; H.UI.sheet = { k: "box", i }; H.render(); const rows = [...document.querySelectorAll(".sheet tr.tot")].map((r) => [...r.children].map((c) => c.innerText.replace(/\s+/g, " "))); return { rows, us: g.us, them: g.them, reb: g.b[0].reduce((a, r) => a + r[3], 0), to: g.b[0].reduce((a, r) => a + (r[14] || 0), 0) }; });
check(tot.rows.length === 2 && +tot.rows[0][2] === tot.us && +tot.rows[1][2] === tot.them && +tot.rows[0][3] === tot.reb && /FG \d+\.\d% · 3P \d+\.\d% · FT \d+\.\d% · \d+ TO/.test(tot.rows[0][0]) && tot.rows[0][0].includes(tot.to + " TO"), "your box score: a Team row per team adds up points, rebounds, shooting and turnovers", JSON.stringify(tot.rows[0]));
const gt = await ev(async () => { const H = window.HG, G = H.G, dk = Math.max(...Object.keys(G.sc).map(Number).filter((d) => d < 999)), sc = G.sc[dk][0]; H.bxNeed(); for (let k = 0; k < 40 && !(H.BX.day(dk) || [])[0]; k++) { await new Promise((r) => setTimeout(r, 50)); H.bxNeed(); } H.UI.sheet = { k: "gbox", d: dk, i: 0, id: dk + "-0" }; H.render(); return { n: document.querySelectorAll(".sheet tr.tot").length, pts: [...document.querySelectorAll(".sheet tr.tot")].map((r) => +r.children[2].innerText), sc: [sc[3], sc[2]] }; });
check(gt.n === 2 && gt.pts[0] === gt.sc[0] && gt.pts[1] === gt.sc[1], "League > Scores box score has the Team rows too", JSON.stringify(gt));
await shot("p9-box");
// Older box rows (no id, no turnovers): plain rows and a Team row without turnovers, no errors.
const old = await ev(() => { const H = window.HG, G = H.G, i = G.log.length - 1, g = G.log[i], keep = g.b; g.b = keep.map((ln) => ln.map((r) => r.slice(0, 13))); H.UI.sheet = { k: "box", i }; H.render(); const out = { taps: document.querySelectorAll('.sheet tr[data-a="player"]').length, team: document.querySelector(".sheet tr.tot td").innerText.replace(/\s+/g, " ") }; g.b = keep; H.UI.sheet = null; H.render(); return out; });
check(old.taps === 0 && /^Team FG/.test(old.team) && !/TO/.test(old.team), "a box score from an older save still shows, with a Team row", JSON.stringify(old));

// ---------- H6: the name column stays under half the screen ----------
for (const [what, setup] of [["your roster", () => { window.HG.UI.tab = "roster"; window.HG.UI.viewTid = null; }], ["another team's roster", () => { window.HG.UI.tab = "roster"; window.HG.UI.viewTid = 3; }], ["free agents", () => { window.HG.UI.tab = "moves"; window.HG.UI.moves = "fa"; }]]) {
	await ev(setup); await ev(() => window.HG.render());
	const m = await ev(() => { const t = document.querySelector("main table"), td = t.querySelector('tr[data-a="player"] td'), hs = [...t.querySelectorAll("tr:first-child th")].map((h) => [h.innerText.replace(/[^A-Za-z]/g, ""), Math.round(h.getBoundingClientRect().right)]); return { first: Math.max(...[...t.querySelectorAll('tr[data-a="player"] td:first-child')].map((c) => c.getBoundingClientRect().width)), hs, commas: [...t.querySelectorAll(".sub")].filter((s) => /,.*·/.test(s.innerText.split("·")[2] || "")).length, page: document.documentElement.scrollWidth }; });
	const inView = m.hs.filter(([, r]) => r <= 390).map(([h]) => h);
	check(m.first < 195 && m.page <= 390, `${what}: the name column is under half the screen`, `${Math.round(m.first)}px, page ${m.page}px, in view: ${inView.join(" ")}`);
	check(["OVR", "POT", "PTS", "REB", "AST"].every((h) => inView.some((x) => x.toUpperCase().startsWith(h))), `${what}: Ovr, Pot, Pts, Reb and Ast in view without sliding`, inView.join(" "));
}
await ev(() => { window.HG.UI.tab = "roster"; window.HG.UI.viewTid = null; window.HG.render(); }); await shot("h6-roster");
const tagLine = await ev(() => [...document.querySelectorAll('main tr[data-a="player"] .sub')].map((s) => s.innerText).find((t) => t.split(" · ").length >= 4));
check(tagLine && !tagLine.includes(","), "one style word per row (the player page keeps them all)", tagLine);

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, "checks failed: " + fails.join("; ")] : errors));
await browser.close();
