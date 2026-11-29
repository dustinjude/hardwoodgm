// C21 "Ask your assistant coach" in coach mode. The Claude function is stubbed. Checks: the box sits right under the
// pause message only while a started game is stopped; the facts (why it stopped, the clock, both teams' players with
// who is on the floor, fouls, energy, notes, last plays); the game's checks (a sub of a player who isn't on the floor,
// a fouled-out player coming in, a timeout when none are left) are left out with a note; Make these changes does what
// the Tactics chips, the Lineup swap and the Timeout button do; advice for an earlier minute is never shown once the
// clock moves; the phone layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let answer = null;
const ctl = await stubClaude(page, (c) => (c.kind === "timeout" ? { stop: "end_turn", data: answer(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(4); const G = HG.G; let k = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && k++ < 5) HG.playDays(1); HG.startCoach(false); });
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(400); return ok; };
const box = () => page.evaluate(() => { const b = document.querySelector('.sheet [data-aikey^="timeout:"]'); return b ? b.innerText : null; });
console.log("no box before the game starts:", (await box()) === null);
if ((await box()) !== null) fail("box shown before the start");
// play the first quarter and stop the way coach mode does at a quarter break
await page.evaluate(() => { const HG = window.HG, C = HG.UI.coach, g = C.game; C.started = true; while (g.slice < 12) g.step(); C.shown = g.ev.length; C.p[12] = 1; C.paused = true; C.msg = "End of the first quarter. Make any changes, then tap Resume."; HG.render(); });
const order = await page.evaluate(() => { const m = [...document.querySelectorAll(".sheet p.note b")].find((b) => /End of the first quarter/.test(b.innerText)), x = document.querySelector('.sheet [data-aikey^="timeout:"]'); return !!m && !!x && !!(m.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING) && !!(x.compareDocumentPosition(document.getElementById("cpanel")) & Node.DOCUMENT_POSITION_FOLLOWING); });
console.log("box right under the pause message, above the panel:", order);
if (!order) fail("box not under the pause message");
// one bench player has fouled out; the advice tries to bring him in, take out someone on the bench, and more
const setup = await page.evaluate(() => { const C = window.HG.UI.coach, us = C.game.T[C.side], on = us.on, bench = us.pl.filter((x) => !on.includes(x)); bench[2].L[13] = 6; return { on: on.map((x) => x.k), bench: bench.map((x) => x.k), fouledOut: bench[2].k, to: us.to }; });
// every suggested setting differs from what the coach is using now, so each one shows up as a change
const pick = (f) => ({ pace: f.us.c.pace === -1 ? 1 : -1, def: f.us.c.def === "pack" ? "press" : "pack" });
answer = (f) => ({ say: "Slow them down and get fresh legs in.", pace: pick(f).pace, off: "star", star: setup.on[0], def: pick(f).def, subs: [{ out: setup.on[1], in: setup.bench[0] }, { out: setup.bench[1], in: setup.bench[3] }, { out: setup.on[2], in: setup.fouledOut }], timeout: true });
if (!(await tap('.sheet [data-a="ai"][data-k^="timeout:"]'))) fail("no ask button");
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ why: f.why, clock: f.clock, us: { pts: f.us.pts, to: f.us.to, players: f.us.pl.length, onFloor: f.us.pl.filter((p) => p.on).length, p0: f.us.pl[0] }, them: f.them.pl.length, notes: f.notes.length, plays: f.plays.length, lastPlay: f.plays[f.plays.length - 1] }));
console.log("bytes sent:", JSON.stringify(ctl.last().body).length);
if (f.us.pl.filter((p) => p.on).length !== 5 || !f.plays.length || !f.notes.length || !/first quarter/.test(f.why) || typeof f.us.pl[0].en !== "number") fail("facts missing");
let t = await box(); console.log("shown:", t.replace(/\n+/g, " | "));
const want = pick(f);
for (const w of [want.pace === -1 ? "Slow it down" : "Push the pace", "Run plays for", want.def === "pack" ? "Pack the paint" : "Pressure the ball", "Bring in", "Call a timeout (6 left)", "isn't on the floor", "has fouled out", "Make these changes", "takes over subs"]) if (!t.includes(w)) fail("missing: " + w);
await page.evaluate(() => document.querySelector('.sheet [data-aikey^="timeout:"]').scrollIntoView({ block: "center" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-timeout.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));
// Make these changes
await tap('[data-a="adto"]');
const after = await page.evaluate((s) => { const C = window.HG.UI.coach, us = C.game.T[C.side], c = us.c; return { pace: c.pace, off: c.off, star: c.star, def: c.def, auto: c.auto, lock: us.lock && us.lock.map((x) => x.k), to: us.to, paused: C.paused, msg: C.msg }; }, setup);
console.log("after Make these changes:", JSON.stringify(after));
if (after.pace !== want.pace || after.off !== "star" || after.star !== setup.on[0] || after.def !== want.def || after.auto !== false || !after.lock.includes(setup.bench[0]) || after.lock.includes(setup.on[1]) || after.lock.includes(setup.fouledOut) || after.to !== setup.to - 1 || !after.paused || !/^Timeout/.test(after.msg)) fail("changes not made the way the coach buttons make them");
t = await box(); console.log("after:", t.replace(/\n+/g, " | ").slice(0, 300));
if (!/Done\. The changes start with the next minute/.test(t)) fail("no done line");
// no timeouts left: a suggested timeout is left out
await page.evaluate(() => { const C = window.HG.UI.coach; C.game.T[C.side].to = 0; C.msg = "Paused."; window.HG.render(); });
const chk = await page.evaluate(() => { const C = window.HG.UI.coach, AD = window.HG.AD; return AD.AD_toCheck(C, { say: "x", pace: null, off: null, star: null, def: null, subs: [], timeout: true }); });
console.log("timeout with none left:", JSON.stringify(chk.left), chk.to);
if (chk.to || !/none left/.test(chk.left.join())) fail("timeout with none left not left out");
// the clock moves: the old advice is gone, a fresh button at the next stop
const n0 = ctl.calls.length;
await page.evaluate(() => { const HG = window.HG, C = HG.UI.coach, g = C.game; C.paused = false; C.msg = ""; HG.render(); });
console.log("box hidden while the game runs:", (await box()) === null);
if ((await box()) !== null) fail("box shown while running");
await page.evaluate(() => { const HG = window.HG, C = HG.UI.coach, g = C.game; g.step(); g.step(); C.shown = g.ev.length; C.paused = true; C.msg = "Paused."; HG.render(); });
t = await box(); console.log("next stop:", t.replace(/\n+/g, " | ").slice(0, 120), "| no new call yet:", ctl.calls.length === n0);
if (!/Ask your assistant coach/.test(t) || /Slow them down/.test(t)) fail("old advice shown after the clock moved");
// a reply for an earlier minute can't be applied
const stale = await page.evaluate(() => { const HG = window.HG, k = Object.keys(HG.AI).find((x) => x.startsWith("timeout:")); HG.act("adto", { k }, null); return HG.UI.toast; });
console.log("stale advice:", stale);
if (!/earlier moment/.test(stale)) fail("stale advice was applied");
console.log("ERRORS", errors);
await browser.close();
