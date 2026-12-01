// Stage 32: every Team page in every state a league can be in. A brand-new league (nothing played: plain sentences,
// never an empty box); the regular season; the playoffs; each offseason step (the draft, re-signing, free agency); the
// next season; 320 px; a browser without IndexedDB (the archive runs from memory); a save made on old/v20 two seasons in
// (its past seasons rebuilt: the pages say from when the records are whole). Every page is drawn with its usual pickers,
// another team, and a past season where it has one; none may throw, print "undefined" or "NaN", stay on Loading, scroll
// the page sideways or take more than two lines of pickers (three at 320 px).
import { GAME, OLD20, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const PAGES = [["team/roster", {}], ["team/roster", { t: 5 }], ["team/games", {}], ["team/games", { w: "next" }], ["team/games", { t: 5, w: "p" }], ["team/history", {}], ["team/history", { t: 5 }], ["team/players", {}], ["team/players", { ph: "p", v: "tot" }],
	["team/records", {}], ["team/records", { v: "team", ph: "p" }], ["team/records", { v: "season", t: 5 }], ["team/picks", {}], ["team/picks", { t: 5 }], ["team/moves", {}], ["team/moves", { k: "trade", t: 5 }], ["team/money", {}], ["team/money", { t: 5 }]];
async function walk(page, extra) {
	return page.evaluate(async (list, extra) => {
		const H = window.HG, out = [], wait = async () => { for (let k = 0; k < 60 && /Loading…/.test(document.querySelector("main").innerText); k++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 60)); };
		for (const [id, q0] of list) {
			const q = Object.assign({}, q0, extra || {}); H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); await wait();
			const m = document.querySelector("main"), text = m.innerText, pk = [...m.querySelectorAll(".pg-row .pk")].map((p) => Math.round(p.getBoundingClientRect().top));
			const bad = [];
			if (/undefined|NaN|\[object/.test(text)) bad.push("undefined or NaN");
			if (/could not be shown/.test(text)) bad.push("failed");
			if (/Loading…/.test(text)) bad.push("still loading");
			if (document.documentElement.scrollWidth > window.innerWidth) bad.push("wider than the screen " + document.documentElement.scrollWidth);
			if (new Set(pk).size > (window.innerWidth < 350 ? 3 : 2)) bad.push("pickers on " + new Set(pk).size + " lines");
			for (const tb of m.querySelectorAll(".tb")) if (!tb.querySelector("table") && !tb.querySelector(".tb-none")) bad.push("an empty box");
			if (!m.querySelector("table") && !m.querySelector(".mute, .note")) bad.push("nothing said");
			if (!m.querySelector('.subnav [data-a="rpage"]')) bad.push("no chip row");
			out.push({ id, q, bad, text: text.replace(/\s+/g, " ").slice(0, 6000) });
		}
		return out;
	}, PAGES, extra || null);
}
const report = (label, r) => { const b = r.filter((x) => x.bad.length); check(!b.length, `${label}: all ${r.length} page views draw, each saying something plain`, JSON.stringify(b.slice(0, 4).map((x) => [x.id, x.q, x.bad]))); };
const textOf = (r, id, q) => (r.find((x) => x.id === id && JSON.stringify(x.q) === JSON.stringify(q || {})) || { text: "" }).text;

// ---------- a brand-new league ----------
let page = await phonePage(browser); watchErrors(page, errors, { prefix: "[new] " });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await page.evaluate(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "GSW")); H.UI.sheet = null; H.render(); });
let r = await walk(page);
report("a brand-new league", r);
const says = [["team/players", /Nobody has played for this team in this league yet/], ["team/records", /No games have been played in this league yet/], ["team/picks", /No draft has been held in this league yet/], ["team/moves", /No moves yet this season/], ["team/money", /No season has finished yet/], ["team/games", /0–0 in the regular season|82/]];
const miss = says.filter(([id, re]) => !re.test(r.filter((x) => x.id === id).map((x) => x.text).join(" ")));
check(!miss.length, "each page says in plain words what will be there and when", JSON.stringify(miss.map((x) => x[0])));
check((await page.evaluate(() => document.querySelectorAll('main select[data-a="pgpick"][data-k="s"] option').length)) <= 1, "the season picker has only the season under way");

