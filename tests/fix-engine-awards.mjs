// One set of award ladders (verify findings engine-11 and engine-12, C9): endSeason gives the awards from
// awardLadders() and the award race column's stLadders() returns the same lists, so a change to the ladders reaches
// both. A wrapper that reorders the ladders shows it: the winners follow the wrapper, and so does the column.
// (tests/stories-awards.mjs checks the column's leaders against the real winners.) node tests/fix-engine-awards.mjs
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

const AW = ["MVP", "Defensive Player of the Year", "Rookie of the Year", "Sixth Man", "Most Improved"];
for (const [season, ab] of [[2016, "BOS"], [2024, "LAL"]]) {
	const r = await page.evaluate((season, ab, AW) => {
		const HG = window.HG; HG.newGame(season, HG.DATA["s" + season].teams.findIndex((t) => t[0] === ab)); const G = HG.G;
		if (typeof window.awardLadders !== "function") return { missing: true };
		// a second season, so Most Improved has candidates
		HG.autoSeason(); HG.playDays(999, true);
		const orig = window.awardLadders, names = (L) => Object.fromEntries(AW.map((a) => [a, (L[a] || []).map((p) => p.n)]));
		// the column's lists are the shared ladders, cut to length
		const L0 = names(orig()), C0 = names(window.STORIES.stLadders(5));
		const same = AW.every((a) => C0[a].join("|") === L0[a].slice(0, 5).join("|"));
		// reorder: the second of each ladder goes first
		let seen = null; window.awardLadders = function () { const L = orig(); for (const a of AW) if (L[a].length > 1) L[a] = [L[a][1], L[a][0], ...L[a].slice(2)]; seen = names(L); return L; };
		const C1 = names(window.STORIES.stLadders(3));
		let k = 0; while (G.phase === "playoffs" && k++ < 400) HG.playPlayoffs("day");
		window.awardLadders = orig;
		const h = G.history[0];
		return { same, L0: Object.fromEntries(AW.map((a) => [a, L0[a].length])), seen, C1, won: { MVP: h.mvp, "Defensive Player of the Year": h.dpoy, "Rookie of the Year": h.roy, "Sixth Man": h.six, "Most Improved": h.mip }, all: h.all, alld: h.alld, allr: h.allr, phase: G.phase };
	}, season, ab, AW);
	if (r.missing) { fail("there is no shared awardLadders() in app.js"); break; }
	console.log(season, JSON.stringify({ same: r.same, sizes: r.L0, won: r.won, phase: r.phase }));
	if (!r.same) fail(`${season}: the award race column's lists are not the shared ladders`);
	if (!r.seen) { fail(`${season}: endSeason did not use awardLadders()`); continue; }
	for (const a of AW) {
		if ((r.seen[a][0] || "") !== r.won[a]) fail(`${season}: ${a} went to ${r.won[a]}, the shared ladder's leader is ${r.seen[a][0]}`);
		if (r.C1[a][0] !== r.seen[a][0] && r.seen[a].length) fail(`${season}: the column's ${a} leader ${r.C1[a][0]} is not the shared ladder's ${r.seen[a][0]}`);
	}
	if (r.all.join("|") !== r.seen.MVP.slice(0, 5).join("|")) fail(`${season}: All-League is not the top of the MVP ladder`);
	if (r.alld.join("|") !== r.seen["Defensive Player of the Year"].slice(0, 5).join("|")) fail(`${season}: All-Defensive is not the top of the Defensive Player ladder`);
	if (r.allr.join("|") !== r.seen["Rookie of the Year"].slice(0, 5).join("|")) fail(`${season}: All-Rookie is not the top of the Rookie ladder`);
	if (!r.L0["Most Improved"] || !r.L0["Sixth Man"]) fail(`${season}: empty ladders ${JSON.stringify(r.L0)}`);
}
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
