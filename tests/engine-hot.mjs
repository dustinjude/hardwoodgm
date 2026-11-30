// Hot nights (Stage 27): shot by shot a game was a string of coin flips, so thirty simulated seasons topped out near
// 62 points while real seasons of the 2020s have about twenty 50-point games, a few 60-point games and now and then a
// 70. hotNights() gives a player in the rotation a small chance of a night when he takes more shots, makes more, draws
// more fouls and plays longer. This checks (1) the arithmetic and the caps of one hot night, and that a player who is
// not hot is left exactly as he was; (2) every game marks each player hot or not, and HOT.p = 0 switches it off;
// (3) three auto-played seasons from 2024 have big games at a real-looking rate (the engine before had about eight
// 50-point games a season and a 60 every other season), nothing absurd, and league scoring still on target;
// (4) the other habits of real games added with it: passing and rebounding swing from night to night (15-assist and
// 20-rebound games), players in foul trouble play carefully (far fewer foul out), nobody takes 30 threes, and teams
// down three late shoot the three (more overtime).
// node tests/engine-hot.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// 1. One hot night, forced: the first random number decides whether he is hot, the second how hot.
const u = await page.evaluate(() => {
	const real = Math.random, mk = () => ({ uf: 1, w2: 1, w3: 1, wfd: 1, p2: .5, p3: .4, tgt: 36 }), seq = (...v) => { let i = 0; Math.random = () => v[i++ % v.length]; };
	const out = {}, sw = [HOT.ast, HOT.reb]; HOT.ast = 0; HOT.reb = 0;
	try {
		let x = mk(); seq(0, .999999); hotNights([{ pl: [x] }]); out.max = x;                    // as hot as it gets (the cap)
		x = mk(); seq(0, 1 - Math.exp(-.5 / HOT.mean)); hotNights([{ pl: [x] }]); out.half = x; // e = .5
		x = mk(); seq(.5, .999999); hotNights([{ pl: [x] }]); out.cold = x;                      // not hot
		x = mk(); x.tgt = 43; seq(0, .999999); hotNights([{ pl: [x] }]); out.long = x;           // minutes stop at the cap
		x = mk(); x.uf = .45; seq(HOT.p * .6 + .0001, .999999); hotNights([{ pl: [x] }]); out.shy = x; // a player who rarely looks for his shot: a smaller chance
		x = mk(); x.uf = 2.2; seq(HOT.p * 1.6 - .0001, .5); hotNights([{ pl: [x] }]); out.gunner = x.hot > 0;
	} finally { Math.random = real; HOT.ast = sw[0]; HOT.reb = sw[1]; }
	// the swings: each player's share of assists and of rebounds is multiplied by a random factor around 1
	const p0 = HOT.p; HOT.p = 0; let n = 0, sa = 0, la = 0, la2 = 0, lr = 0, lr2 = 0, same = true;
	try { for (let k = 0; k < 4000; k++) { const x = { uf: 1, w2: 1, w3: 1, wfd: 1, p2: .5, p3: .4, tgt: 36, wa: 1, wo: 1, wd: 1 }; hotNights([{ pl: [x] }]); n++; sa += x.wa; la += Math.log(x.wa); la2 += Math.log(x.wa) ** 2; lr += Math.log(x.wo); lr2 += Math.log(x.wo) ** 2; if (Math.abs(x.wo - x.wd) > 1e-12 || x.w2 !== 1 || x.hot !== 0) same = false; } } finally { HOT.p = p0; }
	out.swing = { mean: sa / n, sdA: Math.sqrt(la2 / n - (la / n) ** 2), sdR: Math.sqrt(lr2 / n - (lr / n) ** 2), same };
	return { out, HOT: { ...HOT } };
});
const H = u.HOT, near = (a, b, what) => { if (!(Math.abs(a - b) < 1e-6)) fail(`${what}: ${a}, expected ${b}`); };
console.log("knobs", JSON.stringify(H));
{
	const x = u.out.max, e = H.max;
	near(x.hot, e, "the biggest night is the cap"); near(x.w2, Math.pow(1 + e, H.use), "two-point shots"); near(x.w3, Math.pow(1 + e, H.use3), "threes"); near(x.wfd, Math.pow(1 + e, H.ft), "fouls drawn");
	near(x.p2, .5 * Math.min(H.effMax, 1 + H.eff * e), "two-point shooting"); near(x.p3, .4 * Math.min(H.effMax, 1 + H.eff * e), "three-point shooting"); near(x.tgt, Math.min(H.minMax, 36 * (1 + H.min * e)), "minutes");
	if (!(x.w3 < x.w2)) fail("a hot night adds fewer threes than twos (nobody takes 35 threes)");
	if (!(x.p2 <= .5 * H.effMax + 1e-9 && x.p2 < .7)) fail(`shooting on the biggest night stays believable: ${x.p2}`);
	near(u.out.half.hot, .5, "a middling night"); near(u.out.half.w2, Math.pow(1.5, H.use), "a middling night's shots");
	const c = u.out.cold; if (c.hot !== 0 || c.w2 !== 1 || c.w3 !== 1 || c.wfd !== 1 || c.p2 !== .5 || c.p3 !== .4 || c.tgt !== 36) fail("a player who is not hot is left as he was: " + JSON.stringify(c));
	if (!(u.out.long.tgt <= H.minMax && u.out.long.tgt >= 43)) fail(`minutes stay between his own and the cap: ${u.out.long.tgt}`);
	const w = u.out.swing; console.log("swings", JSON.stringify(w));
	if (!(Math.abs(w.mean - 1) < .03)) fail(`the assist swing averages 1: ${w.mean}`); if (!(Math.abs(w.sdA - H.ast) < .03)) fail(`assist swing spread ${w.sdA}, expected ${H.ast}`); if (!(Math.abs(w.sdR - H.reb) < .03)) fail(`rebound swing spread ${w.sdR}, expected ${H.reb}`);
	if (!w.same) fail("the rebound swing is one factor for both boards and leaves shooting alone");
	if (u.out.shy.hot !== 0) fail("a player who rarely looks for his shot has a smaller chance"); if (!u.out.gunner) fail("a player who looks for his shot has a bigger chance");
}

