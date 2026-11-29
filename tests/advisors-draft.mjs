// C15 "Build my draft board" in Moves > Scouting and Moves > Draft. The Claude function is stubbed. Checks: the facts
// (30 prospects labelled P1 to P30, no names or real draft slots, the user's roster without names, the user's picks, the
// game's odds); the odds simulation follows the computer teams' rule (the scouts' top prospect is nearly always gone
// by a late pick, the user's own first pick sees everyone); only labels and picks from the game's lists are shown
// (unknown and repeated ones left out, a bad first choice gives way to its backup); the board is kept and shown again
// after a reload with no new call; a board made before the lottery says so in the draft and can be built again;
// players who are taken grey out with where they went; on the clock the first name left gets a Draft button that uses
// the draft's own action; hidden in a fantasy draft; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
const answer = (f) => {
	const pk = f.picks.map((p) => p.pick);
	return { board: [{ label: "P3", why: "A big who rebounds, which you need." }, { label: "P1", why: "Best player in the class." }, { label: "P99", why: "Not a prospect." }, { label: "p3", why: "Twice." }, { label: "P7", why: "A shooter." }, { label: "P12", why: "Young and long." }, { label: "P26", why: "A late find." }, { label: "P30", why: "Worth a second-round pick." }],
		picks: [{ pick: pk[0], take: "P42", then: ["P7", "P12"] }, { pick: 999, take: "P1", then: [] }, ...(pk[1] ? [{ pick: pk[1], take: "P12", then: ["P20"] }] : [])], note: "A deep class for bigs." };
};
const ctl = await stubClaude(page, (c) => (c.kind === "draftboard" ? { stop: "end_turn", data: answer(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(500); return ok; };
const box = () => page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /your draft board/i.test(x.innerText)); return s ? s.innerText : null; });
// a league whose own pick is still its own (Sacramento, 2016) and a few weeks in
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "SAC")); HG.playDays(30); HG.UI.tab = "moves"; HG.UI.moves = "draft"; HG.render(); });
let t = await box(); console.log("box before the draft:", t && t.replace(/\n+/g, " | ").slice(0, 200));
if (!t || !/Build my draft board/.test(t)) fail("no draft board button on the scouting screen");
const odds = await page.evaluate(() => { const AD = window.HG.AD, t0 = performance.now(), v = AD.AD_dbOddsNow(), G = window.HG.G; const ps = G.players.filter((p) => p.tid === -2).sort((a, b) => (0.45 * b.ovr + 0.55 * b.pot) - (0.45 * a.ovr + 0.55 * a.pot)); return { ms: Math.round(performance.now() - t0), slots: v.slots, top: ps.slice(0, 3).map((p) => v.at.get(p.id)), n: ps.length }; });
console.log("odds:", JSON.stringify(odds));
if (!odds.slots.length) fail("no picks found for the user");
if (odds.ms > 1500) fail("odds too slow");
if (odds.slots[0] === 0 && odds.top[0][0] !== 1) fail("everyone should be there at the first pick");
if (odds.slots.length > 1 && odds.slots[odds.slots.length - 1] >= 30 && odds.top[0][odds.slots.length - 1] > 0.02) fail("the scouts' top prospect should be gone by a second-round pick");
await tap('[data-a="ai"][data-k^="draftboard:"]');
const f = ctl.last().facts, sent = JSON.stringify(ctl.last().body);
const names = await page.evaluate(() => window.HG.G.players.filter((p) => p.tid === -2 || p.tid === window.HG.G.userTid).map((p) => p.n));
const leaked = names.filter((n) => sent.includes(JSON.stringify(n)) || sent.includes(n + "\""));
console.log("facts:", JSON.stringify({ year: f.year, real: f.real, lottery: f.lottery, picks: f.picks, n: f.prospects.length, first: f.prospects[0], roster0: f.roster[0], bytes: sent.length }));
if (f.prospects.length !== 30 || f.prospects[0].label !== "P1" || f.prospects[29].label !== "P30") fail("prospects not labelled P1 to P30");
if (leaked.length) fail("names reached the facts: " + leaked.slice(0, 3).join(", "));
if (/"slot"|really went/.test(sent)) fail("real draft slots reached the facts");
if (f.roster.some((p) => p.n)) fail("roster names sent");
if (!f.lottery || f.real) fail("a board before the draft should say it is before the lottery");
if (!f.prospects.every((p) => p.odds.length === f.picks.length && p.odds.every((x) => x >= 0 && x <= 100) && p.r.length === f.rlab.length)) fail("odds or ratings malformed");
if (sent.length > 16000) fail("facts too big for the function");
t = await box(); console.log("shown:", t.replace(/\n+/g, " | ").slice(0, 700));
const shown = await page.evaluate(() => { const s = [...document.querySelectorAll("section.adv")].find((x) => /your draft board/i.test(x.innerText)); return { rows: s.querySelectorAll(".addb").length, links: [...s.querySelectorAll(".addb [data-a='player']")].map((b) => +b.dataset.id) }; });
const plan = await page.evaluate(() => { const AD = window.HG.AD, key = AD.AD_dbKey(), r = window.HG.AI[key], p = AD.AD_dbPlan(key, r); return { board: p.board.map((x) => x.id), picks: p.picks, bad: p.bad, map: AD.AD_DB.maps[key].map }; });
const lab = new Map(plan.map);
console.log("rows:", shown.rows, "plan:", JSON.stringify({ board: plan.board, picks: plan.picks, bad: plan.bad }));
if (shown.rows !== 6) fail("board should show the six good labels");
if (JSON.stringify(plan.board) !== JSON.stringify(["P3", "P1", "P7", "P12", "P26", "P30"].map((l) => lab.get(l)))) fail("board labels not mapped back in order");
if (!plan.picks.length || plan.picks[0].ch[0] !== lab.get("P7")) fail("a bad first choice should give way to its backup");
if (plan.picks.some((x) => x.n === 999)) fail("a pick that isn't the user's was kept");
if (!/left out/.test(t) || !/scouts' #/.test(t) || !/chance he's still there at #/.test(t)) fail("game's numbers or the left-out line missing");
if (!/At #\d+: take/.test(t)) fail("no per-pick plan");
await page.evaluate(() => [...document.querySelectorAll("section.adv")].find((x) => /your draft board/i.test(x.innerText)).scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-draft-board.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) fail("sideways scroll");
// a prospect's page says where he is on the board
const pp = await page.evaluate((id) => { window.HG.UI.sheet = { k: "player", id }; window.HG.render(); const s = document.querySelector(".sheet") || document.body; return (s.innerText.match(/On your draft board[^\n]*/) || [""])[0]; }, plan.board[0]);
console.log("player page:", pp);
if (!/On your draft board: number 1/.test(pp)) fail("prospect page doesn't mention the board");
await page.evaluate(() => { window.HG.UI.sheet = null; window.HG.render(); });
// kept: a reload shows it again with no new call
const calls = ctl.calls.length; await sleep(400);
await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
await page.evaluate(() => { const HG = window.HG; HG.UI.tab = "moves"; HG.UI.moves = "draft"; HG.render(); }); await sleep(600);
t = await box(); console.log("after a reload:", t && t.replace(/\n+/g, " | ").slice(0, 160));
if (!t || !/Your board/.test(t) || ctl.calls.length !== calls) fail("kept board not shown after a reload, or a new call was made");
// the draft: the board was made before the lottery
await page.evaluate(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); H.UI.tab = "moves"; H.UI.moves = "draft"; H.render(); });
const ph = await page.evaluate(() => window.HG.G.phase); console.log("phase:", ph);
if (ph !== "draft") fail("not in the draft");
t = await box(); console.log("in the draft:", t && t.replace(/\n+/g, " | ").slice(0, 400));
if (!/Made before the lottery/.test(t || "") && !/picks have changed/.test(t || "")) fail("pre-lottery board not marked");
// someone on the board is taken: greyed with where he went
// (once picks have been made, the finished board shrinks to one line with the board's pick when you are on the clock,
// so the draft's own buttons stay near the top: verify-aiplumb; "Show the whole board" opens it)
const small = await page.evaluate(() => { const H = window.HG, G = H.G; if (G.draft.order[G.draft.i] !== G.userTid) H.simDraft(true); H.render(); const s = [...document.querySelectorAll("section.adv")].find((x) => /your draft board/i.test(x.innerText)); return { i: G.draft.i, clock: G.draft.order[G.draft.i] === G.userTid, rows: s.querySelectorAll(".addb").length, line: (s.innerText.match(/Best left on your board: [^\n]*|Nobody on your board is left\./) || [""])[0], btn: (s.querySelector('[data-a="draft"]') || {}).innerText || "", show: !!s.querySelector('[data-a="adbdfold"]'), clockY: Math.round(document.querySelector("section.clock").getBoundingClientRect().top + scrollY) }; });
console.log("on the clock, the board folded:", JSON.stringify(small));
if (small.i > 0 && (small.rows || !small.line || !small.show)) fail("once picks are made, the board should shrink to its one line with Show");
if (small.i > 0 && small.clock && /Best left/.test(small.line) && !/^Draft .+ with pick #\d+$/.test(small.btn)) fail("folded board on the clock: no draft button for the best name left");
if (small.i > 0 && small.clockY > 1300) fail("the draft's own buttons are still far down the screen: " + small.clockY);
await tap('[data-a="adbdfold"]');
const taken = await page.evaluate(() => { const H = window.HG, G = H.G; H.render(); const s = [...document.querySelectorAll("section.adv")].find((x) => /your draft board/i.test(x.innerText)); return { gone: s.querySelectorAll(".addb.gone").length, text: [...s.querySelectorAll(".addb.gone")].map((e) => e.innerText.replace(/\n/g, " ")).slice(0, 2), clock: G.draft.order[G.draft.i] === G.userTid, me: !!s.querySelector(".addb.me"), btn: (s.querySelector('[data-a="draft"]') || {}).innerText || "" }; });
console.log("after picks up to yours:", JSON.stringify(taken));
if (taken.gone && !/went #\d+ to|went undrafted/.test(taken.text.join(" "))) fail("taken players don't say where they went");
if (taken.clock && (!taken.me || !/^Draft .+ with pick #\d+$/.test(taken.btn))) fail("on the clock: first name left not highlighted with a draft button");
await page.evaluate(() => [...document.querySelectorAll("section.adv")].find((x) => /your draft board/i.test(x.innerText)).scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-draft-clock.png" });
if (taken.clock) {
	const before = await page.evaluate(() => window.HG.G.draft.i);
	await tap('section.adv [data-a="draft"]');
	const after = await page.evaluate(() => ({ i: window.HG.G.draft ? window.HG.G.draft.i : -1, mine: window.HG.G.players.filter((p) => p.mine && p.fresh === window.HG.G.season).length }));
	console.log("drafted with the board's button:", JSON.stringify(after));
	if (!(after.i === before + 1 || after.i === -1) || !after.mine) fail("the board's draft button didn't use the draft");
}
// build again: a new call
const c0 = ctl.calls.length; await tap('[data-a="adbdagain"]');
console.log("build again made a call:", ctl.calls.length === c0 + 1, "real order now:", ctl.last().facts.real);
if (ctl.calls.length !== c0 + 1 || !ctl.last().facts.real) fail("build again didn't ask again with the real order");
// hidden in a fantasy draft
const fan = await page.evaluate(() => { const H = window.HG, G = H.G; const k = G.draft; G.draft = { ...k, fantasy: true }; const html = H.slot("draft-top", true); G.draft = k; return html; });
if (fan) fail("board shown in a fantasy draft");
console.log("save untouched:", await page.evaluate(() => !JSON.stringify(window.HG.G).includes("A deep class")));
if (!(await page.evaluate(() => !JSON.stringify(window.HG.G).includes("A deep class")))) fail("board in the save");
await browser.close();
console.log("ERRORS", JSON.stringify(errors));
