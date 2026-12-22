// Front office, where computer teams are headed (F4): each computer team is chasing a title, building for later or in
// the middle; the label shows on its team page and the trade screen; trade values follow it (rebuilding teams pay more
// for youth and picks and less for veterans, contenders the reverse); offers come from teams that want the player;
// "Who's selling" lists veterans on rebuilding teams with Ask about him; trades between computer teams go from
// contenders to rebuilders; deadline week names buyers and sellers. Prints the trade-balance measurements.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(25); H.UI.toast = ""; });

// ---------- labels ----------
const dirs = await ev(() => { const G = window.HG.G, m = teamDirs(), n = { win: 0, build: 0, mid: 0 }; for (const t of G.teams) n[m[t.tid].d]++; const st = window.HG.standings(), top = st.slice(0, 5).map((t) => m[t.tid].d), bot = st.slice(-5).map((t) => m[t.tid].d); return { n, top, bot }; });
console.log("directions", JSON.stringify(dirs));
check(dirs.n.win === 9 && dirs.n.build >= 9 && dirs.n.mid >= 6, "about a third chase a title and a third build for later", JSON.stringify(dirs.n));
check(dirs.top.filter((d) => d === "win").length >= 3 && dirs.bot.filter((d) => d === "build").length >= 3, "the best records chase, the worst build", JSON.stringify(dirs));
const lab = await ev(() => { const H = window.HG, G = H.G, m = teamDirs(), b = G.teams.find((t) => t.tid !== G.userTid && m[t.tid].d === "build"), w = G.teams.find((t) => t.tid !== G.userTid && m[t.tid].d === "win");
	H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.sheet = null; H.UI.tradeTid = b.tid; H.UI.tradeA = []; H.UI.tradeB = []; H.UI.tradePA = []; H.UI.tradePB = []; H.render(); const tr = (document.querySelector(".of-dir") || {}).innerText || "";
	H.UI.tab = "roster"; H.UI.viewTid = w.tid; H.render(); const ro = (document.querySelector(".of-dir") || {}).innerText || ""; H.UI.viewTid = null; return { tr, ro, b: b.tid, w: w.tid }; });
check(/^Building for later: wants players 25 and under and draft picks, and will sell veterans\.$/.test(lab.tr), "trade screen shows the team's direction", lab.tr);
check(/^Chasing a title: wants proven players now/.test(lab.ro), "team page shows the team's direction", lab.ro);
await ev((tid) => { const H = window.HG; H.UI.tab = "roster"; H.UI.viewTid = tid; H.render(); const e = document.querySelector(".of-dir"); if (e) e.scrollIntoView({ block: "center" }); }, lab.w); await sleep(80); await shot("team-direction");
await ev(() => { window.HG.UI.viewTid = null; });

// ---------- values follow the label ----------
const v = await ev((b, w) => {
	const G = window.HG.G, vet = G.players.filter((p) => p.tid >= 0 && age(p) >= 31 && p.ovr >= 75)[0], kid = G.players.filter((p) => p.tid >= 0 && age(p) <= 22 && p.pot >= 75)[0], k = G.picks.find((x) => x.r === 1 && x.y === G.season + 1);
	const r = (x) => +x.toFixed(2);
	return { vet: [vet.n, age(vet), vet.ovr, r(asset(vet)), r(assetFor(vet, b)), r(assetFor(vet, w))], kid: [kid.n, age(kid), kid.ovr, r(asset(kid)), r(assetFor(kid, b)), r(assetFor(kid, w))], pick: [r(pickVal(k)), r(pickFor(k, b)), r(pickFor(k, w))], user: r(assetFor(vet, G.userTid)) === r(asset(vet)) };
}, lab.b, lab.w);
console.log("values [name, age, ovr, any team, rebuilding, contender]", JSON.stringify(v));
check(v.vet[4] < v.vet[3] && v.vet[3] < v.vet[5], "a 31+ veteran: rebuilding team pays less, contender more", JSON.stringify(v.vet));
check(v.kid[4] > v.kid[3] && v.kid[5] <= v.kid[3], "a young prospect: rebuilding team pays more, contender no more", JSON.stringify(v.kid));
check(v.pick[1] > v.pick[0] && v.pick[0] > v.pick[2], "picks: rebuilding teams pay more, contenders less", JSON.stringify(v.pick));
check(v.user, "your own team's view stays neutral");