// 2. In a real game every player is marked, and HOT.p = 0 switches hot nights off without touching anything else.
const g = await page.evaluate(() => {
	const HG = window.HG; HG.UI.season = 2024; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "LAL"));
	const ctx = HG.dayCtx(), [h, a] = HG.G.sched[0][0], marks = (gm) => gm.T.flatMap((t) => t.pl.map((x) => x.hot));
	let hot = 0, n = 0, bad = 0; for (let k = 0; k < 300; k++) for (const v of marks(HG.makeGame(h, a, ctx, -1))) { n++; if (typeof v !== "number" || v < 0 || v > HOT.max) bad++; else if (v > 0) hot++; }
	const p0 = HOT.p, a0 = HOT.ast, r0 = HOT.reb; HOT.p = 0; HOT.ast = 0; HOT.reb = 0; let off = 0, same = true;
	try { for (let k = 0; k < 50; k++) { const gm = HG.makeGame(h, a, ctx, -1); for (const t of gm.T) for (const x of t.pl) { if (x.hot) off++; const f = ctx.rots[t.tid][x.k].f; if (x.w2 !== f.w2 || x.w3 !== f.w3 || x.p2 !== f.p2 || x.p3 !== f.p3 || x.wfd !== f.wfd || x.wa !== f.wa || x.wo !== f.wo || x.wd !== f.wd || x.tgt !== ctx.rots[t.tid][x.k].m) same = false; } } } finally { HOT.p = p0; HOT.ast = a0; HOT.reb = r0; }
	return { n, hot, bad, off, same };
});
console.log("marks", JSON.stringify(g));
if (g.bad) fail(`${g.bad} players without a hot mark between 0 and the cap`);
if (!(g.hot / g.n > H.p * .5 && g.hot / g.n < H.p * 1.7)) fail(`share of hot nights ${(g.hot / g.n).toFixed(3)}, expected about ${H.p}`);
if (g.off || !g.same) fail("with hot nights and the swings off, every player is exactly as his profile says");

