// F3: Real life next to your league. The table of real results (real-seasons.js), the season sheet's "In real life",
// the player page's "What really happened" (his real seasons next to this league's, and a faint real-life rating
// line), and the team page's real roster of the season with where each player is in this league now. Invented-player
// leagues show none of it. Screenshots: set SHOTS=<folder> to save the 390x844 views.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch(), page = await phonePage(browser), errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (process.env.SHOTS) { await sleep(350); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
const text = (sel) => ev((sel) => { const s = document.querySelector(sel); return s ? s.innerText : ""; }, sel);

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
for (let i = 0; i < 40 && !(await ev(() => !!window.HG.HIST)); i++) await sleep(100);

// ---------- the table ----------
const tb = await ev(() => {
	const R = window.REAL_SEASONS, ys = Object.keys(R).map(Number), bad = [];
	for (const y of ys) { const r = R[y]; for (const k of ["champ", "runnerUp", "result", "mvp", "finalsMvp"]) if (typeof r[k] !== "string" || !r[k]) bad.push(y + k); if (!/^4-[0-3]$/.test(r.result)) bad.push(y + "result"); if (r.champ === r.runnerUp) bad.push(y + "same"); }
	return { n: ys.length, lo: Math.min(...ys), hi: Math.max(...ys), bad, r1998: R[1998], r2026: R[2026], frozen: Object.isFrozen(R) };
});
check(tb.n === 37 && tb.lo === 1990 && tb.hi === 2026 && !tb.bad.length && tb.frozen, "REAL_SEASONS: 1990 to 2026, every field filled", JSON.stringify({ n: tb.n, bad: tb.bad }));
check(JSON.stringify(tb.r1998) === JSON.stringify({ champ: "Chicago Bulls", runnerUp: "Utah Jazz", result: "4-2", mvp: "Michael Jordan", finalsMvp: "Michael Jordan" }), "1998 is the 1997-98 season", JSON.stringify(tb.r1998));
check(tb.r2026.champ === "New York Knicks" && tb.r2026.runnerUp === "San Antonio Spurs" && tb.r2026.finalsMvp === "Jalen Brunson", "2026 is the 2025-26 season", JSON.stringify(tb.r2026));
// Every MVP and Finals MVP is a player the game knows, spelled the same way.
const names = await ev(() => { const H = window.HG, all = new Set(H.DATA.players.map((b) => b[0])), miss = []; for (const [y, r] of Object.entries(window.REAL_SEASONS)) for (const n of [r.mvp, r.finalsMvp]) if (!all.has(n)) miss.push(y + " " + n); return miss; });
check(!names.length, "award winners are spelled as in data.json", names.join(", "));

// ---------- a 1998 Bulls league, one season played ----------
await ev(() => { localStorage.clear(); const H = window.HG; H.UI.season = 1998; H.newGame(1998, H.DATA.s1998.teams.findIndex((t) => t[0] === "CHI")); H.UI.tab = "home"; H.render(); });
await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null; H.render(); });
await ev(() => { const H = window.HG; H.UI.sheet = { k: "season", s: 1998 }; H.render(); });
// C13's "What really happened" lines open with the same real Finals ("The season"): once they are on the sheet, this
// block steps aside so the real result shows once (verify fix). Without those lines the block shows.
for (let i = 0; i < 40 && !(await ev(() => !!document.querySelector(".sheet .st-cmp"))); i++) await sleep(100);
// Counted without the "Here:" lines (this league's own results): a league whose Finals repeat the real ones (the Bulls
// over the Jazz, about one league in ten) names that matchup there too.
const once = await text(".sheet"), finals = (once.replace(/Here: [^\n]*/g, "").match(/Chicago Bulls beat (the )?Utah Jazz/g) || []).length;
check(finals === 1 && !/IN REAL LIFE/i.test(once) && /WHAT REALLY HAPPENED/i.test(once) && /Real: Chicago Bulls beat Utah Jazz 4.2\. MVP Michael Jordan, Finals MVP Michael Jordan\./.test(once), "season sheet: the real 1997-98 Finals shown once, in What really happened", `${finals} times`);
// While the real stats are still loading (HIST not there yet), What really happened has no lines: this block shows.
const ss = await ev(() => { const H = window.HG, h = HIST; HIST = null; H.render(); const t = document.querySelector(".sheet").innerText; HIST = h; H.render(); return t; });
check(/IN REAL LIFE/i.test(ss) && ss.includes("the Chicago Bulls beat the Utah Jazz 4–2") && /MVP\s+Michael Jordan/.test(ss) && (ss.match(/Chicago Bulls beat (the )?Utah Jazz/g) || []).length === 1, "season sheet before those lines: the real 1997-98 Finals and MVP", (ss.match(/Chicago Bulls beat (the )?Utah Jazz/g) || []).length + " times");

