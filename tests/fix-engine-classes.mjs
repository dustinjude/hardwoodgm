// Invented draft classes have real ages (verify finding engine-9, R4): after the last real class in data.json (and in
// every invented league) addClass makes up each class. Those classes were 19-20 almost to a man, about two years
// younger than real ones, so long leagues filled with players under 23 and stayed younger than any real season. Now
// each pick range's average age (in draft-season years, as data.json counts) is within half a year of the real classes
// 2005-2026, potential stays at the real level, a prospect 24 or older has the potential cap, and a league auto-played
// from 2024 to 2031 has a real-looking number of players under 23. SHOTS=<folder> saves the 2027 draft list.
// node tests/fix-engine-classes.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// 1. Forty invented classes (an invented league, so addClass makes every one) against data.json's real classes.
const c = await page.evaluate(() => {
	const HG = window.HG, D = HG.DATA, band = (s) => (s >= 1 && s <= 10 ? 0 : s >= 11 && s <= 30 ? 1 : s >= 31 && s <= 60 ? 2 : 3);
	const agg = () => [0, 1, 2, 3].map(() => ({ n: 0, age: 0, pot: 0, young: 0 })), add = (A, b, a, pot) => { const x = A[b]; x.n++; x.age += a; x.pot += pot; if (a < 19) x.young++; };
	const real = agg(); for (let y = 2005; y <= 2026; y++) for (const x of D["c" + y] || []) add(real, band(x[1] || 0), y - D.players[x[0]][1], x[3]);
	HG.newGame(2024, 0); const G = HG.G; G.fake = true; const gen = agg(); let over = 0, n24 = 0;
	for (let k = 0; k < 40; k++) {
		G.players = G.players.filter((p) => p.tid !== -2); addClass();
		for (const p of G.players.filter((q) => q.tid === -2)) {
			const a = G.season - p.born; add(gen, band(p.slot), a, p.pot);
			if (a + 1 >= 24) { n24++; let cap = p.ovr; for (let y = a + 1; y <= 27; y++) cap += (AGE.c.find((r) => y <= r[0]) || AGE.c[AGE.c.length - 1])[2]; if (p.pot > Math.max(p.ovr, cap)) over++; }
		}
	}
	const out = (A) => A.map((x) => ({ n: x.n, age: +(x.age / x.n).toFixed(2), pot: +(x.pot / x.n).toFixed(1), young: x.young }));
	return { real: out(real), gen: out(gen), over, n24 };
});
console.log(JSON.stringify(c));
const names = ["picks 1-10", "picks 11-30", "picks 31-60", "undrafted"];
c.gen.forEach((g, i) => {
	const r = c.real[i];
	if (i < 3 && Math.abs(g.age - r.age) > .5) fail(`${names[i]}: invented classes average ${g.age} years old at the draft, real ${r.age}`);
	if (i === 3 && !(g.age >= 22.2 && g.age <= r.age)) fail(`undrafted: invented ${g.age}, real ${r.age} (want 22.2 to the real age)`);
	if (i < 2 && Math.abs(g.pot - r.pot) > 1.5) fail(`${names[i]}: potential ${g.pot}, real ${r.pot}`);
	if (g.young) fail(`${names[i]}: ${g.young} invented prospects under 19 at the draft`);
});
if (c.n24 < 50) fail(`only ${c.n24} invented prospects 24 or older in 40 classes`);
if (c.over) fail(`${c.over} invented prospects 24 or older above the potential cap`);

// 2. A 2024 league on auto-play to 2031 (invented classes from the 2027 draft on): players under 23 on rosters
// (real seasons 1990-2026: 3-71, 36 on average; before this fix 100-120 by 2030).
const lg = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "CHI")); const rows = [];
	for (let k = 0; k < 7; k++) { if (HG.G.fired) HG.G.fired = false; HG.autoSeason(); const G = HG.G, S = G.season, ros = G.players.filter((p) => p.tid >= 0); rows.push([S, ros.filter((p) => S - p.born < 23).length, +(ros.reduce((s, p) => s + S - p.born, 0) / ros.length).toFixed(1), G.phase]); }
	return rows;
});
console.log("season, under 23, mean age:", JSON.stringify(lg));
const last = lg[lg.length - 1];
if (!last || last[0] !== 2031 || last[3] !== "regular") fail("auto-play did not reach the 2031 season: " + JSON.stringify(last));
for (const [S, u] of lg) if (S >= 2029 && u > 80) fail(`${S}: ${u} players under 23 on rosters (want at most 80)`);

if (SHOTS) {
	await page.evaluate(() => { const HG = window.HG, G = HG.G; HG.playDays(999, true); HG.playPlayoffs("all"); HG.UI.sheet = null; HG.UI.tab = "moves"; HG.UI.moves = "draft"; HG.render();
		const top = G.players.filter((p) => p.tid === -2).sort((a, b) => b.ovr - a.ovr)[0], el = top && [...document.querySelectorAll("main *")].reverse().find((e) => e.children.length === 0 && e.textContent.trim() === top.n);
		if (el) el.scrollIntoView({ block: "start" }); else window.scrollTo(0, 0); });
	await sleep(300); await page.screenshot({ path: `${SHOTS}/classes-draft-2031.png` });
}
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
process.exit(errors.length ? 1 : 0);
