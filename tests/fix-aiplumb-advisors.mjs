// Advisors fixes from the verification (verify-aiplumb):
// - aiplumb-8: the development ranges sent to Claude are the engine's own age table (AGE.c, AGE.sd), read at the time of
//   the call (a tuned table is followed), and the unusual years match the ones written inside develop();
// - aiplumb-9: the job rule and the deadline card's owner line say when the owner can fire you the way ownerReview
//   decides it (the review that counts your Nth season can fire you, with N = ownerGrace());
// - aiplumb-11: the assistant GM's lookups match whole words ("postseason" is not "post", "budget" not "get");
// - aiplumb-12: advisor actions drawn as links are 44 px tall; once the draft is under way, a finished board and summer
//   plan shrink to one line each (the board keeps its pick button on the clock), so the draft's own buttons are near
//   the top;
// - aiplumb-13: contract talks that are off reopen the next playoff day; in the draft they last until it is over.
// (The Claude function is stubbed: no key needed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle, cardText } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
// A section that throws (a helper missing) fails its checks instead of stopping the test.
const safe = async (f, ...a) => { try { return await ev(f, ...a); } catch (e) { return { err: String(e.message).slice(0, 160) }; } };
const stub = await stubClaude(page, (c) => {
	if (c.kind === "deadline") return { stop: "end_turn", data: { stance: "hold", headline: "Hold.", why: "Why.", moves: [] } };
	if (c.kind === "compare") return { stop: "end_turn", data: { pick: "first", headline: "h", reasons: ["a"], fit: "f" } };
	if (c.kind === "pregame") return { stop: "end_turn", data: { headline: "h", report: "a\n\nb", keys: ["x", "y", "z"], plan: { pace: 0, off: "bal", star: null, def: "norm", rot: "norm" }, why: "w" } };
	if (c.kind === "draftboard") { const ps = c.facts.prospects || []; return { stop: "end_turn", data: { board: ps.slice(-8).map((p) => ({ label: p.label, why: "A long, athletic forward who can guard three positions and run the floor." })), picks: (c.facts.picks || []).map((k) => ({ pick: k.pick, take: ps[ps.length - 1].label, then: [ps[ps.length - 2].label] })), note: "A deep class." } }; }
	if (c.kind === "summer") return { stop: "end_turn", data: { summary: "Keep the core together and add shooting.", items: [{ step: "draft", id: null, max_salary: null, years: null, position: "F", budget: null, why: "A wing who can shoot." }, { step: "sign", id: null, max_salary: null, years: null, position: "G", budget: 10, why: "A guard." }], outlook: ["Room next summer.", "Deals end.", "Young core."] } };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); H.playDays(3); });

