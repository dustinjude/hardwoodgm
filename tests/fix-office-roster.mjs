// Trades and the 15-player limit (verifier findings office-1 and office-3). The limit stops a deal only when it would
// leave a side over 15 with more players than it has now, so a pick swap or a one-for-one goes through on draft day
// (rosters are 16 or 17 once picks are made) and in the re-sign phase. There your players whose contracts are up are
// left out of the roster count, as they are of the payroll. Deals that add players to a side over the limit are still
// refused. AI-to-AI trades follow the same rule, and every roster is cut to 15 before the regular season starts.
import { GAME, launch, phonePage, watchErrors, sleep } from "./lib.mjs";

const browser = await launch();
const errors = [], fails = [];
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const page = await phonePage(browser); watchErrors(page, errors);
await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(400);
const ev = (f, ...a) => page.evaluate(f, ...a);

// ---------- draft day ----------
const dd = await ev(() => {
	const H = window.HG; H.UI.season = 2024; H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "BOS")); H.playDays(999); H.playPlayoffs("all"); H.UI.sheet = null;
	const G = H.G, d = G.draft, size = (tid) => G.players.filter((p) => p.tid === tid).length, tally = (l) => { const t = {}; for (const x of l) t[x] = (t[x] || 0) + 1; return t; };
	// (an old player retires after the playoffs in about one league in seven: his place is filled, so the roster is 15 when the draft starts)
	{ const fa = G.players.filter((p) => p.tid === -1).sort((a, b) => a.ovr - b.ovr); while (size(G.userTid) < 15) { const p = fa.shift(); p.tid = G.userTid; p.sal = 1; p.exp = G.season + 1; delete p.ask; delete p.askY; } }
	let guard = 0; while (G.phase === "draft" && guard++ < 200) { if (d.order[d.i] === G.userTid) { H.act("autopick", {}); break; } H.act("draftnext", {}); }
	const me = size(G.userTid), mine = G.picks.find((k) => k.t === G.userTid && k.y === G.season && pickOpen(k)), fut = G.picks.find((k) => k.t === G.userTid && k.y === G.season + 1 && k.r === 1);
	const low = (tid) => G.players.filter((p) => p.tid === tid).sort((a, b) => a.ovr - b.ovr)[0], myLow = low(G.userTid);
	const swap = [], one = [], add = [], toThem = [], up = [];
	for (const t of G.teams) {
		if (t.tid === G.userTid) continue;
		// (a pick of theirs from a later draft: next year's second-round pick when they still hold one. Since Stage 33
		// computer teams also trade second-round picks with each other, so a few teams' are gone by draft day.)
		const their2 = G.picks.find((k) => k.t === t.tid && k.y === G.season + 1 && k.r === 2) || G.picks.filter((k) => k.t === t.tid && k.y > G.season).sort((x, y) => y.r - x.r || x.y - y.y)[0];
		if (mine && their2) swap.push(tradeCheck({ tid: t.tid, A: [], B: [], PA: [pkKey(mine)], PB: [pkKey(their2)] }).why);
		one.push(tradeCheck({ tid: t.tid, A: [myLow.id], B: [low(t.tid).id] }).why);
		const c = tradeCheck({ tid: t.tid, A: [], B: [low(t.tid).id], PA: [pkKey(fut)] }); add.push(c.why === "roster" && c.rule.me && c.msg === `You would have ${me + 1} players. The limit is 15.` ? "refused" : c.why + ":" + c.msg);
		if (size(t.tid) >= 15 && their2) { const c2 = tradeCheck({ tid: t.tid, A: [myLow.id], B: [], PB: [pkKey(their2)] }); toThem.push(c2.why === "roster" && !c2.rule.me && c2.msg === `They would have ${size(t.tid) + 1} players. The limit is 15.` ? "refused" : c2.why + ":" + c2.msg); }
	}
	for (let i = d.i; i < Math.min(d.i + 8, d.order.length); i++) { const k = G.picks.find((x) => x.y === G.season && x.r === (i < d.n ? 1 : 2) && x.o === d.orig[i]); if (!k || k.t === G.userTid) continue; up.push([size(k.t), tradeCheck({ tid: k.t, A: [], B: [], PA: [pkKey(fut)], PB: [pkKey(k)] }).why]); }
	// The trade screen's summary for a swap that leaves you at 16.
	const o = G.teams.find((t) => t.tid !== G.userTid); H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.tradeTid = o.tid; H.UI.tradeA = [myLow.id]; H.UI.tradeB = [low(o.tid).id]; H.UI.tradePA = []; H.UI.tradePB = []; H.render();
	const v = (document.querySelector(".of-verdict") || {}).innerText || "", bad = [...document.querySelectorAll(".of-verdict b.bad")].length;
	// An accepted one-for-one with a team at 16 or more, made for real: both stay over 15 until the season starts.
	let done = null;
	for (const t of G.teams.filter((x) => x.tid !== G.userTid && size(x.tid) >= 16)) {
		for (const p of G.players.filter((x) => x.tid === G.userTid).sort((a, b) => b.ovr - a.ovr).slice(3, 9)) {
			H.UI.tradeTid = t.tid; H.UI.tradeA = [p.id]; H.UI.tradeB = [low(t.tid).id]; H.UI.tradePA = []; H.UI.tradePB = [];
			if (tradeCheck().ok) { const over = () => G.teams.filter((x) => x.tid !== G.userTid && size(x.tid) > 15).map((x) => x.tid + ":" + size(x.tid)).join(), b = [size(G.userTid), size(t.tid)], o0 = over(); H.act("trade", {}); done = { b, a: [size(G.userTid), size(t.tid)], on: G.players.find((x) => x.id === p.id).tid === t.tid, kept: over() === o0, o0 }; break; }
		}
		if (done) break;
	}
	H.UI.tradeA = []; H.UI.tradeB = [];
	return { phase: G.phase, me, swap: tally(swap), one: tally(one), add: tally(add), toThem: tally(toThem), up, v, bad, done };
});
console.log("draft day:", JSON.stringify(dd));
check(dd.phase === "draft" && dd.me >= 16, "your roster is over 15 after your first pick", `${dd.me}`);
check(dd.swap.roster == null && Object.values(dd.swap).reduce((a, b) => a + b, 0) === 29, "a pick-for-pick swap with any team is judged on value, not refused for the roster", JSON.stringify(dd.swap));
check(dd.one.roster == null && (dd.one.value || 0) + (dd.one.cap || 0) === 29, "a one-for-one with any team is judged on value and salary, not refused for the roster", JSON.stringify(dd.one));
check(dd.add.refused === 29, `a player for a pick still refused: "You would have ${dd.me + 1} players"`, JSON.stringify(dd.add));
check(dd.toThem.refused > 0 && Object.keys(dd.toThem).length === 1, "a player sent to a team at 15 or more for a pick is still refused for their roster", JSON.stringify(dd.toThem));
check(dd.up.length >= 6 && dd.up.every((x) => x[1] !== "roster") && dd.up.some((x) => x[0] >= 16), "trading up for the next picks with a future first is never refused for the roster", JSON.stringify(dd.up));
check(new RegExp(`Roster after: ${dd.me} of 15\\. You will need to get down to 15 before the season starts\\.`).test(dd.v) && dd.bad === 0, "the summary says you will need to get down to 15, not in red", dd.v.replace(/\n+/g, " | "));
check(dd.done && dd.done.on && dd.done.a[0] === dd.done.b[0] && dd.done.a[1] === dd.done.b[1] && dd.done.a[1] >= 16, "an accepted one-for-one with a team at 16+ goes through, both rosters unchanged in size", JSON.stringify(dd.done));
check(dd.done && dd.done.kept && dd.done.o0.split(",").length >= 5, "the trade does not make the teams over 15 cut players in the middle of the draft", JSON.stringify(dd.done));

