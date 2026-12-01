// Stage 33a (A3): after Play one day the message is your own game's result in plain words (won or lost, the score, the
// opponent, your top scorer), and a tap on it opens the box score. It said "1-0 over the last 1 game." A week keeps
// its summary line.
// node tests/fx-screens-result.mjs (server on PORT). Fails on the code before Stage 33a.
import { GAME, launch, phonePage, watchErrors, settle, sleep } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 500) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Play through the Play pop-up, as the player does: k is "days:1", "days:7"…
const play = async (k) => {
	await ev(() => { window.HG.UI.toast = ""; window.HG.act("play", {}); }); await sleep(250);
	await ev((k) => { [...document.querySelectorAll('.sheet [data-a="go"]')].find((x) => x.dataset.k === k).click(); }, k);
	for (let i = 0; i < 80; i++) { await sleep(150); if (!(await ev(() => !!(window.HG.UI.longSim && window.HG.UI.longSim.run)))) break; }
	await sleep(120);
	return ev(() => { const H = window.HG, G = H.G, e = document.querySelector(".toast"), g = G.log[G.log.length - 1], t = G.teams[G.userTid]; return { sheet: H.UI.sheet && H.UI.sheet.k, toast: e ? e.innerText : "", tag: e ? e.tagName : "", box: e ? Math.round(e.getBoundingClientRect().height) : 0, left: e ? Math.round(e.getBoundingClientRect().left) : 0, right: e ? Math.round(e.getBoundingClientRect().right) : 0, n: G.log.length, rec: [t.w, t.l], g: g ? { us: g.us, them: g.them, home: g.home, opp: G.teams[g.o].name, reg: G.teams[g.o].region, top: g.b[0].slice().sort((a, b) => b[2] - a[2])[0].slice(0, 3) } : null }; });
};
const dayHasGame = () => ev(() => { const G = window.HG.G; return (G.sched[G.day] || []).some((x) => x.includes(G.userTid)); });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); H.UI.sheet = null; H.go("home"); }); await settle(page);

// ---------- one day with a game ----------
let seen = { game: null };
for (let i = 0; i < 14 && !seen.game; i++) {
	const has = await dayHasGame(); if (seen.game && has) { await ev(() => { window.HG.playDays(1, true); window.HG.UI.sheet = null; }); continue; }
	const r = await play("days:1"); if (r.sheet) { await ev(() => { window.HG.UI.sheet = null; window.HG.UI.longSim = null; window.HG.render(); }); continue; } // (stopped for news: try the next day)
	if (has && !seen.game) {
		seen.game = r; const g = r.g, won = g.us > g.them;
		check(r.toast.startsWith(`${won ? "Won" : "Lost"} ${g.us}–${g.them} ${g.home ? "against the " + g.opp : "at " + g.reg}`), "after one day: won or lost, the score and the opponent", r.toast);
		check(r.toast.includes(`${g.top[0]} ${g.top[2]} points`), "and your top scorer with his points", [r.toast, g.top]);
		check(!/over the last/.test(r.toast), "not \"1-0 over the last 1 game\"", r.toast);
		check(r.tag === "BUTTON" && r.box >= 44 && /Box score/.test(r.toast) && r.left >= 0 && r.right <= 390, "the message is a button at least 44 px tall, inside the screen", r);
		// (re-check: a real finger tap, in the middle of the message. A plain message lets taps through to the page
		// under it; this one must take them.)
		const mid = await ev(() => { const r = document.querySelector(".toast").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, getComputedStyle(document.querySelector(".toast")).pointerEvents]; });
		check(mid[2] !== "none", "the message takes taps (a plain one lets them through)", mid);
		await page.touchscreen.tap(mid[0], mid[1]); await sleep(450);
		const b = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, i: window.HG.UI.sheet && window.HG.UI.sheet.i, toast: !!document.querySelector(".toast"), text: (document.querySelector(".sheet") || { innerText: "" }).innerText.slice(0, 2000) }));
		check(b.k === "box" && b.i === r.n - 1 && !b.toast && b.text.includes(g.top[0]) && b.text.includes(String(g.us)) && b.text.includes(String(g.them)), "a tap opens that game's box score and the message goes", b);
		await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });
	}
}
check(!!seen.game, "a day with a game was played");

// ---------- a week ----------
let w = null; for (let i = 0; i < 4; i++) { const before = await ev(() => { const t = window.HG.G.teams[window.HG.G.userTid]; return t.w + t.l; }); w = await play("days:7"); if (!w.sheet) { w.g7 = w.rec[0] + w.rec[1] - before; break; } await ev(() => { window.HG.UI.sheet = null; window.HG.UI.longSim = null; window.HG.render(); }); w = null; }
check(w && w.g7 > 1 && new RegExp(`^\\d+–\\d+ over the last ${w.g7} games\\.`).test(w.toast) && w.tag === "DIV", "a week keeps its summary line", w);
// ---------- one game in a longer stretch reads as one game ----------
const one = await ev(() => { const H = window.HG, G = H.G, t = G.teams[G.userTid]; return typeof lastGameSay === "function" ? lastGameSay() : null; });
check(one && /^(Won|Lost) \d+–\d+ (at|against) /.test(one[0]) && one[1] && one[1].a === "box", "the words for one game come from one place (lastGameSay)", one);
await page.setViewport({ width: 320, height: 640, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const narrow = await ev(() => { const H = window.HG, s = lastGameSay(); toast(s[0], s[1]); const r = document.querySelector(".toast").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), document.documentElement.scrollWidth]; });
check(narrow[0] >= 0 && narrow[1] <= 320 && narrow[2] <= 321, "at 320 px the message fits the screen", narrow);

console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