// ---------- the player page: what really happened ----------
// Play into 1998-99 so a player has a finished league season and one in progress.
await ev(() => { const H = window.HG; H.UI.sheet = null; H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.fillMine(); { const G = H.G, ps = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr); while (ps.length > 15) { const p = ps.shift(); p.tid = -1; G.order = G.order.filter((id) => id !== p.id); } } H.faAdvance(30); });
// Opening day of 1998-99 (verify fix): the season under way says "No games yet this season" for every player on a team,
// not "Did not play in this league" (kept for past seasons). A free agent who played earlier this season says so.
const day0 = await ev(() => {
	const H = window.HG, G = H.G, was = HI.realOn; HI.realOn = true;
	const p = G.players.filter((x) => x.tid >= 0 && !x.gen && (x.h || []).some((h) => h[0] === 1998) && H.HIST[PIDX[x.n + "|" + x.born]] && H.HIST[PIDX[x.n + "|" + x.born]].some((r) => r[0] === 1999)).sort((a, b) => b.ovr - a.ovr)[0];
	H.UI.sheet = { k: "player", id: p.id, sec: "st" }; H.render(); const t = document.querySelector(".sheet .hi-rt").innerText.replace(/\s+/g, " ");
	const fa = HI_realPlayer({ ...p, tid: -1, s: p.s.map((v, k) => (k === 0 ? 12 : v)) }).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
	HI.realOn = was; H.UI.sheet = null; H.render();
	return { n: p.n, day: G.day, ph: G.phase, t, fa };
});
check(day0.day === 0 && day0.ph === "regular" && /1998–99 here, so far No games yet this season/.test(day0.t) && !/Did not play in this league/.test(day0.t), "opening day: the season under way says no games yet", `${day0.n}: ${day0.t.slice(0, 120)}`);
check(/1998–99 here, so far Free agent now, after 12 games this season/.test(day0.fa), "a free agent who played earlier this season", day0.fa.slice(0, 160));
await ev(() => { window.HG.playDays(20); });
const pip = await ev(() => { const H = window.HG, G = H.G; let p = G.players.find((x) => x.n === "Scottie Pippen"); if (!p || p.tid < 0) p = G.players.filter((x) => x.tid >= 0 && !x.gen && (x.h || []).some((h) => h[0] === 1998) && x.s[0] > 5).sort((a, b) => b.ovr - a.ovr)[0]; const i = H.DATA.players.findIndex((b) => b[0] === p.n && b[1] === p.born); return { id: p.id, n: p.n, i, h: (p.h || []).find((h) => h[0] === 1998), real: (H.HIST[i] || []).filter((x) => x[0] >= 1998 && x[0] <= 1999) }; });
await ev((id) => { const H = window.HG; H.UI.sheet = { k: "player", id, sec: "st" }; H.render(); }, pip.id); // (Stage 30: Real life sits under his seasons, in the Stats part)
const p0 = await text(".sheet");
check(/REAL LIFE/i.test(p0) && /What really happened/.test(p0) && !/1997–98\s*here/.test(p0), "player page: the What really happened chip, closed at first", pip.n);
await ev(() => { document.querySelector('[data-a="hireal"]').click(); }); await sleep(100);
const p1 = await text(".sheet"), pg = (v, g) => (Math.round(v / g * 10) / 10).toFixed(1);
const r98 = pip.real.find((x) => x[0] === 1998), r99 = pip.real.find((x) => x[0] === 1999);
check(/1997–98\s*here/.test(p1) && p1.includes(pg(pip.h[5], pip.h[3])), "this league's 1997-98 line", `${pip.h[1]} ${pg(pip.h[5], pip.h[3])}`);
const ab98 = r98 ? await ev((code) => realAb(1998, code), r98[1]) : "";
check(r98 && p1.includes(pg(r98[5], r98[3])) && p1.includes(ab98), "his real 1997-98 line under it", r98 ? `${ab98} ${pg(r98[5], r98[3])}` : "none");
check(/1998–99\s*here, so far/.test(p1), "the season in progress, so far");
check(!r99 || p1.includes(pg(r99[5], r99[3])), "his real 1998-99 line", r99 ? `${r99[1]} ${pg(r99[5], r99[3])}` : "none");
const chart = await ev(() => { const s = document.querySelector(".sheet svg.hi-chart"); return s ? { lines: s.querySelectorAll("polyline").length, dash: !!s.querySelector("polyline[stroke-dasharray]"), label: s.getAttribute("aria-label") } : null; });
check(chart && chart.dash && /real life/.test(chart.label), "the rating chart has a faint real-life line", JSON.stringify(chart));
await ev(() => { const s = document.querySelector(".sheet"), h = [...s.querySelectorAll("h2")].find((x) => /real life/i.test(x.textContent)); s.scrollTop = h.offsetTop - 60; }); await shot("player-real");
// Real rows name the team the way it was that season: hist.json's franchise codes (OKC for the 1997-98 Sonics, BKN for
// the Nets in New Jersey, NOL for the first Charlotte Hornets) become that season's abbreviations.
check(await ev(() => [[1998, "OKC"], [2005, "BKN"], [1995, "NOL"], [2026, "NYC"], [2024, "GS"], [1997, "MEM"]].map(([s, c]) => realAb(s, c)).join()) === "SEA,NJ,CHH,NYK,GSW,VAN", "real rows: franchise codes become that season's abbreviations");
const gp = await ev(() => { const H = window.HG, p = H.G.players.find((x) => x.n === "Gary Payton"); if (!p) return null; H.UI.sheet = { k: "player", id: p.id, sec: "st" }; H.render(); return [...document.querySelectorAll(".sheet .hi-rl")].map((r) => r.innerText.replace(/\s+/g, " ")); });
check(gp && gp.some((r) => /\bSEA\b/.test(r)) && !gp.some((r) => /\bOKC\b/.test(r)), "Gary Payton's real rows say SEA, not OKC", JSON.stringify(gp));
// His career table's real seasons from before the league (app.js, the same helper, verify fix): 1990-91 to 1996-97 SEA.
// (Stage 30: real seasons are the rows marked pp-real in his season table; the season is the first cell's name)
const gpc = await ev(() => [...document.querySelectorAll(".sheet .pp-body table tr.pp-real")].map((r) => r.cells[0].querySelector(".nm").textContent + " " + r.cells[1].textContent));
check(gpc.length >= 7 && gpc.every((r) => / SEA$/.test(r)), "Gary Payton's career table: his real seasons before the league say SEA", gpc.join(" | "));
// A player with no real seasons (invented) shows nothing.
const gen = await ev(() => { const H = window.HG, p = H.G.players.find((x) => x.gen); if (!p) return "none"; H.UI.sheet = { k: "player", id: p.id, sec: "st" }; H.render(); return /What really happened/.test(document.querySelector(".sheet").innerText) ? "shown" : "hidden"; });
check(gen !== "shown", "an invented player has no real-life section", gen);

