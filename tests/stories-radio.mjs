// Radio call of the finish (C16): in a game watched live, "Radio call of the finish" sends the plays of the stretch the
// game picks (the last five minutes when the margin is 10 or less, else the biggest run); the reply's lines are checked
// (inside the stretch, in order, one a play, 180 characters, nobody who is not in the game) and each appears in the
// feed only once the replay reaches its play, never in the box view before; a reply that lands late shows the lines
// already passed at once; after the final, "Read the whole call" opens the box score with the whole call; a replay
// without recorded plays gets no call.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
// The stand-in announcer: a line on every third play (ten at most: the game keeps 16 lines, and a long stretch would
// reach that before the last bad line is judged), plus lines the game must drop.
const SAYS = [];
const stub = await stubClaude(page, (c) => {
	if (c.kind !== "radio" && c.kind !== "radiofast") return null;
	const ps = c.facts.plays, base = [];
	ps.forEach((p, k) => { if (k % 3 === 0 && base.length < 10) { const say = `Call ${p.at}: what a moment at ${p.clock}.`; SAYS.push(say); base.push({ at: p.at, say }); } });
	const lines = [base[0], { at: base[0].at, say: "Same play twice." }, base[1], { at: ps[0].at, say: "Out of order: back to the first play." }, base[2], { at: base[2].at + 1, say: "Zebediah Thunderclap is in the building." }, base[3], { at: base[3].at + 1, say: "word ".repeat(80) }, ...base.slice(4), { at: ps[ps.length - 1].at + 50, say: "A play that does not exist." }];
	return { stop: "end_turn", data: { lines } };
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(5); });

// ---------- a game watched live ----------
const watch = async () => {
	await ev(() => { const H = window.HG; while (!(H.G.sched[H.G.day] || []).some((x) => x.includes(H.G.userTid))) H.playDays(1); H.watchNext(false); clearInterval(H.UI.live.timer); H.UI.live.timer = 0; });
	return ev(() => { const H = window.HG, L = H.UI.live, g = H.G.log[L.i]; return { i: L.i, n: L.ev.length, margin: Math.abs(g.us - g.them), st: window.STORIES.stRadioStretch(L.ev, g), first: L.ev.findIndex((e) => e.t >= 2580) }; });
};
let G1 = await watch();
console.log("game:", JSON.stringify(G1));
check(G1.n > 200 && G1.st && (G1.margin <= 10 ? G1.st.kind === "finish" && G1.st.from === Math.max(G1.first, G1.n - 60) && G1.st.to === G1.n - 1 : G1.st.kind === "run" && G1.st.to - G1.st.from < 40), "the game picks the stretch: the last five minutes of a close game, else the biggest run", G1.st && G1.st.kind);
check(await until(() => !!document.querySelector('.sheet [data-a="stradio"]')), "the live game offers 'Radio call of the finish'");
await ev(() => { window.HG.UI.live.pos = 3; window.HG.render(); });
await tap('.sheet [data-a="stradio"]');
// (asked early at the normal pace this is the usual writer; a blowout whose biggest run comes in the first minutes would
// already count as late and go to the faster one: either way the key says which)
const K1 = await ev((i) => window.STORIES.stRadioKey(i), G1.i);
check(K1 === `${G1.st.from - 3 < 37 ? "radiofast" : "radio"}:2016:${G1.i}`, "a tap well before the stretch at the normal pace asks the usual writer", K1);
check(await until((k) => window.HG.AI[k] && window.HG.AI[k].st === "done", 15000, K1), "the call arrives (one JSON reply)");
const f = stub.last().facts;
check(f.plays.length === G1.st.to - G1.st.from + 1 && f.plays[0].at === G1.st.from && f.plays.every((p) => /^(Q[1-4]|OT\d*) \d+:\d\d$/.test(p.clock) && p.text && /^[A-Z]+ \d+, [A-Z]+ \d+$/.test(p.score)), "facts: each play of the stretch with its number, clock, team, text and score", JSON.stringify(f.plays[0]));
check(!("us" in f) && !("final" in f) && /^(Q[1-4]|OT)/.test(f.start), "facts: the score before the stretch, no final score on its own", f.start);
const C = await ev(([i, k]) => window.STORIES.stRadioCheck(window.HG.AI[k].data, i), [G1.i, K1]);
console.log("kept lines:", C.lines.length, "dropped:", C.dropped);
check(C.dropped === 4 && C.lines.every((l, k) => k === 0 || l.at > C.lines[k - 1].at) && C.lines.every((l) => l.at >= G1.st.from && l.at <= G1.st.to), "the game keeps lines inside the stretch, in order, one a play, and drops the rest");
check(!C.lines.some((l) => /Thunderclap/.test(l.say)) && C.lines.every((l) => l.say.length <= 181), "a line naming someone not in the game is dropped; long lines are cut to 180 characters");
const cap = await ev(([i, from, to]) => { const lines = []; for (let at = from; at <= to && lines.length < 20; at++) lines.push({ at, say: "A good call." }); return { sent: lines.length, kept: window.STORIES.stRadioCheck({ lines }, i).lines.length }; }, [G1.i, G1.st.from, G1.st.to]);
check(cap.kept === Math.min(16, cap.sent), "at most 16 lines are kept", JSON.stringify(cap));