// ---------- cut to 15 before the season ----------
const cut = await ev(() => {
	const H = window.HG, G = H.G, size = (tid) => G.players.filter((p) => p.tid === tid).length;
	H.simDraft(false); if (G.phase === "resign") H.finishResign();
	const mine = () => G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr);
	const fas = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr); while (mine().length < 16) { const p = fas.shift(); p.tid = G.userTid; p.sal = 1; p.exp = G.season + 1; delete p.ask; delete p.askY; }
	const aiOver = G.teams.filter((t) => t.tid !== G.userTid && size(t.tid) > 15).length, me0 = size(G.userTid);
	H.startSeason(); const blocked = G.phase === "fa", toast = H.UI.toast;
	for (const p of mine().slice(0, mine().length - 15)) { p.tid = -1; setAsk(p); }
	H.startSeason();
	return { blocked, toast, me0, aiOver, phase: H.G.phase, season: H.G.season, sizes: H.G.teams.map((t) => size(t.tid)) };
});
console.log("opening day:", JSON.stringify(cut));
check(cut.blocked && cut.me0 > 15 && new RegExp(`You have ${cut.me0} players\\. Release ${cut.me0 - 15} `).test(cut.toast), "the season will not start while you have more than 15", cut.toast);
check(cut.phase === "regular" && cut.sizes.every((n) => n <= 15 && n >= 12), "every roster is 15 or fewer on opening day", `AI teams over 15 in the summer: ${cut.aiOver}; sizes ${cut.sizes.join(",")}`);

