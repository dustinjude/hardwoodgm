// The award race column (C9): League > Awards gains the Sixth Man and Most Improved ladders; from week 3 a column every
// two weeks, keyed to the two-week period, sending the game's five ladders and the last column's top three; and the
// ladders' leaders just before the season ends are the real winners (two seasons, two leagues).
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Tap an element once it is there (the machine may be busy: other test runs share it).
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const COL = "The races at a glance\nMVP\nThe leader leads.\nDefensive Player of the Year\nA paragraph.\nRookie of the Year\nA paragraph.\nSixth Man\nA paragraph.\nMost Improved\nA paragraph.";
const stub = await stubClaude(page, (c) => (c.kind === "awardrace" ? { stream: COL } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const awards = () => ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "awards"; H.UI.sheet = null; H.render(); });

// ---------- before week 3 ----------
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "BOS")); H.playDays(10); });
await awards();
const early = await ev(() => ({ six: /Sixth Man race/i.test(document.body.innerText), mip: /Most Improved race/i.test(document.body.innerText), btn: !!document.querySelector('[data-k^="awardrace:"]'), wait: /starts in week 3/.test(document.body.innerText) }));
check(early.six && early.mip, "the Awards tab shows the Sixth Man and Most Improved races");
check(!early.btn && early.wait, "no column before week 3, and it says when it starts");

// ---------- week 5: a column ----------
await ev(() => window.HG.playDays(20)); await awards();
check(await until(() => !!document.querySelector('[data-a="ai"][data-k^="awardrace:2016:2"]')), "from week 3 the column is offered, keyed to the two-week period");
await tap('[data-a="ai"][data-k^="awardrace:"]');
check(await until(() => !!document.querySelector('[data-aikey^="awardrace:"] details')), "the column arrives, its sections folded after the first");
const f1 = stub.last().facts;
const lad = await ev(() => { const L = window.STORIES.stLadders(5); return Object.fromEntries(Object.entries(L).map(([a, ps]) => [a, ps.map((p) => p.n)])); });
console.log("facts:", JSON.stringify(f1).slice(0, 500));
check(f1.awards.map((a) => a.a).join("|") === "MVP|Defensive Player of the Year|Rookie of the Year|Sixth Man|Most Improved" && f1.awards.slice(0, 4).every((a) => a.rows.length === 5) && f1.awards[4].rows.length === 0, "facts: the five ladders in order, five deep (Most Improved empty in a league's first season)");
check(await ev(() => /starts in your second season/.test(document.body.innerText)), "the Most Improved race says why it is empty in a first season");
check(f1.awards.every((a) => a.rows.map((r) => r.n).join("|") === lad[a.a].join("|")), "facts: the ladders are the game's, in its order");
check(f1.prev === null && f1.awards[3].rows.every((r) => /off the bench/.test(r.line)), "facts: no earlier column yet; bench lines");
const shownMvp = await ev(() => [...document.querySelectorAll("section")].find((s) => /^MVP race/i.test(s.innerText.trim())).querySelectorAll(".list > div b")[0].textContent);
check(shownMvp === f1.awards[0].rows[0].n, "the column's MVP leader is the one the built-in MVP race shows", shownMvp);
await ev(() => document.querySelector('[data-aikey^="awardrace:"]').scrollIntoView()); await sleep(150);
await page.screenshot({ path: SHOTS + "/stories-awards.png" });
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");

// ---------- two weeks later: who moved ----------
await ev(() => window.HG.playDays(14)); await awards();
check(await until(() => !!document.querySelector('[data-a="ai"][data-k^="awardrace:2016:3"]')), "two weeks later there is a new column");
await tap('[data-a="ai"][data-k^="awardrace:"]');
await until(() => !!document.querySelector('[data-aikey="awardrace:2016:3"] details'));
const f2 = stub.last().facts;
check(f2.prev && /week 5/.test(f2.prev.when) && f2.prev.top.length === 5 && f2.prev.top[0].top.join("|") === f1.awards[0].rows.slice(0, 3).map((r) => r.n).join("|"), "the next column gets the last one's top three", JSON.stringify(f2.prev).slice(0, 200));
const kept = await ev(async () => window.HG.KEEP.get("awardrace", 2016));
check(kept && kept.cols.length === 2 && kept.cols[1].period === 3, "the ladders of each column are kept");

// ---------- the leaders are the winners ----------
const leaders = async (season, ab) => {
	await ev((season, ab) => {
		const H = window.HG; H.UI.season = season; H.newGame(season, Math.max(0, H.DATA["s" + season].teams.findIndex((t) => t[0] === ab)));
		window.__lead = null; if (!window.__offLead) window.__offLead = H.on("playoffsEnd", () => { const L = window.STORIES.stLadders(1); window.__lead = Object.fromEntries(Object.entries(L).map(([a, ps]) => [a, ps[0] ? ps[0].n : ""])); });
		H.playDays(999); H.playPlayoffs("all");
	}, season, ab);
	return ev(() => { const h = window.HG.G.history[0]; return { lead: window.__lead, won: { MVP: h.mvp, "Defensive Player of the Year": h.dpoy, "Rookie of the Year": h.roy, "Sixth Man": h.six, "Most Improved": h.mip } }; });
};
for (const [season, ab] of [[2016, "BOS"], [2004, "DET"]]) {
	const r = await leaders(season, ab);
	console.log(season, JSON.stringify(r));
	check(r.lead && Object.keys(r.won).every((a) => r.lead[a] === r.won[a]), `${season}: every ladder leader just before the season ends is the winner`);
}
// a second season in the 2004 league, where Most Improved has last seasons to compare with
await ev(() => { const H = window.HG; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); H.faAdvance(30); });
const mid = await ev(() => { const H = window.HG; H.playDays(40); return window.STORIES.stLadders(5)["Most Improved"].map((p) => p.n); });
check(mid.length === 5, "in a second season the Most Improved race fills up", mid.join(", "));
const r2 = await ev(() => { const H = window.HG; window.__lead = null; H.playDays(999); H.playPlayoffs("all"); const h = H.G.history[0]; return { lead: window.__lead, won: { MVP: h.mvp, "Defensive Player of the Year": h.dpoy, "Rookie of the Year": h.roy, "Sixth Man": h.six, "Most Improved": h.mip } }; });
console.log("2005", JSON.stringify(r2));
check(r2.lead && r2.won["Most Improved"] && Object.keys(r2.won).every((a) => r2.lead[a] === r2.won[a]), "2005 (second season): every leader, Most Improved included, is the winner");

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
