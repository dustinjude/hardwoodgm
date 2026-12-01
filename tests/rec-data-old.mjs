// The archive and leagues from before it (Stage 28a): a save made on old/v20, on old/v21 and on the code just before the
// archive gets its past seasons from a one-time backfill (season rows of players still in the league, the season from
// its snapshot or from the save's own history, the draft, the players who left as far as anything remembers them),
// says honestly from when the records are whole, can be interrupted and run again, and carries on recording.
// node tests/rec-data-old.mjs (servers on PORT, PORT+20, PORT+21). REC_BASE=http://127.0.0.1:4301/index.html also tries
// a save made on a served copy of the commit before this stage (with its kept pieces); without it the test makes that
// save itself, by taking the archive out of a league played on this code.
import { GAME, OLD20, OLD21, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const browser = await launch({ protocolTimeout: 900000 });
const errors = [], fail = (m) => { errors.push("FAIL " + m); console.log("FAIL", m); }, check = (ok, what, extra) => { if (ok) console.log("ok  ", what); else fail(what + (extra === undefined ? "" : ": " + (typeof extra === "string" ? extra : JSON.stringify(extra)).slice(0, 320))); };
const open = async (url, prefix) => { const p = await phonePage(browser); watchErrors(p, errors, { prefix }); await p.goto(url, { waitUntil: "networkidle2" }); await sleep(600); return p; };
{ const p = await open(GAME, ""); if (!(await p.evaluate(() => !!(window.HG && window.HG.ARCH)))) { fail("there is no archive (window.HG.ARCH)"); console.log("ERRORS", JSON.stringify(errors)); await browser.close(); process.exit(0); } await p.close(); }
// Waits for the backfill of the open league, then reports what the archive holds.
const REPORT = async () => {
	const HG = window.HG, A = HG.ARCH; for (let i = 0; i < 200 && HG.G.ar && HG.G.ar.back; i++) await new Promise((r) => setTimeout(r, 50));
	const G = HG.G, a = G.ar, out = { ar: { on: a.on, first: a.first, last: a.last, back: a.back, bk: a.bk, mid: a.mid, b: a.b, ab: a.ab.length }, seasons: A.seasons().map((x) => [x.s, x.part, x.live ? 1 : 0]), kept: A.keptLine(), since: A.since(), recs: {} };
	for (const S of A.seasons().filter((x) => !x.live).map((x) => x.s)) for (const k of ["ar-p", "ar-q", "ar-s", "ar-d"]) out.recs[k + "|" + S] = JSON.stringify(await A.load(k, S));
	out.recs["ar-x|old"] = JSON.stringify(await A.load("ar-x", "old"));
	const S0 = G.start, p = await A.load("ar-p", S0), s = await A.load("ar-s", S0), d = await A.load("ar-d", S0), q = await A.load("ar-q", S0);
	const rows = G.players.flatMap((x) => (x.h || []).filter((h) => h[0] === S0).map((h) => [x.id, h])), bad = [];
	for (const [id, h] of rows) { const r = p.R.find((y) => y[0] === id); if (!r || r[3] !== h[3] || r[5] !== h[5] || r[2] !== -1 || (r[1] >= 0 && A.ab(S0, r[1]) !== h[1])) bad.push([id, h.slice(0, 6), r && r.slice(0, 6)]); }
	out.rows = [p.R.length, rows.length, bad.slice(0, 3), p.part, q.P.length, q.P[0] && q.P[0].length];
	const hist = G.teams.map((t) => (t.hist || []).find((r) => r[0] === S0)), H = G.history.find((r) => r.s === S0);
	out.s = s && { part: s.part, T: s.T.length, wl: s.T.every((t) => hist[t[0]] && t[8] === hist[t[0]][1] && t[9] === hist[t[0]][2]), champ: s.champ >= 0 && A.ab(S0, s.champ), hchamp: H && H.champ, aw: s.aw.length, mvp: (s.aw.find((x) => x[0] === 1) || [])[1], user: s.user, po: s.po.length, hh: s.hh, splits: s.T[0].slice(16), ld: s.ld.length, ts: !!s.ts, ret: s.ret.length, T0: s.T[0].slice(0, 8) };
	out.d = d && { part: d.part, picks: d.picks.length, ids: d.picks.filter((x) => x[3] > 0).length, p0: d.picks[0], lot: d.lot.length };
	const idx = await A.indexLoad(); out.idx = idx.size; out.gone = A.gone().length; out.hofN = G.hof.length; out.hof = A.gone().filter((e) => e.hof).length;
	const mvpP = out.s && out.s.mvp != null ? idx.get(out.s.mvp) : null; out.mvpName = [mvpP && mvpP.n, H && H.mvp];
	const act = G.players.filter((x) => (x.h || []).length >= 2 && x.tid >= 0).sort((x, y) => y.ovr - x.ovr)[0]; let c; for (let i = 0; i < 60 && (c = A.career(act.id)) === undefined; i++) await new Promise((r) => setTimeout(r, 30));
	out.career = c && { rs: c.rs.map((r) => [r.s, r.ab, r.gs, r.st[0]]), h: act.h.map((h) => [h[0], h[1], -1, h[3]]), cur: act.s[0], miss: c.miss };
	const g = A.gone().find((e) => e.part); out.goneE = g ? { id: g.id, n: g.n, why: g.why, c: g.c, left: g.left, t: !!g.t } : null;
	out.cgs = G.players.filter((x) => (x.h || []).length && x.cgs !== -1).length;
	return out;
};
const PLAYON = async () => {
	const HG = window.HG, A = HG.ARCH; HG.UI.sheet = null; HG.autoSeason(); const mid = HG.G.season - 1; HG.autoSeason(); HG.playDays(10, true); HG.UI.sheet = null; await new Promise((r) => setTimeout(r, 500));
	const G = HG.G, pm = await A.load("ar-p", mid), pf = await A.load("ar-p", mid + 1), tm = await A.load("ar-t", mid), xm = await A.load("ar-x", mid), gm = await A.load("ar-g", mid);
	const idx = await A.indexLoad(); let lost = 0; for (const e of [...(xm ? xm.x : [])]) if (!idx.has(e[0])) lost++;
	return { on: G.ar.on, seasons: A.seasons().map((x) => [x.s, x.part, x.live ? 1 : 0]), kept: A.keptLine(), midPart: pm && pm.part, midGs: pm && pm.R.every((r) => r[2] === -1), midRows: pm && pm.R.length, fullPart: pf && pf.part, fullGs: pf && pf.R.every((r) => r[2] >= 0), tm: tm && [tm.part, tm.tx.length], games: gm && gm.g.length / 6, lost, mid: G.ar.mid === undefined };
};

// ---------- saves made on the two older published versions ----------
for (const [url, label] of [[OLD20, "v20"], [OLD21, "v21"]]) {
	const old = await open(url, `[${label}] `);
	const save = await old.evaluate(() => { const HG = window.HG; localStorage.clear(); HG.newGame(2004, HG.DATA.s2004.teams.findIndex((t) => t[0] === "CHI")); HG.autoSeason(); HG.autoSeason(); HG.playDays(40); HG.save(true); return localStorage.getItem("hardwoodgm1"); });
	await old.close();
	// (a browser of its own: the kept pieces of one league must not be found by the next)
	const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: `[${label} save] ` });
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
	await page.evaluate((sv) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", sv); }, save); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const r = await page.evaluate(REPORT);
	check(r.ar.back === 0 && r.ar.first === 2004 && r.ar.last === 2005 && r.ar.bk === 2005 && r.ar.mid === 2006 && r.ar.on === null, `${label}: a save in its third season gets its two past seasons backfilled`, r.ar);
	check(JSON.stringify(r.seasons) === "[[2006,2,1],[2005,1,0],[2004,1,0]]", `${label}: the season list marks them: backfilled (1), and the season under way as the one the archive arrived in (2)`, r.seasons);
	check(r.kept === "Kept from 2006–07 on. Earlier seasons show only the players who were still in the league then." && r.since.on === 2007, `${label}: the page line says from when the records are whole`, r.kept);
	check(r.rows[0] === r.rows[1] && r.rows[0] > 200 && !r.rows[2].length && r.rows[3] === 1 && r.rows[4] === r.rows[0] && r.rows[5] === 7, `${label}: 2003-04 has the season row of every player still in the league (${r.rows[0]}), games started marked not recorded`, r.rows);
	check(r.s && r.s.part === 1 && r.s.T >= 29 && r.s.wl && r.s.champ === r.s.hchamp && r.s.aw > 5 && r.mvpName[0] === r.mvpName[1] && r.s.hh === null && r.s.splits.every((v) => v === -1) && r.s.ld > 50, `${label}: the season itself: every team's record, the champion, awards with ids; what was never kept is marked unknown`, [r.s, r.mvpName]);
	check(r.d && r.d.part === 1 && r.d.picks === 14 && r.d.ids >= 8, `${label}: the draft's first 14 picks, with ids for those still in the league`, r.d);
	check(r.career && JSON.stringify(r.career.rs.slice(0, r.career.h.length)) === JSON.stringify(r.career.h) && (r.career.cur === 0 || r.career.rs.length === r.career.h.length + 1) && !r.career.miss.length, `${label}: a player's career shows his old seasons and the one under way`, r.career);
	check(r.hof === Math.min(r.hofN, r.hof) && r.cgs === 0, `${label}: career games started are marked unknown for players with seasons before the archive`, [r.hof, r.hofN, r.cgs]);
	if (label === "v20") {
		// the backfill can run again (and be cut short) without changing anything
		const again = await page.evaluate(async () => { const HG = window.HG; HG.G.ar.back = 1; HG.save(true); return HG.G.ar.b; });
		await page.reload({ waitUntil: "networkidle2" }); await sleep(30); await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
		const r2 = await page.evaluate(REPORT);
		check(r2.ar.back === 0 && r2.ar.b === again && Object.keys(r.recs).every((k) => r2.recs[k] === r.recs[k]), `${label}: interrupted and run again, the backfill writes the same records and counts them once`, [r2.ar.b, again]);
	}
	const on = await page.evaluate(PLAYON);
	check(on.on === 2007 && JSON.stringify(on.seasons) === "[[2008,0,1],[2007,0,0],[2006,2,0],[2005,1,0],[2004,1,0]]" && on.mid, `${label}: playing on, 2006-07 is the first season recorded in full`, on);
	check(on.midPart === 2 && on.midGs && on.midRows > 300 && on.fullPart === 0 && on.fullGs && on.tm && on.tm[0] === 2 && on.tm[1] > 100 && on.games > 1200 && on.lost === 0, `${label}: the arrival season has everyone's rows and every result, games started not counted; the next one is whole`, on);
	check(/^Kept from 2006–07 on\./.test(on.kept), `${label}: and the page line stays honest`, on.kept);
	await ctx.close();
}