// ---------- the team page: the real roster and where they are now ----------
await ev(() => { const H = window.HG; H.UI.sheet = null; H.UI.tab = "roster"; H.UI.viewTid = null; H.render(); });
const t0 = await text("main");
check(/THE REAL 1998–99 BULLS/i.test(t0) && /Show the real roster/.test(t0), "team page: the real 1998-99 Bulls card", (t0.match(/In your league[^\n]*/) || [""])[0]);
// Move one of them to another team, and check every row's where-now against the league.
const moved = await ev(() => { const H = window.HG, G = H.G, snap = H.DATA.s1999, ti = snap.teams.findIndex((d) => d[8] === G.teams[G.userTid].fr), rows = snap.rows.filter((r) => r[1] === ti); for (const r of rows) { const b = H.DATA.players[r[0]], p = G.players.find((x) => x.n === b[0] && x.born === b[1] && x.tid === G.userTid); if (p) { const o = G.teams.find((t) => t.tid !== G.userTid); p.tid = o.tid; G.order = G.order.filter((id) => id !== p.id); return { n: p.n, ab: o.ab }; } } return null; });
await ev(() => { document.querySelector('[data-a="hiroster"]').click(); }); await sleep(300);
const rows = await ev(() => { const H = window.HG, G = H.G, sec = document.querySelector(".hi-rr"); return [...sec.querySelectorAll(".list > div")].map((d) => ({ n: d.querySelector("b").textContent, w: d.querySelector(".hi-r").textContent })); });
const exp = await ev(() => { const H = window.HG, G = H.G, snap = H.DATA.s1999, ti = snap.teams.findIndex((d) => d[8] === G.teams[G.userTid].fr); return snap.rows.filter((r) => r[1] === ti).map((r) => { const b = H.DATA.players[r[0]], p = G.players.find((x) => x.n === b[0] && x.born === b[1]); return { n: b[0], w: !p ? "out" : p.tid === G.userTid ? "With you" : p.tid >= 0 ? "With " + G.teams[p.tid].ab : p.tid === -1 ? "Free agent" : "Draft prospect" }; }); });
const wrong = exp.filter((e) => { const r = rows.find((x) => x.n === e.n); return !r || (e.w === "out" ? !/Out of the league|Retired in/.test(r.w) : !r.w.startsWith(e.w)); });
check(rows.length === exp.length && rows.length >= 10 && !wrong.length, "every real player listed with where he is now", wrong.map((x) => x.n).join(", "));
check(!moved || rows.some((r) => r.n === moved.n && r.w.startsWith("With " + moved.ab)), "a player on another team shows that team", moved ? `${moved.n} → ${moved.ab}` : "none moved");
const ret = await ev(() => { const r = [...document.querySelectorAll(".hi-rr .list > div")].find((d) => /Retired in/.test(d.innerText)); return r ? r.innerText.replace(/\n/g, " ") : ""; });
console.log("retired row:", ret || "(none of them retired)");
await ev(() => { const s = document.querySelector(".hi-rr"); window.scrollTo(0, s.getBoundingClientRect().top + window.scrollY - 70); }); await shot("team-real");
// Another team's page has it too, under their own name.
const other = await ev(() => { const H = window.HG, G = H.G, t = G.teams.find((x) => x.ab === "UTA"); H.UI.viewTid = t.tid; H.render(); return document.querySelector("main").innerText; });
check(/THE REAL 1998–99 JAZZ/i.test(other), "another team's page: their real roster");
// A new league that reuses the id "1" does not inherit the retirements remembered for the old one.
const reuse = await ev(() => { const H = window.HG, before = !!(HI.gone && HI.gone.id === H.G.id && HI.gone.m), id = H.G.id; localStorage.clear(); H.UI.viewTid = null; H.newGame(1998, H.DATA.s1998.teams.findIndex((t) => t[0] === "CHI")); return { before, same: H.G.id === id, now: HI.gone }; });
check(reuse.before && reuse.same && reuse.now === null, "a new league with the same id starts without the old one's retirements", JSON.stringify(reuse));

