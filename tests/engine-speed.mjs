// Faster seasons (B4) with the same results: play-by-play words are only written for a watched game, and free agency's
// computer teams read rosters from one pass over the players. With the same random numbers, both give exactly the
// league the slow way gives. node tests/engine-speed.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// A seeded stand-in for Math.random, so two runs can draw the same numbers.
const SEED = `window.__seed = (s) => { let a = s >>> 0; Math.random = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };`;
await page.evaluate(SEED);

// 1. The same game watched (play-by-play kept) and not watched: identical box scores.
const r1 = await page.evaluate(() => {
	const HG = window.HG, real = Math.random; HG.newGame(2016, 0); const G = HG.G, ctx = HG.dayCtx(), out = [];
	for (let k = 0; k < 12; k++) {
		const h = k % G.teams.length, a = (k * 7 + 3) % G.teams.length; if (h === a) continue;
		window.__seed(1000 + k); const g1 = HG.makeGame(h, a, ctx, 0, { rec: true }); while (!g1.done()) g1.step(); const f1 = g1.finish();
		window.__seed(1000 + k); const g2 = HG.makeGame(h, a, ctx, 0, { rec: false }); while (!g2.done()) g2.step(); const f2 = g2.finish();
		out.push({ same: JSON.stringify([f1.hs, f1.as, f1.bh, f1.ba, f1.qh, f1.qa]) === JSON.stringify([f2.hs, f2.as, f2.bh, f2.ba, f2.qh, f2.qa]), ev: (f1.ev || []).length, ev2: f2.ev });
	}
	Math.random = real; return out;
});
console.log("watched vs not:", JSON.stringify(r1.map((x) => x.same ? x.ev : "DIFFERENT")));
if (r1.some((x) => !x.same)) fail("a game came out differently when it was watched");
if (r1.some((x) => x.ev < 200 || x.ev2 !== null)) fail("play-by-play missing for the watched game, or kept for the other");

// 2. Free agency with the roster pass and without it (the plain filter every time): the same league, and faster.
const r2 = await page.evaluate(() => {
	const HG = window.HG, real = Math.random, keep = window.withRosters;
	HG.newGame(2016, 0); HG.playDays(999, true); HG.playPlayoffs("all"); HG.simDraft(false); if (HG.G.phase === "resign") HG.finishResign();
	const snap = JSON.stringify(HG.G), hash = () => { const g = HG.G; return JSON.stringify([g.season, g.players.map((p) => [p.id, p.tid, p.sal, p.exp, p.ask, p.ovr]), g.teams.map((t) => t.oc), g.news.slice(0, 40).map((x) => x.t)]); };
	const run = (fast, seed) => {
		G = JSON.parse(snap); window.__seed(seed); window.withRosters = fast ? keep : (fn) => fn();
		const t0 = performance.now(); for (let d = 0; d < 30; d++) HG.aiFreeAgencyDay(); window.aiFreeAgency(); window.fillRosters(true); const ms = performance.now() - t0;
		window.withRosters = keep; return { h: hash(), ms };
	};
	const res = [];
	for (const seed of [11, 22, 33, 44, 55]) { const a = run(true, seed), b = run(false, seed); res.push({ same: a.h === b.h, fast: Math.round(a.ms), slow: Math.round(b.ms) }); }
	// Inside the pass, every team's roster matches the plain filter, also right after signings and releases.
	G = JSON.parse(snap); window.__seed(5);
	let bad = 0; const check = () => { for (const t of HG.G.teams) { const a = roster(t.tid).map((p) => p.id).join(), b = HG.G.players.filter((p) => p.tid === t.tid).map((p) => p.id).join(); if (a !== b) bad++; } };
	window.withRosters(() => { for (let d = 0; d < 10; d++) { window.aiDay(); check(); } window.fillTeams(true); check(); });
	Math.random = real; return { res, bad, rcAfter: RC };
});
console.log("free agency:", JSON.stringify(r2.res), "mismatches:", r2.bad);
if (r2.res.some((x) => !x.same)) fail("free agency came out differently with the roster pass");
if (r2.bad) fail(`${r2.bad} rosters differed from the plain filter inside the pass`);
if (r2.rcAfter !== null) fail("the roster pass was left on after free agency");
const fast = r2.res.reduce((s, x) => s + x.fast, 0), slow = r2.res.reduce((s, x) => s + x.slow, 0);
if (!(fast < slow * .6)) fail(`free agency took ${fast} ms with the roster pass and ${slow} ms without`);
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