// ---------- trade balance (measured, printed) ----------
// Every 1-for-1 deal of a player of yours for one of theirs, judged as before (every team in the middle) and now.
const bal = await ev(() => {
	const G = window.HG.G, me = G.players.filter((p) => p.tid === G.userTid), m = teamDirs(), out = {};
	const real = {}; for (const k in m) real[k] = m[k].d;
	const run = () => { const n = { win: [0, 0], build: [0, 0], mid: [0, 0], youngForVet: [0, 0] }; for (const t of G.teams) { if (t.tid === G.userTid) continue; const d = real[t.tid]; for (const b of G.players.filter((p) => p.tid === t.tid)) for (const a of me) { const c = tradeCheck({ tid: t.tid, A: [a.id], B: [b.id] }); if (c.why === "value") { n[d][1]++; if (c.ok) n[d][0]++; if (d === "build" && age(a) <= 24 && age(b) >= 29) { n.youngForVet[0] += c.get; n.youngForVet[1] += c.need; n.youngForVet[2] = (n.youngForVet[2] || 0) + 1; } } } } return n; };
	out.now = run(); for (const k in m) m[k].d = "mid"; out.before = run(); for (const k in m) m[k].d = real[k];
	// The broker loop: buy a veteran (28+) from a rebuilding team, judged by them, and sell him to a contender.
	const vets = G.players.filter((p) => p.tid >= 0 && p.tid !== G.userTid && m[p.tid].d === "build" && age(p) >= 28 && p.ovr >= 74), wins = G.teams.filter((t) => t.tid !== G.userTid && m[t.tid].d === "win");
	out.broker = vets.length && wins.length ? +(vets.reduce((s, p) => s + Math.max(0, assetFor(p, wins[0].tid)), 0) / Math.max(.5, vets.reduce((s, p) => s + Math.max(0, assetFor(p, p.tid)), 0))).toFixed(2) : null; out.vets = vets.length;
	return out;
});
const rate = (x) => (x[1] ? (100 * x[0] / x[1]).toFixed(1) + "% of " + x[1] : "-");
console.log("1-for-1 deals accepted with teams now labelled win / build / mid, before (every team judged as in the middle) -> now:", ["win", "build", "mid"].map((d) => `${d}: ${rate(bal.before[d])} -> ${rate(bal.now[d])}`).join("; "), "| broker loop, contender's price / rebuilder's price for their veterans:", bal.broker);
const tot = (n) => [n.win[0] + n.build[0] + n.mid[0], n.win[1] + n.build[1] + n.mid[1]];
const [b0, b1] = tot(bal.before), [n0, n1] = tot(bal.now);
const avgR = (x) => (x[1] ? +(x[0] / x[1]).toFixed(2) : null);
console.log("your 24-or-younger for their 29-or-older with rebuilding teams, what they get over what they need, summed over", bal.now.youngForVet[2] || 0, "deals:", avgR(bal.before.youngForVet), "->", avgR(bal.now.youngForVet));
check(!bal.now.youngForVet[1] || avgR(bal.now.youngForVet) > avgR(bal.before.youngForVet) * 1.1, "rebuilding teams value young-for-veteran deals more than before", `${avgR(bal.before.youngForVet)} -> ${avgR(bal.now.youngForVet)}`);
check(Math.abs(n0 / n1 - b0 / b1) < .05, "overall acceptance stays within 5 points of before", `${(100 * b0 / b1).toFixed(1)}% -> ${(100 * n0 / n1).toFixed(1)}%`);
check(bal.broker == null || bal.broker < 1.45, "a contender pays at most about 40% more than a rebuilder asks for the same veteran", String(bal.broker));

// ---------- offers come from teams that want the player ----------
const off = await ev(() => {
	const H = window.HG, G = H.G, picks = [], share = [], lines = []; // share: his worth to the caller over his worth to the team that values him most (most teams stand within a few percent, so a rank says little)
	for (let i = 0; i < 60; i++) { G.offers = []; const n0 = G.news.length; H.aiOffer(); const o = G.offers[0]; if (!o) continue; const p = G.players.find((x) => x.id === o.A[0]); const all = G.teams.filter((t) => t.tid !== G.userTid).map((t) => assetFor(p, t.tid)).sort((a, b) => b - a); picks.push(all.indexOf(assetFor(p, o.tid)) + 1); share.push(assetFor(p, o.tid) / all[0]); if (lines.length < 3) lines.push(G.news[0].t); }
	G.offers = []; return { n: picks.length, share: share.length ? +(share.reduce((a, b) => a + b, 0) / share.length).toFixed(3) : 0, avgRank: picks.length ? +(picks.reduce((a, b) => a + b, 0) / picks.length).toFixed(1) : null, lines };
});
console.log("offers", JSON.stringify(off));
check(off.n > 0 && off.share > .94, "offers come from teams that value the player highly (within 6% of the best price)", JSON.stringify(off.share));
check(off.lines.length > 0 && off.lines.every((l) => /^The .+ (are chasing a title and want|are building for later and like|want) your .+\. Their offer is on your Home screen\.$/.test(l)), "the news line says why they want him", off.lines[0] || "");