// ---------- aiplumb-8: the engine's age table ----------
const ages = await safe(() => {
	const AD = window.HG.AD, bad = [];
	for (let a = 18; a <= 44; a++) for (const below of [true, false]) {
		const c = AGE.c.find((x) => a <= x[0]) || AGE.c[AGE.c.length - 1], want = below ? [c[1], c[2]] : [c[3], c[4]], got = AD.AD_range(a, below);
		if (got.join() !== want.join()) bad.push(`${a}${below ? " below" : ""}: ${got.join("..")} vs ${want.join("..")}`);
	}
	return { bad, ages: AD.AD_ages(), ev: AD.AD_evWords(), sd: AGE.sd, old: AD.AD_events(35) };
});
check(!ages.err && ages.bad.length === 0, "every age: the range told to Claude is develop()'s band (AGE.c)", (ages.bad || [ages.err]).slice(0, 4).join("; "));
check(/21 and under \+?0 to \+8 \(-1 to \+4\)/.test(ages.ages) && /34 to 36 -5 to \+2/.test(ages.ages) && /older -7 to \+1/.test(ages.ages), "the age table in words is the engine's", ages.ages);
check(String(ages.ev).includes(`${Math.round(ages.sd * 1000) / 10}% sudden decline`) && String(ages.old).startsWith(`${Math.round(ages.sd * 1000) / 10}% chance of a sudden decline`), "the sudden decline chance is AGE.sd", ages.ev + " | " + ages.old);
// A tuned table is followed at once (another fixer may tune AGE): change a band, read again, put it back.
const tuned = await safe(() => { const AD = window.HG.AD, keep = JSON.stringify(AGE); AGE.c[4][1] = -9; AGE.sd = .2; const r = { range: AD.AD_range(32, true), ages: AD.AD_ages(), ev: AD.AD_events(33) }; const o = JSON.parse(keep); AGE.c.splice(0, AGE.c.length, ...o.c); AGE.sd = o.sd; return r; });
check(!tuned.err && tuned.range[0] === -9 && /31 to 33 -9 to \+2/.test(tuned.ages) && /^20% chance/.test(tuned.ev), "a change to the engine's table is what Claude is told", JSON.stringify(tuned));
// The unusual years written inside develop() are the ones the advisors quote.
const dev = await safe(() => {
	const s = develop.toString().replace(/\s+/g, " "), EV = window.HG.AD.AD_EV;
	const y = /a <= (\d+)\) \{ if \(x < ([.\d]+)\) \{ ev = rnd\((\d+), (\d+)\);[^}]*\} else if \(x < ([.\d]+)\) \{ ev = -rnd\((\d+), (\d+)\)/.exec(s);
	const m = /else if \(a <= (\d+)\) \{ if \(x < ([.\d]+)\) \{ ev = rnd\((\d+), (\d+)\);[^}]*\} else if \(x < ([.\d]+)\) \{ ev = -rnd\((\d+), (\d+)\)/.exec(s);
	const o = /else if \(x < AGE\.sd\) \{ ev = -rnd\((\d+), (\d+)\)/.exec(s);
	if (!y || !m || !o) return { parsed: false };
	const near = (a, b) => Math.abs(a - b) < 1e-9;
	const okY = +y[1] === EV.young.to && near(+y[2], EV.young.up[0]) && +y[3] === EV.young.up[1] && +y[4] === EV.young.up[2] && near(+y[5] - +y[2], EV.young.down[0]) && +y[6] === EV.young.down[1] && +y[7] === EV.young.down[2];
	const okM = +m[1] === EV.mid.to && near(+m[2], EV.mid.up[0]) && +m[3] === EV.mid.up[1] && +m[4] === EV.mid.up[2] && near(+m[5] - +m[2], EV.mid.down[0]) && +m[6] === EV.mid.down[1] && +m[7] === EV.mid.down[2];
	return { parsed: true, okY, okM, okO: +o[1] === EV.old[0] && +o[2] === EV.old[1], y: y.slice(1).join(","), m: m.slice(1).join(",") };
});
check(dev.parsed && dev.okY && dev.okM && dev.okO, "the breakout, setback, late-bloom, rough-year and decline sizes match develop() (update AD_EV in ai-advisors.js when they change)", JSON.stringify(dev));
// The compare facts for a 34-year-old carry the engine's band.
const cmp = await ev(() => {
	const H = window.HG, G = H.G, old = G.players.filter((p) => p.tid >= 0 && age(p) >= 33 && age(p) <= 36).sort((a, b) => b.ovr - a.ovr)[0], mine = G.players.filter((p) => p.tid === G.userTid && p.id !== (old && old.id)).sort((a, b) => b.ovr - a.ovr)[0];
	if (!old) return null; H.UI.cmp = mine.id; H.UI.sheet = { k: "player", id: old.id }; H.render();
	const c = AGE.c.find((x) => age(old) <= x[0]), b = old.ovr < old.pot ? [c[1], c[2]] : [c[3], c[4]];
	return { id: old.id, age: age(old), want: b };
});
if (cmp) {
	await settle(page);
	await ev(() => { const b = document.querySelector('.sheet [data-a="ai"][data-k^="compare:"]'); if (b) b.click(); });
	await sleep(500);
	const f = (stub.calls.filter((c) => c.kind === "compare").pop() || {}).facts || {}, sgn = (d) => (d > 0 ? "+" : d < 0 ? "-" : "") + Math.abs(d);
	const txt = JSON.stringify(f);
	check(txt.includes(`at ${cmp.age}, overall usually moves ${sgn(cmp.want[0])} to ${sgn(cmp.want[1])} next year`), "compare facts: a veteran's range is the engine's", txt.slice(0, 300));
	await ev(() => { window.HG.UI.cmp = null; window.HG.UI.sheet = null; window.HG.render(); });
}

// ---------- aiplumb-9: when the owner can fire you, as ownerReview decides it ----------
const job = await safe(() => {
	const H = window.HG, G = H.G, AD = H.AD, out = [];
	for (const yrs of [0, 1, 2, 3]) {
		const keep = JSON.stringify({ owner: G.owner, hist: G.fin.hist || [], news: G.news.length, fired: !!G.fired, hrow: G.history[0] ? JSON.stringify(G.history[0]) : null });
		G.owner = { w: -3, p: -3, m: -3, yrs }; G.fin.hist = G.fin.hist || []; if (!G.fin.hist[0]) G.fin.hist.unshift({ s: G.season, rev: 100, exp: 160, tax: 0, cash: G.fin.cash });
		const rule = AD.AD_jobWhen(), safe = AD.AD_safeReviews();
		H.ownerReview(); const fired = !!G.fired;
		const k = JSON.parse(keep); G.owner = k.owner; G.fin.hist = k.hist; G.news.splice(0, G.news.length - k.news); G.fired = k.fired; if (!k.fired) delete G.fired;
		out.push({ yrs, rule, safe, fired });
	}
	return { out, grace: ownerGrace() };
});
if (job.err) check(false, "job rule matches ownerReview", job.err);
for (const r of job.out || []) check((r.safe === 0) === r.fired && (r.fired ? /so the next review can fire him/ : /so the next review cannot fire him/).test(r.rule) && /from the season review at the end of his third season on/.test(r.rule), `job rule after ${r.yrs} review(s): matches ownerReview (fired: ${r.fired})`, JSON.stringify(r));
// The deadline card's owner line in his third season (two reviews done).
await ev(() => { const H = window.HG, G = H.G, d = Math.floor(G.sched.length * .7); H.playDays(Math.max(0, d - 9 - G.day)); Object.assign(G.owner, { yrs: 2, w: -1.2, p: -1, m: -1 }); H.UI.tab = "home"; H.UI.sheet = null; H.render(); });
await settle(page);
await cardText(page, "deadline");
await ev(() => { const b = document.querySelector('[data-a="addlopen"]'); if (b) b.click(); }); await sleep(300);
await ev(() => { const b = document.querySelector('[data-a="ai"][data-k^="deadline:"]'); if (b) b.click(); }); await sleep(600);
const dl = (await cardText(page, "deadline")) || "";
const line = (dl.split("\n").find((l) => /Owner:/.test(l)) || "");
check(/can fire you at this season's review if he stays below -2\.5/.test(line) && !/can't fire you/.test(line), "deadline card, third season: he can fire you at this season's review", line.slice(-160));
const rule2 = ((stub.calls.filter((c) => c.kind === "deadline").pop() || {}).facts || {}).rule || "";
check(/2 reviews done so far, so the next review can fire him/.test(rule2) && /whether the season's goals were met|playoff results and money/.test(rule2), "deadline facts: the job rule says this season's review can fire him", rule2);
await ev(() => { const H = window.HG; H.G.owner.yrs = 0; H.render(); });
const dl0 = (await cardText(page, "deadline")) || "";
check(/can't fire you over his mood at this season's review or the next one/.test(dl0), "deadline card, first season: two safe reviews (this one and the next)", (dl0.split("\n").find((l) => /Owner:/.test(l)) || "").slice(-160));
await ev(() => { window.HG.G.owner.yrs = 0; });

// ---------- aiplumb-11: whole words in the assistant GM's lookups ----------
const look = await safe(() => {
	const L = (q) => { const r = window.HG.AD.AD_gmLook(q); return { look: r.look, pos: (r.out && r.out.fa ? r.out.fa.map((p) => p.pos) : []), prices: !!(r.out && r.out.prices && r.out.prices.length) }; };
	return {
		post: L("Which free agent should we sign for the postseason run?"), budget: L("What is our budget for free agents this year?"),
		prime: L("Who is in his prime among the free agents?"), ideal: L("What is the ideal free agent signing for us?"),
		center: L("We need a center under $10M"), guard: L("Find me a point guard in free agency"), wing: L("Which wings could we sign?"),
		trade: L("Can we trade for a better rebounder?"), get: L("Who can we get for our first-round pick?"), points: L("Which free agents score the most points?") };
});
const fcs = (x) => !!x && !!x.look && x.look.some((l) => /\(centers\)/.test(l));
if (look.err) check(false, "assistant GM lookups", look.err);
else check(!look.post.look.some((l) => /\(/.test(l)) && !look.post.prices, "'postseason' is not 'post': free agents at every position, no trade prices", JSON.stringify(look.post));
if (!look.err) check(!look.budget.prices && !look.budget.look.some((l) => /trade/.test(l)), "'budget' is not 'get': no trade lookups for a money question", JSON.stringify(look.budget));
if (!look.err) check(!fcs(look.prime) && !fcs(look.ideal) && !look.ideal.prices, "'prime' is not 'rim', 'ideal' is not 'deal'", JSON.stringify([look.prime.look, look.ideal.look]));
if (!look.err) check(fcs(look.center) && look.guard.look.some((l) => /\(guards\)/.test(l)) && look.wing.look.some((l) => /\(forwards\)/.test(l)) && !look.points.look.some((l) => /\(guards\)/.test(l)), "whole words still find the position asked about (center, point guard, wings; 'points' is no position)", JSON.stringify([look.center.look, look.guard.look, look.wing.look, look.points.look]));
if (!look.err) check(look.trade.prices && fcs(look.trade) && look.get.prices, "trade words and plurals still start trade lookups ('trade', 'rebounder', 'get')", JSON.stringify([look.trade.look, look.get.look]));

// ---------- aiplumb-12: advisor links are full-size taps ----------
const size = (sel) => ev((sel) => [...document.querySelectorAll(sel)].map((b) => { const q = b.getBoundingClientRect(); return { t: b.textContent.trim().slice(0, 32), w: Math.round(q.width), h: Math.round(q.height) }; }), sel);
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "moves"; H.UI.moves = "trade"; H.AD.AD_TF.open = true; H.render(); }); await settle(page);
const tf = await size('[data-a="adtfopen"], [data-a="adtfkeepopen"]');
check(tf.length === 2 && tf.every((b) => b.h >= 44 && b.w >= 44), "Find me a trade: Close and 'Choose players you won't trade' are 44 px taps", JSON.stringify(tf));
await ev(() => { const H = window.HG; H.AD.AD_TF.open = false; H.UI.tab = "home"; H.UI.sheet = { k: "play" }; H.render(); }); await settle(page);
await ev(() => { const b = document.querySelector('[data-a="adpg"]'); if (b) b.click(); });
for (let i = 0; i < 60 && !(await ev(() => !!document.querySelector('[data-a="adpgfold"]'))); i++) await sleep(100);
const pg = await size('[data-a="adpgfold"]');
check(pg.length === 1 && pg[0].h >= 44, "pregame: 'Read the report' is a 44 px tap", JSON.stringify(pg));
await ev(() => { const H = window.HG; H.UI.sheet = null; H.render(); });

// ---------- aiplumb-13: contract talks in the playoffs and the draft ----------
const talk = await safe(() => {
	const H = window.HG, G = H.G, AD = H.AD; H.UI.sheet = null; H.playDays(999);
	let n = 0; while (G.po && G.po.pin && n++ < 10) H.playPlayoffs("day");
	const p = G.players.filter((x) => x.tid === -1 && x.ask != null && AD.AD_tkRule(x, false) > 0).sort((a, b) => b.ovr - a.ovr)[0];
	if (!p) { const q = G.players.filter((x) => x.tid === -1 && x.ask != null).sort((a, b) => b.ovr - a.ovr)[0]; return { none: true, q: q && q.n }; }
	for (let i = 0; i < 3; i++) AD.AD_tkOffer(p, 1.5, p.askY, false);
	const off = !!(AD.AD_tkTalk(p) && AD.AD_tkTalk(p).x), day = AD.AD_tkDay();
	H.playPlayoffs("day");
	return { id: p.id, phase: G.phase, off, day, day2: AD.AD_tkDay(), reopened: !AD.AD_tkTalk(p) };
});
check(!talk.none && talk.off && talk.phase === "playoffs" && talk.day !== talk.day2 && talk.reopened, "talks that are off in the playoffs reopen the next playoff day", JSON.stringify(talk));
const draft = await safe(() => { const H = window.HG, G = H.G, AD = H.AD; H.playPlayoffs("all"); return { phase: G.phase, until: AD.AD_tkUntil(), span: AD.AD_tkSpan(), day: AD.AD_tkDay() }; });
check(draft.phase === "draft" && draft.until === "the draft is over" && draft.span === "during the draft", "in the draft, talks last until the draft is over, and say so", JSON.stringify(draft));

// ---------- aiplumb-12: the draft's own buttons within reach once the board and plan are built ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); }); await settle(page);
for (const k of ["summer:", "draftboard:"]) { await ev((k) => { const b = document.querySelector(`[data-a="ai"][data-k^="${k}"]`); if (b) b.click(); }, k); for (let i = 0; i < 60 && !(await ev((k) => !!document.querySelector(`[data-aikey^="${k}"] .recap`), k)); i++) await sleep(100); await settle(page); }
const at = () => ev(() => { const y = (el) => (el ? Math.round(el.getBoundingClientRect().top + scrollY) : null); return { i: window.HG.G.draft.i, clock: y(document.querySelector("section.clock")), board: !!document.querySelector('[data-aikey^="draftboard:"] .addb'), plan: !!document.querySelector('[data-aikey^="summer:"] .recap'), btn: (document.querySelector('.adv [data-a="draft"]') || {}).textContent || "" }; });
const d0 = await at();
const hides = await size('[data-a="adbdfold"], [data-a="adsuhide"]');
check(d0.i === 0 && d0.board && d0.plan, "before the first pick, the board and the plan just built are shown whole", JSON.stringify(d0));
check(hides.length === 2 && hides.every((b) => b.h >= 44 && b.w >= 44), "the board's and the plan's Hide are 44 px taps", JSON.stringify(hides));
await ev(() => { window.HG.act("draftnext", {}); window.scrollTo(0, 0); }); await settle(page);
const d1 = await at();
check(d1.i === 1 && !d1.board && !d1.plan && d1.clock != null && d1.clock < 900, "after a pick, both shrink to one line and the draft's own buttons are on the first screens", JSON.stringify({ before: d0.clock, after: d1.clock }));
await ev(() => { const H = window.HG, G = H.G; if (G.draft.order[G.draft.i] !== G.userTid) H.simDraft(true); H.render(); }); await settle(page);
const d2 = await at(), first = await ev(() => { const AD = window.HG.AD, key = AD.AD_dbKey(), pl = AD.AD_dbPlan(key, window.HG.AI[key]), p = pl && pl.board.map((x) => byId(x.id)).find((p) => p && p.tid === -2); return p ? p.n : ""; });
check(!first || /^Draft .+ with pick #\d+$/.test(d2.btn) && d2.btn.includes(first), "on the clock, the folded board still offers its pick in one tap", JSON.stringify({ first, btn: d2.btn }));
await ev(() => document.querySelector('[data-a="adbdfold"]').click()); await settle(page);
const shows = await size('[data-a="adsuhide"]');
check((await at()).board && shows.every((b) => b.h >= 44), "Show the whole board opens it; the plan's Show is a 44 px tap", JSON.stringify(shows));
await page.screenshot({ path: (process.env.SHOTS || "tests/shots") + "/fix-aiplumb-draft.png" });

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
