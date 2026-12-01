// F8: Playoff history and rivalries. Every playoff series is kept (G.poHist); team pages list a team's series, the
// head-to-head sheet adds series records, a team met again and again in the playoffs (or an evenly matched division
// rival) gets a Rival tag in Coming up and the schedule, and the news notices rematches, revenge and Finals rematches.
// Old saves (old/v20) get G.poHist from MIGRATIONS, with the series still in their bracket.
// Screenshots: set SHOTS=<folder> to save the 390x844 views.
// (Since Stage 32 Playoff history is on Team > History, which the team-page checks open: UI.rpage = "history".)
import { GAME, OLD20, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (process.env.SHOTS) { await sleep(350); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const newsLike = (re) => ev((src) => window.HG.G.news.map((n) => n.t).filter((t) => new RegExp(src).test(t)), re.source);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { localStorage.clear(); const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.UI.tab = "home"; H.render(); });

// ---------- the first season: every series is kept ----------
await ev(() => { window.HG.playDays(999); });
check((await newsLike(/rematch/i)).length === 0, "no rematch news in the league's first playoffs");
await ev(() => { window.HG.playPlayoffs("all"); });
const s1 = await ev(() => {
	const H = window.HG, G = H.G, P = G.poHist, done = G.po.done.map((x) => { const w = x.wa > x.wb ? x.a : x.b; return [2016, x.r, w, w === x.a ? x.b : x.a, Math.max(x.wa, x.wb), Math.min(x.wa, x.wb)]; });
	const champ = G.teams.find((t) => t.hist.some((h) => h[0] === 2016 && h[3] === 5));
	return { P, done, champ: champ && champ.tid, u: G.userTid, phase: G.phase };
});
const rounds = [1, 2, 3, 4].map((r) => s1.P.l.filter((x) => x[1] === r).length);
check(s1.P && s1.P.v === 1 && s1.P.since === null && s1.P.l.length === 15 && rounds.join() === "8,4,2,1", "G.poHist: all 15 series of the first playoffs, counted from the start", JSON.stringify({ since: s1.P.since, rounds }));
const key = (l) => l.map((x) => x.join()).sort().join("|");
check(key(s1.P.l) === key(s1.done) && s1.P.l.every((x, i) => i === 0 || x[1] >= s1.P.l[i - 1][1]), "each series: season, round, winner, loser and the wins, as the bracket had them, in order");
check(s1.P.l.every((x) => x[4] === 4 && x[5] >= 0 && x[5] <= 3 && x[2] !== x[3]) && s1.P.l.find((x) => x[1] === 4)[2] === s1.champ, "4-x series, and the Finals winner is the champion");

// ---------- the team page: Playoff history ----------
const mine = s1.P.l.filter((x) => x[2] === s1.u || x[3] === s1.u);
const tp = await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.render(); const s = document.querySelector(".hi-ph"); return s ? { h: s.querySelector("h2").innerText, rows: [...s.querySelectorAll(".list > div")].map((d) => d.innerText.replace(/\s+/g, " ")) } : null; });
const won = mine.filter((x) => x[2] === s1.u).length;
check(mine.length >= 1 && tp && tp.rows.length === mine.length && tp.h.includes(`${won}–${mine.length - won} in series`), "team page: your series and your series record", JSON.stringify(tp && tp.h));
const first = mine[mine.length - 1], expect = await ev((r) => { const H = window.HG, G = H.G, w = r[2] === G.userTid, o = G.teams[w ? r[3] : r[2]]; return w ? `Beat the ${o.region} ${o.name} ${r[4]}–${r[5]}` : `Lost ${r[5]}–${r[4]} to the ${o.region} ${o.name}`; }, first);
check(tp && tp.rows[0].startsWith("2015–16") && tp.rows[0].includes(expect), "team page: newest series first, with the opponent and the score", tp && tp.rows[0]);
await ev(() => { const s = document.querySelector(".hi-ph"); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); }); await shot("f8-team");
// Another team's page.
const other = s1.P.l.find((x) => x[2] !== s1.u && x[3] !== s1.u);
const tp2 = await ev((tid) => { const H = window.HG; H.UI.viewTid = tid; H.render(); const s = document.querySelector(".hi-ph"); return s ? s.querySelectorAll(".list > div").length : 0; }, other[3]);
check(tp2 === s1.P.l.filter((x) => x[2] === other[3] || x[3] === other[3]).length, "another team's page lists its series");