// ---------- Who's selling ----------
await ev(() => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.sheet = null; H.UI.ofSell = false; H.UI.ofSellPos = ""; H.render(); window.scrollTo(0, 0); });
check(await ev(() => /Who's selling\? \d+ veterans?/.test((document.querySelector(".of-sell") || {}).innerText || "")), "the trade screen offers a Who's selling list");
await page.tap(".of-sell [data-a='of_sell']"); await sleep(120);
const sell = await ev(() => { const G = window.HG.G, m = teamDirs(), ids = [...document.querySelectorAll(".of-sell [data-a='of_ask']")].map((b) => +b.dataset.id), ps = ids.map((id) => G.players.find((p) => p.id === id)); return { n: ids.length, ok: ps.every((p) => m[p.tid].d === "build" && age(p) >= 27) }; });
check(sell.n > 0 && sell.ok, "the list holds veterans of rebuilding teams", JSON.stringify(sell));
await shot("whos-selling");
await page.tap(".of-sell [data-a='of_sellpos'][data-k='C']"); await sleep(120);
const cs = await ev(() => { const G = window.HG.G; return [...document.querySelectorAll(".of-sell [data-a='of_ask']")].map((b) => G.players.find((p) => p.id === +b.dataset.id).pos); });
check(cs.every((p) => p.includes("C")), "the position chips filter the list", JSON.stringify(cs));
const askId = await ev(() => { const b = document.querySelector(".of-sell [data-a='of_ask']") || null; return b ? +b.dataset.id : null; });
if (askId == null) { await page.tap(".of-sell [data-a='of_sellpos'][data-k='']"); await sleep(100); }
const id2 = await ev(() => +document.querySelector(".of-sell [data-a='of_ask']").dataset.id);
// (Stage 33a: Who's selling is under the two lists now, so its rows can sit behind the trade's bar at the bottom of the screen: scroll the row up first, as a thumb would)
await ev((id) => document.querySelector(`.of-sell [data-a='of_ask'][data-id='${id}']`).scrollIntoView({ block: "center" }), id2); await sleep(100);
await page.tap(`.of-sell [data-a='of_ask'][data-id='${id2}']`); await sleep(150);
const asked = await ev((id) => { const H = window.HG, p = H.G.players.find((x) => x.id === id); return { moves: H.UI.moves, tid: H.UI.tradeTid === p.tid, b: H.UI.tradeB.slice(), checked: !!document.querySelector(`#tB${id}:checked`), sell: !!document.querySelector(".of-sell h2") }; }, id2);
check(asked.moves === "trade" && asked.tid && asked.b[0] === id2 && asked.checked && !asked.sell, "Ask about him opens the trade with him ticked", JSON.stringify(asked));
await shot("ask-about-him");

// ---------- trades between computer teams, deadline week ----------
const ai = await ev(() => {
	const H = window.HG, G = H.G, seen = []; const off = H.on("trade", (x) => { if (!x.user) { const m = teamDirs(); seen.push([m[x.a].d, m[x.b].d]); } });
	for (let i = 0; i < 40; i++) H.aiTrade();
	// (Since Stage 33 the days that follow also bring swaps between teams of any kind, which have their own test,
	// tests/fx-league-market.mjs. They are switched off here so that every trade heard up to deadline week is one of the
	// buyer and seller deals this check is about, the weekly and deadline-week ones included, as before Stage 33.)
	const mkt = typeof MKT !== "undefined" ? MKT.on : null; if (mkt != null) MKT.on = false;
	const D = Math.floor(G.sched.length * .7); H.playDays(Math.max(0, D - 2 - G.day)); off(); if (mkt != null) MKT.on = mkt; H.UI.toast = "";
	return { seen, deadline: G.news.filter((n) => /^Deadline week: the .+ are buying, and the .+ are listening to offers for their veterans\.$/.test(n.t)).map((n) => n.t), trades: G.news.filter((n) => /^Trade: the /.test(n.t)).length };
});
console.log("AI trades", ai.seen.length, "season trades so far", ai.trades, "|", ai.deadline[0] || "");
check(ai.seen.length > 0 && ai.seen.every(([a, b]) => a === "win" && b === "build"), "computer teams trade from contenders to rebuilders", JSON.stringify(ai.seen.slice(0, 5)));
check(ai.deadline.length === 1, "deadline week names the buyers and sellers", ai.deadline[0] || "none");

// ---------- extreme teams (ratings bend above 80 and below 20 since phone's P3; F4 mixes rating and record) ----------
const ext = await ev(() => {
	const H = window.HG; H.UI.season = 2003; H.newGame(2003, 0); const G = H.G, sup = 1, bad = 2, out = [];
	for (const p of G.players) { if (p.tid === sup) { p.ovr = 96; p.r = p.r.map(() => 96); } if (p.tid === bad) { p.ovr = 30; p.r = p.r.map(() => 30); } }
	const at = (tag) => { const m = teamDirs(), R = H.allRatings(); out.push({ tag, sup: [R[sup], m[sup].d], bad: [R[bad], m[bad].d], wrong: G.teams.filter((t) => (R[t.tid] >= 90 && m[t.tid].d === "build") || (R[t.tid] <= 12 && m[t.tid].d === "win")).map((t) => t.ab) }); };
	at("opening day"); H.playDays(20); at("day 20"); H.playDays(300); H.playPlayoffs(); at("after the Finals");
	return out;
});
console.log("extreme teams:", JSON.stringify(ext));
check(ext.every((x) => x.sup[0] >= 95 && x.sup[1] === "win" && x.bad[0] <= 5 && x.bad[1] === "build"), "a team rated 95+ chases a title and one rated 5 or less builds, all season and after it");
check(ext.every((x) => !x.wrong.length), "no team rated 90+ is building and none rated 12 or less is chasing a title", JSON.stringify(ext.map((x) => x.wrong)));

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
