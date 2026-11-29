// A league started in this visit gets the same clean start as a league that is opened: newGame fires "load" once the
// league is built, before its first news line, the fantasy draft's start and the first season start. Checked by starting
// a second (and a third, fantasy) league in the same visit, after league A filled the caches that "load" resets:
// - the first Back up now tap hands the file over (the league's kept pieces are read, KEEP.ready), as in an opened league;
// - series odds and yearbook edition numbers from league A are gone (stories' ST.odds, ST.ed, ST.pv, ST.desk);
// - the assistant GM starts with no questions (UI.asks, UI.askQ), so Try again cannot send league A's question;
// - every other per-league memory that a "load" listener resets is reset (marked in league A, checked in league B);
// - the new league's first news lines are still collected for its season snapshot (load comes before them).
// (The Claude function is stubbed: no key needed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
const calls = await stubClaude(page, (c) => (c.kind === "ask" ? { stop: "end_turn", data: { answer: `A stand-in answer about ${c.facts.team}.`, ideas: [] } } : { stream: `Stand-in ${c.kind}.` }));
// An iPhone with its share sheet (as in phone-files): a file handed over is noted here.
await page.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
await page.evaluateOnNewDocument(() => { window.__shared = []; navigator.canShare = (d) => !!(d && d.files); navigator.share = async (d) => { window.__shared.push(d.files[0].name); }; });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
// Event order inside newGame: "load" must come before the league's own first events.
await ev(() => { const H = window.HG; window.__ord = []; for (const e of ["load", "draftStart", "seasonStart", "news"]) H.on(e, (x) => { window.__ord.push(e === "news" ? "news:" + String(x).slice(0, 20) : e); }); });

// ---------- league A: 2016 Celtics to the playoffs, the caches filled ----------
const A = await ev(async () => {
	const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(999);
	let n = 0; while (H.G.po && H.G.po.pin && n++ < 10) H.playPlayoffs("day");
	const x = H.G.po.series[0]; H.act("stser", { ta: x.a, tb: x.b }, null);
	for (let i = 0; i < 100 && !Object.values(ST.odds).some((o) => o && o.st === "done"); i++) await new Promise((r) => setTimeout(r, 100));
	H.UI.sheet = null; H.UI.tab = "home"; H.render();
	return { id: H.G.id, odds: Object.keys(ST.odds).length, done: Object.values(ST.odds).filter((o) => o && o.st === "done").length };
});
check(A.done >= 1, "league A: the game worked out a series' odds", JSON.stringify(A));
await settle(page);
await ev(() => { const q = document.getElementById("askq"); q.value = "Should we trade for a center from the Kings?"; document.querySelector('[data-a="askgm"]').click(); });
for (let i = 0; i < 40 && !(await ev(() => Object.values(window.HG.AI).some((r) => r.st === "done"))); i++) await sleep(100);
await settle(page);
check(await ev(() => (UI.asks || []).length === 1 && /You asked/.test(document.body.innerText)), "league A: the assistant GM was asked a question");
// Every per-league memory a "load" listener resets, marked as league A would leave it (name, mark, is it clean?).
const MARKS = [
	["stories: series odds", "ST.odds['x'] = { st: 'done', pa: .9 }", "Object.keys(ST.odds).length === 0"],
	["stories: yearbook edition numbers", "ST.ed[2016] = 2", "Object.keys(ST.ed).length === 0"],
	["stories: previews", "ST.pv['x'] = 1", "Object.keys(ST.pv).length === 0"],
	["stories: draft desk", "ST.desk = { k: 'x' }", "ST.desk === null"],
	["stories: kept-piece cache", "ST.cache.set('x|scrap|1', 1)", "!ST.cache.has('x|scrap|1')"],
	["stories: press picks", "ST.press['x'] = 1", "Object.keys(ST.press).length === 0"],
	["stories: radio calls", "ST.radioK['x'] = 1", "Object.keys(ST.radioK).length === 0"],
	["stories: mailbag", "ST.mail = { id: 'x', seen: new Set([1]) }", "ST.mail.id === '' && ST.mail.seen.size === 0"],
	["stories: franchise run", "ST.fr = { x: 1 }", "ST.fr === null"],
	["stories: draft ranks", "STDR = { id: 'x', s: 1, rank: {}, ids: {} }", "STDR === null"],
	["advisors: trade finder", "AD_TFC['x'] = 1", "Object.keys(AD_TFC).length === 0"],
	["advisors: pregame", "AD_PG['x'] = 1", "Object.keys(AD_PG).length === 0"],
	["advisors: owner", "AD_OW.ans = { x: 1 }", "Object.keys(AD_OW.ans).length === 0"],
	["advisors: draft board", "AD_DB.n = { x: 1 }; AD_DB.fold = true", "Object.keys(AD_DB.n).length === 0 && AD_DB.fold === false"],
	["advisors: deadline prices", "AD_DL.price = { x: 1 }", "Object.keys(AD_DL.price).length === 0"],
	["advisors: free-agent pools", "AD_FA.pools = { x: 1 }", "Object.keys(AD_FA.pools).length === 0"],
	["advisors: counteroffers", "AD_CT.c = { x: 1 }", "Object.keys(AD_CT.c).length === 0"],
	["advisors: contract talks", "AD_TK.draft = { x: 1 }; AD_TK.open = 5", "Object.keys(AD_TK.draft).length === 0 && AD_TK.open === null"],
	["advisors: summer plan", "AD_SU.n = { x: 1 }; AD_SU.hide = true", "Object.keys(AD_SU.n).length === 0 && AD_SU.hide === false"],
	["advisors: assistant GM lookups", "AD_GM.since = 5; AD_GM.look = { x: 1 }", "AD_GM.since === 0 && Object.keys(AD_GM.look).length === 0"],
	// (history builds its rivals again as soon as a screen needs them: what matters is that league A's are gone)
	["history: rivals and pending review", "HI.riv = { key: 'A', m: new Map(), A: 1 }; HI.pend = { id: 'A', s: 0 }", "!(HI.riv && HI.riv.A) && !(HI.pend && HI.pend.id === 'A')"],
	["phone: league file and import results", "UI.file = { st: 'ready', A: 1 }; UI.imp = { done: [], ask: [], bad: [], full: [], A: 1 }", "!(UI.file && UI.file.A) && !(UI.imp && UI.imp.A)"],
	["phone: refused saves", "SAVE.fail = 2", "SAVE.fail === 0"],
];
const marked = await ev((M) => { const bad = []; for (const [n, set] of M) { try { (0, eval)(set); } catch (e) { bad.push(n + ": " + e.message); } } return bad; }, MARKS);
check(marked.length === 0, "league A's memory marked", marked.join("; "));