// ---------- the head-to-head sheet: series records ----------
const hh = await ev(() => { const H = window.HG, G = H.G; H.UI.viewTid = null; H.UI.sheet = { k: "tlog", tid: G.userTid }; H.render(); const s = document.querySelector(".sheet"), t = s.querySelector(".hi-pst"); return { txt: s.innerText, rows: t ? [...t.querySelectorAll("tr")].slice(1).map((r) => [...r.querySelectorAll("td")].map((d) => d.innerText.replace(/\s+/g, " "))) : [] }; });
check(/Playoff series/i.test(hh.txt) && hh.rows.length === mine.length && hh.rows.every((r) => /^[01]–[01]$/.test(r[1]) && /^(Won|Lost) 2015–16/.test(r[2])), "head-to-head sheet: a series record against each team met", JSON.stringify(hh.rows));
await ev(() => { const s = document.querySelector(".sheet"), t = s.querySelector(".hi-pst"); s.scrollTop = t.offsetTop - 120; }); await shot("f8-h2h");

// ---------- a reload keeps it ----------
await ev(() => { window.HG.save(); });
await page.reload({ waitUntil: "networkidle2" }); await sleep(700);
check(await ev((n) => window.HG.G.poHist.l.length === n && window.HG.G.poHist.since === null, s1.P.l.length), "kept in the save, and the migration leaves it alone after a reload");

// ---------- season two: rivals ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); { const G = H.G; const ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); H.playDays(3); });
check(await ev(() => window.HG.G.season === 2017 && window.HG.G.phase === "regular"), "season two has started");
// A team you have met in two of the last five postseasons is a rival: two earlier meetings with your next opponent.
const rv = await ev(() => {
	const H = window.HG, G = H.G, u = G.userTid; let x = null;
	for (let d = G.day; d < G.sched.length && x == null; d++) { const g = G.sched[d].find((y) => y.includes(u)); if (g) x = g[0] === u ? g[1] : g[0]; }
	G.poHist.l.unshift([2014, 2, x, u, 4, 3], [2015, 1, u, x, 4, 1]);
	// An evenly matched division rival: both teams over .500 last season and within four wins of each other.
	const div = HI_div(G.teams[u]), mate = G.teams.find((t) => t.tid !== u && t.tid !== x && HI_div(t) === div);
	const last = (t) => t.hist[t.hist.length - 1]; for (const t of G.teams) if (t.tid !== u && HI_div(t) === div) last(t).splice(1, 2, 30, 52);
	last(G.teams[u]).splice(1, 2, 50, 32); last(mate).splice(1, 2, 47, 35);
	HI.riv = null; const m = HI_rivals(u);
	H.UI.tab = "home"; H.UI.sheet = null; H.render();
	const up = [...document.querySelectorAll("section")].find((s) => /^Coming up/.test(s.querySelector("h2") ? s.querySelector("h2").textContent : ""));
	const rows = up ? [...up.querySelectorAll(".list > div")].map((d) => ({ ab: d.querySelector(".team span").textContent, tag: !!d.querySelector(".hi-riv") })) : [];
	const met = G.poHist.l.filter((r) => (r[2] === u && r[3] === x) || (r[2] === x && r[3] === u)).length; // 3 if you also met in 2015-16
	return { met, x, xab: G.teams[x].ab, mate: mate.tid, mab: mate.ab, keys: [...m.keys()], why: [...m.values()].map((v) => HI_rivWhy(u, v)), rows };
});
check(rv.keys.length === 2 && rv.keys[0] === rv.x && rv.keys[1] === rv.mate, "rivals: the playoff rival first, then the division rival", JSON.stringify(rv.why));
check(rv.why[0] === `${rv.met} playoff meetings since 2013–14` && /^division rival: GSW 50–32, \w+ 47–35 in 2015–16$/.test(rv.why[1]), "the reasons, in words", JSON.stringify(rv.why));
check(rv.rows.length && rv.rows.every((r) => r.tag === (r.ab === rv.xab || r.ab === rv.mab)) && rv.rows.some((r) => r.tag), "Home, Coming up: the Rival tag on rivals only", JSON.stringify(rv.rows));
await ev(() => { const s = [...document.querySelectorAll("section")].find((x) => x.querySelector("h2") && /^Coming up/.test(x.querySelector("h2").textContent)); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); }); await shot("f8-coming");
const sc = await ev((ab) => { const H = window.HG; H.UI.sheet = { k: "sched" }; H.render(); const rows = [...document.querySelectorAll(".sheet .list > div")].filter((d) => d.querySelector(".mute .team")); return { n: rows.length, tagged: rows.filter((d) => d.querySelector(".hi-riv")).map((d) => d.querySelector(".team span").textContent) }; }, rv.xab);
const want = await ev((ids) => { const G = window.HG.G, u = G.userTid; let n = 0; for (let d = G.day; d < G.sched.length; d++) { const g = G.sched[d].find((y) => y.includes(u)); if (g && ids.includes(g[0] === u ? g[1] : g[0])) n++; } return n; }, [rv.x, rv.mate]);
check(sc.n > 60 && sc.tagged.length === want && sc.tagged.every((a) => a === rv.xab || a === rv.mab), "schedule: every game left against a rival is tagged", `${sc.tagged.length} of ${sc.n}, want ${want}`);
const tr = await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.render(); const s = document.querySelector(".hi-ph"); return s ? [...s.querySelectorAll("p.note")].filter((p) => p.querySelector(".hi-riv")).map((p) => p.innerText) : []; });
check(tr.length === 2 && tr[0].includes(`${rv.met} playoff meetings since 2013–14`) && /division rival/.test(tr[1]), "team page: who the rivals are and why", JSON.stringify(tr));
await ev(() => { const s = document.querySelector(".hi-ph"); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); }); await shot("f8-team-rivals");

