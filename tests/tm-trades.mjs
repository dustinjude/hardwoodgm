// Stage 34: what players are worth in a trade, a trading bot on Hard, and young stars that computer teams keep.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";
const b = await launch(), p = await phonePage(b), errors = [], bad = []; watchErrors(p, errors); const check = (ok, t, x) => { console.log(ok ? "ok  " : "FAIL", t, ok ? "" : JSON.stringify(x)); if (!ok) bad.push(t); };
await p.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
const v = await p.evaluate(() => ({ old: playVal(35, 94, 94, .74), prime: playVal(27, 94, 94, .74), kid: playVal(21, 76, 89, .74), low: playVal(21, 66, 83, .74), older: playVal(40, 94, 94, .74), winOld: playVal(35, 90, 90, .68), buildOld: playVal(35, 90, 90, .8), winKid: playVal(20, 74, 90, .68), buildKid: playVal(20, 74, 90, .8) }));
check(v.old > 2 * v.kid && v.prime > v.old && v.old > v.older, "a 94 of 35 is worth over twice a 76 who could be an 89, less than a 94 in his prime, more than one of 40", v);
check(v.low < v.kid / 2 && v.low > 2, "a 66 with 83 potential is worth something, well under half of the 76", v);
check(v.winOld > v.buildOld && v.buildKid > v.winKid, "a contender pays more for the veteran, a rebuilding team for the prospect", v);
const pump = await p.evaluate(async () => {
	const H = window.HG, out = []; H.newGame(2010, 0); const R = H.allRatings(), worst = H.G.teams.map((t) => t.tid).sort((a, b) => R[a] - R[b]).slice(0, 4), ros = (t) => H.G.players.filter((x) => x.tid === t).sort((a, b) => b.ovr - a.ovr);
	for (const me of worst) { H.newGame(2010, me); H.UI.sheet = null; H.G.diff = 2; H.G.auto = true; const r0 = H.teamRating(me); let n = 0;
		for (let s = 0; s < 6; s++) { let best = null; for (const t of H.G.teams) if (t.tid !== me) for (const x of ros(t.tid).slice(0, 4)) for (const a of ros(me).slice(0, 10)) { const g = x.ovr - a.ovr; if (g < 1 || (best && g <= best.g) || !H.tradeCheck({ tid: t.tid, A: [a.id], B: [x.id], PA: [], PB: [] }).ok) continue; best = { g, t: t.tid, x, a }; } if (!best) break; best.a.tid = best.t; best.x.tid = me; n++; }
		out.push([H.G.teams[me].ab, r0, H.teamRating(me), n]); await new Promise((z) => setTimeout(z, 0)); }
	return out; });
check(pump.reduce((s, x) => s + x[2] - x[1], 0) / 4 < 35 && pump.every((x) => x[2] < 65), "six one-for-one trades on Hard do not turn a bad team into a contender (before: ratings of 80 and more)", pump); console.log("    rating before, after, trades", JSON.stringify(pump));
const ai = await p.evaluate(async () => { const H = window.HG, gone = []; let n = 0, on = true; H.on("trade", (t) => { if (!on || t.user) return; n++; const f = (l) => l.map((id) => H.G.players.find((q) => q.id === id)).filter(Boolean), hope = (q) => H.G.season - q.born <= 23 && q.pot >= 86 /* counted here, not with the game's own rule */, A = f(t.toA), B = f(t.toB); for (const [x, y] of [[A, B], [B, A]]) if (x.some(hope) && !y.some((q) => q.ovr >= 88)) gone.push([H.G.season, x.map((q) => q.n), y.map((q) => q.n + " " + q.ovr)]); });
	for (const y0 of [2026, 2005]) { H.newGame(y0, 3); H.G.god = true; H.UI.sheet = null; for (let y = 0; y < 4; y++) { H.autoSeason(); await new Promise((z) => setTimeout(z, 0)); } } on = false; return { n, gone }; });
check(!ai.gone.length, "no computer team gives up a coming star for anyone under 88 in eight seasons", ai.gone); check(ai.n >= 80 && ai.n <= 260, "computer teams still trade (10 to 32 a season)", ai.n);
if (bad.length) errors.push("checks failed: " + bad.join("; ")); console.log("ERRORS", JSON.stringify(errors)); await b.close();
