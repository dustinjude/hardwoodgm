// Front office, trade screen (F2, H11): the value meter and its percentage, the salary summary for both teams (payroll
// after against the cap and tax line, roster after), the most salary a side may take back when the cap stops a deal,
// what "What would it take?" added, tradeCheck(deal) judging a deal off screen, and the bar that keeps the verdict and
// the Make this trade button in view above the tabs while the lists scroll (390x844).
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
await ev(() => { const H = window.HG; H.UI.season = 2016; H.newGame(2016, H.DATA.s2016.teams.findIndex((t) => t[0] === "GSW")); H.playDays(20); H.UI.toast = ""; });

// ---------- a deal the cap stops: the limit in dollars ----------
const cap = await ev(() => {
	const H = window.HG, G = H.G, UI = H.UI, o = G.teams.find((t) => t.ab === "NYK"); UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null; UI.tradeTid = o.tid;
	const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => a.sal - b.sal), theirs = G.players.filter((p) => p.tid === o.tid).sort((a, b) => b.sal - a.sal);
	UI.tradeA = [mine[0].id]; UI.tradeB = [theirs[1].id]; UI.tradePA = []; UI.tradePB = []; H.render();
	const c = tradeCheck(), pay = G.players.filter((p) => p.tid === G.userTid).reduce((s, p) => s + p.sal, 0), out = mine[0].sal, inn = theirs[1].sal, capv = H.opt("cap");
	const lim = Math.max(out * 1.25 + .1, capv - pay + out);
	return { why: c.why, me: c.rule && c.rule.me, lim: c.rule && c.rule.lim, want: lim, text: document.querySelector(".of-verdict") ? document.querySelector(".of-verdict").innerText : "", money: money(Math.floor(lim * 10 + 1e-6) / 10), after: c.sides[0].after, wantAfter: pay - out + inn };
});
check(cap.why === "cap" && cap.me, "a deal over the cap is stopped by the cap rule", JSON.stringify(cap).slice(0, 200));
check(Math.abs(cap.lim - cap.want) < 1e-6 && cap.text.includes(`you can take back up to ${cap.money}`), "the screen says the most salary you may take back", cap.text.slice(0, 400));
check(Math.abs(cap.after - cap.wantAfter) < 1e-6, "payroll after = payroll - sent + received");

// ---------- a deal judged on value: meter, percentage, both summaries ----------
const val = await ev(() => {
	const H = window.HG, G = H.G, UI = H.UI, o = G.teams.find((t) => t.ab === "NYK");
	const mine = G.players.filter((p) => p.tid === G.userTid).sort((a, b) => b.ovr - a.ovr), theirs = G.players.filter((p) => p.tid === o.tid).sort((a, b) => a.ovr - b.ovr);
	let found = null;
	for (const a of mine.slice(2)) { for (const b of theirs) { UI.tradeA = [a.id]; UI.tradeB = [b.id]; const c = tradeCheck(); if (c.why === "value" && !c.ok) { found = found || { a: a.id, b: b.id }; } } }
	UI.tradeA = [found.a]; UI.tradeB = [found.b]; H.render();
	const c = tradeCheck(), v = document.querySelector(".of-verdict").innerText, m = document.querySelector(".of-meter");
	const pct = Math.round(c.get / c.need * 100), cls = m ? m.className : "";
	return { c: { ok: c.ok, msg: c.msg, why: c.why }, pct, v, cls, sides: c.sides.map((x) => [money(x.out), money(x.in), money(x.after), x.n]), name: o.name };
});
check(val.c.why === "value" && /They want more for that\.|They are not interested\./.test(val.c.msg), "value verdict keeps its words", val.c.msg);
check(val.v.includes(`at ${val.pct}% of what they need`) || (val.pct > 200 && val.v.includes("more than twice")), "the meter's percentage is get / need", val.v.split("\n")[0]);
check(/of-meter (near|no)/.test(val.cls), "meter colour follows the verdict (amber or red)", val.cls);
check(val.v.includes(`You send ${val.sides[0][0]} and get ${val.sides[0][1]}. Your payroll after: ${val.sides[0][2]}`) && val.v.includes(`Roster after: ${val.sides[0][3]} of 15`), "your summary line", val.v);
check(val.v.includes(`The ${val.name} send ${val.sides[1][0]} and get ${val.sides[1][1]}. Their payroll after: ${val.sides[1][2]}`), "their summary line");
check(/(under|over) the cap/.test(val.v), "payroll is placed against the cap");

// ---------- tradeCheck(deal) judges a deal without touching the screen ----------
const off = await ev(() => {
	const H = window.HG, G = H.G, UI = H.UI, before = JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]);
	const o = G.teams.find((t) => t.ab === "LAL"), a = G.players.filter((p) => p.tid === G.userTid).sort((x, y) => y.ovr - x.ovr)[0], b = G.players.filter((p) => p.tid === o.tid).sort((x, y) => x.ovr - y.ovr)[0];
	const c = tradeCheck({ tid: o.tid, A: [a.id], B: [b.id], PA: [], PB: [] }), wrong = tradeCheck({ tid: o.tid, A: [b.id], B: [a.id] });
	return { same: before === JSON.stringify([UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB]), ok: c.ok, side: c.sides[1].tid === o.tid, wrong: wrong.why };
});
check(off.same && off.side, "tradeCheck(deal) leaves the screen's deal alone", JSON.stringify(off));
check(off.ok, "giving your best player for their worst is accepted");
check(off.wrong === "empty", "players a side does not own are left out of a deal", off.wrong);

