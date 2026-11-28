// C20 "Spend my cap room" on Moves > Free agents. The Claude function is stubbed. Checks: hidden while re-signing; the
// facts (the game's price for every length, whether each is allowed now, other teams with room, today's odds, the cap
// rules); lists checked (unknown ids, lengths he won't take and empty lists left out and counted); every list signed on
// paper in order with the game's rules (room shrinks, a signing that doesn't fit is marked with how much short, debt
// allows only minimum deals); only the game's totals, room and rating; the Sign button is the game's own and signs at
// the price shown; names re-checked on every render (signed elsewhere); a new free-agency day is a new list; nothing in
// the league changes without a tap; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let plan = null;
const ctl = await stubClaude(page, (c) => (c.kind === "fashop" ? { stop: "end_turn", data: plan(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const box = () => page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /spend my cap room/i.test(x.innerText)); return s ? s.innerText : null; });
await page.evaluate(() => { const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); H.playDays(999); H.playPlayoffs("all"); if (H.G.phase === "draft") H.simDraft(false); H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); });
const ph = await page.evaluate(() => window.HG.G.phase); console.log("phase:", ph);
if (ph === "resign") { console.log("box while re-signing:", !!(await box())); if (await box()) fail("shopping list offered while re-signing"); await page.evaluate(() => { window.HG.finishResign(); }); }
// three roster spots (12 players: after the draft the roster can hold 16), $20M of room and a few free-agency days in
await page.evaluate(() => { const H = window.HG, G = H.G; G.set = G.set || {}; const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr), drop = new Set(mine.slice(0, Math.max(0, mine.length - 12)).map((p) => p.id)); G.players = G.players.filter((p) => !drop.has(p.id)); G.order = G.order.filter((id) => !drop.has(id)); const pay = G.players.filter((p) => p.tid === G.userTid).reduce((s, p) => s + p.sal, 0); G.set.cap = Math.ceil(pay + 20); H.faAdvance(2); { const x = G.players.filter((q) => q.tid === -1 && q.ask != null).sort((a, b) => b.ovr - a.ovr)[0]; x.ask = 25; x.askY = 1; }   /* one free agent asks more than the room, whatever the market */ H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); });
let t = await box(); console.log("in free agency:", t && t.replace(/\n+/g, " | ").slice(0, 160));
if (!t || !/Make me a shopping list/.test(t)) fail("no shopping list button in free agency");
plan = (f) => {
	const room = f.room, fits = f.pool.filter((p) => p.prices.find((x) => x.y === p.wants).a <= room && p.prices.find((x) => x.y === p.wants).a > 1.5).sort((a, b) => b.ovr - a.ovr);
	const big = fits[0], two = fits.slice(1, 3), left = room - two.reduce((s, p) => s + p.prices.find((x) => x.y === p.wants).a, 0), pricey = f.pool.filter((p) => !two.includes(p) && p.prices[0].a > Math.max(1.6, left)).sort((a, b) => b.ovr - a.ovr)[0];
	return { lists: [{ name: "One starter", signings: [{ id: big.id, years: big.wants }], why: "Your best fit." },
		{ name: "Two at once", signings: [...two.map((p) => ({ id: p.id, years: p.wants })), { id: two[0].id, years: 1 }, ...(pricey ? [{ id: pricey.id, years: 1 }] : [])], why: "Depth." },
		{ name: "Nonsense", signings: [{ id: 999999, years: 2 }, { id: big.id, years: 9 }], why: "Bad." }],
		wait: [{ id: f.pool[f.pool.length - 1].id, why: "Nobody wants him." }, { id: 999999, why: "Not real." }], note: "Room for one good one." };
};
const tids0 = await page.evaluate(() => JSON.stringify(window.HG.G.players.map((p) => p.tid)));
await tap('[data-a="ai"][data-k^="fashop:"]');
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ room: f.room, n: f.n, pool: f.pool.length, p0: f.pool[0], rules: f.rules.slice(0, 50), days: f.daysLeft, bytes: JSON.stringify(ctl.last().body).length }));
const priceOk = await page.evaluate((pool) => pool.every((p) => p.prices.every((x) => x.a === window.HG.askFor(window.HG.G.players.find((q) => q.id === p.id), x.y))), f.pool);
if (!priceOk) fail("prices in the facts aren't askFor's");
if (f.pool.length < 30 || !f.pool.every((p) => p.prices.length >= 1 && p.prices.length <= 4 && typeof p.today === "number")) fail("pool malformed");
if (JSON.stringify(ctl.last().body).length > 16000) fail("facts too big");
t = await box(); console.log("shown:", t.replace(/\n+/g, " | ").slice(0, 1200));
const cards = await page.evaluate(() => [...document.querySelectorAll('[data-aikey^="fashop:"] .adcard')].map((c) => c.innerText));
console.log("lists:", cards.length);
if (cards.length !== 2) fail("the nonsense list should be dropped");
if (!/^One starter/.test(cards[0]) || !/Fits: \$/.test(cards[0]) || !/Team rating \d+ → \d+/.test(cards[0])) fail("first list not priced and fitted by the game");
if (!/Doesn't all fit/.test(cards[1]) || !/doesn't fit: \$[\d.]+M short/.test(cards[1])) fail("second list should be marked short");
if (!/left out/.test(t) || !/Can wait/.test(t) || !/chance another team signs him tonight|no other team wants him/.test(t)) fail("left-out count, wait list or the game's odds missing");
// the odds and the price drop are the engine's own: the teams counted are those aiWants says would go for him (with
// the day's hold), the chance is the day's chance by rating, and the drop is faDrop's (8% a day while no team can pay)
const eng = await page.evaluate((pool) => {
	const H = window.HG, AD = H.AD, G = H.G, hold = faHold(), out = { odds: true, today: true, drop: true, fast: null, slow: null };
	for (const x of pool) {
		const p = G.players.find((q) => q.id === x.id), o = AD.AD_faOdds(p), want = G.teams.filter((t) => aiWants(t, p, hold)).length;
		if (o.teams !== want || o.pct !== (want ? Math.round(faDayOdds(p) * 100) : 0)) out.odds = false;
		if (x.today !== o.pct) out.today = false;
		if (x.drop !== faDropPct(p)) out.drop = false;
	}
	// one player nobody can pay (his price made too high) and one with an ordinary price, in the game's words
	const p = G.players.filter((q) => q.tid === -1 && faDropPct(q) === 1.5).sort((a, b) => b.ovr - a.ovr)[0], keep = p.ask;
	out.slow = AD_dropText(p); out.slowQ = AD_atFact(p, "others", false); p.ask = 60; out.fast = AD_dropText(p); out.fastPct = faDropPct(p); out.fastQ = AD_atFact(p, "others", false);
	const r = { ask: p.ask }; faDrop(p, bestRoom()); out.fell = Math.round((1 - p.ask / r.ask) * 1000) / 10; p.ask = keep;
	return out;
}, f.pool);
console.log("engine's odds and drop:", JSON.stringify(eng));
if (!eng.odds) fail("the odds are not the engine's (aiWants teams, faDayOdds)");
if (!eng.today) fail("the facts' odds differ from the box's");
if (!eng.drop) fail("the facts' price drop is not faDrop's");
if (!/^his price drops about 1\.5% a day$/.test(eng.slow) || eng.fastPct !== 8 || eng.fell !== 8 || !/^no team can pay what he asks, so his price drops about 8% a day until one can$/.test(eng.fast)) fail("the price-drop words don't match faDrop: " + JSON.stringify(eng));
if (!/ His price drops about 1\.5% a day while he is unsigned; \d+ days of free agency are left\.$/.test(eng.slowQ) || !/ No team can pay what he asks, so his price drops about 8% a day until one can; \d+ days of free agency are left\.$/.test(eng.fastQ)) fail("the agent's 'Who else wants him?' answer doesn't match faDrop: " + JSON.stringify([eng.slowQ, eng.fastQ]));
// the paper check against the game's own rules, signing by signing
const paper = await page.evaluate(() => {
	const H = window.HG, AD = H.AD, key = AD.AD_faKey(), pl = AD.AD_faPlan(key, H.AI[key]), G = H.G, me = G.userTid, cap = H.opt("cap");
	// (one signing a list may go over the cap by the engine's over-the-cap signing, when it is still unused: ocFits)
	return pl.lists.map((l) => { const pp = AD.AD_faPaper(l.ss); let pay = G.players.filter((p) => p.tid === me).reduce((s, p) => s + p.sal, 0), n = G.players.filter((p) => p.tid === me).length, oc = true; const mine = pp.rows.map((x) => { const a = H.askFor(x.p, x.y), room = a <= 1.5 || pay + a <= cap + 1e-9, over = !room && oc && ocFits(me, a), ok = n < 15 && (room || over); if (ok) { pay += a; n++; if (over) oc = false; } return ok; }); return { same: JSON.stringify(mine) === JSON.stringify(pp.rows.map((x) => !!x.ok)), room: Math.round((cap - pay) * 10) / 10, game: pp.room }; });
});
console.log("paper check:", JSON.stringify(paper));
if (!paper.every((x) => x.same && Math.abs(x.room - x.game) < 0.11)) fail("paper signing differs from the game's rules");
if (tids0 !== (await page.evaluate(() => JSON.stringify(window.HG.G.players.map((p) => p.tid))))) fail("the league changed without a tap");
await page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /spend my cap room/i.test(x.innerText)); s.scrollIntoView({ block: "start" }); }); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-fashop.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail("sideways scroll");
// sign from the first list with the game's own button
const want = await page.evaluate(() => { const b = document.querySelector('[data-aikey^="fashop:"] .adcard [data-a="sign"]'); return b ? { id: +b.dataset.id, y: +b.dataset.y, label: b.innerText } : null; });
const price = await page.evaluate((w) => window.HG.askFor(window.HG.G.players.find((p) => p.id === w.id), w.y), want);
await tap('[data-aikey^="fashop:"] .adcard [data-a="sign"]');
const signed = await page.evaluate((w) => { const p = window.HG.G.players.find((x) => x.id === w.id); return { tid: p.tid, sal: p.sal, me: window.HG.G.userTid }; }, want);
console.log("signed:", JSON.stringify(want), JSON.stringify(signed), "price", price);
if (signed.tid !== signed.me || Math.abs(signed.sal - price) > 0.01) fail("the Sign button didn't sign at the game's price");
await page.evaluate(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); });
t = await box(); console.log("after signing:", (t.match(/[^|\n]*you signed him[^|\n]*/) || ["none"])[0]);
if (!/you signed him/.test(t)) fail("signed player not re-checked");
// another team signs one from the second list
const other = await page.evaluate(() => { const H = window.HG, AD = H.AD, G = H.G, key = AD.AD_faKey(), pl = AD.AD_faPlan(key, H.AI[key]), id = pl.lists[1].ss[0].id, p = G.players.find((x) => x.id === id), t = G.teams.find((x) => x.tid !== G.userTid); p.tid = t.tid; p.sal = 5; p.exp = G.season + 2; delete p.ask; H.render(); return t.ab; });
t = await box(); console.log("signed elsewhere:", (t.match(/[^|\n]*signed with [A-Z]+[^|\n]*/) || ["none"])[0]);
if (!new RegExp("signed with " + other).test(t)) fail("signed elsewhere not shown");
// in debt: only minimum deals
const debt = await page.evaluate(() => { const H = window.HG, AD = H.AD, G = H.G, cash = G.fin.cash; G.fin.cash = -40; const p = G.players.filter((x) => x.tid === -1 && x.ask != null && H.askFor(x, x.askY) > 2).sort((a, b) => b.ovr - a.ovr)[0]; const pp = AD.AD_faPaper([{ id: p.id, years: p.askY }]); G.fin.cash = cash; return pp.rows[0].why; });
console.log("in debt:", debt);
if (!/only minimum deals/.test(debt)) fail("debt rule not applied on paper");
// a new day: a new list
await page.evaluate(() => { const H = window.HG; H.faAdvance(1); H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); });
t = await box(); console.log("next day:", t.replace(/\n+/g, " | ").slice(0, 80));
if (!/Make me a shopping list/.test(t)) fail("a new day should offer a new list");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("Room for one good one")));
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
