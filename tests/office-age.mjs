// Front office, what to expect as he ages (P6): every contract offer (re-signing, free agents, extensions) has a "What to
// expect" line built from AGEDEV, the average yearly change develop() gives by age. This test measures develop() again on
// fresh leagues and fails when it has drifted from AGEDEV by more than a point (then paste the printed table into AGEDEV),
// checks that one-year projections are right on average and that about two thirds land inside the stated spread, and
// that the line on screen uses the age the screen shows (one more in the offseason).
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
const shot = async (name, text) => { if (!SHOTS) return; await page.evaluate((t) => { const e = [...document.querySelectorAll(".sheet p")].find((x) => x.textContent.includes(t)); if (e) e.scrollIntoView({ block: "center" }); }, text); await sleep(450); await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

// ---------- develop() against AGEDEV, and one-year projections ----------
const m = await page.evaluate(() => {
	const H = window.HG, rows = [], proj = [];
	for (const S of [1995, 2005, 2016, 2024]) for (let k = 0; k < 3; k++) {
		H.newGame(S, k * 7 % 29); const G = H.G;
		const before = G.players.filter((p) => p.tid >= -1).map((p) => [p, p.ovr, p.pot, H.G.season - p.born, ageProj(p, 1, "next")]);
		develop();
		for (const [p, o, pt, a, pr] of before) { rows.push([a, p.ovr - o, o < pt]); proj.push([p.ovr, pr]); }
	}
	const st = (v) => { const n = v.length, mean = v.reduce((s, x) => s + x, 0) / (n || 1); return { n, mean, sd: Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (n || 1)) }; };
	let lo = 0; const bands = AGEDEV.map((r) => { const f = (below) => st(rows.filter((x) => x[0] > lo && x[0] <= r[0] && (r.length < 4 || x[2] === below)).map((x) => x[1])); const out = { to: r[0], table: r, below: f(true), at: r.length > 3 ? f(false) : null }; lo = r[0]; return out; });
	const err = st(proj.map(([o, pr]) => o - pr.mid)), inside = proj.filter(([o, pr]) => o >= pr.lo && o <= pr.hi).length / proj.length;
	return { bands, err, inside, n: proj.length };
});
const f = (x) => (x ? `${x.mean.toFixed(2)} sd ${x.sd.toFixed(2)} (n ${x.n})` : "–");
const measured = [];
for (const b of m.bands) {
	console.log(`  up to ${b.to}: below potential ${f(b.below)}${b.at ? `, at potential ${f(b.at)}` : ""}  | table ${JSON.stringify(b.table)}`);
	const r = (x) => Math.round(x * 20) / 20;
	measured.push(b.at ? [b.to, r(b.below.mean), r(b.below.sd), b.at.n >= 150 ? r(b.at.mean) : b.table[3], b.at.n >= 150 ? r(b.at.sd) : b.table[4]] : [b.to, r(b.below.mean), r(b.below.sd)]);
	const near = (x, mean) => !x || x.n < 150 || Math.abs(x.mean - mean) <= 1;
	check(near(b.below, b.table[1]) && (!b.at || near(b.at, b.table[3])), `develop() up to age ${b.to} matches AGEDEV within a point`);
}
console.log("  measured AGEDEV:", JSON.stringify(measured));
check(Math.abs(m.err.mean) < .6, "one-year projections are right on average", `mean miss ${m.err.mean.toFixed(2)} over ${m.n} players`);
check(m.inside > .55 && m.inside < .85, "about two thirds land inside the stated spread", `${(m.inside * 100).toFixed(0)}%`);

// The likely overall for 1, 2, 3 and 4 seasons never zigzags (up, down, up again or the reverse): a player who reaches
// his potential stays near it until 27 instead of bouncing by a point from one length to the next.
const zz = await page.evaluate(() => {
	const H = window.HG, zig = (s) => { const d = s.slice(1).map((v, i) => Math.sign(v - s[i])).filter(Boolean); return d.some((x, i) => i >= 2 && x === d[i - 2] && x !== d[i - 1]); }, ex = []; let n = 0;
	for (const S of [1990, 2016, 2026]) { H.newGame(S, 1); for (const p of H.G.players.filter((x) => x.tid >= -1)) for (const st of ["now", "next"]) { const s = [1, 2, 3, 4].map((y) => ageProj(p, y, st).mid); n++; if (zig(s) && ex.length < 4) ex.push(`${age(p)}/${p.ovr}/${p.pot} ${st}: ${s.join(" ")}`); } }
	return { n, ex };
});
check(!zz.ex.length, "the numbers for longer deals never zigzag", `${zz.n} players; ${zz.ex.join(" | ")}`);

