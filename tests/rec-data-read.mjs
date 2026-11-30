// The archive, reading it (Stage 28a, archive.js): ARCH's getters answer at once (the value, undefined while it is
// being read, null when nothing is stored) and the screen is drawn again once when what was asked for has arrived;
// archive records do not stay in memory; one player's career, the index of everyone ever, a franchise's players,
// head-to-head, best games, leaders, box scores of past seasons; the plain sheet for a player who has left; and all
// of it in a browser with no IndexedDB (memory only, for the visit).
// node tests/rec-data-read.mjs (server on PORT). Fails on the code before the archive (no ARCH).
import { GAME, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); }, check = (ok, what, extra) => { if (ok) console.log("ok  ", what); else fail(what + (extra === undefined ? "" : ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 320))); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(800);
if (!(await page.evaluate(() => !!(window.HG && window.HG.ARCH)))) { fail("there is no archive (window.HG.ARCH)"); console.log("ERRORS", JSON.stringify(errors)); await browser.close(); process.exit(0); }
const SHOTS = "tests/shots/";

// Two seasons and twenty days, with a trade on day 20 of the first.
const PLAY = () => {
	const HG = window.HG; HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "CHI"));
	const G = HG.G, me = G.userTid; HG.playDays(20, true); const mine = G.log.filter((g) => g.d != null)[3];
	const other = G.teams.find((t) => t.tid !== me).tid, A = G.players.filter((p) => p.tid === me && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[1], B = G.players.filter((p) => p.tid === other && p.s[0] >= 15).sort((a, b) => b.ovr - a.ovr)[1];
	A.exp = B.exp = G.season + 4; G.god = true; HG.UI.tradeTid = other; HG.UI.tradeA = [A.id]; HG.UI.tradeB = [B.id]; HG.UI.tradePA = []; HG.UI.tradePB = []; HG.act("forcetrade", {}); G.god = false;
	HG.UI.sheet = null; HG.autoSeason(); HG.autoSeason(); HG.playDays(20, true); HG.UI.sheet = null; HG.save(true);
	return { A: A.id, B: B.id, me, other, season: HG.G.season, userGame: [mine.d, mine.gi] };
};
const info = await page.evaluate(PLAY); await sleep(900);
// (box scores are written in the background after a save: wait until nothing waits and the database has two seasons' worth)
await page.evaluate(async () => { const HG = window.HG; for (let i = 0; i < 100; i++) { await HG.BX.open(); const n = await new Promise((res) => { if (!HG.BX.db) return res(0); const rq = HG.BX.db.transaction("box").objectStore("box").count(); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(0); }); if (n >= 120 && !HG.BX.pend.size) break; await new Promise((r) => setTimeout(r, 100)); } });
check(info.season === 2018, "two seasons played", info);