// 3. Three seasons, auto-played.
const r = await page.evaluate(() => {
	const HG = window.HG, n = [0, 0, 0, 0], big = [], o = { ot: 0, out: 0, t12: 0, a15: 0, r20: 0, td: 0 }; let max = 0, fga = 0, tpa = 0, games = 0, pts = 0;
	HG.on("gameBox", (h, a, gm, kind) => { if (kind !== "regular") return; games++; pts += gm.hs + gm.as; if (gm.qh.length > 4) o.ot++; for (const ln of [gm.bh, gm.ba]) for (const x of ln) { const p = x[2]; if (!x[1]) continue; if (x[15] >= 6) o.out++; if (x[7] >= 12) o.t12++; if (x[4] >= 15) o.a15++; if (x[3] >= 20) o.r20++; if ([x[2], x[3], x[4], x[5], x[6]].filter((v) => v >= 10).length >= 3) o.td++; if (p >= 40) n[0]++; if (p >= 50) n[1]++; if (p >= 60) n[2]++; if (p >= 70) n[3]++; if (p > max) max = p; if (x[9] > fga) fga = x[9]; if (x[10] > tpa) tpa = x[10]; if (p >= 60) big.push(`${x[0]} ${p} in ${x[1]} min, ${x[8]}-${x[9]} shots, ${x[7]}-${x[10]} threes, ${x[11]}-${x[12]} free throws`); } });
	const want = HG.G.season + 3; for (let k = 0; k < 8 && HG.G.season < want; k++) { if (HG.G.fired) HG.G.fired = false; HG.autoSeason(); }
	const news = HG.G.news.filter((x) => / scores \d\d+ for the /.test(typeof x === "string" ? x : x.t || x[1] || "")).length;
	return { seasons: HG.G.season - (want - 3), n, o, max, fga, tpa, ppg: pts / games / 2, target: HG.DATA.lg[2026][0], big: big.slice(0, 8), news };
});
console.log(`3 seasons from 2024: 40+ ${r.n[0]}, 50+ ${r.n[1]}, 60+ ${r.n[2]}, 70+ ${r.n[3]}; highest ${r.max}; most shots ${r.fga}, most threes tried ${r.tpa}; ${r.ppg.toFixed(1)} points a game per team`);
for (const b of r.big) console.log("  ", b);
if (r.seasons !== 3) fail(`played ${r.seasons} seasons, not 3`);
if (!(r.n[1] >= 32 && r.n[1] <= 120)) fail(`50-point games in three seasons: ${r.n[1]} (real seasons of the 2020s have about 20 each; the engine before had about 8)`);
if (!(r.n[2] >= 2 && r.n[2] <= 30)) fail(`60-point games in three seasons: ${r.n[2]} (real: about 4 a season; before: one every other season)`);
if (!(r.n[0] >= 330 && r.n[0] <= 640)) fail(`40-point games in three seasons: ${r.n[0]} (real: about 130 to 200 a season)`);
if (!(r.n[3] <= 8)) fail(`70-point games in three seasons: ${r.n[3]} (real: one most seasons at the very most)`);
if (!(r.max >= 60 && r.max <= 105)) fail(`highest game ${r.max}`);
if (!(r.fga <= 62)) fail(`most shots by one player in a game: ${r.fga}`);
if (!(r.tpa <= 27)) fail(`most threes tried by one player in a game: ${r.tpa} (the real record is 24; the engine before reached 31)`);

// 4. The other habits, over the same three seasons (in brackets: the engine before, then real seasons of the 2020s).
console.log(`   overtime games ${r.o.ot} (about 107; about 225), players fouled out ${r.o.out} (about 2,800; about 1,000), 12-three games ${r.o.t12} (about 15; about 4), 15-assist games ${r.o.a15} (about 50; about 250), 20-rebound games ${r.o.r20} (about 90; about 180), triple-doubles ${r.o.td} (about 160; about 360)`);
if (!(r.o.ot >= 125 && r.o.ot <= 260)) fail(`overtime games in three seasons: ${r.o.ot}`);
if (!(r.o.out >= 600 && r.o.out <= 1700)) fail(`players fouled out in three seasons: ${r.o.out}`);
if (!(r.o.t12 <= 10)) fail(`games with 12 or more threes in three seasons: ${r.o.t12}`);
if (!(r.o.a15 >= 80 && r.o.a15 <= 330)) fail(`15-assist games in three seasons: ${r.o.a15}`);
if (!(r.o.r20 >= 115 && r.o.r20 <= 330)) fail(`20-rebound games in three seasons: ${r.o.r20}`);
if (!(Math.abs(r.ppg - r.target) < 2.5)) fail(`league scoring ${r.ppg.toFixed(1)} against the era's ${r.target}`);

console.log("ERRORS", JSON.stringify(errors));
await browser.close(); process.exit(errors.length ? 1 : 0);