// ---------- in the season: adding players to a full roster is refused ----------
const reg = await ev(() => {
	const H = window.HG, G = H.G; H.playDays(5);
	const size = (tid) => G.players.filter((p) => p.tid === tid).length, mine = () => G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr);
	const fas = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr); while (mine().length < 15) { const p = fas.shift(); p.tid = G.userTid; p.sal = 1; p.exp = G.season; delete p.ask; delete p.askY; }
	const t = G.teams.find((x) => x.tid !== G.userTid && size(x.tid) === 15) || G.teams.find((x) => x.tid !== G.userTid);
	const theirs = G.players.filter((p) => p.tid === t.tid).sort((a, b) => a.ovr - b.ovr), k = G.picks.find((x) => x.t === G.userTid && x.r === 2 && pickOpen(x)), tk = G.picks.find((x) => x.t === t.tid && x.r === 2 && pickOpen(x));
	const two = tradeCheck({ tid: t.tid, A: [mine()[0].id], B: [theirs[0].id, theirs[1].id] }), forPick = tradeCheck({ tid: t.tid, A: [mine()[0].id], PB: [pkKey(tk)] }), oneOne = tradeCheck({ tid: t.tid, A: [mine()[0].id], B: [theirs[0].id] });
	return { me: size(G.userTid), them: size(t.tid), two: [two.why, two.msg], forPick: [forPick.why, forPick.msg], oneOne: oneOne.why, k: !!k };
});
console.log("season:", JSON.stringify(reg));
check(reg.me === 15 && reg.two[0] === "roster" && reg.two[1] === "You would have 16 players. The limit is 15.", "in the season a two-for-one into your full roster is refused", reg.two.join(" "));
check(reg.them !== 15 || (reg.forPick[0] === "roster" && reg.forPick[1] === "They would have 16 players. The limit is 15."), "a player for a pick into their full roster is refused", reg.forPick.join(" "));
check(reg.oneOne !== "roster", "a one-for-one between full rosters is judged on value", reg.oneOne);

