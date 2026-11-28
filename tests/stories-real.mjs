// What really happened (C13): a finished season of a real-player league next to the real season. The feature shows
// only when the real-results table (window.REAL_SEASONS, written by another area; stubbed here) has that season; every
// real player's league line is kept when the season ends (KEEP "realline"), so players who retire are still there; the
// game picks the items and prints both lines; Claude's JSON reply is checked (items it sent only, the first note for
// each, 240 characters, a sentence naming someone the game did not send is dropped); Keep stores the checked piece.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, a, ms = 15000) => { if (typeof a === "number" && ms === 15000 && a > 1000) { ms = a; a = undefined; } const t0 = Date.now(); for (;;) { const v = await ev(fn, a); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
// A stand-in for the real-results table (the real file belongs to another area).
await page.evaluateOnNewDocument(() => { window.REAL_SEASONS = { 2016: { champ: "Cleveland Cavaliers", runnerUp: "Golden State Warriors", result: "4-3", mvp: "Stephen Curry", finalsMvp: "LeBron James" } }; });
let reply = null;
const stub = await stubClaude(page, (c) => (c.kind === "realseason" ? { stop: "end_turn", data: reply(c.facts) } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
check(await until(() => !!window.HG.HIST, 20000), "the real stats (hist.json) loaded");

await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(999); H.playPlayoffs("all"); H.simDraft(false); H.UI.tab = "league"; H.UI.league = "history"; H.UI.sheet = null; H.render(); });
await sleep(300);
const line = await ev(async () => { const v = await window.HG.KEEP.get("realline", 2016), snap = await window.HG.KEEP.get("season", 2016); return { n: v ? v.rows.length : 0, retiree: snap.retired.find((r) => r.gp > 0 && v.rows.some((x) => x[0] === r.n)) }; });
check(line.n >= 300, "every real player's league line is kept when the season ends", String(line.n));
check(!!line.retiree, "...including players who retired that summer", line.retiree && line.retiree.n);

// ---------- the season sheet ----------
await ev(() => { const H = window.HG; H.UI.sheet = { k: "season", s: 2016 }; H.render(); });
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k="realseason:2016"]')), "the season sheet offers 'Compare with real life'");
const X = await ev(() => window.STORIES.stRealItems(2016));
console.log("items:", JSON.stringify(X.items.map((i) => [i.kind, i.n, i.real, i.here])).slice(0, 1500));
const kinds = X.items.map((i) => i.kind);
check(X.items.length >= 6 && X.items.length <= 8 && kinds[0] === "season" && kinds.includes("league") && kinds.filter((k) => k === "scorer").length === 2 && kinds.filter((k) => k === "pick").length === 2 && kinds.filter((k) => k === "moved").length <= 1 && kinds.filter((k) => k === "gap").length <= 1, "the game picks the season, league scoring, the real top scorers, a star elsewhere, the biggest gap and the top picks", kinds.join(","));
check(/^Cleveland Cavaliers beat Golden State Warriors 4-3\. MVP Stephen Curry, Finals MVP LeBron James\.$/.test(X.items[0].real) && / beat .* 4-\d\. MVP /.test(X.items[0].here), "the season item: the table's real results next to this league's");
const top = await ev(() => { const H = window.HG, D = H.DATA.s2016, best = []; H.DATA.players.forEach((b, i) => { const x = H.HIST[i] && H.HIST[i].find((y) => y[0] === 2016); if (x && x[3] >= 41) best.push([b[0], x[5] / x[3]]); }); return best.sort((a, b) => b[1] - a[1])[0][0]; });
check(X.items.find((i) => i.kind === "scorer").n === top, "the first scorer is the real scoring leader", top);
const mv = X.items.find((i) => i.kind === "moved");
check(!mv || / for the (.+)$/.exec(mv.real)[1] !== / for the (.+)$/.exec(mv.here)[1], "a 'played elsewhere' item has two different teams", mv ? mv.real + " | " + mv.here : "none this season");
check(X.items.filter((i) => i.kind === "pick").every((i) => /^drafted (1st|2nd) in the 2016 draft$/.test(i.real) && /^drafted \d+(st|nd|rd|th) by [A-Z]+$|^not drafted here$/.test(i.here)), "the real top picks against where they went here");
check(X.items.every((i) => i.kind === "season" || i.kind === "league" || i.kind === "pick" || /games for the /.test(i.real)), "real lines name the real team of that season (data.json), not a code");
const shown = await ev(() => document.querySelectorAll(".sheet .st-cmp").length);
check(shown === X.items.length, "the game's lines show before Claude is asked", String(shown));