// ---------- a save from just before the archive, with its kept pieces (snapshots, team stats, kept careers) ----------
{
	let dump;
	if (process.env.REC_BASE) {
		const old = await open(process.env.REC_BASE, "[base] ");
		dump = await old.evaluate(async () => { const HG = window.HG; localStorage.clear(); HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "CHI")); HG.autoSeason(); HG.autoSeason(); HG.playDays(999, true); HG.playPlayoffs("all"); HG.UI.sheet = null; HG.save(true); await new Promise((r) => setTimeout(r, 700)); await HG.KEEP.all(HG.G.id); return { save: localStorage.getItem("hardwoodgm1"), keep: HG.KEEP.now(HG.G.id), real: true }; });
		await old.close();
	} else {
		const p = await open(GAME, "[make] ");
		dump = await p.evaluate(async () => {
			const HG = window.HG; localStorage.clear(); HG.newGame(2016, HG.DATA.s2016.teams.findIndex((t) => t[0] === "CHI")); HG.autoSeason(); HG.autoSeason(); HG.playDays(999, true); HG.playPlayoffs("all"); HG.UI.sheet = null; HG.save(true); await new Promise((r) => setTimeout(r, 700));
			// take the archive out again: the save and the kept pieces as the code before it left them
			const g = JSON.parse(localStorage.getItem("hardwoodgm1")); delete g.ar; for (const x of g.players) { delete x.g; delete x.gp; delete x.sp; delete x.dp; delete x.cgs; delete x.cgp; } for (const h of g.hof) delete h.id; if (g.draft) for (const r of g.draft.log || []) delete r.id; for (const k of Object.keys(g.sc || {})) g.sc[k] = g.sc[k].map((r) => r.slice(0, 4));
			await HG.KEEP.all(g.id); const keep = HG.KEEP.now(g.id).filter((r) => !r[0].startsWith("ar-")).map(([k, v]) => { if (k.startsWith("season|") && v.draft && v.draft.picks) { v = JSON.parse(JSON.stringify(v)); for (const x of v.draft.picks) delete x.id; } return [k, v]; });
			await HG.KEEP.dropLeague(g.id); return { save: JSON.stringify(g), keep, real: false };
		});
		await p.close();
	}
	const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); watchErrors(page, errors, { prefix: "[base save] " });
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
	await page.evaluate(async (d) => { localStorage.clear(); localStorage.setItem("hardwoodgm1", d.save); await window.HG.KEEP.restore("1", d.keep); await new Promise((r) => setTimeout(r, 400)); }, dump);
	await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const label = dump.real ? "a save from the commit before" : "a save with the archive taken out";
	const r = await page.evaluate(REPORT);
	check(r.ar.back === 0 && r.ar.first === 2016 && r.ar.last === 2018 && r.ar.bk === 2018 && r.ar.on === null && r.ar.mid === undefined && JSON.stringify(r.seasons) === "[[2018,1,0],[2017,1,0],[2016,1,0]]", `${label}, in the 2018 draft: all three finished seasons are backfilled`, [r.ar, r.seasons]);
	check(r.kept === "Kept from 2018–19 on. Earlier seasons show only the players who were still in the league then.", "the page line", r.kept);
	check(r.s && r.s.T === 30 && r.s.po === 15 && r.s.aw > 40 && r.mvpName[0] === r.mvpName[1] && r.s.ts && r.s.ret > 10 && r.s.T0[2] && r.s.user[0] >= 0, "with a snapshot the season has the standings, the whole bracket, every award with ids, team stats and who retired", r.s);
	check(r.d && r.d.picks === 60 && r.d.lot === 14 && r.d.ids >= 30, `the snapshot's draft: all 60 picks and the lottery, ids for the ${r.d && r.d.ids} still in the league`, r.d);
	// (more than 45: since Stage 33 the free-agent pool keeps up to 30 more young players, so fewer leave: about 57, was 65+)
	check(r.gone > 45 && r.hof === r.hofN && r.goneE, `the players who left are in the index as far as anything remembers them (${r.gone}), the Hall of Fame among them`, [r.gone, r.hof, r.hofN]);
	const sh = await page.evaluate(async (id) => { const HG = window.HG; HG.UI.sheet = { k: "player", id }; HG.render(); await new Promise((r) => setTimeout(r, 600)); return document.querySelector(".sheet").textContent.replace(/\s+/g, " "); }, r.goneE.id);
	check(sh.includes(r.goneE.n) && /Career: [\d,]+ games/.test(sh), "a retired player from before the archive has a page: who he was and his career line", sh.slice(0, 260));
	await page.screenshot({ path: "tests/shots/rec-data-old-gone.png" });
	// the draft that is under way when the archive arrives is recorded whole, and not overwritten by the backfill
	const dr = await page.evaluate(async () => { const HG = window.HG, A = HG.ARCH; HG.UI.sheet = null; HG.simDraft(false); await new Promise((r) => setTimeout(r, 300)); const d = await A.load("ar-d", 2018); HG.G.ar.back = 1; HG.save(true); return d && [d.part, d.picks.length, d.picks.every((x) => x[3] > 0), d.und.length > 0, HG.G.ar.d]; });
	await page.reload({ waitUntil: "networkidle2" }); await sleep(900);
	const dr2 = await page.evaluate(async () => { const HG = window.HG, A = HG.ARCH; for (let i = 0; i < 200 && HG.G.ar.back; i++) await new Promise((r) => setTimeout(r, 50)); const d = await A.load("ar-d", 2018); return d && [d.part, d.picks.length, d.picks.every((x) => x[3] > 0)]; });
	check(dr && dr[0] === 0 && dr[1] === 60 && dr[2] && dr[3] && dr2 && dr2[0] === 0 && dr2[2], "the draft finished after the update is recorded whole and survives a second backfill", [dr, dr2]);
	await ctx.close();
}
console.log("ERRORS", JSON.stringify(errors.slice(0, 8))); await browser.close();
