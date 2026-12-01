// F7: Milestones, records and franchise legends. League records and season records make the news only after the
// league's first season; career milestones and moves up this league's career points list make it any time. Franchise
// legends (G.legends) keep the totals of players who retire or go unsigned; Honor him marks a retired great of your
// franchise; a save from old/v20 gets G.legends from MIGRATIONS and keeps working.
// Screenshots: set SHOTS=<folder> to save the 390x844 views.
// (Since Stage 32 the legends are on Team > History, which the team-page checks open: UI.rpage = "history".)
import { GAME, OLD20, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (process.env.SHOTS) { await sleep(350); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const newsLike = (re) => ev((src) => window.HG.G.news.map((n) => n.t).filter((t) => new RegExp(src).test(t)), re.source);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
for (let i = 0; i < 40 && !(await ev(() => !!window.HG.HIST)); i++) await sleep(100);
await ev(() => { localStorage.clear(); const H = window.HG; H.UI.season = 1998; H.newGame(1998, H.DATA.s1998.teams.findIndex((t) => t[0] === "CHI")); H.UI.tab = "home"; H.render(); });

// ---------- the first season: records are set quietly ----------
await ev(() => { window.HG.playDays(999); });
// Michael Jordan (35) retires at the end of it: his rating is dropped below 60 just before the playoffs. He has one
// season with Chicago in this league and thirteen real ones before it.
const cu = await ev(() => { const H = window.HG, G = H.G, p = G.players.find((x) => x.n === "Michael Jordan"); p.ovr = 55; return { id: p.id, gp: p.s[0] }; });
await ev(() => { const H = window.HG; H.playPlayoffs("all"); });
const s1 = await ev(() => { const H = window.HG, G = H.G; return { rec: G.news.filter((n) => /^(League|Season) record/.test(n.t)).length, recG: G.rec.g.filter(Boolean).length, L: G.legends, tid: G.userTid, gone: !G.players.some((p) => p.n === "Michael Jordan") }; });
check(s1.rec === 0 && s1.recG === 6, "no record news in the league's first season", JSON.stringify({ rec: s1.rec, set: s1.recG }));
check(s1.L && Array.isArray(s1.L.ab[1998]) && s1.L.ab[1998].length === 29 && s1.L.since === null, "G.legends: this season's abbreviations kept", JSON.stringify(s1.L && s1.L.ab[1998] && s1.L.ab[1998].slice(0, 4)));
const cr = (s1.L.ret[String(s1.tid)] || []).find((r) => r[1] === "Michael Jordan");
check(s1.gone && cr && cr[2] === cu.gp && cr[6] === 1998 && cr[7] === 1998 && cr[8] >= 800, "a retired franchise great is kept with his real games for the team", JSON.stringify(cr));
// (how many franchises have a retiree after one season is random: 4 to 8 in twelve runs)
check(Object.keys(s1.L.ret).length >= 1 && Object.values(s1.L.ret).every((l) => l.length >= 1 && l.length <= 20), "retired players are kept per franchise", JSON.stringify(Object.values(s1.L.ret).map((l) => l.length)));
// The pruning itself, checked directly: thirty made-up retirees of one franchise; the top five in each stat stay
// (twenty at most) and the rest go.
const pr = await ev(() => {
	const L = { ret: {}, hon: {} }, rows = [];
	for (let k = 0; k < 30; k++) { const a = [100 + k, (k * 37) % 1000, (k * 53) % 700, (k * 71) % 500, 2000, 2010]; rows.push([9e6 + k, ...a]); HI_keep(L, 0, { id: 9e6 + k, n: "Made Up " + k, gen: true }, a); }
	const kept = new Set(L.ret["0"].map((r) => r[0])), top = HI_STATS.every(([, i]) => rows.slice().sort((x, y) => y[1 + i] - x[1 + i]).slice(0, HI_LN).every((r) => kept.has(r[0])));
	return { n: kept.size, top };
});
check(pr.n <= 20 && pr.n < 30 && pr.top, "retired players kept per franchise: at most the top five in each stat", JSON.stringify(pr));

// ---------- the season in review offers Honor him for him ----------
await ev(() => { window.HG.render(); });
const rv = await ev(() => { const H = window.HG, s = document.querySelector(".sheet"); return { k: H.UI.sheet && H.UI.sheet.k, btn: s ? [...s.querySelectorAll('[data-a="hihonor"]')].map((b) => b.closest("div").querySelector("b").textContent) : [] }; });
check(rv.k === "review" && rv.btn.includes("Michael Jordan"), "the review offers Honor him for him", JSON.stringify(rv));
if (rv.btn.length) { await ev(() => { const s = document.querySelector(".sheet"), b = s.querySelector('[data-a="hihonor"]'); s.scrollTop = b.closest("div").offsetTop - 200; }); await shot("review-honor"); }
// ---------- Honor him, from the team page ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.render(); });
const can = await ev(() => [...document.querySelectorAll('.hi-leg [data-a="hihonor"]')].map((b) => b.closest("div").querySelector("b").textContent));
check(can.includes("Michael Jordan"), "team page: a retired great can be honored", JSON.stringify(can));
if (can.length) { await ev(() => { const b = document.querySelector('.hi-leg [data-a="hihonor"]'); window.scrollTo(0, b.getBoundingClientRect().top + window.scrollY - 400); }); await shot("team-honor"); }
await ev((id) => { document.querySelector(`.hi-leg [data-a="hihonor"][data-id="${id}"]`).click(); }, cu.id);
const hn = await ev(() => { const H = window.HG, G = H.G; return { hon: G.legends.hon[String(G.userTid)], news: G.news[0].t, btn: !!document.querySelector('.hi-leg [data-a="hihonor"]') }; });
check(hn.hon && hn.hon.length === 1 && hn.hon[0][1] === "Michael Jordan" && hn.hon[0][2] === 1998 && /^The Chicago Bulls honor Michael Jordan/.test(hn.news), "Honor him: kept and in the news", hn.news);
check(!hn.btn, "the button goes once he is honored");
// The team page: legends with him in it, marked honored.
const tp = await ev(() => { const H = window.HG, G = H.G, sec = document.querySelector(".hi-leg"); if (!sec) return null; const rows = [...sec.querySelectorAll(".list > div")].map((d) => ({ n: d.querySelector("b").textContent, v: +d.querySelector(".hi-r").textContent.replace(/,/g, ""), hon: !!d.querySelector(".tag.ok") })); return { rows, txt: sec.innerText }; });
const want = await ev(() => { const H = window.HG, G = H.G, ab = G.teams[G.userTid].ab, l = G.players.map((p) => [p.n, ((p.h || []).find((x) => x[0] === 1998 && x[1] === ab) || [])[5] || 0]); for (const r of G.legends.ret[String(G.userTid)] || []) l.push([r[1], r[3]]); return l.sort((a, b) => b[1] - a[1]).slice(0, 5); });
check(tp && tp.rows.length === 5 && tp.rows.every((r, i) => r.n === want[i][0] && r.v === want[i][1]), "team page: franchise points leaders, retired players included", JSON.stringify(tp && tp.rows.map((r) => r.n + " " + r.v)));
check(tp && tp.rows.some((r) => r.n === "Michael Jordan" && r.hon) && /Honored: Michael Jordan \(1997–98\)/.test(tp.txt), "team page: he is marked honored");
await ev(() => { const s = document.querySelector(".hi-leg"); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); }); await shot("team-legends");
await ev(() => { document.querySelector('.hi-leg [data-a="hileg"][data-k="2"]').click(); }); await sleep(50);
check(/Rebounds for this franchise/.test(await ev(() => document.querySelector(".hi-leg").innerText)), "the Rebounds chip switches the list");

// ---------- a player who goes unsigned leaves the league at the start of next season, and is kept ----------
await ev(() => { const H = window.HG; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); });
// startSeason drops the free agents past the best 60; here the top scorer left is let go and dropped that way.
const un = await ev(() => { const H = window.HG, G = H.G, ab = G.teams[G.userTid].ab, ps = G.players.filter((p) => p.tid === G.userTid && (p.h || []).some((x) => x[0] === 1998 && x[1] === ab)).sort((a, b) => b.h[b.h.length - 1][5] - a.h[a.h.length - 1][5]), p = ps[0]; p.tid = -1; p.ovr = 30; G.order = G.order.filter((id) => id !== p.id); return { id: p.id, n: p.n }; });
await ev((id) => { const H = window.HG, G = H.G; H.fillMine(); G.players = G.players.filter((p) => p.id !== id); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); }, un.id);
const lv = await ev((id) => { const H = window.HG, G = H.G; return { season: G.season, here: G.players.some((p) => p.id === id), kept: (G.legends.ret[String(G.userTid)] || []).some((r) => r[0] === id) }; }, un.id);
check(lv.season === 1999 && !lv.here && lv.kept, "an unsigned player who leaves the league keeps his franchise totals", `${un.n} ${JSON.stringify(lv)}`);

