// Franchise story by era (C18): the game cuts a franchise's seasons into eras (runs of making or missing the playoffs,
// short runs joined, at most six, none over ten seasons, split where you took over), plus a first chapter for the real
// years before the league; each chapter is its own call, asked one after the other, with the game's heading (seasons,
// record, titles from t.hist); chapters are kept as they finish (KEEP "franchise"), a failed chapter stops the run until
// its Try again, the kept story is read back after a reload, and "Add the latest chapter" writes only the new seasons.
// (Since Stage 32 the franchise story is on Team > History, which these checks open: UI.rpage = "history".)
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, [], { ignore: /Failed to load resource|fonts|status of 503/ }), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 30000, arg) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, arg); if (v || Date.now() - t0 > ms) return v; await sleep(150); } };
let failOn = -1;
const stub = await stubClaude(page, (c) => {
	if (c.kind !== "franchise") return null;
	if (c.n === failOn) return { status: 503, body: { error: "Not set up", code: "setup" } };
	return { stream: `${c.facts.before ? "The years before" : "An era of " + c.facts.seasons.length}\nThe ${c.facts.team} went through ${c.facts.from} to ${c.facts.to}.\nIt was a time to remember.` };
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
check(await until(() => !!window.HG.HIST, 20000), "the real stats (hist.json) loaded");
// A fresh browser profile's first open of the keep store's database can take over 2 s on a busy machine; the store then
// carries on from memory and opens it on a later try. Reloading once here just gets it open sooner.
if (!(await until(() => window.HG.KEEP.opening ? window.HG.KEEP.opening.then(() => true) : (window.HG.KEEP.open(), false), 5000)) || !(await ev(() => !!window.HG.KEEP.db))) { await page.reload({ waitUntil: "networkidle2" }); await sleep(600); await ev(() => window.HG.KEEP.open()); }
check(await until(() => !!window.HG.KEEP.db, 20000), "the keep store is open on IndexedDB");

// ---------- the eras, worked out by the game ----------
const eras = await ev(() => {
	const E = window.STORIES.stEras, rows = (codes, y0 = 2000) => codes.map((c, i) => [y0 + i, 41, 41, c]);
	return {
		simple: E(rows([0, 0, 0, 1, 2, 5, 3, 0, 0, 0])),
		blip: E(rows([0, 0, 0, 1, 0, 0, 0])),
		long: E(rows(Array(30).fill(0))),
		many: E(rows([0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0])),
		split: E(rows([1, 1, 1, 1, 1, 1]), 2003),
	};
});
const cover = (es, a, b) => es[0].from === a && es[es.length - 1].to === b && es.every((e, i) => i === 0 || e.from === es[i - 1].to + 1);
console.log("eras:", JSON.stringify(eras));
check(eras.simple.length === 3 && eras.simple[1].from === 2003 && eras.simple[1].to === 2006 && cover(eras.simple, 2000, 2009), "lean years, a playoff run, lean years: three eras");
check(eras.blip.length === 1 && cover(eras.blip, 2000, 2006), "a one-season blip joins the era around it");
check(eras.long.length === 3 && eras.long.every((e) => e.to - e.from + 1 <= 10) && cover(eras.long, 2000, 2029), "no era longer than ten seasons");
check(eras.many.length <= 6 && cover(eras.many, 2000, 2017), "at most six eras", String(eras.many.length));
check(eras.split.length === 2 && eras.split[1].from === 2003, "a new era where you took over");

// ---------- a league with four seasons ----------
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); for (let i = 0; i < 4; i++) { H.autoSeason(); H.G.fired = false; } H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.UI.sheet = null; H.render(); });
const plan = await ev(() => { const H = window.HG, t = H.G.teams[H.G.userTid]; return { plan: window.STORIES.stFrPlan(t, null), hist: t.hist.map((x) => x[0]) }; });
console.log("plan:", JSON.stringify(plan));
const bs = plan.plan.filter((c) => c.before);
check(bs.length === 3 && plan.plan.slice(0, 3).every((c) => c.before) && cover(bs, 1990, 2015) && bs.every((c) => c.to - c.from + 1 <= 10), "the real years before the league come first, in chapters of at most ten seasons (1989–90 to 2014–15 in three)");
check(cover(plan.plan.filter((c) => !c.before), Math.min(...plan.hist), Math.max(...plan.hist)), "the other chapters cover every season played, in order");
check(await until(() => /Franchise story/i.test(document.body.innerText) && !!document.querySelector('[data-a="stfr"]')), "Team > History (where the franchise's past now is) offers 'Tell the franchise story'");

