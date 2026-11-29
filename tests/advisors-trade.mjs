// C4 "Find me a trade" at the top of Moves > Trade. The Claude function is stubbed. Checks: the game builds offers for
// every goal, each passing its own trade check, without changing the trade screen or any player's team; the facts sent;
// that only deal numbers from the game's list are shown (each once, three at most), each re-judged with the game's own
// verdict, payroll and rating; Load this trade fills the trade screen; a deal broken by a roster change says so; kept
// players are never offered; More ideas and Not … are new calls that look further; nothing found means no call; the box
// is hidden after the deadline; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let answer = (f) => ({ picks: [{ deal: 2, why: "Second deal fits." }, { deal: 99, why: "Not on the list." }, { deal: 2, why: "Twice." }, { deal: 1, why: "First deal fits too." }], note: "Two good ones." });
const ctl = await stubClaude(page, (c) => (c.kind === "tradefind" ? { stop: "end_turn", data: answer(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(10); HG.UI.tab = "moves"; HG.UI.moves = "trade"; HG.render(); });
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };

// the game's own offers, for every goal: all pass, nothing left changed
const build = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, UI = HG.UI, AD = HG.AD, tids = JSON.stringify(G.players.map((p) => p.tid)), ui = JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]), order = JSON.stringify(G.order), out = {};
	for (const g of ["upgrade", "young", "now", "cap", "expiring"]) {
		AD.AD_TF.goal = g; const t0 = performance.now(), c = AD.AD_tfCands(AD.AD_tfKey()), ms = Math.round(performance.now() - t0);
		out[g] = { n: c.deals.length, ms, allPass: c.deals.every((d) => AD.AD_judge(d).ok), withAfter: c.deals.every((d) => d.after && d.after.rating.length === 2), ex: c.deals[0] && { A: c.deals[0].A.length, B: c.deals[0].B.length, PA: c.deals[0].PA.length, PB: c.deals[0].PB.length, after: c.deals[0].after } };
	}
	AD.AD_TF.goal = "upgrade";
	return { out, sameTids: tids === JSON.stringify(G.players.map((p) => p.tid)), sameUi: ui === JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]), sameOrder: order === JSON.stringify(G.order) };
});
console.log("offers by goal:", JSON.stringify(build.out));
console.log("teams, trade screen and lineup order unchanged:", build.sameTids, build.sameUi, build.sameOrder);
if (!build.sameTids || !build.sameUi || !build.sameOrder) fail("building offers changed the league or the trade screen");
for (const [g, x] of Object.entries(build.out)) { if (!x.allPass || !x.withAfter) fail(`${g}: an offer fails the game's own check`); if (x.ms > 4000) fail(`${g}: too slow (${x.ms} ms)`); }
if (!(build.out.upgrade.n >= 1)) fail("no upgrade offers built");
// the screen part uses whichever goal has the most offers this run (rosters and contracts vary a little)
const best = Object.entries(build.out).sort((a, b) => b[1].n - a[1].n)[0][0];
console.log("goal used for the screen:", best);
if (build.out[best].n < 2) fail("fewer than two offers for every goal");
const upgradeSendsBetter = await page.evaluate(() => { const AD = window.HG.AD, G = window.HG.G, by = (id) => G.players.find((p) => p.id === id); AD.AD_TF.goal = "upgrade"; return AD.AD_tfCands(AD.AD_tfKey()).deals.some((d) => d.A.some((id) => by(id).ovr >= Math.max(...d.B.map((x) => by(x).ovr)))); });
console.log("an upgrade that sends someone as good as he gets back:", upgradeSendsBetter);
if (upgradeSendsBetter) fail("upgrade offer sends a better player");

// open the box, find trades
console.log("closed at first:", await page.evaluate(() => !!document.querySelector('[data-a="adtfopen"]') && !document.querySelector('[data-a="adtfgo"]')));
await tap('[data-a="adtfopen"]');
await tap('[data-a="adtfpos"][data-k=""]');
await tap(`[data-a="adtfgoal"][data-k="${best}"]`);
if (!(await tap('[data-a="adtfgo"]'))) fail("no Find trades button");
await sleep(300);
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ goal: f.goal, deals: f.deals.length, d1: f.deals[0], roster: f.roster.length, rules: f.rules.slice(0, 30), next: f.next }));
console.log("bytes sent:", JSON.stringify(ctl.last().body).length);
if (JSON.stringify(ctl.last().body).length > 14000) fail("facts too big for the function");
if (!f.deals.length || !f.deals.every((d) => d.send.length + d.sendPicks.length && d.get.length + d.getPicks.length && d.rating.length === 2)) fail("deal facts missing");
const cards = await page.evaluate(() => [...document.querySelectorAll(".adcard")].map((c) => c.innerText.replace(/\n+/g, " | ")));
console.log("cards:", cards.length); cards.forEach((c) => console.log("  ", c.slice(0, 260)));
const notes = await page.evaluate(() => document.querySelector('[data-aikey^="tradefind:"]').innerText);
if (cards.length !== 2) fail("expected 2 cards (deal 99 and the repeat left out)");
if (!/1 of Claude's picks was not on the game's list/.test(notes)) fail("no note about the left-out pick");
if (!cards.every((c) => /The game says: They would accept this/.test(c) && /team rating \d+ → \d+/.test(c) && /Payroll \$/.test(c))) fail("a card without the game's verdict or numbers");
if (!/Second deal fits/.test(cards[0])) fail("cards not in Claude's order");
await page.evaluate(() => document.querySelector(".adcard").scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-trade.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));

