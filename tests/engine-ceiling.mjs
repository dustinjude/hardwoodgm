// The ceiling on lopsided teams (R5): strength above the league average counts in full up to CEIL.at, then less and
// less. A stacked team still wins a lot, but far less than without the ceiling.
// node tests/engine-ceiling.mjs (server on PORT)
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 600000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const r = await page.evaluate(() => {
	const HG = window.HG, L = (g) => +window.lopsided(g, { rots: [], nAvg: 0 }).toFixed(2), out = { f: [-12, 0, 5, 7, 8.7, 10, 13, 16, 30].map((g) => [g, L(g)]) };
	const season = (cap) => {
		HG.newGame(2024, 0); const G = HG.G, tid = 7, ps = G.players.filter((p) => p.tid === tid).sort((a, b) => b.ovr - a.ovr);
		ps.slice(0, 5).forEach((p, i) => { p.ovr = [97, 95, 93, 91, 90][i]; }); // a super team
		const keep = CEIL.at; if (!cap) CEIL.at = 999;
		try { G.noInj = true; HG.playDays(999, true); } finally { CEIL.at = keep; }
		const t = G.teams[tid], ts = G.teams.filter((x) => x.tid !== tid);
		return { w: t.w, l: t.l, diff: +((t.pf - t.pa) / (t.w + t.l)).toFixed(1), others: Math.max(...ts.map((x) => x.w)), ppg: +(G.teams.reduce((s, x) => s + x.pf, 0) / G.teams.reduce((s, x) => s + x.w + x.l, 0)).toFixed(1) };
	};
	out.capped = season(true);
	// The same super team against a middling one, 300 games each way, with and without the ceiling.
	const G = HG.G, ctx = HG.dayCtx(), tid = 7, nets = HG.allRatings(), mid = nets.map((v, i) => [v, i]).filter((x) => x[1] !== tid).sort((a, b) => a[0] - b[0])[14][1];
	const margin = (cap) => { const keep = CEIL.at; if (!cap) CEIL.at = 999; let m = 0; try { for (let k = 0; k < 300; k++) { const home = k % 2 === 0, g = HG.makeGame(home ? tid : mid, home ? mid : tid, ctx, -1); while (!g.done()) g.step(); const x = g.finish(); m += home ? x.hs - x.as : x.as - x.hs; } } finally { CEIL.at = keep; } return +(m / 300).toFixed(1); };
	out.mCap = margin(true); out.mOpen = margin(false);
	return out;
});
console.log("strength -> counted:", JSON.stringify(r.f));
console.log("super team season with the ceiling:", JSON.stringify(r.capped), "| margin against a middling team, with:", r.mCap, "without:", r.mOpen);
const at = (g) => r.f.find((x) => x[0] === g)[1];
if (at(5) !== 7.5 || at(0) !== 0 || at(-12) !== -18) fail("strength up to the ceiling should count in full");
if (!(at(16) < 15.05 && at(30) < 15.05 && at(10) > at(8.7))) fail("past the ceiling strength should keep rising but stay under 7 + 3 (times 1.5)");
if (!(r.mCap < r.mOpen - 2)) fail(`the ceiling did not slow a stacked team down (${r.mCap} a game with it, ${r.mOpen} without)`);
if (r.capped.w > 78) fail(`a stacked team still won ${r.capped.w} games`);
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
