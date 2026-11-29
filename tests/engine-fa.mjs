// Free agency rules (R1, B5, R3): no stars for the minimum, computer teams keep their best players first, the
// over-the-cap signing, prices that keep falling until a team can pay, and an older save in free agency.
// node tests/engine-fa.mjs (server on PORT, old/v21 on PORT+21)
import { GAME, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "";
const browser = await launch({ protocolTimeout: 600000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);

// Every free-agent signing pays at least what the player asks (the user: his price to you), whoever signs him.
// window.sign is the game's own sign(); wrapping it sees every signing, roster fills included.
await page.evaluate(() => {
	const HG = window.HG, orig = window.sign, log = (window.__signs = []);
	window.sign = function (p, tid, sal, years) {
		const G = HG.G, prev = p.tid;
		if (prev === -1 && p.ask != null) log.push({ n: p.n, ovr: p.ovr, tid, user: tid === G.userTid, sal, ask: p.ask, mine: tid === G.userTid ? HG.askFor(p, p.askY) : null, phase: G.phase, over: G.players.filter((x) => x.tid === tid).reduce((s, x) => s + x.sal, 0) + sal > HG.opt("cap") });
		return orig.apply(this, arguments);
	};
});
const cheap = (rows) => rows.filter((r) => (r.user ? r.sal < Math.min(r.ask, r.mine) - .051 : r.sal < r.ask - .051));

// 1. Two seasons from 2024, offseason played day by day.
const manual = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, HG.DATA.s2024.teams.findIndex((t) => t[0] === "CHI")); const G = HG.G, out = [];
	window.__signs.length = 0;
	for (let k = 0; k < 2; k++) {
		HG.playDays(999, true); HG.playPlayoffs("all"); HG.simDraft(false); if (HG.G.phase === "resign") HG.finishResign();
		const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) { const p = mine.shift(); p.tid = -1; p.ask = 1; p.askY = 1; }
		HG.fillMine(); for (let d = 0; d < 30 && G.phase === "fa"; d++) HG.faAdvance(1);
		const fa = G.players.filter((p) => p.tid === -1);
		out.push({ season: G.season, phase: G.phase, fa85: fa.filter((p) => p.ovr >= 85).length, fa80: fa.filter((p) => p.ovr >= 80).length, oc: G.teams.filter((t) => t.oc === G.season - 1).length, cheapAI80: G.players.filter((p) => p.tid >= 0 && p.tid !== G.userTid && p.ovr >= 80 && p.sal <= 1.5 && p.exp === G.season).length });
	}
	return { out, signs: window.__signs.slice() };
});
console.log("manual:", JSON.stringify(manual.out));
const cm = cheap(manual.signs); console.log("signings:", manual.signs.length, "below asking:", cm.length, cm.slice(0, 3).map((r) => `${r.n} ${r.ovr} ${r.sal}/${r.ask}`).join(", "));
if (cm.length) fail(`${cm.length} free agents signed below their price: ${cm.slice(0, 3).map((r) => `${r.n} (${r.ovr}) ${r.sal} for an ask of ${r.ask}`).join(", ")}`);
const minStars = manual.signs.filter((r) => !r.user && r.ovr >= 80 && r.sal <= 1.5 && r.ask > 1.5);
if (minStars.length) fail(`computer teams signed ${minStars.length} players rated 80+ for the minimum`);
for (const r of manual.out) { if (r.phase !== "regular") fail(`season ${r.season} did not start (${r.phase})`); if (r.fa85 > 3) fail(`${r.fa85} free agents rated 85+ unsigned at the start of ${r.season}`); }
const ocSigns = manual.signs.filter((r) => !r.user && r.over && r.sal > 1.5);
if (ocSigns.some((r) => r.sal > 8.05)) fail("an over-the-cap signing paid more than $8M");
console.log("over-the-cap signings by computer teams:", ocSigns.length, ocSigns.slice(0, 4).map((r) => `${r.n} ${r.ovr} $${r.sal}M`).join(", "));

