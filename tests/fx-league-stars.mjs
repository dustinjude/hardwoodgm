// Stage 33 (B4): a league keeps its stars. Until this stage a player's skills grew in proportion to his overall and an
// invented prospect was built from his overall and position alone. Ten seasons after 2026 the league's best
// players were rated 95+ and scored 20 a game: triple-doubles fell from about 100 a season to about 40, 25-point
// scorers from 13 to 7, big games from 180 to 130. Now the skills that make a star follow the real players' curve as a
// player's overall changes (skillCurve), and an invented prospect takes a real prospect's mix of skills (genShape).
// Checked: the curve itself (from data.json, nothing stored); one player's skills along it; invented classes against
// the real prospects they are drawn from (averages, and how many stand out for their position: the old prospects
// passed far better than real ones and were played through less);
// eight auto-played seasons from 2026: the thirty best players still score, are played through and play the minutes
// of the thirty best at the start, and triple-doubles and big games do not thin out. With SKC.on and GEN.like off the
// old rule is back. It fails on the engine before.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const browser = await launch();
try {
	const page = await phonePage(browser); watchErrors(page, errors);
	await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
	await page.evaluate(() => { localStorage.clear(); }); await page.reload({ waitUntil: "networkidle2" }); await sleep(600);
	const r = await page.evaluate(() => {
		const H = window.HG, out = {};
		if (typeof SKC === "undefined" || typeof GEN === "undefined") return { none: true };
		H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); const G = H.G;
		const before = JSON.stringify(G).length, cv = skillCurve(); out.inSave = JSON.stringify(G).length - before;
		out.curve = [67, 77, 87, 97].map((o) => [0, 5, 16].map((k) => +cv.at(k, o).toFixed(1))); out.sd = [67, 92].map((o) => +cv.sd(0, o).toFixed(1));
		// One player from 76 to 95 by the rule develop() uses, and back.
		const fo = (v, k, o0, o1) => cv.at(k, o1) + (v - cv.at(k, o0)) * Math.min(1.5, Math.max(.7, cv.sd(k, o1) / cv.sd(k, o0)));
		out.walk = (() => { let sc = cv.at(0, 76) + 4, o = 76; const up = []; for (const n of [80, 84, 88, 92, 95]) { sc = fo(sc, 0, o, n); o = n; up.push(+sc.toFixed(1)); } return { up, atTop: +cv.at(0, 95).toFixed(1) }; })();
		// Invented classes (the class after the last real one) against the real prospects of the last ten classes.
		const mkClasses = (n) => { const all = []; const keep = G.players; for (let i = 0; i < n; i++) { G.players = keep.filter((p) => p.tid !== -2); const s0 = G.season; G.season = 2031; addClass(); G.season = s0; all.push(...G.players.filter((p) => p.tid === -2)); } G.players = keep; return all.map((p) => ({ g: posKey(p.pos, p.hgt), o: p.ovr, r: p.r })); };
		const stats = (ps) => { const big = ps.filter((p) => p.g === "C" || p.g === "PF"), gd = ps.filter((p) => p.g === "PG" || p.g === "SG"), m = (a, k) => a.reduce((s, p) => s + p.r[k], 0) / Math.max(1, a.length), top = ps.filter((p) => p.o >= 70); return { n: ps.length, bigPass: +(100 * big.filter((p) => p.r[2] >= m(big, 2) + 12).length / Math.max(1, big.length)).toFixed(1), guardReb: +(100 * gd.filter((p) => p.r[11] + p.r[12] >= m(gd, 11) + m(gd, 12) + 16).length / Math.max(1, gd.length)).toFixed(1), sc: +m(top, 0).toFixed(1), use: +m(top, 16).toFixed(1), sta: +m(top, 5).toFixed(1), pas: +m(top, 2).toFixed(1), use75: +(100 * top.filter((p) => p.r[16] >= 70).length / Math.max(1, top.length)).toFixed(1) }; };
		out.gen = stats(mkClasses(8)); GEN.like = false; out.old = stats(mkClasses(8)); GEN.like = true;
		out.real = stats(estPool().filter((x) => x.y >= 2016).map((x) => ({ g: x.g, o: x.o, r: x.r })));
		// Eight seasons, in two leagues: one league's counts hang on the two or three stars it happens to have (over 26 leagues a
		// single league's triple-doubles in seasons 7-8 were 0.66 to 1.24 times those of seasons 1-2, 0.93 on average; in
		// the game before 0.46 to 0.69, 0.54 on average. One league alone failed a 0.7 line about one run in eight.)
		const top30 = () => { const t = H.G.players.filter((p) => p.tid >= 0).sort((a, b) => b.ovr - a.ovr).slice(0, 30), m = (k) => +(t.reduce((s, p) => s + p.r[k], 0) / 30).toFixed(1); return { sc: m(0), use: m(16), sta: m(5), fd: m(15), pas: m(2), gen: t.filter((p) => p.gen).length }; };
		out.S = Array.from({ length: 8 }, () => ({ td: 0, big: 0, p25: 0 })); out.t8 = []; out.at = []; let td = 0, big = 0, n = 0;
		H.on("gameBox", (h, a, g, kind) => { if (kind !== "regular") return; for (const ln of [g.bh, g.ba]) for (const x of ln) { const t = x[2] >= 10 && x[3] >= 10 && x[4] >= 10; if (t) td++; if (t || x[2] >= 50 || x[3] >= 20 || x[4] >= 20) big++; } });
		H.on("seasonEnd", (S) => { const ps = H.G.players.filter((x) => x.ls && x.ls[0] >= 50).map((x) => x.ls[2] / x.ls[0]), o = out.S[n++]; if (o) { o.S = S; o.td += td; o.big += big; o.p25 += ps.filter((v) => v >= 25).length; } td = 0; big = 0; });
		for (let lg = 0; lg < 2; lg++) {
			if (lg) { H.UI.season = 2026; H.newGame(2026, H.DATA.s2026.teams.findIndex((t) => t[0] === "LAL")); } else out.t0 = top30();
			n = 0; td = 0; big = 0; for (let i = 0; i < 8; i++) { H.UI.sheet = null; H.autoSeason(); H.G.fired = false; } H.UI.sheet = null;
			out.t8.push(top30()); out.at.push(`${H.G.season} ${H.G.phase}`);
		}
		return out;
	});
	if (r.none) check(false, "the skill curve (SKC) and real-shaped prospects (GEN) are in the engine");
	else {
		console.log(`     the real curve around 2026 (scoring, stamina, plays used) at 67 / 77 / 87 / 97 overall: ${r.curve.map((x) => x.join(", ")).join(" | ")}; spread of scoring at 67 and 92: ${r.sd.join(", ")}`);
		check(r.inSave === 0 && r.curve[3][0] > r.curve[1][0] + 22 && r.curve[3][0] > 88 && r.curve[2][1] > r.curve[0][1] + 18 && r.sd[1] > r.sd[0] + 2, "the curve comes from data.json (nothing is stored in the league): scoring and minutes climb steeply with the overall, and the spread widens");
		check(r.walk.up[4] > r.walk.atTop + 1.5 && r.walk.up[4] < 99.5 && r.walk.up.every((v, i, a) => !i || v > a[i - 1]), "a scorer four points above the curve at 76 is still a scorer at 95: above the real average there (in proportion he would stand near 85)", JSON.stringify(r.walk));
		console.log(`     invented classes ${JSON.stringify(r.gen)}\n     the old way      ${JSON.stringify(r.old)}\n     real prospects   ${JSON.stringify(r.real)}`);
		check(Math.abs(r.gen.sc - r.real.sc) <= 4 && Math.abs(r.gen.use - r.real.use) <= 4 && Math.abs(r.gen.sta - r.real.sta) <= 6 && Math.abs(r.gen.pas - r.real.pas) <= 4, "an invented class's best prospects (70+) have the real ones' scoring, plays used, stamina and passing on average");
		check(Math.abs(r.gen.bigPass - r.real.bigPass) <= 2.5 && Math.abs(r.gen.guardReb - r.real.guardReb) <= 3.5 && Math.abs(r.gen.use75 - r.real.use75) <= 10, `players who stand out for their position come as often as among real prospects: passing big men ${r.gen.bigPass}% (real ${r.real.bigPass}%, the old way ${r.old.bigPass}%), rebounding guards ${r.gen.guardReb}% (${r.real.guardReb}%, ${r.old.guardReb}%), prospects their team will play through ${r.gen.use75}% (${r.real.use75}%, ${r.old.use75}%)`);
		check(Math.abs(r.old.pas - r.real.pas) > 5, "(the old prospects were not like the real ones: their best passed far better on average)", `${r.old.pas} against ${r.real.pas}`);
		for (const s of r.S) console.log(`     ${s.S} (two leagues together): triple-doubles ${s.td}, big games ${s.big}, scorers at 25+ ${s.p25}`);
		console.log(`     the thirty best at the start ${JSON.stringify(r.t0)}\n     and eight seasons on         ${r.t8.map((t) => JSON.stringify(t)).join("\n                                  ")}`);
		check(r.at.every((x) => x === "2034 regular") && r.t8.every((t) => t.gen >= 3), "eight seasons on auto-play, twice, and invented players are among the thirty best", r.at + " " + r.t8.map((t) => t.gen));
		check(r.t8.every((t) => t.sc >= r.t0.sc - 5 && t.use >= r.t0.use - 5 && t.sta >= r.t0.sta - 4 && t.fd >= r.t0.fd - 6), "the thirty best still score, are played through, get to the line and play the minutes of the thirty best at the start (before: scoring -7, plays used -8, the line -12, stamina -10)");
		const f2 = r.S[0].td + r.S[1].td, l2 = r.S[6].td + r.S[7].td, fb = r.S[0].big + r.S[1].big, lb = r.S[6].big + r.S[7].big;
		check(l2 >= .68 * f2 && lb >= .78 * fb, `triple-doubles and big games do not thin out: the last two seasons against the first two, in two leagues (${l2} and ${f2}; ${lb} and ${fb}; before about 55% and 73%)`);
		check(r.S.slice(5).reduce((s, x) => s + x.p25, 0) >= 44, `scorers at 25 a game in the last three seasons of both leagues: at least 44 together (${r.S.slice(5).map((x) => x.p25).join(", ")}; before about 8 a season in a league)`);
	}
	// An invented league's first rosters (added by the re-check): real players' shapes too, so its first season already
	// has creators and all-round players. Before: about 50 players passing at 70+ (the real 2025-26 rosters have 20),
	// 20 passing big men (6), an assist leader near 9 and about 40 triple-doubles in the first season.
	if (!r.none) {
		const f = await page.evaluate(() => {
			const H = window.HG, shape = () => { const ro = H.G.players.filter((p) => p.tid >= 0); return [ro.filter((p) => p.r[2] >= 70).length, ro.filter((p) => ["PF", "C"].includes(posKey(p.pos, p.hgt)) && p.r[2] >= 55).length, ro.filter((p) => p.r[0] >= 80).length, ro.filter((p) => p.gen).length === ro.length]; };
			H.UI.season = 2026; H.newGame(2026, 0); const real = shape();
			GEN.first = false; H.newGame(2026, 0, { fake: true }); const old = shape(); GEN.first = true;
			// (two invented leagues: one league's count hangs on the two or three stars it happens to get)
			let td = 0, now = null; const astL = [], a8 = [], ppg = [];
			const off = H.on("gameBox", (h, a, g, kind) => { if (kind === "regular") for (const ln of [g.bh, g.ba]) for (const x of ln) if (x[2] >= 10 && x[3] >= 10 && x[4] >= 10) td++; });
			for (let i = 0; i < 2; i++) {
				H.newGame(2026, 0, { fake: true }); const G = H.G; now = now || shape(); H.playDays(999, true); H.UI.sheet = null;
				const per = G.players.filter((p) => p.s[0] >= 50).map((p) => p.s[4] / p.s[0]).sort((a, b) => b - a);
				astL.push(+per[0].toFixed(1)); a8.push(per.filter((x) => x >= 8).length); ppg.push(+(G.teams.reduce((s, t) => s + t.pf, 0) / G.teams.reduce((s, t) => s + t.w + t.l, 0)).toFixed(1));
			}
			off(); return { real, old, now, td, astL, a8, ppg };
		});
		console.log(`     an invented league's first rosters: passing at 70+, passing big men, scoring at 80+: ${f.now.slice(0, 3).join(", ")} (real 2025-26 ${f.real.slice(0, 3).join(", ")}; the old way ${f.old.slice(0, 3).join(", ")}); the first season of two such leagues: ${f.td} triple-doubles together, assist leaders ${f.astL.join(" and ")}, ${f.a8.join(" and ")} at 8+, ${f.ppg.join(" and ")} points`);
		check(f.now[3] && Math.abs(f.now[0] - f.real[0]) <= 12 && Math.abs(f.now[1] - f.real[1]) <= 7 && Math.abs(f.now[2] - f.real[2]) <= 12 && f.old[0] > f.real[0] + 15, "an invented league's first rosters have about as many passers, passing big men and scorers as the real rosters (the old way: more than twice the passers)", JSON.stringify(f));
		// (lines from 24 such first seasons now and 12 the old way: triple-doubles 65 to 144 against 32 to 59 in one league,
		// assist leader 8.3 to 12.5 against 7.9 to 9.7, players at 8+ 2 to 13 against 0 to 5)
		check(f.td >= 118 && Math.max(...f.astL) >= 9.3 && f.a8[0] + f.a8[1] >= 5 && f.ppg.every((x) => Math.abs(x - 115.6) < 1.5), "its first season has creators and triple-doubles like a real one (before about 85 triple-doubles in two such seasons, leaders near 8.5 assists, four players at 8+), at the same scoring", JSON.stringify(f));
	}
	// The knobs: off, the old rule.
	if (!r.none) {
		const o = await page.evaluate(() => { const H = window.HG; SKC.on = false; GEN.like = false; H.UI.season = 2026; H.newGame(2026, 0); const G = H.G; for (let i = 0; i < 2; i++) { H.UI.sheet = null; H.autoSeason(); G.fired = false; } H.UI.sheet = null; SKC.on = true; GEN.like = true; return `${G.season} ${G.phase}`; });
		check(o === "2028 regular", "with both switched off the league still plays (the old rule)", o);
	}
	await page.close();
} finally { await browser.close(); }
console.log(fails.length ? "FAILED " + JSON.stringify(fails) : "all checks passed");
console.log("ERRORS", JSON.stringify(errors.concat(fails.map((f) => "CHECK " + f)).slice(0, 8)));
