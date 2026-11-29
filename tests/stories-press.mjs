// Press conference at big moments (C25): Home offers "Face the press" only after a real trigger (a trade of yours
// with an 80+ player, the trade deadline passing, one of your playoff series ending), never otherwise; the game picks
// the subjects; Claude's questions are checked (subjects it sent, each once, every tone once, no unknown names); one
// question at a time with three big answer buttons; tomorrow's story quotes the answers picked; nothing in the league
// changes.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, openCard } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const A = (q) => [{ tone: "deflect", text: `We will see about ${q}.` }, { tone: "confident", text: `We are sure about ${q}.` }, { tone: "honest", text: `Honestly, ${q} is hard.` }];
const stub = await stubClaude(page, (c) => {
	if (c.kind === "pressq") return { stop: "end_turn", data: { questions: [
		{ subject: 1, q: "What did this move tell your fans about the plan", answers: A("the plan") },
		{ subject: 2, q: "A question missing a tone", answers: A("x").slice(0, 2) },
		{ subject: 1, q: "The same subject again", answers: A("again") },
		{ subject: 9, q: "A subject the game never sent", answers: A("nothing") },
		{ subject: 3, q: "Did Quillon Featherstonehaugh sign off on this", answers: A("him") },
		{ subject: 2, q: "Where does this leave the rest of the roster", answers: A("the roster") }] } };
	if (c.kind === "press") return { stream: `GM stands firm\nThe general manager spoke to reporters today.\n"${c.facts.qa[0].a}" he said.` };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const home = () => ev(() => { const H = window.HG; H.UI.tab = "home"; H.UI.sheet = null; H.render(); });
// The card on Home: shown whole, or as a row of the story and advice section (opened with a tap).
const card = () => ev(() => !!document.querySelector('[data-hc="press"]'));

// ---------- no trigger, no press ----------
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(3); });
await home(); await sleep(300);
check(!(await card()), "no big moment: no press conference on Home");
// a trade of role players is no big moment
await ev(() => { const H = window.HG, G = H.G, me = G.userTid, o = (me + 1) % G.teams.length, a = G.players.filter((p) => p.tid === me).sort((x, y) => x.ovr - y.ovr)[0], b = G.players.filter((p) => p.tid === o).sort((x, y) => x.ovr - y.ovr)[0]; a.tid = o; b.tid = me; H.emit("trade", { user: true, a: me, b: o, toA: [b.id], toB: [a.id], picksToA: [], picksToB: [] }); });
await home(); await sleep(300);
check(!(await card()), "a trade without an 80+ player is no big moment");

// ---------- a big trade ----------
const big = await ev(() => { const H = window.HG, G = H.G, me = G.userTid, o = (me + 2) % G.teams.length, star = G.players.filter((p) => p.tid === o).sort((x, y) => y.ovr - x.ovr)[0], give = G.players.filter((p) => p.tid === me).sort((x, y) => x.ovr - y.ovr)[0];
	star.tid = me; give.tid = o; news(`Trade: you send ${give.n} to the ${H.G.teams[o].name} for ${star.n}.`); H.emit("trade", { user: true, a: me, b: o, toA: [star.id], toB: [give.id], picksToA: [], picksToB: [] }); return { star: star.n, ovr: star.ovr }; });
