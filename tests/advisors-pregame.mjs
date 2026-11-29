// C17 "Tonight": scouting report and a plan tested in practice games. The Claude function is stubbed. Checks: the coach's
// plan is played in practice games before the call and the result is sent with the facts; practice games change
// nothing (stats, results, day, strategy); the plan is checked (an injured or foreign featured player falls back to
// balanced); both practice results are shown; Make it my team strategy; Play tonight with this plan uses it for that
// game only and puts the strategy back; Coach tonight's game starts from it; the Play sheet has the same box; phone
// layout. Prints "ERRORS []" when everything held.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, openCard } from "./lib.mjs";
const SHOTS = process.env.SHOTS || "tests/shots";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const fail = (m) => { console.log("FAIL", m); errors.push(m); };
let plan = null;
const ctl = await stubClaude(page, (c) => (c.kind === "pregame" ? { stop: "end_turn", data: { headline: "Run them off the floor", report: "First paragraph about them.\n\nSecond paragraph about you.", keys: ["Push it.", "Feed the star.", "Pressure the ball."], plan: plan(c.facts), why: "Their guards are careless." } } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
await page.evaluate(() => { const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); HG.playDays(6); const G = HG.G; let k = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && k++ < 5) HG.playDays(1); HG.UI.tab = "home"; HG.UI.sheet = null; HG.render(); });
const tap = async (sel) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await sleep(300); return ok; };
const waitFor = async (fn, ms = 30000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await sleep(200); } return false; };
const snap = () => page.evaluate(() => { const G = window.HG.G; return JSON.stringify({ s: G.players.reduce((a, p) => a + p.s[0] + p.s[2], 0), log: G.log.length, day: G.day, st: G.teams[G.userTid].st || null, w: G.teams.map((t) => t.w).join() }); });
plan = (f) => ({ pace: 1, off: "star", star: f.us.rot[0].id, def: "press", rot: "tight" });

// The card on Home (opened as the player opens it when it shares the story and advice section with other cards).
if (!(await openCard(page, "tonight"))) fail("no Tonight card on Home");
console.log("Tonight card on Home:", await page.evaluate(() => { const s = document.querySelector('[data-hc="tonight"]'); return s ? s.innerText.replace(/\n+/g, " | ").slice(0, 160) : null; }));
const before = await snap();
const t0 = Date.now();
if (!(await tap('[data-a="adpg"]'))) fail("no scout button");
console.log("while practising:", await page.evaluate(() => (document.querySelector('[data-hc="tonight"]') || {}).innerText.includes("practice games")));
if (!(await waitFor(() => { const AD = window.HG.AD, k = AD.AD_pgKey(AD.AD_next()), S = AD.AD_PG[k], r = window.HG.AI[k]; return r && r.st === "done" && S && S.plan; }))) fail("the plan was never tested");
const secs = ((Date.now() - t0) / 1000).toFixed(1);
const f = ctl.last().facts;
console.log("facts:", JSON.stringify({ home: f.home, today: f.today, h2h: f.h2h, usRot: f.us.rot.length, usIds: f.us.rot.every((x) => x.id != null), themIds: f.them.rot.some((x) => x.id != null), rk: f.them.rk, coach: f.coach, test: f.test, mine: f.mine, oppPlan: f.oppPlan, last10: f.us.last10 }));
console.log("bytes sent:", JSON.stringify(ctl.last().body).length);
if (!f.test || f.test.n !== 500 || !f.us.rot.length || !f.us.rot.every((x) => x.id != null) || f.them.rot.some((x) => x.id != null) || !f.coach.offWhy) fail("facts missing (the coach's practice result must go with the call)");
const res = await page.evaluate(() => { const k = Object.keys(window.HG.AI).find((x) => x.startsWith("pregame:")), S = window.HG.AD.AD_PG[k]; return { coach: S.coach, plan: S.plan, st: S.st }; });
console.log("practice:", JSON.stringify(res), "whole tap to tested plan:", secs, "s");
const after = await snap();
console.log("practice games changed nothing:", before === after);
if (before !== after) fail("practice games changed the league: " + before + " vs " + after);
const card = await page.evaluate(() => document.querySelector('[data-hc="tonight"]').innerText);
console.log("card:", card.replace(/\n+/g, " | ").slice(0, 700));
if (!/Fast pace · Feature .+ · Pressure the ball · Tight rotation/.test(card) || !/In 500 practice games: this plan won \d+%/.test(card) || !/Play tonight with this plan/.test(card)) fail("plan, test or buttons missing");
if (/First paragraph/.test(card)) fail("report not folded");
await tap('[data-a="adpgfold"]');
if (!(await page.evaluate(() => /First paragraph/.test(document.querySelector('[data-hc="tonight"]').innerText) && /Keys to the game/.test(document.querySelector('[data-hc="tonight"]').innerText)))) fail("report does not open");
await page.evaluate(() => document.querySelector('[data-hc="tonight"]').scrollIntoView({ block: "start" })); await sleep(150);
await page.screenshot({ path: SHOTS + "/advisors-pregame.png" });
console.log("sideways scroll:", await page.evaluate(() => document.documentElement.scrollWidth > innerWidth));

