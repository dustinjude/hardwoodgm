// Stage 30: the Players pages (pg-players.js), at 390x844 on a league with three archived seasons and a fourth under
// way: All players (everyone who ever played, recounted from the archive's index), the Hall of Fame (the game's own
// rule, every member), the watch list (add, numbers, remove, empty), Compare (two players found by typing, kept in
// the address; today's table and its Claude button exactly when both are in the league; career and season numbers
// recounted), the trade screen's team picker (arrows, record, what you asked for cleared, Trade for him), and every free
// agent on the kit (count, filters, sorts, search). Words of our own on every page; nothing wider than the screen.
// node tests/pg-players-pages.mjs (server on PORT). Fails on the code before Stage 30: none of these pages exists.
import { GAME, launch, phonePage, watchErrors, settle, sleep, tblSort, tblFind } from "./lib.mjs";

const browser = await launch({ protocolTimeout: 600000 });
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra && !ok ? ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 400) : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const go = async (id, q) => { await ev((id, q) => window.HG.go(id, q || {}), id, q || null); await sleep(150); await settle(page); };
const foot = () => ev(() => { const f = document.querySelector("main .tb-n"); return f ? +(f.innerText.match(/of (\d+)/) || [0, 0])[1] : document.querySelectorAll("main .tb table tr").length - 1; });
const cells = () => ev(() => { const t = document.querySelector("main .tb table"); return t ? [...t.rows].slice(1).map((r) => [...r.cells].map((c) => c.innerText.replace(/\s+/g, " ").trim())) : []; });
const perAll = () => ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s) { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
if (!(await ev(() => window.HG.PAGES.some((p) => p.id === "players/all")))) { check(false, "the Players pages exist"); console.log("ERRORS", JSON.stringify([...errors, ...fails])); await browser.close(); process.exit(1); }
await ev(async () => { const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.G.god = true; for (let i = 0; i < 3; i++) { H.UI.sheet = null; H.autoSeason(); } H.G.god = false; H.UI.sheet = null; H.playDays(15, true); H.UI.sheet = null; H.save(true); });
await sleep(1200);
const IDX = await ev(async () => { const m = await window.HG.ARCH.indexLoad(); return [...m.values()].map((e) => ({ id: e.id, n: e.n, on: e.on, tid: e.tid, hof: e.hof, gp: e.t ? e.t[1] : 0, pts: e.t ? e.t[3] : 0, c: e.c, why: e.why })); });
check(IDX.length > 600 && IDX.some((e) => !e.on), "a league with history: everyone ever in the index", IDX.length);

// ---------- All players ----------
await go("players/all");
let o = await ev(() => ({ hash: location.hash, name: document.querySelector("main .pg-name").innerText, chips: [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.innerText.trim()) }));
check(o.hash === "#/players/all" && /all players/i.test(o.name) && o.chips.includes("All players") && o.chips.includes("Hall of Fame") && o.chips.includes("Watch list") && o.chips.includes("Compare"), "All players is a page of the Players group, with its own chip", o);
const want = IDX.filter((e) => e.gp > 0 || (e.on && e.tid >= -1));
check((await foot()) === want.length, "everyone who ever played (or is on a team or a free agent now) is in it", [await foot(), want.length]);
await ev(() => { const s = document.querySelector('main select[data-a="pgpick"][data-k="w"]'); s.value = "gone"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(150); await settle(page);
check((await foot()) === want.filter((e) => !e.on).length && (await ev(() => location.hash)) === "#/players/all?w=gone", "Gone: only the players who have left, and the choice is in the address", [await foot(), want.filter((e) => !e.on).length]);
const best = want.filter((e) => !e.on).sort((a, b) => b.pts - a.pts)[0];
await tblFind(page, best.n.split(" ").pop()); await sleep(100);
let rows = await cells();
const row = rows.find((r) => r[0].includes(best.n));
check(row && row[3] === (Math.round(best.pts / best.gp * 10) / 10).toFixed(1) && +row[2] === best.gp, "a former player's games and points a game equal his index entry", [row, best]);
await ev((n) => { const r = [...document.querySelectorAll("main .tb table tr[data-a]")].find((x) => x.innerText.includes(n)); r.click(); }, best.n); await sleep(200); await settle(page);
check(await ev((id) => window.HG.UI.sheet && window.HG.UI.sheet.k === "player" && window.HG.UI.sheet.id === id && /Retired after|Out of the league|Not drafted/.test(document.querySelector(".sheet").textContent), best.id), "a tap opens his page");
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

// ---------- Hall of Fame ----------
await go("players/hof");
const hofIds = IDX.filter((e) => e.hof).map((e) => e.id), ghof = await ev(() => (window.HG.G.hof || []).length);
o = await ev(() => ({ rule: (document.querySelector("main .pp-rule") || {}).textContent || "", text: document.querySelector("main").innerText, menu: window.HG.NAV.find((r) => r.id === "hof") }));
check(/17,000 career points/.test(o.rule) && /MVP/.test(o.rule) && /four All-League first teams/.test(o.rule), "the page says how a player gets in, by the game's own rule", o.rule);
check(o.menu && o.menu.to && o.menu.to.page === "players/hof", "the menu's Hall of Fame row opens this page", o.menu);
await perAll(); rows = await cells();
check(ghof === hofIds.length ? rows.length === ghof || (!ghof && /Nobody is in the Hall of Fame yet/.test(o.text)) : rows.length >= hofIds.length, "every member is listed (or the page says nobody is in yet)", [rows.length, ghof, hofIds.length]);
if (hofIds.length) { const e = IDX.find((x) => x.id === hofIds[0]), r = rows.find((x) => x[0].includes(e.n)); check(r && +r[2] === e.c[0] && r[3] === (Math.round(e.c[1] / e.c[0] * 10) / 10).toFixed(1), "a member's career games and points a game (real seasons counted, as the rule does)", [r, e.c]); }

// ---------- Watch list ----------
await go("players/watch");
check(/Nobody is on your watch list yet/.test(await ev(() => document.querySelector("main").innerText)), "an empty watch list says how to add someone");
const star = await ev(() => { const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid >= 0 && x.tid !== G.userTid).sort((a, b) => b.ovr - a.ovr)[0]; H.UI.sheet = { k: "player", id: p.id }; H.render(); document.querySelector('.pp-btns [data-a="watch"]').click(); H.UI.sheet = null; H.render(); return { id: p.id, n: p.n, ovr: p.ovr, pts: (Math.round(p.s[2] / p.s[0] * 10) / 10).toFixed(1) }; });
await go("players/watch"); rows = await cells();
check(rows.length === 1 && rows[0][0].includes(star.n) && rows[0][2] === String(star.ovr) && rows[0][5] === star.pts, "a player starred on his page shows up with his ratings and this season's numbers", [rows, star]);
await ev(() => document.querySelector('main [data-a="ppunwatch"]').click()); await sleep(150); await settle(page);
check(/Nobody is on your watch list yet/.test(await ev(() => document.querySelector("main").innerText)) && !(await ev((id) => window.HG.G.players.find((p) => p.id === id).w, star.id)), "Remove takes him off");

// ---------- Compare ----------
await go("players/compare");
const two = await ev(() => { const G = window.HG.G, ps = G.players.filter((p) => p.tid >= 0).sort((a, b) => b.ovr - a.ovr); return [ps[0], ps[1]].map((p) => ({ id: p.id, n: p.n })); });
const pick = async (k, n) => { await ev((k, n) => { const i = document.querySelector(`main input[data-ppq="${k}"]`); i.value = n; i.dispatchEvent(new Event("input", { bubbles: true })); }, k, n); await sleep(80); await ev((k, n) => { const b = [...document.querySelectorAll(`main [data-pphits="${k}"] [data-a="ppcmpset"]`)].find((x) => x.querySelector("b").textContent === n); b.click(); }, k, n); await sleep(150); await settle(page); };
await pick("a", two[0].n); await pick("b", two[1].n);
o = await ev(() => ({ hash: location.hash, today: /Today/i.test(document.querySelector("main").innerText), ai: !!document.querySelector('main [data-a="ai"][data-k^="compare:"]'), key: (document.querySelector('main [data-a="ai"][data-k^="compare:"]') || { dataset: {} }).dataset.k }));
check(o.hash === `#/players/compare?a=${two[0].id}&b=${two[1].id}` && o.today && o.ai && o.key.startsWith(`compare:${two[0].id}:${two[1].id}:`), "two players found by typing; both in the league: today's table and the Claude button, keyed first then second, and both in the address", o);
const cmp = await ev((ids) => { const t = [...document.querySelectorAll("main .tb table")].pop(), r = [...t.rows].find((x) => x.cells[0].innerText === "Points"); const e = ids.map((id) => window.HG.ARCH.who(id).t); return { shown: [r.cells[1].innerText, r.cells[2].innerText], want: e.map((t) => (Math.round(t[3] / t[1] * 10) / 10).toFixed(1)), bold: [!!r.cells[1].querySelector("b"), !!r.cells[2].querySelector("b")] }; }, two.map((x) => x.id));
check(cmp.shown.join() === cmp.want.join() && cmp.bold.filter(Boolean).length <= 1, "career points a game equal the index; the better one is in bold", cmp);
await page.reload({ waitUntil: "networkidle2" }); await sleep(900); await settle(page);
check(await ev((ids) => document.querySelector("main").innerText.includes(ids[0]) && document.querySelector("main").innerText.includes(ids[1]), two.map((x) => x.n)), "a reload keeps both players");
// a former player against one in the league: no Claude button, the numbers from the archive
await ev((id) => { window.HG.go("players/compare", { a: id, b: "" }); }, best.id); await settle(page);
await pick("b", two[0].n);
o = await ev(() => ({ ai: !!document.querySelector('main [data-a="ai"][data-k^="compare:"]'), today: /^Today/im.test(document.querySelector("main").innerText), txt: document.querySelector("main").innerText }));
check(!o.ai && !o.today && /Points/.test(o.txt), "a player who has left against one in the league: the numbers, no Claude button (it compares players in the league only, as before)", o.txt.slice(0, 200));
// one season
await ev(() => { const s = document.querySelector('main select[data-a="pgpick"][data-k="y"]'); s.value = s.options[1].value; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(300); await settle(page);
o = await ev(() => ({ head: [...document.querySelectorAll("main .tb table")].pop().rows[0].cells[0].innerText, y: window.HG.PG_Q["players/compare"].y }));
check(/^\d{4}–\d\d$/.test(o.head.trim()), "one season can be chosen instead of the career", o);

// ---------- Trade: the team picker ----------
await go("players/trade");
o = await ev(() => { const H = window.HG, G = H.G, t = G.teams[H.UI.tradeTid]; return { pk: !!document.querySelector('main .pg-head select[data-a="pgpick"][data-k="t"]'), arrows: document.querySelectorAll('main .pg-head [data-a="pgstep"]').length, rec: (document.querySelector("main .pp-trec") || {}).textContent || "", w: t.w, l: t.l, dir: !!document.querySelector("main .of-dir"), name: t.region + " " + t.name }; });
check(o.pk && o.arrows === 2 && o.rec.includes(`${o.w}–${o.l}`) && o.rec.includes(o.name) && /in the (East|West)/.test(o.rec) && o.dir, "the other team is the kit's picker with arrows; its record, place and direction are beside it", o);
await ev(() => { const H = window.HG, G = H.G, them = G.players.filter((p) => p.tid === H.UI.tradeTid); H.UI.tradeB = [them[0].id]; H.render(); });
const t0 = await ev(() => window.HG.UI.tradeTid);
await ev(() => document.querySelector('main .pg-head [data-a="pgstep"][data-d="1"]').click()); await sleep(200); await settle(page);
o = await ev(() => ({ tid: window.HG.UI.tradeTid, b: window.HG.UI.tradeB.length, shown: (document.querySelector("main .pg-head .pk-v") || {}).textContent, ab: window.HG.G.teams[window.HG.UI.tradeTid].ab, me: window.HG.G.userTid }));
check(o.tid !== t0 && o.tid !== o.me && o.b === 0 && o.shown.trim() === o.ab, "the next arrow moves to another team and clears what you asked for from the old one", o);
const pass = await ev(() => { const H = window.HG, G = H.G, p = G.players.find((x) => x.tid >= 0 && x.tid !== G.userTid && x.tid !== H.UI.tradeTid); H.UI.sheet = { k: "player", id: p.id }; H.render(); document.querySelector('.pp-btns [data-a="pptrade"]').click(); return { id: p.id, tid: p.tid }; }); await sleep(200); await settle(page);
o = await ev(() => ({ tid: window.HG.UI.tradeTid, b: window.HG.UI.tradeB, shown: (document.querySelector("main .pg-head .pk-v") || {}).textContent, ab: window.HG.G.teams[window.HG.UI.tradeTid].ab }));
check(o.tid === pass.tid && o.b.join() === String(pass.id) && o.shown.trim() === o.ab, "a team chosen elsewhere (Trade for him) becomes the picker's value, with him ticked", [o, pass]);

// ---------- Free agents: everyone ----------
await go("players/fa");
const fa = await ev(() => window.HG.G.players.filter((p) => p.tid === -1).length);
check((await foot()) === fa && fa > 10, "every free agent is in the list (it used to stop at 80), ten a page", [await foot(), fa]);
await tblSort(page, "ask"); rows = await cells();
const hd = await ev(() => [...document.querySelector("main .tb table").rows[0].cells].map((c) => c.innerText.replace(/[▲▼]/g, "").trim().toUpperCase())), ai = hd.indexOf("ASK"), asks = rows.map((r) => +r[ai].replace(/[$M]/g, ""));
check(ai > 0 && asks.length === 10 && asks.every((v, i) => i === 0 || v >= asks[i - 1]), "Ask sorts cheapest first on the first tap (as the Cheapest chip did)", [hd, asks]);
await tblSort(page, "age"); rows = await cells(); const gi = hd.indexOf("AGE"), ages = rows.map((r) => +r[gi]);
check(gi > 0 && ages.every((v, i) => i === 0 || v >= ages[i - 1]), "Age sorts youngest first (as the Youngest chip did)", ages);
await ev(() => document.querySelector('main [data-a="lpos"][data-l="fa"][data-k="C"]').click()); await sleep(150); await settle(page);
check((await foot()) === (await ev(() => window.HG.G.players.filter((p) => p.tid === -1 && p.pos.includes("C")).length)), "the Show chips still filter by position");
await ev(() => document.querySelector('main [data-a="lpos"][data-l="fa"][data-k=""]').click()); await sleep(150); await settle(page);
await ev(() => document.querySelector('main [data-a="faonly"]').click()); await sleep(150); await settle(page);
o = await ev(() => ({ n: document.querySelectorAll("main .tb table tr[data-a]").length, good: [...document.querySelectorAll("main .tb table tr[data-a]")].every((r) => r.querySelector(".sub.good")) }));
check(o.good, "Only ones I can sign: every row is marked as one you can sign", o);
await ev(() => document.querySelector('main [data-a="faonly"]').click()); await sleep(150); await settle(page);
const someone = await ev(() => window.HG.G.players.filter((p) => p.tid === -1).sort((a, b) => a.ovr - b.ovr)[0].n);
await tblFind(page, someone); await sleep(100); rows = await cells();
check(rows.some((r) => r[0].includes(someone)), "the search box finds a free agent from the bottom of the list", someone);
await tblFind(page, "");

// ---------- words and width ----------
const banned = ["Statistical Feats", "Trading Block", "Frivolities", "Progressive Leaders", "Yearly Leaders", "GM History", "Player Bios", "News Feed", "Jump To", "Dashboard", "Advanced Player Search", "Player Graphs", "Award Races"];
for (const id of ["players/all", "players/hof", "players/watch", "players/compare", "players/trade", "players/fa"]) {
	for (const w of [390, 320]) {
		await page.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true }); await go(id);
		const r = await ev((banned) => ({ wide: document.documentElement.scrollWidth, win: innerWidth, bad: banned.filter((b) => document.body.innerText.toLowerCase().includes(b.toLowerCase())) }), banned);
		check(r.wide <= r.win && !r.bad.length, `${id} at ${w} px: nothing wider than the screen, no borrowed labels`, r);
	}
}

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((x) => "CHECK " + x));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
