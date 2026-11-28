// Home and road games (B1): every team plays as many games at home as on the road, and each pair of teams takes turns.
// node tests/engine-schedule.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 600000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// 1. Every league size and every games setting, several schedules each.
const r1 = await page.evaluate(() => {
	const HG = window.HG, out = [];
	for (const season of [2024, 1990, 1996]) {
		HG.newGame(season, 0); const G = HG.G, n = G.teams.length;
		for (const ng of [82, 72, 66, 58, 50, 41]) for (let rep = 0; rep < 3; rep++) {
			G.set = { games: ng }; window.makeSchedule();
			const home = Array(n).fill(0), away = Array(n).fill(0), pair = {}, seen = new Set();
			let dup = 0;
			for (const d of G.sched) { seen.clear(); for (const [h, a] of d) { if (seen.has(h) || seen.has(a)) dup++; seen.add(h); seen.add(a); home[h]++; away[a]++; const k = Math.min(h, a) + "-" + Math.max(h, a); (pair[k] = pair[k] || {})[h] = (pair[k][h] || 0) + 1; } }
			const games = home.map((x, i) => x + away[i]), off = home.map((x, i) => Math.abs(x - away[i]));
			const pairBad = Object.values(pair).filter((o) => { const v = Object.values(o); return (v.length === 1 ? v[0] : Math.abs(v[0] - v[1])) > 1; }).length;
			out.push({ season, n, ng, minG: Math.min(...games), maxG: Math.max(...games), over: games.filter((g) => g > ng).length, minH: Math.min(...home), maxH: Math.max(...home), worst: Math.max(...off), pairBad, dup });
		}
	}
	return out;
});
for (const x of r1) {
	const tag = `${x.season} (${x.n} teams), ${x.ng} games`;
	if (x.minG < x.ng || x.over > ((x.n * x.ng) % 2)) fail(`${tag}: games per team ${x.minG}-${x.maxG}, ${x.over} over`);
	if (x.worst > 1) fail(`${tag}: a team has ${x.worst} more games on one side (home ${x.minH}-${x.maxH})`);
	if (x.pairBad) fail(`${tag}: ${x.pairBad} pairs of teams do not take turns at home`);
	if (x.dup) fail(`${tag}: ${x.dup} teams play twice on one day`);
}
console.log("schedules:", r1.filter((x, i) => i % 3 === 0).map((x) => `${x.season}/${x.ng}: home ${x.minH}-${x.maxH}`).join("; "));

// 2. A season played through: 41 home games for every team, and the user's list mixes home and road games.
const r2 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, 13); const G = HG.G, n = G.teams.length, me = G.userTid;
	const seq = G.sched.map((d) => d.find((g) => g.includes(me))).filter(Boolean).map((g) => (g[0] === me ? "H" : "A")).join("");
	const runs = seq.match(/H+|A+/g).map((s) => s.length);
	HG.playDays(999, true);
	const home = Array(n).fill(0); for (const dk of Object.keys(G.sc)) if (+dk < 999) for (const g of G.sc[dk]) home[g[0]]++;
	return { phase: G.phase, minH: Math.min(...home), maxH: Math.max(...home), H: (seq.match(/H/g) || []).length, longest: Math.max(...runs), rec: G.teams.map((t) => t.w + t.l) };
});
console.log("played season:", JSON.stringify({ ...r2, rec: undefined }));
if (r2.minH !== 41 || r2.maxH !== 41) fail(`home games played ${r2.minH}-${r2.maxH} (want 41 each)`);
if (r2.H !== 41) fail(`the user's schedule has ${r2.H} home games`);
if (r2.longest > 10) fail(`the user's longest home or road stretch is ${r2.longest} games`);
if (r2.rec.some((g) => g !== 82)) fail("not every team played 82 games");
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
