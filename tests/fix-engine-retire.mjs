// Your own retiree with an extension signed this season (verify finding engine-2, P1): the news and the draft screen
// count the extension's salary as money coming off the books; a retiree with nothing owed still reads "His contract
// was up anyway." node tests/fix-engine-retire.mjs (server on PORT).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

const r = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2026, HG.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); const G = HG.G, me = G.userTid, S = G.season;
	HG.playDays(20, true);
	const mine = G.players.filter((p) => p.tid === me).sort((a, b) => a.ovr - b.ovr);
	// one extended veteran (extended the way the player page does), one whose deal simply ends
	let ext = null, msg = "";
	for (const p of mine) { if (p.ext) continue; const exp0 = p.exp; p.exp = S; msg = window.extend(p, 1); if (!msg && p.ext) { ext = p; break; } p.exp = exp0; }
	const done = mine.find((p) => p !== ext && !p.ext && p.exp === S) || mine.find((p) => p !== ext && !p.ext);
	if (!ext || !done) return { setup: false, msg };
	done.exp = S; for (const p of [ext, done]) p.born = S - 45; // 45 and older always retire after the Finals
	const info = { ext: [ext.n, ext.sal, ext.exp, ext.ext.sal, ext.ext.exp], done: [done.n, done.sal, done.exp] };
	HG.playDays(999, true); let k = 0; while (G.phase === "playoffs" && k++ < 400) HG.playPlayoffs("day");
	HG.UI.sheet = null; HG.UI.tab = "moves"; HG.UI.moves = "draft"; HG.render();
	const main = document.querySelector("main").innerText, line = (n) => (G.news.find((x) => x.t.includes(n) && /retiring/.test(x.t)) || {}).t || "";
	return { setup: true, info, phase: G.phase, newsExt: line(ext.n), newsDone: line(done.n), rows: G.retMine && G.retMine.rows, screen: main.split("\n").find((l) => /retiring/i.test(l) && l.includes(ext.n)) || main.split("\n").find((l) => /Retiring:/.test(l)) || "" };
});
console.log(JSON.stringify(r));
if (!r.setup) fail("setup: could not extend a player: " + r.msg);
else {
	const [n, , , xs] = r.info.ext, m = "$" + Math.round(xs * 10) / 10 + "M";
	if (!r.newsExt.includes(`His ${m} a year comes off your books.`)) fail("news for the extended retiree: " + r.newsExt);
	if (/was up anyway/.test(r.newsExt)) fail("the extended retiree's contract is called up: " + r.newsExt);
	if (!/His contract was up anyway\./.test(r.newsDone)) fail("news for the retiree with nothing owed: " + r.newsDone);
	const row = (r.rows || []).find((x) => x[0] === n), row2 = (r.rows || []).find((x) => x[0] === r.info.done[0]);
	if (!row || Math.abs(row[1] - xs) > 1e-9 || row[2] !== r.info.ext[4]) fail("retMine row for the extended retiree: " + JSON.stringify(row));
	if (!row2 || row2[1] !== 0) fail("retMine row for the retiree with nothing owed: " + JSON.stringify(row2));
	const free = (r.rows || []).reduce((s, x) => s + x[1], 0);
	if (!r.screen.includes(`That takes $${Math.round(free * 10) / 10}M a year off your books.`)) fail("draft screen line: " + r.screen);
}
if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await sleep(150); await page.screenshot({ path: `${SHOTS}/retire-ext-draft.png` }); }
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(errors.length ? 1 : 0);
