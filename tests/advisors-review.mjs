// The advisor features' review fixes. The Claude function is stubbed. Checks: contract talks never show the floor
// after one lowball offer (the counter stays above the hidden floor; offering it is accepted) and an agreed salary is
// legal whenever the game would sign him at his full price; the shopping list's paper check under a hard cap lets a
// minimum deal through when it fits under the cap (as canSignAt does) and names the rule when it doesn't; the locker
// room's minutes message uses this season's line once he has 20 games (no complaint from a player now getting his
// minutes, one from a player now stuck under 20); the assistant GM's lookups match names typed without accents, with a
// curly apostrophe or a possessive; the owner's meeting uses the front office's goals object ({ s, tid, list }), counts
// the goals part of his mood (o.g) and words the job rule; the draft board's projected order gives a pick with no
// record to its own team, as startDraft does; their GM's value line reads the trade check's own sums when it reports
// them. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
const ctl = await stubClaude(page, (c) => (c.kind === "owner" ? { stream: "Fine.\nWhat I expect this season: more." } : c.kind === "ask" ? new Promise((ok) => setTimeout(() => ok({ stop: "end_turn", data: { answer: "Noted.", ideas: [] } }), 1500)) : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(10); HG.render(); });

/* ---------- C24: a lowball offer doesn't show the floor ---------- */
const tk = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, out = [];
	const fas = G.players.filter((x) => x.tid === -1 && x.ovr < 85).sort((a, b) => b.ovr - a.ovr).slice(0, 12);
	for (const p of fas) {
		delete p.talk; p.ask = 10; p.askY = 2;
		const r = AD.AD_tkRule(p, false); if (!r) continue;
		const a = HG.askFor(p, 2), f = AD.AD_tkFloor(p, 2, false), t = AD.AD_tkOffer(p, 1.5, 2, false), c = t.c && t.c.s;
		const t2 = AD.AD_tkOffer(p, c, 2, false);
		out.push({ a, f, c, r, ok2: !!(t2.ok && t2.ok.s === c), can: AD.AD_tkCan(p, c, 2, false) === (HG.canSignAt(p, 2) || AD.AD_tkCan(p, c, 2, false)) });
		delete p.talk;
	}
	return out;
});
console.log("lowball offers:", JSON.stringify(tk.slice(0, 4)), "of", tk.length);
if (!tk.length) fail("no free agent to talk to");
if (tk.some((x) => !(x.c >= x.f - 1e-9) || !(x.c <= x.a + 1e-9))) fail("a counter fell outside the floor and his price");
if (tk.filter((x) => x.f < x.a * (1 - x.r / 2) - .15).some((x) => Math.abs(x.c - x.f) < 1e-9)) fail("a lowball offer was countered exactly at a floor well under the top of its range");
if (tk.some((x) => !x.ok2)) fail("offering the counter was not accepted at it");
// the agreed salary is fine whenever the game would sign him at his full price
const can = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, ros = G.players.filter((x) => x.tid === G.userTid), out = ros.slice(-2), p = G.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr)[0];
	for (const x of out) x.tid = -3;   // two roster spots for a moment
	try { p.ask = 1.4; p.askY = 1; return [HG.canSignAt(p, 1), AD.AD_tkCan(p, 1.4, 1, false), AD.AD_tkCan(p, 1.3, 1, false)]; } finally { for (const x of out) x.tid = G.userTid; }
});
console.log("minimum deal: game", can[0], "talks", can[1]);
if (!can[0] || !can[1] || !can[2]) fail("talks refused a salary the game would sign");

/* ---------- C20: the paper check under a hard cap ---------- */
const hc = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, set0 = { ...(G.set || {}) }; G.set = G.set || {};
	const me = G.players.filter((x) => x.tid === G.userTid), n = me.length, pay = me.reduce((s, x) => s + x.sal, 0);
	try {
		G.set.capType = "hard";
		G.set.cap = Math.ceil(pay + 5);   // room for a minimum deal
		const under = AD.AD_faWhyNot(1.2, 13, pay);
		G.set.cap = Math.floor(pay - 1);   // over the cap
		const over = AD.AD_faWhyNot(1.2, 13, pay);
		return { under, over };
	} finally { G.set = set0; }
});
console.log("hard cap, 13+ players, a minimum deal:", JSON.stringify(hc));
if (hc.under !== "") fail("a minimum deal that fits under the hard cap was refused on paper");
if (!/hard cap/.test(hc.over)) fail("a minimum deal over the hard cap wasn't refused with the rule");

