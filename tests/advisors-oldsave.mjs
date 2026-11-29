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
		r.office = Math.min(...HG.MORE.map(([k]) => draw(() => { UI.tab = "more"; UI.more = k; }))); // every Office page; the shortest one counts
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
		// part 2: the free-agent and draft screens, and every facts builder that applies now
		r.fa = draw(() => { UI.sheet = null; UI.tab = "moves"; UI.moves = "fa"; });
		r.draft = draw(() => { UI.moves = "draft"; });
		if (AD.AD_dbOn()) try1("draftboard", AD.AD_dbKey());
		if (AD.AD_faOn()) try1("fashop", AD.AD_faKey());
		if (AD.AD_dlOn()) try1("deadline", AD.AD_dlKey());
		try1("summer", AD.AD_suKey(!G.phase || !["draft", "resign", "fa"].includes(G.phase)));
		UI.asks = [{ q: "Could we trade for someone from the Kings, or sign a free agent?", key: "ask:1" }]; try1("ask", "ask:1"); r.home2 = draw(() => { UI.sheet = null; UI.tab = "home"; }); UI.asks = [];
		// contract talks on a free agent: an offer is made and saved (a save-shape addition: p.talk)
		let fp = G.players.filter((p) => p.tid === -1 && p.ask != null && HG.askFor(p, p.askY) > 2 && p.ovr < 85).sort((a, b) => b.ovr - a.ovr)[0];
		if (!fp) { fp = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr).find((p) => p.ovr < 85); fp.ask = 6; fp.askY = 2; }
		AD.AD_TK.open = fp.id; r.talks = draw(() => { UI.sheet = { k: "player", id: fp.id }; });
		AD.AD_tkOffer(fp, 1, fp.askY, false); HG.save(true); UI.sheet = null;
		try1("agenttalk", `agenttalk:r:${fp.id}:${(() => { try { return Math.round(fp.ask * HG.mood(fp).k * 10) / 10; } catch (e) { return 0; } })()}:0:1:counter`);
		size.talkId = fp.id; size.talk = fp.talk ? fp.talk.n : null;
		return { r, size };
	});
	// the talk is in the save: it comes back after a reload, and the migration step keeps it
	await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const kept = await page.evaluate((id) => { const p = window.HG.G.players.find((x) => x.id === id); return p && p.talk ? p.talk.n : null; }, out.size.talkId);
	console.log(name, "talk kept after a reload:", kept);
	if (out.size.talk !== 1 || kept !== 1) fail(`${name}: contract talk not made or not kept in the save`);
	console.log(name, "phase", out.r.phase, "drawn:", JSON.stringify(out.r), "facts bytes:", JSON.stringify(out.size));
	for (const [k, v] of Object.entries(out.size)) { if (k === "talkId" || k === "talk") continue; if (typeof v === "string" && /THREW/.test(v)) fail(`${name}: ${k} ${v}`); if (typeof v === "number" && !/offers/.test(k) && v > 16000) fail(`${name}: ${k} facts too big (${v})`); }
	if (out.size.compare == null || out.size.owner == null) fail(`${name}: a facts builder returned nothing`);
	if (errors.length > before) fail(`${name}: console errors while drawing`);
	await page.close();
}
console.log("ERRORS", errors);
await browser.close();
