// Stage 31: League > Seasons (the list and a page per season), the season pop-up of before, League > History and
// League > Awards after a season. A 2016 league auto-played three seasons and 30 days into the fourth. Every number
// is recounted another way: G.history (the save's own season rows), G.poHist, every team's t.hist, the raw records of
// the archive (ar-s, ar-p, ar-q, ar-d, ar-g) read here, not through the page's helpers.
import { GAME, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const ready = async () => { await settle(page); await page.waitForFunction(() => !/Loading…/.test(document.querySelector("main").innerText), { timeout: 10000 }).catch(() => {}); await settle(page); };
const go = async (id, q) => { await ev((id, q) => { const H = window.HG; H.UI.sheet = null; H.go(id, q); window.scrollTo(0, 0); }, id, q || {}); await ready(); };
const allRows = () => ev(() => { const s = document.querySelector('main select[data-a="tbper"]'); if (s && s.value !== "0") { s.value = "0"; s.dispatchEvent(new Event("change", { bubbles: true })); } });
const open = async (k) => { await ev((k) => { const b = document.querySelector(`main [data-a="lpcard"][data-k="${k}"]`); if (b && b.getAttribute("aria-expanded") !== "true") b.click(); }, k); await ready(); return ev((k) => { const c = document.querySelector(`main [data-lpc="${k}"]`); return c ? c.innerText : null; }, k); };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
// ---------- a brand-new league: nothing played yet ----------
await ev(async () => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); await H.BX.open(); H.UI.sheet = null; });
await go("league/seasons", { s: "all" });
let t = await ev(() => document.querySelector("main").innerText);
check(/Finish a season and it shows up here/.test(t), "a new league: the list of seasons says when the first will show", t.slice(0, 200));
await go("league/seasons", { s: 2016 });
t = await ev(() => document.querySelector("main").innerText);
check(/Under way/i.test(t) && /no games have been played yet/i.test(t) && !/undefined|NaN/.test(t), "a new league: the season under way says nothing has been played", t.slice(t.indexOf("SEE ALSO"), t.indexOf("SEE ALSO") + 300));
await go("league/history");
t = await ev(() => document.querySelector("main").innerText);
check(/history starts when its first season ends/.test(t), "a new league: History says when it starts", t.slice(0, 200));

// ---------- three seasons and 30 days ----------
await ev(async () => { const H = window.HG; for (let i = 0; i < 3; i++) H.autoSeason(); H.playDays(30, true); H.UI.sheet = null; H.save(true); });
await settle(page);
const raw = await ev(async () => {
	const H = window.HG, G = H.G, A = H.ARCH, out = { season: G.season, user: G.userTid, seasons: {} };
	for (const S of [2016, 2017, 2018]) {
		const s = await A.load("ar-s", S), p = await A.load("ar-p", S), q = await A.load("ar-q", S), d = await A.load("ar-d", S), g = await A.load("ar-g", S), h = G.history.find((x) => x.s === S);
		const champ = G.teams.find((t) => (t.hist || []).some((r) => r[0] === S && r[3] === 5)), fin = G.poHist.l.find((r) => r[0] === S && r[1] === 4);
		// points leader a game, among players in 60% of the season's games, summed from the raw rows
		const tot = new Map(); for (const r of p.R) { const x = tot.get(r[0]) || [0, 0]; x[0] += r[3]; x[1] += r[5]; tot.set(r[0], x); }
		const ng = s.ng, lead = [...tot].filter(([, x]) => x[0] >= .6 * ng).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0])[0];
		const best = q.H.reduce((m, r) => (r[3] > m[1] ? [r[0], r[3]] : m), [0, 0]);
		out.seasons[S] = { champAb: h.champ, champTid: champ ? champ.tid : null, champName: champ ? champ.region + " " + champ.name : "", runner: fin ? fin[3] : null, runnerAb: fin ? G.teams[fin[3]].ab : "", fin: fin ? `${fin[4]}–${fin[5]}` : "", mvp: h.mvp, line: h.line, fmvp: h.fmvp, dpoy: h.dpoy, roy: h.roy, six: h.six, mip: h.mip, all: h.all, all2: h.all2, all3: h.all3, alld: h.alld, allr: h.allr, as: h.as ? h.as.sc : null, asMvp: h.as ? h.as.mvp : "", rec: h.rec, res: h.res,
			leadName: A.name(lead[0]), leadPg: (lead[1][1] / lead[1][0]).toFixed(1), ret: s.ret.length, retNames: s.ret.map((id) => A.name(id) || (H.G.players.find((x) => x.id === id) || {}).n), pick1: d.picks[0][7], picks10: d.picks.slice(0, 10).map((k) => k[7]), bestPts: best[1], bestPtsName: A.name(best[0]), nb: g.nb.length, top5E: G.teams.filter((t) => t.cid === 0).map((t) => [t.ab, (t.hist.find((r) => r[0] === S) || [])[1]]).sort((a, b) => b[1] - a[1])[0] };
	}
	return out;
});
const S0 = raw.season;

