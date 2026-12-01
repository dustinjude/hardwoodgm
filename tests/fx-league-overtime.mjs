// Stage 33 (B6): overtime as often as in the real league. About 4% of games went to overtime (real: about 6%). In the
// last two minutes of a close game the team behind by four or fewer now scores a little more easily and the team
// ahead a little less (CARE.close). Checked over eight regular seasons from 2026 (9,840 games): overtime in 4.75% to
// 7.2% of games, a second overtime in under 2%, scoring and the home team's share of wins where they were; with
// CARE.close = 0 six more seasons have under 4.75%. It fails on the engine before (no such knob; about 3.9%).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const browser = await launch();
try {
	const page = await phonePage(browser); watchErrors(page, errors);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
	const r = await page.evaluate(() => {
		const H = window.HG; if (typeof CARE === "undefined" || CARE.close == null) return { none: true };
		const run = (n) => { let ot = 0, ot2 = 0, g = 0, hw = 0, pts = 0, m3 = 0; const off = H.on("gameBox", (h, a, x, kind) => { if (kind !== "regular") return; g++; const p = Math.max(x.qh.length, x.qa.length) - 4; if (p > 0) ot++; if (p > 1) ot2++; if (x.hs > x.as) hw++; if (Math.abs(x.hs - x.as) <= 3) m3++; pts += x.hs + x.as; }); for (let i = 0; i < n; i++) { H.UI.season = 2026; H.newGame(2026, 0); H.playDays(999, true); H.UI.sheet = null; } off(); return { g, ot: 100 * ot / g, ot2: 100 * ot2 / g, home: 100 * hw / g, ppg: pts / g / 2, m3: 100 * m3 / g }; };
		const k = CARE.close, now = run(8); CARE.close = 0; const old = run(6); CARE.close = k; return { k, now, old };
	});
	if (r.none) check(false, "the close-game knob (CARE.close) is in the engine");
	else {
		console.log(`     ${r.now.g} games: overtime ${r.now.ot.toFixed(2)}%, two overtimes ${r.now.ot2.toFixed(2)}%, decided by three or fewer ${r.now.m3.toFixed(1)}%, home wins ${r.now.home.toFixed(1)}%, ${r.now.ppg.toFixed(1)} points`);
		console.log(`     switched off, ${r.old.g} games: overtime ${r.old.ot.toFixed(2)}%, decided by three or fewer ${r.old.m3.toFixed(1)}%, home wins ${r.old.home.toFixed(1)}%, ${r.old.ppg.toFixed(1)} points`);
		check(r.k === .24 && r.now.ot >= 4.75 && r.now.ot <= 7.2, `overtime in 4.75% to 7.2% of games (${r.now.ot.toFixed(2)}%; before about 3.9%, real about 6%)`);
		check(r.now.ot2 < 2, "a second overtime in under 2% of games");
		check(Math.abs(r.now.ppg - r.old.ppg) < 1 && Math.abs(r.now.home - r.old.home) < 3.5, "scoring and the home team's share of wins are where they were");
		check(r.old.ot < 4.75, `with CARE.close = 0 overtime is back under 4.75% (${r.old.ot.toFixed(2)}%)`);
	}
	await page.close();
} finally { await browser.close(); }
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