// ---------- season two: records, milestones and the career list make the news ----------
const setup = await ev(() => {
	const H = window.HG, G = H.G, mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr), m = mine[0], a = mine[1];
	G.rec.g[0] = [5, "Old Mark", "XXX", 1998]; G.rec.s[0] = [3, "Old Average", "XXX", 1998];
	m.c[1] = 19995 - m.s[2]; a.c[1] = 59995 - a.s[2]; G.hof.unshift({ n: "Test Legend", y: 2000, gp: 1000, pts: 60000, mvp: 0 });
	H.save(); return { m: m.n, a: a.n };
});
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
await ev(() => { window.HG.playDays(10); });
const ln = await newsLike(/^League record: /), ms = await newsLike(/^Milestone: /), ps = await newsLike(/ passes .+ on this league's career points list/);
check(ln.some((t) => /scores \d+ points, the most in one game since this league began\. The old mark was 5, by Old Mark in 1997–98\./.test(t)), "a league record in season two makes the news", ln[ln.length - 1]);
check(ms.some((t) => t === `Milestone: ${setup.m} (CHI) reaches 20,000 career points.`), "a 20,000-point milestone makes the news", ms.join(" | "));
check(ps.some((t) => t.startsWith(`${setup.a} passes Test Legend for 1st on this league's career points list, with `)), "passing someone on this league's career list makes the news", ps.join(" | "));
const once = await newsLike(/reaches 20,000 career points/); check(once.length === 1, "a milestone is announced once", String(once.length));
await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); });
const sr = await newsLike(/^Season record: /);
check(sr.some((t) => /averaged [\d.]+ points a game in 1998–99, the best since this league began\. The old mark was 3, by Old Average in 1997–98\./.test(t)), "a season record makes the news", sr[0]);
// Moving into 10th past someone is a pass too (the list keeps an eleventh), and the same pass is news once a season
// even when two players trade places back and forth.
const p10 = await ev(() => {
	const H = window.HG, G = H.G, L0 = HI_list(), inTop = new Set(L0.map((e) => e[0])), p = G.players.filter((x) => x.tid >= 0 && !inTop.has("p" + x.id)).sort((a, b) => b.c[1] - a.c[1])[0];
	const tenth = L0[9], set = (v) => { p.c[1] = v - (p.s[2] || 0); }, day = () => H.emit("dayEnd", G.day, "regular");
	set(tenth[1] - 1); HI.top = HI_list().map((e) => e[0]);
	set(tenth[1] + 1); day(); set(tenth[1] - 1); day(); set(tenth[1] + 1); day();
	const lines = G.news.filter((x) => x.s === G.season && x.t.startsWith(`${p.n} passes `)).map((x) => x.t);
	return { n: p.n, tenth: tenth[2], lines, rank: HI_list().findIndex((e) => e[0] === "p" + p.id) };
});
check(p10.rank === 9 && p10.lines.length === 1 && p10.lines[0].startsWith(`${p10.n} passes ${p10.tenth} for 10th on this league's career points list`), "moving into 10th is a pass, and the same pass is news once", JSON.stringify(p10));
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "home"; H.UI.nf = ""; H.render(); window.scrollTo(0, 0); });

