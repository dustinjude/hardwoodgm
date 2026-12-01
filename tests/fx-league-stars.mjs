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
		// Eight seasons.
		const top30 = () => { const t = G.players.filter((p) => p.tid >= 0).sort((a, b) => b.ovr - a.ovr).slice(0, 30), m = (k) => +(t.reduce((s, p) => s + p.r[k], 0) / 30).toFixed(1); return { sc: m(0), use: m(16), sta: m(5), fd: m(15), pas: m(2), gen: t.filter((p) => p.gen).length }; };
		out.t0 = top30(); out.S = []; let td = 0, big = 0;
		H.on("gameBox", (h, a, g, kind) => { if (kind !== "regular") return; for (const ln of [g.bh, g.ba]) for (const x of ln) { const t = x[2] >= 10 && x[3] >= 10 && x[4] >= 10; if (t) td++; if (t || x[2] >= 50 || x[3] >= 20 || x[4] >= 20) big++; } });
		H.on("seasonEnd", (S) => { const ps = G.players.filter((x) => x.ls && x.ls[0] >= 50).map((x) => x.ls[2] / x.ls[0]); out.S.push({ S, td, big, p25: ps.filter((v) => v >= 25).length }); td = 0; big = 0; });
		for (let i = 0; i < 8; i++) { H.UI.sheet = null; H.autoSeason(); G.fired = false; } H.UI.sheet = null;
		out.t8 = top30(); out.at = `${G.season} ${G.phase}`;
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
		for (const s of r.S) console.log(`     ${s.S}: triple-doubles ${s.td}, big games ${s.big}, scorers at 25+ ${s.p25}`);
		console.log(`     the thirty best at the start ${JSON.stringify(r.t0)}\n     and eight seasons on         ${JSON.stringify(r.t8)}`);
		check(r.at === "2034 regular" && r.t8.gen >= 3, "eight seasons on auto-play, and invented players are among the thirty best", r.at + " " + r.t8.gen);
		check(r.t8.sc >= r.t0.sc - 5 && r.t8.use >= r.t0.use - 5 && r.t8.sta >= r.t0.sta - 4 && r.t8.fd >= r.t0.fd - 6, "the thirty best still score, are played through, get to the line and play the minutes of the thirty best at the start (before: scoring -7, plays used -8, the line -12, stamina -10)");
		const f2 = r.S[0].td + r.S[1].td, l2 = r.S[6].td + r.S[7].td, fb = r.S[0].big + r.S[1].big, lb = r.S[6].big + r.S[7].big;
		check(l2 >= .7 * f2 && lb >= .75 * fb, `triple-doubles and big games do not thin out: the last two seasons against the first two (${l2} and ${f2}; ${lb} and ${fb}; before about 45% and 65%)`);
		check(r.S.slice(5).reduce((s, x) => s + x.p25, 0) >= 22, `scorers at 25 a game in the last three seasons: at least 22 together (${r.S.slice(5).map((x) => x.p25).join(", ")}; before about 7 a season)`);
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