// ---------- AI-to-AI trades follow the same rule ----------
// A rigged pair: one buyer at 15 players, one seller whose only veteran its first-round pick alone buys, so the deal
// adds a player to a full roster. Refused; with one player fewer on the buyer it goes through.
const ai = await ev(() => {
	const H = window.HG, G = H.G, size = (tid) => G.players.filter((p) => p.tid === tid).length, R = H.allRatings();
	const ais = G.teams.filter((t) => t.tid !== G.userTid).sort((a, b) => R[a.tid] - R[b.tid]), B = ais[ais.length - 1];
	const cap0 = G.set && G.set.cap; G.set = G.set || {}; G.set.cap = 9999;
	for (const p of G.players.filter((x) => x.tid === B.tid && x.ovr >= 74)) p.ovr = 73;
	const target = G.players.filter((x) => x.tid === B.tid).sort((a, b) => b.ovr - a.ovr)[0]; target.born = G.season - 31; target.sal = 1; target.exp = G.season + 1;
	const m = teamDirs(); let A = null, pick = null, ovr = 0;
	for (const a of ais.slice(0, -1)) {
		for (const t of G.teams) if (m[t.tid]) m[t.tid].d = t.tid === a.tid ? "win" : t.tid === B.tid ? "build" : "mid";
		const k = G.picks.find((x) => x.t === a.tid && x.r === 1 && x.y === G.season); if (!k) continue;
		for (let o = 74; o <= 94 && !ovr; o++) { target.ovr = o; const tvB = assetFor(target, B.tid), tvA = assetFor(target, a.tid); if (tvB >= 3 && pickFor(k, B.tid) >= tvB * .9 && pickFor(k, a.tid) <= tvA * 1.2 && pickFor(k, B.tid) <= tvB * 1.4) ovr = o; }
		if (ovr) { A = a; pick = k; break; }
	}
	if (!A) return { ovr: 0 };
	target.ovr = ovr; const fas = G.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr);
	while (size(A.tid) < 15) { const p = fas.shift(); p.tid = A.tid; p.sal = 1; p.exp = G.season; delete p.ask; delete p.askY; }
	while (size(A.tid) > 15) G.players.filter((p) => p.tid === A.tid).sort((a, b) => a.ovr - b.ovr)[0].tid = -1;
	const seen = [], off = H.on("trade", (e) => { if (!e.user) seen.push([size(e.a), size(e.b)]); });
	const n0 = [size(A.tid), size(B.tid)], r1 = !!aiTradeOnce(), still = target.tid === B.tid, n1 = [size(A.tid), size(B.tid)], seen1 = seen.slice();
	G.players.filter((p) => p.tid === A.tid).sort((a, b) => a.ovr - b.ovr)[0].tid = -1;
	const n2 = [size(A.tid), size(B.tid)], r2 = !!aiTradeOnce(), moved = target.tid === A.tid, n3 = [size(A.tid), size(B.tid)];
	off(); if (cap0 == null) delete G.set.cap; else G.set.cap = cap0; TDIR.key = "";
	return { ovr, pick: !!pick, n0, r1, still, n1, seen1, n2, r2, moved, n3, seen };
});
console.log("AI trades:", JSON.stringify(ai));
check(ai.ovr && ai.pick, "the rig: the buyer's first alone buys the veteran", JSON.stringify(ai));
check(!ai.r1 && ai.still && ai.n1[0] === 15 && ai.seen1.length === 0, "an AI-to-AI deal that would put the buyer at 16 is refused", JSON.stringify([ai.n0, ai.r1, ai.n1, ai.seen1]));
check(ai.r2 && ai.moved && ai.n3[0] === 15 && ai.seen.length === 1 && ai.seen[0][0] === 15, "with room on the roster the same deal goes through", JSON.stringify([ai.n2, ai.r2, ai.n3, ai.seen]));

