// Stage 31: League > Standings, Playoffs, Scores and Power rankings for any season. A 2016 league auto-played two
// seasons and 40 days into the third, then on into its playoffs. Every number is recounted another way: each team's own
// history (t.hist), G.poHist, G.history, the raw results and season records of the archive read here (ar-g, ar-s), and
// this season's scores (G.sc) and box scores.
import { GAME, launch, phonePage, watchErrors, sleep, settle, pickSet } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; for (const k of Object.keys(H.PG_Q)) delete H.PG_Q[k]; H.go(id, q); window.scrollTo(0, 0); }, id, q || {}); await ready(); };
const allRows = () => ev(() => { for (const s of document.querySelectorAll('main select[data-a="tbper"]')) if (s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });
// Every kit table on the page: { title, heads, rows: [{ cells, tid, cls }] }.
const tables = () => ev(() => [...document.querySelectorAll("main .tb")].map((t) => { const sec = t.closest("section"), h = sec && sec.querySelector("h2"); return { title: h ? h.innerText : "", heads: [...t.querySelectorAll("th")].map((x) => x.innerText.replace(/[▲▼]/g, "").trim().toUpperCase()), rows: [...t.querySelectorAll("table tr")].slice(1).map((r) => ({ cells: [...r.children].map((c) => c.innerText.replace(/\s+/g, " ").trim()), tid: +r.dataset.tid, cls: r.className })) }; }));

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.autoSeason(); H.autoSeason(); H.playDays(40, true); H.UI.sheet = null; H.save(true); });
await settle(page);
// The raw records of 2016-17, counted here.
const raw = await ev(async () => {
	const H = window.HG, G = H.G, A = H.ARCH, S = 2017, s = await A.load("ar-s", S), g = await A.load("ar-g", S), out = { S, teams: {}, games: [], days: [], ser: G.poHist.l.filter((r) => r[0] === S), fmvp: G.history.find((h) => h.s === S).fmvp, user: s.user[0], nb: g.nb.map((x) => x[0] + ":" + x[1]) };
	for (let k = 0; k < g.g.length; k += 6) out.games.push(g.g.slice(k, k + 6));
	const seen = []; let last = null, i = 0; for (const x of out.games) { i = x[0] === last ? i + 1 : 0; last = x[0]; x.push(i); if (!seen.includes(x[0])) seen.push(x[0]); }
	out.days = seen;
	for (const t of G.teams) { const h = t.hist.find((r) => r[0] === S), T = s.T.find((r) => r[0] === t.tid); out.teams[t.tid] = { ab: T[1], w: h[1], l: h[2], round: h[3], cid: T[4], pf: T[10], pa: T[11], dv: T[5] }; }
	// home and road records, last ten and streak, from the raw results of the regular season
	for (const t of Object.keys(out.teams)) { const o = out.teams[t], seq = []; o.hw = o.hl = o.aw = o.al = 0; for (const x of out.games) { if (x[0] >= 999) continue; if (x[1] === +t) { if (x[3] > x[4]) o.hw++; else o.hl++; seq.push(x[3] > x[4] ? 1 : 0); } else if (x[2] === +t) { if (x[4] > x[3]) o.aw++; else o.al++; seq.push(x[4] > x[3] ? 1 : 0); } } const q = seq.slice(-10), w = q.reduce((a, b) => a + b, 0); o.l10 = `${w}–${q.length - w}`; let n = 0; for (let k = seq.length - 1; k >= 0 && seq[k] === seq[seq.length - 1]; k--) n++; o.strk = (seq[seq.length - 1] ? "W" : "L") + n; }
	return out;
});

