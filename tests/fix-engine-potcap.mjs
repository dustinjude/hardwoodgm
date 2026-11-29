// The potential cap for players 24 and older (P5) covers players already in the league, not only draft prospects
// (verify finding engine-4): a new league caps them when it is made, a fantasy draft too, and saves made before this are
// capped once when they load (g.pcap marks it), from v20 and v21. node tests/fix-engine-potcap.mjs (server on PORT, old
// versions on PORT+20 and PORT+21).
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// Players whose potential is above what the age curve can still give them: develop() runs after each season at the age
// he had in it (G.season - born), and from 27 his potential is his overall, so the most he can gain is the top of AGE.c's
// "below potential" range for each age from now to 27. Prospects (tid -2, not a fantasy draft) are left to estClass.
const check = () => page.evaluate(() => {
	const HG = window.HG, G = HG.G, A = AGE.c, fan = !!(G.draft && G.draft.fantasy), over = [];
	for (const p of G.players) {
		if (!(p.tid >= -1 || (fan && p.tid === -2))) continue;
		const a0 = G.season - p.born + (p.fresh === G.season ? 1 : 0); if (a0 < 24) continue;
		let cap = p.ovr; for (let a = a0; a <= 27; a++) cap += (A.find((x) => a <= x[0]) || A[A.length - 1])[2];
		if (p.pot > Math.max(p.ovr, cap)) over.push(`${p.n} ${a0} ${p.ovr}/${p.pot} cap ${cap}`);
	}
	const k = G.players.find((p) => p.n === "Dalton Knecht"), young = G.players.filter((p) => p.tid >= 0 && G.season - p.born <= 22);
	return { season: G.season, over, knecht: k ? [G.season - k.born, k.ovr, k.pot] : null, pcap: G.pcap, youngPot: young.reduce((s, p) => s + p.pot, 0), n: G.players.length };
});
const data = (season, name) => page.evaluate((season, name) => { const D = window.HG.DATA, i = D.players.findIndex((b) => b[0] === name), r = D["s" + season].rows.find((x) => x[0] === i); return r ? [r[2], r[3]] : null; }, season, name);

// 1. A new 2025-26 league: Knecht (25, rated 51, potential 83 in data.json) can gain at most 4 a year at 25, 26 and 27.
await page.evaluate(() => { const HG = window.HG; HG.newGame(2026, HG.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); });
const r1 = await check(), k0 = await data(2026, "Dalton Knecht");
console.log("new 2026 league:", JSON.stringify({ ...r1, over: r1.over.slice(0, 5), knechtData: k0 }));
if (!k0 || k0[1] < 80) fail("setup: data.json no longer gives Knecht a high potential: " + JSON.stringify(k0));
if (!r1.knecht || r1.knecht[2] !== Math.max(r1.knecht[1], r1.knecht[1] + 12)) fail("Knecht's potential should be his overall + 12: " + JSON.stringify(r1.knecht));
if (r1.over.length) fail(`${r1.over.length} players above the cap in a new league: ${r1.over.slice(0, 4).join("; ")}`);
if (r1.pcap !== 1) fail("a new league is not marked as capped");
// players 22 and younger keep data.json's potential
const yp = await page.evaluate(() => { const G = window.HG.G, D = window.HG.DATA; let same = 0, n = 0; for (const p of G.players) { if (!(p.tid >= 0 && G.season - p.born <= 22)) continue; const i = D.players.findIndex((b) => b[0] === p.n && b[1] === p.born), r = D.s2026.rows.find((x) => x[0] === i); if (!r) continue; n++; if (r[3] === p.pot) same++; } return { n, same }; });
if (!(yp.n > 20 && yp.same === yp.n)) fail("young players' potential changed: " + JSON.stringify(yp));

// 2. A 2024-25 league and a fantasy draft.
await page.evaluate(() => { const HG = window.HG; HG.newGame(2025, 0); });
const r2 = await check(); console.log("new 2025 league:", r2.over.length, JSON.stringify(r2.knecht));
if (r2.over.length) fail("2025 league: " + r2.over.slice(0, 4).join("; "));
await page.evaluate(() => { const HG = window.HG; HG.newGame(2026, 0, { fantasy: true }); });
const r3 = await check(); console.log("fantasy draft:", r3.over.length, JSON.stringify(r3.knecht));
if (r3.over.length || !r3.knecht || r3.knecht[2] > r3.knecht[1] + 12) fail("fantasy draft: " + JSON.stringify({ k: r3.knecht, over: r3.over.slice(0, 4) }));

// 3. Saves from v21 (a 2025-26 league) and v20 (a 2024-25 league, in the offseason) are capped once when they load here,
// and later potentials are left alone (the mark stays).
for (const [url, season, label, off] of [[OLD21, 2026, "v21", false], [OLD20, 2025, "v20", true]]) {
	const old = await browser.newPage(); await old.setViewport({ width: 390, height: 844 }); watchErrors(old, errors, { prefix: label + " " });
	await old.goto(url, { waitUntil: "networkidle2" }); await sleep(800);
	const sv = await old.evaluate((season, off) => {
		const HG = window.HG; HG.newGame(season, HG.DATA["s" + season].teams.findIndex((t) => t[0] === "LAL")); HG.playDays(5);
		if (off) { HG.playDays(999, true); let k = 0; while (HG.G.phase === "playoffs" && k++ < 400) HG.playPlayoffs("day"); HG.simDraft(false); }
		HG.save(true); const G = HG.G, k = G.players.find((p) => p.n === "Dalton Knecht"); return { save: localStorage.getItem("hardwoodgm1"), phase: G.phase, knecht: k ? [G.season - k.born, k.ovr, k.pot] : null };
	}, season, off);
	await old.close();
	if (!sv.save) { fail(label + ": could not make a save"); continue; }
	await page.evaluate((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); }, sv.save); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const a = await check();
	console.log(`${label} save (${sv.phase}) here:`, JSON.stringify({ before: sv.knecht, after: a.knecht, over: a.over.slice(0, 3), pcap: a.pcap }));
	if (a.over.length) fail(`${label} save: ${a.over.length} players above the cap: ${a.over.slice(0, 4).join("; ")}`);
	if (a.pcap !== 1) fail(label + " save: not marked as capped after loading");
	if (sv.knecht && sv.knecht[2] > sv.knecht[1] + 15 && !(a.knecht && a.knecht[2] < sv.knecht[2])) fail(`${label} save: Knecht kept ${JSON.stringify(a.knecht)}`);
	// a second load changes nothing, and a potential raised after the cap (as development can) is kept
	const k1 = await page.evaluate(() => { const HG = window.HG, G = HG.G, p = G.players.filter((x) => x.tid >= 0 && G.season - x.born === 25).sort((x, y) => x.ovr - y.ovr)[0]; p.pot = Math.min(99, p.ovr + 30); HG.save(true); return [p.id, p.pot, JSON.stringify(G.players.map((x) => x.pot))]; });
	await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const k2 = await page.evaluate((id) => { const G = window.HG.G; return [G.players.find((x) => x.id === id).pot, JSON.stringify(G.players.map((x) => x.pot)), G.phase]; }, k1[0]);
	if (k2[0] !== k1[1] || k2[1] !== k1[2]) fail(`${label} save: a second load changed potentials`);
	// the save plays on
	const go = await page.evaluate(() => { const HG = window.HG, G = HG.G; if (G.phase === "regular") HG.playDays(10); else { if (G.phase === "draft") HG.simDraft(false); if (G.phase === "resign") HG.finishResign(); } return G.phase; });
	console.log(label + " plays on:", go);
}
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
