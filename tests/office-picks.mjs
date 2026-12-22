// Front office, draft picks (R9, F6): first-round picks are priced from where they will probably land (the original
// team's place, pulled toward an average pick the further away the draft is) with no jump when the season starts;
// pick labels say where a pick will likely land; during the draft, picks not yet made can be traded, are valued by
// their exact slot, and the draft order follows the trade (the board shows "via"). Prints the measured values.
import { GAME, launch, phonePage, watchErrors, sleep, settle } from "./lib.mjs";

const SHOTS = process.env.SHOTS || "";
const browser = await launch();
const page = await phonePage(browser);
const errors = [], fails = [];
watchErrors(page, errors);
const check = (ok, what, extra = "") => { console.log(`${ok ? "ok  " : "FAIL"} ${what}${extra ? ": " + extra : ""}`); if (!ok) fails.push(what); };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

await page.goto(GAME, { waitUntil: "networkidle2" }); await sleep(500);
// Values of every team's first-round picks for one draft year, worst team first: [ab, value].
await ev(() => {
	window.__pv = (y) => { const G = window.HG.G, P = pickOrders(), ord = (y - G.season <= (off() ? 1 : 0)) ? P.now : P.later; return ord.map((tid) => { const k = G.picks.find((x) => x.y === y && x.r === 1 && x.o === tid); return k ? [G.teams[tid].ab, +pickVal(k).toFixed(1)] : null; }).filter(Boolean); };
	window.__ends = (y) => { const v = window.__pv(y); return { worst: v[0], best: v[v.length - 1], mid: v[Math.floor(v.length / 2)] }; };
	const H = window.HG; H.UI.season = 2024; H.newGame(2024, H.DATA.s2024.teams.findIndex((t) => t[0] === "BOS")); H.UI.toast = "";
});

// ---------- R9: in the season ----------
const day0 = await ev(() => { const S = window.HG.G.season; return { now: window.__ends(S), next: window.__ends(S + 1), later: window.__ends(S + 2) }; });
console.log("opening day", JSON.stringify(day0));
check(day0.now.worst[1] > 25 && day0.now.best[1] < day0.now.worst[1] / 2.5, "this season's picks: a weak team's is worth far more than a strong team's", JSON.stringify(day0.now));
check(day0.next.worst[1] > day0.next.best[1] + 5 && day0.next.worst[1] < day0.now.worst[1], "next season's picks are priced by team, pulled toward the middle", JSON.stringify(day0.next));
check(day0.later.worst[1] - day0.later.best[1] < day0.next.worst[1] - day0.next.best[1], "picks two drafts away are pulled further toward the middle", JSON.stringify(day0.later));
const label = await ev(() => { const G = window.HG.G, P = pickOrders(), k = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === P.now[0]), k2 = G.picks.find((x) => x.y === G.season + 2 && x.r === 1 && x.o === P.later[P.later.length - 1]); return [pkProj(k), pkProj(k2)]; });
check(label[0] === "likely a top-5 pick" && /strong team/.test(label[1]), "pick labels say where a pick will likely land", JSON.stringify(label));
const late = await ev(() => { const H = window.HG; H.playDays(35); H.UI.toast = ""; return window.__ends(H.G.season); });
console.log("day 35", JSON.stringify(late));
check(late.worst[1] > day0.now.worst[1] && late.best[1] < day0.now.best[1], "late in the season, this season's picks spread out (less doubt)", JSON.stringify(late));
await ev(() => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "trade"; H.UI.sheet = null; H.render(); });
const lines = await ev(() => [...document.querySelectorAll('input[data-a="tpick"]')].slice(0, 3).map((i) => i.closest("label").innerText.replace(/\s+/g, " ")));
check(lines.some((l) => /likely|too early|could be high/.test(l)), "the trade screen shows where picks will likely land", JSON.stringify(lines));

