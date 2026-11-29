// Re-check of the aiplumb fixes (recheck-aiplumb):
// - a draft board and a summer plan built in the middle of the draft are shown whole once written and kept on this
//   phone; they shrink to one line only at the next pick, and one read back after a reload comes back shrunk; a board
//   the game could not use never shrinks into "Nobody on your board is left";
// - Home's series card: when your next series starts, the story of the one you just won is still offered there until
//   the new series' first game (the round can turn over the same day yours ends);
// - the assistant GM's lookups: "a big" alone is a center ("a big trade" is not), "traded" and "affordable" count;
// - the deadline card says how many reviews are safe in words when there are three or more.
// (The Claude function is stubbed: no key needed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle, cardText, openCard } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
const safe = async (f, ...a) => { try { return await ev(f, ...a); } catch (e) { return { err: String(e.message).slice(0, 160) }; } };
let junk = false;
await stubClaude(page, (c) => {
	if (c.kind === "deadline") return { stop: "end_turn", data: { stance: "hold", headline: "Hold.", why: "Why.", moves: [] } };
	if (c.kind === "draftboard") {
		const ps = c.facts.prospects || [];
		if (junk) return { stop: "end_turn", data: { board: [{ label: "ZZ", why: "Nobody." }], picks: [{ pick: 999, take: "ZZ", then: [] }], note: "" } };
		return { stop: "end_turn", data: { board: ps.slice(-8).map((p) => ({ label: p.label, why: "A long forward who can guard three positions." })), picks: (c.facts.picks || []).map((k) => ({ pick: k.pick, take: ps[ps.length - 1].label, then: [ps[ps.length - 2].label] })), note: "A deep class." } };
	}
	if (c.kind === "summer") return { stop: "end_turn", data: { summary: "Keep the core together and add shooting.", items: [{ step: "draft", id: null, max_salary: null, years: null, position: "F", budget: null, why: "A wing who can shoot." }, { step: "sign", id: null, max_salary: null, years: null, position: "G", budget: 10, why: "A guard." }], outlook: ["Room next summer.", "Deals end.", "Young core."] } };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(3); });