// ---------- season two's playoffs: rematch, revenge, Finals rematch ----------
// Your players are made better first, so the team surely makes the playoffs. (+8 overall was not always enough: when
// the stars leave in the first offseason the team can fall to 28-54, about one run in twelve.)
await ev(() => { const H = window.HG, G = H.G; for (const p of G.players) if (p.tid === G.userTid) { p.ovr = Math.min(99, p.ovr + 20); p.r = p.r.map((v) => Math.min(99, v + 20)); } H.playDays(999); });
const ps = await ev(() => { const G = window.HG.G, u = G.userTid, s = G.po && G.po.series.find((x) => x.a === u || x.b === u); return s ? { o: s.a === u ? s.b : s.a, phase: G.phase } : { o: null, phase: G.phase }; });
check(ps.phase === "playoffs" && ps.o != null, "you are in the playoffs again", JSON.stringify(ps));
if (ps.o == null) { console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)])); process.exit(1); }
// Last year's meeting with this opponent: they won it, and no meeting before it (the opponent can be the playoff rival
// given 2014 and 2015 meetings above, which made it "the fourth year running"). The rematch line comes at the start of
// the series.
const rm = await ev((o) => {
	const H = window.HG, G = H.G, u = G.userTid; G.poHist.l = G.poHist.l.filter((r) => !(r[0] <= 2016 && (r[2] === o || r[3] === o) && (r[2] === u || r[3] === u)));
	G.poHist.l.push([2016, 3, o, u, 4, 2]); G.news = G.news.filter((n) => !/rematch/i.test(n.t)); HI.phSeen.clear(); H.save();
	const n = G.teams[o]; return { got: G.news.filter((x) => /^Playoff rematch/.test(x.t)).map((x) => x.t), want: `Playoff rematch: you face the ${n.region} ${n.name} for the second year running. They knocked you out last year.` };
}, ps.o);
check(rm.got.length === 1 && rm.got[0] === rm.want, "news: the rematch when the series starts", rm.got.join(" | "));
await ev(() => { window.HG.save(); });
check((await newsLike(/^Playoff rematch/)).length === 1, "the rematch line is written once");
// Revenge: their players are made much weaker for this series, so you knock them out.
const rg = await ev((o) => { const H = window.HG, G = H.G; for (const p of G.players) if (p.tid === o) { p.ovr = 35; p.r = p.r.map((v) => Math.min(v, 30)); } H.playPlayoffs("round"); const n = G.teams[o]; return { out: G.poHist.l.some((r) => r[0] === 2017 && r[1] === 1 && r[2] === G.userTid && r[3] === o), got: G.news.filter((x) => /^Revenge/.test(x.t)).map((x) => x.t), want: `Revenge: you knock out the ${n.region} ${n.name}, who ended your season last year.` }; }, ps.o);
check(rg.out && rg.got.length === 1 && rg.got[0] === rg.want, "news: revenge on the team that ended your season last year", rg.got.join(" | "));
// Now your team goes out, and two other teams reach the Finals: last year's Finals were between them too.
const fr = await ev(() => {
	const H = window.HG, G = H.G, u = G.userTid; for (const p of G.players) if (p.tid === u) { p.ovr = 35; p.r = p.r.map((v) => Math.min(v, 30)); }
	for (let i = 0; i < 10 && G.phase === "playoffs" && G.po.round < 4; i++) H.playPlayoffs("round");
	const f = G.po.series[0]; if (!f || f.a === u || f.b === u) return { skip: true };
	G.poHist.l = G.poHist.l.filter((r) => !(r[0] === 2016 && r[1] === 4)); G.poHist.l.push([2016, 4, f.b, f.a, 4, 1]); HI.phSeen.clear(); H.save();
	const A = G.teams[f.a], B = G.teams[f.b]; return { got: G.news.filter((x) => /^Finals rematch/.test(x.t)).map((x) => x.t), want: `Finals rematch: the ${A.region} ${A.name} and the ${B.region} ${B.name} meet in the Finals for the second year running.`, round: G.po.round };
});
check(!fr.skip && fr.got.length === 1 && fr.got[0] === fr.want, "news: a Finals rematch between two other teams", JSON.stringify(fr));
await ev(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; H.UI.tab = "home"; H.UI.nf = ""; H.render(); });
const s2 = await ev(() => window.HG.G.poHist.l.filter((r) => r[0] === 2017).length);
check(s2 === 15, "season two's 15 series are kept too", String(s2));
await ev(() => { const l = [...document.querySelectorAll(".list > div")].find((d) => /^(Revenge|Playoff rematch)/.test(d.textContent.trim())); if (l) window.scrollTo(0, l.getBoundingClientRect().top + window.scrollY - 300); }); await shot("f8-news");

