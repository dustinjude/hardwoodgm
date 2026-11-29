// Advisors fixes from the verification (verify-aiplumb):
// - aiplumb-8: the development ranges sent to Claude are the engine's own age table (AGE.c, AGE.sd), read at the time of
//   the call (a tuned table is followed), and the unusual years match the ones written inside develop();
// - aiplumb-9: the job rule and the deadline card's owner line say when the owner can fire you the way ownerReview
//   decides it (the review that counts your Nth season can fire you, with N = ownerGrace());
// - aiplumb-11: the assistant GM's lookups match whole words ("postseason" is not "post", "budget" not "get");
// - aiplumb-13: contract talks that are off reopen the next playoff day; in the draft they last until it is over.
// (The Claude function is stubbed: no key needed.)
import { GAME, launch, phonePage, watchErrors, sleep, stubClaude, settle, cardText } from "./lib.mjs";
const browser = await launch();
const page = await phonePage(browser);
const errors = watchErrors(page, []);
const check = (ok, what, info) => { console.log((ok ? "ok   " : "FAIL ") + what + (ok || info == null ? "" : " :: " + info)); if (!ok) errors.push("CHECK " + what); };
const ev = (f, ...a) => page.evaluate(f, ...a);
// A section that throws (a helper missing) fails its checks instead of stopping the test.
const safe = async (f, ...a) => { try { return await ev(f, ...a); } catch (e) { return { err: String(e.message).slice(0, 160) }; } };
const stub = await stubClaude(page, (c) => {
	if (c.kind === "deadline") return { stop: "end_turn", data: { stance: "hold", headline: "Hold.", why: "Why.", moves: [] } };
	if (c.kind === "compare") return { stop: "end_turn", data: { pick: "first", headline: "h", reasons: ["a"], fit: "f" } };
	return null;
});
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(600);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "HOU")); H.playDays(3); });