/* ---------- C14: minutes from this season's line ---------- */
const lk = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, ros = G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr);
	const a = ros[2], b = ros[3], keep = [a, b].map((p) => ({ p, s: p.s.slice(), ls: p.ls ? p.ls.slice() : p.ls, ovr: p.ovr, inj: p.inj }));
	try {
		for (const p of [a, b]) { p.ovr = Math.max(p.ovr, 78); p.inj = 0; }
		// a: stuck last season, getting his minutes now; b: fine last season, stuck now
		a.ls = a.s.slice(); a.ls[0] = 70; a.ls[1] = 70 * 15; a.s[0] = 25; a.s[1] = 25 * 31;
		b.ls = b.s.slice(); b.ls[0] = 70; b.ls[1] = 70 * 30; b.s[0] = 25; b.s[1] = 25 * 14;
		const fl = AD.AD_lkFlags(), t = (p) => (fl.find((f) => f.p === p && f.trig === "minutes") || {}).why || "";
		return { a: t(a), b: t(b) };
	} finally { for (const k of keep) { k.p.s = k.s; k.p.ls = k.ls; k.p.ovr = k.ovr; k.p.inj = k.inj; } }
});
console.log("locker minutes:", JSON.stringify(lk));
if (lk.a) fail("a player now getting 31 minutes still asks for more");
if (!/14\.0 a game/.test(lk.b) || /last season/.test(lk.b)) fail("a player stuck under 20 minutes this season wasn't flagged from this season's line");

/* ---------- C28: names as typed on a phone ---------- */
const nm = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, t = G.teams.find((x) => x.ab === "SAC");
	const p = G.players.filter((x) => x.tid === t.tid).sort((a, b) => b.ovr - a.ovr)[1], fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");
	const n0 = p.n; p.n = p.n.split(" ")[0] + " Ğüvénç"; HG.render();
	try {
		const q1 = `Could we get ${fold(p.n)} from the Kings’ bench?`, L1 = AD.AD_gmLook(q1);
		const q2 = `What's the Kings's payroll and ${p.n.split(" ")[1]}’s contract?`, L2 = AD.AD_gmLook(q2);
		return { name: p.n, q1: { teams: (L1.out.teams || []).map((x) => x.name), players: (L1.out.players || []).map((x) => x.n) }, q2: { teams: (L2.out.teams || []).map((x) => x.name), players: (L2.out.players || []).map((x) => x.n) }, look: L1.look };
	} finally { p.n = n0; }
});
console.log("lookups:", JSON.stringify(nm));
if (!nm.q1.players.includes(nm.name) || !nm.q1.teams.some((x) => /Kings/.test(x))) fail("an unaccented name or a curly-apostrophe team wasn't looked up");
if (!nm.q2.players.includes(nm.name) || !nm.q2.teams.some((x) => /Kings/.test(x))) fail("a possessive name or team wasn't looked up");
if (!nm.look.some((x) => x === "the Kings' roster")) fail("the lookup label for a team");
// the waiting line names what the game looked up
await page.evaluate(() => { const HG = window.HG; HG.UI.tab = "home"; HG.UI.sheet = null; HG.render(); });
await page.evaluate(() => { const q = document.querySelector("#askq"); q.value = "Could we trade for someone from the Heat?"; });
const wait = await page.evaluate(() => { const HG = window.HG; HG.UI.askQ = "Could we trade for someone from the Heat?"; HG.act("askgm", {}, document.querySelector('[data-a="askgm"]')); const b = [...document.querySelectorAll('[data-aikey^="ask:"]')][0]; return b ? b.innerText : ""; });
console.log("ask box right after the tap:", JSON.stringify(wait.slice(0, 140)));
await sleep(1800);
if (!/^The game looked up the Heat's roster.*Thinking it over/.test(wait)) fail("the assistant's waiting line doesn't name the lookups");

/* ---------- C23: the front office's goals and the owner's total ---------- */
const ow = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, o = G.owner, keep = { goals: o.goals, g: o.g };
	try {
		o.goals = { s: G.season, tid: G.userTid, rank: 5, list: [{ k: "po" }, { k: "wins", n: 45 }] }; o.g = -0.8;
		const f = HG.AIF.owner(AD.AD_owKey());
		return { goals: f.goals, goalsFor: f.goalsFor, total: f.owner.total, plain: Math.round((o.w + o.p + o.m) * 10) / 10, g: f.owner.g, rule: f.rule, tot: AD.AD_owTot(o) };
	} finally { o.goals = keep.goals; if (keep.g == null) delete o.g; else o.g = keep.g; }
});
console.log("owner facts with the front office's goals:", JSON.stringify(ow));
if (ow.goals.join("|") !== "Make the playoffs|Win at least 45 games" || ow.goalsFor !== "this") fail("the front office's goals object wasn't used for this season");
if (Math.abs(ow.total - (ow.plain - 0.8)) > .11 || ow.g !== -0.8) fail("the owner's total left out the goals part");
if (!/his job from the season review at the end of his third season on/.test(ow.rule)) fail("the job rule");

