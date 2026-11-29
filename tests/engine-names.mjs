// Invented players (R7, F9): every name is new (not in the league, its history or the real-player data), positions are
// PG, SG, SF, PF or C, and the "MVP maker" achievement goes by the award, not the name.
// node tests/engine-names.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// 1. An invented-players league: 445 players, all different names, none a real player's, real positions, and about
// three players at each position on every team.
const r1 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2016, 0, { fake: true }); const G = HG.G, real = new Set(HG.DATA.players.map((b) => b[0]));
	const names = G.players.map((p) => p.n), pos = {}; for (const p of G.players) pos[p.pos] = (pos[p.pos] || 0) + 1;
	const perTeam = G.teams.map((t) => { const c = {}; for (const p of G.players.filter((x) => x.tid === t.tid)) c[p.pos] = (c[p.pos] || 0) + 1; return Math.min(...["PG", "SG", "SF", "PF", "C"].map((k) => c[k] || 0)); });
	const hgt = {}; for (const p of G.players) (hgt[p.pos] = hgt[p.pos] || []).push(p.hgt);
	return { n: names.length, unique: new Set(names).size, real: names.filter((n) => real.has(n)), pos, minAtPos: Math.min(...perTeam), hgt: Object.fromEntries(Object.entries(hgt).map(([k, v]) => [k, Math.round(v.reduce((a, b) => a + b, 0) / v.length * 10) / 10])) };
});
console.log("invented league:", JSON.stringify(r1));
if (r1.unique !== r1.n) fail(`${r1.n - r1.unique} repeated names among ${r1.n} invented players`);
if (r1.real.length) fail("invented players with real names: " + r1.real.join(", "));
if (Object.keys(r1.pos).sort().join() !== "C,PF,PG,SF,SG") fail("positions: " + JSON.stringify(r1.pos));
if (r1.minAtPos < 2) fail("a team has fewer than 2 players at some position");
if (!(r1.hgt.PG < r1.hgt.SG && r1.hgt.SG < r1.hgt.SF && r1.hgt.SF < r1.hgt.PF && r1.hgt.PF < r1.hgt.C)) fail("heights by position: " + JSON.stringify(r1.hgt));

// 2. Thousands of names in one league stay unique, and avoid the Hall of Fame, award winners and draft logs; when the
// lists run out, a middle initial makes the name new.
const r2 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, 0); const G = HG.G;
	const p0 = G.players[0], keep = [...FIRST], keepL = [...LAST];
	G.hof.unshift({ n: "Hakim Lindqvist", y: 2020, gp: 1, pts: 1, mvp: 0 }); G.history.unshift({ s: 2023, mvp: "Marcus Hollis", all: ["Devin Brandt"], res: "" });
	NAMES = null;
	const made = []; for (let i = 0; i < 4000; i++) made.push(window.newName());
	const all = new Set([...G.players.map((p) => p.n), ...made]), clash = made.filter((n) => n === "Hakim Lindqvist" || n === "Marcus Hollis" || n === "Devin Brandt" || n === p0.n);
	FIRST.splice(0, FIRST.length, "Ziv"); LAST.splice(0, LAST.length, "Quarry");
	const tight = [window.newName(), window.newName(), window.newName()];
	FIRST.splice(0, 1, ...keep); LAST.splice(0, 1, ...keepL);
	return { made: made.length, unique: new Set(made).size, overlap: G.players.length + made.length - all.size, clash, tight };
});
console.log("4000 names:", JSON.stringify({ ...r2, tight: r2.tight }));
if (r2.unique !== r2.made || r2.overlap) fail(`repeats among 4000 new names: ${r2.made - r2.unique}, with players: ${r2.overlap}`);
if (r2.clash.length) fail("reused a known name: " + r2.clash.join(", "));
if (r2.tight[0] !== "Ziv Quarry" || !/^Ziv [A-Z]\. Quarry$/.test(r2.tight[1]) || !/^Ziv [A-Z]\. Quarry$/.test(r2.tight[2]) || r2.tight[1] === r2.tight[2]) fail("middle initials: " + r2.tight.join(" / "));

// 3. Past the last real draft class: auto-play a 2025-26 league into 2028 and check the generated classes.
const r3 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2026, 0); const G = HG.G;
	for (let i = 0; i < 2; i++) HG.autoSeason();
	const real = new Set(HG.DATA.players.map((b) => b[0])), gen = G.players.filter((p) => p.gen), names = G.players.map((p) => p.n);
	const seen = {}; for (const n of names) seen[n] = (seen[n] || 0) + 1;
	return { season: G.season, gen: gen.length, dup: Object.entries(seen).filter(([, v]) => v > 1).map(([k, v]) => k + " ×" + v), realGen: gen.filter((p) => real.has(p.n)).map((p) => p.n), badPos: gen.filter((p) => !["PG", "SG", "SF", "PF", "C"].includes(p.pos)).length };
});
console.log("2026 league after two seasons:", JSON.stringify(r3));
if (r3.gen < 60) fail(`only ${r3.gen} generated players by ${r3.season}`);
if (r3.dup.length) fail("repeated names in the league: " + r3.dup.join(", "));
if (r3.realGen.length) fail("generated players with real names: " + r3.realGen.join(", "));
if (r3.badPos) fail(`${r3.badPos} generated players with old-style positions`);

// 4. The "MVP maker" achievement: a player who only shares the MVP's name does not count; the MVP himself does.
const r4 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, 0); const G = HG.G, S = G.season, mine = G.players.find((p) => p.tid === G.userTid), other = G.players.find((p) => p.tid !== G.userTid && p.tid >= 0);
	mine.n = other.n; other.aws = [[S, "MVP"]]; G.history.unshift({ s: S, mvp: other.n, res: "" }); G.ach = {}; G.godUsed = false;
	HG.checkAch(); const sameName = !!G.ach.mvp;
	mine.aws = [[S, "MVP"]]; HG.checkAch();
	return { sameName, real: !!G.ach.mvp };
});
console.log("MVP maker:", JSON.stringify(r4));
if (r4.sameName) fail("the MVP maker achievement went to a player who only shares the MVP's name");
if (!r4.real) fail("the MVP maker achievement did not count the real MVP");
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
