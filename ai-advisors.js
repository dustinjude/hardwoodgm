// Claude advisor features (builder 6). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS.
"use strict";
/* Claude advisor features: Claude suggests or explains, the game checks and decides.
   Every feature here runs only on a tap, sends only its own league facts through /api/claude (AIF[kind] builds them),
   and shows nothing that changes the league until the game has checked it with its own rules and the player taps.
   Replies live in memory (AI, from app.js). Nothing here changes the save's shape.
   Private names start with AD_ so they never clash with app.js or another feature file. Sections:
     shared helpers
     C10 compare        "Which one helps us more?" under the side-by-side table on a player page
     C11 progress       "Explain this for my team" on the development report, and "Why did he change?" on a player page
     C4  tradefind      "Find me a trade" at the top of Moves > Trade
   NOTES-pending/advisors.md has the details: facts, checks, slots, tests. */

/* ---------- shared helpers ---------- */
const AD_me = () => G.userTid;
// Signed numbers for facts sent to Claude: a plain hyphen, which the function's text cleaner keeps.
const AD_sgn = (d) => (d > 0 ? "+" : d < 0 ? "-" : "") + Math.abs(d);
// The game's own lines use the minus sign (−), which the cleaner drops: send a hyphen instead.
const AD_asc = (s) => String(s == null ? "" : s).replace(/\u2212/g, "-");
const AD_st = (p) => (off() && p.ls ? p.ls : p.s);
const AD_r1 = (x) => Math.round(x * 10) / 10;
const AD_cut = (s, n) => { const t = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t; };
const AD_strs = (a, n, len) => (Array.isArray(a) ? a.filter((x) => typeof x === "string" && x.trim()).slice(0, n).map((x) => AD_cut(x, len)) : []);
const AD_note = (t) => `<p class="note">${t}</p>`;
// A finished structured reply the game could not use: say so and offer a fresh try (a new call).
const AD_unusable = (key, what) => `${AD_note(esc(what || "That answer didn't fit the question, so the game left it out."))}<button class="btn alt" data-a="adretry" data-k="${esc(key)}">Ask again</button>`;
ACTS.adretry = (d) => { delete AI[d.k]; aiFetch(d.k); };
// Where a player is, in words.
function AD_where(p) {
	if (p.tid === AD_me()) return "on your team";
	if (p.tid === -1) return p.ask != null ? `a free agent asking ${money(userAsk(p))} a year from you` : "a free agent";
	if (p.tid === -2) return "a draft prospect";
	return p.tid >= 0 ? `on the ${tFull(team(p.tid))}` : "out of the league";
}
// The usual size of next year's change for a player, from the age table in develop() (keep the two in step).
// a is his age in the season being played (develop() uses that age); below: still under his potential.
function AD_range(a, below) {
	return a <= 21 ? (below ? [2, 9] : [0, 4]) : a <= 24 ? (below ? [0, 7] : [-2, 3]) : a <= 27 ? (below ? [-2, 5] : [-3, 2]) : a <= 30 ? [-4, 2] : a <= 33 ? [-6, 1] : a <= 36 ? [-8, -1] : [-10, -3];
}
const AD_events = (a) => (a <= 25 ? "9% chance of a breakout year (4 to 10 more), 6% of a setback year (3 to 7 less)" : a <= 30 ? "5% chance of a late bloom (3 to 6 more), 5% of a rough year (3 to 7 less)" : "9% chance of a sudden decline (4 to 8 less)");
function AD_devText(p) {
	if (p.tid === -2 || p.fresh === G.season) return "he starts developing a year after he enters the league";
	const a = age(p), [lo, hi] = AD_range(a, p.ovr < p.pot);
	return `at ${a}, overall usually moves ${AD_sgn(lo)} to ${AD_sgn(hi)} next year; ${AD_events(a)}; then the league rebalance`;
}
// The advanced line the player page shows, when he has played enough.
function AD_adv(p) {
	const st = AD_st(p); if (!st || !(st[0] >= 5 && st[1] >= 8 * st[0])) return null;
	const A = advCtx(G.players.map(AD_st)); if (!A.ok) return null;
	return { per: AD_r1(ADV.per(st, A)), ts: AD_r1(ADV.ts(st)), usg: AD_r1(ADV.usg(st, A)), mpg: AD_r1(st[1] / st[0]) };
}
// The user's lineup in order, short.
const AD_lineup = (n) => sortRoster(AD_me()).slice(0, n).map((p) => ({ n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr }));
const AD_teamFacts = () => { const t = team(AD_me()); return { season: seasonName(G.season), when: nowText(), team: tFull(t), w: t.w, l: t.l, rank: confRank(t) }; };