// 2. Auto-play: the same rule for every team, the user's included.
const auto = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "PHI")); const G = HG.G; window.__signs.length = 0;
	HG.UI.autoN = { n: 2, i: 0 }; const oc = []; for (let k = 0; k < 2; k++) { HG.autoSeason(); oc.push(G.teams.filter((t) => t.oc === G.season - 1).length); } HG.UI.autoN = null;
	const mine = G.players.filter((p) => p.tid === G.userTid);
	return { season: G.season, phase: G.phase, roster: mine.length, signs: window.__signs.slice(), oc };
});
const ca = cheap(auto.signs), ua = auto.signs.filter((r) => r.user);
console.log("auto:", auto.season, auto.phase, "roster", auto.roster, "signings", auto.signs.length, "user", ua.length, ua.slice(0, 4).map((r) => `${r.n} ${r.ovr} $${r.sal}M (${r.over ? "over" : "room"})`).join(", "), "below asking:", ca.length);
if (ca.length) fail(`auto-play signed ${ca.length} free agents below their price: ${ca.slice(0, 3).map((r) => `${r.n} (${r.ovr}) ${r.sal} for ${r.ask}${r.user ? " (yours)" : ""}`).join(", ")}`);
if (auto.phase !== "regular" || auto.roster < 12 || auto.roster > 15) fail(`auto-play left ${auto.roster} players in phase ${auto.phase}`);
// Computer teams use the over-the-cap signing: 0 to 6 teams an offseason (measured over 16 offseasons from 2024), so
// count the four offseasons played here (two by hand from 2024, two auto-played from 2016) rather than two.
console.log("teams using the over-the-cap signing per offseason:", manual.out.map((r) => r.oc).join(","), "|", auto.oc.join(","));
if (!manual.out.some((r) => r.oc > 0) && !auto.oc.some((n) => n > 0)) fail("no team used its over-the-cap signing in four offseasons");

// 2b. A computer team pays a free agent his price to the nearest $0.1M, so its checks use that amount: a price that
// fits the cap room only before rounding must not take the team over the cap (where it would count as its over-the-cap
// signing, for far more than $8M). Payrolls can have cents (young players' first contracts).
const rd = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, 0); const G = HG.G; HG.playDays(999, true); HG.playPlayoffs("all"); HG.simDraft(false); if (G.phase === "resign") HG.finishResign();
	const cap = HG.opt("cap"), t = G.teams.filter((x) => x.tid !== G.userTid && G.players.filter((p) => p.tid === x.tid).length < 14).sort((a, b) => payroll(a.tid) - payroll(b.tid))[0], ps = G.players.filter((p) => p.tid === t.tid);
	ps[0].sal = Math.round((ps[0].sal + .03) * 1000) / 1000; const pay = ps.reduce((s, p) => s + p.sal, 0), fa = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr)[0];
	fa.ask = Math.round((cap - pay - .01) * 100) / 100; const ask = fa.ask, can = canSign(t.tid, fa), want = aiWants(t, fa, 0); if (want) aiSign(t, fa, 99);
	return { pay: Math.round(pay * 1000) / 1000, ask, can, want, after: Math.round(payroll(t.tid) * 1000) / 1000, cap, oc: t.oc === G.season };
});
console.log("rounding at the cap:", JSON.stringify(rd));
if (!(rd.ask > 8) || rd.after > rd.cap + 1e-9 || rd.oc) fail("a signing that fit only before rounding took a team over the cap: " + JSON.stringify(rd));

// 3. Re-signing: a computer team decides on its best player first, so its star is kept even when it comes last in the save.
const re = await page.evaluate(() => {
	const HG = window.HG; HG.newGame(2024, 0); const G = HG.G; HG.playDays(999, true); HG.playPlayoffs("all");
	const tid = 5, S = G.season, ps = G.players.filter((p) => p.tid === tid).sort((a, b) => b.ovr - a.ovr);
	const star = ps[0], role = ps.slice(1, 4); for (const p of ps) { p.exp = S + 2; p.sal = 1; }
	star.ovr = 90; star.pot = 90; star.born = S - 26; star.exp = S; role.forEach((p) => { p.ovr = 80; p.pot = 80; p.born = S - 27; p.exp = S; });
	// owed next season: 70 for the others, so the star (about $23M) fits alone but not after three $10M role players
	const rest = ps.filter((p) => p !== star && !role.includes(p)); rest.forEach((p) => { p.sal = 70 / rest.length; });
	G.players = G.players.filter((p) => p !== star); G.players.push(star);
	const rnd = Math.random; Math.random = () => .3; try { HG.simDraft(false); } finally { Math.random = rnd; }
	return { star: star.tid === tid, roles: role.filter((p) => p.tid === tid).length, phase: G.phase };
});
console.log("re-sign order:", JSON.stringify(re));
if (!re.star) fail("the computer team let its star go and kept lesser players");