// ---------- Standings of a past season ----------
await go("league/standings", { s: 2017 });
let T = await tables();
check(T.length === 2 && /EASTERN/.test(T[0].title) && T[0].rows.length + T[1].rows.length === 30, "2016-17 by conference: two tables, thirty teams", JSON.stringify(T.map((x) => x.title + ":" + x.rows.length)));
const col = (t, h) => t.heads.indexOf(h);
let bad = [];
for (const t of T) for (const r of t.rows) { const o = raw.teams[r.tid]; if (!o) { bad.push("no team " + r.tid); continue; } const c = (h) => r.cells[col(t, h)]; if (+c("W") !== o.w || +c("L") !== o.l || c("HOME") !== `${o.hw}–${o.hl}` || c("ROAD") !== `${o.aw}–${o.al}` || c("L10") !== o.l10 || c("STRK") !== o.strk || c("PTS") !== (o.pf / (o.w + o.l)).toFixed(1)) bad.push([o.ab, r.cells.join(" ")]); }
check(!bad.length && T[0].heads.includes("CONF"), "every team's wins and losses (its own history), home and road records, last ten and streak (counted here from the raw results) and points a game", JSON.stringify(bad.slice(0, 3)));
const order = T.every((t) => t.rows.every((r, i) => i === 0 || raw.teams[t.rows[i - 1].tid].w / (raw.teams[t.rows[i - 1].tid].w + raw.teams[t.rows[i - 1].tid].l) >= raw.teams[r.tid].w / (raw.teams[r.tid].w + raw.teams[r.tid].l)));
const cut = T.map((t) => t.rows.findIndex((r) => /\bcut\b/.test(r.cls)) + 1), po = T.map((t) => t.rows.filter((r) => raw.teams[r.tid].round > 0).length);
check(order && cut.join() === po.join() && T.every((t) => t.rows.slice(0, cut[0]).every((r) => raw.teams[r.tid].round > 0)), "in the order of that season, with the playoff line under its playoff teams", JSON.stringify({ cut, po }));
await pickSet(page, "g", "div"); await ready(); T = await tables();
check(T.length === 6 && T.every((t) => t.rows.length === 5 && new Set(t.rows.map((r) => raw.teams[r.tid].dv)).size === 1) && T[0].heads.includes("DIV"), "by division: six divisions of five, as that season had them", JSON.stringify(T.map((t) => t.title + ":" + t.rows.length)));
await pickSet(page, "g", "all"); await ready(); T = await tables();
check(T.length === 1 && T[0].rows.length === 30, "the whole league in one table");
// The season under way, as before: the league's own standings.
await go("league/standings"); T = await tables();
const now = await ev(() => { const H = window.HG, G = H.G; return [0, 1].map((c) => G.teams.filter((t) => t.cid === c).sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l) || (b.pf - b.pa) - (a.pf - a.pa)).map((t) => `${t.ab} ${t.w} ${t.l}`)); });
check(T.length === 2 && T.every((t, i) => t.rows.map((r) => `${r.cells[0].split(" ").pop()} ${r.cells[col(t, "W")]} ${r.cells[col(t, "L")]}`).join() === now[i].join()), "the season under way: the league's own standings, in order", JSON.stringify(T[0].rows.slice(0, 2).map((r) => r.cells.slice(0, 3))));
check(await ev(() => /2017–18/.test(document.querySelector(".pg-head").innerText) && !!document.querySelector('main select[data-a="pgpick"][data-k="s"]')), "a season picker on Standings");

// ---------- Playoffs of a past season ----------
await go("league/playoffs", { s: 2017 });
const sers = await ev(() => [...document.querySelectorAll("main .lp-ser")].map((x) => { const ls = [...x.querySelectorAll('.lp-st .lk.team[data-a="viewteam"]')].map((b) => +b.dataset.tid); return { a: ls[0], b: ls[1], sc: x.querySelector(".lp-sc").innerText, k: x.querySelector('[data-a="lpser"]').dataset.k }; }));
bad = raw.ser.filter((r) => !sers.some((x) => (x.a === r[2] && x.b === r[3] && x.sc === `${r[4]}–${r[5]}`) || (x.a === r[3] && x.b === r[2] && x.sc === `${r[5]}–${r[4]}`)));
check(sers.length === raw.ser.length && sers.length === 15 && !bad.length, "every series of 2016-17 with its score (G.poHist)", JSON.stringify({ n: sers.length, bad: bad.slice(0, 2) }));
const fm = await ev(() => document.querySelector("main").innerText.match(/Finals MVP: ([^\n]+)/));
check(fm && fm[1].startsWith(raw.fmvp), "the Finals MVP (G.history)", JSON.stringify([fm && fm[1], raw.fmvp]));
await ev(() => { const H = window.HG; for (const b of document.querySelectorAll('main [data-a="lpser"]')) H.LP.ser[b.dataset.k] = true; H.UI.keepScroll = true; H.render(); }); await ready();
// each series' games: as many as its wins add up to, and the wins of each side in its games equal the series score
const games = await ev(() => [...document.querySelectorAll("main .lp-ser")].map((x) => [...x.querySelectorAll(".lp-games > div")].map((d) => ({ t: d.innerText.replace(/\s+/g, " "), a: d.dataset.a, d: +d.dataset.d, i: +d.dataset.i, s: +d.dataset.s }))));
const opened = await ev(() => document.querySelectorAll("main .lp-games").length);
bad = [];
sers.forEach((x, k) => { const gs = games[k] || [], tot = x.sc.split("–").map(Number); if (gs.length !== tot[0] + tot[1]) bad.push([x.sc, gs.length]); for (const g of gs) { const r = raw.games.find((y) => y[0] === g.d && y[6] === g.i); if (!r || !((r[1] === x.a && r[2] === x.b) || (r[1] === x.b && r[2] === x.a)) || !g.t.includes(String(r[3])) || !g.t.includes(String(r[4]))) bad.push(["game", g]); } });
check(opened === 15 && !bad.length, "a series opens to its games: one row per game, the right two teams, each score as in the raw results", JSON.stringify(bad.slice(0, 3)));
const g0 = games[0][0];
await ev(() => document.querySelector("main .lp-games > div[data-a]").click()); await settle(page); await sleep(500); await settle(page);
const box = await ev(() => ({ k: window.HG.UI.sheet && window.HG.UI.sheet.k, h2: (document.querySelector(".sheet h2") || {}).innerText || "", rows: document.querySelectorAll(".sheet table tr").length }));
check(box.k === "spbox" && box.rows > 20 && g0.t.split("·")[1].includes(box.h2.split(",")[0].split(" ").pop()), "a Finals game opens its box score (kept for good)", JSON.stringify({ box, g0 }));
await ev(() => { window.HG.UI.sheet = null; window.HG.render(); });

