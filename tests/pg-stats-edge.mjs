// Stage 29: every Stats page in every state a league can be in. A brand-new league (nothing played: a plain sentence,
// never an empty box); the playoffs and each offseason step (the season just played is shown); a browser without
// IndexedDB (the archive runs from memory); a save made on old/v20 two seasons in (its past seasons rebuilt by the
// archive: the pages say from when the records are whole, show what is known and mark what is not); and 320 px.
// Every page is drawn with its usual pickers and some others; none may throw, print "undefined" or "NaN", or scroll the
// page sideways.
import { GAME, OLD20, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const PAGES = [["stats/players", {}], ["stats/players", { s: "car", v: "best" }], ["stats/players", { v: "adv", ph: "p" }], ["stats/leaders", {}], ["stats/leaders", { ph: "p", k: "per" }], ["stats/teams", { v: "adv" }], ["stats/teams", { v: "plan" }], ["stats/ratings", {}], ["stats/alltime", {}], ["stats/alltime", { k: "fgp", ph: "p" }], ["stats/byyear", {}], ["stats/byyear", { k: "tpp", ph: "p" }], ["stats/records", {}], ["stats/records", { v: "season" }], ["stats/records", { v: "career" }], ["stats/records", { v: "team", ph: "p" }], ["stats/games", { s: "all" }], ["stats/averages", {}], ["stats/injuries", {}], ["stats/injuries", { v: "teams" }]];
// Draws every page and reports what is wrong with each: [{ id, q, bad }], plus the main text of each.
async function walk(page, extra) {
	return page.evaluate(async (list, extra) => {
		const H = window.HG, out = [], wait = async () => { for (let k = 0; k < 60 && /Loading…/.test(document.querySelector("main").innerText); k++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 60)); };
		for (const [id, q0] of list) {
			const q = Object.assign({}, q0, extra || {}); H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); await wait();
			const m = document.querySelector("main"), text = m.innerText, tb = m.querySelector(".tb"), pk = [...m.querySelectorAll(".pg-row .pk")].map((p) => Math.round(p.getBoundingClientRect().top));
			const bad = [];
			if (/undefined|NaN|\[object/.test(text)) bad.push("undefined or NaN");
			if (/could not be shown/.test(text)) bad.push("failed");
			if (/Loading…/.test(text)) bad.push("still loading");
			if (document.documentElement.scrollWidth > window.innerWidth) bad.push("wider than the screen " + document.documentElement.scrollWidth);
			if (new Set(pk).size > (window.innerWidth < 350 ? 3 : 2)) bad.push("pickers on " + new Set(pk).size + " lines");
			if (tb && !tb.querySelector("table") && !tb.querySelector(".tb-none")) bad.push("an empty box");
			if (!tb && !m.querySelector(".mute, .note")) bad.push("nothing said");
			out.push({ id, q, bad, text: text.replace(/\s+/g, " ").slice(0, 6000) });
		}
		return out;
	}, PAGES, extra || null);
}
const report = (label, r) => { const b = r.filter((x) => x.bad.length); check(!b.length, `${label}: all ${r.length} page views draw, each saying something plain, nothing wider than the screen`, JSON.stringify(b.slice(0, 4).map((x) => [x.id, x.q, x.bad]))); };
const textOf = (r, id, q) => (r.find((x) => x.id === id && JSON.stringify(x.q) === JSON.stringify(q || {})) || { text: "" }).text;

// ---------- a brand-new league: nothing played yet ----------
let page = await phonePage(browser); watchErrors(page, errors, { prefix: "[new] " });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await page.evaluate(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "GSW")); H.UI.sheet = null; H.render(); });
let r = await walk(page);
report("a brand-new league", r);
const says = [["stats/leaders", /No games have been played yet this season/], ["stats/teams", /No games have been played yet this season/], ["stats/byyear", /No season has been played in this league yet/], ["stats/alltime", /Nobody has played a game in this league yet/], ["stats/records", /No games have been played in this league yet/], ["stats/averages", /No season has been played in this league yet/], ["stats/games", /No game of that kind yet|No big games yet/], ["stats/injuries", /Nobody is hurt right now/]];
const miss = says.filter(([id, re]) => !re.test(r.filter((x) => x.id === id).map((x) => x.text).join(" ")));
check(!miss.length, "each page says in plain words that nothing has been played yet", JSON.stringify(miss.map((x) => x[0])));