// 4. The user's over-the-cap signing: contract box, free-agent list, cap sheet, one per offseason.
const oc = await page.evaluate(async () => {
	const HG = window.HG, G = HG.G; if (G.phase === "resign") HG.finishResign();
	const me = G.userTid, mine = () => G.players.filter((p) => p.tid === me); while (mine().length > 13) mine().sort((a, b) => a.ovr - b.ovr)[0].tid = -1;
	mine().sort((a, b) => b.sal - a.sal)[0].sal += 60; // well over the cap
	const fas = G.players.filter((p) => p.tid === -1 && p.ask > 2 && HG.askFor(p, p.askY) <= 7.5 && HG.askFor(p, p.askY) > 2).sort((a, b) => b.ovr - a.ovr);
	const a = fas[0], b = fas[1]; if (!a || !b) return { skip: true };
	const out = { canA: HG.canSignAt(a, a.askY) };
	HG.UI.tab = "moves"; HG.UI.moves = "fa"; HG.render(); out.faNote = (document.querySelector("main").innerText.match(/Over-the-cap signing[^\n]*/) || [""])[0];
	HG.UI.sheet = { k: "player", id: a.id }; HG.render(); await new Promise((r) => setTimeout(r, 150)); out.box = (document.querySelector(".sheet").innerText.match(/[^\n]*over-the-cap signing[^\n]*/) || [""])[0];
	HG.act("sign", { id: String(a.id), y: String(a.askY) }); out.signed = a.tid === me; out.used = G.teams[me].oc === G.season; out.canB = HG.canSignAt(b, b.askY);
	HG.UI.sheet = null; HG.UI.tab = "moves"; HG.UI.moves = "fa"; HG.render(); out.faNote2 = (document.querySelector("main").innerText.match(/Over-the-cap signing[^\n]*/) || [""])[0];
	HG.UI.sheet = { k: "cap" }; HG.render(); await new Promise((r) => setTimeout(r, 150)); out.cap = (document.querySelector(".sheet").innerText.match(/Over-the-cap signing[^\n]*/) || [""])[0];
	return out;
});
console.log("user over-the-cap:", JSON.stringify(oc));
if (SHOTS) { await page.screenshot({ path: `${SHOTS}/fa-cap-sheet.png` }); await page.evaluate(() => { const HG = window.HG; HG.UI.sheet = null; HG.UI.tab = "moves"; HG.UI.moves = "fa"; HG.render(); window.scrollTo(0, 0); }); await sleep(200); await page.screenshot({ path: `${SHOTS}/fa-list.png` }); }
if (oc.skip) fail("no free agent to test the over-the-cap signing with");
else {
	if (!oc.canA) fail("over the cap, the user could not use the over-the-cap signing");
	if (!/Not used yet/.test(oc.faNote)) fail("free-agent list does not explain the over-the-cap signing: " + oc.faNote);
	if (!/over the cap, but you can still sign him/.test(oc.box)) fail("contract box does not mention the over-the-cap signing: " + oc.box);
	if (!oc.signed || !oc.used) fail("signing with the over-the-cap signing did not mark it used");
	if (oc.canB) fail("a second over-the-cap signing was allowed in the same offseason");
	if (!/Already used/.test(oc.faNote2) || !/Already used/.test(oc.cap)) fail("free-agent list or cap sheet do not say it was used");
}