// a featured player who is hurt or not ours: the game keeps the plan balanced
const chk = await page.evaluate(() => { const G = window.HG.G, AD = window.HG.AD, mine = G.players.find((p) => p.tid === G.userTid), other = G.players.find((p) => p.tid >= 0 && p.tid !== G.userTid); const a = AD.AD_pgPlan({ headline: "h", report: "r", keys: [], plan: { pace: 5, off: "star", star: other.id, def: "zone", rot: "tight" }, why: "" }); mine.inj = 3; const b = AD.AD_pgPlan({ headline: "h", report: "r", keys: [], plan: { pace: 0, off: "star", star: mine.id, def: "pack", rot: "deep" }, why: "" }); mine.inj = 0; const c = AD.AD_pgPlan({ nothing: 1 }); return { a: a.st, an: a.notes, b: b.st, bn: b.notes, c }; });
console.log("checked plans:", JSON.stringify(chk));
if (chk.a.off !== "bal" || chk.a.pace !== 0 || chk.a.def !== "norm" || chk.b.off !== "bal" || !/injured/.test(chk.bn[0]) || chk.c !== null) fail("plan check let something through");

// Make it my team strategy
await tap('[data-a="adpgkeep"]');
const kept = await page.evaluate(() => window.HG.G.teams[window.HG.G.userTid].st);
console.log("team strategy now:", JSON.stringify(kept));
if (!kept || kept.off !== "star" || kept.def !== "press" || kept.pace !== 1 || kept.rot !== "tight") fail("plan not kept as team strategy");
await page.evaluate(() => { window.HG.G.teams[window.HG.G.userTid].st = { pace: "auto", off: "auto", star: null, def: "auto", rot: "auto" }; window.HG.save(); window.HG.render(); });

// Play tonight with this plan: that game uses it, the strategy is put back
const d0 = await page.evaluate(() => window.HG.G.day);
await tap('[data-a="adpgplay"]'); await sleep(400);
const played = await page.evaluate(() => { const G = window.HG.G, g = G.log[G.log.length - 1]; return { day: G.day, pl: g && g.pl && g.pl[0], st: G.teams[G.userTid].st, saved: JSON.parse(localStorage.getItem("hardwoodgm1:" + G.id) || "null") }; });
console.log("played: day", d0, "->", played.day, "your plan in that game:", JSON.stringify(played.pl), "strategy after:", JSON.stringify(played.st));
if (played.day !== d0 + 1 || !played.pl || played.pl.off !== "star" || played.pl.def !== "press" || played.st.off !== "auto") fail("Play tonight did not use the plan for one game only");

// the next game: a new card; coach it with the plan
await page.evaluate(() => { const HG = window.HG, G = HG.G; let k = 0; while (!(G.sched[G.day] || []).some((x) => x.includes(G.userTid)) && k++ < 5) HG.playDays(1); HG.UI.tab = "home"; HG.UI.sheet = null; HG.render(); });
plan = (f) => ({ pace: -1, off: "in", star: null, def: "pack", rot: "deep" });
console.log("a fresh card for the next game:", await page.evaluate(() => !!document.querySelector('[data-a="adpg"]')));
await tap('[data-a="adpg"]');
if (!(await waitFor(() => { const AD = window.HG.AD, k = AD.AD_pgKey(AD.AD_next()), S = AD.AD_PG[k], r = window.HG.AI[k]; return r && r.st === "done" && S && S.plan; }))) fail("the second plan was never tested");
const ready2 = await page.evaluate(() => { const AD = window.HG.AD, k = AD.AD_pgKey(AD.AD_next()), S = window.HG.AD.AD_PG[k] || {}; return { k, st: (window.HG.AI[k] || {}).st, phase: S.phase, plan: !!S.plan, failed: !!S.failed, testing: !!S.testing, btn: !!document.querySelector('[data-a="adpgcoach"]'), day: window.HG.G.day }; });
if (!ready2.btn) console.log("second card not ready:", JSON.stringify(ready2));
await tap('[data-a="adpgcoach"]');
const co = await page.evaluate(() => { const C = window.HG.UI.coach, us = C && C.game.T[C.side]; return C ? { c: { pace: us.c.pace, off: us.c.off, def: us.c.def }, note: C.notes[0], st: window.HG.G.teams[window.HG.G.userTid].st, sheet: window.HG.UI.sheet && window.HG.UI.sheet.k } : null; });
console.log("coach mode from the plan:", JSON.stringify(co), "toast:", await page.evaluate(() => window.HG.UI.toast));
if (!co || co.c.pace !== -1 || co.c.off !== "in" || co.c.def !== "pack" || co.st.off !== "auto" || !/scouting report/.test(co.note)) fail("coached game did not start from the plan");
await page.evaluate(() => { const HG = window.HG; HG.UI.sheet = null; HG.UI.coach = null; HG.render(); });

// the Play sheet has the same box
await page.evaluate(() => { window.HG.UI.sheet = { k: "play" }; window.HG.render(); });
console.log("box on the Play sheet:", await page.evaluate(() => !!document.querySelector('.sheet [data-aikey^="pregame:"], .sheet [data-a="adpg"]')));
if (!(await page.evaluate(() => !!document.querySelector('.sheet [data-aikey^="pregame:"], .sheet [data-a="adpg"]')))) fail("no box on the Play sheet");
await sleep(700); await page.evaluate(() => { const b = document.querySelector('.sheet [data-aikey^="pregame:"], .sheet [data-a="adpg"]'); if (b) b.scrollIntoView({ block: "end" }); }); await sleep(300);
await page.screenshot({ path: SHOTS + "/advisors-pregame-play.png" });
console.log("calls:", ctl.kinds().join(","));
console.log("ERRORS", errors);
await browser.close();