/* ---------- C10 compare: which of two players helps us more ----------
   Under the side-by-side table (slot compare-bottom: o is the player compared with, p the page's player). The table
   shows o first, so "first" is o. Claude answers { pick: first | second | even, headline, reasons[3] }; the game checks
   the pick, shows its own name for it and keeps the table's numbers as they are. Key: compare:o:p:season:phase. */
function AD_cmpP(p) {
	const r = progRow(p), real = realRows(p).slice(-5);
	return {
		...pInfo(p, p.tid === -1 && p.ask != null ? userAsk(p) : null), id: p.id, where: AD_where(p),
		r: RLAB.filter(([, k]) => p.r[k] != null).map(([l, k]) => [l, p.r[k]]),
		style: styleOf(p).map(([l]) => l), adv: AD_adv(p),
		dev: r ? { from: r[1], to: r[2], potFrom: r[3], potTo: r[4], why: r[8] || [], split: AD_asc(progSplit(r)) } : null,
		range: AD_devText(p), inj: p.inj ? { g: p.inj, n: p.injN || "injury" } : null, value: AD_r1(asset(p)),
		real: real.map((x) => ({ s: seasonName(x[0]), tm: x[1], gp: x[3], pts: x[3] ? AD_r1(x[5] / x[3]) : 0, reb: x[3] ? AD_r1(x[6] / x[3]) : 0, ast: x[3] ? AD_r1(x[7] / x[3]) : 0 })),
	};
}
AIF.compare = (key) => {
	const [, a, b] = key.split(":"), o = byId(+a), p = byId(+b); if (!o || !p || o === p) return null;
	const t = team(AD_me()), pay = payroll(t.tid);
	let ident = ""; try { ident = identity(t.tid, dayCtx()); } catch (e) { ident = ""; }
	return { ...AD_teamFacts(), rating: teamRating(t.tid), pay, cap: opt("cap"), room: AD_r1(Math.max(0, opt("cap") - pay)), ident, roster: AD_lineup(13), first: AD_cmpP(o), second: AD_cmpP(p) };
};
const AD_last = (n) => String(n).split(" ").slice(1).join(" ") || String(n);
// Checks Claude's answer and draws it. o and p come from the key, so an answer can't be shown for another pair.
function AD_cmpShow(key, r) {
	const d = r.data || {}, [, a, b] = key.split(":"), o = byId(+a), p = byId(+b);
	if (!o || !p || !["first", "second", "even"].includes(d.pick)) return AD_unusable(key);
	const reasons = AD_strs(d.reasons, 3, 260); if (!reasons.length) return AD_unusable(key);
	const pick = d.pick === "first" ? o : d.pick === "second" ? p : null, other = pick === o ? p : o;
	let head = AD_cut(d.headline, 140);
	// A headline that names only the other player contradicts the pick, and one that only repeats the pick adds nothing:
	// the game's own line stands alone.
	if (pick && head && !head.includes(AD_last(pick.n)) && head.includes(AD_last(other.n))) head = "";
	if (/^(for your team|too close)/i.test(head)) head = "";
	const label = pick ? `For your team: ${pick.n}` : "Too close to call: it depends on what you need most";
	return `<b>${esc(label)}</b>${head && head !== label ? `<p>${esc(head)}</p>` : ""}${reasons.map((x) => `<p>${esc(x)}</p>`).join("")}`;
}
addSlot("compare-bottom", (o, p) => {
	if (!G || !o || !p) return "";
	const key = `compare:${o.id}:${p.id}:${G.season}:${G.phase}`;
	return `<div class="adv">${aiBox(key, { btn: "Which one helps us more?", about: "Sends both players' ratings, stats, contracts and your lineup to Claude, which picks the one who helps your team more and says why. The numbers in the table stay the game's.", wait: "Weighing them up…", by: "Claude's view, from the game's ratings, stats and contracts.", show: (r) => AD_cmpShow(key, r) })}</div>`;
});

/* ---------- C11 progress: explain this year's development report ----------
   The report sheet (slot prog-top) gets "Explain this for my team"; a player page with a report line (slot player-top)
   gets "Why did he change?". Facts are the G.prog rows (reasons from r[8]; p.dvWhy is gone by then), the age table,
   the unusual years and the coaching nudge. Prose, streamed. The team explanation is kept in KEEP (kind adv-prog, key =
   the report's season) so reopening the report during the season does not ask Claude again.
   Keys: progress:<league id>:<report season> and progress:<league id>:<report season>:<player id>. */
