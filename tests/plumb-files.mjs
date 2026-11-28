// League files carry every kept piece of the league (KEEP, whatever its kind: season snapshots, news lines, the
// scrapbook, yearbooks, plaques, advisors' kept plans …). A league is played through a season with a recap kept in the
// scrapbook, saved to a file (one league, then all leagues), and the file is imported into a browser that has never seen
// it: after a reload the scrapbook piece and the season snapshot are back and every kept record matches the original.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const browser = await launch();
const errors = [];
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const until = async (page, f, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await page.evaluate(f); if (v || Date.now() - t0 > ms) return v; await sleep(150); } };
const RECAP = "Rockets hold on late\nA stand-in paragraph about the game.";

// ---------- the first browser: a season with a kept recap ----------
const page = await phonePage(browser); watchErrors(page, errors, { prefix: "[home] " });
await stubClaude(page, (c) => (c.kind === "recap" ? { stream: RECAP } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await page.evaluate(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); H.playDays(5); H.UI.sheet = { k: "box", i: 0 }; H.render(); });
await page.evaluate(() => document.querySelector('.sheet [data-a="ai"][data-k^="recap:"]').click());
check(await until(page, () => !!document.querySelector('.sheet [data-a="stkeep"]')), "the recap is written and has a Keep button");
await page.evaluate(() => document.querySelector('.sheet [data-a="stkeep"]').click()); await sleep(300);
const scrapKey = await page.evaluate(() => document.querySelector('.sheet [data-aikey^="recap:"]').dataset.aikey);
// the rest of the season, the playoffs and the season's end (the snapshot is made there)
await page.evaluate(() => { const H = window.HG; H.UI.sheet = null; H.playDays(200); H.playPlayoffs(); H.UI.sheet = null; H.UI.tab = "home"; H.render(); });
await sleep(800);
const src = await page.evaluate(async (scrapKey) => {
	const H = window.HG, id = H.G.id; await H.KEEP.all(id);
	const recs = H.KEEP.now(id), kinds = [...new Set(recs.map((r) => r[0].split("|")[0]))].sort();
	return { id, phase: H.G.phase, recs: JSON.stringify(recs), kinds, scrap: await H.KEEP.get("scrap", scrapKey), snap: await H.KEEP.get("season", 2016) };
}, scrapKey);
check(src.phase === "draft" && src.scrap && src.snap && src.snap.s === 2016 && src.snap.champ, "the season ended with a snapshot and the kept recap", JSON.stringify({ phase: src.phase, kinds: src.kinds }));
console.log("kinds kept for the league:", src.kinds.join(", "));
const one = await page.evaluate(() => { const f = window.HG.leagueFile(false); return { name: f.name, text: f.text }; });
const inFile = JSON.parse(one.text).hgKeep;
check(inFile && JSON.stringify(inFile.recs) === src.recs, "the league file holds every kept record of the league, as kept", inFile && inFile.recs.length + " of " + JSON.parse(src.recs).length);
// a second league with a piece of its own, then the all-leagues file
await page.evaluate(async () => { const H = window.HG; H.act("newleague", {}); H.UI.season = 2005; H.newGame(2005, H.DATA.s2005.teams.findIndex((t) => t[0] === "DET")); H.playDays(2); await H.KEEP.put("scrap", "note", { text: "The second league's piece" }); H.save(true); });
const all = await page.evaluate(async () => { const H = window.HG; for (const l of H.leagues()) await H.KEEP.all(l.id); const f = H.leagueFile(true); return { name: f.name, text: f.text }; });
check(JSON.parse(all.text).leagues.length === 2, "the all-leagues file holds both leagues");

// ---------- a browser that has never seen these leagues ----------
async function fresh(file, label) {
	const ctx = await browser.createBrowserContext(), p = await ctx.newPage();
	await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
	watchErrors(p, errors, { prefix: `[${label}] ` });
	await p.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
	check(await p.evaluate(() => window.HG.leagues().length === 0), `${label}: no leagues yet`);
	await p.evaluate(async (f) => { await window.HG.importFiles([new File([f.text], f.name, { type: "application/json" })]); }, file);
	await sleep(600);
	return { ctx, p };
}
{
	const { ctx, p } = await fresh(one, "one league");
	const opened = await p.evaluate(() => window.HG.G && window.HG.G.phase);
	check(opened === "draft", "the league file opens straight away", opened);
	await p.reload({ waitUntil: "networkidle2" }); await sleep(500);
	await until(p, () => !!window.HG.KEEP.db, 20000);
	const back = await p.evaluate(async (scrapKey) => { const H = window.HG, id = H.G.id; H.KEEP.mem.clear(); H.KEEP.ready.clear(); await H.KEEP.all(id); return { recs: JSON.stringify(H.KEEP.now(id)), scrap: await H.KEEP.get("scrap", scrapKey), snap: await H.KEEP.get("season", 2016) }; }, scrapKey);
	check(back.scrap && back.scrap.text === src.scrap.text, "after a reload the scrapbook piece is back (from IndexedDB)", JSON.stringify(back.scrap).slice(0, 120));
	check(back.snap && JSON.stringify(back.snap) === JSON.stringify(src.snap), "after a reload the season snapshot is back, unchanged");
	check(back.recs === src.recs, "every kept record came back as it was", `${JSON.parse(back.recs).length} of ${JSON.parse(src.recs).length}`);
	// and the player sees them: the scrapbook in History, and Season in review built from the snapshot
	await p.evaluate(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "league"; H.UI.league = "history"; H.render(); });
	check(await until(p, () => /Rockets hold on late/.test(document.querySelector("main").innerText)), "the kept recap is listed in League > History");
	await p.evaluate(() => { const H = window.HG; H.UI.sheet = { k: "review", s: 2016 }; H.render(); });
	const champ = src.snap.champ.region + " " + src.snap.champ.name;
	check(await until(p, () => document.querySelector(".sheet") && document.querySelector(".sheet").innerText.length > 200), "Season in review opens");
	// (textContent: the champion's name is in a heading drawn in capitals, which innerText would return)
	const rev = await p.evaluate(() => document.querySelector(".sheet").textContent.replace(/\s+/g, " "));
	check(rev.includes(champ), "Season in review names the champion from the snapshot", champ);
	await p.screenshot({ path: "tests/shots/plumb-files-review.png" });
	await ctx.close();
}
{
	const { ctx, p } = await fresh(all, "all leagues");
	const got = await p.evaluate(async () => { const H = window.HG, ls = H.leagues(); const out = []; for (const l of ls) { await H.KEEP.all(l.id); out.push({ name: l.name, n: H.KEEP.now(l.id).length, scrap: (await H.KEEP.list("scrap", l.id)).map((x) => x.value.text) }); } return out; });
	const hou = got.find((x) => /Houston/.test(x.name)), det = got.find((x) => /Detroit/.test(x.name));
	check(got.length === 2 && hou && det, "both leagues come in from the all-leagues file", JSON.stringify(got.map((x) => x.name)));
	check(hou && hou.n === JSON.parse(src.recs).length && hou.scrap.includes(src.scrap.text), "the first league has all its kept records", hou && hou.n);
	check(det && det.scrap.length === 1 && det.scrap[0] === "The second league's piece", "the second league has its own piece only", JSON.stringify(det && det.scrap));
	await ctx.close();
}

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
