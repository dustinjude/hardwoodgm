// F12: Team stats. Every team's totals and game plans are counted game by game (G.tstat), so a traded player's
// numbers stay with the team he played for. The team stats table (Stats > Team stats since Stage 29, on the table kit;
// League > Teams links to it) shows pace (next to the real team's), points scored and allowed per 100 possessions with
// ranks, per-game and opponent numbers and game-plan counts, sortable; a team's row opens its full line; team pages and
// coach mode get a short line. A save from before this adds the season's games
// from the box scores kept on the device; an old/v20 save counts from the update and says so.
// Screenshots: set SHOTS=<folder> to save the 390x844 views.
import { GAME, OLD20, launch, phonePage, watchErrors, sleep, settle, pickSet, tblSort } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (process.env.SHOTS) { await sleep(350); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
// The team stats page with every row shown (the player picks "All" rows), on a view.
const teamsTab = async (v) => { await ev((v) => { const H = window.HG; H.UI.sheet = null; H.go("stats/teams", v ? { v } : {}); }, v || ""); await settle(page); await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } }); await sleep(60); };
const TS = "main .tb";
// The table as shown: team abbreviations and the cells of each row (a cell's number without the rank under it).
const table = () => ev(() => { const t = document.querySelector("main .tb table"); if (!t) return null; const tr = [...t.querySelectorAll("tr")]; const val = (d) => { const c = d.cloneNode(true); for (const x of c.querySelectorAll(".sp-rk")) x.remove(); return c.textContent.trim(); }; return { head: [...tr[0].querySelectorAll("th")].map((h) => h.textContent.replace(/[▲▼]/g, "").trim()), rows: tr.slice(1).map((r) => ({ ab: r.querySelector(".team .lk").textContent, tid: +r.dataset.tid, v: [...r.querySelectorAll("td")].slice(1).map(val) })) }; });

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.UI.tab = "home"; H.render(); });
await ev(() => { window.HG.playDays(25); });

// ---------- the counters ----------
const c1 = await ev(() => {
	const G = window.HG.G, T = G.tstat, bad = [];
	for (const t of G.teams) { const x = T.r[t.tid]; if (!x || x[0] !== t.w + t.l || x[40] !== t.w || x[2] !== t.pf || x[16] !== t.pa || x[30] + x[31] + x[32] + x[33] !== x[0] || x[34] + x[35] + x[36] !== x[0] || x[37] + x[38] + x[39] !== x[0]) bad.push(t.ab); }
	return { s: T.s, part: T.part, n: T.r.filter(Boolean).length, p: T.p.length, bad };
});
check(c1.s === 2016 && c1.part === 0 && c1.n === 30 && c1.p === 0 && !c1.bad.length, "G.tstat: games, wins, points for and against and a game plan for every game, for all 30 teams", JSON.stringify(c1));

// ---------- League > Teams ----------
await teamsTab("adv");
const t1 = await table(), oldHidden = await ev(() => { const h = [...document.querySelectorAll("h2")].find((x) => /from current rosters/.test(x.textContent)); return h ? getComputedStyle(h.closest("section")).display : "missing"; });
check(t1 && t1.rows.length === 30 && t1.head.join() === "Team,Pace,Real,Off,Def,Net,eFG%,3PA%,FT rate,TOV%,OReb%,Opp eFG%", "the table (Stats > Team stats, Advanced): 30 teams, pace next to the real pace, offense and defense per 100 trips", t1 && t1.head.join());
const lt = await ev(async () => { const H = window.HG; H.go("league/teams"); await new Promise((r) => setTimeout(r, 50)); const m = document.querySelector("main"); return { power: /Power rankings/i.test(m.innerText), link: !!m.querySelector('.lk[data-a="pg"][data-p="stats/teams"]'), old: !!m.querySelector(".hi-ts") }; });
check(lt.power && lt.link && !lt.old, "League > Teams keeps its power rankings and links to Team stats", JSON.stringify(lt));
await teamsTab("adv");
check(oldHidden === "missing", "the old table that added up current players' stats is gone", oldHidden);
const nets = t1.rows.map((r) => parseFloat(r.v[4].replace("−", "-")));
check(nets.every((v, i) => i === 0 || v <= nets[i - 1]), "sorted by net rating, best first", nets.slice(0, 5).join());
const want1 = await ev(() => { const G = window.HG.G, x = G.tstat.r[G.userTid], P = (x[9] + .44 * x[12] - x[13] + x[14] + x[23] + .44 * x[26] - x[27] + x[28]) / 2, d = window.HG.DATA.s2016.teams.find((t) => t[8] === G.teams[G.userTid].fr); return { ab: G.teams[G.userTid].ab, pace: (48 * P / (x[1] / 5)).toFixed(1), off: (100 * x[2] / P).toFixed(1), def: (100 * x[16] / P).toFixed(1), real: (PACE[2016] * d[9] / 1000).toFixed(1) }; });
const mine = t1.rows.find((r) => r.ab === want1.ab);
check(mine && mine.v[0] === want1.pace && mine.v[1] === want1.real && mine.v[2] === want1.off && mine.v[3] === want1.def, "your row: pace, the real 2015-16 pace, offense and defense from the box scores", JSON.stringify({ got: mine && mine.v.slice(0, 4), want: want1 }));
const lg = await ev(() => { const A = HI_tsAll(false), m = (f) => A.rows.reduce((s, x) => s + f(x.c), 0) / A.n; return { pace: m((c) => c.pace), off: m((c) => c.me.rtg) }; });
check(Math.abs(lg.pace - 95.8) < 3 && lg.off > 100 && lg.off < 112, "league pace close to the real 2015-16 pace (95.8), offense in a real range", JSON.stringify(lg));
await shot("f12-table");
// Sort by a column, then the other way.
await tblSort(page, "pace");
let pc = (await table()).rows.map((r) => +r.v[0]);
check(pc.every((v, i) => i === 0 || v <= pc[i - 1]), "tap Pace: fastest first");
await tblSort(page, "pace");
pc = (await table()).rows.map((r) => +r.v[0]);
check(pc.every((v, i) => i === 0 || v >= pc[i - 1]), "tap it again: slowest first");