// ---------- Claude's reply, checked ----------
reply = (f) => ({ headline: "A league of its own", intro: "This league went its own way.", items: [
	{ k: "i1", text: "The title went somewhere else entirely." },
	{ k: "i2", text: "League scoring held close to the real thing." },
	{ k: "i2", text: "A second note for the same item." },
	{ k: "i3", text: "Zachary Moonbeam would never have allowed this." },
	{ k: "i4", text: "x ".repeat(200) },
	{ k: "i99", text: "An item the game never sent." }] });
await tap('.sheet [data-a="ai"][data-k="realseason:2016"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey="realseason:2016"] .recap')), "the comparison arrives");
const f = stub.last().facts;
check(f.year === 2016 && f.results.champ === "Cleveland Cavaliers" && f.items.length === X.items.length && f.items.every((it, i) => it.real === X.items[i].real && it.here === X.items[i].here), "facts: the real results and exactly the game's items");
const drawn = await ev(() => { const b = document.querySelector('.sheet [data-aikey="realseason:2016"] .recap'); return { head: b.querySelector("b").textContent, items: [...b.querySelectorAll(".st-cmp")].map((d) => (d.querySelector("p") || {}).textContent || ""), note: b.parentElement.innerText }; });
console.log("drawn:", JSON.stringify(drawn).slice(0, 600));
check(drawn.head === "A league of its own" && drawn.items.length === X.items.length, "headline, then every item the game picked");
check(drawn.items[0] === "The title went somewhere else entirely." && drawn.items[1] === "League scoring held close to the real thing.", "the first note for an item is kept, a second one ignored");
check(drawn.items[2] === "" && /1 line left out: it named someone the game did not send/.test(drawn.note), "a note naming someone the game did not send is dropped, and the screen says so");
check(drawn.items[3].length <= 241 && /…$/.test(drawn.items[3]), "a long note is cut to 240 characters");
check(!/never sent/.test(drawn.note), "a note for an item the game never sent is ignored");
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");
await ev(() => document.querySelector('.sheet [data-aikey="realseason:2016"]').scrollIntoView()); await sleep(300);
await page.screenshot({ path: SHOTS + "/stories-real.png" });

// ---------- Keep ----------
await tap('.sheet [data-a="stkeep"][data-k="realseason:2016"]'); await sleep(400);
const piece = await ev(async () => window.HG.KEEP.get("scrap", "realseason:2016"));
check(piece && piece.data && piece.data.X.items.length === X.items.length && piece.data.C.notes.i1 && piece.title === "A league of its own", "Keep stores the checked comparison");
await ev(() => { const H = window.HG; H.UI.sheet = { k: "stscrap", key: "realseason:2016", id: "realseason:2016" }; H.render(); });
check(await until((n) => document.querySelectorAll(".sheet .st-cmp").length === n, X.items.length), "the scrapbook draws it again with the game's lines");

// ---------- hidden when the table has no row, or in a made-up league ----------
await ev(() => { window.__keep = window.REAL_SEASONS; window.REAL_SEASONS = {}; const H = window.HG; H.UI.sheet = { k: "season", s: 2016 }; H.render(); });
check(await ev(() => !document.querySelector('.sheet [data-k^="realseason:"]') && !/What really happened/i.test(document.querySelector(".sheet").innerText)), "no row in the real-results table: the feature is hidden");
await ev(() => { window.REAL_SEASONS = window.__keep; });
// a season played before lines were kept: players still in the league only, and the screen says so
const old = await ev(async () => { await window.HG.KEEP.del("realline", 2016); window.STORIES.ST.cache.clear(); window.STORIES.stRealItems(2016); await new Promise((r) => setTimeout(r, 300)); const X = window.STORIES.stRealItems(2016); return X && { kept: X.kept, n: X.items.length }; });
check(old && old.kept === false && old.n >= 5, "without kept lines it falls back to the players still in the league", JSON.stringify(old));
await ev(() => { const H = window.HG; H.UI.sheet = { k: "season", s: 2016 }; H.render(); });
check(await until(() => /Players who have retired since are left out/.test(document.querySelector(".sheet").innerText)), "...and says that retired players are left out");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
