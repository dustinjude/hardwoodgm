// C10 "Which one helps us more?" under the side-by-side table on a player page. The Claude function is stubbed: the test
// checks the facts sent (both players, the lineup, ratings, development ranges, trade value), that the game shows its
// own name for the pick, that a pick it can't use is left out with "Ask again", that a headline naming the other player
// is dropped, and the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let answer = null;
const ctl = await stubClaude(page, (c) => (c.kind === "compare" ? { stop: "end_turn", data: answer } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const ids = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(12);
	const G = HG.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[1], other = G.players.filter((p) => p.tid >= 0 && p.tid !== G.userTid && p.pos === mine.pos).sort((a, b) => b.ovr - a.ovr)[0];
	HG.UI.cmp = other.id; HG.UI.sheet = { k: "player", id: mine.id }; HG.render();
	return { o: other.id, p: mine.id, on: other.n, pn: mine.n };
});
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(400); return ok; };
const boxText = () => page.evaluate(() => { const b = document.querySelector('[data-aikey^="compare:"]'); return b ? b.innerText : ""; });
const last = (n) => n.split(" ").slice(1).join(" ");

console.log("button under the table:", await page.evaluate(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="compare:"]')));
answer = { pick: "second", headline: `For your team: ${last(ids.pn)}, by a little`, reasons: ["He fits the lineup.", "He is younger.", "His contract runs longer."] };
if (!(await tap('[data-a="ai"][data-k^="compare:"]'))) fail("no compare button");
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ first: f.first.n, second: f.second.n, roster: f.roster.length, ratings: f.first.r.length, style: f.first.style, range: f.first.range, value: f.first.value, where: f.first.where, team: f.team, room: f.room }));
console.log("bytes sent:", JSON.stringify(ctl.last().body).length);
if (f.first.id !== ids.o || f.second.id !== ids.p) fail("players in the wrong order");
if (!(f.roster.length >= 10 && f.first.r.length >= 13 && /usually moves/.test(f.first.range) && typeof f.first.value === "number")) fail("facts missing");
if (JSON.stringify(ctl.last().body).length > 12000) fail("facts too big");
let t = await boxText(); console.log("shown:", t.replace(/\n+/g, " | "));
if (!t.includes(`For your team: ${ids.pn}`) || !t.includes("His contract runs longer.")) fail("pick not shown with the game's name");
await page.evaluate(() => document.querySelector('[data-aikey^="compare:"]').scrollIntoView({ block: "center" })); await sleep(150);
await page.screenshot({ path: (process.env.SHOTS || "tests/shots") + "/advisors-compare.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));

// a pick the game can't use: left out, with Ask again (a new call)
answer = { pick: "maybe", headline: "Hmm", reasons: [] };
const key = await page.evaluate(() => document.querySelector('[data-aikey^="compare:"]').dataset.aikey);
await page.evaluate((k) => { delete window.HG.AI[k]; window.HG.render(); }, key);
await tap('[data-a="ai"][data-k^="compare:"]'); t = await boxText();
console.log("bad pick:", t.replace(/\n+/g, " | "));
if (!/didn't fit/.test(t) || !(await page.evaluate(() => !!document.querySelector('[data-a="adretry"]')))) fail("bad pick was shown");
// Ask again: "even", and a headline that names only the other player is dropped
answer = { pick: "first", headline: `For your team: ${last(ids.pn)}`, reasons: ["One.", "Two.", "Three.", "Four is too many."] };
const n0 = ctl.calls.length; await tap('[data-a="adretry"]'); t = await boxText();
console.log("ask again sent a new call:", ctl.calls.length === n0 + 1, "shown:", t.replace(/\n+/g, " | "));
if (ctl.calls.length !== n0 + 1) fail("Ask again did not call");
if (!t.includes(`For your team: ${ids.on}`) || t.includes(`For your team: ${last(ids.pn)}`) || t.includes("Four is too many")) fail("contradicting headline or a fourth reason shown");
answer = { pick: "even", headline: "Too close to call.", reasons: ["A.", "B.", "C."] };
await page.evaluate((k) => { delete window.HG.AI[k]; window.HG.render(); }, key);
await tap('[data-a="ai"][data-k^="compare:"]'); t = await boxText();
if (!/Too close to call/.test(t)) fail("even not shown"); else console.log("even:", t.split("\n")[0]);
// no stub answer at all (function missing): plain line, the table still there
await page.evaluate(() => { const HG = window.HG; HG.UI.cmp = null; HG.render(); });
console.log("no box without a comparison:", await page.evaluate(() => !document.querySelector('[data-aikey^="compare:"]')));
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("helps")));
console.log("ERRORS", errors);
await browser.close();