// ---------- a trade does not move a team's numbers ----------
await teamsTab("pg");
const t2 = await table(), ab0 = t2.rows[0].ab;
check(t2.head.join() === "Team,G,W,Pts,Opp,Diff,FG%,3P%,FT%,Reb,OReb,Ast,Stl,Blk,TO,PF" && t2.rows.every((r, i) => i === 0 || +r.v[2] <= +t2.rows[i - 1].v[2]), "Per game: the usual columns, most points first", t2.head.join());
const moved = await ev((ab) => { const G = window.HG.G, t = G.teams.find((x) => x.ab === ab), o = G.teams.find((x) => x.tid !== t.tid && x.tid !== G.userTid), p = G.players.filter((x) => x.tid === t.tid).sort((a, b) => b.s[2] - a.s[2])[0]; p.tid = o.tid; window.HG.render(); return { n: p.n, id: p.id, tid: t.tid }; }, ab0);
const t3 = await table();
await ev((m) => { const G = window.HG.G; G.players.find((p) => p.id === m.id).tid = m.tid; }, moved); // and back, so the rosters stay legal
check(t3.rows.find((r) => r.ab === ab0).v[2] === t2.rows[0].v[2], "after a trade the team's points a game stay the same", `${moved.n} moved; ${ab0} ${t2.rows[0].v[2]}`);
const toTs = () => ev(() => { const s = document.querySelector("main .tb table"); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); return window.scrollY; });
await ev(() => { window.HG.render(); }); await toTs(); await shot("f12-pergame");
await teamsTab("opp");
const t4 = await table();
check(t4.head.join() === "Team,Pts,FG%,2P%,3P%,3PA,FTA,Reb,OReb,Ast,TO" && t4.rows.every((r, i) => i === 0 || +r.v[0] >= +t4.rows[i - 1].v[0]), "Opponents: fewest points allowed first", t4.head.join());
// Sorting keeps the page where it was (the table is drawn again in place).
const y0 = await toTs();
await tblSort(page, "ofg");
const y1 = await ev(() => window.scrollY);
check(y0 > 100 && Math.abs(y1 - y0) < 5, "a sort keeps the page where it was", `${y0} -> ${y1}`); // (Stage 33a: the table starts about 150 px higher, so the page is scrolled less to reach it)
await teamsTab("plan");
const t5 = await table(), gp = await ev(() => Object.fromEntries(window.HG.G.teams.map((t) => [t.ab, t.w + t.l])));
check(t5.head.join() === "Team,Balanced,Inside,Threes,Star,Normal D,Press,Pack" && t5.rows.every((r) => r.v.slice(0, 4).reduce((s, v) => s + +v, 0) === gp[r.ab] && r.v.slice(4).reduce((s, v) => s + +v, 0) === gp[r.ab]), "Game plans: every game counted once for offense and once for defense", t5.head.join());
check(t5.rows.some((r) => +r.v[1] > 0) && t5.rows.some((r) => +r.v[5] > 0), "computer coaches do change plans (some Inside, some Press)");
await shot("f12-plans");