const AD_PK = { asked: new Set(), saved: new Set() };
function AD_progRow(r, p) {
	const mine = p.tid === AD_me(), at = mine ? sortRoster(AD_me()).indexOf(p) + 1 : 0, [lo, hi] = AD_range(r[6] - 1, r[1] < r[3]);
	return { n: p.n, pos: p.pos, age: r[6], slot: at || null, ...(p.tid >= 0 ? { sal: p.sal, exp: p.exp } : {}), from: r[1], to: r[2], potFrom: r[3], potTo: r[4], bits: AD_asc(progBits(r)), split: AD_asc(progSplit(r)), why: r[8] || [], usual: `${AD_sgn(lo)} to ${AD_sgn(hi)}` };
}
const AD_coachRule = (lv) => (lv === 3 ? "an average staff: no nudge either way" : lv > 3 ? `each of your players has a ${(lv - 3) * 15}% chance of one extra point a year` : `each of your players has a ${(3 - lv) * 15}% chance of losing one extra point a year`);
const AD_AGES = "by age in the season just played, if still below potential (at it in brackets): 21 and under +2 to +9 (0 to +4); 22 to 24 0 to +7 (-2 to +3); 25 to 27 -2 to +5 (-3 to +2); 28 to 30 -4 to +2; 31 to 33 -6 to +1; 34 to 36 -8 to -1; older -10 to -3";
const AD_EVENTS = "25 and under: 9% breakout year (+4 to +10), 6% setback year (-3 to -7); 26 to 30: 5% late bloomer (+3 to +6), 5% rough year (-3 to -7); over 30: 9% sudden decline (-4 to -8). Players who just entered the league start a year later";
AIF.progress = (key) => {
	const [, id, s, pid] = key.split(":"); if (!G.prog || String(G.prog.s) !== s || String(G.id) !== id) return null;
	const lv = (G.fin && G.fin.lv && G.fin.lv[0]) || 3;
	const base = { season: seasonName(G.prog.s), team: tFull(team(AD_me())), coach: lv, coachRule: AD_coachRule(lv), ages: AD_AGES, events: AD_EVENTS };
	if (pid) { const p = byId(+pid), r = p && progRow(p); return r ? { ...base, one: AD_progRow(r, p) } : null; }
	const sm = progSummary(); if (!sm) return null;
	const lineup = sortRoster(AD_me()), rows = sm.rs.slice().sort((x, y) => lineup.indexOf(x[1]) - lineup.indexOf(y[1])).map(([r, p]) => AD_progRow(r, p));
	const all = G.prog.rows.map((r) => [r, byId(r[0])]).filter(([, p]) => p && p.tid >= 0), d = ([r]) => r[2] - r[1], sh = ([r, p]) => ({ n: p.n, ab: team(p.tid).ab, from: r[1], to: r[2] });
	return { ...base, avgFrom: AD_r1(sm.b), avgTo: AD_r1(sm.n), up: sm.up, down: sm.dn, rows,
		risers: all.filter((x) => d(x) > 0).sort((x, y) => d(y) - d(x)).slice(0, 5).map(sh), drops: all.filter((x) => d(x) < 0).sort((x, y) => d(x) - d(y)).slice(0, 5).map(sh) };
};
// The team explanation from an earlier visit, if there is one, without asking Claude again.
function AD_progSeed(key) {
	if (AI[key] || AD_PK.asked.has(key)) return; AD_PK.asked.add(key);
	const s = key.split(":")[2];
	Promise.resolve(KEEP.get("adv-prog", s)).then((v) => {
		if (!v || v.key !== key || typeof v.text !== "string" || !v.text.trim() || AI[key]) return;
		AI[key] = { st: "done", text: v.text }; AD_PK.saved.add(key);
		if (aiBoxes(key).length) aiPaint(key);
	}).catch((e) => featureFailed("advisors progress keep", e));
}
addSlot("prog-top", () => {
	if (!G || !G.prog || !progSummary()) return "";
	const key = `progress:${G.id}:${G.prog.s}`; AD_progSeed(key);
	return `<div class="adv">${aiBox(key, { btn: "Explain this for my team", about: "Sends your players' changes and the game's reasons to Claude, which explains in plain words who went up or down, why, and what it means for your lineup and contracts.", wait: "Reading the report…", by: "Claude, from the game's development report. Kept for this season.", head: true })}</div>`;
});
addSlot("player-top", (p) => {
	if (!G || !p || !G.prog || !progRow(p)) return "";
	return `<div class="adv adv-small">${aiBox(`progress:${G.id}:${G.prog.s}:${p.id}`, { btn: "Why did he change?", about: "", wait: "Reading the report…", by: "Claude, from the game's development report." })}</div>`;
});
addSlot("ai-actions", (key, r) => {
	if (/^progress:[^:]+:\d+$/.test(key) && r && r.text && !AD_PK.saved.has(key)) {
		AD_PK.saved.add(key); const s = key.split(":")[2];
		Promise.resolve(KEEP.put("adv-prog", s, { key, text: r.text, made: Date.now() })).catch((e) => featureFailed("advisors progress keep", e));
	}
	return "";
});
// A league opened or loaded: forget which kept explanations were looked up, so the right league's are read.
on("load", () => { AD_PK.asked.clear(); AD_PK.saved.clear(); });

