// Real prospects without real stats (P5): the 2026 class gets skills shaped by position and height (the same in every
// league), the draft list shows different strengths, potential for prospects 24 and older is capped, the player page
// no longer says the tendencies come from real stats, and a v21 save's prospects are reshaped on load.
// node tests/engine-prospects.mjs (server on PORT, old/v21 on PORT+21). SHOTS=<folder> saves the draft list.
import { GAME, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// What a 2026 league's prospects look like.
const look = () => page.evaluate(() => {
	const HG = window.HG, G = HG.G, ps = G.players.filter((p) => p.tid === -2), D = HG.DATA, row = new Map(D.c2026.map((c) => [D.players[c[0]][0] + "|" + D.players[c[0]][1], c]));
	const sig = {}; for (const p of ps) { const k = p.r.slice(1, 16).join(","); sig[k] = (sig[k] || 0) + 1; }
	const kept = ps.filter((p) => { const c = row.get(p.n + "|" + p.born); return c && c[1] === p.slot && c[2] === p.ovr && c[4] === p.r[0] && c[20] === p.r[16] && D.players[c[0]][3] === p.hgt; }).length;
	const avg = (f, k) => { const v = ps.filter(f); return v.length ? Math.round(v.reduce((s, p) => s + p.r[k], 0) / v.length) : null; };
	const big = (p) => p.hgt >= 83, small = (p) => p.hgt <= 75;
	const mara = ps.find((p) => p.n === "Aday Mara");
	const old = ps.filter((p) => G.season - p.born + 1 >= 24).map((p) => { const c = row.get(p.n + "|" + p.born); return { n: p.n, age: G.season - p.born + 1, ovr: p.ovr, pot: p.pot, data: c ? c[3] : null }; });
	return { n: ps.length, maxSame: Math.max(...Object.values(sig)), est: ps.filter((p) => p.est).length, kept, rim: [avg(big, 13), avg(small, 13)], pass: [avg(big, 2), avg(small, 2)], reb: [avg(big, 3), avg(small, 3)], three: [avg(big, 1), avg(small, 1)], mara: mara ? { pos: mara.pos, hgt: mara.hgt, rim: mara.r[13], reb: mara.r[3] } : null, r: mara ? mara.r.join(",") : "", old };
});

// 1. A new 2025-26 league.
const r1 = await page.evaluate(() => { const HG = window.HG; HG.newGame(2026, HG.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); }).then(look);
console.log("2026 class:", JSON.stringify({ ...r1, old: r1.old.slice(0, 6), r: undefined }));
if (r1.n !== 87) fail(`${r1.n} prospects`);
if (r1.maxSame >= 3) fail(`${r1.maxSame} prospects still share one set of skills`);
if (r1.est !== 87) fail(`${r1.est} of 87 prospects marked as estimated`);
if (r1.kept !== 87) fail(`only ${r1.kept} of 87 kept their slot, overall, scoring, shot volume and height`);
if (!(r1.rim[0] > r1.rim[1] + 8 && r1.reb[0] > r1.reb[1] + 8 && r1.pass[1] > r1.pass[0] + 3 && r1.three[1] > r1.three[0])) fail("bigs and small guards are not shaped differently: " + JSON.stringify({ rim: r1.rim, reb: r1.reb, pass: r1.pass, three: r1.three }));
if (!r1.mara || r1.mara.rim < r1.rim[1] + 10 || r1.mara.reb < r1.reb[1] + 10) fail("Aday Mara does not play like a 7-foot center: " + JSON.stringify(r1.mara));
for (const o of r1.old) { const cap = o.ovr + [...Array(Math.max(0, 28 - o.age)).keys()].reduce((s, i) => s + (o.age + i <= 21 ? 8 : o.age + i <= 24 ? 6 : 4), 0); if (o.pot > Math.max(o.ovr, cap)) fail(`${o.n} (${o.age}) has potential ${o.pot} over the cap ${cap}`); }
if (!r1.old.some((o) => o.data > o.pot)) fail("no prospect 24 or older had his potential capped: " + JSON.stringify(r1.old.slice(0, 5)));

// 2. The same shapes in a second league.
const r2 = await page.evaluate(() => { const HG = window.HG; HG.newGame(2026, 0); }).then(look);
if (r2.r !== r1.r) fail("Aday Mara's skills differ between two leagues");

// 3. The draft list (Moves > Draft scouting) shows different strengths, not "scorer" on everyone.
const r3 = await page.evaluate(() => {
	const HG = window.HG; HG.UI.sheet = null; HG.UI.tab = "moves"; HG.UI.moves = "draft"; HG.render();
	// (Stage 33a: the class is a table of ten a page; show them all, as Rows: All does)
	const per = document.querySelector('main select[data-a="tbper"]'); if (per) { per.value = "0"; per.dispatchEvent(new Event("change", { bubbles: true })); }
	const rows = [...document.querySelectorAll("main tr")].map((tr) => tr.innerText).filter((t) => /projected|undrafted/.test(t)).slice(0, 22);
	const tags = {}; for (const t of rows) for (const w of ["scorer", "shooter", "passer", "ball handler", "rebounder", "defender", "shot blocker"]) if (t.includes(w)) tags[w] = (tags[w] || 0) + 1;
	return { rows: rows.length, tags };
});
console.log("draft list tags (top 22):", JSON.stringify(r3));
if (r3.rows < 15) fail("draft list rows: " + r3.rows);
if (Object.keys(r3.tags).length < 4) fail("the draft list shows too few kinds of strengths: " + JSON.stringify(r3.tags));
if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await sleep(150); await page.screenshot({ path: `${SHOTS}/prospects-draft.png` }); }