// ---------- a team's full line ----------
await teamsTab("adv"); await tblSort(page, "off");
const t6 = await table(), offRank = t6.rows.findIndex((r) => r.ab === want1.ab) + 1;
await ev((tid) => { document.querySelector(`main .tb tr[data-tid="${tid}"] td:nth-child(3)`).click(); }, mine.tid); await settle(page);
const sh = await ev(() => { const s = document.querySelector(".sheet"); return { k: window.HG.UI.sheet && window.HG.UI.sheet.k, txt: s ? s.innerText : "", rows: s ? s.querySelectorAll(".hi-tsl tr").length : 0 }; });
const ordn = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th");
check(sh.k === "hits" && sh.txt.includes(`${want1.off} per 100 trips · ${ordn(offRank)}`) && sh.txt.includes(`The real 2015–16 Warriors: ${want1.real}`), "full line: offense with its rank, pace next to the real team's", sh.txt.split("\n").slice(0, 14).join(" / "));
check(sh.rows === 21 && /FULL LINE/i.test(sh.txt) && /GAME PLANS/i.test(sh.txt) && /(Balanced|Attack the rim|Shoot threes|Feature one player) \d+ games?/.test(sh.txt), "full line: 20 stats with ranks, and the game plans in words");
await shot("f12-sheet");
await ev(() => { const s = document.querySelector(".sheet"); s.scrollTop = s.querySelector(".hi-tsl").offsetTop - 80; }); await shot("f12-sheet2");
await ev(() => { document.querySelector('.sheet [data-a="hitsteam"]').click(); });
const tp = await ev(() => { const H = window.HG, s = document.querySelector(".hi-tsc"); return { tab: H.UI.tab, sheet: H.UI.sheet, txt: s ? s.innerText : "" }; });
check(tp.tab === "roster" && !tp.sheet && /Ranks among 30 teams: offense \d+(st|nd|rd|th), defense \d+(st|nd|rd|th), pace (the fastest|the slowest|\d+(st|nd|rd|th) (fastest|slowest)) \([\d.]+ trips a game\)\./.test(tp.txt), "team page: the team stats card", tp.txt.split("\n").slice(0, 3).join(" / "));
await ev(() => { const s = document.querySelector(".hi-tsc"); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); }); await shot("f12-card");
// Coach mode: the other team's line before the tip.
const co = await ev(() => { const H = window.HG; H.UI.tab = "home"; H.startCoach(false); H.render(); const n = document.querySelector(".hi-tsco"), C = H.UI.coach, o = C.side ? C.h : C.a; return { txt: n ? n.innerText : "", name: H.G.teams[o].name }; });
check(co.txt.startsWith(`The ${co.name} this season, among 30 teams: offense`), "coach mode: the opponent's team stats before the game", co.txt);
await shot("f12-coach");
await ev(() => { const H = window.HG; H.coachSim(); H.UI.sheet = null; H.UI.coach = null; H.render(); });

// ---------- the playoffs, the offseason, the next season ----------
await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null; });
const po = await ev(() => { const G = window.HG.G, T = G.tstat, n = {}; for (const k of Object.keys(G.sc)) if (+k >= 1000) for (const g of G.sc[k]) for (const t of [g[0], g[1]]) n[t] = (n[t] || 0) + 1; return { ok: Object.keys(n).every((t) => T.p[t] && T.p[t][0] === n[t]) && T.p.filter(Boolean).length === Object.keys(n).length, teams: Object.keys(n).length, phase: G.phase, rg: G.teams.every((t) => T.r[t.tid][0] === 82) }; });
check(po.ok && po.teams === 16 && po.rg && po.phase === "draft", "playoff games counted on their own, 82 regular-season games each", JSON.stringify(po));
await teamsTab();
const has = await pickSet(page, "ph", "p"); await ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });
const pt = await ev(() => { const t = document.querySelector("main .tb table"); return { rows: t ? t.querySelectorAll("tr").length - 1 : 0, season: document.querySelector('main .pg-row select[data-k="s"]').closest(".pk").querySelector(".pk-v").innerText.trim() }; });
check(has && pt.rows === 16 && /2015–16/.test(pt.season), "in the offseason the table still shows 2015-16, with a Playoffs choice", JSON.stringify(pt));
// A playoff team's row opens its playoff line; a team that missed the playoffs opens its regular-season line (as from its
// team page) even with Playoffs chosen.
const pl = await ev(() => { const r = document.querySelector('main .tb tr[data-a="spts"]'); r.querySelector("td:nth-child(3)").click(); const s = document.querySelector(".sheet"), h = s ? s.querySelector("h2").textContent : ""; window.HG.UI.sheet = null; window.HG.render(); return h; });
check(/playoffs/.test(pl), "a playoff team's row opens its playoff line", pl);
const np = await ev(() => { const H = window.HG, G = H.G, t = G.teams.find((x) => !(G.tstat.p[x.tid] && G.tstat.p[x.tid][0])); H.act("spts", { tid: String(t.tid), po: "1" }); const s = document.querySelector(".sheet"), h = s ? s.querySelector("h2").textContent : ""; H.UI.sheet = null; H.render(); return h; });
check(/regular season/.test(np), "a team with no playoff games opens its regular-season line while Playoffs is chosen", np);
await pickSet(page, "ph", "r");
const kp = await ev(async () => { const x = await window.HG.KEEP.get("tstats", 2016); return x && x.r.filter(Boolean).length === 30 && x.p.filter(Boolean).length === 16; });
check(kp, "the finished season is kept in KEEP (tstats, 2016)");
const ns = await ev(() => { const H = window.HG; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); { const G = H.G; const ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); const T = H.G.tstat; return { s: T.s, n: T.r.length + T.p.length, part: T.part, season: H.G.season }; });
check(ns.season === 2017 && ns.s === 2017 && ns.n === 0 && ns.part === 0, "a new season starts the counters again", JSON.stringify(ns));
await teamsTab();
check(await ev(() => !document.querySelector("main .tb table") && /No games have been played yet this season/.test(document.querySelector("main").innerText)), "before the first game: no team stats table yet, and the page says why");
check(await ev(() => { window.HG.go("league/teams"); return ![...document.querySelectorAll("h2")].some((h) => /from current rosters/.test(h.textContent)) && /Power rankings/i.test(document.querySelector("main").innerText); }), "League > Teams: Power rankings still there, and not the old table");

