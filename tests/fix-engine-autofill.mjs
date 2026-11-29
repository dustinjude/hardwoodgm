// Auto-play's free agency fills only the user's roster before the 30 days (verify finding engine-5, B5): computer teams
// sign nobody before free agency's first day, as in a season played by hand, and every roster is legal when the season
// starts. node tests/fix-engine-autofill.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

for (const [season, ab, from] of [[2024, "CHI", "fa"], [2016, "GSW", "regular"], [2024, "LAL", "regular"]]) {
	const r = await page.evaluate((season, ab, from) => {
		const HG = window.HG; HG.newGame(season, HG.DATA["s" + season].teams.findIndex((t) => t[0] === ab)); const G = HG.G, me = G.userTid;
		if (from === "fa") { HG.playDays(999, true); HG.playPlayoffs("all"); HG.simDraft(false); if (G.phase === "resign") HG.finishResign(); }
		const short0 = G.teams.filter((t) => t.tid !== me && G.players.filter((p) => p.tid === t.tid).length < 13).length;
		// signings to computer teams before free agency's first day, and the user's roster when that day comes
		const W = { started: false, early: [], mine: null, seasons: 0 }; const os = window.sign, od = window.aiFreeAgencyDay;
		window.sign = function (p, tid) { if (G.phase === "fa" && !W.started && tid !== me && p.tid === -1) W.early.push(`${p.n} ${p.ovr} to ${G.teams[tid].ab} $${arguments[2]}`); return os.apply(this, arguments); };
		window.aiFreeAgencyDay = function () { if (!W.started) { W.started = true; W.mine = G.players.filter((p) => p.tid === me).length; } return od.apply(this, arguments); };
		const sizes = [];
		HG.on("seasonStart", () => { sizes.push(G.teams.map((t) => G.players.filter((p) => p.tid === t.tid).length)); });
		try { HG.autoSeason(); if (from === "regular") { W.started = false; HG.autoSeason(); } } finally { window.sign = os; window.aiFreeAgencyDay = od; }
		const last = sizes[sizes.length - 1] || [];
		return { short0, early: W.early, mine: W.mine, phase: G.phase, season: G.season, sizes: [Math.min(...last), Math.max(...last)], my: last[me] };
	}, season, ab, from);
	console.log(`${season} ${ab} from ${from}:`, JSON.stringify({ ...r, early: r.early.length, ex: r.early.slice(0, 3) }));
	if (r.early.length) fail(`${season}: ${r.early.length} computer-team signings before free agency's first day: ${r.early.slice(0, 3).join("; ")}`);
	if (!(r.mine >= 13)) fail(`${season}: the user's roster had ${r.mine} players on free agency's first day`);
	if (r.phase !== "regular" || !(r.sizes[0] >= 13 && r.sizes[1] <= 15) || !(r.my >= 13 && r.my <= 15)) fail(`${season}: rosters at season start ${JSON.stringify(r)}`);
}
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