// ---------- the assistant GM's lookups ----------
const look = await safe(() => {
	const H = window.HG, G = H.G, AD = H.AD, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr)[0], last = mine.n.split(" ").slice(-1)[0];
	const L = (q) => { const r = AD.AD_gmLook(q); return { look: r.look, prices: !!(r.out && r.out.prices && r.out.prices.length) }; };
	return { big: L("Should we sign a big?"), bigWho: L("Can we find a big who can rebound?"), bigTrade: L("Should we make a big trade this year?"), bigDeal: L("Is a big contract smart for a bench player?"), traded: L(`Should ${last} be traded?`), afford: L("Is a two-year deal affordable for us?") };
});
const cen = (x) => !!x && !!x.look && x.look.some((l) => /\(centers\)/.test(l));
if (look.err) check(false, "assistant GM lookups", look.err);
else {
	check(cen(look.big) && cen(look.bigWho), "'a big' alone asks for centers", JSON.stringify([look.big.look, look.bigWho.look]));
	check(!cen(look.bigTrade) && !cen(look.bigDeal), "'a big trade' and 'a big contract' ask for no position", JSON.stringify([look.bigTrade.look, look.bigDeal.look]));
	check(look.traded.prices, "'traded' starts trade lookups", JSON.stringify(look.traded));
	check(look.afford.look.some((l) => /free agents' prices/.test(l)), "'affordable' is a money question (free agents' prices)", JSON.stringify(look.afford));
}

// ---------- the deadline card: three or more safe reviews in words ----------
await ev(() => { const H = window.HG, G = H.G, d = Math.floor(G.sched.length * .7); H.playDays(Math.max(0, d - 9 - G.day)); G.chal = { k: "rebuild" }; Object.assign(G.owner, { yrs: 0, w: -1.2, p: -1, m: -1 }); H.UI.tab = "home"; H.UI.sheet = null; H.render(); });
await settle(page);
await cardText(page, "deadline");
await ev(() => { const b = document.querySelector('[data-a="addlopen"]'); if (b) b.click(); }); await sleep(300);
await ev(() => { const b = document.querySelector('[data-a="ai"][data-k^="deadline:"]'); if (b) b.click(); }); await sleep(600);
const dl = ((await cardText(page, "deadline")) || "").split("\n").find((l) => /Owner:/.test(l)) || "";
check(/can't fire you over his mood at this season's review or the next three reviews/.test(dl), "deadline card, a five-season grace: the safe reviews in words", dl.slice(-170));
await ev(() => { const G = window.HG.G; delete G.chal; Object.assign(G.owner, { yrs: 0, w: 0, p: 0, m: 0 }); });

// ---------- Home's series card when the next round starts ----------
const po = await safe(() => {
	const H = window.HG, G = H.G;
	for (const p of G.players.filter((x) => x.tid === G.userTid)) { p.r = p.r.map((v) => (typeof v === "number" ? Math.min(99, v + 15) : v)); p.ovr = Math.min(99, p.ovr + 15); }
	H.playDays(999); let n = 0; while (G.phase === "playoffs" && G.po && G.po.pin && n++ < 10) H.playPlayoffs("day");
	const r1 = G.po.round; n = 0; while (G.phase === "playoffs" && G.po.round === r1 && n++ < 60) H.playPlayoffs("day");
	const x = G.po.series.find((y) => (y.a === G.userTid || y.b === G.userTid) && y.wa < (y.n || 4) && y.wb < (y.n || 4));
	H.UI.tab = "home"; H.UI.sheet = null; H.render();
	return { phase: G.phase, r1, round: G.po.round, live: x ? x.wa + x.wb : null, mine: window.STORIES.stMine().length };
});
console.log("round two:", JSON.stringify(po));
check(po.round === po.r1 + 1 && po.live === 0 && po.mine === 1, "your team won its first round and the second round has started", JSON.stringify(po));
await settle(page); await openCard(page, "series");
const c0 = await ev(() => { const e = document.querySelector('[data-hc="series"]'); return e ? { t: e.innerText, story: !!e.querySelector('[data-a="ststory"]'), prev: !!e.querySelector('[data-a="stser"]') } : null; });
check(c0 && c0.prev && c0.story && /Read the story of the series you just won/.test(c0.t), "Home's card: the new series' preview and the story of the one just won", JSON.stringify(c0));
await ev(() => { const H = window.HG; H.playPlayoffs("day"); H.UI.tab = "home"; H.render(); }); await settle(page); await openCard(page, "series");
const c1 = await ev(() => { const e = document.querySelector('[data-hc="series"]'); return e ? { t: e.innerText.slice(0, 160), story: !!e.querySelector('[data-a="ststory"]') } : null; });
check(c1 && !c1.story, "after the new series' first game, Home's card is about that series only", JSON.stringify(c1));
await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "playoffs"; H.render(); }); await settle(page);
check(await ev(() => !!document.querySelector('[data-a="ststory"]')), "the story stays in League > Playoffs");

