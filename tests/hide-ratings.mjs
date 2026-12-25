// "Hide the ratings" (Stage 35): the choice at the start, no rating or word for one on any page, nothing on a screen or in
// a Claude feature's facts that moves when the true ratings move (the opinions held still), saves hold the truth, the
// scouts page and its record, showing the ratings for good, and an ordinary league untouched.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const b = await launch(), errs = [], p = await phonePage(b); watchErrors(p, errs);
let bad = 0; const ok = (c, t, x) => { if (!c) bad++; console.log(c ? "ok  " : "FAIL", t, c ? "" : x === undefined ? "" : String(typeof x === "string" ? x : JSON.stringify(x)).slice(0, 1500)); };
await p.goto(GAME, { waitUntil: "load" }); await p.waitForFunction(() => window.HG && HG.DATA && HG.DATA.players, { timeout: 30000 }); await sleep(500);

// the start screen
const has = await p.evaluate(() => !!document.querySelector('[data-a="hidenum"][data-k="1"]')); ok(has, "the start screen offers Hide the ratings");
await p.evaluate(() => document.querySelector('[data-a="hidenum"][data-k="1"]').click()); await sleep(100);
ok(await p.evaluate(() => document.querySelector('[data-a="hidenum"][data-k="1"]').getAttribute("aria-pressed") === "true" && !document.querySelector("#app .ovr") && /ratings hidden/.test(document.body.innerText)), "chosen: the top players show no number");
await p.evaluate(() => document.querySelector('[data-a="start"]').click()); await sleep(600);
ok(await p.evaluate(() => !!(HG.G && HG.G.hr && HG.G.hr.n.length === 4 && !HG.UI.hide)), "the league has its four scouts");

