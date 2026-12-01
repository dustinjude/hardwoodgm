// C27 "Plan my summer" on the offseason screens and "Cap outlook" on the cap sheet. The Claude function is stubbed.
// Checks: the outlook box on the cap sheet during the season (and no summer plan then); in the draft the plan's box sits
// in the steps banner; the facts (contracts up with the game's estimate before the draft, three seasons owed, picks,
// players whose contracts end, ids); steps checked against what was planned for (a re-sign for a player whose contract
// isn't up and a free agent who wasn't on the list are left out and counted); the game's own amounts (owed next
// season and room after the plan, his price against the plan's limit); rows tick off or turn red as the summer goes
// (the draft, a re-signing, letting a player go, a free-agent signing); kept through a reload with no new call; Home's
// one-line copy; Plan again is a new call; sections fold; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let plan = null;
const ctl = await stubClaude(page, (c) => (c.kind === "summer" ? { stop: "end_turn", data: plan(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const planText = () => page.evaluate(() => { const b = document.querySelector('[data-aikey^="summer:"]'); return b ? b.innerText : null; });
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(20); HG.UI.sheet = { k: "cap" }; HG.render(); });
// during the season: the outlook on the cap sheet, no summer plan
plan = (f) => ({ summary: "Steady.", items: [{ step: "keep", id: f.roster[0].id, max_salary: null, years: null, position: null, budget: null, why: "Your star." }], outlook: ["Room is tight.", "Two deals end.", "Lots of room."] });
const out = await page.evaluate(() => !!document.querySelector('[data-a="ai"][data-k*=":out:"]'));
console.log("outlook button on the cap sheet:", out);
if (!out) fail("no cap outlook on the cap sheet");
await tap('[data-a="ai"][data-k*=":out:"]');
let f = ctl.last().facts; console.log("outlook facts:", f.mode, JSON.stringify(f.committed));
let t = await planText(); console.log("outlook shown:", t && t.replace(/\n+/g, " | ").slice(0, 300));
if (f.mode !== "outlook" || f.committed.length !== 3 || !/already owed\. Room is tight/.test(t || "")) fail("outlook facts or rows wrong");
await page.evaluate(() => { const b = document.querySelector('[data-aikey^="summer:"]'); if (b) b.scrollIntoView({ block: "center" }); }); await sleep(120);
await page.screenshot({ path: SHOTS + "/advisors-summer-outlook.png" });
// the draft
// (contract lengths are random: about one league in 40 has no contract of yours ending this summer. With fewer than
// two ending, the next ones are made to end now, so the plan has someone to re-sign and someone to let go)
await page.evaluate(() => { const H = window.HG, G = H.G; H.UI.sheet = null; H.playDays(999); H.playPlayoffs("all");
	const mine = G.players.filter((p) => p.tid === G.userTid && !p.ext).sort((a, b) => a.exp - b.exp || a.ovr - b.ovr), n = mine.filter((p) => p.exp <= G.season).length;
	for (const p of mine.filter((q) => q.exp > G.season).slice(0, Math.max(0, 2 - n))) p.exp = G.season;
	H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
// (Stage 33a: what the steps banner used to hold besides the steps is at the bottom of the screen, in .off-extras; one row at the top names it and jumps there)
const inBanner = await page.evaluate(() => { const b = document.querySelector('.steps'), x = document.querySelector("main .off-extras"), j = document.querySelector("main .lowjump"); return !!(b && x && x.querySelector('[data-a="ai"][data-k^="summer:"]') && j && /summer plan/.test(j.innerText) && (b.compareDocumentPosition(j) & 4) && (j.compareDocumentPosition(x) & 4)); });
console.log("phase:", await page.evaluate(() => window.HG.G.phase), "plan button with the offseason steps (under the screen's list, named at the top):", inBanner);
if (!inBanner) fail("plan button not with the offseason steps");
plan = (f) => {
	const up = f.roster.filter((p) => p.up && !p.no), notUp = f.roster.find((p) => !p.up), mine = f.roster.map((p) => p.id);
	return { summary: "Keep the core, add a guard.", items: [
		...(up[0] ? [{ step: "resign", id: up[0].id, max_salary: 12, years: 3, position: null, budget: null, why: "He fits." }] : []),
		...(up[1] ? [{ step: "let_go", id: up[1].id, max_salary: null, years: null, position: null, budget: null, why: "Too old." }] : []),
		{ step: "draft", id: null, max_salary: null, years: null, position: "C", budget: null, why: "A big." },
		{ step: "sign", id: null, max_salary: null, years: null, position: "G", budget: 10, why: "A guard." },
		{ step: "trade", id: mine[mine.length - 1], max_salary: null, years: null, position: null, budget: null, why: "Shop him." },
		{ step: "keep", id: mine[0], max_salary: null, years: null, position: null, budget: null, why: "The star." },
		{ step: "resign", id: notUp ? notUp.id : 1, max_salary: 5, years: 1, position: null, budget: null, why: "Not up." },
		{ step: "sign", id: 999999, max_salary: null, years: null, position: "F", budget: 5, why: "Not a free agent." }],
		outlook: ["Room next summer.", "Deals end.", "Young core."] };
};
await tap('[data-a="ai"][data-k^="summer:"]');
f = ctl.last().facts;
const up = f.roster.filter((p) => p.up);
console.log("summer facts:", JSON.stringify({ mode: f.mode, phase: f.phase, up: up.map((p) => [p.n, p.price, p.est, p.no]), committed: f.committed, picks: f.picks, fa: f.fa.length, bytes: JSON.stringify(ctl.last().body).length }));
if (f.mode !== "summer" || f.phase !== "draft" || !up.length || !up.every((p) => p.est) || !f.picks.length || !f.fa.length) fail("summer facts wrong");
if (JSON.stringify(ctl.last().body).length > 16000) fail("facts too big");
t = await planText(); console.log("plan shown:", t.replace(/\n+/g, " | ").slice(0, 900));
if (!/2 of Claude's steps/.test(t)) fail("bad steps not counted");
if (!/If you follow this plan you'll owe \$[\d.]+M next season/.test(t) || !/estimate until the draft is over/.test(t)) fail("room after the plan missing");
const room = await page.evaluate(() => { const H = window.HG, AD = H.AD, key = AD.AD_suKey(false), pl = AD.AD_suPlan(key, H.AI[key]), G = H.G; const it = pl.items.find((x) => x.step === "resign"); const p = it && G.players.find((x) => x.id === it.id); return { game: AD.AD_suRoom(pl).owed, mine: Math.round((H.committed(H.capYear()) + (p ? AD.AD_suPrice(p).a : 0)) * 10) / 10 }; });
console.log("owed next season (game, by hand):", JSON.stringify(room));
if (Math.abs(room.game - room.mine) > 0.11) fail("owed next season doesn't match the game's own sums");
await page.evaluate(() => { const b = document.querySelector('[data-aikey^="summer:"]'); b.scrollIntoView({ block: "start" }); }); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-summer.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail("sideways scroll");
// sections fold
await tap('[data-a="adsufold"][data-k="draft"]');
if ((await planText()).includes("A big.")) fail("draft section didn't fold");
await tap('[data-a="adsufold"][data-k="draft"]');
// kept: a reload shows it with no new call
const calls = ctl.calls.length; await sleep(300);
await page.evaluate(() => window.HG.save(true)); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
await page.evaluate(() => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); }); await sleep(600);
t = await planText(); console.log("after a reload:", t && t.replace(/\n+/g, " | ").slice(0, 120));
if (!t || !/Keep the core/.test(t) || ctl.calls.length !== calls) fail("kept plan not shown after a reload, or a new call");
// Home's copy
const home = await page.evaluate(() => { const H = window.HG; H.UI.tab = "home"; H.render(); const s = [...document.querySelectorAll("section.adv")].find((x) => /Summer plan:/.test(x.innerText)); return s ? s.innerText : null; });
console.log("home:", home);
if (!/Summer plan: \d+ of \d+ done/.test(home || "")) fail("no summer plan line on Home");
// the draft finishes: the draft row is no longer open
await page.evaluate(() => { const H = window.HG; H.simDraft(false); H.UI.tab = "moves"; H.UI.moves = H.G.phase === "resign" ? "resign" : "fa"; H.render(); });
const rows = () => page.evaluate(() => { const H = window.HG, AD = H.AD, key = AD.AD_suKey(false), pl = AD.AD_suPlan(key, H.AI[key]); return pl.items.map((it) => [it.step, AD.AD_suRow(it).st, AD.AD_suRow(it).t]); });
let rs = await rows(); console.log("after the draft:", JSON.stringify(rs));
const dr = rs.find((x) => x[0] === "draft");
if (!dr || dr[1] === "open") fail("draft row still open after the draft");
// re-signing: the real price against the plan's limit, then re-sign him and let the other go
const ph = await page.evaluate(() => window.HG.G.phase);
if (ph === "resign") {
	const rr = rs.find((x) => x[0] === "resign");
	if (rr && !/He asks \$[\d.]+M for 3 years\. The plan's limit: \$12M\. (Fits\.|\$[\d.]+M over it\.)/.test(rr[2])) fail("re-sign row doesn't compare his price with the limit");
	const done = await page.evaluate(() => { const H = window.HG, AD = H.AD, key = AD.AD_suKey(false), pl = AD.AD_suPlan(key, H.AI[key]), it = pl.items.find((x) => x.step === "resign"); if (!it) return null; H.act("resign", { id: String(it.id), y: "3" }, null); H.finishResign(); H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); return true; });
	rs = await rows(); console.log("after re-signing and finishing:", JSON.stringify(rs));
	const r1 = rs.find((x) => x[0] === "resign"), l1 = rs.find((x) => x[0] === "let_go");
	if (done && r1 && !(r1[1] === "done" || (r1[1] === "bad" && /will not re-sign/.test(r1[2])))) fail("re-signed row didn't tick");
	if (l1 && l1[1] !== "done") fail("let-go row didn't tick when he left");
}
// free agency: sign a guard within the budget, the free-agency row ticks
const signed = await page.evaluate(() => { const H = window.HG, G = H.G; if (G.phase !== "fa") return null; const p = G.players.filter((x) => x.tid === -1 && x.ask != null && /G/.test(x.pos) && H.askFor(x, x.askY) <= 1.5).sort((a, b) => b.ovr - a.ovr)[0] || G.players.filter((x) => x.tid === -1 && x.ask != null && /G/.test(x.pos)).sort((a, b) => a.ask - b.ask)[0]; if (!p) return null; G.set = G.set || {}; G.set.cap = 300; const mine = G.players.filter((x) => x.tid === G.userTid), drop = mine.sort((a, b) => a.ovr - b.ovr).slice(0, Math.max(2, mine.length - 13));   /* room on the roster whatever its size */ for (const q of drop) { q.tid = -1; q.ask = 1; q.askY = 1; } G.order = G.order.filter((id) => !drop.some((q) => q.id === id)); H.act("sign", { id: String(p.id), y: String(p.askY) }, null); return { n: p.n, tid: p.tid, sal: p.sal, me: G.userTid }; });
rs = await rows(); console.log("after signing a guard:", JSON.stringify(signed), JSON.stringify(rs.find((x) => x[0] === "sign")));
if (signed && signed.tid !== signed.me) fail("the test couldn't sign a guard");
if (signed && signed.tid === signed.me && signed.sal <= 10 && rs.find((x) => x[0] === "sign")[1] !== "done") fail("free-agency row didn't tick");
// Plan again: a new call
const c0 = ctl.calls.length; await page.evaluate(() => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "fa"; H.render(); });
await tap('[data-a="adsuagain"]');
if (ctl.calls.length !== c0 + 1) fail("Plan again didn't ask again");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("Keep the core")));
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