// ---------- a new visit: nothing is in memory ----------
await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
const cold = await page.evaluate(async () => {
	const HG = window.HG, K = HG.KEEP, ar = () => [...K.mem.keys()].filter((k) => k.includes("|ar-")).length;
	// (Home may show a Back up button, which holds the archive ready; leave it, and a minute "passes")
	HG.UI.tab = "league"; HG.UI.league = "standings"; HG.UI.sheet = null; HG.render(); await new Promise((r) => setTimeout(r, 300)); K.seen = 0; HG.render(); await new Promise((r) => setTimeout(r, 200));
	const out = { mem0: ar(), hot0: K.hot.size, db: !!K.db };
	HG.UI.tab = "more"; HG.UI.more = "leagues"; HG.render(); await new Promise((r) => setTimeout(r, 700));
	out.mem1 = ar(); out.hot1 = K.hot.has(K.lid(HG.G.id)); out.now1 = K.now(HG.G.id).filter((x) => x[0].startsWith("ar-")).length; out.page = document.querySelector("main").innerText.replace(/\s+/g, " ");
	HG.UI.tab = "league"; HG.render(); await new Promise((r) => setTimeout(r, 100)); out.stillHot = K.hot.size; K.seen = 0; HG.render(); await new Promise((r) => setTimeout(r, 200));
	out.mem2 = ar(); out.hot2 = K.hot.size; out.now2 = K.now(HG.G.id).filter((x) => x[0].startsWith("ar-")).length;
	return out;
});
check(cold.db && cold.mem0 === 0 && cold.hot0 === 0, "with no Back up button on screen the archive is not in memory", cold);
check(cold.hot1 && cold.mem1 >= 14 && cold.now1 === cold.mem1, `on Office > Leagues (Back up now) the open league's archive is held ready: ${cold.mem1} records`, cold);
check(/This league's records/i.test(cold.page) && /MB/.test(cold.page) && /from 2015–16/.test(cold.page), "that page says what the records weigh and since when", cold.page.slice(-260));
check(cold.stillHot === 1 && cold.mem2 === 0 && cold.hot2 === 0 && cold.now2 === 0, "a minute after the button left the screen it is let go again", cold);

// ---------- the read pattern: undefined now, one redraw, then the value ----------
const read = await page.evaluate(async () => {
	const HG = window.HG, A = HG.ARCH, out = {}; let renders = 0; HG.on("render", () => { renders++; });
	await new Promise((r) => setTimeout(r, 300)); const c0 = renders;
	const ask = () => [A.players(2016), A.ratings(2016), A.season(2016), A.games(2016), A.players(2017), A.draft(2016), A.moves(2016), A.news(2016), A.players(1999)];
	out.first = ask().map((v) => (v === undefined ? "u" : v === null ? "n" : "v")).join("");
	await new Promise((r) => setTimeout(r, 500)); out.redraws = renders - c0;
	const got = ask(); out.second = got.map((v) => (v === undefined ? "u" : v === null ? "n" : "v")).join("");
	await new Promise((r) => setTimeout(r, 300)); out.redraws2 = renders - c0;
	out.shapes = { R: got[0].R.length, r: got[0].R[0].length, P: got[1].P[0].length, H: got[1].H[0].length, T: got[2].T[0].length, g: got[3].g.length % 6, nb: got[3].nb.length, picks: got[5].picks.length, tx: got[6].tx.length, news: got[7].length };
	out.live = [A.players(2018).live, A.season(2018).live, A.games(2018).g.length > 0, A.moves(2018).live, A.isLive(2018), A.isLive(2017)];
	out.same = A.players(2016) === got[0]; out.row = A.row(got[0].R[0]);
	out.promise = !!(await A.load("ar-s", 2017)) && (await A.load("ar-s", 1990)) === null;
	out.memAfter = [...HG.KEEP.mem.keys()].filter((k) => k.includes("|ar-")).length; out.cache = A._.c.size;
	return out;
});
check(read.first === "uuuuuuuuu", "asked for the first time, every stored table answers undefined at once", read.first);
check(read.redraws === 1, "the screen is drawn again once when all of them have arrived", read.redraws);
check(read.second === "vvvvvvvvn" && read.redraws2 === read.redraws, "then they answer at once (null for a season that has nothing), with no more redraws", [read.second, read.redraws2]);
check(read.shapes.R > 300 && read.shapes.r === 20 && read.shapes.P === 24 && read.shapes.H === 17 && read.shapes.T === 24 && read.shapes.g === 0 && read.shapes.picks === 60 && read.shapes.tx > 100 && read.shapes.news > 5, "the shapes: stat rows of 20, rating rows of 24, highs of 17, team rows of 24, results six numbers a game", read.shapes);
check(read.live.join() === "true,true,true,true,true,false", "the season under way is answered from the league, in the same shape", read.live);
check(read.same && read.row.pid === read.row.pid && "pts" in read.row && "gs" in read.row && read.promise, "what was read is cached; ARCH.row names a row's numbers; ARCH.load is the same read as a promise", read.row);
check(read.memAfter === 0 && read.cache >= 8, "the records read are in ARCH's cache, not held by the keep store", [read.memAfter, read.cache]);

// ---------- the index, careers, franchises, head-to-head, bests, leaders ----------
const who = await page.evaluate(async (info) => {
	const HG = window.HG, A = HG.ARCH, G = HG.G, out = {}, wait = async (f) => { let v; for (let i = 0; i < 60 && (v = f()) === undefined; i++) await new Promise((r) => setTimeout(r, 30)); return v; };
	out.idx0 = A.index() === undefined; const idx = await wait(() => A.index()); out.idx = idx.size; out.gone = A.gone().length; out.all = idx.size === G.nextId - 1;
	const gone = A.gone().filter((e) => e.why === 1 && e.last === 2016 && e.left === 2016).sort((a, b) => b.c[1] - a.c[1])[0]; out.goneE = { id: gone.id, n: gone.n, why: gone.why, left: gone.left, t: gone.t && gone.t.length, c: gone.c, on: gone.on };
	out.name = [A.name(gone.id) === gone.n, A.name(info.A) === G.players.find((p) => p.id === info.A).n, A.who(987654) === null];
	// the traded player, still in the league
	const c = await wait(() => A.career(info.A)); out.c = c && { rs: c.rs.map((r) => [r.s, r.tot, r.tid, r.ab, r.gs, r.st[0]]), yr: c.yr.map((y) => [y.s, y.ovr, y.pot, y.sal, y.r && y.r.length, y.hi && y.hi.length]), tx: c.tx.filter((x) => x[3] === 5).map((x) => [x[0], x[2], x[5], x[6]]), tot: c.tot.slice(0, 3), hi: c.hi[1], on: c.on, miss: c.miss };
	const p = G.players.find((x) => x.id === info.A); out.ph = p.h.map((x) => [x[0], x[3]]).concat([[G.season, p.s[0]]]); out.cgs = p.cgs;
	// the retired one
	const cg = await wait(() => A.career(gone.id)); out.cg = cg && { rs: cg.rs.map((r) => [r.s, r.ab, r.st[0], r.st[2]]), tx: cg.tx.map((x) => A.TX[x[3]]), yr: cg.yr.length, e: cg.e.n, tot: cg.tot[1] };
	// everyone who ever played for my team
	const fr = await wait(() => A.franchise(info.me)); const a = fr.find((x) => x.id === info.A), b = fr.find((x) => x.id === info.B); out.fr = { n: fr.length, a: a && [a.from, a.to, a.n, a.st[0]], b: b && [b.from, b.to, b.n] };
	let sum = 0; for (const S of [2016, 2017, 2018]) for (const r of (await wait(() => A.players(S))).R) if (r[1] === info.me) sum += r[3]; out.frSum = [fr.reduce((m, x) => m + x.st[0], 0), sum];
	// head-to-head against the league's own all-time count
	const h = await wait(() => A.h2h(info.me, info.other)), lo = Math.min(info.me, info.other), k = G.h2h[lo + "_" + Math.max(info.me, info.other)]; out.h2h = [h.r, info.me === lo ? k : [k[1], k[0]], h.by.length];
	const vs = A.h2h(info.me); out.vs = Object.keys(vs.vs).length; out.vsSum = [Object.values(vs.vs).reduce((m, x) => m + x.r[0], 0), G.teams[info.me].hist.reduce((m, x) => m + x[1], 0) + G.teams[info.me].w];
	// best games and leaders over every season
	const best = A.bests(1), mine = A.bests(1, { tid: info.me }), po = A.bests(1, { po: true }); out.best = [best.length, best[0].v >= best[1].v, best[0].v >= mine[0].v, mine.every((x) => x.tid === info.me), po.length > 0, A.name(best[0].id) !== ""];
	const ld = A.leaders(2); out.ld = ld.map((x) => [x.s, x.rows.length]);
	// the small helpers: results as rows, notable games as objects, a move in words, finding a player who left
	const gr = await wait(() => A.gameRows(2016)), g16 = A.games(2016), nb = A.notable(2016), tr = (await wait(() => A.moves(2016))).tx.find((x) => x[2] === 5 && x[3] === info.A), dr = A.moves(2016).tx.find((x) => x[2] === 1), sg = A.moves(2016).tx.find((x) => x[2] === 2);
	out.help = { rows: gr.length === g16.g.length / 6 && gr[0].i === 0 && gr[1].dk === gr[0].dk && gr[1].i === 1 && A.gameRows(2016) === gr, nb: nb.length === g16.nb.length && nb[0].st.length === 15 && A.whyWords(nb[0].why).length >= 1 && A.name(nb[0].id) !== "", words: [A.txWords(tr, 2016), A.txWords(dr, 2016), A.txWords(sg, 2016)],
		find: A.find(gone.n.split(" ").pop().slice(0, 4)).some((e) => e.id === gone.id) && A.find("zzzz").length === 0 && A.find(gone.n.toUpperCase())[0].id === gone.id, day: [A.dayName(0), A.dayName(999), A.dayName(1003), A.dayName(2000), A.dayName(2001), A.dayName(2107)] };
	return out;
}, info);
check(who.idx0 && who.all && who.gone > 60, `the index: undefined at first, then everyone ever (${who.idx} players, ${who.gone} of them gone)`, who);
check(who.goneE.why === 1 && who.goneE.left === 2016 && who.goneE.t === 18 && !who.goneE.on && who.name.every(Boolean), "a retired player's entry; names at once; null for an id the league never had", [who.goneE, who.name]);
{
	const c = who.c, s16 = c.rs.filter((r) => r[0] === 2016);
	check(s16.length === 3 && s16[0][1] === 1 && s16[1][2] === info.me && s16[2][2] === info.other && s16[0][5] === s16[1][5] + s16[2][5] && s16[1][3] === "CHI", "the traded player's 2015-16: his total first, then each team with its abbreviation", s16);
	check(c.rs.some((r) => r[0] === 2018) && c.tot[1] === who.ph.reduce((m, x) => m + x[1], 0) && c.tot[0] === who.cgs + (c.rs.find((r) => r[0] === 2018) || [0, 0, 0, 0, 0])[4], "his career runs to the season under way; games and games started add up", [c.tot, who.ph, who.cgs]);
	check(c.yr.length >= 2 && c.yr[0][4] === 17 && c.yr[0][5] === 15 && c.yr[0][3] > 0 && c.hi && c.hi[0] > 0, "each season has his ratings, salary and best games; career highs carry the season", [c.yr, c.hi]);
	check(c.tx.length === 1 && c.tx[0][0] === 2016 && c.tx[0][1] === 20, "his moves: the trade, in 2015-16, on day 20", c.tx);
}
check(who.cg.rs.length === 1 && who.cg.rs[0][0] === 2016 && who.cg.tx.includes("retired") && who.cg.tot === who.cg.rs[0][2], "the retired player's career: his season here and his retirement", who.cg);
check(who.fr.n >= 10 && who.fr.a && who.fr.a[0] === 2016 && who.fr.a[1] === 2016 && who.fr.b && who.fr.b[1] >= 2016 && who.frSum[0] === who.frSum[1], `a franchise's players all-time: ${who.fr.n}, their games add up to the season tables`, [who.fr, who.frSum]);
check(who.h2h[0].join() === who.h2h[1].join() && who.h2h[2] >= 2 && who.vs === 29 && who.vsSum[0] === who.vsSum[1], "head-to-head equals the league's own count, by season and against every team", [who.h2h, who.vs, who.vsSum]);
check(who.best.every(Boolean) && who.best[0] === 10 && who.ld.length === 3 && who.ld.every((x) => x[1] === 10), "best single games (league, a team, the playoffs) and each season's ten leaders", [who.best, who.ld]);
check(who.help.rows && who.help.nb && who.help.find && /^Traded from CHI to [A-Z]{2,3}$/.test(who.help.words[0]) && /^Drafted \d+(st|nd|rd|th) by [A-Z]{2,3}$/.test(who.help.words[1]) && /^Signed with [A-Z]{2,3}: \$[\d.]+M a year for \d years?$/.test(who.help.words[2]) && who.help.day.join("|") === "Day 1|Play-in|Playoffs, day 3|After the season|Draft|Free agency, day 7", "helpers: results as rows, notable games, a move in plain words, the day in words, finding a player who left by name", who.help);

// ---------- box scores of past seasons ----------
const box = await page.evaluate(async (info) => {
	const HG = window.HG, A = HG.ARCH, G = HG.G, out = {}, wait = async (f) => { let v; for (let i = 0; i < 80 && (v = f()) === undefined; i++) await new Promise((r) => setTimeout(r, 30)); return v; };
	// last season: every game is still in the box database
	const g17 = (await wait(() => A.games(2017))).g; out.first17 = A.box(2017, g17[0], 0) === undefined;
	const b17 = await wait(() => A.box(2017, g17[0], 0)); out.b17 = b17 && [b17.h === g17[1] && b17.a === g17[2] && b17.hs === g17[3], b17.b[0].length >= 8, typeof b17.b[0][0][0] === "string" && b17.b[0][0].length === 18];
	// two seasons back: the user's games, the Finals and the notable games only
	const mine = await wait(() => A.box(2016, info.userGame[0], info.userGame[1])); out.mine = mine && [mine.b[0].reduce((m, r) => m + r[2], 0) === mine.hs, mine.b[1].reduce((m, r) => m + r[2], 0) === mine.as, mine.b[0].every((r) => typeof r[0] === "string" && r[0].length > 2 && !/^Player \d/.test(r[0]) && r.length === 18), mine.why & 1];
	const g16 = (await wait(() => A.games(2016))), kept = new Set((await A.load("ar-b", 2016)).b.map((x) => x[0] + ":" + x[1])); let day = -1, gi = -1; const perDay = {};
	for (let i = 0; i < g16.g.length; i += 6) { const dk = g16.g[i], n = (perDay[dk] = (perDay[dk] || 0) + 1) - 1; if (day < 0 && !kept.has(dk + ":" + n)) { day = dk; gi = n; } }
	out.other = await wait(() => A.box(2016, day, gi));
	const nb = g16.nb[0], nbBox = await wait(() => A.box(2016, nb[0], nb[1])); out.nb = nbBox && [...nbBox.b[0], ...nbBox.b[1]].some((r) => r[17] === nb[2] && r[2] === nb[11]);
	// game logs
	const p = G.players.filter((x) => x.tid === info.me && (x.h || []).some((y) => y[0] === 2017 && y[1] === "CHI") && (x.h || []).some((y) => y[0] === 2016 && y[1] === "CHI")).sort((a, b) => b.ovr - a.ovr).find((x) => x.id !== info.B);
	const l17 = await wait(() => A.gameLog(p.id, 2017)), l16 = await wait(() => A.gameLog(p.id, 2016));
	const gp = (S, rows) => rows.filter((r) => r[0] === p.id).reduce((m, r) => m + r[3], 0), P17 = await wait(() => A.players(2017)), P16 = await wait(() => A.players(2016));
	out.log = [l17.length, gp(2017, P17.R) + gp(2017, P17.O), l16.length, gp(2016, P16.R) + gp(2016, P16.O), l17[0].r[17] === p.id, l17[0].dk >= l17[l17.length - 1].dk];
	return out;
}, info);
check(box.first17 && box.b17 && box.b17.every(Boolean), "last season's box scores open (read from the box database)", box);
check(box.mine && box.mine.every(Boolean), "two seasons back, a game of the user's team still opens, with names and the right score", box.mine);
check(box.other === null && box.nb === true, "a game that was not kept answers null; a notable game opens and shows the line that made it notable", [box.other, box.nb]);
check(box.log[0] >= box.log[1] && box.log[0] <= box.log[1] + 2 && box.log[2] >= box.log[3] && box.log[2] <= box.log[3] + 2 && box.log[4] && box.log[5], "a player's game log: all of last season, and his games for the user's team two seasons back", box.log);

// ---------- the plain sheet for a player who has left (the read pattern on a real screen) ----------
await page.reload({ waitUntil: "networkidle2" }); await sleep(700);
const sheet = await page.evaluate(async (id) => {
	const HG = window.HG; HG.UI.tab = "league"; HG.UI.sheet = null; HG.render(); await new Promise((r) => setTimeout(r, 200));
	HG.act("player", { id: String(id) }); HG.render();
	const first = document.querySelector(".sheet") ? document.querySelector(".sheet").textContent : "";
	for (let i = 0; i < 60 && !document.querySelector(".sheet table"); i++) await new Promise((r) => setTimeout(r, 50));
	const el = document.querySelector(".sheet"); return { first, text: el ? el.textContent.replace(/\s+/g, " ") : "", rows: el ? el.querySelectorAll("table tr").length : 0, wide: document.documentElement.scrollWidth, close: !!document.querySelector('.sheet [data-a="close"]') };
}, who.goneE.id);
check(/Loading/.test(sheet.first), "opened in a new visit, the sheet says Loading at once", sheet.first.slice(0, 80));
check(sheet.text.includes(who.goneE.n) && /Retired after 2015–16/.test(sheet.text) && /Career: [\d,]+ games/.test(sheet.text) && sheet.rows >= 2 && /2015–16/.test(sheet.text) && sheet.close, "then draws itself: name, why he left, career line, his seasons", sheet.text.slice(0, 300));
check(sheet.wide <= 390, "nothing wider than the phone", sheet.wide);
await settle(page); await page.screenshot({ path: SHOTS + "rec-data-gone-light.png" });
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await sleep(300); await page.screenshot({ path: SHOTS + "rec-data-gone-dark.png" });
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
const unknown = await page.evaluate(() => { const HG = window.HG; HG.UI.sheet = { k: "player", id: 987654 }; HG.render(); return new Promise((res) => setTimeout(() => res((document.querySelector(".sheet") || { textContent: "NO SHEET" }).textContent), 400)); });
check(/not in the league's records/.test(unknown), "an id the league never had gets a plain line, not a dead tap", unknown.slice(0, 120));
// a player who retires while his page is open keeps a page
const live = await page.evaluate(async () => {
	const HG = window.HG, G = HG.G, p = G.players.filter((x) => x.tid >= 0).sort((a, b) => a.born - b.born)[0]; p.born = G.season - 46; // (45 or older always retires)
	HG.UI.sheet = { k: "player", id: p.id }; HG.render(); const before = document.querySelector(".sheet").textContent.includes(p.n);
	HG.playDays(999, true); HG.playPlayoffs("all"); HG.UI.sheet = { k: "player", id: p.id }; HG.render(); await new Promise((r) => setTimeout(r, 500));
	return { before, gone: !HG.G.players.some((x) => x.id === p.id), text: (document.querySelector(".sheet") || { textContent: "NO SHEET" }).textContent.replace(/\s+/g, " ").slice(0, 200), n: p.n };
});
check(live.before && live.gone && live.text.includes(live.n) && /Retired after 2017–18/.test(live.text), "a player who retires keeps a page: the same tap now opens the archive's sheet", live);

// ---------- a browser with no IndexedDB: memory only, the visit still works ----------
{
	const ctx = await browser.createBrowserContext(), p2 = await ctx.newPage(); await p2.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); watchErrors(p2, errors, { prefix: "[no database] " });
	await p2.evaluateOnNewDocument(() => { Object.defineProperty(window, "indexedDB", { value: { open: () => ({}) } }); });
	await p2.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	const r = await p2.evaluate(async () => {
		const HG = window.HG, A = HG.ARCH; HG.newGame(2016, 3); HG.autoSeason(); HG.playDays(5, true); await new Promise((r) => setTimeout(r, 2600));
		const wait = async (f) => { let v; for (let i = 0; i < 60 && (v = f()) === undefined; i++) await new Promise((r) => setTimeout(r, 30)); return v; };
		const p = await wait(() => A.players(2016)), s = await wait(() => A.season(2016)), idx = await wait(() => A.index()), gone = A.gone().find((e) => e.why === 1 && e.last === 2016), c = await wait(() => A.career(gone.id)), x = await wait(() => A.get("ar-x", 2016));
		const b = await wait(() => A.get("ar-b", 2016)), box = b && b.b.length ? await wait(() => A.box(2016, b.b[0][0], b.b[0][1])) : null;
		HG.UI.sheet = { k: "player", id: gone.id }; HG.render(); await new Promise((r) => setTimeout(r, 300));
		return { db: !!HG.KEEP.db, R: p && p.R.length, T: s && s.T.length, idx: idx && idx.size, all: idx && idx.size === HG.G.nextId - 1, c: c && c.rs.length, x: x && x.x.length, box: !!(box && box.b), sheet: (document.querySelector(".sheet") || { textContent: "" }).textContent.includes(gone.n), mem: [...HG.KEEP.mem.keys()].filter((k) => k.includes("|ar-")).length };
	});
	check(!r.db && r.R > 300 && r.T === 30 && r.all && r.c >= 1 && r.x > 20 && r.box && r.sheet && r.mem >= 8, "without IndexedDB the archive works from memory for the visit (tables, index, a career, a kept box score, the sheet)", r);
	await ctx.close();
}
// ---------- the league is put back to an earlier day (a refused save, then a reload): records from the lost future are ignored ----------
{
	const ctx = await browser.createBrowserContext(), p3 = await ctx.newPage(); await p3.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); watchErrors(p3, errors, { prefix: "[put back] " });
	await p3.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await p3.evaluate(async () => { const HG = window.HG; HG.newGame(2016, 5); HG.playDays(30, true); HG.save(true); const early = localStorage.getItem("hardwoodgm1"); HG.autoSeason(); HG.playDays(3, true); HG.save(true); await new Promise((r) => setTimeout(r, 600)); localStorage.setItem("hardwoodgm1", early); });
	await p3.reload({ waitUntil: "networkidle2" }); await sleep(800);
	const r = await p3.evaluate(async () => {
		const HG = window.HG, A = HG.ARCH, G = HG.G, keys = await HG.KEEP.tx("readonly", (st) => st.getAllKeys(), []);
		const out = { day: G.day, season: G.season, stored: keys.filter((k) => String(k).includes("|ar-")).length, seasons: A.seasons().map((x) => [x.s, x.live ? 1 : 0]), all: (await A.allLoad("ar-s")).length, p: await A.load("ar-p", 2016), t: await A.load("ar-t", 2016), live: A.players(2016).live };
		const idx = await A.indexLoad(); out.gone = A.gone().length; out.idx = idx.size === G.nextId - 1; out.fr = (await (async () => { let f; for (let i = 0; i < 40 && (f = A.franchise(G.userTid)) === undefined; i++) await new Promise((r) => setTimeout(r, 30)); return f; })()).every((x) => x.from === 2016 && x.st[0] <= 30);
		HG.autoSeason(); await new Promise((r) => setTimeout(r, 400)); const p = await A.load("ar-p", 2016); out.after = [HG.G.ar.last, p && p.part, p && p.R.length > 300, A.seasons().map((x) => x.s).join()];
		return out;
	});
	check(r.day === 30 && r.season === 2016 && r.stored >= 8 && JSON.stringify(r.seasons) === "[[2016,1]]" && r.all === 0 && r.p === null && r.t === null && r.live && r.gone === 0 && r.idx && r.fr, "a league put back to day 30 ignores the records of the season it had finished before (nobody is listed as gone, no season as archived)", { ...r, p: !!r.p, t: !!r.t });
	check(r.after[0] === 2016 && r.after[1] === 0 && r.after[2] && r.after[3] === "2017,2016", "and writes them again when it gets there", r.after);
	await ctx.close();
}
console.log("ERRORS", JSON.stringify(errors.slice(0, 8))); await browser.close();