// ---------- writing it, one chapter at a time; a failed chapter waits for Try again ----------
failOn = 2;
await tap('[data-a="stfr"]');
check(await until(() => !!document.querySelector('[data-aikey^="franchise:"] [data-a="ai"]')), "a chapter that fails stops the run and offers to try it again");
const mid = await ev(async () => { const v = await window.HG.KEEP.get("franchise", "BOS"); return { kept: v ? v.chapters.length : 0, txt: document.querySelector(".st-fr").innerText }; });
check(mid.kept === 1 && /1 of \d+ done/.test(mid.txt), "the first chapter is kept already", JSON.stringify(mid.kept));
failOn = -1;
await tap('[data-aikey^="franchise:"] [data-a="ai"]');
check(await until(async () => { const v = await window.HG.KEEP.get("franchise", "BOS"); return v && v.chapters.length === document.querySelectorAll(".st-chapw, .st-chap").length && !window.STORIES.stFrBusy(); }, 45000), "after Try again the run goes on to the last chapter");
const kept = await ev(async () => window.HG.KEEP.get("franchise", "BOS"));
const fc = stub.calls.filter((c) => c.kind === "franchise");
console.log("calls:", fc.length, "kept:", kept.chapters.length, JSON.stringify(fc.map((c) => [c.facts.from, c.facts.to, c.facts.n])));
check(kept.chapters.length === plan.plan.length && kept.upto === Math.max(...plan.hist), "every chapter is kept, up to the last season", `${kept.chapters.length} of ${plan.plan.length}`);
check(fc.length === plan.plan.length + 1, "one call a chapter (plus the one that failed)");
const b = fc[0].facts, e1 = fc.find((c) => !c.facts.before && c.n > 2).facts;
check(b.before && b.seasons.length === bs[0].to - bs[0].from + 1 && b.seasons[0].name === "Boston Celtics" && b.seasons.every((y) => y.players.length >= 1) && !("w" in b.seasons[0]), "before the league: real names and real leading scorers, no records");
check(e1.seasons.every((y) => /^\d+$/.test(String(y.w)) && y.res) && e1.stars.length >= 3 && Array.isArray(e1.earlier) && e1.earlier.length >= 1 && /before this league/.test(e1.earlier[0]) && e1.yours, "an era: seasons with records, its best players and the earlier chapters' headings", JSON.stringify(e1).slice(0, 400));
const rec = await ev((S) => { const t = window.HG.G.teams[window.HG.G.userTid]; return t.hist.filter((x) => x[0] >= S.f && x[0] <= S.t).map((x) => x[1] + "-" + x[2]).join(","); }, { f: +fc[fc.length - 1].body.facts.from.slice(0, 4) + 1, t: +fc[fc.length - 1].body.facts.to.slice(0, 4) + 1 });
check(fc[fc.length - 1].facts.seasons.map((y) => y.w + "-" + y.l).join(",") === rec, "the records sent are the game's own (t.hist)", rec);
check(fc.every((c) => JSON.stringify(c.body).length < 15000), "every chapter fits the function's size limit");
check(fc.filter((c) => c.status !== 503).map((c) => c.facts.n).join() === plan.plan.map((c, i) => i + 1).join() || fc.map((c) => c.facts.n).filter((n, i, a) => a.indexOf(n) === i).join() === plan.plan.map((c, i) => i + 1).join(), "chapters are numbered 1, 2, 3… in order", fc.map((c) => c.facts.n).join());
await page.screenshot({ path: SHOTS + "/stories-franchise-writing.png" });

