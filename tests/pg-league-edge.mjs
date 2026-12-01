// Stage 31: every League page in every state a league can be in. A brand-new league (nothing played: a plain sentence,
// never an empty box); the play-in, the playoffs and each offseason step; a browser without IndexedDB (the archive runs
// from memory); a save made on old/v20 two seasons in (its past seasons rebuilt by the archive: the pages say from when
// the records are whole and show what is known); and 320 px. Every page is drawn with its usual pickers and some
// others; none may throw, print "undefined" or "NaN", stay on Loading, or scroll the page sideways.
import { GAME, OLD20, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const PAGES = [["league/standings", {}], ["league/standings", { g: "div" }], ["league/standings", { g: "all" }], ["league/seasons", {}], ["league/seasons", { s: "now" }], ["league/seasons", { s: "past" }], ["league/playoffs", {}], ["league/playoffs", { s: "past" }], ["league/scores", {}], ["league/scores", { s: "past" }],
	["league/awards", {}], ["league/history", {}], ["league/power", {}], ["league/power", { s: "past" }], ["league/teams", {}], ["league/awardlist", {}], ["league/awardlist", { v: "player" }], ["league/awardlist", { v: "teams", k: 10 }], ["league/drafts", {}], ["league/drafts", { v: "lot" }],
	["league/moves", {}], ["league/moves", { k: "trade" }], ["league/moves", { k: "inj", s: "past" }], ["league/news", {}], ["league/news", { k: "inj" }], ["league/h2h", {}], ["league/h2h", { o: 3 }], ["league/h2h", { o: 3, s: "now" }], ["league/money", {}], ["league/money", { s: "past" }]];
// Draws every page and reports what is wrong with each: [{ id, q, bad, text }]. "now" and "past" stand for the season
// being played and the one before it; with every card of a season's page opened.
async function walk(page, extra) {
	return page.evaluate(async (list, extra) => {
		const H = window.HG, out = [], wait = async () => { for (let k = 0; k < 60 && /Loading…/.test(document.querySelector("main").innerText); k++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 60)); };
		for (const [id, q0] of list) {
			const key = Object.assign({}, q0, extra || {}), q = Object.assign({}, key); if (q.s === "now") q.s = H.G.season; if (q.s === "past") q.s = H.G.season - 1;
			H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); await wait();
			if (id === "league/seasons" && q.s != null) { for (const b of document.querySelectorAll('main [data-a="lpcard"]')) H.LP.open[b.dataset.k] = true; H.UI.keepScroll = true; H.render(); await wait(); }
			const m = document.querySelector("main"), text = m.innerText, tb = m.querySelector(".tb"), pk = [...m.querySelectorAll(".pg-row .pk")].map((p) => Math.round(p.getBoundingClientRect().top));
			const bad = [];
			if (/undefined|NaN|\[object|Player \d/.test(text)) bad.push("undefined, NaN or a nameless player");
			if (/could not be shown/.test(text)) bad.push("failed");
			if (/Loading…/.test(text)) bad.push("still loading");
			if (document.documentElement.scrollWidth > window.innerWidth) bad.push("wider than the screen " + document.documentElement.scrollWidth);
			if (new Set(pk).size > (window.innerWidth < 350 ? 3 : 2)) bad.push("pickers on " + new Set(pk).size + " lines");
			if (tb && !tb.querySelector("table") && !tb.querySelector(".tb-none")) bad.push("an empty box");
			if (!tb && !m.querySelector(".mute, .note, .lp-champ, .lp-gos, .lp-sers, .list")) bad.push("nothing said");
			out.push({ id, q: key, bad, text: text.replace(/\s+/g, " ").slice(0, 6000) });
		}
		H.LP.open = {};
		return out;
	}, PAGES, extra || null);
}
const report = (label, r) => { const b = r.filter((x) => x.bad.length); check(!b.length, `${label}: all ${r.length} page views draw, each saying something plain, nothing wider than the screen`, JSON.stringify(b.slice(0, 4).map((x) => [x.id, x.q, x.bad, x.text.slice(0, 200)]))); };
const textOf = (r, id, q) => (r.find((x) => x.id === id && JSON.stringify(x.q) === JSON.stringify(q || {})) || { text: "" }).text;

