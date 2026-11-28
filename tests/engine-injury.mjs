// Injuries in the play-in and playoffs (R2): a player out a couple of games when the regular season ends comes back
// a couple of games into the playoffs, the countdown keeps going, and players can get hurt in the playoffs.
// node tests/engine-injury.mjs (server on PORT)
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 600000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const r = await page.evaluate(() => {
	const HG = window.HG, out = { seasons: [] };
	for (const season of [2024, 2016]) {
		HG.newGame(season, 0); const G = HG.G; HG.playDays(999, true); // the regular season (and the play-in, unless the user is in it)
		if (G.po && G.po.pin) HG.playPlayoffs("round"); // the user's team is 7th to 10th: the game stopped before the play-in
		if (G.phase !== "playoffs" || G.po.pd || G.po.pin) return { bad: G.phase };
		// the regular season is over: the best player on each of the top four teams of each conference is out 1, 2, 3 or 5 more games
		const tops = [0, 1].flatMap((c) => HG.standings(c).slice(0, 4)), hurt = tops.map((t, i) => { const p = G.players.filter((x) => x.tid === t.tid).sort((a, b) => b.ovr - a.ovr)[0]; p.inj = [1, 2, 3, 5][i % 4]; p.injN = "sore knee"; return { id: p.id, tid: t.tid, out: p.inj }; });
		const track = new Map(hurt.map((h) => [h.id, { ...h, teamGames: 0, firstGame: 0, gp: 0 }])), newInj = [];
		const off = HG.on("gameEnd", (h, a, hs, as, kind) => {
			if (kind === "regular") return;
			for (const x of track.values()) if (x.tid === h || x.tid === a) { x.teamGames++; const p = G.players.find((q) => q.id === x.id); const gp = (p.ps && p.ps[0]) || 0; if (gp > x.gp && !x.firstGame) x.firstGame = x.teamGames; x.gp = gp; }
		});
		const before = new Map(G.players.map((p) => [p.id, p.inj || 0]));
		const offI = HG.on("gameEnd", (h, a, hs, as, kind) => { if (kind === "regular") return; for (const p of G.players) if ((p.tid === h || p.tid === a) && (p.inj || 0) > (before.get(p.id) || 0)) newInj.push([p.n, kind, p.inj]); for (const p of G.players) before.set(p.id, p.inj || 0); });
		// injury countdown seen in the report part-way through the first round
		let mid = null; for (let d = 0; d < 3 && G.phase === "playoffs"; d++) HG.playPlayoffs("day");
		mid = hurt.map((h) => { const p = G.players.find((q) => q.id === h.id); return [h.out, p.inj]; });
		while (G.phase === "playoffs") HG.playPlayoffs("all");
		off(); offI();
		out.seasons.push({ season, mid, tracked: [...track.values()].map((x) => ({ out: x.out, teamGames: x.teamGames, firstGame: x.firstGame })), newInj: newInj.length, kinds: [...new Set(newInj.map((x) => x[1]))], sample: newInj.slice(0, 3) });
	}
	return out;
});
for (const s of r.seasons) {
	console.log(s.season, "mid-round countdown [out at end, now]:", JSON.stringify(s.mid), "new playoff injuries:", s.newInj, s.kinds.join("/"), JSON.stringify(s.sample));
	for (const x of s.tracked) {
		console.log("  out", x.out, "more: team played", x.teamGames, "postseason games, he first played in game", x.firstGame);
		if (x.teamGames > x.out && x.firstGame === 0) fail(`${s.season}: a player out ${x.out} more games never played in ${x.teamGames} postseason games`);
		if (x.firstGame && x.firstGame <= x.out) fail(`${s.season}: a player out ${x.out} more games played in game ${x.firstGame}`);
		if (x.teamGames > x.out && x.firstGame !== x.out + 1) console.log("  (came back later than due: hurt again?)");
	}
	if (s.mid.every(([a, b]) => a === b)) fail(`${s.season}: injuries did not count down in the playoffs`);
}
if (r.seasons.reduce((a, s) => a + s.newInj, 0) < 1) fail("nobody got hurt in two postseasons");
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