// ---------- the list ----------
await go("league/seasons", { s: "all" }); await allRows();
let rows = await ev(() => [...document.querySelectorAll("main .tb table tr")].slice(1).map((r) => ({ cells: [...r.children].map((c) => c.innerText.replace(/\s+/g, " ").trim()), a: r.dataset.a, p: r.dataset.p, q: r.dataset.q })));
check(rows.length === 4 && /under way/.test(rows[0].cells[0]) && rows.slice(1).map((r) => r.cells[0].slice(0, 7)).join() === "2017–18,2016–17,2015–16", "one row a season, newest first, the season under way on top", JSON.stringify(rows.map((r) => r.cells[0])));
let bad = [2016, 2017, 2018].filter((S) => { const r = rows.find((x) => x.q === "s=" + S), w = raw.seasons[S]; return !r || r.cells[1] !== w.champAb || r.cells[2] !== w.runnerAb || r.cells[3] !== w.fin || r.cells[4] !== w.mvp || !r.cells[5].includes(w.rec) || !r.cells[5].includes(w.res); });
check(!bad.length, "every season's champion and runner-up (the teams' own histories and G.poHist), the Finals in games, the MVP and your record and result (G.history)", JSON.stringify({ bad, rows: rows.slice(1, 2), raw: raw.seasons[2018] && [raw.seasons[2018].champAb, raw.seasons[2018].runnerAb, raw.seasons[2018].fin, raw.seasons[2018].mvp] }));
check(rows.slice(1).every((r) => r.a === "pg" && r.p === "league/seasons"), "a row opens that season's page");
await ev(() => document.querySelector('main .tb table tr[data-q="s=2017"] td').click()); await ready();
check(await ev(() => location.hash === "#/league/seasons?s=2017" && /2016–17/.test(document.querySelector(".pg-head").innerText)), "a tap on a row goes to that season (its own address)", await ev(() => location.hash));

