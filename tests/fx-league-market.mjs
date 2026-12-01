// Stage 33 (B2): a trade market between computer teams. Until this stage they made one to five trades a season with
// each other, and some seasons none. The buyer and seller deals of before stay as they were (aiTrade); new is a market
// of swaps that runs every day before the deadline, when the draft ends and before opening day (aiMarket): two teams
// swap players when each is deep where the other is thin (aiSwapOnce).
// Checked: (1) swaps forced on one day: every deal is fair to both sides by their own valuations, the two players are
// within three points of each other, the cap and roster rules hold, none of a team's two best players moves, a player
// moves once, a team makes at most four deals, your own team is never in one; (2) two auto-played seasons from 2026:
// 12 to 40 trades a season, most of the in-season ones in the three weeks before the deadline and none after it,
// several around the draft, few stars moved, no rookie traded in the summer he was drafted, every roster 13 to 15 at
// opening day; (3) the cost of a try; (4) with MKT.on off the old market is back. It fails on the game before.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const browser = await launch();
try {
	const page = await phonePage(browser); watchErrors(page, errors);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
	const has = await page.evaluate(() => typeof MKT !== "undefined" && typeof aiMarket === "function");
	if (!has) check(false, "the trade market (MKT, aiMarket) is in the game");
	else {
		// ---------- 1 and 2: the deals themselves ----------
		const d = await page.evaluate(() => {
			const H = window.HG, out = { swaps: [] };
			const fresh = () => { H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); MKT.on = false; H.playDays(30, true); MKT.on = true; H.UI.sheet = null; return H.G; };
			const watch = (into) => H.on("trade", (x) => {
				const G = H.G, by = (id) => G.players.find((p) => p.id === id), toA = x.toA.map(by), toB = x.toB.map(by), dirs = teamDirs();
				const val = (tid, ps, ks) => ps.reduce((s, p) => s + assetFor(p, tid), 0) + ks.reduce((s, k) => s + pickFor(k, tid), 0);
				const was = (tid, gone, came) => [...G.players.filter((p) => p.tid === tid && !came.includes(p)), ...gone].sort((p, q) => q.ovr - p.ovr);
				const wa = was(x.a, toB, toA), wb = was(x.b, toA, toB), sal = (l) => l.reduce((s, p) => s + p.sal, 0), n = (tid) => G.players.filter((p) => p.tid === tid).length;
				const capBad = (tid, o, i) => payroll(tid) > opt("cap") && i > o * 1.25 + .1;
				into.push({ user: x.user || x.a === G.userTid || x.b === G.userTid, a: x.a, b: x.b, da: dirs[x.a].d, db: dirs[x.b].d, ra: dirs[x.a].rank, ids: [...x.toA, ...x.toB], ovr: [...toA, ...toB].map((p) => p.ovr), main: [toA[0].ovr, toB[0].ovr],
					fairA: val(x.a, toA, x.picksToA) / Math.max(.01, val(x.a, toB, x.picksToB)), fairB: val(x.b, toB, x.picksToB) / Math.max(.01, val(x.b, toA, x.picksToA)),
					core: toB.some((p) => wa.indexOf(p) < 2) || toA.some((p) => wb.indexOf(p) < 2), cap: capBad(x.a, sal(toB), sal(toA)) || capBad(x.b, sal(toA), sal(toB)), over: n(x.a) > 15 || n(x.b) > 15, picks: x.picksToA.length + x.picksToB.length, np: [toA.length, toB.length] });
			});
			let G = fresh(), off = watch(out.swaps); out.made = aiMarket(200); off();
			// (added by the re-check) a young player with a star's potential is kept out like a star
			{ const st = { ids: new Set() }, star = MKT.star, pl = (ovr, pot, a) => ({ id: -5, ovr, pot, born: G.season - a, exp: G.season + 3 }); MKT.star = 0; out.hope = [mktFree(pl(74, 90, 20), st), mktFree(pl(74, 90, 26), st), mktFree(pl(74, 80, 20), st), mktFree(pl(92, 92, 28), st)]; MKT.star = star; }
			out.sizes = G.teams.map((t) => G.players.filter((p) => p.tid === t.tid).length); out.news = G.news.filter((n) => /^Trade: the /.test(n.t)).slice(0, 3).map((n) => n.t);
			// (3) the cost of the market: 300 tries on a fresh league
			G = fresh(); const t0 = performance.now(); for (let i = 0; i < 300; i++) aiMarket(1); out.ms = (performance.now() - t0) / 300;
			return out;
		});
		const per = (l) => { const m = new Map(); for (const x of l) for (const t of [x.a, x.b]) m.set(t, (m.get(t) || 0) + 1); return Math.max(0, ...m.values()); }, dup = (l) => { const ids = l.flatMap((x) => x.ids); return ids.length - new Set(ids).size; };
		console.log(`     200 tries on one day: ${d.swaps.length} deals; e.g. ${d.news[0] || ""}`);
		check(d.swaps.length >= 8 && d.made === d.swaps.length, "teams that fit each other swap players", `${d.swaps.length}`);
		check(d.swaps.every((x) => !x.user), "your own team is never in a computer teams' deal");
		check(d.swaps.every((x) => x.fairA >= .9 - 1e-6 && x.fairB >= .9 - 1e-6), "each side gets at least 90% of what it gives up, by its own valuation", JSON.stringify(d.swaps.filter((x) => x.fairA < .9 || x.fairB < .9).slice(0, 2)));
		check(d.swaps.every((x) => !x.core), "none of a team's two best players is in a swap");
		check(d.swaps.every((x) => !x.cap && !x.over) && d.sizes.every((n) => n >= 13 && n <= 15), "the cap rule and the roster limit hold, and every roster is 13 to 15 afterwards");
		check(dup(d.swaps) === 0 && per(d.swaps) <= 4, `a player is traded once and a team makes at most four deals (most: ${per(d.swaps)})`);
		check(d.swaps.filter((x) => x.ovr.some((o) => o >= 90)).length <= 2, "stars rated 90+ rarely move", JSON.stringify(d.swaps.filter((x) => x.ovr.some((o) => o >= 90)).map((x) => x.ovr)));
		check(d.hope.join() === "false,true,true,false", "a player of 23 or younger with a potential of 88 or more is kept out of the market like a star (two rebuilding teams used to swap last summer's first two picks)", d.hope.join());
		check(d.swaps.every((x) => Math.abs(x.main[0] - x.main[1]) <= 3), "the two players swapped are within three points of each other in overall", JSON.stringify(d.swaps.filter((x) => Math.abs(x.main[0] - x.main[1]) > 3).slice(0, 3).map((x) => x.main)));
		console.log(`     one try of the market costs ${d.ms.toFixed(2)} ms`);
		check(d.ms < 5, "a try of the market costs a few milliseconds at most");

		// ---------- 3: two seasons ----------
		const s = await page.evaluate(() => {
			const H = window.HG; H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); const G = H.G, out = { S: [], bad: [] }; let cur = [], oldDeal = false;
			{ const o0 = aiTradeOnce; aiTradeOnce = function () { oldDeal = true; try { return o0(); } finally { oldDeal = false; } }; }
			H.on("trade", (x) => { if (x.user) return; if (x.a === G.userTid || x.b === G.userTid) out.bad.push("user"); cur.push([G.phase, G.day, DL(), [...x.toA, ...x.toB].map((id) => (G.players.find((p) => p.id === id) || {}).ovr)]); if ([...x.toA, ...x.toB].some((id) => (G.players.find((p) => p.id === id) || {}).fresh === G.season)) out.bad.push("a rookie just drafted");
				// (added by the re-check) players swapped in the summer after signing or re-signing in that same summer. The
				// buyer and seller deals of before (aiTradeOnce, marked below) are as they were and are not counted.
				if (G.phase !== "regular" && !oldDeal) for (const id of [...x.toA, ...x.toB]) if (G.ar.tx.some((r) => r[3] === id && r[1] >= 2000 && (r[2] === 2 || r[2] === 3))) out.signed = (out.signed || 0) + 1; });
			for (let i = 0; i < 2; i++) { H.UI.sheet = null; H.autoSeason(); G.fired = false; out.S.push(cur); cur = []; out.sizes = G.teams.map((t) => G.players.filter((p) => p.tid === t.tid).length); }
			H.UI.sheet = null; out.at = `${G.season} ${G.phase}`;
			// (5) the old market
			MKT.on = false; let n = 0; const off = H.on("trade", (x) => { if (!x.user) n++; }); H.autoSeason(); G.fired = false; off(); MKT.on = true; H.UI.sheet = null; out.old = n;
			return out;
		});
		for (const [i, t] of s.S.entries()) {
			const reg = t.filter((x) => x[0] === "regular"), offs = t.filter((x) => x[0] !== "regular"), late = reg.filter((x) => x[2] - x[1] <= 21);
			console.log(`     season ${i + 1}: ${t.length} trades between computer teams: ${reg.length} before the deadline (${late.length} in its last three weeks), ${offs.length} around the draft and in the summer; rated 90+ moved: ${t.filter((x) => x[3].some((o) => o >= 90)).length}`);
			check(t.length >= 12 && t.length <= 40, `season ${i + 1}: 12 to 40 trades (${t.length}; before this stage one to five)`);
			check(reg.length >= 6 && late.length >= .5 * reg.length && reg.every((x) => x[1] < x[2]), `season ${i + 1}: most in-season trades come in the three weeks before the deadline, none after it`);
			check(offs.length >= 1, `season ${i + 1}: some around the draft and in the summer (${offs.length})`);
			check(t.filter((x) => x[3].some((o) => o >= 90)).length <= 3, `season ${i + 1}: few stars moved`);
		}
		// (about five a summer since the re-check keeps players who signed that summer out; fewer than three in about one
		// summer in eight, so the two summers are counted together)
		{ const n = s.S.reduce((x, t) => x + t.filter((y) => y[0] !== "regular").length, 0); check(n >= 4, `several around the draft and in the summer: ${n} in two summers (before this stage about one)`); }
		check(s.at === "2028 regular" && !s.bad.length && s.sizes.every((n) => n >= 13 && n <= 15), "the league plays on, your team is never in such a deal, no rookie is traded in the summer he was drafted, and every roster is 13 to 15 at opening day", s.at + " " + JSON.stringify(s.bad.slice(0, 3)));
		check(!s.signed, `nobody is swapped in the summer he signed or re-signed (${s.signed || 0} in two summers; before the re-check about ten)`);
		check(s.old <= 9, `with MKT.on off the old market is back (${s.old} trades in a season)`);
	}
	await page.close();
} finally { await browser.close(); }
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