// ---------- re-sign phase: players whose contracts are up are left out of the roster count, as of the payroll ----------
const rs = await ev(() => {
	const H = window.HG, out = [];
	for (const [y, ab] of [[2016, "LAL"], [2005, "DET"]]) {
		H.UI.season = y; H.newGame(y, H.DATA["s" + y].teams.findIndex((t) => t[0] === ab)); const G = H.G; H.playDays(999); H.playPlayoffs("all");
		G.players.filter((p) => p.tid === G.userTid && p.exp > G.season).sort((a, b) => b.ovr - a.ovr).slice(1, 3).forEach((p) => { p.exp = G.season; });
		H.simDraft(false); H.UI.sheet = null; if (G.phase !== "resign") { out.push({ y, phase: G.phase }); continue; }
		const all = G.players.filter((p) => p.tid === G.userTid), up = all.filter((p) => expiring(p)), keep = all.filter((p) => !expiring(p)).sort((a, b) => a.ovr - b.ovr);
		const underNext = all.filter((p) => (p.exp || 0) >= H.capYear() || (p.ext && p.ext.exp >= H.capYear())).length;
		const whys = {}; for (const t of G.teams) { if (t.tid === G.userTid) continue; const theirs = G.players.filter((p) => p.tid === t.tid).sort((a, b) => a.ovr - b.ovr)[0]; const c = tradeCheck({ tid: t.tid, A: [keep[0].id], B: [theirs.id] }); whys[c.why] = (whys[c.why] || 0) + 1; }
		// Enough of theirs for one 2nd-round pick to take you past 15 counted players: still refused.
		const t = G.teams.find((x) => x.tid !== G.userTid), need = 16 - keep.length, theirs = G.players.filter((p) => p.tid === t.tid).sort((a, b) => a.ovr - b.ovr).slice(0, need).map((p) => p.id), k = tradablePicks(G.userTid).find((x) => x.r === 2);
		const big = tradeCheck({ tid: t.tid, A: [], B: theirs, PA: [pkKey(k)] });
		H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.tradeTid = t.tid; H.UI.tradeA = [keep[0].id]; H.UI.tradeB = [G.players.filter((p) => p.tid === t.tid).sort((a, b) => a.ovr - b.ovr)[0].id]; H.UI.tradePA = []; H.UI.tradePB = []; H.render();
		const v = (document.querySelector(".of-verdict") || {}).innerText || "", s0 = tradeCheck().sides[0];
		out.push({ y, ab, all: all.length, up: up.length, keep: keep.length, underNext, now: s0.now, sUp: s0.up, n: s0.n, whys, big: [big.why, big.msg, need], v });
		H.UI.tradeA = []; H.UI.tradeB = [];
	}
	return out;
});
for (const r of rs) {
	console.log("re-sign:", JSON.stringify({ ...r, v: (r.v || "").replace(/\n+/g, " | ") }));
	check(r.up >= 2, `${r.y}: the re-sign phase with contracts up`, JSON.stringify([r.phase, r.all, r.up]));
	check(r.now === r.keep && r.now === r.underNext && r.sUp === r.up, `${r.y}: the trade roster counts the players under contract next season, as the payroll does`, JSON.stringify([r.now, r.keep, r.underNext, r.sUp, r.up]));
	check(r.whys && r.whys.roster == null && r.whys.contract == null, `${r.y}: every one-for-one is judged on value`, JSON.stringify(r.whys));
	check(r.big && r.big[0] === "roster" && r.big[1] === "You would have 16 players. The limit is 15.", `${r.y}: a deal that takes you past 15 under contract is refused`, JSON.stringify(r.big));
	check(r.v && r.v.includes(`Roster after: ${r.keep} of 15, not counting ${r.up} whose contracts are up.`), `${r.y}: the summary says who is not counted`, (r.v || "").replace(/\n+/g, " | "));
}

// ---------- a trade in the middle of a fantasy draft ----------
// Rosters fill one pick at a time and the draft fills them up at the end. A trade after three rounds used to fill every
// computer roster to 13 with made-up players on the spot (fillRosters after the trade). Now nothing but the trade moves,
// and the draft ends with every roster at 13 to 15.
const fan = await ev(() => {
	const H = window.HG; H.newGame(2016, 0, { fantasy: true }); const G = H.G, d = G.draft, size = (t) => G.players.filter((p) => p.tid === t).length;
	let g = 0; while (d.i < 3 * G.teams.length && g++ < 300) { if (d.order[d.i] === G.userTid) H.act("autopick", {}); else H.act("draftnext", {}); }
	const o = G.teams.find((t) => t.tid !== G.userTid), n0 = G.players.length, before = G.teams.map((t) => size(t.tid));
	// Your best player for their least valued one: a deal they take.
	const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => asset(b) - asset(a))[0], theirs = G.players.filter((p) => p.tid === o.tid).sort((a, b) => asset(a) - asset(b))[0];
	H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.tradeTid = o.tid; H.UI.tradeA = [mine.id]; H.UI.tradeB = [theirs.id]; H.UI.tradePA = []; H.UI.tradePB = []; H.render();
	const ok = tradeCheck().ok; H.act("trade", {});
	const after = G.teams.map((t) => size(t.tid)), moved = mine.tid === o.tid && theirs.tid === G.userTid, added = G.players.length - n0;
	g = 0; while (G.phase === "draft" && g++ < 600) { if (d.order[d.i] === G.userTid) H.act("autopick", {}); else H.act("draftnext", {}); }
	H.UI.sheet = null;
	return { ok, moved, added, before: before.join(","), after: after.join(","), phase: G.phase, end: G.teams.map((t) => size(t.tid)).join(",") };
});
console.log("fantasy draft:", JSON.stringify(fan));
check(fan.ok && fan.moved && fan.added === 0 && fan.after === fan.before, "a trade during a fantasy draft moves only the two players: no team is filled with made-up players", JSON.stringify(fan));
check(fan.phase === "regular" && fan.end.split(",").every((n) => +n >= 13 && +n <= 15), "the fantasy draft still ends with every roster at 13 to 15", fan.end);

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