// ---------- Scores of any day ----------
await go("league/scores", { s: 2017 });
const dopts = await ev(() => [...document.querySelector('main select[data-a="pgpick"][data-k="d"]').options].map((o) => +o.value));
check(dopts.join() === raw.days.join() && dopts.length > 90, "the day picker lists the days that had games, and only those (the raw results)", `${dopts.length} days / ${raw.days.length}`);
for (const d of [raw.days[3], raw.days.find((x) => x === 999), raw.days[raw.days.length - 1]].filter((x) => x != null)) {
	await pickSet(page, "d", d); await ready();
	const rows = await ev(() => [...document.querySelectorAll("main .list > div")].map((r) => ({ nums: [...r.querySelectorAll(".sg > span")].map((s) => s.innerText.trim()), a: r.dataset.a || "", ot: /overtime/i.test(r.innerText) })));
	const want = raw.games.filter((x) => x[0] === d);
	bad = want.filter((x, k) => { const r = rows[k]; return !r || +r.nums[1] !== x[4] || +r.nums[3] !== x[3] || r.ot !== x[5] > 0; });
	check(rows.length === want.length && !bad.length, `day ${d}: every game, away score then home score, overtime marked (the raw results)`, JSON.stringify({ n: rows.length, want: want.length, bad: bad.slice(0, 2) }));
}
// last season keeps every box score; two seasons back keeps only some
check(await ev(() => [...document.querySelectorAll("main .list > div")].every((r) => r.dataset.a === "spbox")), "last season: every game opens its box score");
await go("league/scores", { s: 2016 }); await pickSet(page, "d", 10); await ready();
const nb16 = await ev(async () => { const g = await window.HG.ARCH.load("ar-g", 2016); return g.nb.filter((x) => x[0] === 10).map((x) => x[1]); });
const old = await ev(() => [...document.querySelectorAll("main .list > div")].map((r, i) => ({ i, a: r.dataset.a || "", me: r.classList.contains("me") })));
check(old.length > 3 && old.filter((r) => r.me).every((r) => r.a === "spbox") && old.filter((r) => !r.me).every((r) => (r.a === "spbox") === nb16.includes(r.i)) && old.some((r) => !r.a), "two seasons back: your team's games and the big games open their box score; the others say nothing (not kept)", JSON.stringify({ old, nb16 }));
// the season under way, the Earlier / Later of before
await go("league/scores");
const cur = await ev(() => ({ days: [...document.querySelector('main select[data-a="pgpick"][data-k="d"]').options].length, sc: Object.keys(window.HG.G.sc).length, h2: document.querySelector("main section h2").innerText, n: document.querySelectorAll("main .list > div").length, want: window.HG.G.sc[Math.max(...Object.keys(window.HG.G.sc).map(Number))].length, gbox: [...document.querySelectorAll("main .list > div")].every((r) => r.dataset.a === "gbox") }));
check(cur.days === cur.sc && /DAY 40/.test(cur.h2) && cur.n === cur.want && cur.gbox, "the season under way: every day so far, the latest shown, each game opens this season's box score", JSON.stringify(cur));
await ev(() => document.querySelector('main [data-a="pgstep"][data-k="d"][data-d="-1"]').click()); await ready();
check(/DAY 39/.test(await ev(() => document.querySelector("main section h2").innerText)), "the arrow steps to the day before");
await ev(() => { const H = window.HG; H.act("scday", { k: "5" }); }); await ready();
check(/DAY 6/.test(await ev(() => document.querySelector("main section h2").innerText)), "Earlier / Later of before (data-a=scday) still choose the day");