// 4. The player page says the tendencies are estimated for him, and still says real stats for a real player.
const r4 = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, p = G.players.find((x) => x.n === "Aday Mara") || G.players.find((x) => x.tid === -2), real = G.players.find((x) => x.n === "LeBron James");
	const txt = (q) => { HG.UI.sheet = { k: "player", id: q.id }; HG.render(); return (document.querySelector(".sheet") || {}).innerText || ""; };
	const a = txt(p), b = txt(real); HG.UI.sheet = null; HG.render();
	return { est: /Both are estimates, not real stats/.test(a), wrong: /come from his real stats/.test(a), real: /Both come from his real stats/.test(b) };
});
console.log("player pages:", JSON.stringify(r4));
if (!r4.est || r4.wrong) fail("the estimated prospect's page does not say his tendencies are estimated");
if (!r4.real) fail("a real player's page lost the real-stats line");

// 5. A 2025-26 league saved by v21 (the old shared skills) is reshaped when it loads here, the same way.
const old = await browser.newPage(); await old.setViewport({ width: 390, height: 844 }); watchErrors(old, errors, { prefix: "v21 " });
await old.goto(OLD21, { waitUntil: "networkidle2" }); await sleep(800);
const sv = await old.evaluate(() => { const HG = window.HG; HG.newGame(2026, HG.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); HG.playDays(5); HG.save(true); const G = HG.G, ps = G.players.filter((p) => p.tid === -2); return { save: localStorage.getItem("hardwoodgm1"), same: new Set(ps.map((p) => p.r.slice(1, 16).join(","))).size, n: ps.length }; });
await old.close();
console.log("v21 save:", JSON.stringify({ prospects: sv.n, distinct: sv.same, bytes: sv.save ? sv.save.length : 0 }));
if (!sv.save || sv.same !== 1) fail("could not make a v21 save with the shared prospect skills");
await page.evaluate((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); }, sv.save); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
const r5 = await look();
console.log("v21 save here:", JSON.stringify({ n: r5.n, maxSame: r5.maxSame, est: r5.est, kept: r5.kept, mara: r5.mara }));
if (r5.n !== 87 || r5.maxSame >= 3 || r5.est !== 87) fail("the v21 save's prospects were not reshaped");
if (r5.r !== r1.r) fail("the v21 save's Aday Mara differs from a new league's");
await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
const r6 = await look();
if (r6.r !== r5.r || r6.maxSame >= 3) fail("reloading changed the reshaped prospects");
const r7 = await page.evaluate(() => { const HG = window.HG; HG.playDays(999, true); if (HG.G.phase === "playoffs") HG.playPlayoffs("all"); HG.simDraft(false); return { phase: HG.G.phase, est: HG.G.players.filter((p) => p.est && p.tid >= 0).length }; });
console.log("drafted:", JSON.stringify(r7));
if (r7.est < 30) fail("estimated prospects did not make it into the league through the draft");
// 6. A lone stand-in in an earlier class (JamesOn Curry, 2009) is reshaped too, and the stand-in never serves as a
// model for anyone.
const r8 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2009, 0); const T = "45,42,46,52,45,35,55,50,68,62,42,48,38,55,46", G = HG.G;
	const ps = G.players.filter((p) => p.tid === -2), jc = ps.find((p) => p.n === "JamesOn Curry");
	return { n: ps.length, stand: ps.filter((p) => p.r.slice(1, 16).join(",") === T).length, jc: jc ? { est: !!jc.est, same: jc.r.slice(1, 16).join(",") === T } : null, pool: estPool().filter((x) => x.r.slice(1, 16).join(",") === T).length };
});
console.log("2009 class:", JSON.stringify(r8));
if (!r8.jc || !r8.jc.est || r8.jc.same || r8.stand) fail("a lone stand-in prospect kept the shared skills: " + JSON.stringify(r8));
if (r8.pool) fail(`${r8.pool} stand-in rows are models for estimated prospects`);
// 7. A fantasy draft is left alone when it is saved and loaded again: every player waits to be picked there, so the
// prospect step must not touch real players' potential or skills.
const r9 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2026, 2); HG.startFantasy(); const G = HG.G, before = new Map(G.players.map((p) => [p.id, p.pot + "|" + p.r.join(",")]));
	const g = JSON.parse(JSON.stringify(G)); HG.migrate(g);
	return { n: g.players.length, changed: g.players.filter((p) => before.get(p.id) !== p.pot + "|" + p.r.join(",")).map((p) => p.n).slice(0, 5) };
});
console.log("fantasy draft reload:", JSON.stringify(r9));
if (r9.changed.length) fail("loading a fantasy draft changed players: " + r9.changed.join(", "));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