// ---------- never before its play ----------
const shown = () => ev(() => [...document.querySelectorAll("#lvfeed .st-radio")].map((x) => x.textContent));
await ev((p) => { const H = window.HG; H.UI.live.pos = p; H.render(); }, G1.st.from);
await sleep(100);
check((await shown()).length === 0 && !(await ev((s) => s.some((x) => document.body.innerText.includes(x)), SAYS)), "before the stretch no line shows anywhere");
await ev(() => { const H = window.HG; H.UI.live.box = true; H.render(); }); await sleep(100);
check(!(await ev((s) => s.some((x) => document.querySelector(".sheet").innerText.includes(x)), SAYS)), "...nor in the box view");
await ev(() => { const H = window.HG; H.UI.live.box = false; H.render(); }); await sleep(100);
let early = 0, ticks = 0, above = 0;
for (let k = 0; k < Math.min(30, G1.st.to - G1.st.from + 1); k++) {
	const r = await ev((lines) => { window.liveTick(); const L = window.HG.UI.live, feed = document.querySelector("#lvfeed"), at = L.pos - 1, mine = lines.filter((l) => l.at === at), kids = [...feed.children];
		const shownNow = [...feed.querySelectorAll(".st-radio")].map((x) => x.textContent);
		const tooEarly = lines.filter((l) => l.at > at).some((l) => shownNow.some((t) => t.includes(l.say.slice(0, 30))));
		return { tooEarly, mine: mine.length, ok: !mine.length || (kids[0].classList.contains("st-radio") && kids[1] && !kids[1].classList.contains("st-radio") && kids[1].textContent.includes(L.ev[at].txt)) }; }, C.lines);
	ticks++; if (r.tooEarly) early++; if (r.mine && r.ok) above++;
}
const due = C.lines.filter((l) => l.at < G1.st.from + ticks).length;
check(early === 0, "as the replay runs, no line ever shows before its play", `${ticks} plays`);
check(above === due && due >= 1, "each line appears right above its own play", `${above} of ${due}`);
await page.screenshot({ path: SHOTS + "/stories-radio-live.png" });
const before = (await shown()).length;
await ev(() => window.HG.render()); await sleep(100);
const after = await shown();
if (after.length !== before) console.log("redraw:", JSON.stringify(await ev(() => { const L = window.HG.UI.live, f = document.querySelector("#lvfeed"); return { pos: L.pos, kids: f.children.length, first: f.children[0].textContent.slice(0, 60), last: f.lastElementChild.textContent.slice(0, 60) }; })), JSON.stringify(after.map((x) => x.slice(0, 30))));
const want = await ev((lines) => { const L = window.HG.UI.live; return lines.filter((l) => l.at <= L.pos - 1 && l.at >= L.pos - 40).length; }, C.lines);
check(after.length === want && want >= before - 1, "a full redraw shows every line whose play is in the feed", `${before} before, ${after.length} after, ${want} due`);
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");

// ---------- the end: the whole call ----------
await ev(() => window.HG.act("liveskip", {}));
check(await until(() => !!document.querySelector('[data-a="stradiocall"]')), "after the final: 'Read the whole call'");
await tap('[data-a="stradiocall"]');
check(await until((n) => window.HG.UI.sheet.k === "box" && document.querySelectorAll(".st-radiocall .st-cmp").length === n, 15000, C.lines.length), "it opens the box score with every line and its play");
await page.screenshot({ path: SHOTS + "/stories-radio-box.png" });

// ---------- a reply that lands late ----------
const G2 = await watch();
await ev((p) => { const H = window.HG; H.UI.live.pos = p; H.render(); }, G2.st.from + 12);
await tap('.sheet [data-a="stradio"]');
check(await until((k) => window.HG.AI[k] && window.HG.AI[k].st === "done", 15000, `radiofast:2016:${G2.i}`), "a second game's call, asked after its stretch began, goes to the faster writer (radiofast) and arrives");
check(stub.last().kind === "radiofast", "...the request was for radiofast", stub.kinds().join(","));
const late = await ev((i) => { const C = window.STORIES.stRadioCheck(window.HG.AI[`radiofast:2016:${i}`].data, i); return C.lines.filter((l) => l.at <= window.HG.UI.live.pos - 1).length; }, G2.i);
check(await until((n) => document.querySelectorAll("#lvfeed .st-radio").length === n, 15000, late) && late >= 1, "lines for plays already passed appear at once", String(late));

// ---------- the box score of a watched game, and a game without recorded plays ----------
const G3 = await watch();
await ev((i) => { const H = window.HG; H.UI.sheet = { k: "box", i }; H.render(); }, G3.i);
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="radio:"]')), "the box score of the game just watched offers 'Hear the call of the finish'");
await tap('.sheet [data-a="ai"][data-k^="radio:"]');
check(await until(() => document.querySelectorAll(".sheet .st-radiocall .st-cmp").length >= 3), "...and shows the whole call at once");
check(await ev(() => !!document.querySelector('.sheet [data-a="stkeep"][data-k^="radio:"]')), "the call can be kept in the scrapbook");
await ev((i) => { const H = window.HG; H.UI.sheet = { k: "box", i }; H.render(); }, G1.i);
check(await until(() => window.HG.UI.sheet.k === "box" && !document.querySelector('.sheet [data-k^="radio:"]')), "an older game (its plays no longer kept) has no radio call");
await ev((i) => { window.HG.startLive(i); clearInterval(window.HG.UI.live.timer); }, G1.i);
check(await until(() => window.HG.UI.sheet.k === "live" && !document.querySelector('.sheet [data-a="stradio"]')), "a replay rebuilt from the box score alone gets no call");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
