// C22 and C24: talking back to their GM and to the agent, and contract talks. The Claude function is stubbed. Checks:
// the counteroffer box only when they want more; the game's counters each pass the trade check and leave the trade
// screen as it was; Claude picks by number (a bad number falls back to the game's own first answer); Load their counter
// fills a deal that passes; the agent's follow-ups show the game's numbers in bold and send them as fixed; contract
// talks: the rule (no talks at the minimum or for an 85+ star at full discount, half for 85+), a floor that doesn't
// move on reload, counters, three offers then talks off, an accepted offer signs at the agreed salary through the
// game's checks, the talk kept in the save across a reload, the agent's tip clamped and checked, words turned into an
// offer only for the stepper, the migration step for old or broken talks; and the phone layout. Also prints the
// discount the rule allows across a free-agent market. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let counterPick = 2, tip = null, words = { salary: 8, years: 2, read: "Eight million a year for two years." };
const ctl = await stubClaude(page, (c) => {
	if (c.kind === "counter") return { stop: "end_turn", data: { pick: counterPick, gm_says: "We're rebuilding, so we want youth." } };
	if (c.kind === "agent") return { stream: "My client knows his worth." };
	if (c.kind === "agenttalk") return { stop: "end_turn", data: { says: `Here's the thing about ${c.facts.mode}.`, tip } };
	if (c.kind === "offerwords") return { stop: "end_turn", data: words };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(450); return ok; };
const text = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.innerText : null; }, sel);
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(10); HG.UI.tab = "moves"; HG.UI.moves = "trade"; HG.render(); });