/* ---------- C15: a pick with no record stays with its team ---------- */
const db = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, me = G.userTid, y = G.season, ks = G.picks.filter((k) => k.y === y && k.o === me), keep = G.picks.slice();
	try { G.picks = G.picks.filter((k) => !(k.y === y && k.o === me)); const o = AD.AD_dbOrder(); return { mine: o.order.filter((t) => t === me).length, had: ks.length, minus: o.order.filter((t) => t < 0).length }; }
	finally { G.picks = keep; }
});
console.log("draft order with no pick records for you:", JSON.stringify(db));
if (db.mine !== 2 || db.minus) fail("a pick with no record didn't stay with its own team");

/* ---------- C22: the value line from the trade check's own sums ---------- */
const cv = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, me = G.userTid, t = G.teams.find((x) => x.tid !== me), mine = G.players.filter((p) => p.tid === me).sort((a, b) => a.ovr - b.ovr)[0], theirs = G.players.filter((p) => p.tid === t.tid).sort((a, b) => b.ovr - a.ovr)[0];
	const d = { tid: t.tid, A: [mine.id], B: [theirs.id], PA: [], PB: [] }, v = AD.AD_ctValue(d);
	return { v, ok: v.need > v.get && v.short > 0 };
});
console.log("value line:", JSON.stringify(cv));
if (!cv.ok) fail("their GM's value line");

/* ---------- C20: the summer plan's free-agency steps go with the shopping list ---------- */
const sp = await page.evaluate(() => {
	const HG = window.HG, AD = HG.AD, G = HG.G, ph = G.phase, fa = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr)[0], ask = fa.ask;
	try {
		G.phase = "fa"; if (fa.ask == null) fa.ask = 3;
		const key = AD.AD_suKey(false); AD.AD_SU.plans[key] = { up: [], mine: [], fa: [fa.id], draft: false };
		HG.AI[key] = { st: "done", data: { summary: "s", items: [{ step: "sign", id: null, max_salary: null, years: null, position: "G", budget: 10, why: "A shooter." }, { step: "sign", id: fa.id, max_salary: null, years: null, position: null, budget: null, why: "" }, { step: "keep", id: null, why: "" }], outlook: [] } };
		const f = HG.AIF.fashop(AD.AD_faKey()); delete HG.AI[key]; delete AD.AD_SU.plans[key];
		const g = HG.AIF.fashop(AD.AD_faKey());
		return { plan: f && f.plan, none: g && g.plan, n: fa.n };
	} finally { G.phase = ph; fa.ask = ask; }
});
console.log("summer plan in the shopping facts:", JSON.stringify(sp));
if (!sp.plan || sp.plan[0] !== "guards for about $10M a year (A shooter.)" || sp.plan[1] !== sp.n || sp.none.length) fail("the summer plan's free-agency steps didn't reach the shopping list");

const tids = await page.evaluate(() => window.HG.G.players.filter((p) => p.tid === window.HG.G.userTid).length);
console.log("roster unchanged:", tids >= 13);
console.log("ERRORS", errors);
await browser.close();
