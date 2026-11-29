// Playoff series preview with the game's odds (C6) and the series story (C8).
// C6: the odds math (exact from the current score with the playoff home-court order); 400 practice games run in chunks
// and change nothing in the league; the odds and the pick shown are the ones sent; the preview is drawn with the first
// paragraph and Read more; League > Playoffs lists every live series, yours first; a preview can be kept.
// C8: when your series ends, Home and League > Playoffs offer its story; the game's player of the series (Finals MVP
// formula over the series' box scores) and turning point are shown and sent; without box scores it uses scores only.
import fs from "node:fs";
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, openCard } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "tests/shots"; fs.mkdirSync(SHOTS, { recursive: true });
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []), fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
// Tap an element once it is there (the machine may be busy: other test runs share it).
const tap = async (sel, ms = 15000) => { const t0 = Date.now(); for (;;) { const ok = await ev((sel) => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel); if (ok || Date.now() - t0 > ms) return ok; await sleep(100); } };
const until = async (fn, ms = 15000) => { const t0 = Date.now(); for (;;) { const v = await ev(fn); if (v || Date.now() - t0 > ms) return v; await sleep(100); } };
const PREVIEW = "Warriors start as favourites\nThe first paragraph says where each side has the edge.\nThe second paragraph is about who to watch.\nThe third is about the plans.";
const STORY = "How the series was won\nIt went the distance in the scorebook.\nThe turning point came as the game said.\nAnd that was that.";
const stub = await stubClaude(page, (c) => c.kind === "series" ? { stream: PREVIEW } : c.kind === "seriesstory" ? { stream: STORY } : null);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);

// ---------- the odds math ----------
const m = await ev(() => {
	const f = window.STORIES.stSeriesOdds, sum = (o) => Object.values(o.dist).reduce((a, b) => a + b, 0);
	const even = f({ a: 0, b: 1, wa: 0, wb: 0, n: 4 }, 0, .5, .5), up3 = f({ a: 0, b: 1, wa: 3, wb: 0, n: 4 }, 0, .5, .5), lop = f({ a: 0, b: 1, wa: 0, wb: 0, n: 4 }, 1, .7, .6), bo3 = f({ a: 0, b: 1, wa: 0, wb: 0, n: 2 }, 0, 1, 0);
	return { even: even.pa, in4: even.dist["0:4"], s1: sum(even), up3: up3.pa, lopA: lop.pa, lopFav: lop.fav, s2: sum(lop), bo3: bo3.pa };
});
console.log("odds math:", JSON.stringify(m));
check(Math.abs(m.even - .5) < 1e-9 && Math.abs(m.in4 - 1 / 16) < 1e-9 && Math.abs(m.s1 - 1) < 1e-9, "a coin-flip series is 50% and a sweep 1 in 16");
check(Math.abs(m.up3 - (1 - .5 ** 4)) < 1e-9, "from 3-0 up it is 1 - 1/16");
check(m.lopFav === 1 && m.lopA < .5 && Math.abs(m.s2 - 1) < 1e-9, "the better team is the favourite and every result adds up to 1");
check(Math.abs(m.bo3 - 1) < 1e-9, "best of three uses its own home order (the better team hosts games 1 and 3)", String(m.bo3));