// ---------- an old save (old/v20): MIGRATIONS gives it G.legends ----------
const old = await browser.newPage(); await old.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true }); watchErrors(old, errors, { prefix: "old: " });
await old.goto(OLD20, { waitUntil: "networkidle2" }); await sleep(900);
const sv = await old.evaluate(() => { localStorage.clear(); const H = window.HG; H.newGame(2004, H.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); H.playDays(999); H.playPlayoffs("all"); H.save(true); return { s: localStorage.getItem("hardwoodgm1"), phase: H.G.phase, hasLeg: !!H.G.legends }; });
await old.close();
check(sv.phase === "draft" && !sv.hasLeg, "old/v20 save made in the offseason, without legends");
await ev((s) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", s); }, sv.s);
await page.reload({ waitUntil: "networkidle2" }); await sleep(800);
const ol = await ev(() => { const H = window.HG, G = H.G; H.UI.sheet = null; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.render(); const sec = document.querySelector(".hi-leg"); const ab = G.teams[G.userTid].ab, top = G.players.map((p) => [p.n, ((p.h || []).find((x) => x[0] === 2004 && x[1] === ab) || [])[5] || 0]).sort((a, b) => b[1] - a[1])[0]; return { L: G.legends, first: sec ? sec.querySelector(".list > div b").textContent : null, top, note: sec ? sec.innerText : "" }; });
check(ol.L && ol.L.since === 2005 && typeof ol.L.ret === "object" && typeof ol.L.hon === "object", "old save: G.legends from MIGRATIONS, counting from 2004-05's departures", JSON.stringify(ol.L));
check(ol.first === ol.top[0] && /Players who left before 2004–05 are not counted/.test(ol.note), "old save: team page legends from players' season rows", `${ol.first} / ${ol.top[0]}`);
const ag = await ev(() => { const H = window.HG; H.UI.sheet = null; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); H.playDays(10); H.save(); return H.G.season; });
await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
const ol2 = await ev(() => { const H = window.HG, G = H.G; H.UI.sheet = null; H.UI.tab = "roster"; H.UI.rpage = "history"; H.UI.viewTid = null; H.render(); const b = document.querySelector(".hi-leg .list > div b"); return { since: G.legends.since, ab: Object.keys(G.legends.ab), top: b ? b.textContent : null }; });
check(ag === 2005 && ol2.since === 2005 && !ol2.ab.includes("2004") && ol2.top, "old save: plays on, and the migration is idempotent after a reload", JSON.stringify(ol2));

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