/* ---------- C4 tradefind: find me a trade ----------
   A box at the top of Moves > Trade (slot trade-top), hidden while trading is shut. The player picks a goal and a
   position and may mark players to keep. The game builds the offers itself, the way "What would it take?" and "Shop what
   I send" do (cheapest piece that gets it done, their best pieces while they still say yes), always on a copy of the
   trade state that is put back in a finally block, and keeps only deals its own trade check accepts. Claude picks up to
   three of those for the goal and says why ({ picks: [{ deal, why }], note }). Before each card is drawn the game checks
   the deal again (players still on those teams, picks still tradable, nothing kept, tradeCheck) and shows only its own
   verdict, payroll and team rating. "Load this trade" fills the trade screen; the player still taps Make this trade.
   Key: tradefind:<season>:<phase>:<day>:<fa day>:<goal>:<position>:<kept ids>:<left-out ids>:<round>. */
const AD_GOALS = [["upgrade", "Upgrade a starter"], ["young", "Get younger"], ["now", "Win now"], ["cap", "Clear cap room for next summer"], ["expiring", "Move an expiring contract"]];
const AD_POSL = [["", "Any position"], ["G", "Guards"], ["F", "Forwards"], ["C", "Centers"]];
const AD_TF0 = () => ({ open: false, goal: "upgrade", pos: "", keep: new Set(), not: new Set(), round: 0, shown: new Set(), earlier: [], keepOpen: false, msg: "" });
const AD_TF = AD_TF0();
const AD_TFC = {};   // key -> { deals: [{ tid, A, B, PA, PB, after }], at }
on("load", () => { Object.assign(AD_TF, AD_TF0()); for (const k in AD_TFC) delete AD_TFC[k]; });
const AD_fits = (p, pos) => !pos || String(p.pos).includes(pos);
// Runs fn with the trade screen's state set to the deal d, and always puts the player's own state back.
function AD_withTrade(d, fn) {
	const keep = [UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB];
	try { UI.tradeTid = d.tid; UI.tradeA = d.A.slice(); UI.tradeB = d.B.slice(); UI.tradePA = d.PA.slice(); UI.tradePB = d.PB.slice(); return fn(); }
	finally { [UI.tradeTid, UI.tradeA, UI.tradeB, UI.tradePA, UI.tradePB] = keep; }
}
const AD_ok = (d) => !!AD_withTrade(d, tradeCheck).ok;
const AD_sig = (d) => [d.tid, d.A.slice().sort().join("."), d.B.slice().sort().join("."), d.PA.slice().sort().join("."), d.PB.slice().sort().join(".")].join("|");
// Players whose contracts have run out (re-signing) are not traded.
const AD_live = (p) => !!p && (p.exp || 0) >= capYear();
// What is wrong with a deal now, before the trade rules are even asked ("" when nothing).
function AD_dealProblem(d) {
	const me = AD_me();
	if (d.A.some((id) => { const p = byId(id); return !p || p.tid !== me; })) return "one of your players in it has moved";
	if (d.B.some((id) => { const p = byId(id); return !p || p.tid !== d.tid; })) return `a player in it is no longer with the ${team(d.tid).name}`;
	const mk = tradablePicks(me).map(pkKey), tk = tradablePicks(d.tid).map(pkKey);
	if (d.PA.some((k) => !mk.includes(k)) || d.PB.some((k) => !tk.includes(k))) return "a draft pick in it can't be traded now";
	if (d.A.some((id) => AD_TF.keep.has(id))) return "it sends a player you chose to keep";
	if (d.A.some((id) => !AD_live(byId(id))) || d.B.some((id) => !AD_live(byId(id)))) return "a contract in it has run out";
	return "";
}
// The game's verdict on a deal today.
function AD_judge(d) {
	const why = AD_dealProblem(d); if (why) return { ok: false, gone: true, msg: `This deal no longer works: ${why}.` };
	const c = AD_withTrade(d, tradeCheck); return { ok: !!c.ok, msg: c.msg };
}
// New players slot into the lineup order by overall (what the coach would do), for the team rating after a deal.
function AD_order(order, incoming) {
	const o = order.slice();
	for (const p of incoming.slice().sort((a, b) => b.ovr - a.ovr)) { const i = o.findIndex((id) => { const q = byId(id); return q && q.ovr < p.ovr; }); if (i < 0) o.push(p.id); else o.splice(i, 0, p.id); }
	return o;
}
// Payroll now, next season's commitments and the team rating, before and after: players are moved for a moment and
// always moved back (finally).
function AD_after(d, r0) {
	const me = AD_me(), nextY = capYear() + 1, A = d.A.map(byId).filter(Boolean), B = d.B.map(byId).filter(Boolean);
	const pay0 = payroll(me), nx0 = committed(nextY), was = r0 != null ? r0 : teamRating(me), tids = [...A, ...B].map((p) => [p, p.tid]), order = G.order;
	let pay1, nx1, r1;
	try {
		for (const p of A) p.tid = d.tid; for (const p of B) p.tid = me;
		if (!G.auto && Array.isArray(order)) G.order = AD_order(order.filter((id) => !d.A.includes(id)), B);
		pay1 = payroll(me); nx1 = committed(nextY); r1 = allRatings()[me];
	} finally { for (const [p, t] of tids) p.tid = t; G.order = order; }
	return { pay: [AD_r1(pay0), AD_r1(pay1)], next: [AD_r1(nx0), AD_r1(nx1)], rating: [was, r1] };
}
// Our side, cheapest first, the way "What would it take?" tries it: at most four rounds of adding.
function AD_buy(d, allow, ex) {
	const me = AD_me();
	for (let n = 0; n < 4; n++) {
		if (AD_ok(d)) return d;
		const c = [...roster(me).filter((p) => AD_live(p) && !d.A.includes(p.id) && !ex.has(p.id) && allow(p)).map((p) => ({ v: asset(p), l: "A", x: p.id })),
			...tradablePicks(me).filter((k) => !d.PA.includes(pkKey(k))).map((k) => ({ v: pickVal(k), l: "PA", x: pkKey(k) }))].filter((x) => x.v > .5).sort((a, b) => a.v - b.v);
		if (!c.length) return null;
		let done = false;
		for (const x of c) { d[x.l].push(x.x); if (AD_ok(d)) { done = true; break; } d[x.l].pop(); }
		if (done) return d;
		const x = c[c.length - 1]; d[x.l].push(x.x);
	}
	return AD_ok(d) ? d : null;
}
// Their side, best first, added while they would still say yes (like "Shop what I send"): at most three pieces.
function AD_sell(d, allow, ex) {
	const c = [...roster(d.tid).filter((p) => AD_live(p) && !ex.has(p.id) && allow(p)).map((p) => ({ v: asset(p), l: "B", x: p.id })),
		...tradablePicks(d.tid).map((k) => ({ v: pickVal(k), l: "PB", x: pkKey(k) }))].filter((x) => x.v > 1).sort((a, b) => b.v - a.v);
	for (const x of c) { if (d.B.length + d.PB.length >= 3) break; d[x.l].push(x.x); if (!AD_ok(d)) d[x.l].pop(); }
	return d.B.length + d.PB.length && AD_ok(d) ? d : null;
}
// A small sweetener from our cheapest picks (at most two) when a deal is close.
function AD_sweeten(d) {
	for (const k of tradablePicks(AD_me()).sort((a, b) => pickVal(a) - pickVal(b)).slice(0, 4)) { if (d.PA.length >= 2) break; d.PA.push(pkKey(k)); if (AD_ok(d)) return true; }
	d.PA = []; return false;
}
const AD_tfKey = () => `tradefind:${G.season}:${G.phase}:${G.day || 0}:${G.faDay || 0}:${AD_TF.goal}:${AD_TF.pos}:${[...AD_TF.keep].sort().join(".")}:${[...AD_TF.not].sort().join(".")}:${AD_TF.round}`;
// The game's offers for one key (goal, position, kept and left-out players come from the key itself).
function AD_tfCands(key) {
	const [, , , , , goal, pos, keepS, notS] = key.split(":"), keep = new Set(keepS ? keepS.split(".").map(Number) : []), not = new Set(notS ? notS.split(".").map(Number) : []);
	const me = AD_me(), mine = sortRoster(me), cy = capYear(), nextY = cy + 1, ex = new Set([...keep, ...not]);
	const starters = mine.filter((p) => !p.inj).slice(0, 5), fitS = starters.filter((p) => AD_fits(p, pos)), bar = Math.min(...(fitS.length ? fitS : starters).map((p) => p.ovr));
	const others = G.players.filter((p) => p.tid >= 0 && p.tid !== me && AD_live(p) && !not.has(p.id) && (p.inj || 0) <= 10 && AD_fits(p, pos));
	// allow(q, p): may we send our player q to get their player p?
	const raw = [], buy = (targets, allow) => { for (const p of targets) { const d = AD_buy({ tid: p.tid, A: [], B: [p.id], PA: [], PB: [] }, (q) => allow(q, p), ex); if (d) raw.push({ d, s: p.ovr + (goal === "young" ? p.pot - p.ovr + (30 - age(p)) : 0) }); } };
	const byOvr = (a, b) => b.ovr - a.ovr;
	// An upgrade never sends someone as good as the player coming back; win-now sends youth and bench players.
	if (goal === "upgrade") buy(others.filter((p) => p.ovr > bar).sort(byOvr).slice(0, 24), (q, p) => q.ovr < p.ovr - 2);
	else if (goal === "young") buy(others.filter((p) => age(p) <= 23 && p.pot >= Math.max(70, bar)).sort((a, b) => b.pot - a.pot).slice(0, 24), (q) => age(q) >= 26);
	else if (goal === "now") buy(others.filter((p) => age(p) >= 25 && p.ovr > bar).sort(byOvr).slice(0, 24), (q, p) => (age(q) <= 24 || mine.indexOf(q) >= 5) && q.ovr < p.ovr);
	else if (goal === "cap") {
		for (const x of mine.filter((p) => AD_live(p) && p.exp >= nextY && p.sal >= 2 && !ex.has(p.id)).sort((a, b) => b.sal - a.sal).slice(0, 5)) {
			for (const t of G.teams) {
				if (t.tid === me) continue;
				const exp = roster(t.tid).filter((q) => AD_live(q) && q.exp < nextY && !not.has(q.id) && AD_fits(q, pos)).sort((a, b) => asset(a) - asset(b)).slice(0, 5);
				for (const q of exp) { const d = { tid: t.tid, A: [x.id], B: [q.id], PA: [], PB: [] }; if (AD_ok(d) || AD_sweeten(d)) { raw.push({ d, s: x.sal - d.PA.length }); break; } }
			}
		}
	} else if (goal === "expiring") {
		for (const x of mine.filter((p) => AD_live(p) && p.exp === cy && p.sal >= 1.5 && !ex.has(p.id)).sort((a, b) => b.sal - a.sal).slice(0, 4)) {
			for (const t of G.teams) { if (t.tid === me) continue; const d = AD_sell({ tid: t.tid, A: [x.id], B: [], PA: [], PB: [] }, (q) => AD_fits(q, pos), not); if (d) raw.push({ d, s: d.B.reduce((s, id) => s + asset(byId(id)), 0) + d.PB.reduce((s, k) => s + pickVal(pkFind(k)), 0) }); }
		}
	}
	// Dedupe, leave out what earlier rounds showed, at most two a team, then the game's numbers for the best 16.
	const seen = new Set(), per = {}, pre = [];
	for (const x of raw.sort((a, b) => b.s - a.s)) { const g = AD_sig(x.d); if (seen.has(g) || AD_TF.shown.has(g) || (per[x.d.tid] || 0) >= 2) continue; seen.add(g); per[x.d.tid] = (per[x.d.tid] || 0) + 1; pre.push(x); if (pre.length >= 16) break; }
	const r0 = teamRating(me);
	for (const x of pre) { x.d.after = AD_after(x.d, r0); x.gain = x.d.after.rating[1] - x.d.after.rating[0]; }
	const order = goal === "cap" ? (a, b) => (a.d.after.next[1] - b.d.after.next[1]) || b.gain - a.gain : goal === "young" ? (a, b) => b.s - a.s : (a, b) => b.gain - a.gain || b.s - a.s;
	return { deals: pre.sort(order).slice(0, 10).map((x) => x.d), at: Date.now() };
}
const AD_rules = () => (capFree() ? "There is no salary cap for you in this league." : hardCap() ? "Hard cap: no team may go over the cap, even to re-sign its own players." : "Soft cap: you may go over it to re-sign your own players, sign anyone at $1.5M or less, and take back up to 125% of outgoing salary in trades when over it.");
const AD_pp = (id) => { const p = byId(id); return p ? { n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, sal: p.sal, exp: p.exp } : null; };
const AD_pkL = (k) => { const x = pkFind(k); return x ? pkLabel(x) : ""; };
AIF.tradefind = (key) => {
	const c = AD_TFC[key] || (AD_TFC[key] = AD_tfCands(key)); if (!c.deals.length) return null;
	const [, , , , , goal, pos] = key.split(":"), t = team(AD_me()), tax = TAXL(), names = (s) => [...s].map((id) => (byId(id) || {}).n).filter(Boolean);
	let ident = ""; try { ident = identity(t.tid, dayCtx()); } catch (e) { ident = ""; }
	return { goal: (AD_GOALS.find((g) => g[0] === goal) || AD_GOALS[0])[1], pos: pos ? (AD_POSL.find((x) => x[0] === pos) || ["", ""])[1] : "", keep: names(AD_TF.keep), not: names(AD_TF.not),
		...AD_teamFacts(), rating: teamRating(t.tid), pay: AD_r1(payroll(t.tid)), cap: opt("cap"), tax: tax < 1e8 ? tax : 0, next: AD_r1(committed(capYear() + 1)), rules: AD_rules(), ident,
		roster: sortRoster(t.tid).map((p) => AD_pp(p.id)),
		deals: c.deals.map((d, i) => ({ deal: i + 1, team: tFull(team(d.tid)), w: team(d.tid).w, l: team(d.tid).l, send: d.A.map(AD_pp).filter(Boolean), sendPicks: d.PA.map(AD_pkL).filter(Boolean), get: d.B.map(AD_pp).filter(Boolean), getPicks: d.PB.map(AD_pkL).filter(Boolean), pay: d.after.pay, next: d.after.next, rating: d.after.rating })),
		earlier: AD_TF.earlier.slice(-6) };
};
const AD_side = (ids, ks) => [...ids.map((id) => { const p = byId(id); return p ? `${esc(p.n)} <span class="sub" style="display:inline">${esc(p.pos)} · ${p.ovr} · ${money(p.sal)} to ${p.exp}</span>` : ""; }), ...ks.map((k) => esc(AD_pkL(k)))].filter(Boolean).join(", ") || "nothing";
// Claude's picks, checked: only deal numbers from the game's own list, each once, three at most.
function AD_tfPicks(key, r) {
	const c = AD_TFC[key], d = (r && r.data) || {}, raw = Array.isArray(d.picks) ? d.picks : [], seen = new Set(), out = [];
	if (!c) return { out, bad: raw.length, note: "" };
	for (const x of raw) { const k = Number(x && x.deal); if (!Number.isInteger(k) || k < 1 || k > c.deals.length || seen.has(k)) continue; seen.add(k); out.push({ i: k - 1, d: c.deals[k - 1], why: AD_cut(x && x.why, 320) }); if (out.length === 3) break; }
	return { out, bad: Math.max(0, Math.min(raw.length, 3) - out.length), note: AD_cut(d.note, 240) };
}
// The cards: every deal judged again now, with the game's own numbers.
function AD_tfShow(key, r) {
	if (!AD_TFC[key]) return AD_unusable(key, "These ideas are out of date. Tap Find trades again.");
	const { out, bad, note } = AD_tfPicks(key, r);
	if (!out.length) return AD_unusable(key, "Claude's picks didn't match the offers the game built, so nothing is shown.");
	let gone = 0;
	const cards = out.map(({ i, d, why }) => {
		const j = AD_judge(d); if (j.gone) gone++;
		const a = j.gone ? null : AD_after(d), t = team(d.tid);
		return `<div class="adcard"><p class="adhead">With the <strong>${esc(t.region)} ${esc(t.name)}</strong> <span class="sub" style="display:inline">${t.w}–${t.l}</span></p>
		<p><span class="adl">You send</span>${AD_side(d.A, d.PA)}</p><p><span class="adl">You get</span>${AD_side(d.B, d.PB)}</p>
		<p class="${j.ok ? "good" : "bad"}"><strong>The game says: ${esc(j.msg)}</strong></p>
		${a ? `<p class="note">Payroll ${money(a.pay[0])} → ${money(a.pay[1])} · next season ${money(a.next[0])} → ${money(a.next[1])} · team rating ${a.rating[0]} → ${a.rating[1]}</p>` : ""}
		${why ? `<p>${esc(why)}</p>` : ""}${j.gone ? "" : `<button class="btn ${j.ok ? "go" : "alt"}" data-a="adtfload" data-k="${esc(key)}" data-i="${i}">Load this trade</button>`}</div>`;
	}).join("");
	const gets = [...new Set(out.flatMap(({ d }) => d.B))].map(byId).filter(Boolean);
	return `${cards}${bad ? AD_note(`${bad} of Claude's picks ${bad === 1 ? "was" : "were"} not on the game's list and ${bad === 1 ? "was" : "were"} left out.`) : ""}${gone ? AD_note(`${gone} of these no longer ${gone === 1 ? "works" : "work"} because rosters changed.`) : ""}${note ? `<p>${esc(note)}</p>` : ""}
	<div class="row"><button class="btn alt" data-a="adtfmore" data-k="${esc(key)}">More ideas</button></div>${gets.length ? `<p class="note">Or look again without:</p><div class="chips">${gets.map((p) => `<button class="chip" data-a="adtfnot" data-id="${p.id}">Not ${esc(p.n)}</button>`).join("")}</div>` : ""}`;
}
// Build the offers and, when there are any, ask Claude. One tap is one call.
function AD_tfGo() {
	AD_TF.msg = ""; const key = AD_tfKey(); if (AI[key] && (AI[key].st === "done" || aiBusy(AI[key]))) return;
	let c; try { c = AD_TFC[key] = AD_tfCands(key); } catch (e) { featureFailed("advisors find a trade", e); c = { deals: [] }; }
	if (!c.deals.length) { AD_TF.msg = "The game couldn't build an offer another team would take for that right now. Try another goal or position, or keep fewer players."; return; }
	delete AI[key]; aiFetch(key);
}
// Remember what this round showed, so More ideas and Not … look further.
function AD_tfRemember(key) {
	const r = AI[key]; if (!r || r.st !== "done") return;
	const nm = (ids, ks) => [...ids.map((id) => (byId(id) || {}).n), ...ks.map(AD_pkL)].filter(Boolean).join(", ");
	for (const { d } of AD_tfPicks(key, r).out) { AD_TF.shown.add(AD_sig(d)); AD_TF.earlier.push(`with the ${team(d.tid).name}: send ${nm(d.A, d.PA)} for ${nm(d.B, d.PB)}`); }
}
ACTS.adtfopen = () => { AD_TF.open = !AD_TF.open; };
ACTS.adtfgoal = (d) => { AD_TF.goal = d.k; AD_TF.msg = ""; };
ACTS.adtfpos = (d) => { AD_TF.pos = d.k; AD_TF.msg = ""; };
ACTS.adtfkeepopen = () => { AD_TF.keepOpen = !AD_TF.keepOpen; };
ACTS.adtfkeep = (d) => { const id = +d.id; if (AD_TF.keep.has(id)) AD_TF.keep.delete(id); else AD_TF.keep.add(id); AD_TF.msg = ""; };
ACTS.adtfgo = () => { AD_tfGo(); };
ACTS.adtfmore = (d) => { AD_tfRemember(d.k); AD_TF.round++; AD_tfGo(); };
ACTS.adtfnot = (d) => { AD_tfRemember(AD_tfKey()); AD_TF.not.add(+d.id); AD_tfGo(); };
ACTS.adtfload = (d) => {
	const c = AD_TFC[d.k], deal = c && c.deals[+d.i]; if (!deal) return;
	const j = AD_judge(deal); if (j.gone) { toast(j.msg); return false; }
	UI.tradeTid = deal.tid; UI.tradeA = deal.A.slice(); UI.tradeB = deal.B.slice(); UI.tradePA = deal.PA.slice(); UI.tradePB = deal.PB.slice(); UI.block = null; UI.tab = "moves"; UI.moves = "trade";
	toast(`Loaded the deal with the ${team(deal.tid).name}. Check it, then tap Make this trade.`);
	const sel = document.getElementById("tradeteam"); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: "start" });
	return false;
};
addSlot("trade-top", () => {
	if (!G || tradeShut()) return "";
	if (!AD_TF.open) return `<section class="adv"><button class="btn alt" data-a="adtfopen">Find me a trade</button></section>`;
	const key = AD_tfKey(), r = AI[key], mine = sortRoster(AD_me()), ch = (a, k, l, on) => `<button class="chip" aria-pressed="${on}" data-a="${a}" data-k="${k}">${esc(l)}</button>`;
	return `<section class="adv"><h2 class="d">Find me a trade <button class="linkbtn" style="font-size:14px" data-a="adtfopen">Close</button></h2>
	<p class="note">Pick what you're after. The game builds offers other teams would accept, then Claude picks up to three for your goal and says why. Nothing happens until you load one and tap Make this trade.</p>
	<p class="note"><b>Goal</b></p><div class="chips">${AD_GOALS.map(([k, l]) => ch("adtfgoal", k, l, AD_TF.goal === k)).join("")}</div>
	<p class="note"><b>Position</b></p><div class="chips">${AD_POSL.map(([k, l]) => ch("adtfpos", k, l, AD_TF.pos === k)).join("")}</div>
	<p class="note"><button class="linkbtn" data-a="adtfkeepopen">${AD_TF.keepOpen ? "Done choosing" : "Choose players you won't trade"}</button>${AD_TF.keep.size ? ` · ${AD_TF.keep.size} kept` : ""}${AD_TF.not.size ? ` · leaving out ${esc([...AD_TF.not].map((id) => (byId(id) || {}).n).filter(Boolean).join(", "))}` : ""}</p>
	${AD_TF.keepOpen ? `<div class="chips">${mine.map((p) => `<button class="chip" aria-pressed="${AD_TF.keep.has(p.id)}" data-a="adtfkeep" data-id="${p.id}">${esc(p.n)}</button>`).join("")}</div>` : ""}
	${r ? aiBox(key, { btn: "Try again", wait: "Your front office is working the phones…", by: "Claude picked these from offers the game built. The verdict, payroll and rating are the game's.", show: (x) => AD_tfShow(key, x) }) : `<button class="btn go" data-a="adtfgo">Find trades</button>${AD_TF.msg ? AD_note(esc(AD_TF.msg)) : ""}`}</section>`;
});

/* ---------- test hooks ---------- */
if (window.HG) window.HG.AD = { AD_cmpShow, AD_devText, AD_range, AD_PK, AD_TF, AD_TFC, AD_tfCands, AD_tfKey, AD_judge, AD_after, AD_withTrade };