// ---------- Power rankings ----------
await go("league/power"); await allRows(); T = await tables();
const pw = await ev(() => { const H = window.HG, G = H.G, rt = H.allRatings(); return G.teams.map((t) => { const g = t.w + t.l, d = g ? (t.pf - t.pa) / g : 0; return [t.ab, (g >= 10 ? d * 2.5 : 0) + rt[t.tid] * .3, rt[t.tid]]; }).sort((a, b) => b[1] - a[1]).map((x) => x[0] + ":" + x[2]); });
check(T[0].rows.map((r) => r.cells[0].split(" ").pop() + ":" + r.cells[col(T[0], "RATING")]).join() === pw.join(), "this season: the order of before (margin over ten games and more, and the team rating), with the rating", JSON.stringify(T[0].rows.slice(0, 3).map((r) => r.cells.slice(0, 5))));
await go("league/power", { s: 2017 }); await allRows(); T = await tables();
const pd = Object.entries(raw.teams).map(([tid, o]) => [o.ab, (o.pf - o.pa) / (o.w + o.l), o.w / (o.w + o.l)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).map((x) => x[0]);
check(T[0].rows.map((r) => r.cells[0].split(" ").pop()).join() === pd.join() && T[0].rows.every((r) => { const o = raw.teams[r.tid]; return +r.cells[col(T[0], "W")] === o.w && r.cells[col(T[0], "WENT")] === ["Missed the playoffs", "Lost in the first round", "Lost in the second round", "Lost in the conference finals", "Lost in the Finals", "Champions"][o.round]; }), "a past season: the final order by point difference a game, with records and how far each went", JSON.stringify({ got: T[0].rows.map((r) => r.cells[0].split(" ").pop()).join(), want: pd.join(), rows: T[0].rows.filter((r) => { const o = raw.teams[r.tid]; return +r.cells[col(T[0], "W")] !== o.w || r.cells[col(T[0], "WENT")] !== ["Missed the playoffs", "Lost in the first round", "Lost in the second round", "Lost in the conference finals", "Lost in the Finals", "Champions"][o.round]; }).map((r) => r.cells.join(" ") + " / " + JSON.stringify(raw.teams[r.tid])).slice(0, 3) }));
await go("league/teams");
check(await ev(() => location.hash === "#/league/teams" && /POWER RANKINGS/i.test(document.querySelector(".pg-name").innerText) && (document.querySelector('main > .subnav .chip[aria-pressed="true"]') || {}).innerText === "Rankings"), "the old address of League › Teams shows Power rankings, its chip marked");

// ---------- the playoffs under way ----------
await ev(() => { const H = window.HG; H.playDays(999); H.UI.sheet = null; H.playPlayoffs("day"); H.UI.sheet = null; H.playPlayoffs("day"); H.UI.sheet = null; });
await go("league/playoffs");
const live = await ev(() => { const G = window.HG.G, x = [...document.querySelectorAll("main .lp-ser")].map((d) => d.querySelector(".lp-sc").innerText); return { pin: !!(G.po && G.po.pin), shown: x, want: G.po.series.map((s) => `${s.wa}–${s.wb}`), text: document.querySelector("main").innerText.slice(0, 300) }; });
check(live.pin ? /Play-in/i.test(live.text) : live.shown.join() === live.want.join(), "the playoffs under way: the play-in while it is on, then this round's series with their scores", JSON.stringify(live));
const lv = await ev(() => { const s = window.HG.G.po.series.find((x) => x.wa + x.wb > 0); return s ? s.wa + s.wb : 0; });
if (lv) { await ev(() => { const x = [...document.querySelectorAll("main .lp-ser")].find((d) => d.querySelector(".lp-sc").innerText !== "0–0"); x.querySelector('[data-a="lpser"]').click(); }); await ready(); check(await ev(() => [...document.querySelectorAll("main .lp-games > div")].every((d) => d.dataset.a === "gbox")), "a live series' games open this season's box scores"); }
// nothing wider than the screen
for (const w of [390, 320]) {
	await page.setViewport({ width: w, height: 760, isMobile: true, hasTouch: true }); const wide = [];
	for (const [id, q] of [["league/standings", { s: 2017 }], ["league/playoffs", { s: 2017 }], ["league/scores", { s: 2017 }], ["league/power", {}]]) { await go(id, q); if (await ev(() => document.documentElement.scrollWidth > window.innerWidth + 1)) wide.push(id); }
	check(!wide.length, `nothing wider than the screen at ${w} px`, wide.join());
}

console.log(fails.length ? `${fails.length} FAILED: ${fails.join(" | ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, ...fails] : errors));
await browser.close();