// ---------- one season's page ----------
for (const S of [2018, 2016]) {
	const w = raw.seasons[S];
	await ev(() => { window.HG.LP.open = {}; });
	await go("league/seasons", { s: S });
	const top = await ev(() => document.querySelector("main .lp-champ").innerText.replace(/\s+/g, " "));
	check(top.includes(w.champName.toUpperCase()) || top.toUpperCase().includes(w.champName.toUpperCase()), `${S}: the champion at the top`, top + " / " + w.champName);
	check(top.includes(`${w.fin} in the Finals`) && top.includes(w.runnerAb) && top.includes(w.fmvp), `${S}: the Finals (runner-up, games) and the Finals MVP`, top);
	const cards = await ev(() => [...document.querySelectorAll('main [data-a="lpcard"]')].map((b) => [b.dataset.k, b.getAttribute("aria-expanded"), b.innerText.replace(/\s+/g, " ")]));
	check(["st", "aw", "as", "ld", "you", "rt", "dr", "rc", "sy"].every((k) => cards.some((c) => c[0] === k)) && cards.every((c) => c[1] === "false"), `${S}: nine cards, closed, each with its key fact`, JSON.stringify(cards.map((c) => c[0])));
	check(cards.find((c) => c[0] === "aw")[2].includes("MVP: " + w.mvp) && cards.find((c) => c[0] === "dr")[2].includes(w.pick1) && cards.find((c) => c[0] === "rt")[2].includes(`${w.ret} retired`), `${S}: closed cards say the MVP, the No. 1 pick and how many retired`, JSON.stringify(cards.map((c) => c[2])));
	const aw = await open("aw");
	const names = [w.mvp, w.fmvp, w.dpoy, w.roy, w.six, w.mip, ...w.all, ...w.all2, ...w.all3, ...w.alld, ...w.allr].filter(Boolean);
	check(names.every((n) => aw.includes(n)) && aw.includes(w.line), `${S}: Awards: every winner and team (G.history's names) and the MVP's line`, names.filter((n) => !aw.includes(n)).join(", "));
	const asx = await open("as");
	check(!w.as || (asx.includes(`East ${w.as[0]}, West ${w.as[1]}`) && asx.includes(w.asMvp)), `${S}: the All-Star Game's score and MVP`, asx.slice(0, 200));
	const ld = await open("ld");
	check(ld.includes(w.leadName) && ld.includes(w.leadPg), `${S}: Leaders: the points leader a game, counted here from the raw season rows`, `${w.leadName} ${w.leadPg} / ${ld.slice(0, 160)}`);
	const st = await open("st");
	check(st.includes(`${w.top5E[0]}`) && st.includes(`Full standings of`), `${S}: Standings: the top of each conference, with a link to the full standings`, st.slice(0, 160));
	const you = await open("you");
	check(you.includes(w.rec) && you.includes(w.res) && /Season in review/.test(you), `${S}: Your season: record, result, the season in review`, you.slice(0, 200));
	const rt = await open("rt");
	check(w.retNames.every((n) => rt.includes(n)), `${S}: Retired: everyone in the season's list of retirees`, w.retNames.filter((n) => !rt.includes(n)).join(", "));
	const dr = await open("dr");
	check(w.picks10.every((n) => dr.includes(n)), `${S}: the draft: the first ten picks`, w.picks10.filter((n) => !dr.includes(n)).join(", "));
	const rc = await open("rc");
	check(rc.includes(`${w.nb} big games`) && rc.includes(String(w.bestPts)) && rc.includes(w.bestPtsName), `${S}: records and big games: the count of big games and the season's best scoring game (raw best games)`, rc.slice(0, 300) + " / " + w.bestPts + " " + w.bestPtsName);
	const sy = await open("sy");
	check(/Season in review/.test(sy) && /Yearbook/i.test(sy), `${S}: Stories and more: the season's slot (Season in review, Yearbook)`, sy.slice(0, 200));
	const also = await ev(() => [...document.querySelectorAll("main .pg-also .lk")].map((b) => b.innerText + "|" + (b.dataset.q || "")));
	check(["Standings", "Playoffs", "Scores", "Player stats", "Team stats", "Leaders", "Draft", "Transactions", "News"].every((x) => also.some((a) => a.startsWith(x + "|") && a.includes("s=" + S))), `${S}: the see-also line links every page of that season`, also.join(" ; "));
}
// The cards stay open from one season to the next (the arrow).
await ev(() => document.querySelector('main [data-a="pgstep"][data-k="s"][data-d="1"]').click()); await ready();
check(await ev(() => /2016–17/.test(document.querySelector(".pg-head").innerText) && document.querySelector('main [data-a="lpcard"][data-k="aw"]').getAttribute("aria-expanded") === "true"), "the season arrow moves on, and the open cards stay open");

// ---------- the season under way ----------
await go("league/seasons", { s: S0 });
t = await ev(() => document.querySelector("main").innerText);
const lead = await ev(() => { const H = window.HG; return [0, 1].map((c) => { const x = H.G.teams.filter((t) => t.cid === c).sort((a, b) => b.w / (b.w + b.l) - a.w / (a.w + a.l) || (b.pf - b.pa) - (a.pf - a.pa))[0]; return `${x.ab} ${x.w}–${x.l}`; }); });
check(/Under way/i.test(t) && lead.every((x) => t.includes(x)) && /Day 31 of/.test(t), "the season under way: the day and the leader of each conference", t.slice(t.indexOf("UNDER WAY"), t.indexOf("UNDER WAY") + 200) + " / " + lead);