// ---------- R9: summer price = opening-day price ----------
const summer = await ev(() => { const H = window.HG; H.playDays(999); H.playPlayoffs("all"); H.simDraft(false); if (H.G.phase === "resign") H.finishResign(); H.UI.toast = ""; const S = H.G.season, v = window.__pv(S + 1), m = {}; v.forEach(([ab, x]) => { m[ab] = x; }); return { S, phase: H.G.phase, ends: window.__ends(S + 1), m, two: window.__ends(S + 2) }; });
console.log("free agency", summer.S, JSON.stringify(summer.ends), "two out", JSON.stringify(summer.two));
check(summer.ends.worst[1] > 25 && summer.ends.best[1] < summer.ends.worst[1] / 2.5, "in the summer, next season's picks are priced by team (no flat 10)", JSON.stringify(summer.ends));
// Same rosters, the day the season starts: the price must not jump. (Development and free agency change rosters, so
// compare the formula on unchanged rosters: price the picks as if it were opening day.)
const open = await ev(() => { const G = window.HG.G, ph = G.phase, S = G.season, day = G.day; const m0 = {}; window.__pv(S + 1).forEach(([ab, x]) => { m0[ab] = x; }); G.phase = "regular"; G.season = S + 1; G.day = 0; PV.key = ""; const m1 = {}; window.__pv(S + 1).forEach(([ab, x]) => { m1[ab] = x; }); G.phase = ph; G.season = S; G.day = day; PV.key = ""; let worst = 0; for (const k in m0) worst = Math.max(worst, Math.abs(m1[k] / m0[k] - 1)); return { worst, a: m0, b: m1 }; });
check(open.worst < .02, "a pick costs the same the day before and the day the season starts", `largest change ${(open.worst * 100).toFixed(1)}%`);