// ---------- the career table's real seasons, before the league began (verify fix) ----------
// A 2005 league: Jason Kidd's New Jersey years read NJ (hist.json: BKN). A 1990 league: Xavier McDaniel's 1980s Sonics
// years read SEA (hist.json: OKC; data.json has no season before 1990, so the 1990 table names them).
const career = await ev(() => {
	const H = window.HG, out = {}, rows = () => [...document.querySelectorAll(".sheet .pp-body table tr.pp-real")].map((r) => r.cells[0].querySelector(".nm").textContent + " " + r.cells[1].textContent);
	for (const [y, n] of [[2005, "Jason Kidd"], [1990, "Xavier McDaniel"]]) { localStorage.clear(); H.UI.viewTid = null; H.newGame(y, 0); const p = H.G.players.find((x) => x.n === n); if (!p) { out[n] = null; continue; } H.UI.sheet = { k: "player", id: p.id, sec: "st" }; H.render(); out[n] = rows(); }
	H.UI.sheet = null; return out;
});
const kidd = career["Jason Kidd"] || [], xm = career["Xavier McDaniel"] || [];
check(["2001–02 NJ", "2002–03 NJ", "2003–04 NJ"].every((r) => kidd.includes(r)) && kidd.includes("1996–97 PHO") && !kidd.some((r) => /BKN/.test(r)), "Jason Kidd's career table: NJ, not BKN", kidd.join(" | "));
check(xm.length >= 3 && xm.every((r) => / SEA$/.test(r)), "Xavier McDaniel's 1980s Sonics seasons: SEA, not OKC", xm.join(" | "));

// ---------- an invented-player league: nothing from real life ----------
await ev(() => { const H = window.HG; H.UI.viewTid = null; H.UI.mode = "fake"; H.newGame(2026, 0, { fake: true }); H.render(); });
const fk = await ev(() => { const H = window.HG, G = H.G; if (!G.fake) return "not fake"; H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = { k: "season", s: G.season }; H.render(); const a = document.querySelector(".sheet").innerText; H.UI.sheet = null; H.UI.tab = "roster"; H.render(); const b = document.querySelector("main").innerText; const p = G.players.find((x) => x.tid === G.userTid); H.UI.sheet = { k: "player", id: p.id, sec: "st" }; H.render(); const c = document.querySelector(".sheet").innerText; H.UI.sheet = { k: "review", s: G.season }; H.render(); const d = document.querySelector(".sheet").innerText; return [a, b, c, d].some((x) => /IN REAL LIFE|THE REAL |What really happened/i.test(x)) ? "shown" : "none"; });
check(fk === "none", "invented-player league: no real-life pieces", fk);

console.log("FAILS", JSON.stringify(fails));
console.log("ERRORS", JSON.stringify([...errors, ...fails.map((f) => "FAIL " + f)]));
await browser.close();