// ---------- What would it take? says what it added ----------
const ww = await ev(() => {
	const H = window.HG, G = H.G, UI = H.UI, o = G.teams.find((t) => t.ab === "NYK"), want = G.players.filter((p) => p.tid === o.tid).sort((a, b) => a.ovr - b.ovr)[4];
	UI.tradeTid = o.tid; UI.tradeA = []; UI.tradePA = []; UI.tradeB = [want.id]; UI.tradePB = []; H.whatWould(); H.render();
	const ok = tradeCheck().ok, v = (document.querySelector(".of-verdict") || {}).innerText || "", names = UI.tradeA.map((id) => G.players.find((p) => p.id === id).n);
	return { ok, v, names, picks: UI.tradePA.length };
});
check(ww.ok && ww.v.includes('"What would it take?" added') && ww.names.every((n) => ww.v.includes(n)), "What would it take? lists what it added", ww.v.slice(-300));
await ev(() => { const H = window.HG, G = H.G, UI = H.UI, x = G.players.filter((p) => p.tid === UI.tradeTid && !UI.tradeB.includes(p.id))[0]; UI.tradeB.push(x.id); H.render(); });
check(!(await ev(() => document.querySelector(".of-verdict").innerText.includes("What would it take?"))), "the note goes once the deal changes");

// ---------- H11: the bar stays above the tabs while the lists scroll ----------
await ev(() => { const H = window.HG, G = H.G, UI = H.UI, o = G.teams.find((t) => t.ab === "NYK"); UI.tradeTid = o.tid; UI.tradeA = []; UI.tradeB = []; UI.tradePA = []; UI.tradePB = []; UI.toast = ""; H.render(); window.scrollTo(0, 0); });
check(!(await ev(() => !!document.querySelector("#of-bar"))), "no bar while nothing is picked");
await shot("trade-empty");
// Tick one of theirs far down the page by tapping it.
const far = await ev(() => { const H = window.HG, G = H.G, UI = H.UI, p = G.players.filter((x) => x.tid === UI.tradeTid).sort((a, b) => a.ovr - b.ovr)[2], el = document.querySelector(`#tB${p.id}`); el.scrollIntoView({ block: "center" }); return { id: p.id, n: p.n, y: window.scrollY }; });
await sleep(80); await page.tap(`#tB${far.id}`); await sleep(150);
const b1 = await ev(() => { const b = document.querySelector("#of-bar"), t = document.querySelector(".tabs"); if (!b) return null; const r = b.getBoundingClientRect(), tr = t.getBoundingClientRect(); return { bottom: r.bottom, top: r.top, tabsTop: tr.top, text: b.innerText, y: window.scrollY, btn: !!b.querySelector('[data-a="trade"]') }; });
check(b1 && Math.abs(b1.bottom - b1.tabsTop) <= 1, "bar sits right on top of the tabs", JSON.stringify(b1 && { bottom: b1.bottom, tabsTop: b1.tabsTop }));
check(b1 && b1.text.includes(far.n) && b1.btn, "bar shows what you get and has Make this trade", b1 && b1.text);
check(b1 && Math.abs(b1.y - far.y) < 40, "the tap kept the scroll position", b1 && `${far.y} -> ${b1.y}`);
check(b1 && b1.top > 844 / 2, "bar is low on the screen", b1 && String(b1.top));
await shot("trade-bar-scrolled");
// Now one of yours that makes the deal acceptable, then trade from the bar.
const good = await ev(() => { const H = window.HG, G = H.G, UI = H.UI; for (const p of G.players.filter((x) => x.tid === G.userTid).sort((a, b) => a.ovr - b.ovr)) { UI.tradeA = [p.id]; if (tradeCheck().ok) { H.render(); return p.n; } } UI.tradeA = []; return null; });
check(!!good, "found something of yours they would take", good || "");
const b2 = await ev(() => { const b = document.querySelector("#of-bar"); return { text: b.innerText, dis: b.querySelector('[data-a="trade"]').disabled, meter: (b.querySelector(".of-meter") || {}).className }; });
check(b2.text.includes("They would accept") && !b2.dis && /ok/.test(b2.meter || ""), "bar turns green with the button on", JSON.stringify(b2));
await shot("trade-bar-ok");
await page.tap("#of-bar [data-a='trade']"); await sleep(200);
const done = await ev(() => ({ news: window.HG.G.news[0].t, a: window.HG.UI.tradeA.length, bar: !!document.querySelector("#of-bar") }));
check(/^Trade: you send/.test(done.news) && done.a === 0 && !done.bar, "Make this trade in the bar makes the trade", done.news);
// The end of the section: the bar settles after the last row instead of covering it.
await ev(() => { const H = window.HG, G = H.G, UI = H.UI; UI.tradeA = [G.players.filter((p) => p.tid === G.userTid)[0].id]; H.render(); window.scrollTo(0, 1e6); });
await sleep(80);
const end = await ev(() => { const b = document.querySelector("#of-bar").getBoundingClientRect(), rows = [...document.querySelectorAll('main section .list')].pop().getBoundingClientRect(); return { barTop: b.top, lastBottom: rows.bottom }; });
check(end.barTop >= end.lastBottom - 1, "at the end the bar sits below the last row", JSON.stringify(end));
await shot("trade-bar-end");

console.log(fails.length ? `${fails.length} failed: ${fails.join("; ")}` : "all checks passed");
if (fails.length) errors.push(...fails.map((f) => "CHECK " + f));
console.log("ERRORS", JSON.stringify(errors.slice(0, 8)));
await browser.close();
process.exit(fails.length ? 1 : 0);