// ---------- F6: draft-day trades ----------
await ev(() => { const H = window.HG, g = H.G; let mine = g.players.filter((p) => p.tid === g.userTid).sort((a, b) => a.ovr - b.ovr); while (mine.length > 15) mine.shift().tid = -1; const fas = g.players.filter((p) => p.tid === -1).sort((a, b) => b.ovr - a.ovr); while (mine.length < 13) { const p = fas.shift(); p.tid = g.userTid; p.sal = 1; p.exp = g.season + 1; delete p.ask; mine.push(p); } H.startSeason(); H.playDays(999); H.playPlayoffs("all"); H.UI.toast = ""; });
const st = await ev(() => { const G = window.HG.G; return { phase: G.phase, orig: Array.isArray(G.draft && G.draft.orig), n: G.draft && G.draft.n, i: G.draft && G.draft.i }; });
check(st.phase === "draft" && st.orig, "the draft is on", JSON.stringify(st));
const exact = await ev(() => { const G = window.HG.G, d = G.draft, k3 = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === d.orig[2]), k14 = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === d.orig[13]); return { v3: pickVal(k3), v14: pickVal(k14), l3: pkLabel(k3), p3: pkProj(k3), open: pickOpen(k3) }; });
console.log("draft day", JSON.stringify(exact));
check(exact.v3 > 3 * exact.v14 && exact.open, "during the draft No. 3 is worth far more than No. 14", `${exact.v3.toFixed(1)} vs ${exact.v14.toFixed(1)}`);
check(/No\. 3/.test(exact.l3) && exact.p3 === "2 picks away", "this draft's picks are labelled by slot", exact.l3 + " / " + exact.p3);
// Trade the user's first pick of this draft (with his worst player) for some team's worst player.
const away = await ev(() => {
	const H = window.HG, G = H.G, UI = H.UI, d = G.draft, i = d.order.findIndex((t, j) => t === G.userTid && j >= d.i && j < d.n);
	const k = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === d.orig[i]), low = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.ovr - b.ovr)[0];
	let other = null, theirs = null, c = null; for (const t of G.teams) { if (t.tid === G.userTid) continue; theirs = G.players.filter((p) => p.tid === t.tid).sort((a, b) => asset(a) - asset(b))[0]; UI.tradeTid = t.tid; UI.tradeA = [low.id]; UI.tradePA = [pkKey(k)]; UI.tradeB = [theirs.id]; UI.tradePB = []; c = tradeCheck(); other = t; if (c.ok) break; }
	doTrade(c.ok ? false : true);
	const news = G.news[0].t;
	// Let the computer teams pick until that slot is on the board ("Coming up" shows the next 12).
	while (G.phase === "draft" && d.i < i - 8) { if (d.order[d.i] === G.userTid) H.act("autopick", {}); else H.act("draftnext", {}); }
	UI.tab = "moves"; UI.moves = "draft"; UI.dBoard = "next"; UI.sheet = null; H.render();
	return { i, ok: c.ok, msg: c.msg, now: d.order[i], other: other.tid, ab: other.ab, news, via: [...document.querySelectorAll(".list > div")].some((r) => r.innerText.includes("#" + (i + 1)) && /via/.test(r.innerText)) };
});
check(away.ok, "a team takes your pick for a bench player", away.msg);
check(away.now === away.other && /No\. \d+/.test(away.news), "the draft order follows the pick, and the news names its slot", away.news);
check(away.via, "the draft board shows the pick 'via' your team");
// Trade up: the first pick coming up (another team's) that something of yours can buy.
const up = await ev(() => {
	const H = window.HG, G = H.G, UI = H.UI, d = G.draft; UI.toast = "";
	for (let i = d.i; i < d.n; i++) {
		const k = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === d.orig[i]); if (!k || k.t === G.userTid) continue;
		UI.tradeTid = k.t; UI.tradeA = []; UI.tradePA = []; UI.tradeB = []; UI.tradePB = [pkKey(k)]; H.whatWould(); if (!tradeCheck().ok) continue;
		doTrade(); return { ok: true, mine: d.order[i] === G.userTid, owner: k.t === G.userTid, i };
	}
	return { ok: false };
});
check(up.ok && up.mine && up.owner, "trading up: a pick coming up becomes yours", JSON.stringify(up));
// Picks already made cannot be traded.
const used = await ev(() => { const H = window.HG, G = H.G, d = G.draft; if (d.order[d.i] === G.userTid) H.act("autopick", {}); while (G.phase === "draft" && G.draft.i < 5) { if (G.draft.order[G.draft.i] === G.userTid) H.act("autopick", {}); else { window.HG.act("draftnext", {}); } } const k = G.picks.find((x) => x.y === G.season && x.r === 1 && x.o === G.draft.orig[0]); return { open: pickOpen(k), proj: pkProj(k), list: tradablePicks(k.t).includes(k) }; });
check(!used.open && !used.list && used.proj === "already made", "picks already made drop out of the trade lists", JSON.stringify(used));
// The box on the Draft screen.
// (a sheet shown once, such as Season in review, can open on a render with no sheet: close it, as the player would)
await ev(() => { const H = window.HG; H.UI.tab = "moves"; H.UI.moves = "draft"; H.UI.sheet = null; H.UI.ofDD = false; H.render(); if (H.UI.sheet) { H.UI.sheet = null; H.render(); } window.scrollTo(0, 0); });
check(await ev(() => !!document.querySelector(".of-dd [data-a='of_dd']")), "the Draft screen offers draft-day trades");
// Its only way in is a big button, not a text link (verifier finding office-7: it was 74 x 18).
const ddBtn = await ev(() => { const b = document.querySelector(".of-dd [data-a='of_dd']"), r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: b.innerText.trim() }; });
check(ddBtn.h >= 44 && ddBtn.w >= 300 && ddBtn.t === "Trade a pick", "Trade a pick is a full-width button at least 44 px tall", JSON.stringify(ddBtn));
// (the story and advisor boxes on this screen read what they kept and draw it again a moment later: tap after that)
await settle(page); await page.tap(".of-dd [data-a='of_dd']"); await sleep(120); await settle(page);
const box = await ev(() => [...document.querySelectorAll(".of-dd .list > div")].map((r) => r.innerText.replace(/\s+/g, " ")));
console.log("draft box", JSON.stringify(box.slice(0, 4)));
check(box.length > 0 && box.some((r) => /Ask about it/.test(r)), "the box lists picks coming up", String(box.length));
await shot("draft-day-box");
const mineBtn = await ev(() => { const b = document.querySelector(".of-dd [data-a='of_trpick'].go"); return b ? b.dataset.k : null; });
if (mineBtn) {
	await ev((k) => document.querySelector(`.of-dd [data-a='of_trpick'][data-k='${k}']`).scrollIntoView({ block: "center" }), mineBtn); await sleep(100); // (Stage 33a: Trade a pick is under the prospects; scroll its row clear of the bottom bar, as a thumb would)
	await page.tap(`.of-dd [data-a='of_trpick'][data-k='${mineBtn}']`); await sleep(150);
	const tr = await ev((k) => ({ tab: window.HG.UI.moves, pa: window.HG.UI.tradePA.slice(), checked: !!document.querySelector(`input[data-a="tpick"][data-k="${k}"]:checked`) }), mineBtn);
	check(tr.tab === "trade" && tr.pa[0] === mineBtn && tr.checked, "Trade this pick opens the trade screen with it ticked", JSON.stringify(tr));
	await shot("draft-day-trade");
} else console.log("(no pick of yours left in round 1: the Trade this pick button was not tapped)");
await ev(() => { const H = window.HG; H.simDraft(false); });
const after = await ev(() => { const G = window.HG.G; return { phase: G.phase, left: G.picks.filter((k) => k.y === G.season).length }; });
check(after.phase !== "draft" && after.left === 0, "the draft finishes and this year's picks are gone", JSON.stringify(after));

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