// 5. A price that no team can pay falls faster, but not below what the over-the-cap signing covers.
const drop = await page.evaluate(() => {
	const HG = window.HG, G = HG.G; if (G.phase !== "fa") return { skip: G.phase };
	const p = G.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr)[0];
	for (const t of G.teams) t.oc = G.season; // nobody has the signing left
	const pay = (tid) => G.players.filter((x) => x.tid === tid).reduce((s, x) => s + x.sal, 0), best = Math.max(1.5, ...G.teams.map((t) => 80 - pay(t.tid)));
	p.ask = Math.max(best, 8) + 12; p.ovr = 50; const a0 = p.ask; HG.aiFreeAgencyDay(); const a1 = p.ask;
	const q = G.players.filter((x) => x.tid === -1 && x !== p)[0]; q.ask = 7; q.ovr = 50; HG.aiFreeAgencyDay();
	return { a0, a1, ratio: +(a1 / a0).toFixed(3), q: q.ask, best };
});
console.log("price drop:", JSON.stringify(drop));
if (!drop.skip) { if (!(drop.ratio < .93 && drop.ratio > .9)) fail(`price nobody can pay fell by ${drop.ratio} in a day (want about .92)`); if (!(drop.q > 6.8 && drop.q < 7)) fail(`a price under $8M fell to ${drop.q} (want the normal 1.5%)`); }

// 6. An older save in free agency (published v21): no over-the-cap field yet, and the signing works.
const old = await phonePage(browser); watchErrors(old, errors, { prefix: "OLD " });
await old.goto(OLD21, { waitUntil: "networkidle2" }); await sleep(800);
const dump = await old.evaluate(() => { localStorage.clear(); const HG = window.HG; HG.newGame(2016, 3); HG.playDays(999); HG.playPlayoffs("all"); HG.simDraft(false); if (HG.G.phase === "resign") HG.finishResign(); HG.save(true); const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return { o, phase: HG.G.phase, oc: HG.G.teams.some((t) => "oc" in t) }; });
await old.close();
const p2 = await phonePage(browser); watchErrors(p2, errors, { prefix: "NEW " });
await p2.goto(GAME, { waitUntil: "networkidle2" }); await p2.evaluate((o) => { localStorage.clear(); for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); }, dump.o); await p2.reload({ waitUntil: "networkidle2" }); await sleep(900);
const ol = await p2.evaluate(() => {
	const HG = window.HG, G = HG.G, me = G.userTid, mine = () => G.players.filter((p) => p.tid === me);
	const out = { phase: G.phase, anyOc: G.teams.some((t) => t.oc != null) };
	mine().sort((a, b) => b.sal - a.sal)[0].sal += 60;
	// a free agent whose price to you is over the minimum and within the $8M signing (the market is random: if nobody's
	// price is, the best free agent is given one)
	let p = G.players.filter((x) => x.tid === -1 && HG.askFor(x, x.askY) > 2 && HG.askFor(x, x.askY) <= 7.5).sort((a, b) => b.ovr - a.ovr)[0];
	if (!p) { p = G.players.filter((x) => x.tid === -1 && x.ask != null).sort((a, b) => b.ovr - a.ovr)[0]; if (p) { p.ask = 5; p.askY = 2; } }
	while (mine().length > 14) mine().sort((a, b) => a.ovr - b.ovr)[0].tid = -1;
	out.can = !!p && HG.canSignAt(p, p.askY); if (p) { HG.act("sign", { id: String(p.id), y: String(p.askY) }); out.used = G.teams[me].oc === G.season; }
	HG.save(true); HG.migrate(G); out.again = G.teams[me].oc === G.season;
	const g = JSON.parse(JSON.stringify(G)); g.teams[0].oc = "x"; HG.migrate(g); out.bad = "oc" in g.teams[0];
	mine().sort((a, b) => b.sal - a.sal)[0].sal -= 60; while (mine().length > 15) mine().sort((a, b) => a.ovr - b.ovr)[0].tid = -1; HG.fillMine(); HG.faAdvance(30); out.after = G.phase;
	return out;
});
console.log("old save (v21, " + dump.phase + "):", JSON.stringify(ol));
if (dump.oc) fail("the old version already had t.oc?");
if (ol.anyOc || !ol.can || !ol.used || !ol.again || ol.bad || ol.after !== "regular") fail("old save: over-the-cap signing did not work as expected " + JSON.stringify(ol));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(errors.length ? 1 : 0);