// every page and every part of four players' pages, as text; and every Claude feature's facts found on them
await p.evaluate(() => {
	window.T_walk = () => {
		HG.UI.toast = ""; const out = {}, keys = new Set(), take = (n) => { HG.render(); const r = document.querySelector(".sheet") || document.querySelector("#app"); const c = r.cloneNode(true); for (const x of c.querySelectorAll("script,style")) x.remove(); out[n] = [c.textContent.replace(/\s+/g, " "), ...[...c.querySelectorAll("[title],[aria-label]")].map((x) => (x.title || "") + " " + (x.getAttribute("aria-label") || ""))].join(" | "); for (const x of r.querySelectorAll("[data-ai]")) keys.add(x.dataset.ai); for (const x of r.querySelectorAll('[data-a="ai"]')) keys.add(x.dataset.k || x.dataset.key); };
		HG.UI.sheet = null;
		for (const pg of PAGES.values ? PAGES.values() : PAGES) { if (PG_when(pg) !== true) continue; HG.go(pg.id); take(pg.id); }
		const G = HG.G, ps = G.players, best = (f) => ps.filter(f).sort((a, c) => a.id - c.id)[0], who = { mine: best((x) => x.tid === G.userTid), other: best((x) => x.tid >= 0 && x.tid !== G.userTid), fa: best((x) => x.tid === -1), pros: best((x) => x.tid === -2) };
		for (const [k, x] of Object.entries(who)) if (x) for (const sec of ["ov", "st", "rt", "gm", "mm"]) { HG.UI.sheet = { k: "player", id: x.id, sec }; take("player " + k + " " + sec); }
		for (const k of ["prog", "strat", "sched", "tlog", "lineup", "cap", "play"]) { HG.UI.sheet = { k, tid: who.other.tid }; take("pop-up " + k); }
		HG.UI.sheet = null; HG.go("home");
		const facts = {}; for (const key of keys) { const kind = String(key).split(":")[0], f = AIF[kind]; if (!f) continue; let v; try { v = look("u", () => f(key)); } catch (e) { v = "ERR " + e.message; } facts[key] = JSON.stringify(v); }
		return { out, facts };
	};
	window.T_shift = (d) => { const G = HG.G; if (d > 0) { HRO.frozen = new Map(G.players.map((x) => [x.id, JSON.parse(JSON.stringify(opin(x)))])); }
		for (const x of G.players) { x.ovr += d; x.pot += d; x.r = x.r.map((v) => v + d); for (const h of x.h || []) h[2] += d; }
		for (const r of (G.prog && G.prog.rows) || []) for (const i of [1, 2, 3, 4]) r[i] += d; for (const x of (G.draft && G.draft.log) || []) { x.ovr += d; x.pot += d; }
		if (d < 0) HRO.frozen = null; };
});
const words = /\bOvr\b|\bPot\b|[Oo]verall|[Pp]otential|\b[Rr]ated \d|team rating|\brating \d|\b\d\d\/\d\d\b(?!\/)/g;
async function check(tag) {
	await p.evaluate(() => T_walk()); await sleep(900); const a = await p.evaluate(() => T_walk()), a2 = await p.evaluate(() => T_walk());
	const hits = Object.entries(a.out).map(([k, t]) => [k, (t.match(words) || []).slice(0, 4), (t.match(/.{30}(?:\bOvr\b|\bPot\b|[Oo]verall|[Pp]otential|[Rr]ated \d|team rating|\brating \d|\b\d\d\/\d\d\b).{20}/) || [""])[0]]).filter((x) => x[1].length); ok(!hits.length, `${tag}: no rating words on ${Object.keys(a.out).length} pages`, hits);
	await p.evaluate(() => T_shift(9)); const c = await p.evaluate(() => T_walk()); await p.evaluate(() => T_shift(-9));
	const diff = (x, y, z) => Object.keys(x).filter((k) => x[k] !== z[k] && x[k] === y[k]).map((k) => { let i = 0; while (x[k][i] === (z[k] || "")[i]) i++; return [k, x[k].slice(Math.max(0, i - 60), i + 50), (z[k] || "").slice(Math.max(0, i - 10), i + 50)]; });
	const d1 = diff(a.out, a2.out, c.out).filter((x) => x[0] !== "league/awards"), // (the award races are the voters', who watch the games: they follow what players really do
		 d2 = diff(a.facts, a2.facts, c.facts);
	ok(!d1.length, `${tag}: no page moves with the true ratings`, d1); ok(!d2.length, `${tag}: no Claude facts move with them (${Object.keys(a.facts).length} kinds of button)`, d2);
	ok(!Object.values(a.facts).some((x) => x && x.startsWith('"ERR')), `${tag}: every feature's facts can be made`, Object.entries(a.facts).filter(([, x]) => x && x.startsWith('"ERR')));
}
await check("new league");
await p.evaluate(() => HG.playDays(60, true)); await check("60 days in");
// coaching a game: the bench, the box and the star picker
const co = await p.evaluate(() => { HG.UI.sheet = null; for (let i = 0; i < 6 && !HG.UI.coach; i++) { HG.startCoach(false); if (!HG.UI.coach) HG.playDays(1, true); } HG.render(); return { on: !!HG.UI.coach }; }); await sleep(300);
await p.evaluate(() => [...document.querySelectorAll(".sheet .chip")].find((x) => x.textContent.trim() === "Lineup").click()); await sleep(300);
const cot = await p.evaluate(() => { const c = document.body.cloneNode(true); for (const x of c.querySelectorAll("script,style")) x.remove(); return c.textContent; });
ok(co.on && /Coaches/.test(cot) && !cot.match(words), "coaching a game shows no ratings", [co.on, cot.match(words), cot.slice(0, 300)]);
await p.evaluate(() => { if (HG.UI.coach) HG.coachSim(); HG.UI.coach = null; HG.UI.sheet = null; HG.render(); }); await sleep(300);
const S0 = await p.evaluate(() => HG.G.season);
await p.evaluate(() => { HG.playDays(400, true); HG.playPlayoffs(); HG.render(); }); await sleep(300);
console.log("phase", await p.evaluate(() => HG.G.phase)); await check("season over");
ok(await p.evaluate(() => { const x = HG.G.hr.acc[0]; return !!x && x[0] === HG.G.season && x[1] > 150 && x[2].length === 5 && x[2].every((h) => h > .4 * x[1] && h <= x[1]); }), "the scouts' first season is scored", await p.evaluate(() => HG.G.hr.acc));
await p.evaluate(() => { HG.startDraft(); HG.render(); }); await check("draft");
ok(await p.evaluate(() => { const x = HG.G.hr.dr[0]; return !!x && x[1].length === 4 && x[1].every((l) => l.length === 5); }), "each scout's top five is kept");
await p.evaluate(() => { HG.simDraft(true); if (HG.G.phase === "draft") HG.endDraft(); HG.render(); }); console.log("phase", await p.evaluate(() => HG.G.phase)); await check("re-sign");
await p.evaluate(() => { HG.finishResign(); HG.render(); }); console.log("phase", await p.evaluate(() => HG.G.phase)); await check("free agency");
await p.evaluate(() => { HG.fillMine(); HG.startSeason(); HG.render(); }); console.log("phase", await p.evaluate(() => HG.G.phase + HG.G.season));
await p.evaluate(() => HG.playDays(3, true)); await check("second season");
// saves hold the truth, even when made while a screen is drawn
ok(await p.evaluate(() => { const t = HG.G.players.map((x) => x.ovr + "," + x.pot); const j = look("u", () => HG.exportText ? HG.exportText() : gText()), g = JSON.parse(j); return g.players.every((x, i) => x.ovr + "," + x.pot === t[i]) && look("u", () => HG.G.players.some((x, i) => x.ovr + "," + x.pot !== t[i])); }), "a save made while a screen is drawn holds the truth");
// whose word to use
await p.evaluate(() => { HG.go("players/scouts"); HG.render(); }); await sleep(100);
ok(await p.evaluate(() => { const f = () => HG.G.players.filter((x) => x.tid >= 0 && x.tid !== HG.G.userTid).map((x) => say(x)).join(); const a = f(); document.querySelector('[data-a="scwho"][data-i="0"][data-k="2"]').click(); return HG.G.hr.who[0] === 2 && f() !== a; }), "choosing one scout changes what the lists say");
// showing them for good: two taps
await p.evaluate(() => { HG.go("office/settings"); HG.render(); }); const page = await p.evaluate(() => !!document.querySelector('[data-a="scshow"]')); ok(page, "Settings has the switch", await p.evaluate(() => PAGES.filter((x) => x.group === "more").map((x) => x.id)));
if (page) { await p.evaluate(() => document.querySelector('[data-a="scshow"]').click()); await sleep(100); ok(await p.evaluate(() => !!HG.G.hr), "one tap only asks"); await p.evaluate(() => document.querySelector('[data-a="scshow"]').click()); await sleep(200);
	ok(await p.evaluate(() => { if (HG.G.hr) return false; HG.go("team/roster"); HG.render(); return /Ovr/.test(document.querySelector("#app").textContent) && HV.v === ""; }), "the second shows the numbers"); }
// an ordinary league keeps its numbers and has no scouts page
ok(await p.evaluate(() => { HG.newGame(2016, 5, {}); HG.render(); return !HG.G.hr && PG_when(PG_page("players/scouts")) !== true && PG_when(PG_page("stats/ratings")) === true; }), "an ordinary league has no scouts page");
await b.close(); console.log("ERRORS", JSON.stringify(errs)); console.log(bad ? `${bad} FAILED` : "ALL OK"); process.exit(bad || errs.length ? 1 : 0);