await home();
check(big.ovr >= 80 && await until(() => [...document.querySelectorAll("section")].some((s) => /Face the press/i.test(s.innerText) && /Trade: you send/.test(s.innerText))), "after a trade with an 80+ player Home offers 'Face the press'", big.star);
const kept = await ev(async () => window.HG.KEEP.get("pressmo", 2016));
check(kept && kept.trades.length === 1 && kept.trades[0].big[0] === big.star, "the big trade is kept for the season (KEEP)");
await openCard(page, "press");
await page.screenshot({ path: SHOTS + "/stories-press-home.png" });
await tap('[data-a="stpress"]');
check(await until(() => !!document.querySelector('.sheet [data-a="stpressans"]')), "the press conference opens on the first question");
const f = stub.calls.find((c) => c.kind === "pressq").facts;
check(f.subjects.length >= 2 && f.subjects[0].id === 1 && /^Trade: you send/.test(f.subjects[0].about) && f.subjects.some((x) => x.about.includes(big.star)), "the game's subjects: the trade, and the star who came in", JSON.stringify(f.subjects).slice(0, 300));
const q1 = await ev(() => ({ head: document.querySelector(".sheet .st-qa.now").innerText, btns: [...document.querySelectorAll('.sheet [data-a="stpressans"]')].map((b) => ({ t: b.innerText, h: b.getBoundingClientRect().height })) }));
console.log("q1:", JSON.stringify(q1));
check(/Question 1 of 2/i.test(q1.head), "only the two usable questions are kept (a missing tone, a repeated or unknown subject, an unknown name are dropped)", q1.head.split("\n")[0]);
check(q1.btns.map((b) => b.t.split(":")[0]).join(",") === "Confident,Honest,Deflect" && q1.btns.every((b) => b.h >= 44), "three answers in fixed tones, as big buttons");
await page.screenshot({ path: SHOTS + "/stories-press-q.png" });
const before = await ev(() => JSON.stringify({ p: window.HG.G.players.map((p) => [p.id, p.tid, p.ovr, p.sal, p.ask]), o: window.HG.G.owner, f: window.HG.G.fin }));
await tap('.sheet [data-a="stpressans"][data-k="1"]');
check(await until(() => /Question 2 of 2/i.test((document.querySelector(".sheet .st-qa.now") || {}).innerText || "")), "one question at a time: the second comes after the first answer");
check(await ev(() => /You \(honest\):/.test(document.querySelector(".sheet").innerText)), "the first answer stays on screen above");
await tap('.sheet [data-a="stpressans"][data-k="0"]');
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="press:"]')), "after the last answer: 'Read tomorrow's story'");
await tap('.sheet [data-a="ai"][data-k^="press:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="press:"] .recap')), "tomorrow's story arrives");
const sf = stub.last().facts;
check(sf.qa.length === 2 && sf.qa[0].tone === "honest" && sf.qa[0].a === "Honestly, the plan is hard." && sf.qa[1].tone === "confident", "the story's facts carry the answers picked, word for word", JSON.stringify(sf.qa));
check(await ev(() => !!document.querySelector('.sheet [data-a="stkeep"][data-k^="press:"]')), "the story can be kept in the scrapbook");
const after = await ev(() => JSON.stringify({ p: window.HG.G.players.map((p) => [p.id, p.tid, p.ovr, p.sal, p.ask]), o: window.HG.G.owner, f: window.HG.G.fin }));
check(before === after, "nothing in the league changed");
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");
await home();
check(await until(() => !!document.querySelector('[data-a="stpress"]') && /Read tomorrow's story/.test(document.querySelector('[data-a="stpress"]').textContent)), "Home now offers to read the story again");

// ---------- the trade deadline ----------
await ev(() => { const H = window.HG; H.playDays(10); const dl = Math.floor(H.G.sched.length * .7); H.playDays(dl - H.G.day); });
await home();
check(await until(() => [...document.querySelectorAll("section")].some((s) => /Face the press/i.test(s.innerText) && /trade deadline has passed/.test(s.innerText))), "once the trade deadline passes, the press has questions");
await ev(() => window.HG.playDays(8)); await home(); await sleep(300);
check(!(await card()), "a week later the moment has passed");

// ---------- the end of your playoff run ----------
await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); });
await home();
const m = await ev(() => window.STORIES.stPressMoment());
check(m && (/^series-/.test(m.id) || m.id === "season") && await card(), "when your season ends (a series, or missing the playoffs), the press has questions", m && m.line);

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