/* ---------- their GM's counteroffer ---------- */
const setup = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, UI = HG.UI, AD = HG.AD, me = G.userTid, mine = G.players.filter((p) => p.tid === me).sort((a, b) => a.ovr - b.ovr);
	for (const p of G.players.filter((q) => q.tid >= 0 && q.tid !== me && q.ovr >= 72 && q.ovr <= 86 && q.exp >= G.season).sort((a, b) => a.ovr - b.ovr)) {
		UI.tradeTid = p.tid; UI.tradeA = [mine[0].id]; UI.tradePA = []; UI.tradeB = [p.id]; UI.tradePB = [];
		const c = HG.tradeCheck(); if (c.ok || !/want more|not interested/.test(c.msg)) continue;
		const before = JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]), cands = AD.AD_ctCands(AD.AD_ctDeal(AD.AD_tsig()));
		if (cands.length < 1) continue;
		HG.render();
		return { tid: p.tid, target: p.n, msg: c.msg, n: cands.length, how: cands.map((x) => x.how), allPass: cands.every((x) => AD.AD_judge(x.d).ok), same: before === JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]) };
	}
	return null;
});
console.log("trade set up:", JSON.stringify(setup));
if (!setup) fail("no deal found that wants more with a counter");
else {
	counterPick = Math.min(2, setup.n);
	if (!setup.allPass) fail("a counter fails the game's trade check");
	if (!setup.same) fail("building counters changed the trade screen");
	if (!(await text(".adct"))) fail("no counteroffer box when they want more");
	// half typed, the screen redraws on its own (as when a kept piece is read back): the words and the keyboard stay
	await settle(page); await page.type("#adctsay", "I'd rather keep"); await page.evaluate(() => renderKeepTyping()); await page.keyboard.type(" my young guys");
	const kept = await page.evaluate(() => [document.querySelector("#adctsay").value, document.activeElement && document.activeElement.id]);
	if (kept[0] !== "I'd rather keep my young guys" || kept[1] !== "adctsay") fail("a redraw while typing lost the words or the focus: " + JSON.stringify(kept));
	await tap('[data-a="adctask"]');
	const f = ctl.last().facts;
	console.log("counter facts:", JSON.stringify({ say: f.say, value: f.value, packages: f.packages.map((x) => [x.n, x.add.length, x.keep.length]), bytes: JSON.stringify(ctl.last().body).length }));
	if (ctl.last().kind !== "counter" || !/young guys/.test(f.say) || !(f.value.short > 0) || f.packages.length !== setup.n) fail("counter facts wrong");
	let t = await text(".adct"); console.log("counter shown:", t.replace(/\n+/g, " | ").slice(0, 400));
	if (!/Their counter:/.test(t) || !/The game says: They would accept this/.test(t) || !/rebuilding/.test(t) || /wasn't one of the counters/.test(t)) fail("counter card wrong");
	await page.evaluate(() => document.querySelector(".adct").scrollIntoView({ block: "center" })); await sleep(120);
	await page.screenshot({ path: SHOTS + "/advisors-talks-counter.png" });
	await tap('[data-a="adctload"]');
	const ld = await page.evaluate(() => { const HG = window.HG, AD = HG.AD, UI = HG.UI; return { ok: HG.tradeCheck().ok, A: UI.tradeA.length, B: UI.tradeB.length }; });
	console.log("loaded counter:", JSON.stringify(ld));
	if (!ld.ok) fail("loaded counter doesn't pass");
	// a pick that isn't on the list: the game's own first answer
	counterPick = 99;
	await page.evaluate((tid, name) => { const HG = window.HG, G = HG.G, UI = HG.UI, me = G.userTid, mine = G.players.filter((p) => p.tid === me).sort((a, b) => a.ovr - b.ovr), p = G.players.find((q) => q.n === name); UI.tradeTid = tid; UI.tradeA = [mine[0].id]; UI.tradePA = []; UI.tradeB = [p.id]; UI.tradePB = []; HG.render(); }, setup.tid, setup.target);
	await tap('[data-a="adctask"]');
	t = await text(".adct"); console.log("bad pick:", (t.match(/[^\n]*game's own answer[^\n]*/) || ["none"])[0]);
	if (!/game's own answer/.test(t)) fail("bad pick didn't fall back to the game's answer");
}

/* ---------- the agent's follow-ups ---------- */
const fa = await page.evaluate(() => { const HG = window.HG, G = HG.G; let p = G.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr).find((x) => x.ovr < 85); p.ask = 6.4; p.askY = 2; HG.UI.sheet = { k: "player", id: p.id }; HG.render(); return { id: p.id, n: p.n }; });
await tap('[data-a="ai"][data-k^="agent:"]');
let chips = await page.evaluate(() => [...document.querySelectorAll('[data-a="adat"]')].map((b) => b.innerText));
console.log("follow-ups:", JSON.stringify(chips));
if (!chips.includes("What about 1 year?") || !chips.includes("Why so high?") || !chips.includes("Who else wants him?") || chips.includes("What about 2 years?")) fail("follow-up chips wrong");
await tap('[data-a="adat"][data-q="y3"]');
let af = ctl.last().facts; console.log("follow-up facts:", JSON.stringify({ mode: af.mode, q: af.q, answer: af.answer, before: af.before }));
const p3 = await page.evaluate((id) => window.HG.askFor(window.HG.G.players.find((p) => p.id === id), 3), fa.id);
if (af.mode !== "followup" || !af.answer.includes("$" + p3 + "M a year") || !/knows his worth/.test(af.before)) fail("follow-up facts wrong");
let at = await text(".adat"); console.log("follow-up shown:", at.replace(/\n+/g, " | "));
if (!new RegExp("3 years: \\$" + p3 + "M a year").test(at) || !/Here's the thing about followup/.test(at)) fail("follow-up not shown with the game's number");
await page.evaluate(() => document.querySelector(".adat").scrollIntoView({ block: "center" })); await sleep(120);
await page.screenshot({ path: SHOTS + "/advisors-talks-agent.png" });

/* ---------- contract talks ---------- */
const rule = await page.evaluate(() => {
	const HG = window.HG, G = HG.G, AD = HG.AD, fa = G.players.filter((x) => x.tid === -1);
	const star = fa.slice().sort((a, b) => b.ovr - a.ovr)[0], keep = [star.ask, star.askY, star.ovr];
	star.ask = 20; star.askY = 3; star.ovr = 80; const d80 = AD.AD_tkRule(star, false); star.ovr = 88; const d88 = AD.AD_tkRule(star, false); star.ask = 1; const dmin = AD.AD_tkRule(star, false);
	[star.ask, star.askY, star.ovr] = keep;
	return { d80, d88, dmin };
});
console.log("rule:", JSON.stringify(rule));
if (!(rule.d80 > 0 && Math.abs(rule.d88 - rule.d80 / 2) < 1e-9 && rule.dmin === 0)) fail("discount rule wrong (85+ half, none at the minimum)");
// one free agent with a real price, during the season
const tk = await page.evaluate((id) => { const HG = window.HG, AD = HG.AD, G = HG.G, p = G.players.find((x) => x.id === id); p.ask = 9; p.askY = 3; G.set = G.set || {}; G.set.cap = Math.ceil(G.players.filter((x) => x.tid === G.userTid).reduce((s, x) => s + x.sal, 0) + 25); const me = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (G.players.filter((x) => x.tid === G.userTid).length > 13) { const q = me.shift(); q.tid = -1; q.ask = 1; q.askY = 1; } HG.UI.sheet = { k: "player", id }; HG.render(); return { floor: AD.AD_tkFloor(p, 3, false), price: HG.askFor(p, 3), frac: AD.AD_tkFrac(p), d: AD.AD_tkRule(p, false) }; }, fa.id);
console.log("talks for", fa.n, JSON.stringify(tk));
if (!(tk.floor < tk.price && tk.floor >= tk.price * (1 - 0.081))) fail("floor out of range");
await tap('[data-a="adtkopen"]');
let box = await text(".adtk"); console.log("talks box:", box && box.replace(/\n+/g, " | ").slice(0, 300));
if (!box || !/Send offer/.test(box) || !/3 offers left today/.test(box)) fail("talks box missing");
await page.evaluate(() => document.querySelector(".adtk").scrollIntoView({ block: "start" })); await sleep(120);
await page.screenshot({ path: SHOTS + "/advisors-talks-offer.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail("sideways scroll");
// a low offer: a counter
for (let i = 0; i < 8; i++) await page.evaluate(() => { const b = document.querySelector('[data-a="adtks"][data-v="-0.5"]'); if (b && !b.disabled) b.click(); });
await sleep(300);
await tap('[data-a="adtksend"]');
let talk = await page.evaluate((id) => JSON.stringify(window.HG.G.players.find((p) => p.id === id).talk), fa.id);
box = await text(".adtk"); console.log("after a low offer:", talk, "|", (box.match(/His agent counters[^\n]*/) || ["none"])[0]);
if (!/His agent counters at \$[\d.]+M a year for 3 years/.test(box)) fail("no counter after a low offer");
const c1 = JSON.parse(talk).c.s;
if (!(c1 >= tk.floor && c1 <= tk.price)) fail("counter outside the floor and price");
// the agent explains the game's answer; his facts never carry the floor
await tap('[data-a="ai"][data-k^="agenttalk:r:"]');
af = ctl.last().facts; console.log("round facts:", JSON.stringify({ mode: af.mode, answer: af.answer, offers: af.offers, left: af.left }));
if (af.mode !== "round" || !/counters at/.test(af.answer) || "floor" in af || af.offers.length !== 1) fail("round facts wrong");
// kept in the save across a reload; the floor doesn't move
await page.evaluate(() => window.HG.save(true)); await sleep(300);
await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
const after = await page.evaluate((id) => { const HG = window.HG, p = HG.G.players.find((x) => x.id === id); return { talk: p.talk, floor: HG.AD.AD_tkFloor(p, 3, false) }; }, fa.id);
console.log("after reload:", JSON.stringify(after));
if (!after.talk || after.talk.n !== 1 || after.floor !== tk.floor) fail("talk not kept or floor moved after a reload");
await page.evaluate((id) => { window.HG.UI.sheet = { k: "player", id }; window.HG.render(); }, fa.id);
box = await text(".adtk"); if (!/His agent counters/.test(box || "")) fail("counter not shown after a reload");
// two more low offers: talks off
for (let k = 0; k < 2; k++) { for (let i = 0; i < 12; i++) await page.evaluate(() => { const b = document.querySelector('[data-a="adtks"][data-v="-0.5"]'); if (b && !b.disabled) b.click(); }); await sleep(200); await tap('[data-a="adtksend"]'); }
box = await text(".adtk"); console.log("after three low offers:", (box.match(/No\. Talks are off[^\n]*/) || ["none"])[0]);
if (!/No\. Talks are off until tomorrow/.test(box) || /Send offer/.test(box)) fail("talks not off after three");
// another free agent: offer at the floor is accepted and signs at that salary
const g2 = await page.evaluate(() => { const HG = window.HG, AD = HG.AD, G = HG.G, p = G.players.filter((x) => x.tid === -1 && !x.talk && x.ovr < 85).sort((a, b) => b.ovr - a.ovr)[1]; p.ask = 7; p.askY = 2; const f = AD.AD_tkFloor(p, 2, false); AD.AD_TK.draft[p.id] = { s: f, y: 2 }; AD.AD_TK.open = p.id; HG.UI.sheet = { k: "player", id: p.id }; HG.render(); return { id: p.id, f, price: HG.askFor(p, 2) }; });
await tap('[data-a="adtksend"]');
box = await text(".adtk"); console.log("offer at the floor:", (box.match(/He'll take[^\n]*/) || ["none"])[0], "|", (box.match(/Sign him:[^\n]*/) || ["no sign button"])[0]);
if (!/He'll take/.test(box) || !/Sign him: \$/.test(box)) fail("floor offer not accepted");
await tap('[data-a="adtksign"]');
const sg = await page.evaluate((id) => { const p = window.HG.G.players.find((x) => x.id === id); return { tid: p.tid, sal: p.sal, talk: p.talk, me: window.HG.G.userTid }; }, g2.id);
console.log("signed:", JSON.stringify(sg), "price was", g2.price);
if (sg.tid !== sg.me || Math.abs(sg.sal - g2.f) > 1e-9 || sg.talk) fail("not signed at the agreed salary");
// the agent's tip, clamped and checked; words turned into an offer for the stepper only
const g3 = await page.evaluate(() => { const HG = window.HG, AD = HG.AD, G = HG.G, p = G.players.filter((x) => x.tid === -1 && !x.talk && x.ovr < 85).sort((a, b) => b.ovr - a.ovr)[2]; p.ask = 8; p.askY = 2; AD.AD_TK.open = p.id; HG.UI.sheet = { k: "player", id: p.id }; HG.render(); return { id: p.id, p2: HG.askFor(p, 2) }; });
tip = { salary: 99, years: 2 };
await tap('[data-a="adtkmore"]');
await tap('[data-a="ai"][data-k^="agenttalk:a:"]');
box = await text(".adtk"); console.log("tip:", (box.match(/His agent's idea[^\n]*/) || ["none"])[0]);
if (!new RegExp("His agent's idea: \\$" + g3.p2 + "M a year for 2 years \\(moved by the game").test(box)) fail("tip not clamped to his price");
await settle(page); await page.type("#adtkw", "eight million for two years");
await tap('[data-a="adtkwords"]');
const wf = ctl.last().facts; console.log("words facts:", JSON.stringify(wf));
if (ctl.last().kind !== "offerwords" || wf.words !== "eight million for two years") fail("words not sent");
box = await text(".adtk"); console.log("words read:", (box.match(/Read as[^\n]*/) || ["none"])[0]);
if (!/Read as \$8M a year for 2 years/.test(box)) fail("words not read into an offer");
const noTalk = await page.evaluate((id) => !window.HG.G.players.find((x) => x.id === id).talk, g3.id);
await tap('[data-a="adtkfill"][data-s="8"]');
const dr = await page.evaluate((id) => window.HG.AD.AD_TK.draft[id], g3.id);
console.log("stepper after words:", JSON.stringify(dr), "no offer sent yet:", noTalk);
if (!noTalk || !dr || dr.s !== 8 || dr.y !== 2) fail("words should only fill the stepper");
// the migration step: broken and old talks dropped, today's kept
const mig = await page.evaluate(() => { const HG = window.HG, G = HG.G, fa = G.players.filter((x) => x.tid === -1); fa[0].talk = { k: "x", n: 9 }; fa[1].talk = { k: `${G.season - 1}:fa:3`, n: 1, c: null, x: false, ok: null, log: [] }; fa[2].talk = { k: `${G.season}:regular:${G.day}`, n: 1, c: null, x: false, ok: null, log: [] }; HG.AD.AD_tkMigrate(G); HG.AD.AD_tkMigrate(G); return [!!fa[0].talk, !!fa[1].talk, !!fa[2].talk]; });
console.log("migration (broken, old, today):", JSON.stringify(mig));
if (JSON.stringify(mig) !== "[false,false,true]") fail("migration step wrong");
// how much the rule gives across a free-agent market (printed for the notes)
const mkt = await page.evaluate(() => { const HG = window.HG, AD = HG.AD, G = HG.G, ps = G.players.filter((x) => x.tid === -1 && x.ask > 1.5); const ds = ps.map((p) => 1 - AD.AD_tkFloor(p, p.askY, false) / HG.askFor(p, p.askY)); return { n: ps.length, mean: Math.round(1000 * ds.reduce((a, b) => a + b, 0) / (ds.length || 1)) / 10, max: Math.round(1000 * Math.max(0, ...ds)) / 10 }; });
console.log("discount at the floor across this market, %:", JSON.stringify(mkt));
if (mkt.max > 8.05) fail("a discount over 8%");
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