// ---------- the season pop-up of before, and a tap on a season ----------
await ev(() => { const H = window.HG; H.UI.sheet = { k: "season", s: 2018 }; H.render(); }); await sleep(600); await settle(page);
const pop = await ev(() => document.querySelector(".sheet").innerText);
const w8 = raw.seasons[2018], want = ["Champions", w8.mvp, w8.line, w8.fmvp, w8.dpoy, w8.roy, ...w8.all, ...w8.alld, ...w8.allr, w8.pick1, w8.asMvp, w8.rec, w8.res, "Season in review"].filter(Boolean);
check(want.every((x) => pop.includes(x)), "the season pop-up of before still shows everything it showed (champion, every award, All-League, All-Defensive, All-Rookie, the draft, the All-Star Game, your season) and the season's slot", want.filter((x) => !pop.includes(x)).join(", "));
await ev(() => { const H = window.HG; H.UI.sheet = null; H.go("home"); }); await settle(page);
await ev(() => { const b = document.createElement("button"); b.dataset.a = "hist"; b.dataset.s = "2017"; b.id = "xhist"; document.querySelector("main").appendChild(b); b.click(); }); await ready();
check(await ev(() => location.hash === "#/league/seasons?s=2017" && !window.HG.UI.sheet && document.querySelector('main [data-a="lpcard"][data-k="sy"]').getAttribute("aria-expanded") === "true"), "a tap on a season (data-a=hist: Home's yearbook card, the yearbook list) goes to its page with its stories open", await ev(() => location.hash));
await page.reload({ waitUntil: "networkidle2" }); await sleep(800); await ready();
check(await ev(() => location.hash === "#/league/seasons?s=2017" && /2016–17/.test(document.querySelector(".pg-head").innerText)), "a reload stays on the season's page");

// ---------- League > History and League > Awards after a season ----------
await go("league/history");
t = await ev(() => document.querySelector("main").innerText);
const hl = await ev(() => [...document.querySelectorAll("main .lp-go")].map((b) => b.dataset.p));
check(["league/seasons", "league/awardlist", "league/drafts", "players/hof", "stats/records", "stats/alltime", "league/moves", "league/h2h"].every((p) => hl.includes(p)) && /3 seasons of this league/.test(t), "History: the ways into the league's past (seasons, awards, drafts, Hall of Fame, records, moves, head-to-head)", hl.join());
await ev(() => { const H = window.HG; H.UI.sheet = null; H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null; }); await settle(page);
await go("league/awards");
t = await ev(() => document.querySelector("main").innerText);
const h9 = await ev(() => { const h = window.HG.G.history[0]; return { mvp: h.mvp, all: h.all, s: h.s }; });
check(h9.s === S0 && t.includes(h9.mvp) && h9.all.every((n) => t.includes(n)) && /races start again/.test(t), "League › Awards after the season: its winners (not a pointer elsewhere)", t.slice(0, 300));
// The chip row: the eight pages used most.
const chips = await ev(() => [...document.querySelectorAll("main > .subnav .chip")].map((c) => c.dataset.k));
check(JSON.stringify(chips) === JSON.stringify(["standings", "scores", "playoffs", "awards", "power", "moves", "seasons", "history"]), "League's chip row: Standings, Scores, Playoffs, Awards, Rankings, Moves, Seasons, History", chips.join());
// Nothing wider than the screen, at 390 and 320 px.
for (const w of [390, 320]) {
	await page.setViewport({ width: w, height: 760, isMobile: true, hasTouch: true });
	const wide = [];
	for (const q of [{ s: "all" }, { s: 2018 }]) { await go("league/seasons", q); for (const k of ["aw", "ld", "rt"]) await open(k); if (await ev(() => document.documentElement.scrollWidth > window.innerWidth + 1)) wide.push(JSON.stringify(q)); }
	check(!wide.length, `nothing wider than the screen at ${w} px`, wide.join());
}

console.log(fails.length ? `${fails.length} FAILED: ${fails.join(" | ")}` : "all checks passed");
console.log("ERRORS", JSON.stringify(fails.length ? [...errors, ...fails] : errors));
await browser.close();