// ---------- old saves (old/v20): MIGRATIONS gives them G.poHist ----------
const old = await browser.newPage(); await old.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(old, errors, { prefix: "old: " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(900);
// (a) In the middle of the first playoffs: the finished series are still in the bracket.
const sa = await old.evaluate(() => { localStorage.clear(); const H = window.HG, G = () => H.G; H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); H.playDays(999); H.playPlayoffs("round"); H.playPlayoffs("day"); H.playPlayoffs("day"); H.playPlayoffs("day"); H.playPlayoffs("day"); H.save(true); const po = G().po; return { s: localStorage.getItem("hardwoodgm1"), phase: G().phase, has: !!G().poHist, round: po.round, done: (po.done || []).length, fin: po.series.filter((x) => x.wa === (x.n || 4) || x.wb === (x.n || 4)).length }; });
check(sa.phase === "playoffs" && !sa.has && sa.round === 2 && sa.done === 8, "old/v20 save in the second round, without G.poHist", JSON.stringify({ round: sa.round, done: sa.done, fin: sa.fin }));
await ev((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); }, sa.s);
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const oa = await ev(() => { const H = window.HG, G = H.G; return { P: G.poHist, r: G.po.round }; });
check(oa.P && oa.P.since === null && oa.P.l.length === 8 + sa.fin && oa.P.l.every((x) => x[0] === 2004), "old save: the finished series come from its bracket", JSON.stringify({ n: oa.P && oa.P.l.length, since: oa.P && oa.P.since }));
await ev(() => { const H = window.HG; H.playPlayoffs("all"); H.UI.sheet = null; H.save(); });
check(await ev(() => window.HG.G.poHist.l.filter((r) => r[0] === 2004).length === 15 && new Set(window.HG.G.poHist.l.map((r) => r.slice(0, 4).join())).size === 15), "old save: plays on to all 15 series, none twice");
// (b) In its second season: series count from that season on.
const sb = await old.evaluate(() => { localStorage.clear(); const H = window.HG; H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); H.playDays(999); H.playPlayoffs("all"); H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); { const G = H.G; const ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); H.playDays(20); H.save(true); return { s: localStorage.getItem("hardwoodgm1"), season: H.G.season, has: !!H.G.poHist }; });
await old.close();
check(sb.season === 2005 && !sb.has, "old/v20 save in its second season, without G.poHist");
await ev((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); }, sb.s);
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const ob = await ev(() => { const H = window.HG, G = H.G; H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = G.poHist.l[G.poHist.l.length - 1][2]; H.render(); const s = document.querySelector(".hi-ph"); return { since: G.poHist.since, n: G.poHist.l.length, seasons: [...new Set(G.poHist.l.map((r) => r[0]))], note: s ? s.innerText : "" }; });
check(ob.since === 2005 && ob.n === 15 && ob.seasons.join() === "2005", "old save: counting starts with the season it was in", JSON.stringify(ob));
check(/Series are counted from 2004–05, when this page arrived/.test(ob.note), "old save: the team page says when counting started (the champion's page)");

// ---------- divisions in leagues whose teams never move ----------
// Invented-player leagues (and real ones with the real league's history turned off) keep their first season's teams,
// so a division rival is judged by that season's divisions, not today's.
const dv = await ev(() => {
	const H = window.HG; localStorage.clear(); H.newGame(1990, 0, { fake: true }); const G = H.G, s = H.DATA.s1990;
	const want = G.teams.map((t) => { const d = s.teams.find((x) => x[8] === t.fr); return d ? d[6] : null; }), got = G.teams.map((t) => HI_div(t));
	G.set = G.set || {}; G.fake = false; G.set.timeline = 0; G.season = 2001; const off = G.teams.map((t) => HI_div(t)); G.set.timeline = 1; const on = G.teams.map((t) => HI_div(t)); G.fake = true; G.season = 1990;
	return { fake: got.join() === want.join() && got.every((x) => x != null), off: off.join() === want.join(), on: on.join() !== want.join() };
});
check(dv.fake && dv.off && dv.on, "divisions: the first season's for invented players or with real history off, that season's otherwise", JSON.stringify(dv));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
