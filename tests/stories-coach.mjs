// Film room for a coached game (C26): the calls made in coach mode are logged from the coach sheet's redraws (tactics,
// lineups, timeouts, each with its minute); the box score of that game offers "Check my calls in practice games", which
// replays the game from tip-off 200 times with those calls and 200 with the coach's (makeGame with coach on, never
// finished: the league does not change), shows the game's number with its uncertainty, and sends it to Claude as a fact
// (a new breakdown key once the replays are in); other games and other visits get no replays.
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const stub = await stubClaude(page, (c) => (c.kind === "film" ? { stop: "end_turn", data: { verdict: "Your calls were part of it.", reasons: ["Threes went in.", "The press forced turnovers.", "The rest held up."], next: { pace: "keep", off: "keep", def: "keep" }, note: "Practice games say what calls tend to do." } } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);

// ---------- a coached game with three calls ----------
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(3); while (!(H.G.sched[H.G.day] || []).some((x) => x.includes(H.G.userTid))) H.playDays(1); H.UI.sheet = null; H.startCoach(false); });
check(await until(() => !!document.querySelector('.sheet [data-a="cset"][data-k="off"][data-v="three"]')), "coach mode is open");
// (calls that differ from the coach's own plan, which picks its offense and defense by the matchup)
const [OFF, DEF] = await ev(() => { const C = window.HG.UI.coach, c = C.game.T[C.side].c; return [c.off === "three" ? "in" : "three", c.def === "press" ? "pack" : "press"]; });
await tap(`.sheet [data-a="cset"][data-k="off"][data-v="${OFF}"]`);   // before tip-off
await ev(() => { const C = window.HG.UI.coach; C.started = true; while (C.game.slice < 12) C.game.step(); C.shown = C.game.ev.length; window.HG.render(); });
await tap(`.sheet [data-a="cset"][data-k="def"][data-v="${DEF}"]`);   // after the first quarter
await tap('.sheet [data-a="cto"]');                                  // a timeout
const log = await ev(() => { const X = window.STORIES.STCO; return X && { bad: !!X.bad, start: X.start.c.off, log: X.log.map((l) => ({ slice: l.slice, off: l.c.off, def: l.c.def, to: l.to })) }; });
console.log("log:", JSON.stringify(log));
check(log && !log.bad && log.log.length === 3, "the calls are logged from the coach sheet's redraws", JSON.stringify(log));
check(log.log[0].slice === 0 && log.log[0].off === OFF && log.log[1].slice === 12 && log.log[1].def === DEF && log.log[2].slice === 12 && log.log[2].to === log.log[1].to - 1, `...each with its minute: ${OFF} before tip-off, ${DEF} and a timeout after the first quarter`);
await ev(() => window.HG.coachSim()); await sleep(300);
const fin = await ev(() => { const H = window.HG, C = H.UI.coach, X = window.STORIES.STCO; return { final: C && C.final, i: X.i, n: H.G.log.length }; });
check(fin.final != null && fin.i === fin.final, "the finished game is tied to its place in the game log", JSON.stringify(fin));

// ---------- the box score: replays ----------
const before = await ev(() => { const G = window.HG.G; return JSON.stringify([G.players.map((p) => p.s.slice(0, 4).join()).join("|"), G.log.length, G.teams.map((t) => t.w + "-" + t.l).join(), Object.keys(G.sc).length]); });
await ev((i) => { const H = window.HG; H.UI.sheet = { k: "box", i }; H.render(); }, fin.i);
check(await until(() => !!document.querySelector('.sheet [data-a="stcoach"]')), "the coached game's box score offers 'Check my calls in practice games'");
const keyBefore = await ev(() => document.querySelector('.sheet [data-a="ai"][data-k^="film:"]').dataset.k);
await tap('.sheet [data-a="stcoach"]');
check(await until(() => /Replaying the game: \d+ of 400 practice games/.test(document.querySelector(".sheet").innerText) || !!window.STORIES.stCoachRes(window.STORIES.STCO.i), 5000), "a progress line while the practice games run");
check(await until(() => /better than|worse than|level with/.test(document.querySelector(".sheet").innerText), 30000), "the game's number appears");
const R = await ev(() => { const S = window.STORIES, X = S.STCO, R = S.stCoachRes(X.i), peek = {}; S.stCoachGame(X, true, (us) => { peek.mine = [us.c.off, us.c.def, us.to]; }); S.stCoachGame(X, false, (us) => { peek.coach = [us.c.off, us.c.def, us.to]; }); return { mine: R.mine.length, coach: R.coach.length, d: R.d, se: R.se, words: S.stCoachWords(R), peek }; });
console.log("replays:", JSON.stringify(R));
check(R.mine === 200 && R.coach === 200 && R.se > 0 && R.se < 3, "200 practice games each way, with the uncertainty of the difference", JSON.stringify({ d: R.d, se: R.se }));
check(R.peek.mine[0] === OFF && R.peek.mine[1] === DEF && R.peek.mine[2] === R.peek.coach[2] - 1 && R.peek.coach[1] !== DEF && R.peek.coach[0] !== OFF, "a replay with your calls plays them and the timeout; the coach's plays his own plan", JSON.stringify(R.peek));
check(/^Your 3 calls: (\d+(\.\d)? points a game (better|worse) than|level with) the coach's own calls over 400 practice games \(200 each way; give or take [\d.]+/.test(R.words), "the line in plain words", R.words);
const after = await ev(() => { const G = window.HG.G; return JSON.stringify([G.players.map((p) => p.s.slice(0, 4).join()).join("|"), G.log.length, G.teams.map((t) => t.w + "-" + t.l).join(), Object.keys(G.sc).length]); });
check(after === before, "the practice games change nothing in the league");
const keyAfter = await ev(() => document.querySelector('.sheet [data-a="ai"][data-k^="film:"]').dataset.k);
check(keyBefore.endsWith(`:${fin.i}`) && keyAfter === keyBefore + ":p", "a new breakdown is offered once the replays are in", `${keyBefore} -> ${keyAfter}`);
await tap(`.sheet [data-a="ai"][data-k="${keyAfter}"]`);
check(await until(() => !!document.querySelector('.sheet [data-aikey^="film:"] .recap')), "Claude's breakdown arrives");
const f = stub.last().facts;
check(stub.last().kind === "film" && f.practice === R.words, "Claude is given the game's number as it is shown", f.practice);
check(!(await ev(() => document.documentElement.scrollWidth > innerWidth + 1)), "no sideways scroll at 390 px");
await ev(() => { const s = [...document.querySelectorAll(".sheet h2")].find((h) => /Film room/i.test(h.textContent)); if (s) s.scrollIntoView(); }); await sleep(300);
await page.screenshot({ path: (process.env.SHOTS || "tests/shots") + "/stories-coach-film.png" });

// ---------- other games, another visit ----------
const other = await ev((i) => { const H = window.HG, j = H.G.log.map((g, k) => (g.b && k !== i ? k : -1)).filter((k) => k >= 0).pop(); if (j == null) return null; H.UI.sheet = { k: "box", i: j }; H.render(); return !document.querySelector('.sheet [data-a="stcoach"]'); }, fin.i);
check(other !== false, "a game that was not coached gets no replays");
await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
check(await ev((i) => { const H = window.HG; H.UI.sheet = { k: "box", i }; H.render(); return !document.querySelector('.sheet [data-a="stcoach"]') && !!document.querySelector('.sheet [data-a="ai"][data-k^="film:"]'); }, fin.i), "after a reload the calls are gone: the plain film room only");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
