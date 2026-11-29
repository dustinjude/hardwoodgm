// "What really happened" (C13) in a save from before season snapshots names each Finals team the way it was that
// season (follow-up integ-3). old/v20 (served at PORT+20) makes a 2007-08 Seattle league and plays it: Seattle wins
// the title, then the real timeline moves the team to Oklahoma City for 2008-09. Loaded here, that season has no
// snapshot; its "Here:" line (and the facts sent to Claude, stubbed) must say the Seattle SuperSonics, not the Oklahoma
// City Thunder. A runner-up that has moved since is named as it was too; the season-in-review card (history.js
// HI_champOf, which now shares app.js's teamThen) still reads Seattle SuperSonics with an SEA badge.
import { GAME, OLD20, launch, phonePage, watchErrors, sleep, stubClaude } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };

// ---------- the old save ----------
const old = await browser.newPage(); watchErrors(old, errors, { prefix: "v20 " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(600);
const sv = await old.evaluate(() => {
	localStorage.clear(); const H = window.HG; H.newGame(2008, H.DATA.s2008.teams.findIndex((t) => t[0] === "SEA"));
	for (const p of H.G.players) if (p.tid === H.G.userTid) { p.r = p.r.map((v) => Math.min(99, v + 40)); p.ovr = 95; }
	H.autoSeason(); const G = H.G, ru = G.teams.find((t) => (t.hist || []).some((x) => x[0] === 2008 && x[3] === 4));
	return { save: localStorage.getItem("hardwoodgm1"), champ: G.history[0].champ, now: G.teams[G.userTid].ab, ru: ru ? ru.region + " " + ru.name : "" };
});
await old.close();
console.log("v20:", JSON.stringify({ champ: sv.champ, now: sv.now, runnerUp: sv.ru }));
check(sv.champ === "SEA" && sv.now === "OKC" && !!sv.ru, "v20: Seattle won 2007-08 and has moved to Oklahoma City since");

// ---------- loaded here ----------
const page = await phonePage(browser); watchErrors(page, errors);
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const stub = await stubClaude(page, (c) => (c.kind === "realseason" ? { stop: "end_turn", data: { headline: "Two different seasons", intro: "They went their own way.", items: [] } } : null));
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(300);
await ev((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); localStorage.setItem("hardwoodgm:cur", "1"); }, sv.save);
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
check(await until(() => !!window.HG.HIST, 20000), "the real stats (hist.json) loaded");
await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "history"; H.UI.sheet = { k: "season", s: 2008 }; H.render(); });
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k="realseason:2008"]')), "the 2007-08 season sheet offers 'Compare with real life'");
const snap = await ev(async () => (await window.HG.KEEP.get("season", 2008)) || null);
check(!snap, "2007-08 has no season snapshot (the save is from before them)");
const X = await ev(() => window.STORIES.stRealItems(2008));
console.log("the season item:", JSON.stringify(X.items[0]));
check(X.items[0].kind === "season" && /^Seattle SuperSonics beat /.test(X.items[0].here) && !/Oklahoma City/.test(X.items[0].here), "Here: the Seattle SuperSonics won the title, not the Oklahoma City Thunder", X.items[0].here);
check(X.items[0].here.includes(` beat ${sv.ru}.`), "...and beat the runner-up, by its name", sv.ru);
check(X.names.includes("Seattle SuperSonics") && !X.names.includes("Oklahoma City Thunder"), "the names Claude may use are that season's");
const shown = await ev(() => { const c = document.querySelector(".sheet .st-cmp"); return c ? c.innerText.replace(/\s+/g, " ") : ""; });
check(/Here: Seattle SuperSonics beat /.test(shown), "the sheet shows it", shown);
if (SHOTS) { await ev(() => document.querySelector(".sheet .st-cmp").scrollIntoView({ block: "center" })); await sleep(300); await page.screenshot({ path: SHOTS + "/fix-integ-oldchamp.png" }); }
await ev(() => document.querySelector('.sheet [data-a="ai"][data-k="realseason:2008"]').click());
check(await until(() => !!document.querySelector('.sheet [data-aikey="realseason:2008"] .recap')), "the comparison arrives");
const f = stub.last().facts;
check(f.items[0].here === X.items[0].here && /^Seattle SuperSonics beat /.test(f.items[0].here), "facts sent to Claude: Seattle SuperSonics", f.items[0].here);
check(!JSON.stringify(f).includes("Oklahoma City Thunder"), "facts sent to Claude: no Oklahoma City Thunder in a 2007-08 season");

// ---------- a runner-up that has moved since ----------
// The same save with the Finals turned around: the Celtics won, the team that is Oklahoma City now lost.
const flip = await ev(() => {
	const H = window.HG, G = H.G, row = (t, c) => (t.hist || []).find((x) => x[0] === 2008 && x[3] === c), w = G.teams.find((t) => row(t, 5)), l = G.teams.find((t) => row(t, 4));
	row(w, 5)[3] = 4; row(l, 4)[3] = 5; G.history.find((h) => h.s === 2008).champ = l.ab;
	const a = window.STORIES.stRealItems(2008).items[0].here;
	w.custom = true; const b = window.STORIES.stRealItems(2008).items[0].here; w.custom = false;
	return { a, b, w: w.region + " " + w.name, now: w.ab, sea: G.teams.some((t) => t.ab === "SEA") };
});
console.log("turned around:", JSON.stringify(flip));
check(flip.now === "OKC" && !flip.sea && new RegExp(` beat Seattle SuperSonics\\.`).test(flip.a), "a moved runner-up is named as it was (Seattle SuperSonics)", flip.a);
check(/ beat Oklahoma City Thunder\./.test(flip.b), "...unless the team was renamed by hand since: then its own name", flip.b);
await ev(() => { const G = window.HG.G, row = (t, c) => (t.hist || []).find((x) => x[0] === 2008 && x[3] === c), w = G.teams.find((t) => row(t, 5)), l = G.teams.find((t) => row(t, 4)); row(w, 5)[3] = 4; row(l, 4)[3] = 5; G.history.find((h) => h.s === 2008).champ = "SEA"; });

// ---------- the season-in-review card still names the Sonics ----------
await ev(() => { const H = window.HG; H.UI.sheet = { k: "review", s: 2008 }; H.render(); });
const card = await until(() => { const c = document.querySelector(".sheet .hi-champ"); return c && !/Loading…/.test(c.innerText) ? { text: c.innerText.replace(/\s+/g, " "), badge: (c.querySelector("svg.bdg text") || {}).textContent || "" } : null; });
check(card && /CHAMPIONS Seattle SuperSonics/i.test(card.text) && card.badge === "SEA", "the season-in-review card: Seattle SuperSonics with an SEA badge", JSON.stringify(card));
const helper = await ev(() => { const G = window.HG.G, t = G.teams.find((x) => x.ab === "OKC"); return { sea: teamThen(2008, t.tid, "SEA"), none: teamThen(2008, t.tid), now: teamThen(2010, t.tid, "OKC"), wrong: teamThen(2008, t.tid, "XYZ") }; });
console.log("teamThen:", JSON.stringify(helper));
check(helper.sea.name === "SuperSonics" && helper.sea.ab === "SEA" && helper.none.name === "SuperSonics" && helper.now.name === "Thunder" && helper.wrong.name === "Thunder" && helper.wrong.ab === "XYZ", "teamThen: that season's team, or the team as now when the abbreviation does not match");

console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
