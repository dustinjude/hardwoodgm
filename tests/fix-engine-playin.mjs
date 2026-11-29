// The playoff size is fixed when the playoffs begin (verify finding engine-1, P4). Changing "Teams per conference"
// while the game waits before the play-in used to leave the league with no bracket, counting rounds forever.
// node tests/fix-engine-playin.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// A 2024 Lakers league that ends the regular season 8th in the West, so the game waits before the play-in.
const paused = () => page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); const G = HG.G, me = G.userTid, cid = G.teams[me].cid;
	HG.playDays(G.sched.length - 1, true);
	for (const c of [0, 1]) { const ts = G.teams.filter((t) => t.cid === c && t.tid !== me); if (c === cid) ts.splice(7, 0, G.teams[me]); ts.forEach((t, k) => { const g = t.w + t.l; t.w = Math.max(0, Math.min(g, 60 - 3 * k)); t.l = g - t.w; }); }
	HG.UI.tab = "home"; HG.UI.sheet = null; HG.playDays(1);
	return { pin: !!(G.po && G.po.pin), round: G.po && G.po.round };
});

for (const v of ["4", "2"]) {
	const p = await paused();
	if (!p.pin) { fail("setup: no play-in pause " + JSON.stringify(p)); continue; }
	const r = await page.evaluate((v) => {
		const HG = window.HG, G = HG.G, seen = [];
		HG.act("setopt", { k: "pot", v }); HG.UI.sheet = null;
		const pot = HG.opt("pot");
		// play the way "Just play it" and "Finish the playoffs" do, one day at a time, watching the bracket
		let n = 0; while (G.phase === "playoffs" && n++ < 400) { HG.playPlayoffs("day"); if (G.phase === "playoffs" && G.po && !G.po.pin) seen.push(G.po.round + ":" + G.po.series.length); }
		return { pot, phase: HG.G.phase, days: n, rounds: [...new Set(seen)], ures: HG.G.ures, header: (document.querySelector("header") || document.body).innerText.slice(0, 200) };
	}, v);
	console.log(`pot ${v} during the play-in:`, JSON.stringify(r));
	if (r.pot !== +v) fail("the setting did not change: " + r.pot);
	if (r.phase !== "draft") fail(`pot ${v}: the playoffs never finished (phase ${r.phase}, ${r.days} days)`);
	if (r.rounds[0] !== "1:8") fail(`pot ${v}: the first round should have the 8 series of the size fixed at the start, saw ${r.rounds.join(" ")}`);
	if (r.rounds.some((x) => +x.split(":")[0] > 4 || x.endsWith(":0"))) fail(`pot ${v}: a round with no series or past the Finals: ${r.rounds.join(" ")}`);
	if (/undefined/.test(r.header)) fail("header: " + r.header);
	// next season's playoffs use the new size
	const n = await page.evaluate(() => { const HG = window.HG; HG.autoSeason(); const G = HG.G; HG.playDays(999, true); if (G.po && G.po.pin) HG.playPlayoffs("round"); return { phase: G.phase, round: G.po && G.po.round, series: G.po && G.po.series.length, season: G.season }; });
	console.log(`next season (pot ${v}):`, JSON.stringify(n));
	if (n.phase !== "playoffs" || n.series !== (v === "4" ? 4 : 2) || n.round !== (v === "4" ? 2 : 3)) fail(`pot ${v} next season: ${JSON.stringify(n)}`);
	await page.evaluate(() => { const HG = window.HG; HG.act("setopt", { k: "pot", v: "8" }); HG.UI.sheet = null; });
}

// A league already left with no bracket (what the old code made) starts its playoffs again and reaches the draft.
const s = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "LAL")); const G = HG.G;
	HG.playDays(999, true); if (G.po && G.po.pin) HG.playPlayoffs("round");
	G.po = { round: 199, series: [], seeds: [] }; G.ures = "Missed the playoffs"; HG.save();
	HG.playPlayoffs("day"); const after1 = { round: G.po && G.po.round, series: G.po ? G.po.series.length : -1, pin: !!(G.po && G.po.pin) };
	HG.playPlayoffs("all"); if (G.phase === "playoffs") HG.playPlayoffs("all");
	return { after1, phase: G.phase };
});
console.log("stuck save:", JSON.stringify(s));
if (!(s.after1.pin || (s.after1.round === 1 && s.after1.series === 8))) fail("a league with no bracket did not start its playoffs again: " + JSON.stringify(s.after1));
if (s.phase !== "draft") fail("a league with no bracket never reached the draft: " + s.phase);

// The settings sheet says when the playoff size counts.
await page.evaluate(() => { const HG = window.HG; HG.UI.tab = "more"; HG.UI.sheet = { k: "settings" }; HG.render(); });
const t = await page.evaluate(() => ((document.querySelector(".sheet") || {}).innerText || ""));
if (!/Teams per conference[\s\S]*counts from next season's playoffs/.test(t)) fail("settings hint for teams per conference: " + t.slice(0, 800));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