// ---------- a save from before this, on this device: the season so far comes from the box scores ----------
await ev(() => { const H = window.HG; H.playDays(12); const G = H.G; delete G.tstat; H.save(); });
await sleep(600); // the box scores reach IndexedDB in the background
await page.reload({ waitUntil: "networkidle2" }); await sleep(1200);
const bf = await ev(() => { const G = window.HG.G, T = G.tstat; return { part: T.part, bad: G.teams.filter((t) => !(T.r[t.tid] && T.r[t.tid][0] === t.w + t.l && T.r[t.tid][2] === t.pf && T.r[t.tid][16] === t.pa)).map((t) => [t.ab, t.w + t.l, T.r[t.tid] && T.r[t.tid][0]]).slice(0, 4), plans: T.r.reduce((s, x) => s + (x ? x[30] + x[31] + x[32] + x[33] : 0), 0) }; });
check(bf.part === 2 && !bf.bad.length && bf.plans === 0, "old save: this season's games added from the box scores (their game plans are not known)", JSON.stringify(bf));
await ev(() => { window.HG.playDays(3); });
await teamsTab("plan");
check(/Game plans are counted from when this page arrived/.test(await ev(() => document.querySelector("main").innerText)), "old save: the game plans view says they count from the update");
await teamsTab("pg");

// ---------- an old/v20 save (another site's box scores are not here): counts from the update, and says so ----------
const old = await browser.newPage(); await old.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(old, errors, { prefix: "old: " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(900);
const sv = await old.evaluate(() => { localStorage.clear(); const H = window.HG; H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); H.playDays(20); H.save(true); return { s: localStorage.getItem("hardwoodgm1"), has: !!H.G.tstat }; });
await old.close();
check(!sv.has, "old/v20 save, 20 days into its season, without G.tstat");
await ev((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); }, sv.s);
await page.reload({ waitUntil: "networkidle2" }); await sleep(1200);
const ov = await ev(() => { const H = window.HG, G = H.G; H.playDays(10); H.UI.sheet = null; H.go("stats/teams"); const s = document.querySelector("main"), T = G.tstat; return { part: T.part, s: T.s, g: T.r.filter(Boolean).map((x) => x[0]), wl: G.teams.map((t) => t.w + t.l), note: s ? s.innerText : "" }; });
const want2 = [ov.g.reduce((a, b) => a + b, 0) / 2, ov.wl.reduce((a, b) => a + b, 0) / 2];
check(ov.part === 2 && ov.s === 2004 && Math.max(...ov.g) <= 10 && ov.note.includes(`These numbers count ${want2[0]} of the ${want2[1]} games played`), "old/v20 save: counts from the update and says how many games it covers", JSON.stringify({ part: ov.part, want2 }));
await shot("f12-old");

// ---------- an invented-player league: no Real column, and the note does not mention one ----------
const fk = await ev(() => { const H = window.HG; localStorage.clear(); H.newGame(2016, 0, { fake: true }); H.playDays(6); H.UI.sheet = null; H.go("stats/teams", { v: "adv" }); const s = document.querySelector("main"); return s && s.querySelector(".tb table") ? { heads: [...s.querySelectorAll(".tb th")].map((x) => x.textContent.replace(/[▲▼]/g, "").trim()), note: [...s.querySelectorAll(".note:not(.tb-leg)")].map((x) => x.textContent).join(" ") } : null; });
check(fk && !fk.heads.includes("Real") && !/Real is/.test(fk.note) && /^Pace is trips down the floor \(possessions\) a game\. Off and Def/.test(fk.note), "invented players: no Real column and no word of one", JSON.stringify(fk));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
