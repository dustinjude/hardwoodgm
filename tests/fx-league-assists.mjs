// Stage 33 (B3): assists go to the creators. Until this stage the league's assist leader averaged 8 to 10 a game and
// one to three players reached 8 (real seasons: 11 to 12, and about seven). The weight that picks the passer on a made
// shot is now his assists-per-36 rating to the power 1.8 (PASS.pow, was 1.4); how many shots are assisted is unchanged.
// Checked: the weight itself; 400 games between the same two teams at 1.4 and at 1.8 (team assists and points equal
// within noise, the lead passer's share up); two auto-played seasons from 2026 (leader, players at 8 a game, team
// assists, scoring, triple-doubles). It fails on the engine before (no PASS; leader about 9, three at 8).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const browser = await launch();
try {
	const page = await phonePage(browser); watchErrors(page, errors);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
	const r = await page.evaluate(() => {
		const H = window.HG, out = {};
		if (typeof PASS === "undefined") return { none: true };
		H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); const G = H.G;
		out.pow = PASS.pow;
		const p = G.players.filter((x) => x.tid >= 0).sort((a, b) => b.r[2] - a.r[2])[0];
		out.w = [prof(p).wa, Math.pow((p.r[2] - 25) / 6.3, 1.8)];
		// The same two teams, many games, at the old and the new power: team totals stay, the lead passer's share grows.
		const best = (tid) => G.players.filter((x) => x.tid === tid && !x.inj).sort((a, b) => b.r[2] - a.r[2])[0], lead = best(p.tid), opp = G.teams.find((t) => t.tid !== p.tid).tid;
		const run = (pow, n) => { PASS.pow = pow; let ast = 0, pts = 0, mine = 0; for (let i = 0; i < n; i++) { const ctx = H.dayCtx(), g = playPoss(p.tid, opp, ctx, -1); pts += g.hs + g.as; for (const ln of [g.bh, g.ba]) for (const x of ln) ast += x[4]; mine += (g.bh.find((x) => x[0] === lead.n) || [0, 0, 0, 0, 0])[4]; } return [ast / n / 2, pts / n / 2, mine / n]; };
		const keep = G.players.map((x) => [x, x.s.slice()]); G.noInj = true; out.old = run(1.4, 400); out.now = run(1.8, 400); PASS.pow = out.pow; delete G.noInj; for (const [x, s0] of keep) x.s = s0; out.lead = lead.n; // (a played game adds to the season lines, so they are put back)
		// Two seasons.
		out.S = []; let td = 0; H.on("gameBox", (h, a, g, kind) => { if (kind !== "regular") return; for (const ln of [g.bh, g.ba]) for (const x of ln) if (x[2] >= 10 && x[3] >= 10 && x[4] >= 10) td++; });
		H.on("seasonEnd", (S) => { const ps = G.players.filter((x) => x.ls && x.ls[0] >= 50).map((x) => x.ls[4] / x.ls[0]).sort((a, b) => b - a), tg = G.teams.reduce((s, t) => s + t.w + t.l, 0); out.S.push({ S, top: +ps[0].toFixed(1), n8: ps.filter((v) => v >= 8).length, n10: ps.filter((v) => v >= 10).length, apg: +(G.players.reduce((s, x) => s + (x.ls ? x.ls[4] : 0), 0) / tg).toFixed(2), ppg: +(G.teams.reduce((s, t) => s + t.pf, 0) / tg).toFixed(1), td }); td = 0; });
		for (let i = 0; i < 2; i++) { H.UI.sheet = null; H.autoSeason(); G.fired = false; } H.UI.sheet = null;
		return out;
	});
	if (r.none) check(false, "the passing knob (PASS) is in the engine");
	else {
		check(r.pow === 1.8 && Math.abs(r.w[0] - r.w[1]) < 1e-9, "a passer's weight is his assists per 36 minutes to the power 1.8", JSON.stringify(r.w));
		console.log(`     400 games, a team a game: assists ${r.old[0].toFixed(1)} at 1.4 and ${r.now[0].toFixed(1)} at 1.8; points ${r.old[1].toFixed(1)} and ${r.now[1].toFixed(1)}; ${r.lead} ${r.old[2].toFixed(1)} and ${r.now[2].toFixed(1)} assists`);
		check(Math.abs(r.old[0] - r.now[0]) < .7 && Math.abs(r.old[1] - r.now[1]) < 1.6, "team assists and points are the same at the old and the new power");
		check(r.now[2] > r.old[2] * 1.08, "the team's best passer has more of them", `${r.old[2].toFixed(2)} -> ${r.now[2].toFixed(2)}`);
		for (const s of r.S) console.log(`     ${s.S}: leader ${s.top}, ${s.n8} at 8+, ${s.n10} at 10+, team assists ${s.apg}, points ${s.ppg}, triple-doubles ${s.td}`);
		const top = (r.S[0].top + r.S[1].top) / 2, n8 = r.S[0].n8 + r.S[1].n8;
		check(top >= 10 && top <= 13, `the assist leader averages 10 to 13 a game over two seasons (${top.toFixed(1)}; before about 9)`);
		check(n8 >= 10 && n8 <= 26, `players at 8 assists a game, two seasons together: 10 to 26 (${n8}; before about 6)`);
		check(r.S.every((s) => s.apg > 25.2 && s.apg < 27.2 && s.ppg > 113.5 && s.ppg < 117.5), "team assists stay near 26.2 a game and scoring near 115.6");
		check(r.S[0].td + r.S[1].td >= 170 && r.S[0].td + r.S[1].td <= 400, `triple-doubles, two seasons: 170 to 400 (${r.S[0].td + r.S[1].td}; before about 190, real about 250)`);
	}
	await page.close();
} finally { await browser.close(); }
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
