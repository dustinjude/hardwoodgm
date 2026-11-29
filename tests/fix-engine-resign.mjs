// Computer teams keep their stars (verify finding engine-8, R3): at the end of the draft a computer team always
// re-signs an expiring player rated 85+ it wants (under 37) when he fits under AIMAX() plus the star allowance, with no
// random walk-away, and the allowance starts at 85 (it was 88). Lesser players keep the 85% chance; 37-year-olds and
// stars over the allowance still leave. Then a few offseasons by hand and on auto-play: every such star is kept.
// node tests/fix-engine-resign.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// One offseason's re-sign decisions with Math.random held at `roll` while endDraft runs. Each case is the only expiring
// player on its computer team (its best player, made `ovr` and `age` next season); the rest of that roster is owed
// `owed` in all next season.
const scenario = (roll, cases) => page.evaluate((roll, cases) => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "CHI")); const G = HG.G;
	HG.playDays(999, true); HG.playPlayoffs("all");
	if (G.phase !== "draft") return { err: "not in the draft: " + G.phase };
	const S = G.season, ai = G.teams.filter((t) => t.tid !== G.userTid), picked = [], orig = window.endDraft;
	window.endDraft = function () {
		cases.forEach((c, i) => {
			const t = ai[i * 3], ros = G.players.filter((p) => p.tid === t.tid).sort((a, b) => b.ovr - a.ovr), p = ros[0];
			for (const q of ros.slice(1)) { q.sal = c.owed / (ros.length - 1); q.exp = S + 1; delete q.ext; }
			p.ovr = c.ovr; p.pot = Math.max(p.pot, c.ovr); p.born = S + 1 - c.age; p.exp = S; delete p.ext; p.inj = 0;
			picked.push({ k: c.k, id: p.id, tid: t.tid, n: p.n, committed: Math.round(HG.committed(S + 1, t.tid) * 10) / 10 });
		});
		const r = Math.random; Math.random = () => roll;
		try { return orig.apply(this, arguments); } finally { Math.random = r; window.endDraft = orig; }
	};
	HG.simDraft(false);
	return { aimax: AIMAX(), rows: picked.map((x) => { const p = G.players.find((q) => q.id === x.id); return { ...x, ovr: p.ovr, age: S + 1 - p.born, ask: fair(p.ovr, S + 1 - p.born), sal: p.sal, kept: p.tid === x.tid, tidNow: p.tid }; }) };
}, roll, cases);

// 1. The roll is lost (.99, above the 85% keep chance).
const s1 = await scenario(.99, [
	{ k: "star90", ovr: 90, age: 27, owed: 56 }, // fits easily: kept now, walked before
	{ k: "star85", ovr: 85, age: 25, owed: 56 }, // the bottom of the star range
	{ k: "role78", ovr: 78, age: 27, owed: 56 }, // a lesser player still has the 85% chance: he walks
	{ k: "old92", ovr: 92, age: 37, owed: 56 }, // 37 next season: not wanted, as before
]);
console.log("roll .99:", JSON.stringify(s1));
// 2. The roll is won (.5): only the payroll limit decides.
const s2 = await scenario(.5, [
	{ k: "bird86", ovr: 86, age: 26, owed: 91 }, // $91M + his $17M: over AIMAX, inside the star allowance (was 88+ only)
	{ k: "over90", ovr: 90, age: 27, owed: 102 }, // $102M + $23M: over the allowance, he still walks
	{ k: "role80", ovr: 80, age: 27, owed: 95 }, // over AIMAX and not a star: walks, as before
]);
console.log("roll .5:", JSON.stringify(s2));
const get = (s, k) => (s.rows || []).find((x) => x.k === k);
for (const [s, k, want] of [[s1, "star90", true], [s1, "star85", true], [s1, "role78", false], [s1, "old92", false], [s2, "bird86", true], [s2, "over90", false], [s2, "role80", false]]) {
	const x = get(s, k);
	if (!x) { fail(`case ${k} missing: ${JSON.stringify(s)}`); continue; }
	if (x.kept !== want) fail(`${k} (${x.n}, ${x.ovr}, age ${x.age}, owed ${x.committed} + ask ${x.ask}, limit ${s.aimax}): ${want ? "should be re-signed" : "should leave"}, tid now ${x.tidNow}`);
	if (want && x.kept && Math.abs(x.sal - x.ask) > 1e-9) fail(`${k} re-signed at ${x.sal}, not his price ${x.ask}`);
}
{ const b = get(s2, "bird86"); if (b && !(b.committed + b.ask > s2.aimax && b.committed + b.ask <= s2.aimax + 15)) fail(`bird86 setup is not between AIMAX and the allowance: ${b.committed} + ${b.ask} vs ${s2.aimax}`); }
{ const o = get(s2, "over90"); if (o && !(o.committed + o.ask > s2.aimax + 15)) fail(`over90 setup is not over the allowance: ${o.committed} + ${o.ask}`); }

// 3. Whole offseasons (two by hand from 2024, two on auto-play from 2016): every star a computer team wants and can
// fit is kept. Young stars who still sign elsewhere for the over-the-cap price or less (players the user let go, or a
// team over the allowance) are printed, not judged: they are rare now (about one in 20 seasons) but can happen.
const run = await page.evaluate(() => {
	const out = { walked: [], cheap: [], kept: 0 }, HG = window.HG;
	const watch = () => {
		const orig = window.endDraft;
		window.endDraft = function () {
			const G = HG.G, S = G.season, lim = AIMAX();
			const exp = G.players.filter((p) => p.tid >= 0 && p.tid !== G.userTid && p.exp <= S && p.ovr >= 85 && S + 1 - p.born < 37).map((p) => ({ p, tid: p.tid }));
			const r = orig.apply(this, arguments);
			for (const { p, tid } of exp) { if (p.tid === tid) out.kept++; else if (HG.committed(S + 1, tid) + p.ask <= lim + 15 - 1e-9) out.walked.push(`${S} ${p.n} ${p.ovr} owed ${Math.round(HG.committed(S + 1, tid))} ask ${p.ask}`); }
			return r;
		};
		const os = window.sign;
		window.sign = function (p, tid, sal, years) { const G = HG.G; if (p.tid === -1 && tid !== G.userTid && p.ovr >= 88 && G.season + 1 - p.born <= 30 && sal <= Math.round(HG.opt("cap") * 10) / 100 + 1e-9) out.cheap.push(`${G.season} ${p.n} ${p.ovr} $${sal}`); return os.apply(this, arguments); };
	};
	watch();
	HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "CHI")); const G = HG.G;
	for (let k = 0; k < 2; k++) {
		HG.playDays(999, true); HG.playPlayoffs("all"); HG.simDraft(false); if (G.phase === "resign") HG.finishResign();
		HG.fillMine(); for (let d = 0; d < 30 && G.phase === "fa"; d++) HG.faAdvance(1); if (G.phase === "fa") HG.startSeason();
	}
	HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "BOS"));
	for (let k = 0; k < 2; k++) { if (HG.G.fired) HG.G.fired = false; HG.autoSeason(); }
	out.season = HG.G.season; out.phase = HG.G.phase;
	return out;
});
console.log("offseasons:", JSON.stringify(run));
if (run.kept < 4) fail("too few stars came up for re-signing to judge: " + run.kept);
if (run.walked.length) fail("computer teams let stars go that fit: " + run.walked.join("; "));
if (run.season !== 2018 || run.phase !== "regular") fail("auto-play did not reach the 2018 season: " + run.season + " " + run.phase);

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