// ---------- league B: a new league in the same visit, the way the player starts one ----------
await ev(() => { const H = window.HG; window.__ord = []; H.act("newleague", {}); H.UI.season = 2016; H.UI.team = H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS"); H.UI.fantasy = false; H.act("start", {}); });
await settle(page);
const B = await ev(() => ({ id: window.HG.G.id, season: window.HG.G.season, phase: window.HG.G.phase, ord: window.__ord.slice(0, 6) }));
check(B.id !== A.id && B.phase === "regular", "league B is a new league", JSON.stringify(B));
check(B.ord[0] === "load" && B.ord.indexOf("seasonStart") > 0 && B.ord.findIndex((x) => x.startsWith("news:")) > 0, "newGame fires load before its first news line and seasonStart", B.ord.join(" > "));
const clean = await ev((M) => M.map(([n, , ok]) => { let v; try { v = !!(0, eval)(ok); } catch (e) { v = "throws " + e.message; } return [n, v]; }), MARKS);
for (const [n, v] of clean) check(v === true, "league B starts clean: " + n, String(v));
// The assistant GM: no question from league A on Home, nothing to try again.
await ev(() => { const H = window.HG; H.UI.tab = "home"; H.UI.sheet = null; H.render(); }); await settle(page);
const box = await ev(() => { const q = document.getElementById("askq"), s = q && q.closest("section"); return { asks: (UI.asks || []).length, q: UI.askQ, text: s ? s.innerText : "", again: !!(s && s.querySelector('[data-a="ai"][data-k^="ask:"]')), field: q ? q.value : null }; });
check(box.asks === 0 && box.q === "" && !/You asked|Kings\?/.test(box.text) && !box.again && box.field === "", "league B: the assistant GM box has no question from league A and no Try again", JSON.stringify(box).slice(0, 300));
// The first Back up now tap hands the file over, with no "Getting the file ready" wait.
await sleep(300);
const bk = await ev(async () => {
	const H = window.HG, ready = KEEP.ready.has(KEEP.lid(H.G.id)); H.act("export", {}); const st = H.UI.file && H.UI.file.st;
	await new Promise((r) => setTimeout(r, 300)); return { ready, st, shared: window.__shared.slice() };
});
check(bk.ready && !bk.st && bk.shared.length === 1 && /Boston-Celtics/.test(bk.shared[0]), "league B: the first Back up now tap hands the file over", JSON.stringify(bk));
// The series odds of league B are its own: none are known before the game works them out in this league.
const odds = await ev(async () => {
	const H = window.HG; H.playDays(999); let n = 0; while (H.G.po && H.G.po.pin && n++ < 10) H.playPlayoffs("day");
	return { known: Object.keys(ST.odds).length, ed: Object.keys(ST.ed).length };
});
check(odds.known === 0 && odds.ed === 0, "league B at the playoffs: no series odds or edition number from league A", JSON.stringify(odds));
// The new league's first lines are collected for its season snapshot.
const lines = await ev(async () => { const H = window.HG; return { mine: SNEWS.id === H.G.id, take: SNEWS.a.some((t) => /^You take over the Boston Celtics/.test(t)) }; });
check(lines.mine && lines.take, "league B's first news line is collected for its season snapshot", JSON.stringify(lines));

// ---------- league C: a fantasy draft league in the same visit ----------
await ev(() => { const H = window.HG; window.__ord = []; ST.odds["x"] = { st: "done" }; UI.asks = [{ q: "old", key: "ask:1" }]; H.act("newleague", {}); H.UI.season = 2003; H.UI.team = 5; H.UI.fantasy = true; H.act("start", {}); H.UI.fantasy = false; });
await settle(page);
const C = await ev(() => ({ phase: window.HG.G.phase, fantasy: !!(window.HG.G.draft && window.HG.G.draft.fantasy), ord: window.__ord.slice(0, 6), odds: Object.keys(ST.odds).length, asks: (UI.asks || []).length, fan: SNEWS.id === window.HG.G.id && SNEWS.a.some((t) => /^Fantasy draft/.test(t)) }));
check(C.phase === "draft" && C.fantasy && C.ord[0] === "load" && C.ord.indexOf("draftStart") > 0, "a fantasy league: load comes before the draft starts", JSON.stringify(C));
check(C.odds === 0 && C.asks === 0 && C.fan, "a fantasy league starts clean and keeps its first news lines", JSON.stringify(C));

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