// ---------- read back after a reload ----------
const n0 = stub.calls.length;
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
await ev(() => { const H = window.HG; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.UI.sheet = null; H.render(); });
const back = await until(() => document.querySelectorAll(".st-chap").length >= 2);
if (!back) console.log("after reload:", await ev(async () => { const H = window.HG, t = H.G.teams[H.G.userTid]; return JSON.stringify({ id: H.G.id, db: !!H.KEEP.db, kept: await H.KEEP.get("franchise", "BOS"), all: (await H.KEEP.list("season")).length, fr: t.fr, hist: t.hist.length }); }));
check(back, "after a reload the kept chapters show, folded");
const heads = await ev(() => [...document.querySelectorAll(".st-chap summary .sub")].map((x) => x.textContent));
check(/before this league/.test(heads[0]) && heads.slice(1).every((h) => /\d+–\d+ · /.test(h)), "each chapter carries the game's heading (seasons, record, playoff trips, titles)", heads.join(" | "));
check(stub.calls.length === n0 && /A new chapter can be added once 5 more seasons/.test(await ev(() => document.querySelector(".st-fr").innerText)), "no new call, and it says when a new chapter can be added");
await ev(() => { const d = document.querySelector(".st-chap"); d.open = true; d.scrollIntoView(); }); await sleep(200);
await page.screenshot({ path: SHOTS + "/stories-franchise.png" });
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");

// ---------- a run stopped part way (a reload) is finished later ----------
await ev(async () => { const H = window.HG, v = await H.KEEP.get("franchise", "BOS"); window.__full = v; await H.KEEP.put("franchise", "BOS", { ...v, chapters: v.chapters.slice(0, 1), upto: null }); window.STORIES.ST.cache.clear(); H.render(); });
check(await until(() => /Finish the story/.test((document.querySelector(".st-fr") || {}).innerText || "")), "a story that stopped part way offers 'Finish the story'");
const n1 = stub.calls.length;
await tap('[data-a="stfr"]');
check(await until(async (n) => { const v = await window.HG.KEEP.get("franchise", "BOS"); return v.chapters.length === n && !window.STORIES.stFrBusy(); }, 30000, plan.plan.length), "...which writes only the missing chapters");
const fin = stub.calls.slice(n1);
check(!fin[fin.length - 1].facts.before && fin.filter((c) => c.facts.before).length === bs.length - 1 && !fin.some((c) => c.facts.before && c.facts.from === "1989–90"), "the real years already kept are not written twice", fin.map((c) => c.facts.from).join());

// ---------- add the latest chapter ----------
await ev(async () => { window.STORIES.ST_FR.fresh = 1; const H = window.HG, v = await H.KEEP.get("franchise", "BOS"), last = v.chapters[v.chapters.length - 1]; v.chapters = v.chapters.slice(0, -1); v.upto = v.goal = last.from - 1; await H.KEEP.put("franchise", "BOS", v); window.STORIES.ST.cache.clear(); H.render(); });
check(await until(() => !!document.querySelector('[data-a="stfr"]') && /Add the latest chapter/.test(document.querySelector(".st-fr").innerText)), "once more seasons are played: 'Add the latest chapter'");
const before = await ev(async () => (await window.HG.KEEP.get("franchise", "BOS")).chapters.length);
await tap('[data-a="stfr"]');
check(await until(async (n) => { const v = await window.HG.KEEP.get("franchise", "BOS"); return v.chapters.length === n + 1 && !window.STORIES.stFrBusy(); }, 30000, before), "it writes only the seasons since");
const added = stub.calls[stub.calls.length - 1].facts;
check(!added.before && added.earlier.length === before, "the new chapter knows every earlier chapter's heading", String(added.earlier.length));

// ---------- another team ----------
await ev(() => { const H = window.HG; H.UI.viewTid = H.G.teams.find((t) => t.tid !== H.G.userTid).tid; H.render(); });
check(await until(() => !!document.querySelector('[data-a="stfr"]') && /Franchise story/i.test(document.body.innerText)), "another team's History page has its own story");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
