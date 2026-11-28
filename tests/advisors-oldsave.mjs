// The advisor features on leagues saved by the two older published versions (old/v20 in free agency, old/v21 in the
// middle of a season). Every screen they plug into is drawn and every facts builder runs, with console errors counted
// (a feature that throws logs one), and every facts object must fit the function's 16 KB limit. Needs the old versions
// served at PORT+20 and PORT+21 (run-all does that). Prints "ERRORS []" when everything held.
import { GAME, OLD20, OLD21, launch, watchErrors, sleep } from "./lib.mjs";
const browser = await launch();
const errors = [];
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
async function oldSave(url, make) {
	const old = await browser.newPage(); watchErrors(old, errors, { prefix: "OLD " });
	await old.goto(url, { waitUntil: "networkidle2" }); await sleep(900);
	const dump = await old.evaluate(make); await old.close(); return dump;
}
const inFA = () => { localStorage.clear(); const HG = window.HG; HG.newGame(2003, 5); HG.playDays(999); HG.playPlayoffs("all"); HG.simDraft(false); if (HG.G.phase === "resign") HG.finishResign(); HG.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { o, phase: HG.G.phase }; };
const midSeason = () => { localStorage.clear(); const HG = window.HG; HG.newGame(2010, 3); HG.playDays(45); HG.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { o, phase: HG.G.phase }; };
for (const [name, url, make] of [["v20 free agency", OLD20, inFA], ["v21 mid-season", OLD21, midSeason]]) {
	const dump = await oldSave(url, make);
	const page = await browser.newPage(); await page.setViewport({ width: 390, height: 844 }); const before = errors.length; watchErrors(page, errors, { prefix: name + " " });
	// no Claude function locally: any call gets a 404, which the boxes show as a plain line
	await page.goto(GAME, { waitUntil: "networkidle2" }); await page.evaluate((o) => { localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, dump.o); await page.reload({ waitUntil: "networkidle2" }); await sleep(1000);
	const out = await page.evaluate(() => {
		const HG = window.HG, G = HG.G, UI = HG.UI, AD = HG.AD, AIF = HG.AIF, r = { phase: G.phase }, size = {};
		const draw = (f) => { f(); HG.render(); return document.querySelector("main").innerText.length; };
		r.home = draw(() => { UI.sheet = null; UI.tab = "home"; });
		r.office = draw(() => { UI.tab = "more"; });
		r.trade = draw(() => { UI.tab = "moves"; UI.moves = "trade"; AD.AD_TF.open = true; });
		if (G.prog) r.prog = draw(() => { UI.sheet = { k: "prog" }; });
		const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr), other = G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid);
		UI.cmp = other.id; r.player = draw(() => { UI.sheet = { k: "player", id: mine[0].id }; }); UI.cmp = null; UI.sheet = null;
		const try1 = (kind, key) => { try { const f = AIF[kind](key); size[kind] = f ? JSON.stringify({ kind, facts: f }).length : null; } catch (e) { size[kind] = "THREW " + e.message; } };
		try1("compare", `compare:${other.id}:${mine[0].id}:${G.season}:${G.phase}`);
		if (G.prog) try1("progress", `progress:${G.id}:${G.prog.s}`);
		for (const g of ["upgrade", "cap"]) { AD.AD_TF.goal = g; const k = AD.AD_tfKey(); AD.AD_TFC[k] = AD.AD_tfCands(k); try1("tradefind", k); size["tradefind " + g + " offers"] = AD.AD_TFC[k].deals.length; }
		const n = AD.AD_next(); if (n) try1("pregame", AD.AD_pgKey(n));
		const fl = AD.AD_lkFlags(); size.lockerFlags = fl.map((f) => f.trig); if (fl.length) try1("locker", AD.AD_lkKey(fl));
		try1("owner", AD.AD_owKey());
		return { r, size };
	});
	console.log(name, "phase", out.r.phase, "drawn:", JSON.stringify(out.r), "facts bytes:", JSON.stringify(out.size));
	for (const [k, v] of Object.entries(out.size)) { if (typeof v === "string" && /THREW/.test(v)) fail(`${name}: ${k} ${v}`); if (typeof v === "number" && !/offers/.test(k) && v > 16000) fail(`${name}: ${k} facts too big (${v})`); }
	if (out.size.compare == null || out.size.owner == null) fail(`${name}: a facts builder returned nothing`);
	if (errors.length > before) fail(`${name}: console errors while drawing`);
	await page.close();
}
console.log("ERRORS", errors);
await browser.close();