// ---------- on screen ----------
// Re-sign phase (offseason: the screen shows age + 1, deals start next season)
const r = await page.evaluate(() => {
	const H = window.HG; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); const G = H.G;
	G.players.filter((p) => p.tid === G.userTid && p.exp > G.season).sort((a, b) => b.ovr - a.ovr).slice(0, 3).forEach((p) => { p.exp = G.season; });
	H.playDays(999); H.playPlayoffs("all"); H.simDraft(false);
	const p = G.resign.map((id) => G.players.find((x) => x.id === id)).filter((x) => x && x.tid === G.userTid && x.ask != null && !H.mood(x).no).sort((a, b) => age(b) - age(a))[0];
	H.UI.sheet = { k: "player", id: p.id }; H.render();
	const head = document.querySelector(".sheet p.note").textContent, line = (document.querySelector(".sheet .of-age") || {}).textContent || "";
	const ys = [1, 2, 3, 4].slice(0, age(p) + 1 >= 32 ? 2 : 4).map((y) => ageProj(p, y, "next").mid);
	return { phase: G.phase, shownAge: +(head.match(/age (\d+)/) || [])[1], age: age(p), line, ys, ovr: p.ovr };
});
check(r.phase === "resign" && r.line.startsWith("What to expect."), "the re-sign box has a What to expect line", r.line);
check(r.shownAge === r.age + 1 && r.line.includes(`his age (${r.shownAge})`), "it uses the age the screen shows (one more in the offseason)", `${r.shownAge} | ${r.line}`);
check(r.ys.every((v, i) => r.line.includes(`${i + 1} yr${i ? "s" : ""} ${v}`)), "it gives his likely overall at the end of each length", r.ys.join(","));
check(r.ys.every((v, i) => i === 0 || (r.age >= 28 ? v <= r.ys[i - 1] : true)), "a veteran's numbers go down with longer deals", r.ys.join(","));
await shot("age-resign", "What to expect");
// Free agents in the season: a one-year deal is this season, so no change
const fa = await page.evaluate(() => {
	const H = window.HG; H.newGame(2016, 3); const G = H.G, p = G.players.filter((x) => x.tid === -1).sort((a, b) => b.ovr - a.ovr)[0];
	H.UI.sheet = { k: "player", id: p.id }; H.render(); return { line: (document.querySelector(".sheet .of-age") || {}).textContent || "", ovr: p.ovr, one: ageProj(p, 1, "now"), age: age(p), head: document.querySelector(".sheet p.note").textContent };
});
check(fa.one.mid === fa.ovr && fa.one.n === 0 && fa.line.includes(`1 yr ${fa.ovr}`), "in the season a one-year deal keeps his rating", fa.line);
check(fa.line.includes(`his age (${fa.age})`) && fa.head.includes(`age ${fa.age}`), "in the season it uses his age today", fa.line);
// Extension box
const ex = await page.evaluate(() => {
	const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid === G.userTid && x.exp === G.season && !H.mood(x).no).sort((a, b) => b.ovr - a.ovr)[0];
	H.UI.sheet = { k: "player", id: p.id }; H.render(); return { line: (document.querySelector(".sheet .of-age") || {}).textContent || "", two: ageProj(p, 2, "next").mid };
});
check(/^What to expect\./.test(ex.line) && ex.line.includes(`2 yrs ${ex.two}`), "the extension box has the line too", ex.line);
await shot("age-ext", "What to expect");
// A young player still short of his potential
const y = await page.evaluate(() => {
	const H = window.HG, G = H.G, p = G.players.filter((x) => x.tid >= 0 && age(x) <= 22 && x.pot - x.ovr >= 8).sort((a, b) => b.pot - a.pot)[0]; if (!p) return null;
	const was = p.tid; p.tid = -1; setAsk(p); H.UI.sheet = { k: "player", id: p.id }; H.render();
	const line = (document.querySelector(".sheet .of-age") || {}).textContent || ""; p.tid = was; delete p.ask; delete p.askY; return { line, pot: p.pot, four: ageProj(p, 4, "now").mid, ovr: p.ovr };
});
check(!y || (/usually gain about \d+ points? a year( over the next \d seasons)?, while still short of their potential/.test(y.line) && y.four > y.ovr && y.four <= y.pot + 3), "a young player is expected to grow toward his potential", y ? `${y.ovr} -> ${y.four} (pot ${y.pot}): ${y.line}` : "none");

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((x) => "CHECK " + x));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