// Load this trade
const key = await page.evaluate(() => document.querySelector('[data-aikey^="tradefind:"]').dataset.aikey);
await tap('[data-a="adtfload"]');
const loaded = await page.evaluate((k) => { const HG = window.HG, UI = HG.UI, d = HG.AD.AD_TFC[k].deals[1]; return { same: JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]) === JSON.stringify([d.tid, d.A, d.B, d.PA, d.PB]), verdict: ((m) => (document.querySelector("main").innerText.includes(m) ? m : "not on the screen: " + m))(HG.tradeCheck().msg) }; }, key);   // the game's own verdict, wherever the trade screen shows it
console.log("loaded into the trade screen:", loaded.same, "verdict:", loaded.verdict);
if (!loaded.same || !/would accept/.test(loaded.verdict || "")) fail("Load this trade did not fill the trade screen");

// a roster change breaks a deal: the card says so, with no Load button
await page.evaluate((k) => { const HG = window.HG, G = HG.G, d = HG.AD.AD_TFC[k].deals[1], p = G.players.find((x) => x.id === d.B[0]); p.tid = (d.tid + 1) % G.teams.length === G.userTid ? (d.tid + 2) % G.teams.length : (d.tid + 1) % G.teams.length; HG.render(); }, key);
const broken = await page.evaluate(() => [...document.querySelectorAll(".adcard")][0].innerText);
console.log("broken deal:", broken.replace(/\n+/g, " | ").slice(0, 200));
if (!/no longer works/.test(broken) || /Load this trade/.test(broken)) fail("a broken deal was still offered");
await page.evaluate((k) => { const HG = window.HG, G = HG.G, d = HG.AD.AD_TFC[k].deals[1], p = G.players.find((x) => x.id === d.B[0]); p.tid = d.tid; HG.render(); }, key);

// More ideas: a new call that skips what was shown
answer = (fx) => ({ picks: [{ deal: 1, why: "Another idea." }], note: "" });
let n0 = ctl.calls.length; await tap('[data-a="adtfmore"]'); await sleep(200);
const more = ctl.last().facts;
console.log("more ideas: new call", ctl.calls.length === n0 + 1, "earlier:", more.earlier.length, "overlap with shown:", await page.evaluate(() => { const AD = window.HG.AD, k = AD.AD_tfKey(); return AD.AD_TFC[k].deals.some((d) => AD.AD_TF.shown.has([d.tid, d.A.slice().sort().join("."), d.B.slice().sort().join("."), d.PA.slice().sort().join("."), d.PB.slice().sort().join(".")].join("|"))); }));
if (ctl.calls.length !== n0 + 1 || more.earlier.length < 2) fail("More ideas did not look further");
// Not …: leaves that player out
const notId = await page.evaluate(() => +document.querySelector('[data-a="adtfnot"]').dataset.id);
n0 = ctl.calls.length; await tap('[data-a="adtfnot"]'); await sleep(200);
const notF = ctl.last().facts, notName = await page.evaluate((id) => window.HG.G.players.find((p) => p.id === id).n, notId);
console.log("not", notName, ": new call", ctl.calls.length === n0 + 1, "left out in facts:", notF.not.includes(notName), "offered again:", notF.deals.some((d) => d.get.some((p) => p.n === notName)));
if (ctl.calls.length !== n0 + 1 || !notF.not.includes(notName) || notF.deals.some((d) => d.get.some((p) => p.n === notName))) fail("Not … did not leave him out");

// kept players are never sent
const kept = await page.evaluate(() => { const HG = window.HG, G = HG.G, AD = HG.AD, best = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr).slice(0, 3).map((p) => p.id); best.forEach((id) => AD.AD_TF.keep.add(id)); const c = AD.AD_tfCands(AD.AD_tfKey()); return { n: c.deals.length, sends: c.deals.some((d) => d.A.some((id) => best.includes(id))) }; });
console.log("with three players kept:", JSON.stringify(kept));
if (kept.sends) fail("a kept player was offered");
// nothing found: no call, a plain line
n0 = ctl.calls.length;
await page.evaluate(() => { const HG = window.HG, G = HG.G, AD = HG.AD; G.players.filter((p) => p.tid === G.userTid).forEach((p) => AD.AD_TF.keep.add(p.id)); AD.AD_TF.goal = "expiring"; HG.render(); });
await tap('[data-a="adtfgo"]');
const none = await page.evaluate(() => document.querySelector("section.adv").innerText);
console.log("nothing found: calls", ctl.calls.length - n0, "|", (none.match(/The game couldn't[^.]*\./) || [""])[0]);
if (ctl.calls.length !== n0 || !/couldn't build an offer/.test(none)) fail("an empty search called Claude or said nothing");
// after the deadline the box is gone
await page.evaluate(() => { const HG = window.HG; HG.G.day = 200; HG.render(); });
console.log("hidden after the deadline:", await page.evaluate(() => !document.querySelector('[data-a="adtfopen"],[data-a="adtfgo"]')));
if (await page.evaluate(() => !!document.querySelector('[data-a="adtfopen"],[data-a="adtfgo"]'))) fail("box shown after the deadline");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("deal fits")));
console.log("ERRORS", errors);
await browser.close();
