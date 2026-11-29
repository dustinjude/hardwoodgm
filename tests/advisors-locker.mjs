// C14 "Locker room" on Home. The Claude function is stubbed. Checks: the card shows only when the game's rules flag
// someone (names and the game's reasons first, four at most); the facts; only messages for players in the batch are
// kept (one each); one message open at a time; the reply buttons are the game's (playing time, the trading-block
// search) and work even when Claude can't be reached; a player doesn't write about the same thing again within three
// weeks, also after a reload (KEEP); the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, cardText, openCard } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, [], { ignore: /Failed to load resource|fonts|404/ });
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let down = false;
const ctl = await stubClaude(page, (c) => (c.kind !== "locker" || down ? null : { stop: "end_turn", data: { messages: [...c.facts.players.map((p) => ({ id: p.id, text: `Message from ${p.n} about: ${p.why}.` })), { id: 999999, text: "Not in the batch." }, { id: c.facts.players[0].id, text: "A second one for the same player." }] } }));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(400); return ok; };
// The card on Home, opened as the player opens it when it shares the story and advice section with other cards.
const card = () => cardText(page, "locker");
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(3); HG.UI.tab = "home"; HG.render(); });
const early = await page.evaluate(() => { const HG = window.HG, G = HG.G; return HG.AD.AD_lkFlags().map((f) => f.trig); });
console.log("flagged on day 3:", JSON.stringify(early), "card:", (await card()) ? "shown" : "none");
if (!early.length && (await card())) fail("card shown with nobody flagged");
// past the halfway point, with an injury and a player who wants more minutes
const setup = await page.evaluate(() => {
	const HG = window.HG, G = HG.G; HG.playDays(Math.ceil(G.sched.length / 2) - G.day + 1);
	const ros = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr);
	const hurt = ros.find((p) => !p.inj && p.exp !== G.season); hurt.inj = 9; hurt.injN = "sprained ankle";
	const bench = ros.find((p) => p.ovr >= 75 && p !== hurt && !p.inj && p.exp !== G.season) || ros[3]; bench.ovr = Math.max(bench.ovr, 75); bench.ls = null; bench.s[0] = 30; bench.s[1] = 30 * 15; bench.pt = 0;
	const cy = ros.find((p) => p !== hurt && p !== bench && !p.inj && p.ovr >= 70 && p.ovr < 86); cy.exp = G.season;
	HG.UI.tab = "home"; HG.render(); return { hurt: hurt.id, bench: bench.id, flags: HG.AD.AD_lkFlags().map((f) => [f.p.n, f.trig, f.why]) };
});
console.log("flagged:", JSON.stringify(setup.flags));
if (!setup.flags.some((f) => f[1] === "inj") || !setup.flags.some((f) => f[1] === "minutes") || setup.flags.length > 4) fail("expected injury and minutes flags, four at most");
let t = await card(); console.log("card before reading:", t.replace(/\n+/g, " | ").slice(0, 400));
if (!/want a word|wants a word/.test(t) || !/Read their messages/.test(t)) fail("card missing names, reasons or the button");
// reading them
if (!(await tap('[data-a="ai"][data-k^="locker:"]'))) fail("no read button");
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ team: f.team, players: f.players.map((p) => ({ id: p.id, n: p.n, why: p.why, pt: p.pt, mpg: p.mpg, mood: p.mood, slot: p.slot })) }));
console.log("bytes sent:", JSON.stringify(ctl.last().body).length);
if (f.players.length !== setup.flags.length || !f.players.every((p) => p.why && p.pt)) fail("facts missing");
t = await card(); console.log("card after reading:", t.replace(/\n+/g, " | ").slice(0, 600));
const shownMsgs = await page.evaluate(() => [...document.querySelectorAll(".adlkmsg")].map((x) => x.innerText));
console.log("open messages:", shownMsgs.length, "| bogus shown:", /Not in the batch|A second one/.test(t));
if (shownMsgs.length !== 1 || /Not in the batch|A second one/.test(t) || !/Message from/.test(t)) fail("message checks failed");
await page.evaluate(() => document.querySelector('[data-hc="locker"]').scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-locker.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
// open the minutes player's message and answer: more minutes
if (await page.evaluate((id) => document.querySelector(`[data-a="adlkopen"][data-id="${id}"]`).getAttribute("aria-expanded") !== "true", setup.bench)) await tap(`[data-a="adlkopen"][data-id="${setup.bench}"]`);
console.log("one open at a time:", await page.evaluate(() => document.querySelectorAll(".adlkmsg").length === 1));
if (!(await page.evaluate(() => document.querySelectorAll(".adlkmsg").length === 1))) fail("not one message open");
await tap(`[data-a="adlk"][data-id="${setup.bench}"][data-k="more"]`);
const pt = await page.evaluate((id) => window.HG.G.players.find((p) => p.id === id).pt, setup.bench);
console.log("playing time after 'Give him more minutes':", pt, "| answered:", /You answered: Give him more minutes/.test(await card()));
if (pt !== 1) fail("more minutes not set");
// the trading-block search
const shopId = await page.evaluate(() => { const f = window.HG.AD.AD_lkFlags().find((x) => ["contract", "wont"].includes(x.trig)); return f ? f.p.id : null; });
if (shopId == null) fail("no contract-year player");
const shop = shopId == null ? null : await page.evaluate(async (id) => { const HG = window.HG; HG.UI.tab = "home"; HG.render(); await new Promise((r) => setTimeout(r, 100)); const b = document.querySelector(`[data-a="adlkopen"][data-id="${id}"]`); if (b && b.getAttribute("aria-expanded") !== "true") b.click(); await new Promise((r) => setTimeout(r, 200)); const s = document.querySelector(`[data-a="adlk"][data-id="${id}"][data-k="shop"]`); if (!s) return null; s.click(); await new Promise((r) => setTimeout(r, 300)); return { tab: HG.UI.tab, moves: HG.UI.moves, a: HG.UI.tradeA, block: Array.isArray(HG.UI.block) }; }, shopId);
console.log("see what teams would give:", JSON.stringify(shop));
if (shopId != null && (!shop || shop.tab !== "moves" || shop.a[0] !== shopId || !shop.block)) fail("trading-block search not run");
// three-week cooldown, kept across a reload
const kept = await page.evaluate(async () => { const v = await window.HG.KEEP.get("adv-locker", "cd"); return v ? Object.keys(v) : []; });
console.log("cooldowns kept:", JSON.stringify(kept));
if (kept.length < setup.flags.length) fail("cooldowns not kept");
await page.evaluate(() => { window.HG.save(true); });
await page.reload({ waitUntil: "networkidle2" }); await sleep(1200);
// a week later he is hurt again: still within three weeks, so he doesn't write about it again
const after = await page.evaluate((id) => { const HG = window.HG, G = HG.G; HG.playDays(8); G.players.find((x) => x.id === id).inj = 9; return HG.AD.AD_lkFlags().map((f) => [f.p.id, f.trig]); }, setup.hurt);
console.log("a week later, after a reload, hurt again:", JSON.stringify(after));
if (after.some(([id, trig]) => id === setup.hurt && trig === "inj")) fail("the same player wrote about the same thing within three weeks");
const later = await page.evaluate((id) => { const HG = window.HG, G = HG.G, p = G.players.find((x) => x.id === id); HG.playDays(16); p.inj = 9; return HG.AD.AD_lkFlags().some((f) => f.p.id === id && f.trig === "inj"); }, setup.hurt);
console.log("over three weeks later he can write again:", later);
if (!later) fail("cooldown never ended");
// Claude unavailable: the buttons still work
down = true;
await page.evaluate(() => { const HG = window.HG; HG.UI.tab = "home"; HG.render(); });
const anyFlag = await page.evaluate(() => { const fl = window.HG.AD.AD_lkFlags(); return fl.length ? fl[0].p.id : null; });
if (anyFlag != null) {
	await openCard(page, "locker");   // (the reload closed it)
	await tap('[data-a="ai"][data-k^="locker:"]'); await sleep(300);
	await tap(`[data-a="adlkopen"][data-id="${anyFlag}"]`);
	const btns = await page.evaluate((id) => [...document.querySelectorAll(`[data-a="adlk"][data-id="${id}"]`)].map((b) => b.innerText), anyFlag);
	console.log("without Claude, reply buttons:", JSON.stringify(btns), "| note:", ((await card()) || "").match(/These work on the online version|couldn't be written[^.]*/) ? "shown" : "none");
	if (!btns.length) fail("no reply buttons without Claude");
}
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("Message from")));
console.log("ERRORS", errors);
await browser.close();