// ---------- a season to the playoffs ----------
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(999); H.UI.tab = "home"; H.UI.sheet = null; H.render(); });
check(await ev(() => window.HG.G.phase === "playoffs" && window.HG.G.po.series.some((x) => x.a === window.HG.G.userTid || x.b === window.HG.G.userTid)), "Golden State are in the playoffs");
await until(() => !!document.querySelector('[data-hc="series"]')); await openCard(page, "series");
check(await until(() => !!document.querySelector('[data-a="stser"]')), "Home offers your series preview");
const before = await ev(() => { const G = window.HG.G; return JSON.stringify([G.players.reduce((a, p) => a + p.s[2] + (p.ps ? p.ps[2] : 0), 0), G.teams.map((t) => t.w + "-" + t.l).join(), Object.keys(G.sc).length, G.log.length, window.HG.BX.mem.size]); });
const t0 = Date.now();
await tap('[data-a="stser"]');
const prog = await until(() => /Playing the series out/.test((document.querySelector(".sheet") || {}).innerText || ""), 3000);
check(prog, "while the practice games run, the sheet says so");
check(await until(() => /The game's odds/.test((document.querySelector(".sheet") || {}).innerText || ""), 30000), "the odds appear");
console.log("400 practice games took about", Date.now() - t0, "ms");
const after = await ev(() => { const G = window.HG.G; return JSON.stringify([G.players.reduce((a, p) => a + p.s[2] + (p.ps ? p.ps[2] : 0), 0), G.teams.map((t) => t.w + "-" + t.l).join(), Object.keys(G.sc).length, G.log.length, window.HG.BX.mem.size]); });
check(before === after, "the practice games change nothing in the league");
const odds = await ev(() => { const H = window.HG, G = H.G, x = G.po.series.find((y) => y.a === G.userTid || y.b === G.userTid), o = Object.values(window.STORIES.ST.odds)[0]; return { n: o.n, pa: o.pa, fav: o.fav, likely: o.likely, text: document.querySelector(".sheet .st-facts").innerText, a: x.a, b: x.b }; });
console.log("odds:", JSON.stringify(odds));
check(odds.n === 400 && odds.pa > 0 && odds.pa < 1 && odds.likely.w === odds.fav, "400 practice games; the pick is the favourite's most likely result");
await page.screenshot({ path: SHOTS + "/stories-series-odds.png" });

// ---------- the preview ----------
await tap('.sheet [data-a="ai"][data-k^="series:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="series:"] details')), "the preview arrives");
const f = stub.last().facts;
console.log("facts:", JSON.stringify({ ...f, teams: f.teams.map((t) => ({ n: t.n, players: t.players.length, ranks: t.ranks, plan: t.plan })) }).slice(0, 700));
const shown = odds.text.match(/The game's odds: ([^\n]+)/)[1].trim(), pick = (odds.text.match(/Most likely: ([^.]+)\./) || [])[1];
check(f.odds === shown && f.pick === pick, "the odds and pick sent are the ones shown", `${f.odds} / ${shown} · ${f.pick} / ${pick}`);
check(f.teams.length === 2 && f.teams.every((t) => t.players.length >= 7 && /three-point shooting \d+/.test(t.ranks) && t.plan && t.style) && f.teams.filter((t) => t.me).length === 1, "both rotations, scouting ranks, styles and plans");
check(f.round === "First round" && f.best === 7 && f.home && JSON.stringify(stub.last().body).length < 15000, "round, best of seven, home court; fits the size limit");
const pv = await ev(() => { const b = document.querySelector('.sheet [data-aikey^="series:"] .recap'); return { head: b.querySelector("b").textContent, open: [...b.children].filter((e) => e.tagName === "P" && !e.classList.contains("note")).length, more: (b.querySelector("details summary") || {}).textContent, closed: !b.querySelector("details").open }; });
check(pv.head === "Warriors start as favourites" && pv.open === 1 && pv.more === "Read more" && pv.closed, "the headline and first paragraph, then Read more", JSON.stringify(pv));
await page.screenshot({ path: SHOTS + "/stories-series-preview.png" });
await tap('.sheet [data-aikey^="series:"] [data-a="stkeep"]'); await sleep(200);
const kp = await ev(async () => { const rows = await window.HG.KEEP.list("scrap"); return rows.map((r) => r.value).find((v) => v.kind === "series"); });
check(kp && /the game's odds: /.test(kp.about) && /most likely/.test(kp.about), "a kept preview keeps the game's odds with it", kp && kp.about);

// ---------- League > Playoffs ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "league"; H.UI.league = "playoffs"; H.render(); }); await sleep(200);
const lp = await ev(() => [...document.querySelectorAll('.st-row[data-a="stser"]')].map((b) => ({ me: b.classList.contains("me"), t: b.innerText.replace(/\n/g, " / ") })));
console.log("playoffs tab:", JSON.stringify(lp.slice(0, 2)));
check(lp.length === 8 && lp[0].me && /The game's odds/.test(lp[0].t), "League > Playoffs lists all eight first-round series, yours first with its odds");
check(await ev(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll at 390 px");
await page.screenshot({ path: SHOTS + "/stories-series-tab.png", fullPage: true });

// ---------- your series ends: its story ----------
const done = await ev(() => { const H = window.HG; let n = 0; while (n++ < 20 && !window.STORIES.stMine().length) H.playPlayoffs("day"); const x = window.STORIES.stMine().slice(-1)[0]; H.UI.tab = "home"; H.UI.sheet = null; H.render(); return x; });
console.log("series over:", JSON.stringify(done));
check(done && (done.wa === 4 || done.wb === 4), "your first-round series is over");
// (when yours was the last series of the round to finish, the next round starts the same day and Home shows that live
// series instead; the story is then in League > Playoffs, "Your series stories")
const nextLive = await ev(() => { const G = window.HG.G; return G.phase === "playoffs" && G.po.series.some((y) => (y.a === G.userTid || y.b === G.userTid) && y.wa < (y.n || 4) && y.wb < (y.n || 4)); });
if (!nextLive) {
	await until(() => !!document.querySelector('[data-hc="series"]')); await openCard(page, "series");
	check(await until(() => !!document.querySelector('[data-a="ststory"]')), "Home offers the story of the series");
} else {
	console.log("the next round started the same day: the story is in League > Playoffs");
	await ev(() => { const H = window.HG; H.UI.tab = "league"; H.UI.league = "playoffs"; H.render(); });
	check(await until(() => !!document.querySelector('[data-a="ststory"]')), "League > Playoffs offers the story of the series (Home shows the next live series)");
}
await tap('[data-a="ststory"]');
check(await until(() => !!document.querySelector('.sheet [data-a="ai"][data-k^="seriesstory:"]')), "the story sheet opens with the games and the game's facts");
await until(() => !!document.querySelector(".sheet .st-facts"));
const sh = await ev(() => { const s = document.querySelector(".sheet"), f = s && s.querySelector(".st-facts"); return { games: s ? s.querySelectorAll('[data-a="gbox"]').length : 0, text: f ? f.innerText : "" }; });
console.log("story facts box:", JSON.stringify(sh));
check(sh.games === done.wa + done.wb && /Player of the series/i.test(sh.text) && /Turning point/i.test(sh.text), "every game is listed, with the player of the series and the turning point");
await tap('.sheet [data-a="ai"][data-k^="seriesstory:"]');
check(await until(() => !!document.querySelector('.sheet [data-aikey^="seriesstory:"] [data-a="stkeep"]')), "the story arrives with a Keep button");
const g = stub.last().facts, W = done.wa > done.wb ? done.a : done.b;
const wab = await ev((W) => window.HG.G.teams[W].ab, W);
console.log("story facts:", JSON.stringify({ ...g, games: g.games.length, g1: g.games[0] }).slice(0, 700));
check(g.games.length === done.wa + done.wb && g.games.every((x) => x.top.length === 2 && x.score) && g.boxes === true, "facts: every game's score and top scorers from the box scores");
check(g.pos && g.pos.t === wab && /pts, .* a game over \d game/.test(g.pos.line) && g.turning.length > 20, "facts: the game's player of the series (a winner) and turning point", JSON.stringify(g.pos) + " " + g.turning);
check(/^the game gave .*most likely/.test(g.odds) && g.yours === (W === (await ev(() => window.HG.G.userTid)) ? "won" : "lost"), "facts: the odds the game gave before the series, and whether you won");
check(g.games.some((x) => /^you /.test(x.plan)), "facts: your game plans");
await page.screenshot({ path: SHOTS + "/stories-series-story.png" });
await tap('.sheet [data-aikey^="seriesstory:"] [data-a="stkeep"]'); await sleep(200);
const ks = await ev(async () => { const rows = await window.HG.KEEP.list("scrap"); return rows.map((r) => r.value).find((v) => v.kind === "seriesstory"); });
check(ks && ks.data && /\(the game|,/.test(ks.data.pos) && ks.data.turning && / beat /.test(ks.about), "a kept story keeps the player of the series and the turning point", ks && JSON.stringify({ about: ks.about, pos: ks.data.pos }));
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "league"; H.UI.league = "playoffs"; H.render(); }); await sleep(150);
check(await ev(() => !!document.querySelector('.st-row[data-a="ststory"]')), "League > Playoffs lists your series stories");

// ---------- without box scores ----------
const nob = await ev(() => { const H = window.HG, x = window.STORIES.stMine().slice(-1)[0]; H.BX.mem.clear(); const f = H.AIF.seriesstory(`seriesstory:${H.G.season}:${x.r}:${x.a}:${x.b}`); return { pos: f.pos, boxes: f.boxes, games: f.games.length, top: f.games[0].top.length, turning: f.turning }; });
check(nob.pos === null && nob.boxes === false && nob.games === done.wa + done.wb && nob.top === 0 && nob.turning.length > 10, "without box scores: scores only, no player of the series", JSON.stringify(nob));

console.log("calls:", stub.kinds().join(","));
console.log(fails.length ? `FAILED: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push("CHECKS " + fails.join("; "));
console.log("ERRORS", JSON.stringify(errors));
await browser.close();
process.exit(fails.length ? 1 : 0);
