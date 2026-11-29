// C28 the assistant GM that looks things up and checks its ideas (Home). The Claude function is stubbed. Checks: the
// box is drawn by the feature with the same question field and Ask button; the game's lookups before the call (a team
// and a player named in the question, free agents' prices for every length, the game's own trade prices) with ids;
// the facts stay under the function's limit; ideas are checked before they become buttons (a trade the game accepts
// loads and passes; one it doesn't shows the game's version that does; a signing shows the game's price and uses the
// game's Sign button; a player id opens his page; nonsense is left out); a follow-up carries the conversation and the
// game's checks; "Ask again with the game's checks" sends them; a new conversation clears them; an old-style text reply
// still shows; nothing in the league changes from here; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let answer = () => ({ answer: "Nothing to add.", ideas: [] });
const ctl = await stubClaude(page, (c) => (c.kind === "ask" ? (answer === "text" ? { stream: "A plain text answer from an older function." } : { stop: "end_turn", data: answer(c.facts) }) : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const box = () => page.evaluate(() => { const s = [...document.querySelectorAll("section")].find((x) => /^ask your assistant gm/i.test(x.innerText)); return s ? s.innerText : null; });
// (typing waits for the screen to settle: Home draws itself again once the kept pieces it shows are read)
const ask = async (q) => { await settle(page); await page.evaluate(() => { document.querySelector("#askq").value = ""; }); await page.type("#askq", q); await tap('[data-a="askgm"]'); await sleep(300); };
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(10); HG.UI.tab = "home"; HG.render(); });
const drawn = await page.evaluate(() => { const s = [...document.querySelectorAll("section")].find((x) => /^ask your assistant gm/i.test(x.innerText)); return !!s && !!s.querySelector("#askq") && !!s.querySelector('[data-a="askgm"]') && /checks every trade or signing/.test(s.innerText); });
console.log("box drawn by the feature:", drawn);
if (!drawn) fail("the assistant box isn't the feature's");
// a question naming a team and a player
const named = await page.evaluate(() => { const G = window.HG.G, t = G.teams.find((x) => x.ab === "SAC"), p = G.players.filter((x) => x.tid === t.tid).sort((a, b) => a.ovr - b.ovr).find((x) => x.ovr >= 70 && x.exp >= G.season) || G.players.filter((x) => x.tid === t.tid).sort((a, b) => b.ovr - a.ovr)[3]; return { tid: t.tid, team: t.name, id: p.id, n: p.n, last: p.n.split(" ").slice(-1)[0] }; });
answer = (f) => {
	const me = f.roster.map((p) => p.id), price = (f.look.prices || []).find((x) => !x.none), best = (f.look.teams || [])[0].roster.slice().sort((a, b) => b.ovr - a.ovr)[0];
	return { answer: "Here is what I'd do.", ideas: [
		price ? { kind: "trade", send: price.send.map((p) => p.id), get: [price.get.id], send_picks: price.sendPicks.map((k) => k.k), get_picks: [], id: null, years: null } : { kind: "player", send: [], get: [], send_picks: [], get_picks: [], id: me[0], years: null },
		// (the lowest-rated player, not the last on the roster: a hurt star is listed last, and the Kings would take him)
		{ kind: "trade", send: [f.roster.slice().sort((a, b) => a.ovr - b.ovr)[0].id], get: [best.id], send_picks: [], get_picks: [], id: null, years: null },
		{ kind: "trade", send: [999999], get: [], send_picks: [], get_picks: [], id: null, years: null },
		{ kind: "player", send: [], get: [], send_picks: [], get_picks: [], id: me[1], years: null }] };
};
const tids0 = await page.evaluate(() => JSON.stringify(window.HG.G.players.map((p) => p.tid)));
await ask(`Could we trade for ${named.last} from the ${named.team}? Or sign a free agent with our cap room?`);
const f = ctl.last().facts;
console.log("lookups:", JSON.stringify({ looked: f.looked, teams: (f.look.teams || []).map((t) => [t.name, t.roster.length]), players: (f.look.players || []).map((p) => p.n), fa: (f.look.fa || []).length, prices: (f.look.prices || []).map((x) => [x.get.n, x.none ? "none" : x.send.length + x.sendPicks.length]), ids: f.roster.every((p) => Number.isInteger(p.id)), bytes: JSON.stringify(ctl.last().body).length }));
if (!(f.look.teams || []).some((t) => new RegExp(named.team).test(t.name))) fail("named team not looked up");
if (!(f.look.players || []).some((p) => p.id === named.id)) fail("named player not looked up");
if (!(f.look.fa || []).length || !f.look.fa.every((p) => p.prices.length >= 1)) fail("free agents' prices not looked up");
if (!(f.look.prices || []).length) fail("no trade prices worked out");
if (!f.roster.every((p) => Number.isInteger(p.id)) || !f.fa.every((p) => Number.isInteger(p.id)) || !Array.isArray(f.myPicks)) fail("ids missing from the facts");
if (JSON.stringify(ctl.last().body).length > 16000) fail("facts too big");
// the game's price really passes
const priceOk = await page.evaluate((prices) => { const H = window.HG, UI = H.UI, keep = [UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]; try { return prices.filter((x) => !x.none).every((x) => { const G = H.G, p = G.players.find((q) => q.id === x.get.id); UI.tradeTid = p.tid; UI.tradeA = x.send.map((q) => q.id); UI.tradeB = [p.id]; UI.tradePA = x.sendPicks.map((k) => k.k); UI.tradePB = []; return H.tradeCheck().ok; }); } finally { [UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB] = keep; } }, f.look.prices || []);
if (!priceOk) fail("a looked-up trade price doesn't pass the trade check");
let t = await box(); console.log("shown:", t.replace(/\n+/g, " | ").slice(0, 1100));
const cards = await page.evaluate(() => [...document.querySelectorAll('[data-aikey^="ask:"] .adcard')].map((c) => c.innerText.replace(/\n+/g, " | ")));
console.log("cards:", cards.length);
if (cards.length !== 3) fail("expected three checked cards (one of them nonsense, the fourth idea over the limit)");
if (!/Trade with the Sacramento Kings[^|]*\| YOU SEND/.test(cards[1]) || !/The game says: (They want more|They are not interested|[^|]*over the cap|[^|]*players)/.test(cards[1])) fail("a trade the game turns down isn't shown with its verdict");
if (!/The game looked up:/.test(t) || !/Checked by the game/.test(t)) fail("lookups or checks not shown");
if (!/didn't name players and picks/.test(t)) fail("nonsense idea not called out");
if (tids0 !== (await page.evaluate(() => JSON.stringify(window.HG.G.players.map((p) => p.tid))))) fail("the league changed without a tap");
await page.evaluate(() => { const s = [...document.querySelectorAll("section")].find((x) => /^ask your assistant gm/i.test(x.innerText)); s.scrollIntoView({ block: "start" }); }); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-gm.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail("sideways scroll");
// a passing trade loads and passes; a failing one offers the game's version (or says why)
const firstLoad = await page.evaluate(() => { const b = document.querySelector('[data-a="adgmload"]:not([data-fix])'); if (!b) return null; b.click(); const H = window.HG; return { ok: H.tradeCheck().ok, tab: H.UI.moves }; });
console.log("load a checked trade:", JSON.stringify(firstLoad));
if (firstLoad && (!firstLoad.ok || firstLoad.tab !== "trade")) fail("loaded trade doesn't pass");
await page.evaluate(() => { const H = window.HG; H.UI.tab = "home"; H.render(); });
const fixLoad = await page.evaluate(() => { const b = document.querySelector('[data-a="adgmload"][data-fix]'); if (!b) return null; b.click(); const H = window.HG; return { ok: H.tradeCheck().ok }; });
console.log("load the game's version of a failing trade:", JSON.stringify(fixLoad));
if (fixLoad && !fixLoad.ok) fail("the game's version doesn't pass");
await page.evaluate(() => { const H = window.HG; H.UI.tab = "home"; H.render(); });
// a signing and a player: room on the roster first, then the card is the game's Sign button at the game's price
await page.evaluate(() => { const H = window.HG, G = H.G; G.set = G.set || {}; G.set.cap = 300; const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr).slice(0, 2); for (const p of mine) { p.tid = -1; p.ask = 1; p.askY = 1; } G.order = G.order.filter((id) => !mine.some((p) => p.id === id)); H.render(); });
answer = (f) => ({ answer: "Sign him.", ideas: [{ kind: "sign", send: [], get: [], send_picks: [], get_picks: [], id: f.look.fa[0].id, years: 9 }, { kind: "player", send: [], get: [], send_picks: [], get_picks: [], id: f.roster[0].id, years: null }] });
await ask("Which free agent should we sign with our cap room?");
const sg = await page.evaluate(() => { const b = document.querySelector('[data-aikey^="ask:"] [data-a="sign"]'); if (!b) return null; const H = window.HG, p = H.G.players.find((x) => x.id === +b.dataset.id); return { label: b.innerText, price: H.askFor(p, +b.dataset.y) }; });
console.log("sign card:", JSON.stringify(sg));
if (!sg || !sg.label.includes("$" + sg.price + "M")) fail("sign button missing or not at the game's price (years outside his range should become the years he wants)");
if (!(await page.evaluate(() => [...document.querySelectorAll('[data-aikey^="ask:"] [data-a="player"]')].length >= 1))) fail("player idea has no See him button");
// a follow-up carries the conversation and the checks
answer = () => ({ answer: "Fine, then this.", ideas: [] });
await ask("What about a cheaper option?");
let h = ctl.last().facts.history; console.log("history sent:", JSON.stringify(h).slice(0, 400));
if (h.length !== 2 || !/Here is what I'd do/.test(h[0].a) || !h[0].checks.length) fail("follow-up doesn't carry the conversation and checks");
// ask again with the game's checks
const fixBtn = await page.evaluate(() => !!document.querySelector('[data-a="adgmfix"]'));
console.log("ask-again-with-checks button on the first answer:", fixBtn);
if (fixBtn) { await tap('[data-a="adgmfix"]'); await sleep(300); h = ctl.last().facts.history; console.log("fix question:", ctl.last().facts.q.slice(0, 60), "history:", h.length); if (!/The game checked your ideas/.test(ctl.last().facts.q) || h.length < 2) fail("ask again with checks didn't send them"); }
// a new conversation: no history
await tap('[data-a="adgmnew"]');
await ask("Fresh question.");
if (ctl.last().facts.history.length) fail("new conversation still sends history");
// an old-style text reply still shows
answer = "text"; await ask("Plain please.");
t = await box(); if (!/A plain text answer from an older function/.test(t)) fail("text reply not shown");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("Here is what I'd do")));
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