// ---------- the playoffs and each offseason step ----------
await page.evaluate(async () => { const H = window.HG; await H.BX.open(); H.autoSeason(); H.playDays(999, true); H.UI.sheet = null; for (let k = 0; k < 12 && !H.G.players.some((p) => p.ps && p.ps[0] > 0); k++) { H.playPlayoffs("day"); H.UI.sheet = null; } });
r = await walk(page); report("in the playoffs", r);
check(/PLAYOFFS/i.test(textOf(r, "stats/players", { v: "adv", ph: "p" })) || /Playoffs/.test(textOf(r, "stats/players", { v: "adv", ph: "p" })), "in the playoffs, Player stats offers the playoffs");
await page.evaluate(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; });
r = await walk(page); report("in the draft", r);
check(/2026–27/.test(textOf(r, "stats/leaders")) && /\d+\.\d/.test(textOf(r, "stats/leaders")), "in the draft, Leaders shows the season just played", textOf(r, "stats/leaders").slice(0, 160));
await page.evaluate(() => { const H = window.HG; H.simDraft(false); H.UI.sheet = null; });
r = await walk(page); report("re-signing", r);
await page.evaluate(() => { const H = window.HG; if (H.G.phase === "resign") H.finishResign(); H.UI.sheet = null; });
r = await walk(page); report("free agency", r);
await page.evaluate(() => { const H = window.HG; H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.playDays(8, true); H.UI.sheet = null; });
r = await walk(page); report("the next season, 8 days in", r);
check(/2026–27/.test(textOf(r, "stats/byyear")) && /2027–28/.test(textOf(r, "stats/byyear")), "Each season's leader: the season played and this one so far", textOf(r, "stats/byyear").slice(0, 200));
// 320 px.
await page.setViewport({ width: 320, height: 700, isMobile: true, hasTouch: true });
r = await walk(page); report("at 320 px", r);
await page.close();

// ---------- no IndexedDB: the archive keeps its records in memory for the visit ----------
const ctx = await browser.createBrowserContext(); page = await ctx.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: "[no idb] " });
await page.evaluateOnNewDocument(() => { try { Object.defineProperty(window, "indexedDB", { get: () => undefined }); } catch (e) { /* nothing */ } });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const noIdb = await page.evaluate(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, 9); H.autoSeason(); H.playDays(10, true); H.UI.sheet = null; return typeof indexedDB; });
r = await walk(page); report("without IndexedDB", r);
r = await walk(page, { s: 2016 });
report("without IndexedDB, the season before", r);
check(noIdb === "undefined" && /\d+\.\d/.test(textOf(r, "stats/leaders", { s: 2016 })) && /\d+\.\d/.test(textOf(r, "stats/teams", { v: "adv", s: 2016 })), "the season before draws from memory", textOf(r, "stats/leaders", { s: 2016 }).slice(0, 120));
await ctx.close();

// ---------- a save made on old/v20, two seasons in: its past seasons rebuilt ----------
const old = await phonePage(browser); watchErrors(old, errors, { prefix: "[v20] " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(800);
const save = await old.evaluate(async () => { const H = window.HG; localStorage.clear(); H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); if (H.BX && H.BX.open) await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(30); H.save(true); return localStorage.getItem("hardwoodgm1"); });
await old.close();
const ctx2 = await browser.createBrowserContext(); page = await ctx2.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: "[v20 save] " });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
await page.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, save); await page.reload({ waitUntil: "networkidle2" }); await sleep(1500);
await page.waitForFunction(() => window.HG.G && window.HG.G.ar && !window.HG.G.ar.back, { timeout: 15000 }).catch(() => {});
const st = await page.evaluate(() => ({ seasons: window.HG.ARCH.seasons().map((x) => x.s + ":" + x.part), kept: window.HG.ARCH.keptLine() }));
check(st.seasons.length === 3 && /Kept from/.test(st.kept), "the v20 save: two seasons rebuilt and the one under way", JSON.stringify(st));
r = await walk(page); report("the v20 save", r);
r = await walk(page, { s: 2005 }); report("the v20 save, a rebuilt season", r);
check(/Kept from/.test(textOf(r, "stats/players", { s: 2005 })), "Player stats of a rebuilt season says from when the records are whole", textOf(r, "stats/players", { s: 2005 }).slice(-300));
check(/Team totals were not kept for 2004–05: only each team's record and points are known/.test(textOf(r, "stats/teams", { v: "adv", s: 2005 })) && /\d+\.\d/.test(textOf(r, "stats/teams", { v: "adv", s: 2005 })), "Team stats of a rebuilt season without team totals: records and points, and it says what is missing", textOf(r, "stats/teams", { v: "adv", s: 2005 }).slice(0, 300));
const av = textOf(r, "stats/averages", { s: 2005 });
check(/Seasons with dashes were rebuilt from older saves/.test(av) || !/–/.test(av.replace(/\d–\d/g, "")), "League averages: rebuilt seasons without league totals are dashes, and the page says why", av.slice(0, 300));
await page.evaluate(() => { const H = window.HG; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go("stats/records"); });
await sleep(300); await settle(page);
const recTxt = await page.evaluate(() => document.querySelector("main").innerText);
check(/before the full records/.test(recTxt) && /any game/.test(recTxt), "Records: the marks kept since the league began, from before the full records, are still there and say so", recTxt.slice(0, 400));
await ctx2.close();

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
