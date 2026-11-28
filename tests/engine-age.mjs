// Aging, retirement and the top of the league (R4, P1, R6).
// node tests/engine-age.mjs (server on PORT). SHOTS=<folder> also saves a phone screenshot of the retirement notice.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 600000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// 1. Retirement chances in a 2025-26 league: stars and players under contract rarely go on age alone.
const r1 = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2026, HG.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); const G = HG.G, S = G.season;
	const old = G.players.filter((p) => p.tid >= 0 && S - p.born >= 34), ch = (p) => window.retireChance(p, S - p.born, S);
	const named = Object.fromEntries(["LeBron James", "Kevin Durant", "Stephen Curry", "James Harden", "Chris Paul"].map((n) => { const p = G.players.find((x) => x.n === n); return [n, p ? [S - p.born, p.ovr, p.exp > S ? "under contract" : "expiring", +ch(p).toFixed(2)] : null]; }));
	const fa = { n: "x", ovr: 75, tid: -1, exp: S }, star = { ovr: 88, tid: 3, exp: S }, low = { ovr: 58, tid: 3, exp: S + 2 };
	return { n34: old.length, expected: +old.reduce((s, p) => s + ch(p), 0).toFixed(1), stars80: old.filter((p) => p.ovr >= 80).map((p) => +ch(p).toFixed(2)), named,
		fa31: window.retireChance(fa, 31, S), fa36: +window.retireChance(fa, 36, S).toFixed(2), star38: +window.retireChance(star, 38, S).toFixed(2), star40: +window.retireChance(star, 40, S).toFixed(2), low35: window.retireChance(low, 35, S), young: window.retireChance({ ovr: 70, tid: 3, exp: S }, 30, S) };
});
console.log("2026 start:", JSON.stringify(r1));
if (r1.expected > 18 || r1.expected < 6) fail(`expected retirements among ${r1.n34} rostered players 34+ after 2025-26: ${r1.expected} (want about 8-16)`);
for (const [n, v] of Object.entries(r1.named)) if (v && v[1] >= 80 && v[3] > .3) fail(`${n} (${v.join(", ")}) has a ${v[3]} chance of retiring`);
if (r1.fa31 !== 0) fail("an unsigned 31-year-old rated 75 still retires");
if (!(r1.star38 < .2 && r1.star40 < .3)) fail(`an 88 at 38/40 retires with ${r1.star38}/${r1.star40}`);
if (r1.low35 !== 1 || r1.young !== 0) fail("a 35-year-old rated 58 should retire and a 30-year-old should not");

// 2. One of your own players retires: a news line and a plain notice on the draft screen, with the money freed.
const r2 = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, S = G.season, p = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => a.ovr - b.ovr)[0];
	p.born = S - 39; p.ovr = 58; p.exp = S + 1; p.sal = 6.5; const name = p.n;
	HG.playDays(999, true); HG.playPlayoffs("all");
	HG.UI.sheet = null; HG.UI.tab = "moves"; HG.UI.moves = "draft"; HG.render();
	const main = document.querySelector("main").innerText;
	return { name, phase: G.phase, gone: !G.players.some((x) => x.n === name && x.born === S - 39), news: (G.news.find((x) => x.t.includes(name) && /retiring/.test(x.t)) || {}).t || "", screen: main.split("\n").find((l) => l.includes(name) && /retiring/i.test(l)) || "", ret: G.retMine };
});
console.log("your retiree:", JSON.stringify(r2));
if (!r2.gone) fail("the user's 39-year-old rated 58 did not retire");
if (!/is retiring at 39\. His \$6\.5M a year comes off your books\./.test(r2.news)) fail("news line for your retiree: " + r2.news);
const freed = r2.ret ? r2.ret.rows.reduce((s, x) => s + x[1], 0) : 0;
if (!(r2.screen.includes(r2.name) && r2.screen.includes(`That takes $${Math.round(freed * 10) / 10}M a year off your books.`) && freed >= 6.5)) fail("draft screen notice: " + r2.screen);
if (SHOTS) { await page.evaluate(() => window.scrollTo(0, 0)); await sleep(150); await page.screenshot({ path: `${SHOTS}/retire-draft.png` }); }

// 3. Development: about 15 players 90+ after an offseason, the 30th best about 86, and unsigned free agents are
// rebalanced with everyone else.
const r3 = await page.evaluate(() => {
	const HG = window.HG, G = HG.G; HG.simDraft(false); if (G.phase === "resign") HG.finishResign();
	const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) { const p = mine.shift(); p.tid = -1; p.ask = 1; p.askY = 1; }
	HG.fillMine(); for (let d = 0; d < 29; d++) HG.faAdvance(1);
	const fa = G.players.filter((p) => p.tid === -1 && p.r.length >= 15).sort((a, b) => b.ovr - a.ovr)[0]; fa.fresh = undefined; delete fa.fresh; const id = fa.id;
	// A skill whose best rating at the league's start was well under 99, so a 99 has to come down toward it.
	const k = [0, 1, 2, 3, 4, 7, 8, 9, 10].find((i) => G.dist && G.dist[i] && G.dist[i][0] <= 95); if (k != null) fa.r[k] = 99;
	HG.faAdvance(1);
	const ros = G.players.filter((p) => p.tid >= 0).sort((a, b) => b.ovr - a.ovr), f = G.players.find((p) => p.id === id);
	return { phase: G.phase, season: G.season, n90: ros.filter((p) => p.ovr >= 90).length, r30: ros[29].ovr, r100: ros[99].ovr, faR0: f && k != null ? f.r[k] : null, k, top: k != null ? G.dist[k][0] : null };
});
console.log("after the offseason:", JSON.stringify(r3));
if (r3.phase !== "regular") fail("season did not start: " + r3.phase);
if (r3.n90 < 11 || r3.n90 > 19) fail(`${r3.n90} players rated 90+ (real seasons: 13-16)`);
if (r3.r30 < 84 || r3.r30 > 88) fail(`30th best player rated ${r3.r30} (real: 85-86)`);
if (r3.k == null) fail("no skill with a top rating under 96 to test the free-agent rebalance with");
else if (r3.faR0 == null || r3.faR0 >= 99) fail(`an unsigned free agent's 99 rating (skill ${r3.k}, league top ${r3.top}) was not rebalanced: ${r3.faR0}`);
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