// ---------- the season, the playoffs and each offseason step ----------
await page.evaluate(async () => { const H = window.HG; await H.BX.open(); H.autoSeason(); H.UI.sheet = null; H.playDays(40, true); H.UI.sheet = null; });
r = await walk(page); report("the regular season", r);
r = await walk(page, { s: 2027 }); report("the regular season, the season before", r);
await page.evaluate(() => { const H = window.HG; H.playDays(999, true); H.UI.sheet = null; for (let k = 0; k < 6; k++) { H.playPlayoffs("day"); H.UI.sheet = null; } });
r = await walk(page); report("in the playoffs", r);
check(/Round \d, game \d/.test(textOf(r, "team/games", { t: 5, w: "p" })) || /No games of this kind/.test(textOf(r, "team/games", { t: 5, w: "p" })), "in the playoffs, a team's playoff games (or a plain line when it has none)");
await page.evaluate(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; });
r = await walk(page); report("in the draft", r);
await page.evaluate(() => { const H = window.HG; H.simDraft(false); H.UI.sheet = null; });
r = await walk(page); report("re-signing", r);
await page.evaluate(() => { const H = window.HG; if (H.G.phase === "resign") H.finishResign(); H.UI.sheet = null; });
r = await walk(page); report("free agency", r);
await page.evaluate(() => { const H = window.HG; H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.UI.sheet = null; H.playDays(8, true); H.UI.sheet = null; });
r = await walk(page); report("the next season, 8 days in", r);
r = await walk(page, { s: 2027 }); report("the next season, two seasons back", r);
await page.setViewport({ width: 320, height: 700, isMobile: true, hasTouch: true });
r = await walk(page); report("at 320 px", r);
r = await walk(page, { s: 2028 }); report("at 320 px, last season", r);
await page.close();

// ---------- no IndexedDB ----------
const ctx = await browser.createBrowserContext(); page = await ctx.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: "[no idb] " });
await page.evaluateOnNewDocument(() => { try { Object.defineProperty(window, "indexedDB", { get: () => undefined }); } catch (e) { /* nothing */ } });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const noIdb = await page.evaluate(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, 9); H.autoSeason(); H.UI.sheet = null; H.playDays(10, true); H.UI.sheet = null; return typeof indexedDB; });
r = await walk(page); report("without IndexedDB", r);
r = await walk(page, { s: 2016 }); report("without IndexedDB, the season before", r);
check(noIdb === "undefined" && /\d+\.\d/.test(textOf(r, "team/roster", { s: 2016 })) && /W \d+–\d+/.test(textOf(r, "team/games", { s: 2016 })), "the season before draws from memory", textOf(r, "team/roster", { s: 2016 }).slice(0, 120));
await ctx.close();

// ---------- a save made on old/v20, two seasons in ----------
const old = await phonePage(browser); watchErrors(old, errors, { prefix: "[v20] " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(800);
const save = await old.evaluate(async () => { const H = window.HG; localStorage.clear(); H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); if (H.BX && H.BX.open) await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(30); H.save(true); return localStorage.getItem("hardwoodgm1"); });
await old.close();
const ctx2 = await browser.createBrowserContext(); page = await ctx2.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: "[v20 save] " });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
await page.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, save); await page.reload({ waitUntil: "networkidle2" }); await sleep(1500);
await page.waitForFunction(() => window.HG.G && window.HG.G.ar && !window.HG.G.ar.back, { timeout: 15000 }).catch(() => {});
r = await walk(page); report("the v20 save", r);
check(/Kept from/.test(textOf(r, "team/history", {})) && /Kept from/.test(textOf(r, "team/players", {})), "History and Players say from when the records are whole", textOf(r, "team/history", {}).slice(-300));
r = await walk(page, { s: 2005 }); report("the v20 save, a rebuilt season", r);
check(/Kept from/.test(textOf(r, "team/roster", { s: 2005 })) && /\d+\.\d/.test(textOf(r, "team/roster", { s: 2005 })), "a rebuilt season's roster shows what is known and says from when the records are whole", textOf(r, "team/roster", { s: 2005 }).slice(0, 300));
await ctx2.close();

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