// ---------- a board and a plan built in the middle of the draft ----------
const d0 = await safe(() => {
	const H = window.HG, G = H.G; H.playPlayoffs("all");
	for (let k = 0; k < 4 && G.phase === "draft"; k++) { if (G.draft.order[G.draft.i] === G.userTid) break; H.act("draftnext", {}); }
	H.UI.sheet = null; H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); return { phase: G.phase, i: G.draft && G.draft.i, clock: G.draft && G.draft.order[G.draft.i] === G.userTid };
});
console.log("draft:", JSON.stringify(d0));
check(d0.phase === "draft" && d0.i > 0, "the draft is under way before the board and the plan are asked for", JSON.stringify(d0));
await settle(page);
for (const k of ["summer:", "draftboard:"]) { await ev((k) => { const b = document.querySelector(`[data-a="ai"][data-k^="${k}"]`); if (b) b.click(); }, k); for (let i = 0; i < 60 && !(await ev((k) => !!document.querySelector(`[data-aikey^="${k}"] .recap`), k)); i++) await sleep(100); await settle(page); }
const state = () => ev(async () => { const H = window.HG, y = (el) => (el ? Math.round(el.getBoundingClientRect().top + scrollY) : null); return { i: H.G.draft.i, board: !!document.querySelector('[data-aikey^="draftboard:"] .addb'), plan: !!document.querySelector('[data-aikey^="summer:"] .recap'), line: (document.body.innerText.match(/Best left on your board: [^\n]*|Nobody on your board is left\./) || [""])[0], planLine: (document.body.innerText.match(/Summer plan: [^\n]*/) || [""])[0], keptBoard: !!(await H.KEEP.get("adv-board", String(H.G.season))), keptPlan: !!(await H.KEEP.get("adv-summer", String(H.G.season))), hides: [...document.querySelectorAll('[data-a="adbdfold"], [data-a="adsuhide"]')].map((b) => { const q = b.getBoundingClientRect(); return [b.textContent.trim(), Math.round(q.height)]; }), clock: y(document.querySelector("section.clock")), btn: (document.querySelector('.adv [data-a="draft"]') || {}).textContent || "" }; });
const s0 = await state();
check(s0.board && s0.plan, "built mid-draft: the board and the plan are shown whole once written", JSON.stringify(s0));
check(s0.keptBoard && s0.keptPlan, "built mid-draft: both are kept on this phone", JSON.stringify({ board: s0.keptBoard, plan: s0.keptPlan }));
check(s0.hides.length === 2 && s0.hides.every(([t, h]) => t === "Hide" && h >= 44), "built mid-draft: each has its Hide, a 44 px tap", JSON.stringify(s0.hides));
await ev(() => { const H = window.HG, G = H.G; if (G.draft.order[G.draft.i] === G.userTid) { const p = G.players.filter((x) => x.tid === -2).sort((a, b) => b.ovr - a.ovr)[0]; H.act("draft", { id: p.id }); } else H.act("draftnext", {}); window.scrollTo(0, 0); }); await settle(page);
const s1 = await state();
check(!s1.board && !s1.plan && /Best left on your board|Nobody on your board/.test(s1.line) && /Summer plan: \d+ of \d+ done/.test(s1.planLine) && s1.clock != null && s1.clock < 900, "at the next pick both shrink to one line and the draft's buttons are near the top", JSON.stringify(s1));
// a reload in the middle of the draft: the kept board comes back already shrunk (built before this visit)
await ev(() => window.HG.save()); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
for (let i = 0; i < 30 && !(await ev(() => /Best left on your board|Nobody on your board/.test(document.body.innerText))); i++) await sleep(100);
const s2 = await state();
check(!s2.board && /Best left on your board|Nobody on your board/.test(s2.line), "after a reload mid-draft the kept board comes back as its one line", JSON.stringify(s2));
// a board the game could not use: its note and Ask again stay, even once the draft moves on
junk = true;
await ev(() => { const b = document.querySelector('[data-a="adbdfold"]'); if (b) b.click(); }); await settle(page);
await ev(() => window.HG.act("adbdagain", {})); for (let i = 0; i < 60 && !(await ev(() => !!document.querySelector('[data-aikey^="draftboard:"] .recap'))); i++) await sleep(100); await settle(page);
await ev(() => { const H = window.HG, G = H.G; if (G.draft.order[G.draft.i] === G.userTid) { const p = G.players.filter((x) => x.tid === -2).sort((a, b) => b.ovr - a.ovr)[0]; H.act("draft", { id: p.id }); } else H.act("draftnext", {}); }); await settle(page);
const s3 = await ev(() => { const e = document.querySelector('[data-aikey^="draftboard:"]'); return { t: e ? e.innerText.slice(0, 200) : "", again: !!document.querySelector('[data-a="adretry"][data-k^="draftboard:"]'), nobody: /Nobody on your board is left/.test(document.body.innerText), hide: !!document.querySelector('[data-a="adbdfold"]') }; });
check(s3.again && !s3.nobody && !s3.hide, "a board the game could not use keeps its note and Ask again (never shrinks)", JSON.stringify(s3));
await page.screenshot({ path: (process.env.SHOTS || "tests/shots") + "/fix-aiplumb-recheck.png" });

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
