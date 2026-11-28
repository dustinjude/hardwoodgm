// C19 "Buy, sell or hold?" on Home before the trade deadline. The Claude function is stubbed. Checks: the card shows only
// in the weeks before the deadline (and uses the stand-in when a league has no deadline); the facts carry the game's own
// race numbers, schedule, owner and job rule, ids for players and targets; a stance outside buy / sell / hold is left
// out with Ask again; every move is checked (wrong team or unknown ids dropped and counted, three at most) and becomes
// a button for the game's own tools: the game's price for a target with Load this trade (passing the trade check),
// Shop him to every team (the built-in search), Keep him (Find me a trade's keep list), Find me a trade for a position;
// no trade happens from the card; hidden once trading shuts; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let answer = (f) => {
	const mine = f.roster.map((p) => p.id), cheap = f.targets.slice().sort((a, b) => a.value - b.value)[0], other = cheap ? cheap.id : null;
	return { stance: "buy", headline: "Go get a big.", why: "You are in the race and the schedule is soft.",
		moves: [{ kind: "get", id: other, position: null, note: "A starter who fits." }, { kind: "shop", id: mine[mine.length - 1], position: null, note: "Bench piece." }, { kind: "shop", id: other, position: null, note: "Not yours." }, { kind: "keep", id: mine[0], position: null, note: "Your star." }, { kind: "get", id: null, position: "C", note: "A center." }] };
};
const ctl = await stubClaude(page, (c) => (c.kind === "deadline" ? { stop: "end_turn", data: answer(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const card = () => page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /^trade deadline/i.test(x.innerText)); return s ? s.innerText : null; });
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(10); HG.UI.tab = "home"; HG.render(); });
console.log("day 10, card:", !!(await card()));
if (await card()) fail("card shown long before the deadline");
const dl = await page.evaluate(() => { const HG = window.HG, G = HG.G, d = Math.floor(G.sched.length * 0.7); HG.playDays(d - 9 - G.day); HG.UI.tab = "home"; HG.render(); return { day: G.day, dl: d }; });
let t = await card(); console.log("near the deadline:", JSON.stringify(dl), t && t.replace(/\n+/g, " | "));
if (!t || !/9 days to the trade deadline/.test(t)) fail("no card nine days before the deadline");
await tap('[data-a="addlopen"]');
await tap('[data-a="ai"][data-k^="deadline:"]');
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ raceText: f.raceText, race: f.race, days: f.days, rest: f.rest, owner: f.owner, rule: f.rule.slice(0, 60), roster: f.roster.length, r0: f.roster[0], targets: f.targets.length, t0: f.targets[0], picks: f.picks.length, bytes: JSON.stringify(ctl.last().body).length }));
const race = await page.evaluate(() => { const HG = window.HG, G = HG.G, t = G.teams[G.userTid], st = HG.standings(t.cid); return { seed: st.indexOf(t) + 1 }; });
if (f.race.seed !== race.seed || !/in the (East|West)/.test(f.raceText) || f.days !== 9 || !f.rest.games || !/first three seasons/.test(f.rule) || !f.roster.every((p) => Number.isInteger(p.id))) fail("facts missing the game's numbers");
if (!f.targets.length) fail("no targets sent");
t = await card(); console.log("shown:", t.replace(/\n+/g, " | ").slice(0, 900));
if (!/Buy: add help/.test(t) || !/Go get a big/.test(t) || !/days to the deadline/.test(t) || !/Owner: /.test(t)) fail("stance, headline or the game's line missing");
const cards = await page.evaluate(() => [...document.querySelectorAll('[data-aikey^="deadline:"] .adcard')].map((c) => c.innerText.split("\n")[0]));
console.log("moves:", JSON.stringify(cards));
if (cards.length !== 3 || !/^Get /.test(cards[0]) || !/^Shop /.test(cards[1]) || !/^Keep /.test(cards[2])) fail("moves not checked to get, shop, keep");
if (!/1 of Claude's moves/.test(t)) fail("the dropped move isn't counted");
const before = await page.evaluate(() => JSON.stringify(window.HG.G.players.map((p) => p.tid)));
// keep: Find me a trade's keep list
const keepId = f.roster[0].id;
await tap('[data-a="addlkeep"]');
if (!(await page.evaluate((id) => window.HG.AD.AD_TF.keep.has(id), keepId))) fail("keep didn't mark him");
await page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /^trade deadline/i.test(x.innerText)); s.scrollIntoView({ block: "start" }); }); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-deadline.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail("sideways scroll");
// the game's price for the target
const hasLoad = await page.evaluate(() => !!document.querySelector('[data-a="addlload"]'));
console.log("game found a price:", hasLoad);
if (hasLoad) {
	await tap('[data-a="addlload"]');
	const ts = await page.evaluate(() => { const HG = window.HG, UI = HG.UI; return { tab: UI.moves, B: UI.tradeB.slice(), A: UI.tradeA.slice(), ok: HG.tradeCheck().ok }; });
	console.log("loaded:", JSON.stringify(ts));
	const tgt = f.targets.slice().sort((a, b) => a.value - b.value)[0], sentBetter = await page.evaluate((a, o) => a.some((id) => window.HG.G.players.find((p) => p.id === id).ovr >= o), ts.A, tgt.ovr);
	if (ts.tab !== "trade" || ts.B[0] !== tgt.id || !ts.ok || ts.A.includes(keepId) || sentBetter) fail("load didn't fill a deal that passes (without the kept player or anyone as good)");
} else {
	await tap('[data-a="addltick"]');
	const ts = await page.evaluate(() => ({ tab: window.HG.UI.moves, B: window.HG.UI.tradeB.slice() }));
	if (ts.tab !== "trade" || ts.B[0] !== f.targets.slice().sort((a, b) => a.value - b.value)[0].id) fail("the target wasn't picked on the trade screen");
}
if (before !== (await page.evaluate(() => JSON.stringify(window.HG.G.players.map((p) => p.tid))))) fail("a player moved without Make this trade");
// shop: the built-in search
await page.evaluate(() => { window.HG.UI.tab = "home"; window.HG.render(); });
await tap('[data-a="addlshop"]');
const shop = await page.evaluate(() => ({ tab: window.HG.UI.moves, A: window.HG.UI.tradeA.slice(), block: Array.isArray(window.HG.UI.block) }));
console.log("shop:", JSON.stringify(shop));
if (shop.tab !== "trade" || shop.A.length !== 1 || !shop.block) fail("shop didn't run the built-in search");
// a position: Find me a trade opens on that position
await page.evaluate(() => { window.HG.UI.tab = "home"; window.HG.render(); });
answer = () => ({ stance: "sell", headline: "Sell.", why: "Out of it.", moves: [{ kind: "get", id: null, position: "C", note: "A young center." }, { kind: "get", id: null, position: "X", note: "Bad." }] });
await page.evaluate(() => { const HG = window.HG; HG.playDays(1); HG.UI.tab = "home"; HG.render(); });
// the key moves by the week: force a fresh one
await page.evaluate(() => { const HG = window.HG; delete HG.AI[HG.AD.AD_dlKey()]; HG.render(); });
await tap('[data-a="ai"][data-k^="deadline:"]');
await tap('[data-a="addlfind"]');
const tf = await page.evaluate(() => ({ tab: window.HG.UI.moves, open: window.HG.AD.AD_TF.open, goal: window.HG.AD.AD_TF.goal, pos: window.HG.AD.AD_TF.pos }));
console.log("find me a trade:", JSON.stringify(tf));
if (tf.tab !== "trade" || !tf.open || tf.goal !== "young" || tf.pos !== "C") fail("position move didn't open Find me a trade");
// a stance outside the three
answer = () => ({ stance: "panic", headline: "", why: "", moves: [] });
await page.evaluate(() => { const HG = window.HG; delete HG.AI[HG.AD.AD_dlKey()]; HG.UI.tab = "home"; HG.render(); });
await tap('[data-a="ai"][data-k^="deadline:"]');
t = await card(); console.log("bad stance:", t.replace(/\n+/g, " | ").slice(0, 200));
if (!/wasn't buy, sell or hold/.test(t) || !/Ask again/.test(t)) fail("bad stance not left out");
// a league with no deadline uses the stand-in near the end of the season
const nodl = await page.evaluate(() => { const HG = window.HG, G = HG.G; G.set = G.set || {}; G.set.deadline = 0; const on1 = HG.AD.AD_dlOn(); const d = G.sched.length - 3; HG.playDays(d - 5 - G.day); const on2 = HG.AD.AD_dlOn(); HG.UI.tab = "home"; HG.render(); const s = [...document.querySelectorAll("section.adv")].find((x) => /^trade deadline/i.test(x.innerText)); G.set.deadline = 1; return { on1, on2, text: s ? s.innerText.split("\n").slice(0, 2).join(" ") : "" }; });
console.log("no deadline:", JSON.stringify(nodl));
if (nodl.on1 || !nodl.on2 || !/days? of trading left/i.test(nodl.text)) fail("no-deadline league doesn't use the stand-in");
// shut: no card
await page.evaluate(() => { const HG = window.HG; HG.UI.tab = "home"; HG.render(); });
console.log("after the deadline, card:", !!(await card()));
if (await card()) fail("card shown after trading shut");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("Go get a big")));
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