// ---------- a brand-new league: nothing played yet ----------
let page = await phonePage(browser); watchErrors(page, errors, { prefix: "[new] " });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await page.evaluate(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "GSW")); H.UI.sheet = null; H.render(); });
let r = await walk(page);
report("a brand-new league", r);
const says = [["league/seasons", /Finish a season and it shows up here/], ["league/scores", /No games have been played yet this season/], ["league/history", /history starts when its first season ends/], ["league/awardlist", /Nobody has been named/], ["league/drafts", /No draft has been held in this league yet/], ["league/standings", /No games have been played yet this season/], ["league/moves", /No moves for this choice|Every move/]];
const miss = says.filter(([id, re]) => !re.test(r.filter((x) => x.id === id).map((x) => x.text).join(" ")));
check(!miss.length, "each page says in plain words that nothing has been played yet", JSON.stringify(miss.map((x) => x[0])));

// ---------- the play-in, the playoffs and each offseason step ----------
await page.evaluate(async () => { const H = window.HG; await H.BX.open(); H.autoSeason(); H.playDays(999, true); H.UI.sheet = null; });
const pin = await page.evaluate(() => !!(window.HG.G.po && window.HG.G.po.pin));
r = await walk(page); report(pin ? "during the play-in" : "at the start of the playoffs", r);
if (pin) check(/Play-in/i.test(textOf(r, "league/playoffs")), "the play-in shows on Playoffs", textOf(r, "league/playoffs").slice(0, 200));
await page.evaluate(() => { const H = window.HG; for (let k = 0; k < 6; k++) { H.playPlayoffs("day"); H.UI.sheet = null; } });
r = await walk(page); report("in the playoffs", r);
await page.evaluate(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; });
r = await walk(page); report("in the draft", r);
check(/is under way/.test(textOf(r, "league/drafts")), "during the draft, Draft history points to the draft being held", textOf(r, "league/drafts").slice(0, 200));
check(/2026–27 awards/i.test(textOf(r, "league/awards")), "in the draft, Awards shows the season's winners", textOf(r, "league/awards").slice(0, 200));
await page.evaluate(() => { const H = window.HG; H.simDraft(false); H.UI.sheet = null; });
r = await walk(page); report("re-signing", r);
check(/2027 draft/.test(textOf(r, "league/drafts")) && /No\. 1/.test(textOf(r, "league/drafts")), "after the draft, Draft history has it", textOf(r, "league/drafts").slice(0, 200));
await page.evaluate(() => { const H = window.HG; if (H.G.phase === "resign") H.finishResign(); H.UI.sheet = null; });
r = await walk(page); report("free agency", r);
await page.evaluate(() => { const H = window.HG; H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); if (H.G.phase !== "regular") H.startSeason(); H.playDays(8, true); H.UI.sheet = null; });
r = await walk(page); report("the next season, 8 days in", r);
// 320 px, dark.
await page.setViewport({ width: 320, height: 700, isMobile: true, hasTouch: true }); await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
r = await walk(page); report("at 320 px, dark", r);
await page.close();

// ---------- no IndexedDB: the archive keeps its records in memory for the visit ----------
const ctx = await browser.createBrowserContext(); page = await ctx.newPage(); await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: "[no idb] " });
await page.evaluateOnNewDocument(() => { try { Object.defineProperty(window, "indexedDB", { get: () => undefined }); } catch (e) { /* nothing */ } });
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
const noIdb = await page.evaluate(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, 9); H.autoSeason(); H.autoSeason(); H.playDays(10, true); H.UI.sheet = null; return typeof indexedDB; });
r = await walk(page); report("without IndexedDB", r);
check(noIdb === "undefined" && /CHAMPIONS/i.test(textOf(r, "league/seasons", { s: "past" })) && /\d+–\d+/.test(textOf(r, "league/standings")), "the seasons before draw from memory", textOf(r, "league/seasons", { s: "past" }).slice(0, 160));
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
r = await walk(page); report("the v20 save", r);
r = await walk(page, { s: 2005 }); report("the v20 save, a rebuilt season", r);
const sp = textOf(r, "league/seasons", { s: 2005 });
check(/Kept from/.test(sp) && /CHAMPIONS/i.test(sp), "a rebuilt season's page: its champion, and from when the records are whole", sp.slice(0, 300));
const st = textOf(r, "league/standings", { s: 2005 });
check(/not kept for this season|Kept from/.test(st) && /\d+–\d+|\d+ \d+/.test(st), "a rebuilt season's standings: wins and losses, and what was not kept", st.slice(0, 300));
await ctx2.close();

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