// ---------- aiplumb-8: the engine's age table ----------
const ages = await safe(() => {
	const AD = window.HG.AD, bad = [];
	for (let a = 18; a <= 44; a++) for (const below of [true, false]) {
		const c = AGE.c.find((x) => a <= x[0]) || AGE.c[AGE.c.length - 1], want = below ? [c[1], c[2]] : [c[3], c[4]], got = AD.AD_range(a, below);
		if (got.join() !== want.join()) bad.push(`${a}${below ? " below" : ""}: ${got.join("..")} vs ${want.join("..")}`);
	}
	return { bad, ages: AD.AD_ages(), ev: AD.AD_evWords(), sd: AGE.sd, old: AD.AD_events(35) };
});
check(!ages.err && ages.bad.length === 0, "every age: the range told to Claude is develop()'s band (AGE.c)", (ages.bad || [ages.err]).slice(0, 4).join("; "));
check(/21 and under \+?0 to \+8 \(-1 to \+4\)/.test(ages.ages) && /34 to 36 -5 to \+2/.test(ages.ages) && /older -7 to \+1/.test(ages.ages), "the age table in words is the engine's", ages.ages);
check(String(ages.ev).includes(`${Math.round(ages.sd * 1000) / 10}% sudden decline`) && String(ages.old).startsWith(`${Math.round(ages.sd * 1000) / 10}% chance of a sudden decline`), "the sudden decline chance is AGE.sd", ages.ev + " | " + ages.old);
// A tuned table is followed at once (another fixer may tune AGE): change a band, read again, put it back.
const tuned = await safe(() => { const AD = window.HG.AD, keep = JSON.stringify(AGE); AGE.c[4][1] = -9; AGE.sd = .2; const r = { range: AD.AD_range(32, true), ages: AD.AD_ages(), ev: AD.AD_events(33) }; const o = JSON.parse(keep); AGE.c.splice(0, AGE.c.length, ...o.c); AGE.sd = o.sd; return r; });
check(!tuned.err && tuned.range[0] === -9 && /31 to 33 -9 to \+2/.test(tuned.ages) && /^20% chance/.test(tuned.ev), "a change to the engine's table is what Claude is told", JSON.stringify(tuned));
// The unusual years written inside develop() are the ones the advisors quote.
const dev = await safe(() => {
	const s = develop.toString().replace(/\s+/g, " "), EV = window.HG.AD.AD_EV;
	const y = /a <= (\d+)\) \{ if \(x < ([.\d]+)\) \{ ev = rnd\((\d+), (\d+)\);[^}]*\} else if \(x < ([.\d]+)\) \{ ev = -rnd\((\d+), (\d+)\)/.exec(s);
	const m = /else if \(a <= (\d+)\) \{ if \(x < ([.\d]+)\) \{ ev = rnd\((\d+), (\d+)\);[^}]*\} else if \(x < ([.\d]+)\) \{ ev = -rnd\((\d+), (\d+)\)/.exec(s);
	const o = /else if \(x < AGE\.sd\) \{ ev = -rnd\((\d+), (\d+)\)/.exec(s);
	if (!y || !m || !o) return { parsed: false };
	const near = (a, b) => Math.abs(a - b) < 1e-9;
	const okY = +y[1] === EV.young.to && near(+y[2], EV.young.up[0]) && +y[3] === EV.young.up[1] && +y[4] === EV.young.up[2] && near(+y[5] - +y[2], EV.young.down[0]) && +y[6] === EV.young.down[1] && +y[7] === EV.young.down[2];
	const okM = +m[1] === EV.mid.to && near(+m[2], EV.mid.up[0]) && +m[3] === EV.mid.up[1] && +m[4] === EV.mid.up[2] && near(+m[5] - +m[2], EV.mid.down[0]) && +m[6] === EV.mid.down[1] && +m[7] === EV.mid.down[2];
	return { parsed: true, okY, okM, okO: +o[1] === EV.old[0] && +o[2] === EV.old[1], y: y.slice(1).join(","), m: m.slice(1).join(",") };
});
check(dev.parsed && dev.okY && dev.okM && dev.okO, "the breakout, setback, late-bloom, rough-year and decline sizes match develop() (update AD_EV in ai-advisors.js when they change)", JSON.stringify(dev));
// The compare facts for a 34-year-old carry the engine's band.
const cmp = await ev(() => {
	const H = window.HG, G = H.G, old = G.players.filter((p) => p.tid >= 0 && age(p) >= 33 && age(p) <= 36).sort((a, b) => b.ovr - a.ovr)[0], mine = G.players.filter((p) => p.tid === G.userTid && p.id !== (old && old.id)).sort((a, b) => b.ovr - a.ovr)[0];
	if (!old) return null; H.UI.cmp = mine.id; H.UI.sheet = { k: "player", id: old.id }; H.render();
	const c = AGE.c.find((x) => age(old) <= x[0]), b = old.ovr < old.pot ? [c[1], c[2]] : [c[3], c[4]];
	return { id: old.id, age: age(old), want: b };
});
if (cmp) {
	await settle(page);
	await ev(() => { const b = document.querySelector('.sheet [data-a="ai"][data-k^="compare:"]'); if (b) b.click(); });
	await sleep(500);
	const f = (stub.calls.filter((c) => c.kind === "compare").pop() || {}).facts || {}, sgn = (d) => (d > 0 ? "+" : d < 0 ? "-" : "") + Math.abs(d);
	const txt = JSON.stringify(f);
	check(txt.includes(`at ${cmp.age}, overall usually moves ${sgn(cmp.want[0])} to ${sgn(cmp.want[1])} next year`), "compare facts: a veteran's range is the engine's", txt.slice(0, 300));
	await ev(() => { window.HG.UI.cmp = null; window.HG.UI.sheet = null; window.HG.render(); });
}

await browser.close();
console.log("ERRORS", JSON.stringify(errors));
