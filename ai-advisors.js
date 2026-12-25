// Claude advisor features (builder 6). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS.
"use strict";
/* Claude advisor features: Claude suggests or explains, the game checks and decides.
   Every feature here runs only on a tap, sends only its own league facts through /api/claude (AIF[kind] builds them),
   and shows nothing that changes the league until the game has checked it with its own rules and the player taps.
   Replies live in memory (AI, from app.js). One save-shape addition: contract talks keep p.talk on a player (C24, with
   its migration step in MIGRATIONS).
   Private names start with AD_ so they never clash with app.js or another feature file. Sections:
     shared helpers
     C10 compare        "Which one helps us more?" under the side-by-side table on a player page
     C11 progress       "Explain this for my team" on the development report, and "Why did he change?" on a player page
     C4  tradefind      "Find me a trade" at the top of Moves > Trade
     C17 pregame        "Tonight" on Home and the Play sheet: scouting report and a plan tested in practice games
     C21 timeout        "Ask your assistant coach" while a coached game is stopped
     C14 locker         "Locker room" on Home: messages from players the game has flagged
     C23 owner          "Meet the owner" in Office
     C15 draftboard     "Build my draft board" on Moves > Scouting / Draft, with the game's odds and labels, not names
     C19 deadline       "Buy, sell or hold?" on Home before the trade deadline, moves into the game's trade tools
     C20 fashop         "Make me a shopping list" on Moves > Free agents, every list signed on paper by the game
     C22 counter        "Ask for a counteroffer" on the trade screen, from counters the game found
     C22 agenttalk      the agent's follow-ups under his reply ("What about 2 years?")
     C24 talks          "Make him an offer" in the contract box: the game's rule answers, the agent explains (p.talk)
     C27 summer         "Plan my summer" in the offseason steps, a checklist the game ticks; "Cap outlook" on the cap sheet
     C28 ask            the assistant GM on Home: the game's lookups before the call, its checks of every idea after
   notes/stage-25-claude-advisors.md has the details: facts, checks, slots, tests. */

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
// A finished structured reply the game could not use: say so and offer a fresh try (a new call). It is marked unusable,
// so nothing is drawn under it (no Keep button: there is nothing to keep).
const AD_unusable = (key, what) => { if (AI[key]) AI[key].unusable = true; return AD_unusableHtml(key, what); };
const AD_unusableHtml = (key, what) => `${AD_note(esc(what || "That answer didn't fit the question, so the game left it out."))}<button class="btn alt" data-a="adretry" data-k="${esc(key)}">Ask again</button>`;
ACTS.adretry = (d) => { delete AI[d.k]; aiFetch(d.k); };
// Where a player is, in words.
function AD_where(p) {
	if (p.tid === AD_me()) return "on your team";
	if (p.tid === -1) return p.ask != null ? `a free agent asking ${money(userAsk(p))} a year from you` : "a free agent";
	if (p.tid === -2) return "a draft prospect";
	return p.tid >= 0 ? `on the ${tFull(team(p.tid))}` : "out of the league";
}
// The usual size of next year's change for a player: the engine's own age table (AGE.c in app.js, the one develop()
// uses), read at every call so a tuned table is what Claude is told. a is his age in the season being played (develop()
// uses that age); below: still under his potential.
const AD_band = (a) => AGE.c.find((x) => a <= x[0]) || AGE.c[AGE.c.length - 1];
function AD_range(a, below) { const c = AD_band(a); return below ? [c[1], c[2]] : [c[3], c[4]]; }
// develop()'s unusual years. The breakout, setback, late-bloom and rough-year odds and sizes are written inside develop()
// itself, so they are copied here (tests/fix-aiplumb-advisors.mjs reads develop() and fails when the two differ); the
// sudden decline from 31 is AGE.sd, read at every call.
const AD_EV = { young: { to: 25, up: [.09, 4, 10], down: [.06, 3, 7] }, mid: { to: 30, up: [.05, 3, 6], down: [.05, 3, 7] }, old: [4, 8] };
const AD_pc = (x) => `${Math.round(x * 1000) / 10}%`;
function AD_events(a) {
	const Y = AD_EV.young, M = AD_EV.mid;
	return a <= Y.to ? `${AD_pc(Y.up[0])} chance of a breakout year (${Y.up[1]} to ${Y.up[2]} more), ${AD_pc(Y.down[0])} of a setback year (${Y.down[1]} to ${Y.down[2]} less)`
		: a <= M.to ? `${AD_pc(M.up[0])} chance of a late bloom (${M.up[1]} to ${M.up[2]} more), ${AD_pc(M.down[0])} of a rough year (${M.down[1]} to ${M.down[2]} less)`
		: `${AD_pc(AGE.sd)} chance of a sudden decline (${AD_EV.old[0]} to ${AD_EV.old[1]} less)`;
}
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
// Rules the front office (builder 3: owner goals F5, challenges F11) and the engine (builder 1: the over-the-cap
// signing) add to the game are used whenever this build has them; without them the plain rules apply. typeof keeps
// a build without those functions working.
const AD_chal = (kind, add, pay, n) => { try { return typeof chalStop === "function" ? chalStop(kind, add, pay, n) || "" : ""; } catch (e) { return ""; } };
const AD_ocFits = (a) => { try { return typeof ocFits === "function" && !!ocFits(AD_me(), a); } catch (e) { return false; } };
// The owner's total as the game judges the job (Winning + Playoffs + Money, plus the goals part and the Shoestring
// challenge's double count of money when those exist) and the seasons before he may fire you.
const AD_owTot = (o = G.owner) => { try { if (typeof ownerTot === "function") return ownerTot(o) + (typeof chalOn === "function" && chalOn("thrift") ? o.m || 0 : 0); } catch (e) { /* plain rules */ } return (o.w || 0) + (o.p || 0) + (o.m || 0) + (o.g || 0); };
const AD_grace = () => { try { if (typeof ownerGrace === "function") return ownerGrace(); } catch (e) { /* plain rules */ } return 3; };
const AD_winNow = () => { try { return typeof chalOn === "function" && chalOn("now"); } catch (e) { return false; } };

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
		dev: r && !hid() ? { from: r[1], to: r[2], potFrom: r[3], potTo: r[4], why: r[8] || [], split: AD_asc(progSplit(r)) } : null,
		range: AD_devText(p), inj: p.inj ? { g: p.inj, n: p.injN || "injury" } : null, value: AD_r1(asset(p)),
		real: real.map((x) => ({ s: seasonName(x[0]), tm: realAb(x[0], x[1]), gp: x[3], pts: x[3] ? AD_r1(x[5] / x[3]) : 0, reb: x[3] ? AD_r1(x[6] / x[3]) : 0, ast: x[3] ? AD_r1(x[7] / x[3]) : 0 })),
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
	return `<div class="adv">${aiBox(key, { btn: "Which one helps us more?", about: `Sends ${hid() ? "what your scouts think of both players, their" : "both players' ratings,"} stats, contracts and your lineup to Claude, which picks the one who helps your team more and says why. The numbers in the table stay the game's.`, wait: "Weighing them up…", by: "Claude's view, from the game's ratings, stats and contracts.", show: (r) => AD_cmpShow(key, r) })}</div>`;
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
// The age table and the unusual years in words, from the engine's table at the time of the call (see AD_range).
function AD_ages() {
	const out = []; let from = 0;
	for (const [to, lo, hi, lo2, hi2] of AGE.c) {
		const ages = from === 0 ? `${to} and under` : to >= 99 ? "older" : `${from} to ${to}`, r = (a, b) => `${AD_sgn(a)} to ${AD_sgn(b)}`;
		out.push(`${ages} ${r(lo, hi)}${lo !== lo2 || hi !== hi2 ? ` (${r(lo2, hi2)})` : ""}`); from = to + 1;
	}
	return "by age in the season just played, if still below potential (at it in brackets): " + out.join("; ");
}
const AD_evWords = () => { const Y = AD_EV.young, M = AD_EV.mid; return `${Y.to} and under: ${AD_pc(Y.up[0])} breakout year (+${Y.up[1]} to +${Y.up[2]}), ${AD_pc(Y.down[0])} setback year (-${Y.down[1]} to -${Y.down[2]}); ${Y.to + 1} to ${M.to}: ${AD_pc(M.up[0])} late bloomer (+${M.up[1]} to +${M.up[2]}), ${AD_pc(M.down[0])} rough year (-${M.down[1]} to -${M.down[2]}); over ${M.to}: ${AD_pc(AGE.sd)} sudden decline (-${AD_EV.old[0]} to -${AD_EV.old[1]}). Players who just entered the league start a year later`; };
AIF.progress = (key) => {
	const [, id, s, pid] = key.split(":"); if (!G.prog || hid() || String(G.prog.s) !== s || String(G.id) !== id) return null;
	const lv = (G.fin && G.fin.lv && G.fin.lv[0]) || 3;
	const base = { season: seasonName(G.prog.s), team: tFull(team(AD_me())), coach: lv, coachRule: AD_coachRule(lv), ages: AD_ages(), events: AD_evWords() };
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
	if (!G || hid() || !G.prog || !progSummary()) return "";
	const key = `progress:${G.id}:${G.prog.s}`; AD_progSeed(key);
	return `<div class="adv">${aiBox(key, { btn: "Explain this for my team", about: "Sends your players' changes and the game's reasons to Claude, which explains in plain words who went up or down, why, and what it means for your lineup and contracts.", wait: "Reading the report…", by: "Claude, from the game's development report. Kept for this season.", head: true })}</div>`;
});
addSlot("player-top", (p) => {
	if (!G || hid() || !p || !G.prog || !progRow(p)) return "";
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
// Our side, cheapest first, the way "What would it take?" tries it: at most four rounds of adding (ex: player ids and
// pick keys to leave out; noPicks: players only).
function AD_buy(d, allow, ex, noPicks) {
	const me = AD_me();
	for (let n = 0; n < 4; n++) {
		if (AD_ok(d)) return d;
		const c = [...roster(me).filter((p) => AD_live(p) && !d.A.includes(p.id) && !ex.has(p.id) && allow(p)).map((p) => ({ v: asset(p), l: "A", x: p.id })),
			...(noPicks ? [] : tradablePicks(me)).filter((k) => !d.PA.includes(pkKey(k)) && !ex.has(pkKey(k))).map((k) => ({ v: pickVal(k), l: "PA", x: pkKey(k) }))].filter((x) => x.v > .5).sort((a, b) => a.v - b.v);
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
	// Targets the other team might actually part with: a real step up (2 to 12 better than the bar), cheapest in trade
	// value first. An upgrade never sends someone as good as the player coming back; win-now sends youth and bench players.
	const val = new Map(others.map((p) => [p.id, asset(p)])), cheap = (a, b) => val.get(a.id) - val.get(b.id);
	if (goal === "upgrade") buy(others.filter((p) => p.ovr >= bar + 2 && p.ovr <= bar + 12).sort(cheap).slice(0, 30), (q, p) => q.ovr < p.ovr - 2);
	else if (goal === "young") buy(others.filter((p) => age(p) <= 23 && p.pot >= Math.max(70, bar)).sort((a, b) => b.pot - a.pot).slice(0, 24), (q) => age(q) >= 26);
	else if (goal === "now") buy(others.filter((p) => age(p) >= 25 && p.ovr >= bar + 1 && p.ovr <= bar + 14).sort(cheap).slice(0, 30), (q, p) => (age(q) <= 24 || mine.indexOf(q) >= 5) && q.ovr < p.ovr);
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
	const order = goal === "cap" ? (a, b) => (a.d.after.next[1] - b.d.after.next[1]) || b.gain - a.gain : goal === "young" ? (a, b) => (b.s + b.gain / 2) - (a.s + a.gain / 2) : (a, b) => b.gain - a.gain || b.s - a.s;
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
const AD_side = (ids, ks) => [...ids.map((id) => { const p = byId(id); return p ? `${plink(p.id, p.n)} <span class="sub" style="display:inline">${esc(p.pos)} · ${ovrIn(p)} · ${money(p.sal)} to ${p.exp}</span>` : ""; }), ...ks.map((k) => esc(AD_pkL(k)))].filter(Boolean).join(", ") || "nothing";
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
		${a ? `<p class="note">Payroll ${money(a.pay[0])} → ${money(a.pay[1])} · next season ${money(a.next[0])} → ${money(a.next[1])}${hid() ? "" : ` · team rating ${a.rating[0]} → ${a.rating[1]}`}</p>` : ""}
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
	${r ? aiBox(key, { btn: "Try again", wait: "Your front office is working the phones…", by: "Claude picked these from offers the game built. The verdict and payroll are the game's.", show: (x) => AD_tfShow(key, x) }) : `<button class="btn go" data-a="adtfgo">Find trades</button>${AD_TF.msg ? AD_note(esc(AD_TF.msg)) : ""}`}</section>`;
});

/* ---------- C17 pregame: tonight's opponent, a scouting report and a plan tested in practice games ----------
   Home gets a "Tonight" card (slot home-top) and the Play sheet the same box (slot play-sheet) whenever you have a game
   coming. Tapping first plays 500 practice games with the coach's plan (makeGame without finish(), so no stats or
   results change; t.st is set only inside each synchronous chunk and put back in a finally), then asks Claude for a
   report and a plan made only of Team strategy choices ({ headline, report, keys, plan: { pace, off, star, def, rot },
   why }). The game checks the plan (allowed values; a featured player must be on your team and healthy), tests it in
   500 more practice games and shows both results ("about the same" under 1.5 points a game). Nothing changes unless you
   tap: Play tonight with this plan (t.st for that one day, put back and saved again), Coach tonight's game with this
   plan (the coached game starts from it), or Make it my team strategy.
   Key: pregame:<season>:<phase>:<game day or playoff day>:<opponent>:<home team>. */
const AD_PG = {};   // key -> { phase: base | fail, coach, plan, testing, failed, fold }
const AD_PG_N = 500, AD_PG_SAME = 1.5;
on("load", () => { for (const k in AD_PG) delete AD_PG[k]; });
const AD_STRAT0 = { pace: "auto", off: "auto", star: null, def: "auto", rot: "auto" };
// Your next game: home and away team, the opponent, whether it is today.
function AD_next() {
	const me = AD_me();
	if (G.phase === "regular") { for (let d = G.day; d < G.sched.length; d++) { const g = (G.sched[d] || []).find((x) => x.includes(me)); if (g) return { h: g[0], a: g[1], opp: g[0] === me ? g[1] : g[0], today: d === G.day, day: d }; } return null; }
	if (G.phase === "playoffs" && G.po) { const m = coachMatch(true); return m ? { h: m[0], a: m[1], opp: m[0] === me ? m[1] : m[0], today: true, day: (G.po.pd || 0) + 1 } : null; }
	return null;
}
const AD_pgKey = (n) => `pregame:${G.season}:${G.phase}:${n.day}:${n.opp}:${n.h}`;
// Anything that would make practice games out of date: the day, and both rosters with their injuries.
const AD_pgSig = (n) => [G.id, G.season, G.phase, G.day, G.po ? G.po.pd : "", ...[AD_me(), n.opp].map((tid) => roster(tid).map((p) => p.id + (p.inj ? "i" : "")).join("."))].join("|");
// n practice games of tonight's matchup with strategy st for your team, a few at a time so the phone stays smooth.
// cb({ n, w, m, ms }) with your win share and average margin, or cb(null) if the league moved on meanwhile.
function AD_practice(n, st, cb) {
	const nx = AD_next(); if (!nx) return cb(null);
	const me = AD_me(), t = team(me), sig = AD_pgSig(nx), t0 = Date.now(); let ctx = null, i = 0, w = 0, mg = 0;
	const chunk = () => {
		if (!G || !AD_next() || AD_pgSig(nx) !== sig) return cb(null);
		const keep = t.st; let broke = false;
		try {
			t.st = Object.assign({}, st);
			if (!ctx) ctx = dayCtx();   // rotations depend on the plan's rotation setting
			for (let k = 0; k < 25 && i < n; k++, i++) {
				const g = makeGame(nx.h, nx.a, ctx, -1, {}); while (!g.done()) g.step();
				const us = nx.h === me ? g.T[0].pts : g.T[1].pts, them = nx.h === me ? g.T[1].pts : g.T[0].pts;
				if (us > them) w++; mg += us - them;
			}
		} catch (e) { featureFailed("advisors practice games", e); broke = true; }
		finally { t.st = keep; }
		// The callback runs only after the strategy is back, so nothing it draws can show the practice plan.
		if (broke) cb(null); else if (i < n) setTimeout(chunk, 0); else cb({ n, w: w / n, m: mg / n, ms: Date.now() - t0 });
	};
	setTimeout(chunk, 0);
}
const AD_cap = (s) => String(s).replace(/^./, (c) => c.toUpperCase());
const AD_planWords = (st) => [AD_cap(PACEL[st.pace] || "normal") + " pace", st.off === "star" ? `Feature ${(byId(st.star) || { n: "one player" }).n}` : AD_cap(OFFL[st.off] || "balanced"), st.def === "norm" ? "Normal defense" : AD_cap(DEFL[st.def] || "normal"), AD_cap(ROTL[st.rot] || "normal") + " rotation"].join(" · ");
// What the coach would do tonight, as explicit settings.
function AD_coachSt(n, ctx) { const ap = autoPlan(AD_me(), n.opp, ctx); return { pace: paceStep(team(AD_me()).pv || 0), off: ap.off[0], star: null, def: ap.def[0], rot: G.phase === "playoffs" ? "tight" : "norm", ap }; }
// Last ten and the streak, from this season's scores.
function AD_form(tid) {
	const res = []; for (const d of Object.keys(G.sc || {}).map(Number).filter((x) => x < 999).sort((a, b) => a - b)) for (const g of G.sc[d]) if (g[0] === tid || g[1] === tid) res.push((g[0] === tid ? g[2] > g[3] : g[3] > g[2]) ? "W" : "L");
	const l10 = res.slice(-10), w = l10.filter((x) => x === "W").length; let k = 0; while (k < res.length && res[res.length - 1 - k] === res[res.length - 1]) k++;
	return { last10: l10.length ? `${w}-${l10.length - w}` : "no games", streak: k >= 2 ? `${res[res.length - 1] === "W" ? "won" : "lost"} ${k} in a row` : "" };
}
function AD_h2h(me, opp) {
	let w = 0, l = 0; for (const d of Object.keys(G.sc || {})) for (const g of G.sc[d]) if ((g[0] === me && g[1] === opp) || (g[0] === opp && g[1] === me)) { if ((g[0] === me) === (g[2] > g[3])) w++; else l++; }
	const lo = Math.min(me, opp), hh = (G.h2h || {})[lo + "_" + Math.max(me, opp)], all = hh ? (me === lo ? hh : [hh[1], hh[0]]) : null;
	return `${w + l ? `this season ${w}-${l}` : "no games this season"}${all && all[0] + all[1] > w + l ? `, ${all[0]}-${all[1]} in this league` : ""}`;
}
AIF.pregame = (key) => {
	const n = AD_next(); if (!n || AD_pgKey(n) !== key) return null;
	const me = AD_me(), ctx = dayCtx(), S = AD_PG[key] || {}, c = AD_coachSt(n, ctx), op = planFor(n.opp, me, ctx);
	const tm = (tid) => {
		const t = team(tid), f = AD_form(tid);
		return { name: tFull(t), w: t.w, l: t.l, rank: confRank(t), ...f, ident: identity(tid, ctx), rk: ctx.rk(tid), of: G.teams.length,
			rot: ctx.rots[tid].map((x) => { const st = x.p.s, gp = st && st[0]; return { id: tid === me ? x.p.id : null, n: x.p.n, pos: x.p.pos, ovr: x.p.ovr, min: Math.round(x.m), ppg: gp ? AD_r1(st[2] / gp) : 0, rpg: gp ? AD_r1(st[3] / gp) : 0, apg: gp ? AD_r1(st[4] / gp) : 0, ft: Math.round(x.f.pf * 100), style: styleOf(x.p).map(([l]) => l) }; }),
			out: roster(tid).filter((p) => p.inj).map((p) => ({ n: p.n, inj: p.injN || "injury", g: p.inj })) };
	};
	let series = ""; if (G.phase === "playoffs" && G.po && G.po.pin) { const m = pinMatch(); if (m) series = `Play-in game: ${pinWhat(m).stake.replace(/\.$/, "")}`; } else if (G.phase === "playoffs" && G.po) { const s = G.po.series.find((x) => x.a === me || x.b === me); if (s) { const us = s.a === me ? s.wa : s.wb, th = s.a === me ? s.wb : s.wa; series = `${ROUND[G.po.round]}, best of ${2 * (s.n || 4) - 1}: ${us === th ? `tied ${us}-${th}` : us > th ? `you lead ${us}-${th}` : `you trail ${us}-${th}`}`; } }
	return { season: seasonName(G.season), when: nowText(), home: n.h === me, today: n.today, series, h2h: AD_h2h(me, n.opp), us: tm(me), them: tm(n.opp),
		coach: { text: planText({ pace: c.pace, off: c.off, def: c.def }).replace("play their", "play your"), off: c.off, offWhy: c.ap.off[1], def: c.def, defWhy: c.ap.def[1], pace: c.pace, rot: c.rot },
		mine: stratSummary(), oppPlan: planText({ ...op, sn: op.off === "star" ? (byId(op.star) || {}).n : null }), test: S.coach ? { n: S.coach.n, w: Math.round(S.coach.w * 100), m: AD_r1(S.coach.m) } : null };
};
// Claude's plan, checked: allowed values only; a featured player must be on your team and healthy.
function AD_pgPlan(d) {
	if (!d || typeof d !== "object" || !d.plan || typeof d.plan !== "object") return null;
	const p = d.plan, notes = [], pick = (v, ok, dft) => (ok.includes(v) ? v : dft);
	const st = { pace: pick(p.pace, [-1, 0, 1], 0), off: pick(p.off, ["bal", "in", "three", "star"], "bal"), star: null, def: pick(p.def, ["norm", "press", "pack"], "norm"), rot: pick(p.rot, ["tight", "norm", "deep"], "norm") };
	if (st.off === "star") { const why = AD_starBad(Number(p.star)); if (why) { notes.push(`${why}, so the plan stays balanced.`); st.off = "bal"; } else st.star = Number(p.star); }
	const report = String(d.report || "").split(/\n\s*\n/).map((x) => AD_cut(x, 700)).filter(Boolean).slice(0, 3);
	const out = { st, notes, headline: AD_cut(d.headline, 120), report, keys: AD_strs(d.keys, 3, 180), why: AD_cut(d.why, 320) };
	return out.headline || report.length ? out : null;
}
// Why a player can't be the featured one ("" when he can).
function AD_starBad(id) { const s = byId(id); return !s || s.tid !== AD_me() ? "The player it wanted to feature isn't on your team" : s.inj ? `${s.n} is injured and can't be featured` : ""; }
const AD_sameSt = (a, b) => a.pace === b.pace && a.off === b.off && a.def === b.def && a.rot === b.rot && (a.off !== "star" || a.star === b.star);
function AD_pgTest(key, st) {
	const S = AD_PG[key]; if (!S || S.testing || S.plan) return;
	S.testing = true;
	AD_practice(AD_PG_N, st, (res) => { const T = AD_PG[key]; if (!T) return; T.testing = false; if (res) T.plan = res; else T.failed = true; if (aiBoxes(key).length) aiPaint(key); });
}
const AD_pct = (x) => Math.round(x * 100) + "%";
const AD_by = (m) => `${m >= 0 ? "by" : "losing by"} ${f1(Math.abs(m))} a game`;
function AD_pgShow(key, r) {
	const v = AD_pgPlan(r.data); if (!v) return AD_unusable(key);
	const S = AD_PG[key] || (AD_PG[key] = {}), n = AD_next(), live = n && AD_pgKey(n) === key;
	if (!live) return `<b>${esc(v.headline || "Scouting report")}</b>${AD_note("That game has been played. Open the next one from Home.")}`;
	const c = AD_coachSt(n, dayCtx()), same = AD_sameSt(v.st, c);
	S.st = v.st;
	if (same && S.coach && !S.plan) S.plan = S.coach;
	if (!S.plan && !S.testing && !S.failed) setTimeout(() => AD_pgTest(key, v.st), 0);
	const mine = stratOf(team(AD_me())), isMine = AD_sameSt({ ...mine, pace: +mine.pace }, v.st);
	let test = "";
	if (S.plan && S.coach) {
		const d = S.plan.m - S.coach.m;
		test = same ? `This is your coach's own plan. In ${S.coach.n} practice games it won ${AD_pct(S.coach.w)}, ${AD_by(S.coach.m)}.` : `In ${S.plan.n} practice games: this plan won ${AD_pct(S.plan.w)} (${AD_by(S.plan.m)}), the coach's plan ${AD_pct(S.coach.w)} (${AD_by(S.coach.m)}). ${Math.abs(d) < AD_PG_SAME ? "About the same: the difference is within what luck alone moves." : d > 0 ? `This plan did about ${f1(d)} points a game better.` : `The coach's plan did about ${f1(-d)} points a game better.`}`;
	} else if (S.failed) test = "The practice games couldn't finish because the league moved on.";
	else test = "Trying it in practice games…";
	const worse = S.plan && S.coach && !same && S.coach.m - S.plan.m >= AD_PG_SAME;
	const btns = S.plan ? `${n.today ? `<button class="btn ${worse ? "alt" : "go"}" data-a="adpgplay" data-k="${esc(key)}">Play tonight with this plan</button><button class="btn alt" data-a="adpgcoach" data-k="${esc(key)}">Coach tonight's game with this plan</button>` : ""}${isMine ? AD_note("This is already your team strategy.") : `<button class="btn alt" data-a="adpgkeep" data-k="${esc(key)}">Make it my team strategy</button>`}` : "";
	return `<b>${esc(v.headline || "Scouting report")}</b>
	<p><strong>The plan:</strong> ${esc(AD_planWords(v.st))}</p><p class="note">Your coach would go with: ${esc(AD_planWords(c))}.</p>
	${v.why ? `<p>${esc(v.why)}</p>` : ""}${v.notes.map((x) => AD_note(esc(x))).join("")}
	<p class="${S.plan ? "" : "note"}">${esc(test)}</p><div class="adbtns">${btns}</div>
	<p><button class="linkbtn" data-a="adpgfold" data-k="${esc(key)}">${S.fold ? "Hide the report" : "Read the report"}</button></p>
	${S.fold ? `${v.report.map((x) => `<p>${esc(x)}</p>`).join("")}${v.keys.length ? `<p><strong>Keys to the game</strong></p>${v.keys.map((x, i) => `<p>${i + 1}. ${esc(x)}</p>`).join("")}` : ""}` : ""}`;
}
// The checked plan behind a key, checked again now (the game may have moved on, or the player got hurt).
function AD_pgReady(key, today) {
	const S = AD_PG[key], n = AD_next();
	if (!S || !S.st || !S.plan || !n || AD_pgKey(n) !== key) return { bad: "That plan was for a game that has already been played." };
	if (today && !n.today) return { bad: "That game isn't today." };
	if (S.st.off === "star") { const why = AD_starBad(S.st.star); if (why) return { bad: why + "." }; }
	return { S, n };
}
ACTS.adpg = (d) => {
	const n = AD_next(); if (!n || AD_pgKey(n) !== d.k) return;
	const S = AD_PG[d.k]; if (S && S.phase === "base") return;
	AD_PG[d.k] = { phase: "base" };
	AD_practice(AD_PG_N, AD_STRAT0, (res) => {
		const T = AD_PG[d.k]; if (!T) return;
		if (!res) { T.phase = "fail"; } else { T.phase = ""; T.coach = res; aiFetch(d.k); }
		renderKeepTyping();
	});
};
ACTS.adpgfold = (d) => { const S = AD_PG[d.k]; if (S) S.fold = !S.fold; };
ACTS.adpgplay = (d) => {
	const x = AD_pgReady(d.k, true); if (x.bad) { toast(x.bad); return false; }
	const t = team(AD_me()), keep = t.st; UI.sheet = null;
	try { t.st = Object.assign({}, x.S.st); if (G.phase === "playoffs") playPlayoffs("day"); else playDays(1); }
	finally { t.st = keep; save(); }
	UI.keepScroll = true; render(); return false;
};
ACTS.adpgcoach = (d) => {
	const x = AD_pgReady(d.k, true); if (x.bad) { toast(x.bad); return false; }
	const t = team(AD_me()), keep = t.st; UI.sheet = null;
	try { t.st = Object.assign({}, x.S.st); startCoach(G.phase === "playoffs"); }
	finally { t.st = keep; }
	const C = UI.coach; if (C && !C.started && !C.done && C.notes && C.notes[0]) { C.notes[0] = C.notes[0].replace("Your starting plan comes from Team strategy", "Your starting plan is the one from the scouting report"); UI.keepScroll = true; render(); }
	return false;
};
ACTS.adpgkeep = (d) => {
	const S = AD_PG[d.k]; if (!S || !S.st) return;
	if (S.st.off === "star") { const why = AD_starBad(S.st.star); if (why) { toast(why + "."); return false; } }
	team(AD_me()).st = Object.assign({}, S.st); save(); toast("Saved as your team strategy. Change it any time in Team > Team strategy."); return false;
};
function AD_pgBox(n) {
	const key = AD_pgKey(n), S = AD_PG[key], o = team(n.opp);
	if (!AI[key]) {
		if (S && S.phase === "base") return AD_note("Trying your coach's plan in practice games…");
		return `<button class="btn alt" data-a="adpg" data-k="${esc(key)}">Scout ${n.today ? "tonight's" : "the next"} opponent</button>${AD_note(S && S.phase === "fail" ? "The practice games couldn't finish because the league moved on. Try again." : "Plays practice games that count for nothing, then asks Claude for a report and a plan. Nothing changes unless you tap.")}`;
	}
	return aiBox(key, { btn: "Try again", wait: `Scouting the ${o.name}…`, by: "Claude's report and plan. The practice games and every number are the game's.", show: (x) => AD_pgShow(key, x) });
}
addHomeCard("tonight", 40, () => {
	if (!G || (G.phase !== "regular" && G.phase !== "playoffs")) return null;
	const n = AD_next(); if (!n) return null;
	const o = team(n.opp), vs = `${n.h === AD_me() ? "vs" : "at"} the ${esc(tFull(o))} (${o.w}–${o.l})`;
	return { title: n.today ? "Tonight" : "Next game", cls: "adv", line: `${vs}: scouting report and game plan`, body: `<p class="note">${vs}</p>${AD_pgBox(n)}` };
});
addSlot("play-sheet", (ph) => {
	if (!G || (ph !== "regular" && ph !== "playoffs")) return "";
	const n = AD_next(); return n ? `<div class="adv">${AD_pgBox(n)}</div>` : "";
});

/* ---------- C21 timeout: the assistant coach while a coached game is stopped ----------
   Coach mode, right under the bold pause message (new slot coach-pause), whenever your coached game has started and is
   stopped (a quarter break, two minutes left, a run, a fifth foul, your Timeout or Pause). Facts come from UI.coach:
   why it stopped, the clock, score and quarters, timeouts and runs, both teams' tactics, every player's line, energy and
   free-throw rate, the scouting notes and the last plays. Claude answers with changes made only of the game's own
   controls ({ say, pace, off, star, def, subs: [{ out, in }], timeout }). The game checks each one (numbers exist, the
   player going out is on the floor, the one coming in is on the bench with fewer than 6 fouls, a featured player has not
   fouled out, a timeout only if one is left) and lists what it left out. "Make these changes" runs the same steps as the
   Tactics chips, the Lineup swap and the Timeout button. Key: timeout:<season>:<day>:<home>:<away>:<minute>, so advice
   for an earlier minute is never shown once the clock moves. */
const AD_TO = {};   // key -> { applied }
const AD_toKey = (C) => `timeout:${G.season}:${C.po ? "p" + ((G.po && G.po.pd) || 0) : "d" + G.day}:${C.h}:${C.a}:${C.game.slice}`;
const AD_onFloor = (us) => (!us.c.auto && us.lock ? us.lock : us.on);
function AD_clock(sl) {
	if (sl < 48) return sl > 0 && sl % 12 === 0 ? `end of the ${["first", "second", "third"][sl / 12 - 1]} quarter` : `${ORD(Math.floor(sl / 12) + 1)} quarter, about ${12 - (sl % 12)} minutes left in it`;
	const o = sl - 48; return o % 5 === 0 ? `tied at the end of ${o ? "overtime " + o / 5 : "regulation"}, overtime next` : `overtime ${Math.floor(o / 5) + 1}, about ${5 - (o % 5)} minutes left`;
}
const AD_clk = (t) => { const ot = t >= 2880, q = Math.min(4, 1 + Math.floor(t / 720)), left = ot ? 300 - ((t - 2880) % 300) : 720 - (t % 720); return `${ot ? "OT" : "Q" + q} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
AIF.timeout = (key) => {
	const C = UI.coach; if (!C || C.done || !C.started || !C.paused || AD_toKey(C) !== key) return null;
	const g = C.game, us = g.T[C.side], th = g.T[1 - C.side], on = AD_onFloor(us);
	const side = (t, mine) => ({ name: tFull(team(t.tid)), pts: t.pts, q: t.q, to: t.to, run: t.run >= 4 ? t.run : 0,
		c: { pace: t.c.pace, off: t.c.off, star: t.c.off === "star" && t.pl[t.c.star] ? t.pl[t.c.star].p.n : null, def: t.c.def, auto: t.c.auto },
		pl: t.pl.map((x) => ({ k: x.k, n: x.p.n, on: mine ? on.includes(x) : x.isOn, min: x.min, pts: x.L[0], reb: x.L[1], ast: x.L[2], fg: `${x.L[6]}-${x.L[7]}`, tp: `${x.L[5]}-${x.L[8]}`, ft: `${x.L[9]}-${x.L[10]}`, tov: x.L[12], pf: x.L[13], en: Math.round(x.en * 100) / 100, ftp: Math.round(x.pf * 100), ovr: x.p.ovr })) });
	return { why: C.msg || "Paused.", clock: `${AD_clock(g.slice)}; ${g.lateLeft()} minutes left in this period`, inTimeout: /^Timeout/.test(C.msg || ""), us: side(us, true), them: side(th, false),
		notes: (C.notes || []).slice(0, 6), plays: g.ev.slice(Math.max(0, C.shown - 14), C.shown).map((e) => `${AD_clk(e.t)} ${e.ab ? e.ab + ": " : ""}${e.txt} (${e.s[0]}-${e.s[1]})`) };
};
// Claude's changes, checked against the game's own rules right now. Returns what can be done and what was left out.
function AD_toCheck(C, d) {
	const us = C.game.T[C.side], c = us.c, on = AD_onFloor(us), pl = us.pl, ch = [], left = [], who = (k) => (Number.isInteger(k) && pl[k] ? pl[k] : null);
	if (!d || typeof d !== "object") return null;
	if (d.pace != null) { if (![-1, 0, 1].includes(d.pace)) left.push("a pace the game doesn't have"); else if (d.pace !== c.pace) ch.push({ k: "pace", v: d.pace, t: ["Slow it down", "Normal pace", "Push the pace"][d.pace + 1] }); }
	if (d.off != null) {
		if (!["bal", "in", "three", "star"].includes(d.off)) left.push("an offense the game doesn't have");
		else if (d.off === "star") { const s = who(d.star); if (!s) left.push("running plays for a player who isn't on your team"); else if (s.L[13] >= 6) left.push(`running plays for ${s.p.n}: he has fouled out`); else if (c.off !== "star" || c.star !== s.k) ch.push({ k: "off", v: "star", star: s.k, t: `Run plays for ${s.p.n}` }); }
		else if (d.off !== c.off) ch.push({ k: "off", v: d.off, t: { bal: "Balanced offense", in: "Attack inside", three: "Shoot threes" }[d.off] });
	}
	if (d.def != null) { if (!["norm", "press", "pack", "foul"].includes(d.def)) left.push("a defense the game doesn't have"); else if (d.def !== c.def) ch.push({ k: "def", v: d.def, t: { norm: "Normal defense", press: "Pressure the ball", pack: "Pack the paint", foul: "Foul on purpose" }[d.def] }); }
	const subs = [], used = new Set();
	for (const s of (Array.isArray(d.subs) ? d.subs : []).slice(0, 4)) {
		if (subs.length >= 2) { left.push("more than two substitutions"); break; }
		const o = who(s && s.out), i = who(s && s.in);
		if (!o || !i) { left.push("a substitution naming a player who isn't on your team"); continue; }
		if (!on.includes(o)) { left.push(`taking out ${o.p.n}: he isn't on the floor`); continue; }
		if (on.includes(i)) { left.push(`bringing in ${i.p.n}: he is already on the floor`); continue; }
		if (i.L[13] >= 6) { left.push(`bringing in ${i.p.n}: he has fouled out`); continue; }
		if (used.has(o.k) || used.has(i.k)) { left.push("the same player in two substitutions"); continue; }
		used.add(o.k); used.add(i.k); subs.push({ out: o.k, in: i.k, t: `Bring in ${i.p.n} for ${o.p.n}` });
	}
	let to = false;
	if (d.timeout === true) { if (us.to <= 0) left.push("a timeout: you have none left"); else if (/^Timeout/.test(C.msg || "")) left.push("another timeout: you are in one now"); else to = true; }
	return { say: AD_cut(d.say, 360), ch, subs, to, left };
}
function AD_toShow(key, r) {
	const C = UI.coach; if (!C || C.done || AD_toKey(C) !== key) return AD_note("That advice was for an earlier moment of the game.");
	// Once made, the list shown is what was made (checking it again now would only find it already done).
	const done = AD_TO[key] && AD_TO[key].applied, v = done ? AD_TO[key].v : AD_toCheck(C, r.data); if (!v) return AD_unusable(key);
	const items = AD_toItems(C, v);
	return `${v.say ? `<p>${esc(v.say)}</p>` : ""}${items.length ? `<p><strong>${done ? "Made:" : "Suggested:"}</strong></p>${items.map((x) => `<p>· ${esc(x)}</p>`).join("")}` : `<p>Nothing to change right now.</p>`}
	${v.left.length ? AD_note(`Left out by the game: ${esc(v.left.join("; "))}.`) : ""}
	${items.length ? (done ? AD_note("Done. The changes start with the next minute. Tap Resume when you're ready.") : `<button class="btn go" data-a="adto" data-k="${esc(key)}">Make these changes</button>${v.subs.length ? AD_note("Making a substitution takes over subs from your coach (Lineup tab).") : ""}`) : ""}`;
}
const AD_toItems = (C, v) => [...v.ch.map((x) => x.t), ...v.subs.map((x) => x.t), ...(v.to ? [v.toT || `Call a timeout (${C.game.T[C.side].to} left)`] : [])];
ACTS.adto = (d) => {
	const C = UI.coach, r = AI[d.k]; if (!C || C.done || !r || !r.data || AD_toKey(C) !== d.k) { toast("That advice was for an earlier moment of the game."); return false; }
	const v = AD_toCheck(C, r.data); if (!v) return;
	const us = C.game.T[C.side], c = us.c; if (v.to) v.toT = `Call a timeout (${us.to} left)`;
	// The same steps as the Tactics chips (cset, cstar), the Lineup swap (csel) and the Timeout button (cto).
	coachFlush();
	for (const x of v.ch) { if (x.k === "pace") c.pace = x.v; else if (x.k === "off") { c.off = x.v; if (x.v === "star") c.star = x.star; } else if (x.k === "def") c.def = x.v; }
	if (v.subs.length) { let five = AD_onFloor(us).slice(); for (const s of v.subs) five = five.map((z) => (z === us.pl[s.out] ? us.pl[s.in] : z)); c.auto = false; us.lock = five; C.sel = null; }
	if (v.to) { coachFlush(); if (C.game.timeout(C.side)) { coachFlush(); C.paused = true; stopCoach(); C.msg = "Timeout. Your players on the floor get a short rest. Make your changes, then tap Resume."; } }
	AD_TO[d.k] = { applied: true, v };
	toast("Changes made. They start with the next minute."); return false;
};
addSlot("coach-pause", (C) => {
	if (!G || !C || C.done || !C.started || !C.paused) return "";
	const key = AD_toKey(C);
	return `<div class="adv adv-coach">${aiBox(key, { btn: "Ask your assistant coach", about: "", wait: "Your assistant is checking the box score…", by: "Your assistant's view. Nothing changes until you tap; the game decides what happens.", show: (r) => AD_toShow(key, r) })}</div>`;
});

/* ---------- C14 locker: messages from players the game has flagged ----------
   Home gets a "Locker room" card (slot home-top) only when the game's own rules flag someone, up to four players, one
   reason each, in this order: a star who won't re-sign (mood(p).no, in his contract's last half-season or at
   re-signing), wanted more minutes (mood(p).f), an injury of 5+ games, a 4+ point swing in the development report (first
   two weeks of the season), a contract year (70+ overall, second half of the season), your new draft pick, a player you
   let go (free agency). Names and the game's reason come first; "Read their messages" writes them all in one call
   ({ messages: [{ id, text }] }); the game keeps only ids it sent, one message each, cut to 400 characters. Each name
   opens one at a time with the game's own reply buttons, which work with or without Claude: playing time (p.pt, the
   same chips as the player page), the trading-block search ("Shop what I send"), his page, or just an answer. A player
   writes about the same thing at most once every three weeks: the cooldowns are kept in KEEP (kind adv-locker, key cd)
   so a reload does not bring the same messages straight back. Key: locker:<season>:<week>:<player ids and reasons>. */
const AD_LK = { cd: {}, ready: false, id: null, open: null, ans: {}, batch: {} };
// A day count that runs on through the playoffs and the offseason, for the three-week cooldown.
function AD_lkT() { return (G.season - (G.start || G.season)) * 400 + (G.phase === "regular" ? G.day : G.phase === "playoffs" ? 200 + ((G.po && G.po.pd) || 0) : G.phase === "draft" ? 260 : G.phase === "resign" ? 270 : 280 + (G.faDay || 0)); }
const AD_lkWeek = () => `${G.season}${G.phase === "regular" ? "r" + Math.floor(G.day / 7) : G.phase === "playoffs" ? "p" + ((G.po && G.po.round) || 0) : G.phase === "fa" ? "f" + Math.floor((G.faDay || 0) / 7) : G.phase}`;
// Read the kept cooldowns once per league; writes wait until that read is back (so they never overwrite it).
function AD_lkLoad() {
	if (!G || AD_LK.id === G.id) return; AD_LK.id = G.id; AD_LK.ready = false; AD_LK.cd = {}; AD_LK.ans = {}; AD_LK.open = null; AD_LK.batch = {};
	const id = G.id;
	Promise.resolve(KEEP.get("adv-locker", "cd")).then((v) => { if (!G || G.id !== id) return; AD_LK.cd = Object.assign(v && typeof v === "object" ? v : {}, AD_LK.cd); AD_LK.ready = true; AD_lkSave(); }).catch((e) => { AD_LK.ready = true; featureFailed("advisors locker keep", e); });
}
function AD_lkSave() {
	if (!AD_LK.ready || !G) return; const now = AD_lkT();
	for (const k of Object.keys(AD_LK.cd)) if (now - AD_LK.cd[k].t > 60 || now < AD_LK.cd[k].t) delete AD_LK.cd[k];
	Promise.resolve(KEEP.put("adv-locker", "cd", AD_LK.cd)).catch((e) => featureFailed("advisors locker keep", e));
}
on("load", () => { AD_LK.id = null; AD_lkLoad(); });
// Cooldowns noted while the keep store was shut join the kept ones (see KEEP.merge in app.js).
KEEP.merge["adv-locker"] = (stored, mine, k) => { const o = (x) => (x && typeof x === "object" ? x : {}); if (AD_LK.id != null && k === KEEP.k(AD_LK.id, "adv-locker", "cd")) AD_LK.cd = Object.assign({}, o(stored), AD_LK.cd); return Object.assign({}, o(stored), o(mine)); };
// The keep store opened late: the explanations, boards and plans kept on earlier visits are looked up again.
on("keepOpen", () => { AD_PK.asked.clear(); AD_DB.asked.clear(); AD_SU.asked.clear(); });
const AD_lkCool = (pid, trig) => { AD_LK.cd[pid + ":" + trig] = AD_LK.cd[pid + ":" + trig] || { t: AD_lkT(), wk: AD_lkWeek() }; };
function AD_lkFlags() {
	AD_lkLoad();
	const me = AD_me(), out = [], seen = new Set(), wk = AD_lkWeek(), now = AD_lkT();
	const add = (p, trig, why) => { if (seen.has(p.id) || out.length >= 4) return; const c = AD_LK.cd[p.id + ":" + trig]; if (c && now - c.t < 21 && now >= c.t && c.wk !== wk) return; seen.add(p.id); out.push({ p, trig, why }); };
	const ros = roster(me).sort((a, b) => b.ovr - a.ovr), reg = G.phase === "regular", half = reg && G.day >= G.sched.length / 2;
	for (const p of ros) if ((G.phase === "resign" && p.ask != null) || (half && p.exp === G.season && !p.ext)) { if (mood(p).no) add(p, "wont", "won't re-sign: he wants to play for a winner"); }
	// mood() judges minutes on last season's line all year (that is what sets his price). During the season the locker
	// room uses this season's line once he has 20 games, the same rule (75+, 20+ games, under 20 minutes), so a player
	// who is getting his minutes now doesn't complain about last year.
	const inSeason = reg || G.phase === "playoffs";
	for (const p of ros) {
		const cur = p.s && p.s[0] > 20 ? p.s : null, last = p.ls && p.ls[0] ? p.ls : null;
		const st = inSeason && cur ? cur : last || p.s;
		const wants = inSeason && cur ? p.ovr >= 75 && cur[1] / cur[0] < 20 : mood(p).f.some(([w]) => /more minutes/.test(w));
		if (!wants || (inSeason && p.s && p.s[0] >= 5 && p.s[1] / p.s[0] >= 20)) continue;
		add(p, "minutes", `wants more minutes: ${f1(st[1] / Math.max(1, st[0]))} a game${st === last && inSeason ? " last season" : ""}`);
	}
	if (reg || G.phase === "playoffs") for (const p of ros) if ((p.inj || 0) >= 5) add(p, "inj", `out about ${p.inj} games (${p.injN || "injured"})`);
	if (G.prog && reg && G.season === G.prog.s && G.day < 14) for (const p of ros) { const r = progRow(p); if (r && Math.abs(r[2] - r[1]) >= 4) add(p, r[2] > r[1] ? "devup" : "devdown", hid() ? `he came back ${hrDv(r[2] - r[1]).toLowerCase()} after the summer` : `his overall went ${r[2] > r[1] ? "up" : "down"} from ${r[1]} to ${r[2]} in the development report${(r[8] || []).length ? ` (${r[8].join(", ")})` : ""}`); }
	if (half) for (const p of ros) if (p.exp === G.season && !p.ext && p.ovr >= 70) add(p, "contract", `in the last year of his contract (${money(p.sal)} a year)`);
	if (off()) for (const p of ros) if (p.mine && p.fresh === G.season) add(p, "pick", "your new draft pick");
	// At most two of the players you let go, the best of them, so free agency is not all goodbyes.
	if (G.phase === "fa") for (const p of G.players.filter((x) => x.tid === -1 && x.prevTid === me && x.ovr >= 60).sort((a, b) => b.ovr - a.ovr).slice(0, 2)) add(p, "gone", "you let him go in free agency");
	return out;
}
const AD_lkKey = (fl) => `locker:${G.season}:${AD_lkWeek()}:${fl.map((f) => f.p.id + f.trig).join(".")}`;
const AD_PT = { "-1": "Fewer minutes", 0: "Coach decides", 1: "More minutes" };
AIF.locker = (key) => {
	const fl = AD_lkFlags(); if (!fl.length || AD_lkKey(fl) !== key) return null;
	const me = AD_me(), lineup = sortRoster(me);
	return { ...AD_teamFacts(), players: fl.map(({ p, trig, why }) => {
		const st = p.ls && p.ls[0] && (off() || !p.s[0]) ? p.ls : p.s, gp = st && st[0], mine = p.tid === me;
		const games = gameLog(p.id).slice(0, 3).map(({ gm, side, r }) => `${r[2]} pts ${r[3]} reb ${r[4]} ast in ${r[1]} min ${side === 0 ? "vs" : "at"} ${team(side === 0 ? gm.a : gm.h).ab}`);
		return { id: p.id, n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, ...(mine ? { sal: p.sal, exp: p.exp } : {}), why, wontResign: trig === "wont",
			...(gp ? { mpg: AD_r1(st[1] / gp), ppg: AD_r1(st[2] / gp) } : {}), slot: mine ? lineup.indexOf(p) + 1 : null, pt: mine ? AD_PT[p.pt || 0] : "not on your team",
			mood: mine ? mood(p).f.map(([w]) => w) : [], games, style: styleOf(p).map(([l]) => l) };
	}) };
};
// Claude's messages, checked: only players in this batch, one each, cut to 400 characters.
function AD_lkMsgs(key) {
	const r = AI[key], fl = AD_LK.batch[key]; if (!r || r.st !== "done" || !fl) return null;
	const ids = new Set(fl.map((f) => f.p.id)), out = {};
	for (const m of (r.data && Array.isArray(r.data.messages) ? r.data.messages : [])) { const id = Number(m && m.id); if (ids.has(id) && !out[id] && typeof m.text === "string" && m.text.trim()) out[id] = AD_cut(m.text, 400); }
	return out;
}
const AD_LKB = {
	wont: [["shop", "See what teams would give"], ["page", "Open his page"], ["ok", "Understood"]],
	minutes: [["more", "Give him more minutes"], ["keep", "Keep his role"], ["shop", "See what teams would give"]],
	inj: [["ok", "Wish him a quick recovery"], ["page", "Open his page"]],
	devup: [["more", "Give him more minutes"], ["keep", "Keep his role"]],
	devdown: [["less", "Give him fewer minutes"], ["keep", "Keep his role"]],
	contract: [["keep", "Keep his role"], ["shop", "See what teams would give"]],
	pick: [["more", "Promise him minutes"], ["coach", "Let the coach decide"]],
	gone: [["page", "Open his page"], ["ok", "Wish him well"]],
};
// The game's own reply buttons for one player, only the ones that can work right now.
function AD_lkBtns(p, trig) {
	const mine = p.tid === AD_me();
	return (AD_LKB[trig] || []).filter(([k]) => (k === "shop" ? mine && !tradeShut() && AD_live(p) : ["more", "less", "coach"].includes(k) ? mine : true));
}
ACTS.adlkopen = (d) => { const id = +d.id; AD_LK.open = AD_LK.open === id ? -1 : id; };
ACTS.adlk = (d) => {
	const p = byId(+d.id), trig = d.t, b = p && (AD_LKB[trig] || []).find(([k]) => k === d.k); if (!p || !b) return;
	AD_LK.ans[p.id + ":" + trig] = b[1]; AD_lkCool(p.id, trig); AD_lkSave();
	const pt = { more: 1, less: -1, coach: 0 }[d.k];
	if (pt != null && p.tid === AD_me()) { p.pt = pt; save(); toast(`${p.n}: playing time set to ${AD_PT[pt]}.`); return false; }
	if (d.k === "keep") { toast(`You kept ${p.n}'s role as it is.`); return false; }
	if (d.k === "page") { UI.sheet = { k: "player", id: p.id }; return; }
	if (d.k === "shop" && p.tid === AD_me() && !tradeShut()) {
		UI.tradeA = [p.id]; UI.tradePA = []; UI.tradeB = []; UI.tradePB = []; UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null;
		act("shop", {}, null); window.scrollTo(0, 0); return false;
	}
};
addHomeCard("locker", 20, () => {
	if (!G) return null;
	const fl = AD_lkFlags(); if (!fl.length) return null;
	const key = AD_lkKey(fl); AD_LK.batch[key] = fl; if (AD_LK.lastKey !== key) { AD_LK.lastKey = key; AD_LK.open = null; }
	const msgs = AD_lkMsgs(key);
	if (msgs && AD_LK.open == null) AD_LK.open = (fl.find((f) => msgs[f.p.id]) || fl[0]).p.id;
	const rows = fl.map(({ p, trig, why }) => {
		const open = AD_LK.open === p.id, ans = AD_LK.ans[p.id + ":" + trig], msg = msgs && msgs[p.id];
		return `<div class="adlk"><div class="adlkrow"><span><button class="linkbtn" data-a="player" data-id="${p.id}">${esc(p.n)}</button><span class="sub">${esc(why)}</span></span><button class="btn alt adlkbtn" data-a="adlkopen" data-id="${p.id}" aria-expanded="${open}">${open ? "Close" : msg ? "Read" : "Reply"}</button></div>
		${open ? `<div class="adlkmsg">${msg ? `<p>${esc(msg)}</p><p class="note">Written by Claude in his voice, from the game's reason.</p>` : msgs ? AD_note("No message from him this time.") : ""}${ans ? AD_note(`You answered: ${esc(ans)}.`) : `<div class="adbtns">${AD_lkBtns(p, trig).map(([k, l]) => `<button class="btn alt" data-a="adlk" data-id="${p.id}" data-t="${trig}" data-k="${k}">${esc(l)}</button>`).join("")}</div>`}</div>` : ""}</div>`;
	}).join("");
	const want = fl.length === 1 ? "One player wants a word" : `${fl.length} players want a word`;
	return { title: "Locker room", cls: "adv", line: want + (fl.length <= 3 ? ": " + fl.map(({ p }) => esc(p.n)).join(", ") : ""), body: `<p class="note">${want}.</p>${rows}
	${aiBox(key, { btn: "Read their messages", about: "Claude writes each message from the game's reason. Your answers are the game's own buttons.", wait: "They're writing…", by: "Written by Claude from the game's reasons.", show: (r) => (AD_lkMsgs(key) && Object.keys(AD_lkMsgs(key)).length ? AD_note("Their messages are in. Open a name to read his.") : AD_unusable(key, "Those messages didn't fit, so the game left them out.")) })}` };
});
addSlot("ai-actions", (key, r) => {
	if (/^locker:/.test(key) && r && r.st === "done" && AD_LK.batch[key]) { const m = AD_lkMsgs(key) || {}; let n = 0; for (const f of AD_LK.batch[key]) if (m[f.p.id] && !AD_LK.cd[f.p.id + ":" + f.trig]) { AD_lkCool(f.p.id, f.trig); n++; } if (n) AD_lkSave(); }
	return "";
});

/* ---------- C23 owner: meet the owner ----------
   Office › Owner, under the owner's section (slot office-owner). A season review in the offseason (after ownerReview), a
   check-in during the season, and a meeting the owner asks for when the game sees an event: you traded away an 85+
   player (the trade hook; memory only, for two weeks), the team is in debt (broke()), or payroll is over the luxury tax
   line. Prose, streamed. Facts are the owner's Winning, Playoffs and Money scores, his mood label, the job rule, recent
   seasons, the books, ticket price against the fair price, the crowd, budgets, market, and goals the game picks from his
   lowest scores (or builder 3's owner goals when G.owner.goals exists). Three answer buttons close the meeting and change
   nothing. Keys: owner:<season>:review, owner:<season>:<phase>:<month>, owner:<season>:evt-<event>. */
const AD_OW = { evt: null, ans: {} };
on("load", () => { AD_OW.evt = null; AD_OW.ans = {}; });
on("trade", (e) => { if (!G || !e || !e.user) return; const star = (e.toB || []).map(byId).filter((p) => p && p.ovr >= 85).sort((a, b) => b.ovr - a.ovr)[0]; if (star) AD_OW.evt = { id: star.id, n: star.n, ovr: star.ovr, s: G.season, t: AD_lkT() }; });
function AD_owEvent() {
	const e = AD_OW.evt, me = AD_me(), pay = payroll(me), tax = TAXL();
	if (e && e.s === G.season && AD_lkT() - e.t <= 14) return { key: "star" + e.id, line: `The owner wants to talk about trading away ${e.n}.`, topic: `you traded away ${e.n}${hid() ? ", one of the league's stars" : `, a player rated ${e.ovr}`}` };
	if (broke()) return { key: "debt", line: "The owner wants to talk about the team's debt.", topic: `the team is ${money(-G.fin.cash)} in debt, so only minimum contracts are allowed until that changes` };
	if (tax < 1e8 && pay > tax) return { key: "tax", line: "The owner wants to talk about your payroll.", topic: `payroll is ${money(pay)}, ${money(pay - tax)} over the luxury tax line, which costs about ${money(1.5 * (pay - tax))} in tax after the season` };
	return null;
}
const AD_owKey = () => { const ev = AD_owEvent(); return ev ? `owner:${G.season}:evt-${ev.key}` : off() && G.owner.yrs > 0 ? `owner:${G.season}:review` : `owner:${G.season}:${G.phase}:${Math.floor((G.day || 0) / 30)}`; };
const AD_owLabel = (tot) => (tot < -2.5 ? "Furious" : tot < -1.5 ? "Losing patience" : tot < 0 ? "Wants to see more" : tot < 1.5 ? "Satisfied" : "Thrilled");
const AD_RES = ["missed the playoffs", "lost in the first round", "lost in the conference semifinals", "lost in the conference finals", "lost in the Finals", "won the title"];
// The job rule in words, as the season review applies it (with the front office's challenges when this build has them).
// When the owner's mood can cost the GM his job, by ownerReview's own rule (app.js): each review first counts the season
// (o.yrs + 1), then fires below -2.5 once that count reaches ownerGrace(). So with a grace of 3 the reviews after the
// first two seasons are safe and the one at the end of the third season can fire him. AD_safeReviews: safe reviews to come.
const AD_safeReviews = () => Math.max(0, AD_grace() - 1 - ((G.owner && G.owner.yrs) || 0));
const AD_jobWhen = () => {
	const g = AD_grace(), n = (G.owner && G.owner.yrs) || 0, nth = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh"][g - 1] || ORD(g);
	return g <= 1 ? `Any season review can fire the general manager (${n} review${n === 1 ? "" : "s"} done so far).` : `The owner's mood can cost the general manager his job from the season review at the end of his ${nth} season on (${n} review${n === 1 ? "" : "s"} done so far, so the next review ${AD_safeReviews() ? "cannot" : "can"} fire him).`;
};
const AD_jobRule = () => (G.god ? "Commissioner mode is on, so the general manager can't be fired." : `${AD_winNow() ? "This is a Win now job: if the team misses the playoffs, the general manager is fired at the season review. " : ""}${AD_jobWhen()} At such a review he is fired if the owner's total falls below -2.5; below -1.5 the owner's patience is running out. The owner scores winning, playoff results and money${G.owner.goals && Array.isArray(G.owner.goals.list) ? ", and whether the season's goals were met" : ""}.`);
// The front office's goal labels (F5) when this build has them; otherwise the same goals in plain words.
const AD_GOALL = { conf: "Reach the conference finals", finals: "Reach the Finals", po: "Make the playoffs", wins: "Win at least N games", young: "Give players 23 and under at least N% of the minutes", profit: "Turn a profit", tax: "Stay under the luxury tax line" };
const AD_goalText = (g) => { try { if (typeof goalLabel === "function") { const t = goalLabel(g); if (t) return t; } } catch (e) { /* plain words below */ } return g && AD_GOALL[g.k] ? AD_GOALL[g.k].replace("N", g.n != null ? g.n : "the set number of") : ""; };
// The goals the meeting is about: during the season, the owner's goals for this season when the front office has set
// them (G.owner.goals = { s, tid, list: [{ k, n }] }); in the offseason, next season's, which the game has not set yet,
// so they come from the owner's two lowest scores (older builds kept goals as a plain list).
function AD_ownerGoals() {
	const o = G.owner, gl = o.goals;
	if (gl && Array.isArray(gl.list) && gl.list.length && gl.s === G.season && (gl.tid == null || gl.tid === AD_me()) && !off()) { const l = gl.list.map(AD_goalText).filter(Boolean).slice(0, 3); if (l.length) return l; }
	if (Array.isArray(gl) && gl.length) return gl.map((g) => String((g && (g.t || g.text || g.label)) || g)).slice(0, 3);
	const t = team(AD_me()), last = (t.hist || [])[(t.hist || []).length - 1], h = G.fin.hist[0], tax = TAXL(), out = [];
	for (const [k] of [["w", o.w], ["p", o.p], ["m", o.m]].sort((a, b) => a[1] - b[1]).slice(0, 2)) {
		if (k === "w") out.push(!last || last[1] < last[2] ? "a winning record" : "win more games than last season");
		else if (k === "p") out.push(!last || !last[3] ? "make the playoffs" : last[3] >= 4 ? "get back to the Finals" : "go at least one round further in the playoffs");
		else out.push(broke() ? "get the team out of debt" : tax < 1e8 && payroll(AD_me()) > tax ? "get under the luxury tax line" : h && h.rev < h.exp ? "bring in more money than the team spends" : "keep making money");
	}
	return out;
}
AIF.owner = (key) => {
	if (!G.owner || key !== AD_owKey()) return null;
	const o = G.owner, tot = AD_owTot(o), t = team(AD_me()), ev = AD_owEvent(), f = G.fin, tax = TAXL(), mk = market();
	const rule = AD_jobRule();
	return { meeting: ev ? "the owner asked for this meeting" : /:review$/.test(key) ? "the season review" : "a check-in during the season", topic: ev ? ev.topic : "", goalsFor: off() ? "next" : "this",
		team: tFull(t), season: seasonName(G.season), when: nowText(), w: t.w, l: t.l, res: G.ures || "",
		owner: { w: AD_r1(o.w), p: AD_r1(o.p), m: AD_r1(o.m), ...(o.g != null ? { g: AD_r1(o.g) } : {}), total: AD_r1(tot), label: AD_owLabel(tot), yrs: o.yrs }, rule,
		seasons: (t.hist || []).slice(-3).reverse().map((x) => ({ s: seasonName(x[0]), w: x[1], l: x[2], res: AD_RES[x[3]] || "" })),
		books: (f.hist || []).slice(0, 3).map((x) => ({ s: seasonName(x.s), rev: AD_r1(x.rev), exp: AD_r1(x.exp), tax: AD_r1(x.tax || 0), cash: AD_r1(x.cash) })),
		cash: AD_r1(f.cash), broke: broke(), pay: AD_r1(payroll(t.tid)), cap: opt("cap"), tax: tax < 1e8 ? tax : 0,
		price: f.price, fair: fairPrice(), crowd: f.cur && f.cur.hg ? Math.round(f.cur.att / f.cur.hg) : 0,
		budgets: ["Coaching", "Medical staff", "Arena"].map((n, i) => ({ n, lv: f.lv[i] })), market: mk < .8 ? "small" : mk >= 1.3 ? "big" : "average", goals: AD_ownerGoals() };
};
const AD_OWA = [["later", "We're building for later"], ["now", "We're going for it now"], ["money", "I'll fix the money"]];
ACTS.adow = (d) => { const a = AD_OWA.find((x) => x[0] === d.v); if (a) AD_OW.ans[d.k] = a[1]; };
// The owner's words; the closing line with his goals stands out.
const AD_owShow = (r) => String(r.text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean).map((x) => (/^what i expect/i.test(x) ? `<p><strong>${esc(x)}</strong></p>` : `<p>${esc(x)}</p>`)).join("");
addSlot("office-owner", () => {
	if (!G || !G.owner) return "";
	const ev = AD_owEvent(), key = AD_owKey(), review = /:review$/.test(key);
	return `<section class="adv"><h2 class="d">Meet the owner</h2>${ev ? `<p class="bad"><b>${esc(ev.line)}</b></p>` : ""}${aiBox(key, { btn: ev ? "Meet with the owner" : review ? "Hear his season review" : "Meet with the owner", about: "Sends his Winning, Playoffs and Money scores, your results and the books to Claude, which speaks as the owner. His scores and your job are decided by the game.", wait: "The owner is on his way…", by: "Claude speaking as the owner. His scores are the game's; his words don't change them.", show: AD_owShow })}</section>`;
});
addSlot("ai-actions", (key) => {
	if (!/^owner:/.test(key)) return "";
	const a = AD_OW.ans[key];
	return a ? AD_note(`You told him: "${esc(a)}." Nothing in your league changed; your results will do the rest of the talking.`) : `<div class="adbtns">${AD_OWA.map(([k, l]) => `<button class="btn alt" data-a="adow" data-k="${esc(key)}" data-v="${k}">${esc(l)}</button>`).join("")}</div>${AD_note("Your answer ends the meeting. It doesn't change his scores.")}`;
});

/* ---------- C15 draftboard: build my draft board ----------
   Moves > Scouting before the draft and Moves > Draft during it (slot draft-top); hidden in fantasy drafts, with no
   class, and when you hold no pick in it. The game ranks the class with its scouts (scoutVal), labels the top 30 P1 to
   P30 (no names and no real-life draft slot go to Claude, and your own players go without names too) and works out the
   odds that each one is still there at each of your picks by playing the rest of the draft AD_DB_RUNS times with the
   computer teams' own rule (aiPick: .45 overall + .55 potential + a random 1.5 a pick; your own earlier picks too, the
   way "scouts pick for you" does). Claude ranks up to 10 for your team and names a first choice and backups for each of
   your picks ({ board: [{ label, why }], picks: [{ pick, take, then[] }], note }). The game maps labels back to
   players, drops unknown or repeated labels and picks that aren't yours, and shows only its own odds, the scouts' rank
   and who has gone. Only the draft's own buttons draft anyone. Kept in KEEP (kind adv-board, key = draft year), so a
   reload mid-draft keeps it without a new call. A board made before the lottery says so and offers a rebuild.
   Key: draftboard:<league id>:<draft year>:<build number>. */
const AD_DB_RUNS = 300;
const AD_DB = { n: {}, maps: {}, odds: { key: "", v: null }, asked: new Set(), saved: new Set(), fold: null, at: null };
on("load", () => { AD_DB.n = {}; AD_DB.maps = {}; AD_DB.odds = { key: "", v: null }; AD_DB.asked.clear(); AD_DB.saved.clear(); AD_DB.fold = null; AD_DB.at = null; });
// The draft the board is for: this season's during the season and the draft, next season's after it.
const AD_dbYear = () => (G.phase === "draft" ? G.season : G.season + (off() ? 1 : 0));
// The order as it stands: the real one during the draft; before it, the game's projection (worst record first, as
// pickVal ranks teams; once the playoff field is set, non-playoff teams first as startDraft orders them, lottery aside).
function AD_dbOrder() {
	const d = G.phase === "draft" ? G.draft : null;
	if (d && !d.fantasy) return { order: d.order.slice(), orig: (d.orig || d.order).slice(), n: d.n, from: d.i, real: true, lot: false };
	const y = AD_dbYear(), dp = (t) => (t.w + t.l ? pct(t) : .33), seeds = new Set(G.phase === "playoffs" && G.po ? G.po.seeds : []);
	let all;
	if (G.phase !== "regular" || G.day >= 15) all = G.teams.slice().sort((a, b) => dp(a) - dp(b) || (a.pf - a.pa) - (b.pf - b.pa));
	else { const r = allRatings(); all = G.teams.slice().sort((a, b) => r[a.tid] - r[b.tid]); }
	const r1 = seeds.size ? [...all.filter((t) => !seeds.has(t.tid)), ...all.filter((t) => seeds.has(t.tid))] : all;
	const own = (o, rd) => { const k = G.picks.find((x) => x.y === y && x.r === rd && x.o === o); return k ? k.t : o; };   // as startDraft: no record, the team keeps its pick
	return { order: [...r1.map((t) => own(t.tid, 1)), ...all.map((t) => own(t.tid, 2))], orig: [...r1, ...all].map((t) => t.tid), n: r1.length, from: 0, real: false, lot: opt("lot") !== "none" };
}
const AD_dbSlots = (o) => o.order.map((t, i) => (t === AD_me() && i >= o.from ? i : -1)).filter((i) => i >= 0);
// The game's odds: the rest of the draft played runs times with aiPick's rule, counting who is still there at each of
// your picks. Returns { slots: [pick index], at: Map(id -> [share still there at each slot]) }.
function AD_dbOdds(o, runs) {
	const ps = prospects(), base = ps.map((p) => .45 * p.ovr + .55 * p.pot), slots = AD_dbSlots(o), cnt = slots.map(() => new Float64Array(ps.length));
	if (slots.length && ps.length) {
		const last = slots[slots.length - 1], gone = new Uint8Array(ps.length);
		for (let r = 0; r < runs; r++) {
			gone.fill(0); let si = 0;
			for (let i = o.from; i <= last; i++) {
				if (i === slots[si]) { for (let j = 0; j < ps.length; j++) if (!gone[j]) cnt[si][j]++; si++; }
				let best = -1, bs = -Infinity;
				for (let j = 0; j < ps.length; j++) if (!gone[j]) { const v = base[j] + gauss() * 1.5; if (v > bs) { bs = v; best = j; } }
				if (best < 0) break; gone[best] = 1;
			}
		}
	}
	return { slots, at: new Map(ps.map((p, j) => [p.id, slots.map((_, s) => cnt[s][j] / runs)])) };
}
// Odds are worked out again only when a pick is made or the order or class changes, not on every render.
function AD_dbOddsNow() {
	const o = AD_dbOrder(), k = [G.id, AD_dbYear(), G.phase, o.from, o.order.join("."), prospects().length].join("|");
	if (AD_DB.odds.key !== k) { const t0 = performance.now(); AD_DB.odds = { key: k, v: { ...AD_dbOdds(o, AD_DB_RUNS), o, ms: Math.round(performance.now() - t0) } }; }
	return AD_DB.odds.v;
}
const AD_dbOn = () => !!G && !(G.phase === "draft" && G.draft && G.draft.fantasy) && prospects().length > 0 && AD_dbSlots(AD_dbOrder()).length > 0;
const AD_dbKey = () => { const y = AD_dbYear(); return `draftboard:${G.id}:${y}:${AD_DB.n[y] || 0}`; };
const AD_RULE_ROOKIE = "First-round picks sign four-year deals, from $6M a year for the first pick down to $1.5M for the last; second-round picks sign two-year minimum deals.";
AIF.draftboard = (key) => {
	const [, lid, ys] = key.split(":"); if (String(G.id) !== lid || +ys !== AD_dbYear() || !AD_dbOn()) return null;
	const od = AD_dbOddsNow(), o = od.o, P = poolInfo(), me = AD_me(), t = team(me), top = prospects().sort((a, b) => scoutVal(b) - scoutVal(a)).slice(0, 30);
	AD_DB.maps[key] = { map: top.map((p, i) => ["P" + (i + 1), p.id]), slots: od.slots.map((i) => i + 1), lot: !o.real && o.lot, real: o.real, made: Date.now() };
	let ident = ""; try { ident = identity(me, dayCtx()); } catch (e) { ident = ""; }
	const via = (i) => (o.orig[i] != null && o.orig[i] !== me ? team(o.orig[i]).ab : "");
	return { year: +ys, when: nowText(), real: o.real, lottery: !o.real && o.lot, team: tFull(t), w: t.w, l: t.l, ident, rookie: AD_RULE_ROOKIE, left: prospects().length, runs: AD_DB_RUNS,
		picks: od.slots.map((i) => ({ pick: i + 1, round: i < o.n ? 1 : 2, via: via(i) })),
		rlab: RLAB.map(([l]) => l),
		prospects: top.map((p, i) => { const rk = P.rank.get(p.id); return { label: "P" + (i + 1), pos: p.pos, ht: `${Math.floor(p.hgt / 12)} ft ${p.hgt % 12}`, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, rank: rk, proj: projLabel(rk), str: P.str(p), r: RLAB.map(([, k]) => (p.r[k] == null ? null : p.r[k])), odds: (od.at.get(p.id) || []).map((x) => Math.round(x * 100)) }; }),
		roster: sortRoster(me).map((p) => ({ pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, exp: p.exp, style: styleOf(p).map(([l]) => l).slice(0, 3) })) };
};
// Claude's board, checked: labels from the game's map only, each once, ten at most; picks only yours, with a first
// choice and up to two backups from the map (a bad first choice gives way to the first good backup).
function AD_dbPlan(key, r) {
	const m = AD_DB.maps[key], d = (r && r.data) || {}; if (!m) return null;
	const ids = new Map(m.map), lab = (x) => ids.get(String(x == null ? "" : x).trim().toUpperCase()), seen = new Set(), board = [];
	let bad = 0;
	for (const x of Array.isArray(d.board) ? d.board : []) { const id = lab(x && x.label); if (id == null || seen.has(id)) { bad++; continue; } seen.add(id); board.push({ id, why: AD_cut(x && x.why, 200) }); if (board.length === 10) break; }
	const picks = [], done = new Set();
	for (const x of Array.isArray(d.picks) ? d.picks : []) {
		const n = Number(x && x.pick); if (!Number.isInteger(n) || !m.slots.includes(n) || done.has(n)) { bad++; continue; }
		const ch = [x.take, ...(Array.isArray(x.then) ? x.then : [])].map(lab).filter((id, i, a) => id != null && a.indexOf(id) === i).slice(0, 3);
		if (!ch.length) { bad++; continue; } done.add(n); picks.push({ n, ch });
	}
	return { board, picks: picks.sort((a, b) => a.n - b.n), bad, note: AD_cut(d.note, 240), m };
}
// Where a prospect on the board stands now, in the game's words.
function AD_dbStatus(p, od, n) {
	const me = AD_me();
	if (p.tid === -2) { const s = od.slots.indexOf(n - 1), v = s >= 0 ? (od.at.get(p.id) || [])[s] : null; return { live: true, v, t: v == null ? "" : `${Math.round(v * 100)}% chance he's still there at #${n}` }; }
	const x = G.draft && G.draft.log ? G.draft.log.find((e) => e.name === p.n && e.tid === p.tid) : null;
	if (p.tid === me) return { live: false, t: x ? `you took him at #${x.n}` : "on your team" };
	if (p.tid >= 0) return { live: false, t: x ? `went #${x.n} to ${team(p.tid).ab}` : `went to ${team(p.tid).ab}` };
	return { live: false, t: "went undrafted" };
}
function AD_dbShow(key, r) {
	const pl = AD_dbPlan(key, r); if (!pl) return AD_unusable(key, "This board is out of date. Build it again.");
	if (!pl.board.length && !pl.picks.length) return AD_unusable(key, "Claude's board didn't match the game's list of prospects, so nothing is shown.");
	const od = AD_dbOddsNow(), next = od.slots.length ? od.slots[0] + 1 : null, me = AD_me(), d = G.phase === "draft" ? G.draft : null, onClock = !!d && !d.fantasy && d.order[d.i] === me;
	const P = poolInfo(), now = od.slots.map((i) => i + 1), moved = pl.m.slots.join(",") !== [...pl.m.slots.filter((n) => d && n <= d.i), ...now].join(",");
	const nm = (p) => `<button class="linkbtn" data-a="player" data-id="${p.id}">${esc(p.n)}</button>`;
	const first = pl.board.map((x) => byId(x.id)).find((p) => p && p.tid === -2);
	const rows = pl.board.map((x, i) => {
		const p = byId(x.id); if (!p) return "";
		const s = AD_dbStatus(p, od, next), rk = p.tid === -2 ? P.rank.get(p.id) : null;
		return `<div class="addb${s.live ? "" : " gone"}${onClock && p === first ? " me" : ""}"><strong>${i + 1}.</strong> ${nm(p)} <span class="sub" style="display:inline">${esc(p.pos)} · ${ovrIn2(p)}${rk ? ` · scouts' #${rk}` : ""}</span>${s.t ? `<span class="sub">${esc(s.t)}</span>` : ""}${x.why ? `<span class="adwhy">${esc(x.why)}</span>` : ""}</div>`;
	}).join("");
	const plan = pl.picks.map(({ n, ch }) => {
		const ps = ch.map(byId).filter(Boolean), mark = (p) => (p.tid === -2 ? nm(p) : `<s>${esc(p.n)}</s> <span class="sub" style="display:inline">(${esc(AD_dbStatus(p, od, n).t)})</span>`);
		const made = !!d && n <= d.i, x = made && d.log ? d.log.find((e) => e.n === n) : null;
		return `<p>${made ? `<s>At #${n}</s> <span class="sub" style="display:inline">${x ? `you took ${esc(x.name)}` : "made"}</span>` : `<strong>At #${n}:</strong> take ${ps.length ? mark(ps[0]) : "nobody"}${ps.length > 1 ? `; if he's gone, ${ps.slice(1).map(mark).join(", then ")}` : ""}.`}</p>`;
	}).join("");
	const clock = onClock && first ? `<div class="adbtns"><button class="btn go" data-a="draft" data-id="${first.id}">Draft ${esc(first.n)} with pick #${d.i + 1}</button></div>${AD_note("The first name still on your board. The draft's own buttons below work as before.")}` : "";
	const lotNote = pl.m.lot && G.phase === "draft" ? "Made before the lottery: your picks may have moved." : moved ? "Your picks have changed since this board was made." : "";
	return `${clock}<p class="note"><strong>Your board</strong>${next ? ` · the odds are for your next pick, #${next}, from ${AD_DB_RUNS} run-throughs of the draft by the game` : ""}</p><div class="adbd">${rows}</div>
	${plan ? `<p class="note" style="margin-top:10px"><strong>Your picks</strong></p>${plan}` : ""}${pl.note ? `<p>${esc(pl.note)}</p>` : ""}
	${pl.bad ? AD_note(`${pl.bad} of Claude's entries named prospects or picks that aren't on the game's list and ${pl.bad === 1 ? "was" : "were"} left out.`) : ""}
	${lotNote ? AD_note(`<strong>${lotNote}</strong>`) : ""}<button class="btn alt" data-a="adbdagain">${lotNote ? "Build it again now" : "Build it again"}</button>`;
}
// A board from an earlier visit (KEEP), without asking Claude again.
function AD_dbSeed() {
	const y = AD_dbYear(), tag = `${G.id}|${y}`; if (AD_DB.asked.has(tag)) return; AD_DB.asked.add(tag);
	Promise.resolve(KEEP.get("adv-board", String(y))).then((v) => {
		if (!v || typeof v.key !== "string" || !v.m || !Array.isArray(v.m.map) || !v.data || AD_dbYear() !== y || String(G.id) !== v.key.split(":")[1]) return;
		const n = +v.key.split(":")[3] || 0; if ((AD_DB.n[y] || 0) > n) return;
		AD_DB.n[y] = n; AD_DB.maps[v.key] = v.m; AD_DB.saved.add(v.key);
		if (!AI[v.key]) AI[v.key] = { st: "done", data: v.data };
		renderKeepTyping();
	}).catch((e) => featureFailed("advisors draft board keep", e));
}
ACTS.adbdagain = () => { const y = AD_dbYear(); AD_DB.n[y] = (AD_DB.n[y] || 0) + 1; AD_DB.fold = null; aiFetch(AD_dbKey()); };
// Once the draft is under way (a pick made since the board or plan was built, or since the draft began), a finished
// board and summer plan shrink to one line each by default, so the draft's own buttons stay near the top of the screen
// (verify-aiplumb); Show opens them again, and the player's own Show or Hide holds for the visit. at: the pick number
// the draft was at when it was built in this visit (null: built in an earlier visit). Only a board or plan already
// drawn whole once (saved: kept, or read back from an earlier visit) and one the game could use ever shrinks: one just
// written in the middle of the draft is shown whole (and kept) until the next pick (recheck-aiplumb).
const AD_draftMoving = (at) => G.phase === "draft" && !!G.draft && !G.draft.fantasy && G.draft.i > Math.max(0, at == null ? 0 : at);
const AD_draftAt = () => (G.phase === "draft" && G.draft ? G.draft.i : -1);
const AD_dbFolded = () => (AD_DB.fold != null ? AD_DB.fold : AD_draftMoving(AD_DB.at));
ACTS.adbdfold = () => { AD_DB.fold = !AD_dbFolded(); };
addSlot("draft-top", (live) => {
	if (!AD_dbOn()) return "";
	AD_dbSeed();
	const key = AD_dbKey(), r = AI[key], done = r && r.st === "done", pl = done ? AD_dbPlan(key, r) : null, ok = !!pl && (pl.board.length > 0 || pl.picks.length > 0);
	const fold = ok && AD_DB.saved.has(key) && AD_dbFolded(), head = `<h2 class="d">Your draft board${ok && !fold ? ` <button class="linkbtn" style="font-size:14px" data-a="adbdfold">Hide</button>` : ""}</h2>`;
	if (fold) {
		const first = pl.board.map((x) => byId(x.id)).find((p) => p && p.tid === -2), d = G.phase === "draft" ? G.draft : null, clock = !!d && !d.fantasy && d.order[d.i] === AD_me();
		return `<section class="adv">${head}<p class="note">${first ? `Best left on your board: <strong>${esc(first.n)}</strong>.` : "Nobody on your board is left."}</p>${clock && first ? `<div class="adbtns"><button class="btn go" data-a="draft" data-id="${first.id}">Draft ${esc(first.n)} with pick #${d.i + 1}</button></div>` : ""}<p><button class="linkbtn" data-a="adbdfold">Show the whole board</button></p></section>`;
	}
	return `<section class="adv">${head}${aiBox(key, { btn: "Build my draft board", about: `Your scouts rank the class and the game works out the odds that each prospect is still there at your picks. Claude sees ${hid() ? "what your scouts think of them" : "their ratings"} but not their names, ranks the ones that fit your team and names a first choice and backups for each pick.${live ? "" : " A board built before the draft lottery may need building again once the order is set."}`, wait: "Your scouts are meeting…", by: "Claude ranked these from the game's ratings and your needs. The odds, ranks and picks are the game's. Kept for this draft.", show: (x) => AD_dbShow(key, x) })}</section>`;
});
// The board's word on a prospect's page.
addSlot("player-top", (p) => {
	if (!p || p.tid !== -2 || !AD_dbOn()) return "";
	const key = AD_dbKey(), r = AI[key]; if (!r || r.st !== "done") return "";
	const pl = AD_dbPlan(key, r); if (!pl) return "";
	const i = pl.board.findIndex((x) => x.id === p.id), fc = pl.picks.filter((x) => x.ch[0] === p.id).map((x) => "#" + x.n);
	if (i < 0 && !fc.length) return "";
	return `<p class="note adv"><strong>On your draft board: ${i >= 0 ? `number ${i + 1}` : "a backup"}${fc.length ? `, Claude's first choice at ${fc.join(" and ")}` : ""}.</strong></p>`;
});
addSlot("ai-actions", (key, r) => {
	if (!/^draftboard:/.test(key) || !r || !r.data || AD_DB.saved.has(key) || !AD_DB.maps[key]) return "";
	AD_DB.saved.add(key); AD_DB.at = AD_draftAt();   // built in this visit: whole until the next pick
	Promise.resolve(KEEP.put("adv-board", key.split(":")[2], { key, m: AD_DB.maps[key], data: r.data, made: Date.now() })).catch((e) => featureFailed("advisors draft board keep", e));
	return "";
});

/* ---------- C19 deadline: buy, sell or hold? ----------
   A "Trade deadline" card on Home (slot home-top) in the regular season from AD_DL_DAYS days before the deadline until
   trading shuts. With no deadline set in this league, the game's own stand-in (DL(): three days before the end) is used.
   The game works out every number: seed, games behind or ahead of the playoff and play-in lines, point difference,
   team rating rank, the remaining schedule's strength, days left, injuries, expiring contracts, picks, the owner's
   patience and the job rule. Claude answers { stance: buy | sell | hold, headline, why, moves: [{ kind: get | shop |
   keep, id, position, note }] }. The game checks the stance and every move (shop / keep: your player with a live
   contract; get: a player on another team with a live contract, or a position), drops the rest and turns each move into
   a button for its own tools: Shop him to every team, Keep him (marked "won't trade" in Find me a trade), the game's
   own price for a target (the "What would it take?" search on a copy) with Load this trade, or Find me a trade for a
   position. No trade happens from here. Key: deadline:<season>:<week>. */
const AD_DL_DAYS = 21;
const AD_DL = { open: false, price: {} };
on("load", () => { AD_DL.open = false; AD_DL.price = {}; });
const AD_dlDay = () => DL();
const AD_dlOn = () => !!G && G.phase === "regular" && !tradeShut() && G.day < AD_dlDay() && G.day >= AD_dlDay() - AD_DL_DAYS;
const AD_dlKey = () => `deadline:${G.season}:${Math.floor(G.day / 7)}`;
const AD_gb = (a, b) => ((b.w - a.w) + (a.l - b.l)) / 2;
// The race as the game sees it: seed, the lines and the gaps to them.
function AD_race() {
	const t = team(AD_me()), st = standings(t.cid), seed = st.indexOf(t) + 1, pot = opt("pot");
	const pin = pot === 8 && (opt("playin") === "on" || (opt("playin") === "auto" && (G.season >= 2021 || G.fake))) && st.length >= 10, sure = pin ? 6 : pot;
	const line = (n) => st[n - 1], gp = t.w + t.l, out = { seed, sure, pin, conf: t.cid ? "West" : "East", gp, left: Math.max(0, NG() - gp) };
	if (seed <= sure) out.ahead = st[sure] ? AD_r1(AD_gb(st[sure], t)) : null; else out.behind = AD_r1(AD_gb(t, line(sure)));
	if (pin) { if (seed <= 10) out.aheadPin = st[10] ? AD_r1(AD_gb(st[10], t)) : null; else out.behindPin = AD_r1(AD_gb(t, line(10))); }
	return out;
}
const AD_raceText = (x) => {
	const parts = [`${ORD(x.seed)} in the ${x.conf}`];
	if (x.ahead != null) parts.push(`${x.ahead} game${x.ahead === 1 ? "" : "s"} ahead of ${ORD(x.sure + 1)}${x.pin ? " (the play-in)" : " (out of the playoffs)"}`);
	if (x.behind != null) parts.push(`${x.behind} game${x.behind === 1 ? "" : "s"} behind ${ORD(x.sure)}${x.pin ? " (the last seed without the play-in)" : " (the last playoff seed)"}`);
	if (x.behindPin != null) parts.push(`${x.behindPin} game${x.behindPin === 1 ? "" : "s"} behind 10th (the last play-in spot)`);
	else if (x.aheadPin != null && x.seed > x.sure) parts.push(`${x.aheadPin} game${x.aheadPin === 1 ? "" : "s"} ahead of 11th`);
	return parts.join(" · ");
};
// The strength of the rest of the schedule: the average team rating of the opponents left (league average 50).
function AD_rest() {
	const me = AD_me(), r = allRatings(), opp = [];
	for (let d = G.day; d < G.sched.length; d++) for (const [h, a] of G.sched[d] || []) if (h === me || a === me) opp.push(r[h === me ? a : h]);
	return { n: opp.length, avg: opp.length ? Math.round(opp.reduce((s, v) => s + v, 0) / opp.length) : null, rank: r.filter((v) => v > r[me]).length + 1 };
}
AIF.deadline = (key) => {
	if (key !== AD_dlKey() || !AD_dlOn()) return null;
	const me = AD_me(), t = team(me), race = AD_race(), rest = AD_rest(), o = G.owner, tot = AD_owTot(o), tax = TAXL(), mine = sortRoster(me), cy = capYear();
	const starters = mine.filter((p) => !p.inj).slice(0, 5), bar = starters.length ? Math.min(...starters.map((p) => p.ovr)) : 60;
	const sellers = new Set(standings().slice(-Math.ceil(G.teams.length / 3)).map((x) => x.tid));
	return { season: seasonName(G.season), when: nowText(), team: tFull(t), w: t.w, l: t.l, race, raceText: AD_raceText(race), diff: race.gp ? AD_r1((t.pf - t.pa) / race.gp) : 0,
		rating: teamRating(me), ratingRank: rest.rank, teams: G.teams.length, rest: { games: rest.n, avg: rest.avg }, days: AD_dlDay() - G.day, real: !!opt("deadline"),
		lottery: opt("lot") === "none" ? "no lottery: the worst record picks first" : opt("lot") === "flat" ? "a lottery with even odds for the top three picks" : "a lottery for the top three picks, worse records get better odds",
		owner: { w: AD_r1(o.w), p: AD_r1(o.p), m: AD_r1(o.m), ...(o.g != null ? { g: AD_r1(o.g) } : {}), total: AD_r1(tot), label: AD_owLabel(tot), yrs: o.yrs }, rule: AD_jobRule(),
		cash: AD_r1(G.fin.cash), broke: broke(), pay: AD_r1(payroll(me)), cap: opt("cap"), tax: tax < 1e8 ? tax : 0, rules: AD_rules(),
		roster: mine.map((p) => ({ id: p.id, ...AD_pp(p.id), inj: p.inj ? `${p.inj} games (${p.injN || "injury"})` : "", value: AD_r1(asset(p)), expiring: p.exp === cy && !p.ext })),
		picks: tradablePicks(me).map((k) => ({ l: pkLabel(k), v: AD_r1(pickVal(k)) })),
		targets: G.players.filter((p) => p.tid >= 0 && p.tid !== me && sellers.has(p.tid) && AD_live(p) && age(p) >= 24 && (p.inj || 0) <= 10 && p.ovr >= bar - 2).sort((a, b) => b.ovr - a.ovr).slice(0, 12)
			.map((p) => ({ id: p.id, ...AD_pp(p.id), team: team(p.tid).ab, rec: `${team(p.tid).w}-${team(p.tid).l}`, value: AD_r1(asset(p)) })) };
};
const AD_STANCE = { buy: ["Buy", "add help for this season's run"], sell: ["Sell", "trade veterans for youth and picks"], hold: ["Hold", "stand pat and let this roster play it out"] };
// Claude's moves, checked against the league as it is now.
function AD_dlMoves(r) {
	const d = (r && r.data) || {}, me = AD_me(), out = []; let bad = 0;
	for (const m of Array.isArray(d.moves) ? d.moves : []) {
		const kind = m && m.kind, id = m && Number.isInteger(m.id) ? m.id : null, p = id != null ? byId(id) : null, pos = m && ["G", "F", "C"].includes(m.position) ? m.position : "", note = AD_cut(m && m.note, 200);
		if ((kind === "shop" || kind === "keep") && p && p.tid === me && AD_live(p)) out.push({ kind, p, note });
		else if (kind === "get" && p && p.tid >= 0 && p.tid !== me && AD_live(p)) out.push({ kind, p, note });
		else if (kind === "get" && id == null && pos) out.push({ kind, pos, note });
		else { bad++; continue; }
		if (out.length === 3) break;
	}
	return { out, bad };
}
// The game's own price for a target: the "What would it take?" search on a copy (never sending anyone as good as
// him, nor a player marked as not for trade), once a day per target.
function AD_dlPrice(p) {
	const k = `${p.id}:${G.day}:${[...AD_TF.keep].join(".")}`;
	if (!(k in AD_DL.price)) AD_DL.price[k] = AD_buy({ tid: p.tid, A: [], B: [p.id], PA: [], PB: [] }, (q) => q.ovr < p.ovr, new Set(AD_TF.keep));
	return AD_DL.price[k];
}
function AD_dlShow(key, r) {
	const d = (r && r.data) || {}, st = AD_STANCE[d.stance];
	if (!st) return AD_unusable(key, "Claude's answer wasn't buy, sell or hold, so the game left it out.");
	const race = AD_race(), rest = AD_rest(), { out, bad } = AD_dlMoves(r), o = G.owner, tot = AD_owTot(o), days = AD_dlDay() - G.day;
	const facts = `${AD_raceText(race)} · ${hid() ? "roster strength, by your scouts," : "team rating"} ${ORD(rest.rank)} of ${G.teams.length} · ${days} day${days === 1 ? "" : "s"} to the ${opt("deadline") ? "deadline" : "last trading days"}${rest.avg != null ? ` · ${rest.n} games left${hid() ? "" : ` against teams rated ${rest.avg} on average (the league average is 50)`}` : ""}`;
	const moves = out.map((m, i) => {
		const n = m.note ? `<p>${esc(m.note)}</p>` : "";
		if (m.kind === "shop") return `<div class="adcard"><p class="adhead"><strong>Shop ${plink(m.p.id, m.p.n)}</strong> <span class="sub" style="display:inline">${esc(m.p.pos)} · ${ovrIn(m.p)} · ${money(m.p.sal)} to ${m.p.exp}</span></p>${n}<button class="btn alt" data-a="addlshop" data-id="${m.p.id}">See what every team would give</button></div>`;
		if (m.kind === "keep") return `<div class="adcard"><p class="adhead"><strong>Keep ${plink(m.p.id, m.p.n)}</strong> <span class="sub" style="display:inline">${esc(m.p.pos)} · ${ovrIn(m.p)}</span></p>${n}${AD_TF.keep.has(m.p.id) ? AD_note("Marked as not for trade in Find me a trade.") : `<button class="btn alt" data-a="addlkeep" data-id="${m.p.id}">Mark him as not for trade</button>`}</div>`;
		if (m.pos) return `<div class="adcard"><p class="adhead"><strong>Look for ${esc(AD_POSL.find((x) => x[0] === m.pos)[1].toLowerCase())}</strong></p>${n}<button class="btn alt" data-a="addlfind" data-k="${m.pos}" data-g="${d.stance === "sell" ? "young" : "now"}">Find me a trade for one</button></div>`;
		const deal = AD_dlPrice(m.p), j = deal ? AD_judge(deal) : null, t = team(m.p.tid);
		return `<div class="adcard"><p class="adhead"><strong>Get ${plink(m.p.id, m.p.n)}</strong> <span class="sub" style="display:inline">${esc(m.p.pos)} · ${ovrIn(m.p)} · ${money(m.p.sal)} to ${m.p.exp} · ${esc(t.ab)} ${t.w}–${t.l}</span></p>${n}
		${deal && j && j.ok ? `<p><span class="adl">The game's price</span>${AD_side(deal.A, deal.PA)}</p><p class="good"><strong>The game says: ${esc(j.msg)}</strong></p><button class="btn go" data-a="addlload" data-k="${esc(key)}" data-i="${i}">Load this trade</button>` : `${AD_note("Nothing you have gets this done right now, by the game's numbers.")}<button class="btn alt" data-a="addltick" data-id="${m.p.id}">Open the trade screen with him picked</button>`}</div>`;
	}).join("");
	return `<p class="adstance"><strong>${st[0]}: ${esc(st[1])}</strong></p>${d.headline ? `<p><strong>${esc(AD_cut(d.headline, 160))}</strong></p>` : ""}${d.why ? `<p>${esc(AD_cut(d.why, 900))}</p>` : ""}
	<p class="note">${esc(facts)}. Owner: ${esc(AD_owLabel(tot))} (${AD_sgn(AD_r1(tot))}${G.god ? ", commissioner mode" : `${AD_winNow() ? ", fires you if you miss the playoffs (Win now)" : ""}${AD_safeReviews() ? `, can't fire you over his mood at this season's review${AD_safeReviews() > 1 ? ` or the next ${AD_safeReviews() === 2 ? "one" : `${["", "", "", "two", "three", "four", "five", "six"][AD_safeReviews()] || AD_safeReviews() - 1} reviews`}` : ""}` : ", can fire you at this season's review if he stays below -2.5"}`}).</p>
	${moves}${bad ? AD_note(`${bad} of Claude's moves named players or moves the game couldn't use and ${bad === 1 ? "was" : "were"} left out.`) : ""}`;
}
ACTS.addlshop = (d) => { const p = byId(+d.id); if (!p || p.tid !== AD_me() || tradeShut() || !AD_live(p)) return; UI.tradeA = [p.id]; UI.tradePA = []; UI.tradeB = []; UI.tradePB = []; UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null; act("shop", {}, null); window.scrollTo(0, 0); return false; };
ACTS.addlkeep = (d) => { const p = byId(+d.id); if (!p || p.tid !== AD_me()) return; AD_TF.keep.add(p.id); toast(`${p.n} is marked as not for trade in Find me a trade.`); };
ACTS.addlfind = (d) => { if (tradeShut()) return; AD_TF.open = true; AD_TF.goal = d.g === "young" ? "young" : "now"; AD_TF.pos = ["G", "F", "C"].includes(d.k) ? d.k : ""; AD_TF.msg = ""; UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null; window.scrollTo(0, 0); };
ACTS.addltick = (d) => { const p = byId(+d.id); if (!p || p.tid < 0 || p.tid === AD_me() || tradeShut()) return; UI.tradeTid = p.tid; UI.tradeA = []; UI.tradePA = []; UI.tradeB = [p.id]; UI.tradePB = []; UI.block = null; UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null; toast(`${p.n} is picked. Add what you'd send, or tap What would it take?`); window.scrollTo(0, 0); };
ACTS.addlload = (d) => {
	const m = AD_dlMoves(AI[d.k]).out[+d.i], deal = m && m.p ? AD_dlPrice(m.p) : null; if (!deal) return;
	const j = AD_judge(deal); if (!j.ok) { toast(j.msg); return false; }
	UI.tradeTid = deal.tid; UI.tradeA = deal.A.slice(); UI.tradeB = deal.B.slice(); UI.tradePA = deal.PA.slice(); UI.tradePB = deal.PB.slice(); UI.block = null; UI.tab = "moves"; UI.moves = "trade"; UI.sheet = null;
	toast(`Loaded the deal for ${m.p.n}. Check it, then tap Make this trade.`); window.scrollTo(0, 0);
};
ACTS.addlopen = () => { AD_DL.open = !AD_DL.open; };
addHomeCard("deadline", 30, () => {
	if (!AD_dlOn()) return null;
	const key = AD_dlKey(), r = AI[key], days = AD_dlDay() - G.day, when = `${days} day${days === 1 ? "" : "s"} ${opt("deadline") ? "to the trade deadline" : "of trading left"}`;
	const card = (body) => ({ title: "Trade deadline", small: when, cls: "adv", line: r && r.st === "done" ? "Your front office has answered" : "Buy, sell or hold?", body });
	if (!AD_DL.open && !r) return card('<button class="btn alt" data-a="addlopen">Buy, sell or hold?</button>');
	return card(`${aiBox(key, { btn: "Ask your front office", about: "Sends the standings race, your schedule, injuries, contracts, picks and the owner's mood, all worked out by the game, to Claude, which says whether to buy, sell or stand pat and suggests up to three moves. Each move opens the game's own trade tools; nothing is traded from here.", wait: "Looking at the standings…", by: "Claude's call, from the game's numbers. Every move is checked by the game; prices and verdicts are the game's.", show: (x) => AD_dlShow(key, x) })}`);
});

/* ---------- C20 fashop: spend my cap room ----------
   Moves > Free agents (slot fa-top), in free agency and during the season (signing is shut while re-signing). The game
   prices the market: the best 30 free agents (and the best few at each position) with his price for every length he
   would take (askFor), whether you could sign him at that length now (canSignAt), how many other teams have room for him
   and the game's chance another team signs him today (aiFreeAgencyDay's rule). Claude builds up to three shopping lists
   and names who can wait ({ lists: [{ name, signings: [{ id, years }], why }], wait: [{ id, why }], note }). The game
   prices every list with askFor and signs it on paper in order with canSignAt's rules (room shrinks after each
   signing, minimum deals allowed over the cap, the roster limit, the debt and hard-cap rules), shows only its own
   totals, room left and team rating after, marks what doesn't fit ("$2.1M short"), and re-checks every name on every
   render ("signed with MIA"). Signing is the game's own Sign button. Key: fashop:<season>:<phase>:<day>. */
const AD_FA_N = 30;
const AD_FA = { pools: {} };   // key -> the ids of the free agents the game sent
on("load", () => { AD_FA.pools = {}; });
const AD_faOn = () => !!G && (G.phase === "fa" || G.phase === "regular") && G.players.some((p) => p.tid === -1 && p.ask != null);
const AD_faKey = () => `fashop:${G.season}:${G.phase}:${G.phase === "fa" ? G.faDay || 0 : G.day}`;
const AD_yMax = (p) => (age(p) + (off() ? 1 : 0) >= 32 ? 2 : 4);
// The game's chance another team signs him today: the engine's own day of free agency (aiDay: a chance by rating,
// faDayOdds, if some computer team wants him by aiWants: it can pay him, has a spot or a player it would let go, and is
// not keeping its over-the-cap signing for a better player, faHold). During the season teams only sign to fill a roster.
function AD_faOdds(p) {
	if (G.phase !== "fa") return { pct: 0, teams: 0 };
	const hold = faHold(), c = withRosters(() => G.teams.filter((t) => t.tid !== AD_me() && aiWants(t, p, hold)));
	return { pct: c.length ? Math.round(faDayOdds(p) * 100) : 0, teams: c.length };
}
// How his price moves while he is unsigned, as the game's contract box says it (faDropPct).
const AD_dropText = (p) => { const d = faDropPct(p); return d >= 5 ? `no team can pay what he asks, so his price drops about ${d}% a day until one can` : d > 0 ? `his price drops about ${d}% a day` : "he already asks the minimum"; };
const AD_dropLine = (p) => { const d = faDropPct(p), t = AD_dropText(p); return (d > 0 && d < 5 ? t + " while he is unsigned" : t).replace(/^./, (c) => c.toUpperCase()); };
const AD_oddsText = (o, p) => (G.phase !== "fa" ? "During the season other teams only sign players to fill their rosters." : o.pct >= 20 ? `Sign today: about a ${o.pct}% chance another team signs him tonight (${o.teams} team${o.teams === 1 ? "" : "s"} could sign him and want${o.teams === 1 ? "s" : ""} him).` : o.pct > 0 ? `Can wait a little: about a ${o.pct}% chance another team signs him tonight, and ${AD_dropText(p)}.` : `Can wait: no other team wants him and could sign him right now, and ${AD_dropText(p)}.`);
// The free agents the game puts in front of Claude: the best 30, plus the best two at each position not already in.
function AD_faPool() {
	const fa = G.players.filter((p) => p.tid === -1 && p.ask != null).sort((a, b) => b.ovr - a.ovr), pool = fa.slice(0, AD_FA_N);
	for (const pos of ["G", "F", "C"]) for (const p of fa.filter((q) => AD_fits(q, pos) && !pool.includes(q)).slice(0, 2)) pool.push(p);
	return pool;
}
// Why a signing can't happen on paper, by canSignAt's rules, or "" when it can. oc: the over-the-cap signing (when the
// game has one) is still unused on paper. Returns { why, oc } where oc says the over-the-cap signing was used.
function AD_faWhy(a, n, pay, oc) {
	if (n >= RMAX) return { why: `your roster would be full (${RMAX})` };
	const fits = (a <= 1.5 && (!hardCap() || n < 13)) || capFree() || (pay + a <= opt("cap") + 1e-9 && !broke());
	const chal = AD_chal("sign", a, pay, n); if (chal) return { why: chal };
	if (fits) return { why: "" };
	if (oc && AD_ocFits(a)) return { why: "", oc: true };
	if (broke()) return { why: "in debt, the owner allows only minimum deals" };
	if (a <= 1.5) return { why: "under the hard cap, minimum deals over the cap only fill a roster to 13" };
	return { why: `${money(pay + a - opt("cap"))} short` };
}
const AD_faWhyNot = (a, n, pay) => AD_faWhy(a, n, pay, true).why;
// One list signed on paper, in order. Returns the rows (with the game's price and whether it fits), totals and the
// team rating after (the fitting signings join for a moment and are always put back).
function AD_faPaper(signings) {
	const me = AD_me(), rows = []; let pay = payroll(me), n = roster(me).length, oc = true;
	for (const s of signings) {
		const p = byId(s.id), y = s.years;
		if (!p || p.tid !== -1 || p.ask == null) { rows.push({ p, y, gone: true, why: p && p.tid >= 0 ? (p.tid === me ? "you signed him" : `signed with ${team(p.tid).ab}`) : "no longer a free agent" }); continue; }
		const a = askFor(p, y), w = G.phase === "resign" ? { why: "signing opens after re-signing" } : AD_faWhy(a, n, pay, oc), why = w.why;
		rows.push({ p, y, a, ok: !why, why });
		if (w.oc) oc = false;
		if (!why) { pay += a; n++; }
	}
	const ok = rows.filter((x) => x.ok), was = teamRating(me), order = G.order, keep = ok.map((x) => [x.p, x.p.tid]);
	let after = was;
	if (ok.length) {
		try { for (const x of ok) x.p.tid = me; if (!G.auto && Array.isArray(order)) G.order = AD_order(order, ok.map((x) => x.p)); after = allRatings()[me]; }
		finally { for (const [p, t] of keep) p.tid = t; G.order = order; }
	}
	return { rows, total: AD_r1(ok.reduce((s, x) => s + x.a, 0)), room: AD_r1(opt("cap") - pay), n, rating: [was, after], fits: rows.length > 0 && rows.every((x) => x.ok) };
}
AIF.fashop = (key) => {
	if (key !== AD_faKey() || !AD_faOn()) return null;
	const me = AD_me(), t = team(me), pay = payroll(me), n = roster(me).length, tax = TAXL();
	let ident = ""; try { ident = identity(me, dayCtx()); } catch (e) { ident = ""; }
	return { season: seasonName(G.season), when: nowText(), fa: G.phase === "fa", daysLeft: G.phase === "fa" ? FA_DAYS - (G.faDay || 0) : null, team: tFull(t), w: t.w, l: t.l, rating: teamRating(me), ident,
		pay: AD_r1(pay), cap: opt("cap"), room: AD_r1(Math.max(0, opt("cap") - pay)), tax: tax < 1e8 ? tax : 0, n, rmin: RMIN, rmax: RMAX, problem: rosterProblem() || "",
		rules: capFree() ? "There is no salary cap for you in this league: you can sign anyone while you have a roster spot." : hardCap() ? `Hard cap: a signing must fit under the cap; minimum deals (${money(1.5)} or less) are allowed over it only to fill a roster to 13.` : `Soft cap: a signing must fit in your cap room, except minimum deals (${money(1.5)} or less), which are allowed even over the cap. Room shrinks with each signing.`,
		broke: broke() ? "The team is more than $25M in debt, so the owner allows only minimum deals." : "", plan: AD_suFaRows(),
		roster: sortRoster(me).map((p) => ({ ...AD_pp(p.id), style: styleOf(p).map(([l]) => l).slice(0, 3) })),
		pool: (AD_FA.pools[key] = AD_faPool()).map((p) => { const o = AD_faOdds(p), ys = []; for (let y = 1; y <= AD_yMax(p); y++) ys.push({ y, a: askFor(p, y), ok: canSignAt(p, y) }); return { id: p.id, n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, style: styleOf(p).map(([l]) => l).slice(0, 3), wants: p.askY, prices: ys, others: G.teams.filter((x) => x.tid !== me && canSign(x.tid, p)).length, today: o.pct, drop: G.phase === "fa" ? faDropPct(p) : 0 }; }) };
};
// Claude's lists, checked: free agents in the pool only, lengths he would take, each player once a list, four signings
// and three lists at most; the wait list only names pool players.
function AD_faPlan(key, r) {
	const d = (r && r.data) || {}, sent = AD_FA.pools[key], lists = []; let bad = 0; if (!sent) return null;
	const pool = new Set(sent.map((p) => p.id));
	for (const l of Array.isArray(d.lists) ? d.lists : []) {
		const seen = new Set(), ss = [];
		for (const s of Array.isArray(l && l.signings) ? l.signings : []) {
			const id = s && Number.isInteger(s.id) ? s.id : null, p = id != null ? byId(id) : null, y = s && Number.isInteger(s.years) ? s.years : 0;
			if (!p || seen.has(id) || !pool.has(id) || y < 1 || y > AD_yMax(p)) { bad++; continue; }
			seen.add(id); ss.push({ id, years: y }); if (ss.length === 4) break;
		}
		if (!ss.length) { bad++; continue; }
		lists.push({ name: AD_cut(l.name, 60) || "A list", why: AD_cut(l.why, 320), ss }); if (lists.length === 3) break;
	}
	const wait = [];
	for (const w of Array.isArray(d.wait) ? d.wait : []) { const id = w && Number.isInteger(w.id) ? w.id : null; if (id == null || !pool.has(id) || !byId(id) || wait.some((x) => x.id === id)) { bad++; continue; } wait.push({ id, why: AD_cut(w.why, 200) }); if (wait.length === 4) break; }
	return { lists, wait, bad, note: AD_cut(d.note, 240) };
}
function AD_faShow(key, r) {
	const pl = AD_faPlan(key, r); if (!pl) return AD_unusable(key, "These lists are out of date. Ask for a new one.");
	if (!pl.lists.length) return AD_unusable(key, "Claude's lists didn't match the game's free agents, so nothing is shown.");
	const nm = (p) => `<button class="linkbtn" data-a="player" data-id="${p.id}">${esc(p.n)}</button>`;
	const cards = pl.lists.map((l) => {
		const pp = AD_faPaper(l.ss);
		const rows = pp.rows.map((x) => {
			if (x.gone) return `<p><s>${x.p ? esc(x.p.n) : "A player"}</s> <span class="sub" style="display:inline">(${esc(x.why)})</span></p>`;
			const can = canSignAt(x.p, x.y);
			return `<div class="adsign"><p>${nm(x.p)} <span class="sub" style="display:inline">${esc(x.p.pos)} · ${ovrIn(x.p)} · ${age(x.p) + (off() ? 1 : 0)}</span><br><strong>${x.y} year${x.y > 1 ? "s" : ""} at ${money(x.a)}</strong>${x.ok ? "" : ` <span class="bad">· doesn't fit: ${esc(x.why)}</span>`}</p>
			<p class="note">${esc(AD_oddsText(AD_faOdds(x.p), x.p))}</p>${x.ok && can ? `<button class="btn alt" data-a="sign" data-id="${x.p.id}" data-y="${x.y}">Sign him: ${x.y} yr${x.y > 1 ? "s" : ""} · ${money(x.a)}</button>` : ""}</div>`;
		}).join("");
		return `<div class="adcard"><p class="adhead"><strong>${esc(l.name)}</strong></p>${rows}
		<p class="${pp.fits ? "good" : "bad"}"><strong>${!pp.rows.some((x) => x.ok) ? "Doesn't fit: none of these can be signed right now." : `${pp.fits ? `Fits: ${money(pp.total)} a year` : `Doesn't all fit: the ones that fit cost ${money(pp.total)} a year`}. Room left ${money(Math.max(0, pp.room))}${pp.room < 0 ? ` (${money(-pp.room)} over the cap)` : ""}. ${pp.n} players.${hid() ? "" : ` Team rating ${pp.rating[0]} → ${pp.rating[1]}.`}`}</strong></p>
		${l.why ? `<p>${esc(l.why)}</p>` : ""}</div>`;
	}).join("");
	const wait = pl.wait.map((w) => { const p = byId(w.id); return p.tid === -1 ? `<p>${nm(p)}: ${esc(w.why)} <span class="sub">${esc(AD_oddsText(AD_faOdds(p), p))}</span></p>` : `<p><s>${esc(p.n)}</s> <span class="sub" style="display:inline">(${p.tid === AD_me() ? "you signed him" : p.tid >= 0 ? `signed with ${team(p.tid).ab}` : "gone"})</span></p>`; }).join("");
	return `${cards}${wait ? `<p class="note" style="margin-top:8px"><strong>Can wait</strong></p>${wait}` : ""}${pl.note ? `<p>${esc(pl.note)}</p>` : ""}${pl.bad ? AD_note(`${pl.bad} of Claude's entries named players or lengths the game couldn't use and ${pl.bad === 1 ? "was" : "were"} left out.`) : ""}`;
}
addSlot("fa-top", () => {
	if (!AD_faOn()) return "";
	const key = AD_faKey();
	return `<section class="adv"><h2 class="d">Spend my cap room</h2>${aiBox(key, { btn: "Make me a shopping list", about: `Sends your cap room, roster and the free agents with the game's prices for every length to Claude, which builds up to three lists and says who can wait. The game prices every list and signs it on paper with its own rules before you see it.${G.phase === "fa" ? " A new day of free agency brings a fresh list." : ""}`, wait: "Your front office is shopping…", by: "Claude built these lists from the game's prices. Totals, room, fits and odds are the game's, checked again each time you look.", show: (x) => AD_faShow(key, x) })}</section>`;
});

/* ---------- C22 counter and agenttalk: talk back to their GM and to the agent ----------
   Their GM (kind counter): under the "Ask the … GM" box on the trade screen (new slot trade-talk, args c = tradeCheck()),
   when the game says they want more (or aren't interested). The game finds the counteroffers itself, always on a copy
   of the trade screen that is put back (AD_withTrade): what it would take from you (the "What would it take?" search),
   the same without each piece that search added, picks only, and the deal with one of their pieces taken out. Every
   one passes tradeCheck. Claude, as their GM, picks one by number (it may read a short note from you, "I'd rather keep
   Harden") and says two sentences ({ pick, gm_says }). A pick that isn't on the list gets the game's own first answer
   with a note. Load their counter fills the trade screen after the game checks it again; you still tap Make this trade.
   Key: counter:<trade signature>:<round>.
   The agent (kind agenttalk, mode followup): under his agent's finished reply (slot ai-actions on agent: keys),
   "What about N years?" for every length he would take, "Why so high?" and "Who else wants him?". The game works out
   the numbers (askFor for that length, the mood factors, the teams with room, the daily price drop) and shows them in
   bold; Claude only voices them ({ says, tip } with tip ignored here). Key: agenttalk:f:<id>:<price>:<re>:<question>. */
const AD_CT = { c: {}, round: {}, say: {} };
on("load", () => { AD_CT.c = {}; AD_CT.round = {}; AD_CT.say = {}; });
const AD_tsig = () => [UI.tradeTid, UI.tradeA.slice().sort().join(","), UI.tradeB.slice().sort().join(","), UI.tradePA.slice().sort().join(","), UI.tradePB.slice().sort().join(",")].join("|");
const AD_ctDeal = (sig) => { const [tid, A, B, PA, PB] = sig.split("|"), ns = (x) => (x ? x.split(",").map(Number) : []), ks = (x) => (x ? x.split(",") : []); return { tid: +tid, A: ns(A), B: ns(B), PA: ks(PA), PB: ks(PB) }; };
const AD_ctKey = () => { const s = AD_tsig(); return `counter:${s}:${AD_CT.round[s] || 0}`; };
// The game's counteroffers for a deal, each passing its trade check. Built on copies; the trade screen is never touched.
function AD_ctCands(d0) {
	const keep = new Set(AD_TF.keep), out = [], seen = new Set([AD_sig(d0)]), cp = () => ({ tid: d0.tid, A: d0.A.slice(), B: d0.B.slice(), PA: d0.PA.slice(), PB: d0.PB.slice() });
	const add = (d, how) => { if (!d) return; const g = AD_sig(d); if (seen.has(g) || AD_dealProblem(d) || !AD_ok(d)) return; seen.add(g); out.push({ d, how }); };
	const w = AD_buy(cp(), (q) => !keep.has(q.id), keep); add(w, "more");
	if (w) for (const x of [...w.A.filter((id) => !d0.A.includes(id)), ...w.PA.filter((k) => !d0.PA.includes(k))]) add(AD_buy(cp(), (q) => !keep.has(q.id), new Set([...keep, x])), "more");
	add(AD_buy(cp(), () => false, keep), "picks");
	add(AD_buy(cp(), (q) => !keep.has(q.id), keep, true), "players");
	for (const id of d0.B) { const d = cp(); d.B = d.B.filter((x) => x !== id); if (d.B.length + d.PB.length) add(d, "less"); }
	for (const k of d0.PB) { const d = cp(); d.PB = d.PB.filter((x) => x !== k); if (d.B.length + d.PB.length) add(d, "less"); }
	return out.slice(0, 6);
}
// What changes from the offer on the table, in names.
function AD_ctDiff(d0, d) {
	const nm = (id) => (byId(id) || {}).n, pk = (k) => AD_pkL(k);
	return { add: [...d.A.filter((x) => !d0.A.includes(x)).map(nm), ...d.PA.filter((x) => !d0.PA.includes(x)).map(pk)].filter(Boolean), keep: [...d0.B.filter((x) => !d.B.includes(x)).map(nm), ...d0.PB.filter((x) => !d.PB.includes(x)).map(pk)].filter(Boolean) };
}
const AD_ctText = (x) => [x.add.length ? `you add ${x.add.join(", ")}` : "", x.keep.length ? `they keep ${x.keep.join(", ")}` : ""].filter(Boolean).join("; ");
// How the other team sees the value, from the trade check's own sums (read only).
function AD_ctValue(d) {
	// A trade check that reports its own sums (get, need) is used as it is; otherwise the same sums are worked out here.
	const c = AD_withTrade(d, tradeCheck);
	if (c && typeof c.get === "number" && typeof c.need === "number" && c.need > 0) return { get: AD_r1(c.get), need: AD_r1(c.need), short: AD_r1(Math.max(0, c.need - c.get)) };
	const A = d.A.map(byId).filter(Boolean), B = d.B.map(byId).filter(Boolean), PA = d.PA.map(pkFind).filter(Boolean), PB = d.PB.map(pkFind).filter(Boolean);
	const get = packageVal([...A.map(asset), ...PA.map(pickVal)]), give = B.reduce((s, p) => s + asset(p) * (asset(p) > 0 ? coreMul(p) : 1), 0) + PB.reduce((s, k) => s + pickVal(k), 0), need = give * [.98, 1.1, 1.3][G.diff == null ? 1 : G.diff] + .5;
	return { get: AD_r1(get), need: AD_r1(need), short: AD_r1(Math.max(0, need - get)) };
}
AIF.counter = (key) => {
	const parts = key.split(":"), sig = parts[1]; if (sig !== AD_tsig() || tradeShut()) return null;
	const d0 = AD_ctDeal(sig), c = AD_CT.c[key] || (AD_CT.c[key] = AD_ctCands(d0)); if (!c.length) return null;
	const o = team(d0.tid), j = AD_judge(d0), v = AD_ctValue(d0), pp = (ids) => ids.map(AD_pp).filter(Boolean), pk = (ks) => ks.map(AD_pkL).filter(Boolean);
	return { them: tFull(o), w: o.w, l: o.l, rank: confRank(o), you: tFull(team(AD_me())), verdict: j.msg, value: v,
		get: pp(d0.A), getPk: pk(d0.PA), give: pp(d0.B), givePk: pk(d0.PB), say: AD_CT.say[sig] || "",
		theirs: sortRoster(o.tid).slice(0, 8).map((p) => AD_pp(p.id)),
		packages: c.map((x, i) => { const df = AD_ctDiff(d0, x.d), v = AD_ctValue(x.d); return { n: i + 1, add: df.add, keep: df.keep, get: v.get, need: v.need }; }) };
};
function AD_ctShow(key, r) {
	const c = AD_CT.c[key], d0 = AD_ctDeal(key.split(":")[1]); if (!c || !c.length) return AD_unusable(key, "This counteroffer is out of date. Ask again.");
	const d = (r && r.data) || {}, k = Number(d.pick), ok = Number.isInteger(k) && k >= 1 && k <= c.length, x = c[ok ? k - 1 : 0], j = AD_judge(x.d), a = j.gone ? null : AD_after(x.d), t = team(x.d.tid);
	return `<div class="adcard"><p class="adhead"><strong>Their counter: ${esc(AD_ctText(AD_ctDiff(d0, x.d)))}.</strong></p>
	<p><span class="adl">You send</span>${AD_side(x.d.A, x.d.PA)}</p><p><span class="adl">The ${esc(t.name)} send</span>${AD_side(x.d.B, x.d.PB)}</p>
	<p class="${j.ok ? "good" : "bad"}"><strong>The game says: ${esc(j.msg)}</strong></p>${a ? `<p class="note">Payroll ${money(a.pay[0])} → ${money(a.pay[1])}${hid() ? "" : ` · team rating ${a.rating[0]} → ${a.rating[1]}`}</p>` : ""}
	${d.gm_says ? `<p>${esc(AD_cut(d.gm_says, 400))}</p>` : ""}${ok ? "" : AD_note("Their GM's choice wasn't one of the counters the game found, so this is the game's own answer.")}
	${j.gone ? "" : `<button class="btn ${j.ok ? "go" : "alt"}" data-a="adctload" data-k="${esc(key)}" data-i="${ok ? k - 1 : 0}">Load their counter</button>`}</div>`;
}
ACTS.adctask = (d) => {
	const s = AD_tsig(), q = document.getElementById("adctsay"), say = q ? q.value.replace(/\s+/g, " ").trim().slice(0, 200) : "";
	if (AI[AD_ctKey()]) AD_CT.round[s] = (AD_CT.round[s] || 0) + 1;
	AD_CT.say[s] = say; const key = AD_ctKey();
	let c; try { c = AD_CT.c[key] = AD_ctCands(AD_ctDeal(s)); } catch (e) { featureFailed("advisors counteroffer", e); c = []; }
	if (!c.length) { AD_CT.c[key] = []; toast("The game found nothing that would get this done. Try another player or pick."); return; }
	aiFetch(key);
};
ACTS.adctload = (d) => {
	const c = AD_CT.c[d.k], x = c && c[+d.i]; if (!x) return;
	const j = AD_judge(x.d); if (j.gone) { toast(j.msg); return false; }
	UI.tradeTid = x.d.tid; UI.tradeA = x.d.A.slice(); UI.tradeB = x.d.B.slice(); UI.tradePA = x.d.PA.slice(); UI.tradePB = x.d.PB.slice(); UI.block = null;
	toast(`Loaded their counter. ${j.ok ? "Check it, then tap Make this trade." : j.msg}`);
};
addSlot("trade-talk", (c) => {
	if (!G || !c || c.ok || tradeShut()) return "";
	const key = AD_ctKey(), r = AI[key], name = team(UI.tradeTid).name, none = AD_CT.c[key] && !AD_CT.c[key].length;
	const ask = `<div class="row"><input type="text" id="adctsay" maxlength="200" placeholder="Optional: what you'd rather do" aria-label="A note for their GM" value="${esc(AD_CT.say[AD_tsig()] || "")}"><button class="btn alt" style="width:auto" data-a="adctask">${r ? "Ask again" : "Ask for a counteroffer"}</button></div>`;
	if (!r || none) return `<div class="adv adct">${ask}${none ? AD_note("The game found nothing that would get this done.") : AD_note(`The game finds offers the ${esc(name)} would accept; their GM picks one and tells you why.`)}</div>`;
	return `<div class="adv adct">${aiBox(key, { btn: "Ask for a counteroffer", wait: "Waiting on their GM…", by: `Claude speaking as their GM, choosing from counters the game found. The verdict is the game's.`, show: (x) => AD_ctShow(key, x) })}${r.st === "done" ? ask : ""}</div>`;
});

// The agent's follow-ups: the game's numbers first, his words after.
const AD_AT = { asked: {} };   // agent key -> [question]
on("load", () => { AD_AT.asked = {}; });
const AD_atBase = (ak) => { const p = byId(+ak.split(":")[1]); return p && p.ask != null ? p : null; };
// The game's answer to a follow-up, as a line for the screen and for Claude.
function AD_atFact(p, q, re) {
	if (/^y\d$/.test(q)) { const y = +q.slice(1), a = askFor(p, y), ok = re ? canResignAt(p, y) : canSignAt(p, y); return `${y} year${y > 1 ? "s" : ""}: ${money(a)} a year, ${money(a * y)} in all. He wants ${p.askY}; every year away from that adds 5%.${ok ? "" : re ? " The hard cap leaves no room for it." : " You couldn't sign him at that today."}`; }
	if (q === "why") { const m = mood(p); return `Market value ${money(p.ask)} a year (what other teams would pay a player of his ${hid() ? "standing" : "rating"} and age). ${m.f.length ? m.f.map(([t, d]) => `He ${t}: ${d > 0 ? "+" : "-"}${Math.round(Math.abs(d) * 100)}%`).join("; ") + "." : ""} His price to you: ${money(userAsk(p))}.`; }
	if (q === "others") { const ts = G.teams.filter((t) => t.tid !== AD_me() && canSign(t.tid, p)); return re ? "He is yours to re-sign until you finish re-signing; then he becomes a free agent if you don't." : `${ts.length ? `${ts.length} other team${ts.length === 1 ? "" : "s"} could sign him now${ts.length <= 5 ? ` (${ts.map((t) => t.name).join(", ")})` : ""}.` : "No other team could sign him right now."}${G.phase === "fa" ? ` ${AD_dropLine(p)}; ${FA_DAYS - (G.faDay || 0)} days of free agency are left.` : ""}`; }
	return "";
}
const AD_atQ = (p, re) => [...[1, 2, 3, 4].slice(0, AD_yMax(p)).filter((y) => y !== p.askY).map((y) => [`y${y}`, `What about ${y} year${y > 1 ? "s" : ""}?`]), ["why", "Why so high?"], ...(re ? [] : [["others", "Who else wants him?"]])];
AIF.agenttalk = (key) => {
	const [, mode, id, price, re] = key.split(":"), p = byId(+id); if (!p || p.ask == null) return null;
	const ak = `agent:${id}:${price}:${re}`, base = AIF.agent(ak); if (!base) return null;
	if (mode === "f") { const q = key.split(":")[5], first = AI[ak]; return { ...base, mode: "followup", q: (AD_atQ(p, re === "1").find((x) => x[0] === q) || [])[1] || "", answer: AD_atFact(p, q, re === "1"), before: first && first.text ? AD_cut(first.text, 900) : "" }; }
	return AD_tkFacts ? AD_tkFacts(key, base, p) : null;
};
// The agent's words for a follow-up: the game's numbers stand out above them.
const AD_atShow = (key) => (r) => { const p = byId(+key.split(":")[2]), q = key.split(":")[5], d = (r && r.data) || {}; return `<p><strong>${esc(p ? AD_atFact(p, q, key.split(":")[4] === "1") : "")}</strong></p>${d.says ? `<p>${esc(AD_cut(d.says, 700))}</p>` : r.text ? `<p>${esc(AD_cut(r.text, 700))}</p>` : ""}`; };
ACTS.adat = (d) => { const l = AD_AT.asked[d.ak] || (AD_AT.asked[d.ak] = []); if (!l.includes(d.q)) l.push(d.q); aiFetch(d.k); };
addSlot("ai-actions", (key) => {
	if (!/^agent:/.test(key)) return "";
	const [, id, price, re] = key.split(":"), p = byId(+id); if (!p || p.ask == null || String(userAsk(p)) !== price) return "";
	const asked = AD_AT.asked[key] || [], fk = (q) => `agenttalk:f:${id}:${price}:${re}:${q}`;
	const boxes = asked.map((q) => `<div class="adat">${aiBox(fk(q), { btn: "Ask again", wait: "His agent is answering…", by: "Claude speaking as his agent. The numbers in bold are the game's.", show: AD_atShow(fk(q)) })}</div>`).join("");
	const left = AD_atQ(p, re === "1").filter(([q]) => !asked.includes(q));
	return `${boxes}${left.length ? `<p class="note"><strong>Ask his agent</strong></p><div class="chips">${left.map(([q, l]) => `<button class="chip" data-a="adat" data-ak="${esc(key)}" data-q="${q}" data-k="${esc(fk(q))}">${esc(l)}</button>`).join("")}</div>` : ""}`;
});

/* ---------- C24 talks: make him an offer ----------
   In the contract box on a player's page (new slot deal-box, args p, re), for a free agent you could sign or one of your
   players up for re-signing. Instead of paying his price you may offer your own salary and length, up to three times
   a day. The game alone answers, at once, from a small rule-based discount (AD_tkRule): his price for that length
   (askFor) less at most AD_TK_MAX (8%) when no other team has room for him, 5% when one or two do, 2% when more do,
   half that for players rated 85+, none at the minimum or when he won't re-sign. Where in that range his lowest price
   sits is fixed for the season by his id and the league (AD_tkFrac), so reloading can't move it. An offer at or above
   that floor is accepted; below it his agent counters halfway between your offer and his last number (never under the
   floor); the third offer below it ends talks until the next day (for the rest of re-signing, or the next day of the
   season). His asking price always stays on the normal buttons. The talk lives on the player in the save as
   p.talk = { k, n, c, x, ok, log } (k: the day it is for, n: offers made, c: the counter on the table { s, y },
   x: talks off, ok: the agreed deal { s, y }, log: up to three [salary, years, answer, counter]); a talk from another
   day counts as none, sign() ends it, and a migration step (AD_tkMigrate) keeps old or broken talks out of the save.
   Claude only voices it (kind agenttalk: { says, tip }): the agent explains the game's answer, never its floor, and may
   suggest a next offer, which the game clamps to the minimum and his price and checks before it fills the offer.
   "Say it in your words" (kind offerwords: { salary, years, read }) turns a typed sentence into an offer for the
   stepper; nothing is sent until you tap Send offer. Sign him (adtksign) signs at the agreed salary after the game's
   own legality checks, like the built-in sign and re-sign buttons. */
const AD_TK_MAX = .08;
const AD_TK = { draft: {}, words: {}, open: null, more: null, wkey: "" };   // per player id: the offer being put together, and the typed words
on("load", () => { AD_TK.draft = {}; AD_TK.words = {}; AD_TK.open = null; AD_TK.more = null; AD_TK.wkey = ""; });
on("sign", (p) => { if (p && p.talk) delete p.talk; });
on("seasonStart", () => { for (const p of G.players) if (p.talk) delete p.talk; });
// Old saves have no talks; anything malformed or from an earlier season is dropped. Idempotent.
function AD_tkMigrate(g) {
	for (const p of (g && g.players) || []) {
		if (p.talk == null) continue;
		const t = p.talk, ok = t && typeof t === "object" && typeof t.k === "string" && Number.isInteger(t.n) && t.n >= 0 && t.n <= 3 && +t.k.split(":")[0] === g.season;
		if (!ok) delete p.talk;
	}
}
MIGRATIONS.push(AD_tkMigrate);
// Talks last a day: a day of the season, of the playoffs (G.po.pd) or of free agency. The draft and re-signing have no
// days, so there they last until that step is over (AD_tkSpan / AD_tkUntil say so).
const AD_tkDay = () => `${G.season}:${G.phase}:${G.phase === "fa" ? G.faDay || 0 : G.phase === "regular" ? G.day : G.phase === "playoffs" ? (G.po && G.po.pd) || 0 : 0}`;
const AD_tkSpan = () => (G.phase === "resign" ? "while you re-sign" : G.phase === "draft" ? "during the draft" : "today");
const AD_tkUntil = () => (G.phase === "resign" ? "you finish re-signing" : G.phase === "draft" ? "the draft is over" : "tomorrow");
const AD_tkTalk = (p) => (p.talk && p.talk.k === AD_tkDay() ? p.talk : null);
// A number from 0 to 1 fixed by the league, the player and the season: where his lowest price sits in the range.
function AD_tkFrac(p) { let h = 2166136261; for (const ch of `${G.id}|${p.id}|${G.season}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return (h % 1000) / 999; }
// Teams other than yours that could pay him now (re-signing: room under the cap and a roster spot).
const AD_tkOthers = (p, re) => G.teams.filter((t) => t.tid !== AD_me() && (re ? roster(t.tid).length < RMAX && payroll(t.tid) + p.ask <= opt("cap") + 1e-9 : canSign(t.tid, p))).length;
// The rule: the most he would come down, as a share of his price. 0 means no talks.
function AD_tkRule(p, re) {
	if (p.ask == null || (re && mood(p).no) || userAsk(p) <= 1.5) return 0;
	const n = AD_tkOthers(p, re), d = n === 0 ? AD_TK_MAX : n <= 2 ? .05 : .02;
	return p.ovr >= 85 ? d / 2 : d;
}
const AD_r1up = (x) => Math.ceil(x * 10 - 1e-9) / 10;
const AD_tkFloor = (p, y, re) => Math.max(MINSAL, AD_r1up(askFor(p, y) * (1 - AD_tkRule(p, re) * (.5 + .5 * AD_tkFrac(p)))));
// Can you sign him at this salary today? The game's own rules (canSignAt / canResignAt) with that salary.
// The front office's challenge rule against a deal at this salary, in its own words ("" when none).
const AD_tkStop = (p, s, re) => AD_chal(re ? "resign" : "sign", s, re ? committed(capYear()) : payroll(AD_me()), roster(AD_me()).length);
// Every rule there only gets easier as the salary goes down, so if the game would let you pay his full price for that
// length (canSignAt / canResignAt), the agreed salary is fine too; otherwise the same rules are checked at that salary.
function AD_tkCan(p, s, y, re) {
	const n = roster(AD_me()).length;
	if (re) return !mood(p).no && (canResignAt(p, y) || (!(hardCap() && !G.noCap && committed(capYear()) + s > opt("cap") + 1e-9) && !AD_chal("resign", s, committed(capYear()))));
	if (canSignAt(p, y)) return true;
	return G.phase !== "resign" && n < RMAX && !AD_chal("sign", s, payroll(AD_me()), n) && ((s <= 1.5 && (!hardCap() || n < 13)) || capFree() || (payroll(AD_me()) + s <= opt("cap") + 1e-9 && !broke()) || AD_ocFits(s));
}
const AD_tkOn = (p, re) => !!G && !!p && p.ask != null && (re ? G.phase === "resign" && p.tid === AD_me() && G.resign.includes(p.id) : p.tid === -1 && G.phase !== "resign") && AD_tkRule(p, re) > 0;
const AD_tkDraft = (p) => { const t = AD_tkTalk(p), d = AD_TK.draft[p.id]; if (d) return d; return (AD_TK.draft[p.id] = t && t.c ? { s: t.c.s, y: t.c.y } : { s: askFor(p, p.askY), y: p.askY }); };
// The game's answer to an offer. Changes only p.talk.
function AD_tkOffer(p, s, y, re) {
	const day = AD_tkDay(); let t = AD_tkTalk(p);
	if (!t) t = p.talk = { k: day, n: 0, c: null, x: false, ok: null, log: [] };
	if (t.x || t.ok || t.n >= 3) return t;
	const a = askFor(p, y), f = AD_tkFloor(p, y, re); s = Math.min(a, Math.max(MINSAL, Math.round(s * 10) / 10));
	t.n++;
	if (s >= f - 1e-9) { t.ok = { s, y }; t.c = null; t.log.push([s, y, "yes", null]); }
	else if (t.n >= 3) { t.x = true; t.c = null; t.log.push([s, y, "off", null]); }
	else {
		// He meets you halfway from your offer, but a lowball offer counts as no lower than his price less the most he
		// could ever come down (the rule's share), so one very low offer never shows exactly how low he would go.
		const last = t.c && t.c.y === y ? t.c.s : a, lo = a * (1 - AD_tkRule(p, re)), c = Math.min(last, Math.max(f, AD_r1up((Math.max(s, lo) + last) / 2)));
		t.c = { s: c, y }; t.log.push([s, y, "counter", c]);
	}
	t.log = t.log.slice(-3);
	return t;
}
// The game's answer in words (bold on the screen, and fixed for the agent).
function AD_tkLine(p, t) {
	const l = t && t.log.length ? t.log[t.log.length - 1] : null; if (!l) return "";
	const yrs = (y) => `${y} year${y > 1 ? "s" : ""}`;
	if (l[2] === "yes") return `He'll take ${money(l[0])} a year for ${yrs(l[1])}.`;
	if (l[2] === "off") return `No. Talks are off until ${AD_tkUntil()}. You can still sign him at his price.`;
	return `His agent counters at ${money(l[3])} a year for ${yrs(l[1])}.`;
}
function AD_tkFacts(key, base, p) {
	const [, mode, , , re] = key.split(":"), t = AD_tkTalk(p), r1 = re === "1", d = AD_tkDraft(p), room = opt("cap") - payroll(AD_me());
	const lens = []; for (let y = 1; y <= AD_yMax(p); y++) lens.push({ y, a: askFor(p, y) });
	return { ...base, mode: mode === "r" ? "round" : "advice", answer: t ? AD_tkLine(p, t) : "", offers: t ? t.log.map(([s, y, a, c]) => ({ s, y, a, c })) : [], left: t ? 3 - t.n : 3, off: !!(t && t.x),
		lens, wants: p.askY, room: AD_r1(room), draft: d, others: AD_tkOthers(p, r1), drop: G.phase === "fa" && !r1 ? faDropPct(p) : 0, daysLeft: G.phase === "fa" ? FA_DAYS - (G.faDay || 0) : null };
}
// The agent's tip, checked: a length he would take, a salary between the minimum and his price for it, one you could pay.
function AD_tkTip(p, tip, re) {
	if (!tip || typeof tip !== "object") return null;
	const y = Number.isInteger(tip.years) && tip.years >= 1 && tip.years <= AD_yMax(p) ? tip.years : null, s0 = Number(tip.salary);
	if (!y || !Number.isFinite(s0)) return null;
	const s = Math.min(askFor(p, y), Math.max(MINSAL, Math.round(s0 * 10) / 10));
	return { s, y, can: AD_tkCan(p, s, y, re), moved: Math.abs(s - s0) > .05 };
}
const AD_tkShowAgent = (key, p, re) => (r) => {
	const d = (r && r.data) || {}, tip = AD_tkTip(p, d.tip, re);
	return `${d.says ? `<p>${esc(AD_cut(d.says, 600))}</p>` : r.text ? `<p>${esc(AD_cut(r.text, 600))}</p>` : ""}${tip ? `<p class="note">His agent's idea: ${money(tip.s)} a year for ${tip.y} year${tip.y > 1 ? "s" : ""}${tip.moved ? " (moved by the game to between the minimum and his price)" : ""}.${tip.can ? "" : " You couldn't sign him at that today."}</p>${tip.can ? `<button class="btn alt" data-a="adtkfill" data-id="${p.id}" data-s="${tip.s}" data-y="${tip.y}">Put that in my offer</button>` : ""}` : ""}`;
};
ACTS.adtkopen = (d) => { AD_TK.open = AD_TK.open === +d.id ? null : +d.id; };
ACTS.adtkmore = (d) => { AD_TK.more = AD_TK.more === +d.id ? null : +d.id; };
ACTS.adtky = (d) => { const p = byId(+d.id); if (!p) return; const y = +d.y; AD_TK.draft[p.id] = { s: askFor(p, y), y }; };
ACTS.adtks = (d) => { const p = byId(+d.id); if (!p) return; const x = AD_tkDraft(p); x.s = Math.min(askFor(p, x.y), Math.max(MINSAL, Math.round((x.s + +d.v) * 10) / 10)); };
ACTS.adtkfill = (d) => { const p = byId(+d.id); if (!p) return; const y = +d.y, s = +d.s; if (!(y >= 1 && y <= AD_yMax(p))) return; AD_TK.draft[p.id] = { s: Math.min(askFor(p, y), Math.max(MINSAL, s)), y }; toast("Your offer is filled in. Tap Send offer to make it."); };
ACTS.adtksend = (d) => {
	const p = byId(+d.id), re = d.re === "1"; if (!AD_tkOn(p, re)) return;
	const x = AD_tkDraft(p), t = AD_tkOffer(p, x.s, x.y, re); if (t.c) AD_TK.draft[p.id] = { s: t.c.s, y: t.c.y };
	save();
};
ACTS.adtkwords = (d) => {
	const p = byId(+d.id), q = document.getElementById("adtkw"), w = q ? q.value.replace(/\s+/g, " ").trim().slice(0, 200) : "";
	if (!p || !w) { toast("Type your offer first, for example: 9 million for 3 years."); return; }
	AD_TK.words[p.id] = w; const key = `offerwords:${p.id}:${d.re}:${Date.now()}`; AD_TK.wkey = key; aiFetch(key);
};
ACTS.adtksign = (d) => {
	const p = byId(+d.id), re = d.re === "1", t = p && AD_tkTalk(p); if (!t || !t.ok) return;
	const { s, y } = t.ok, me = AD_me();
	if (re ? !(G.phase === "resign" && p.tid === me) : p.tid !== -1) return toast("He is no longer available.");
	if (!AD_tkCan(p, s, y, re)) return toast(AD_tkStop(p, s, re) || (re ? "The hard cap leaves no room to re-sign him at that." : "You can't fit him at that salary today."));
	sign(p, me, s, y); if (!re && !G.auto) G.order.push(p.id);
	news(re ? `You re-sign ${p.n} for ${money(s)} a year for ${y} year${y > 1 ? "s" : ""}.` : `You sign ${p.n} for ${money(s)} a year.`);
	UI.sheet = null; save(); toast(`${p.n} ${re ? "re-signed" : "signed"}: ${money(s)} a year through ${seasonName(p.exp)}.`);
};
AIF.offerwords = (key) => {
	const [, id, re] = key.split(":"), p = byId(+id), w = p && AD_TK.words[p.id]; if (!p || !w || key !== AD_TK.wkey) return null;
	const lens = []; for (let y = 1; y <= AD_yMax(p); y++) lens.push({ y, a: askFor(p, y) });
	return { words: w, n: p.n, lens, wants: p.askY, draft: AD_tkDraft(p), resign: re === "1" };
};
const AD_tkWordsShow = (key, p, re) => (r) => {
	const d = (r && r.data) || {}, tip = AD_tkTip(p, { salary: d.salary, years: d.years }, re);
	if (!tip) return AD_note(`Claude couldn't turn that into an offer${d.read ? `: ${esc(AD_cut(d.read, 200))}` : "."} Try again with a salary and a length, for example "9 million for 3 years".`);
	return `<p>Read as <strong>${money(tip.s)} a year for ${tip.y} year${tip.y > 1 ? "s" : ""}</strong>${tip.moved ? " (moved by the game to between the minimum and his price)" : ""}.${d.read ? ` ${esc(AD_cut(d.read, 200))}` : ""}</p><button class="btn alt" data-a="adtkfill" data-id="${p.id}" data-s="${tip.s}" data-y="${tip.y}">Put it in my offer</button>`;
};
addSlot("deal-box", (p, re) => {
	if (!AD_tkOn(p, !!re)) return "";
	const r1 = re ? "1" : "0", t = AD_tkTalk(p), open = AD_TK.open === p.id || !!t;
	if (!open) return `<div class="adv adtk"><button class="btn alt" data-a="adtkopen" data-id="${p.id}">Make him an offer</button>${AD_note("Offer your own salary and length. He may come down a little, especially when few other teams have room. Three tries a day.")}</div>`;
	const x = AD_tkDraft(p), a = askFor(p, x.y), lines = [];
	for (let y = 1; y <= AD_yMax(p); y++) lines.push(`<button class="chip" aria-pressed="${x.y === y}" data-a="adtky" data-id="${p.id}" data-y="${y}">${y} yr${y > 1 ? "s" : ""}</button>`);
	const step = (v, l) => `<button class="btn alt adtkstep" data-a="adtks" data-id="${p.id}" data-v="${v}" ${(v > 0 && x.s >= a - 1e-9) || (v < 0 && x.s <= MINSAL + 1e-9) ? "disabled" : ""} aria-label="${v > 0 ? "Raise" : "Lower"} the offer by ${money(Math.abs(v))}">${l}</button>`;
	const line = t ? AD_tkLine(p, t) : "", done = !!(t && (t.ok || t.x)), left = t ? 3 - t.n : 3;
	const roundKey = t && t.log.length ? `agenttalk:r:${p.id}:${userAsk(p)}:${r1}:${t.n}:${t.log[t.log.length - 1][2]}` : null, adviceKey = `agenttalk:a:${p.id}:${userAsk(p)}:${r1}:${t ? t.n : 0}`;
	return `<div class="adv adtk"><h3 class="adtkh">Make an offer</h3>
	${t && t.ok ? "" : `<div class="chips">${lines.join("")}</div>
	<div class="adtkrow">${step(-.5, "−0.5")}${step(-.1, "−0.1")}<span class="adtkamt"><strong>${money(x.s)}</strong><span class="sub">a year · ${money(x.s * x.y)} in all</span></span>${step(.1, "+0.1")}${step(.5, "+0.5")}</div>
	<p class="note">His price for ${x.y} year${x.y > 1 ? "s" : ""}: ${money(a)}. ${done ? "" : `${left} offer${left === 1 ? "" : "s"} left ${AD_tkSpan()}.`}</p>
	${done ? "" : `<button class="btn go" data-a="adtksend" data-id="${p.id}" data-re="${r1}">Send offer: ${money(x.s)} for ${x.y} yr${x.y > 1 ? "s" : ""}</button>`}`}
	${line ? `<p class="${t.ok ? "good" : t.x ? "bad" : ""} adtkans"><strong>${esc(line)}</strong></p>` : ""}
	${t && t.ok ? (AD_tkCan(p, t.ok.s, t.ok.y, !!re) ? `<button class="btn go" data-a="adtksign" data-id="${p.id}" data-re="${r1}">${re ? "Re-sign" : "Sign"} him: ${money(t.ok.s)} a year through ${seasonName(capYear() + t.ok.y - 1)}</button>${re ? "" : AD_note(G.phase === "draft" ? "The deal holds until the draft is over. After the draft the talks start over at his price then." : "The deal holds until the end of today. Tomorrow the talks start over at his price then.")}` : AD_note(esc(AD_tkStop(p, t.ok.s, !!re)) || (re ? "The hard cap leaves no room for this deal." : "You can't fit him at that salary today: clear room or a roster spot first."))) : ""}
	${roundKey ? aiBox(roundKey, { btn: "Hear his agent on your offer", about: "", wait: "Calling his agent…", by: "Claude speaking as his agent. The answer in bold is the game's.", show: AD_tkShowAgent(roundKey, p, !!re) }) : ""}
	${done ? "" : `<p class="note"><button class="linkbtn" data-a="adtkmore" data-id="${p.id}">${AD_TK.more === p.id ? "Hide the other ways" : "More ways to make an offer"}</button></p>${AD_TK.more !== p.id ? "" : `<div class="adtkmore">
	${aiBox(adviceKey, { btn: "What should I offer?", about: "His agent suggests a next offer. The game decides the answer.", wait: "Calling his agent…", by: "Claude speaking as his agent; the game checks any number before it goes in your offer.", show: AD_tkShowAgent(adviceKey, p, !!re) })}
	<div class="row"><input type="text" id="adtkw" maxlength="200" placeholder="Say it in your words: 9 million for 3 years" aria-label="Your offer in words" value="${esc(AD_TK.words[p.id] || "")}"><button class="btn alt" style="width:auto" data-a="adtkwords" data-id="${p.id}" data-re="${r1}">Read it</button></div>
	${AD_TK.wkey && AD_TK.wkey.split(":")[1] === String(p.id) ? aiBox(AD_TK.wkey, { btn: "Read it again", wait: "Reading your offer…", by: "Claude read your words; nothing is sent until you tap Send offer.", show: AD_tkWordsShow(AD_TK.wkey, p, !!re) }) : ""}</div>`}`}</div>`;
});

/* ---------- C27 summer: plan my summer, and the cap outlook ----------
   In the offseason (draft, re-signing, free agency; not a fantasy draft) the steps banner on Moves (slot offsteps) gets
   "Plan my summer"; Home shows a one-line copy while a plan exists (slot home-top). Outside the offseason the cap sheet
   (slot cap-bottom) gets "Cap outlook". One ordinary call at low effort with a short plan (no background job, nothing
   kept on Netlify). The game sends the roster, contracts up, prices (askFor, or the game's own estimate before the
   draft sets them), commitments for three seasons, picks, needs, development ranges, the owner and the money, and the
   free agents (or, during the draft, other teams' contracts that are ending). Claude answers { summary, items: [{ step:
   resign | let_go | draft | sign | trade | keep, id, max_salary, years, position, budget, why }], outlook: [{ season,
   note }] } with only moves the game has (no extensions, no sign-and-trades). The game checks every item (ids exist and
   are his, re-sign items are contracts that are up, free agents are free agents) and drops the rest; it works out every
   money figure itself on each render (his price against the plan's limit, what letting him go frees, room after the
   plan, commitments by season) and ticks rows off or marks them red as the league moves ("signed with DAL"). Kept in
   KEEP (kind adv-summer, key = season) so the checklist lasts through the draft, re-signing and 30 days of free agency.
   One plan per summer unless "Plan again". Keys: summer:<league>:<season>:<n> and summer:<league>:<season>:out:<n>. */
const AD_SU = { n: {}, asked: new Set(), saved: new Set(), plans: {}, signed: [], fold: {}, hide: null, at: null };
on("load", () => { AD_SU.n = {}; AD_SU.asked.clear(); AD_SU.saved.clear(); AD_SU.plans = {}; AD_SU.signed = []; AD_SU.fold = {}; AD_SU.hide = null; AD_SU.at = null; });
const AD_suOff = () => !!G && off();
const AD_suKey = (out) => { const k = `${G.season}${out ? ":out" : ""}`; return `summer:${G.id}:${G.season}:${out ? "out:" : ""}${AD_SU.n[k] || 0}`; };
// Contracts that are up this summer: before re-signing, everyone whose deal ends with this season (but a player the
// front office's in-season extension already signed on, p.ext, when the build has them); then the re-sign list.
const AD_suUp = () => { const me = AD_me(); return G.phase === "resign" ? G.resign.map(byId).filter((p) => p && p.tid === me && p.ask != null) : G.phase === "draft" ? roster(me).filter((p) => (p.exp || 0) <= G.season && !p.ext) : []; };
// His price: the real one once the draft is over; before it, the game's own formula (endDraft's setAsk: fair() at next
// season's age, with your mood multiplier).
function AD_suPrice(p, y) {
	if (p.ask != null) return { a: askFor(p, y || p.askY), est: false, y: y || p.askY };
	const base = fair(ovrM(p), age(p) + 1), a = clamp(Math.round(base * mood(p).k * 10) / 10, MINSAL, MAXSAL);
	return { a: y ? clamp(Math.round(a * 1.05 * 10) / 10, MINSAL, MAXSAL) : a, est: true, y: y || null };
}
const AD_STEPS = [["resign", "Re-sign"], ["let_go", "Let go"], ["draft", "Draft"], ["sign", "Free agency"], ["trade", "Trades"], ["keep", "Keep"]];
AIF.summer = (key) => {
	const parts = key.split(":"), out = parts[3] === "out"; if (String(G.id) !== parts[1] || +parts[2] !== G.season || (!out && !AD_suOff()) || (out && AD_suOff())) return null;
	const me = AD_me(), t = team(me), o = G.owner, tot = AD_owTot(o), cy = capYear(), tax = TAXL(), last = (t.hist || [])[(t.hist || []).length - 1];
	const stash = (m) => { AD_SU.plans[key] = m; };
	let ident = "", plan = ""; try { ident = identity(me, dayCtx()); plan = stratSummary(); } catch (e) { ident = ident || ""; }
	const up = new Set(AD_suUp().map((p) => p.id)), pos = (k) => roster(me).filter((p) => AD_fits(p, k)).length;
	const d = G.phase === "draft" ? G.draft : null, faList = G.phase === "draft" ? G.players.filter((p) => p.tid >= 0 && p.tid !== me && (p.exp || 0) <= G.season && p.ovr >= 68).sort((a, b) => b.ovr - a.ovr).slice(0, 12) : G.players.filter((p) => p.tid === -1 && p.ask != null).sort((a, b) => b.ovr - a.ovr).slice(0, 15);
	const picks = d && !d.fantasy ? d.order.map((x, i) => (x === me && i >= d.i ? `#${i + 1} in this draft (round ${i < d.n ? 1 : 2})` : null)).filter(Boolean) : [];
	stash({ up: [...up], mine: roster(me).map((p) => p.id), fa: faList.map((p) => p.id), draft: picks.length > 0 });
	return { mode: out ? "outlook" : "summer", phase: G.phase, when: nowText(), season: seasonName(G.season), next: seasonName(cy), team: tFull(t), w: t.w, l: t.l, res: G.ures || (last ? AD_RES[last[3]] || "" : ""),
		rating: teamRating(me), ident, plan, counts: { G: pos("G"), F: pos("F"), C: pos("C") }, n: roster(me).length, rmin: RMIN, rmax: RMAX,
		cap: opt("cap"), tax: tax < 1e8 ? tax : 0, rules: AD_rules(), committed: [0, 1, 2].map((i) => ({ s: seasonName(cy + i), v: AD_r1(committed(cy + i)) })),
		owner: { total: AD_r1(tot), label: AD_owLabel(tot), yrs: o.yrs }, rule: AD_jobRule(), cash: AD_r1(G.fin.cash), budget: AD_r1(budget()), broke: broke(),
		roster: sortRoster(me).map((p) => { const pr = up.has(p.id) ? AD_suPrice(p) : null, m = up.has(p.id) ? mood(p) : null; return { id: p.id, ...AD_pp(p.id), age: age(p) + 1, value: AD_r1(asset(p)), style: styleOf(p).map(([l]) => l).slice(0, 2), dev: AD_devText(p), up: up.has(p.id), ...(pr ? { price: pr.a, est: pr.est, wants: p.askY || null, mood: m.f.map(([w, x]) => `${w} ${x > 0 ? "+" : "-"}${Math.round(Math.abs(x) * 100)}%`), no: m.no } : {}) }; }),
		picks: [...picks, ...tradablePicks(me).filter((k) => !(d && k.y === G.season)).map((k) => `${pkLabel(k)} (value ${AD_r1(pickVal(k))})`)].slice(0, 8),
		fa: faList.map((p) => (G.phase === "draft" ? { id: p.id, ...AD_pp(p.id), age: age(p) + 1, team: team(p.tid).ab } : { id: p.id, n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, price: userAsk(p), wants: p.askY })),
		faNote: G.phase === "draft" ? "These players' contracts end; most good ones re-sign with their teams after the draft (about 85% of those rated 70+, or 25 and under with potential 74+), and the rest become free agents." : G.phase === "fa" ? `Day ${G.faDay || 0} of ${FA_DAYS} of free agency.` : "Free agency opens after re-signing." };
};
// Claude's plan, checked against the league as it was planned for; every money figure is worked out again on display.
function AD_suPlan(key, r) {
	const d = (r && r.data) || {}, m = AD_SU.plans[key], items = []; let bad = 0; if (!m) return null;
	const up = new Set(m.up), mine = new Set(m.mine), fa = new Set(m.fa);
	for (const x of Array.isArray(d.items) ? d.items : []) {
		const step = AD_STEPS.find((s) => s[0] === (x && x.step)), id = x && Number.isInteger(x.id) ? x.id : null, p = id != null ? byId(id) : null, pos = x && ["G", "F", "C"].includes(x.position) ? x.position : "";
		const num = (v, lo, hi) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v * 10) / 10)) : null);
		const it = { step: step && step[0], id, pos, max: num(x && x.max_salary, MINSAL, MAXSAL), years: x && Number.isInteger(x.years) && x.years >= 1 && x.years <= 4 ? x.years : null, budget: num(x && x.budget, 0, 200), why: AD_cut(x && x.why, 220) };
		let ok = !!step;
		if (ok && (it.step === "resign" || it.step === "let_go")) ok = !!p && up.has(id);
		else if (ok && it.step === "keep") ok = !!p && mine.has(id);
		else if (ok && it.step === "trade") ok = (!!p && mine.has(id)) || (id == null && !!pos);
		else if (ok && it.step === "sign") ok = id == null ? !!pos || it.budget != null : !!p && fa.has(id);
		else if (ok && it.step === "draft") ok = id == null && m.draft;
		if (!ok) { bad++; continue; }
		items.push(it); if (items.length === 10) break;
	}
	const outlook = AD_strs(d.outlook, 3, 260);
	return { summary: AD_cut(d.summary, 400), items, outlook, bad };
}
// One row's state now, in the game's words: { st: "done" | "open" | "bad", t, btn }.
function AD_suRow(it) {
	const me = AD_me(), p = it.id != null ? byId(it.id) : null, yrs = (y) => `${y} year${y > 1 ? "s" : ""}`;
	if (it.step === "resign") {
		if (!p) return { st: "bad", t: "He is no longer in the league." };
		if (p.tid === me && (p.exp || 0) >= capYear() && G.phase !== "draft" && p.ask == null) return { st: "done", t: `Re-signed: ${money(p.sal)} a year through ${seasonName(p.exp)}.` };
		if (p.tid !== me) return { st: "bad", t: p.tid >= 0 ? `Signed with ${team(p.tid).ab}.` : "He became a free agent." };
		if (mood(p).no) return { st: "bad", t: "He will not re-sign: he wants to play for a winner." };
		const pr = AD_suPrice(p, it.years), lim = it.max != null ? it.max : null;
		return { st: "open", t: `${pr.est ? "He should ask about" : "He asks"} ${money(pr.a)}${pr.y ? ` for ${yrs(pr.y)}` : ""}${pr.est ? " (prices are set after the draft)" : ""}.${lim != null ? ` The plan's limit: ${money(lim)}. ${pr.a <= lim + 1e-9 ? "Fits." : `${money(pr.a - lim)} over it.`}` : ""}`, btn: G.phase === "resign" ? ["player", p.id, "See his contract"] : null };
	}
	if (it.step === "let_go") {
		if (!p) return { st: "done", t: "Gone." };
		if (p.tid === me && (p.exp || 0) >= capYear() && p.ask == null && G.phase !== "draft") return { st: "bad", t: `You re-signed him: ${money(p.sal)} a year.` };
		if (p.tid !== me) return { st: "done", t: p.tid >= 0 ? `Gone: signed with ${team(p.tid).ab}.` : "Gone: he is a free agent." };
		return { st: "open", t: `Letting him go keeps about ${money(AD_suPrice(p).a)} a year free. He leaves when you finish re-signing.` };
	}
	if (it.step === "keep") return !p ? { st: "bad", t: "He is no longer in the league." } : p.tid === me ? { st: "open", t: "On your team." } : { st: "bad", t: p.tid >= 0 ? `Now with ${team(p.tid).ab}.` : "He left." };
	if (it.step === "trade") {
		if (p) return p.tid !== me ? { st: "done", t: p.tid >= 0 ? `Traded to ${team(p.tid).ab}.` : "Gone." } : { st: "open", t: tradeShut() ? "Trading is shut right now." : "Still on your team.", btn: tradeShut() ? null : ["addlshop", p.id, "See what teams would give"] };
		return { st: "open", t: `A trade for ${AD_POSL.find((x) => x[0] === it.pos)[1].toLowerCase()}.`, btn: tradeShut() ? null : ["addlfind", it.pos, "Find me a trade"] };
	}
	if (it.step === "draft") {
		const got = roster(me).filter((q) => q.mine && q.fresh === G.season && (!it.pos || AD_fits(q, it.pos)));
		if (got.length) return { st: "done", t: `Drafted ${got.map((q) => q.n).join(", ")}.` };
		if (G.phase !== "draft") return { st: "bad", t: "The draft is over." };
		return { st: "open", t: `${it.pos ? `A ${AD_POSL.find((x) => x[0] === it.pos)[1].toLowerCase().replace(/s$/, "")}` : "The best player left"} with your pick.`, btn: UI.tab === "moves" && UI.moves === "draft" ? null : ["adsugo", "draft", "Open the draft"] };
	}
	// sign
	const got = AD_SU.signed.map(byId).filter((q) => q && q.tid === me && (!it.pos || AD_fits(q, it.pos)) && (it.budget == null || q.sal <= it.budget + 1e-9));
	if (p && p.tid === me) return { st: "done", t: `Signed: ${money(p.sal)} a year.` };
	if (got.length && !p) return { st: "done", t: `Signed ${got.map((q) => q.n).join(", ")}.` };
	if (p && p.tid >= 0 && (p.exp || 0) > G.season) return { st: "bad", t: `${p.tid === me ? "" : `He stayed with or signed with ${team(p.tid).ab}.`}` };
	if (p && p.tid === -1) return { st: "open", t: `He asks ${money(userAsk(p))} for ${yrs(p.askY)}${it.budget != null ? `; the plan's budget is ${money(it.budget)}` : ""}.`, btn: ["player", p.id, "See him"] };
	return { st: "open", t: `${it.pos ? AD_POSL.find((x) => x[0] === it.pos)[1] : "Anyone"}${it.budget != null ? ` for about ${money(it.budget)} a year` : ""}.${p ? ` ${p.n}'s contract ends; he may re-sign first.` : ""}`, btn: G.phase === "fa" ? ["adsugo", "fa", "Open free agents"] : null };
}
// The summer plan's free-agency steps in words, for the shopping list's facts (C20): [] when there is no plan.
function AD_suFaRows() {
	try {
		if (!off()) return [];
		const key = AD_suKey(false), r = AI[key]; if (!r || r.st !== "done") return [];
		const pl = AD_suPlan(key, r); if (!pl) return [];
		return pl.items.filter((it) => it.step === "sign").slice(0, 4).map((it) => { const p = it.id != null ? byId(it.id) : null; return `${p ? p.n : it.pos ? AD_POSL.find((x) => x[0] === it.pos)[1].toLowerCase() : "anyone"}${it.budget != null ? ` for about ${money(it.budget)} a year` : ""}${it.why ? ` (${it.why})` : ""}`; });
	} catch (e) { featureFailed("advisors summer plan rows", e); return []; }
}
// Room after the plan: next season's commitments plus the re-signings it keeps (at their price now), against the cap.
function AD_suRoom(pl) {
	const me = AD_me(), keep = pl.items.filter((it) => it.step === "resign").map((it) => byId(it.id)).filter((p) => p && p.tid === me && !(p.ask == null && (p.exp || 0) >= capYear() && G.phase !== "draft"));
	const owed = committed(capYear()) + keep.reduce((s, p) => s + AD_suPrice(p).a, 0);
	return { owed: AD_r1(owed), room: AD_r1(opt("cap") - owed), est: keep.some((p) => p.ask == null) };
}
function AD_suShow(key, r) {
	const pl = AD_suPlan(key, r), out = key.split(":")[3] === "out"; if (!pl) return AD_unusable(key, "This plan is out of date. Plan again.");
	if (!pl.items.length && !pl.outlook.length) return AD_unusable(key, "Claude's plan didn't match your roster, so the game left it out.");
	const rows = AD_STEPS.map(([k, l]) => {
		const its = pl.items.filter((it) => it.step === k); if (!its.length) return "";
		const body = its.map((it, i) => {
			const p = it.id != null ? byId(it.id) : null, s = AD_suRow(it), who = p ? `<button class="linkbtn" data-a="player" data-id="${p.id}">${esc(p.n)}</button>` : "";
			const b = s.btn ? `<button class="btn alt adsubtn" data-a="${s.btn[0]}" ${s.btn[0] === "player" || s.btn[0] === "addlshop" ? `data-id="${s.btn[1]}"` : `data-k="${esc(String(s.btn[1]))}"`}${s.btn[0] === "addlfind" ? ' data-g="now"' : ""}>${esc(s.btn[2])}</button>` : "";
			return `<div class="adsu ${s.st}"><span class="adsumark">${s.st === "done" ? "✓" : s.st === "bad" ? "✗" : "○"}</span><div>${who ? `${who} ` : ""}<span class="sub" style="display:inline">${esc(s.t)}</span>${it.why ? `<span class="adwhy">${esc(it.why)}</span>` : ""}${s.st === "open" ? b : ""}</div></div>`;
		}).join("");
		const done = its.filter((it) => AD_suRow(it).st === "done").length, f = AD_SU.fold[k];
		return `<div class="adsusec"><button class="linkbtn adsuh" data-a="adsufold" data-k="${k}">${esc(l)} <span class="sub" style="display:inline">${done} of ${its.length} done</span> ${f ? "▸" : "▾"}</button>${f ? "" : body}</div>`;
	}).join("");
	const room = AD_suRoom(pl), cy = capYear();
	const outl = [0, 1, 2].map((i) => { const y = cy + i, o = pl.outlook[i]; return `<p><strong>${seasonName(y)}:</strong> ${money(committed(y))} already owed${o ? `. ${esc(o)}` : "."}</p>`; }).join("");
	return `${pl.summary ? `<p><strong>${esc(pl.summary)}</strong></p>` : ""}${out ? "" : `<p class="note">If you follow this plan you'll owe ${money(room.owed)} next season${room.est ? " (prices for your own players are the game's estimate until the draft is over)" : ""}: ${room.room >= 0 ? `${money(room.room)} of cap room` : `${money(-room.room)} over the cap`}.</p>`}
	${rows}<p class="note" style="margin-top:8px"><strong>Cap outlook</strong></p>${outl}
	${pl.bad ? AD_note(`${pl.bad} of Claude's steps named players or moves the game couldn't use and ${pl.bad === 1 ? "was" : "were"} left out.`) : ""}
	<button class="btn alt" data-a="adsuagain" data-k="${out ? "out" : ""}">Plan again</button>`;
}
function AD_suSeed() {
	const tag = `${G.id}|${G.season}`; if (AD_SU.asked.has(tag)) return; AD_SU.asked.add(tag);
	Promise.resolve(KEEP.get("adv-summer", String(G.season))).then((v) => {
		if (!v || typeof v.key !== "string" || !v.data || !v.m || v.key.split(":")[1] !== String(G.id) || +v.key.split(":")[2] !== G.season) return;
		AD_SU.signed = Array.isArray(v.signed) ? v.signed.filter(Number.isInteger) : [];
		const n = +v.key.split(":").pop() || 0; if ((AD_SU.n[String(G.season)] || 0) > n) return;
		AD_SU.n[String(G.season)] = n; AD_SU.saved.add(v.key); AD_SU.plans[v.key] = v.m; if (!AI[v.key]) AI[v.key] = { st: "done", data: v.data };
		renderKeepTyping();
	}).catch((e) => featureFailed("advisors summer keep", e));
}
const AD_suPut = (key, data) => Promise.resolve(KEEP.put("adv-summer", String(G.season), { key, data, m: AD_SU.plans[key] || null, signed: AD_SU.signed.slice(), made: Date.now() })).catch((e) => featureFailed("advisors summer keep", e));
// Free agents you sign this summer, for the plan's free-agency rows (kept with the plan).
on("sign", (p, tid, sal, years, prev) => {
	if (!G || !p || tid !== AD_me() || prev !== -1 || !off()) return;
	AD_SU.signed.push(p.id); const key = AD_suKey(false), r = AI[key];
	if (r && r.st === "done" && r.data) AD_suPut(key, r.data);
});
on("seasonStart", () => { AD_SU.signed = []; });
ACTS.adsuagain = (d) => { const k = `${G.season}${d.k === "out" ? ":out" : ""}`; AD_SU.n[k] = (AD_SU.n[k] || 0) + 1; aiFetch(AD_suKey(d.k === "out")); };
ACTS.adsufold = (d) => { AD_SU.fold[d.k] = !AD_SU.fold[d.k]; };
const AD_suHidden = () => (AD_SU.hide != null ? AD_SU.hide : AD_draftMoving(AD_SU.at));
ACTS.adsuhide = () => { AD_SU.hide = !AD_suHidden(); };
ACTS.adsugo = (d) => { AD_SU.hide = false; UI.sheet = null; UI.tab = "moves"; UI.moves = d.k === "draft" ? "draft" : d.k === "fa" ? "fa" : "resign"; window.scrollTo(0, 0); };
addSlot("ai-actions", (key, r) => {
	if (!/^summer:[^:]+:\d+:\d+$/.test(key) || !r || !r.data || AD_SU.saved.has(key) || !AD_SU.plans[key]) return "";
	AD_SU.saved.add(key); AD_SU.at = AD_draftAt(); AD_suPut(key, r.data); return "";
});
const AD_suBox = (out) => {
	const key = AD_suKey(out);
	return aiBox(key, { btn: out ? "Cap outlook" : "Plan my summer", about: out ? "Sends your contracts and what you owe in the next three seasons to Claude, which writes a short outlook. The amounts are the game's." : "Sends your roster, the contracts that are up with the game's prices, what you owe for three seasons, your picks, the free agents and the owner's mood to Claude, which writes a short plan. The game checks every step, works out every amount and ticks the plan off as you go. Takes up to half a minute.", wait: out ? "Looking ahead…" : "Your front office is meeting. This can take up to half a minute.", by: out ? "Claude's notes. Every amount is the game's." : "Claude's plan. Every amount and every tick is the game's, worked out again each time you look. Kept for this summer.", show: (x) => AD_suShow(key, x) });
};
addSlot("offsteps", (ph) => {
	if (!AD_suOff() || (G.draft && G.draft.fantasy && ph === "draft")) return "";
	AD_suSeed();
	const key = AD_suKey(false), r = AI[key], done = r && r.st === "done";
	// (shrunk by the draft moving on only once it has been drawn whole and kept: see AD_draftMoving)
	const pl0 = done ? AD_suPlan(key, r) : null;
	if (pl0 && (pl0.items.length || pl0.outlook.length) && AD_suHidden() && (AD_SU.hide === true || AD_SU.saved.has(key))) { const pl = pl0, n = pl.items.filter((it) => AD_suRow(it).st === "done").length; return `<div class="adv adsuwrap"><p class="note"><strong>Summer plan:</strong> ${n} of ${pl.items.length} done. <button class="linkbtn" data-a="adsuhide">Show</button></p></div>`; }
	return `<div class="adv adsuwrap">${done ? `<p class="note"><strong>Your summer plan</strong> <button class="linkbtn" data-a="adsuhide">Hide</button></p>` : ""}${AD_suBox(false)}</div>`;
});
addSlot("home-top", () => {
	if (!AD_suOff()) return "";
	AD_suSeed();
	const key = AD_suKey(false), r = AI[key]; if (!r || r.st !== "done") return "";
	const pl = AD_suPlan(key, r); if (!pl || !pl.items.length) return "";
	const n = pl.items.filter((it) => AD_suRow(it).st === "done").length, bad = pl.items.filter((it) => AD_suRow(it).st === "bad").length;
	return `<section class="adv"><p class="note"><strong>Summer plan:</strong> ${n} of ${pl.items.length} done${bad ? `, ${bad} can't happen now` : ""}. <button class="linkbtn" data-a="adsugo" data-k="${G.phase === "draft" ? "draft" : G.phase === "fa" ? "fa" : "resign"}">Open it</button></p></section>`;
});
addSlot("cap-bottom", () => {
	if (!G || AD_suOff()) return "";
	return `<section class="adv"><h2 class="d" style="font-size:22px">This season and the next two</h2>${AD_suBox(true)}</section>`;
});

/* ---------- C28 ask: the assistant GM looks things up and checks its ideas ----------
   The "Ask your assistant GM" box on Home, drawn here through the new slot ask-box (askHtml uses it when a feature
   draws the box; the question field #askq and the Ask button, the built-in askgm action and the ask: keys stay as they
   are). Before the call the game does the lookups itself (AD_gmLook): the rosters and contracts of teams named in the
   question, the details of players named, the free agents' prices for every length and whether you could sign each now
   (askFor, canSignAt), and the game's own price (the "What would it take?" search on a copy) for up to four trade
   targets named or fitting the position asked about. Follow-ups carry the last three exchanges of the conversation as
   plain text, with the game's checks of the earlier ideas; "Start a new conversation" clears them. Claude answers
   { answer, ideas: [{ kind: trade | sign | player, send, get, send_picks, get_picks, id, years }] } (the ask kind now has
   a schema). The game checks every idea before it becomes a button: a trade with tradeCheck (and, when they want more,
   its own price to get it done), a signing with askFor and canSignAt, a player by id; anything that fails says why.
   "Ask again with the game's checks" sends those checks back as a follow-up. Nothing changes the league from here. */
const AD_GM = { since: 0, look: {}, checks: {} };
on("load", () => { AD_GM.since = 0; AD_GM.look = {}; AD_GM.checks = {}; });
const AD_gmT = (key) => +String(key).split(":")[1] || 0;
const AD_gmP = (p) => ({ id: p.id, ...pInfo(p, p.tid === -1 && p.ask != null ? userAsk(p) : null) });
const AD_gmPk = (k) => ({ k: pkKey(k), l: pkLabel(k) });
// The game's lookups for a question: teams and players it names, the position and topic it asks about.
// Names as typed on a phone: any case, accents left off (Jokic for Jokić), curly or straight apostrophes, possessives
// ("the Kings' roster", "Harden's contract") and punctuation all match.
const AD_norm = (x) => ` ${String(x || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’`]s\b/g, "").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim()} `;
function AD_gmLook(q) {
	// Whole words only, for every alternative (and the plurals and endings listed): "postseason" is not "post", "budget"
	// not "get", "prime" not "rim", "ideal" not "deal", "escape" not "cap", "drawing" not "wing", "points" not "point".
	// "A big" alone is a center ("sign a big", "a big who can rebound"), but not "a big trade" or "a big contract".
	const me = AD_me(), words = AD_norm(q), has = (w) => new RegExp(`\\b(?:${w})\\b`, "i").test(words);
	const teams = G.teams.filter((t) => t.tid !== me && (words.includes(AD_norm(t.name)) || words.includes(AD_norm(t.name + "s")) || words.includes(AD_norm(t.region)) || new RegExp(`\\b${t.ab}\\b`).test(q))).slice(0, 2);
	const last = (p) => AD_norm(p.n).trim().split(" ").slice(-1)[0], pool = G.players.filter((p) => p.tid >= -1);
	const byLast = new Map(); for (const p of pool) { const l = last(p); byLast.set(l, byLast.has(l) ? null : p); }
	const players = pool.filter((p) => words.includes(AD_norm(p.n)) || (last(p).length >= 4 && byLast.get(last(p)) === p && words.includes(` ${last(p)} `))).slice(0, 4);
	const pos = has("guards?|point|ball.?handl(?:er|ers|ing)|shooters?") ? "G" : has("centers?|bigs|big (?:man|men)|(?:a|another) big(?= $| (?:who|that|to|and|or|for|with|in)\\b)|rims?|post|post players?|rebound(?:s|ing|er|ers)?") ? "C" : has("forwards?|wings?") ? "F" : "";
	const tradeQ = has("trad(?:e|es|ed|er|ers|ing)|deal(?:s|t|ing)?|acquir(?:e|es|ed|ing)|targets?|targeted|targeting|get|getting|swap(?:s|ped|ping)?|upgrad(?:e|es|ed|ing)") || players.some((p) => p.tid >= 0 && p.tid !== me) || teams.length > 0, signQ = has("sign|signs|signing|signed|free.?agents?|free.?agency|cap|room|afford(?:s|ed|able)?|money|budgets?|contracts?");
	const look = [], out = {};
	if (teams.length) { out.teams = teams.map((t) => ({ name: tFull(t), w: t.w, l: t.l, rank: confRank(t), pay: AD_r1(payroll(t.tid)), roster: sortRoster(t.tid).map((p) => ({ ...AD_gmP(p), value: AD_r1(asset(p)) })), picks: tradablePicks(t.tid).map(AD_gmPk) })); look.push(...teams.map((t) => `the ${t.name}${/s$/i.test(t.name) ? "'" : "'s"} roster`)); }
	if (players.length) { out.players = players.map((p) => ({ ...AD_gmP(p), where: AD_where(p), value: p.tid >= 0 ? AD_r1(asset(p)) : null, r: RLAB.filter(([, k]) => p.r[k] != null).map(([l, k]) => [l, p.r[k]]), style: styleOf(p).map(([l]) => l), inj: p.inj ? `${p.inj} games (${p.injN || "injury"})` : "" })); look.push(...players.map((p) => p.n)); }
	if (signQ || pos || !tradeQ) {
		const fa = G.players.filter((p) => p.tid === -1 && p.ask != null && AD_fits(p, pos)).sort((a, b) => b.ovr - a.ovr).slice(0, 10);
		out.fa = fa.map((p) => { const ys = []; for (let y = 1; y <= AD_yMax(p); y++) ys.push({ y, a: askFor(p, y), ok: canSignAt(p, y) }); return { id: p.id, n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, wants: p.askY, prices: ys }; });
		if (fa.length) look.push(`free agents' prices${pos ? ` (${AD_POSL.find((x) => x[0] === pos)[1].toLowerCase()})` : ""}`);
	}
	if (tradeQ && !tradeShut()) {
		const mine = sortRoster(me), st = mine.filter((p) => !p.inj).slice(0, 5), fitS = st.filter((p) => AD_fits(p, pos)), bar = Math.min(...(fitS.length ? fitS : st).map((p) => p.ovr));
		const named = players.filter((p) => p.tid >= 0 && p.tid !== me && AD_live(p)), inTeams = teams.length ? new Set(teams.map((t) => t.tid)) : null;
		const more = G.players.filter((p) => p.tid >= 0 && p.tid !== me && AD_live(p) && (p.inj || 0) <= 10 && AD_fits(p, pos) && p.ovr >= bar + 2 && p.ovr <= bar + 12 && (!inTeams || inTeams.has(p.tid)) && !named.includes(p)).sort((a, b) => asset(a) - asset(b));
		out.prices = [];
		for (const p of [...named, ...more].slice(0, 6)) {
			const d = AD_buy({ tid: p.tid, A: [], B: [p.id], PA: [], PB: [] }, (q) => q.ovr < p.ovr, new Set(AD_TF.keep));
			out.prices.push(d ? { get: AD_gmP(p), team: team(p.tid).ab, send: d.A.map((id) => AD_gmP(byId(id))), sendPicks: d.PA.map((k) => ({ k, l: AD_pkL(k) })) } : { get: AD_gmP(p), team: team(p.tid).ab, none: true });
			if (out.prices.length >= 4) break;
		}
		if (out.prices.length) look.push(`${out.prices.length} trade price${out.prices.length === 1 ? "" : "s"} worked out by the game`);
	}
	return { out, look };
}
// The game's check of one idea, with what to show and how to act on it.
function AD_gmCheck(x) {
	const me = AD_me(), ids = (a) => (Array.isArray(a) ? a.filter(Number.isInteger).slice(0, 5) : []), ks = (a) => (Array.isArray(a) ? a.filter((k) => typeof k === "string").slice(0, 4) : []);
	if (!x || typeof x !== "object") return null;
	if (x.kind === "player") { const p = Number.isInteger(x.id) ? byId(x.id) : null; return p ? { kind: "player", p, ok: true, t: AD_where(p) } : null; }
	if (x.kind === "sign") {
		const p = Number.isInteger(x.id) ? byId(x.id) : null; if (!p) return null;
		if (p.tid !== -1 || p.ask == null) return { kind: "sign", p, ok: false, t: p.tid >= 0 ? `He is with ${team(p.tid).ab}, not a free agent.` : "He isn't a free agent." };
		const y = Number.isInteger(x.years) && x.years >= 1 && x.years <= AD_yMax(p) ? x.years : p.askY, a = askFor(p, y), can = canSignAt(p, y);
		return { kind: "sign", p, y, a, ok: can, t: can ? `${y} year${y > 1 ? "s" : ""} at ${money(a)}: you can sign him now.` : `${y} year${y > 1 ? "s" : ""} at ${money(a)}: ${G.phase === "resign" ? "signing opens after re-signing" : AD_faWhyNot(a, roster(me).length, payroll(me)) || "not possible now"}.` };
	}
	if (x.kind === "trade") {
		const A = ids(x.send), B = ids(x.get), PA = ks(x.send_picks), PB = ks(x.get_picks), them = B.map(byId).filter(Boolean);
		const tid = them.length ? them[0].tid : PB.length && pkFind(PB[0]) ? pkFind(PB[0]).t : null;
		if (tid == null || tid < 0 || tid === me || them.some((p) => p.tid !== tid) || !(A.length + PA.length) || !(B.length + PB.length)) return { kind: "trade", ok: false, bad: true, t: "That trade didn't name players and picks the game could put together." };
		const d = { tid, A, B, PA, PB }, j = AD_judge(d);
		if (j.ok) return { kind: "trade", d, ok: true, t: j.msg };
		let fix = null;
		if (!j.gone && /want more|not interested/.test(j.msg)) { const top = Math.max(0, ...them.map((p) => p.ovr)); fix = AD_buy({ tid, A: A.slice(), B: B.slice(), PA: PA.slice(), PB: PB.slice() }, (q) => !top || q.ovr < top, new Set(AD_TF.keep)); }
		return { kind: "trade", d, ok: false, t: j.msg, fix };
	}
	return null;
}
const AD_gmChecks = (key, r) => (AD_GM.checks[key] = (Array.isArray(r && r.data && r.data.ideas) ? r.data.ideas : []).slice(0, 3).map(AD_gmCheck).filter(Boolean));
// The checks in words, for the next question's facts.
const AD_gmCheckText = (c) => c.kind === "trade" ? (c.bad ? c.t : `a trade with the ${team(c.d.tid).name} (send ${[...c.d.A.map((id) => (byId(id) || {}).n), ...c.d.PA.map(AD_pkL)].join(", ")}; get ${[...c.d.B.map((id) => (byId(id) || {}).n), ...c.d.PB.map(AD_pkL)].join(", ")}): the game says ${c.t}${c.fix ? ` What it would take: add ${[...c.fix.A.filter((id) => !c.d.A.includes(id)).map((id) => (byId(id) || {}).n), ...c.fix.PA.filter((k) => !c.d.PA.includes(k)).map(AD_pkL)].join(", ")}.` : ""}`)
	: c.kind === "sign" ? `signing ${c.p.n}: ${c.t}` : `${c.p.n}: ${c.t}`;
// The conversation so far: the last three exchanges since it started, oldest first.
function AD_gmHistory(key) {
	const t = AD_gmT(key);
	return (UI.asks || []).filter((a) => AD_gmT(a.key) < t && AD_gmT(a.key) >= AD_GM.since).slice(-3).map((a) => {
		const r = AI[a.key], ans = r && r.st === "done" ? (r.data && typeof r.data.answer === "string" ? r.data.answer : r.text || "") : "";
		const ch = r && r.st === "done" && r.data ? (AD_GM.checks[a.key] || AD_gmChecks(a.key, r)) : [];
		return { q: AD_cut(a.q, 300), a: AD_cut(ans, 600), checks: ch.map(AD_gmCheckText).slice(0, 3).map((x) => AD_cut(x, 260)) };
	}).filter((x) => x.a);
}
// Facts: the built-in ones, with ids on every player, plus the game's lookups and the conversation.
const AD_ask0 = AIF.ask;
AIF.ask = (key) => {
	const b = AD_ask0(key); if (!b) return b;
	const me = AD_me(), a = (UI.asks || []).find((x) => x.key === key), L = AD_gmLook(a ? a.q : "");
	AD_GM.look[key] = L.look;
	const f = { ...b, roster: sortRoster(me).map((p) => ({ ...AD_gmP(p), value: AD_r1(asset(p)) })), myPicks: tradablePicks(me).map(AD_gmPk),
		fa: G.players.filter((p) => p.tid === -1).sort((x, y) => y.ovr - x.ovr).slice(0, 10).map(AD_gmP),
		targets: G.players.filter((p) => p.tid >= 0 && p.tid !== me).sort((x, y) => y.ovr - x.ovr).slice(0, 15).map((p) => ({ ...AD_gmP(p), n: p.n + ", " + team(p.tid).ab })),
		look: L.out, looked: L.look, history: AD_gmHistory(key), tradeOpen: !tradeShut(), signOpen: G.phase !== "resign" };
	// keep under the function's 16 KB: the conversation goes first, then the lookups
	const size = () => JSON.stringify({ kind: "ask", facts: f }).length;
	while (size() > 15000 && f.history.length) f.history.shift();
	for (const k of ["players", "fa", "prices", "teams"]) if (size() > 15000) delete f.look[k];
	return f;
};
function AD_gmShow(key) {
	return (r) => {
		const d = r && r.data;
		if (!d) return aiText(r && r.text, false);
		const cs = AD_GM.checks[key] || AD_gmChecks(key, r), look = AD_GM.look[key] || [];
		const cards = cs.map((c, i) => {
			if (c.kind === "player") return `<div class="adcard"><p><strong>${plink(c.p.id, c.p.n)}</strong> <span class="sub" style="display:inline">${esc(c.p.pos)} · ${ovrIn2(c.p)} · ${esc(c.t)}</span></p><button class="btn alt" data-a="player" data-id="${c.p.id}">See him</button></div>`;
			if (c.kind === "sign") return `<div class="adcard"><p><strong>Sign ${plink(c.p.id, c.p.n)}</strong> <span class="sub" style="display:inline">${esc(c.p.pos)} · ${ovrIn(c.p)}</span></p><p class="${c.ok ? "good" : "bad"}"><strong>The game says: ${esc(c.t)}</strong></p>${c.ok ? `<button class="btn go" data-a="sign" data-id="${c.p.id}" data-y="${c.y}">Sign him: ${c.y} yr${c.y > 1 ? "s" : ""} · ${money(c.a)}</button>` : `<button class="btn alt" data-a="player" data-id="${c.p.id}">See him</button>`}</div>`;
			if (c.bad) return `<div class="adcard">${AD_note(esc(c.t))}</div>`;
			const t = team(c.d.tid);
			return `<div class="adcard"><p class="adhead"><strong>Trade with the ${esc(t.region)} ${esc(t.name)}</strong></p><p><span class="adl">You send</span>${AD_side(c.d.A, c.d.PA)}</p><p><span class="adl">You get</span>${AD_side(c.d.B, c.d.PB)}</p>
			<p class="${c.ok ? "good" : "bad"}"><strong>The game says: ${esc(c.t)}</strong></p>
			${c.ok ? `<button class="btn go" data-a="adgmload" data-k="${esc(key)}" data-i="${i}">Load this trade</button>` : c.fix ? `<p><span class="adl">What it would take, by the game</span>${AD_side(c.fix.A, c.fix.PA)}</p><button class="btn alt" data-a="adgmload" data-k="${esc(key)}" data-i="${i}" data-fix="1">Load the game's version</button>` : ""}</div>`;
		}).join("");
		const failed = cs.some((c) => !c.ok && c.kind !== "player");
		return `${aiText(d.answer, false)}${look.length ? `<p class="note">The game looked up: ${esc(look.join(", "))}.</p>` : ""}${cards ? `<p class="note"><strong>Checked by the game</strong></p>${cards}` : ""}
		${failed ? `<button class="btn alt" data-a="adgmfix" data-k="${esc(key)}">Ask again with the game's checks</button>` : ""}`;
	};
}
ACTS.adgmload = (d) => {
	const c = (AD_GM.checks[d.k] || [])[+d.i], deal = c && (d.fix ? c.fix : c.d); if (!deal) return;
	const j = AD_judge(deal); if (j.gone || tradeShut()) { toast(j.gone ? j.msg : "Trading is shut right now."); return false; }
	UI.tradeTid = deal.tid; UI.tradeA = deal.A.slice(); UI.tradeB = deal.B.slice(); UI.tradePA = deal.PA.slice(); UI.tradePB = deal.PB.slice(); UI.block = null; UI.tab = "moves"; UI.moves = "trade";
	toast(`Loaded the trade. ${j.ok ? "Check it, then tap Make this trade." : j.msg}`); window.scrollTo(0, 0);
};
ACTS.adgmfix = () => { const q = "The game checked your ideas (see above). Adjust them so they work, or say plainly if nothing does."; const key = "ask:" + Date.now(); UI.asks = [...(UI.asks || []), { q, key }].slice(-4); aiFetch(key); };
ACTS.adgmnew = () => { AD_GM.since = Date.now(); UI.asks = []; };
addSlot("ask-box", () => {
	if (!G) return "";
	const asks = (UI.asks || []).slice().reverse(), conv = (UI.asks || []).filter((a) => AD_gmT(a.key) >= AD_GM.since).length;
	return `<section><h2 class="d">Ask your assistant GM</h2><p class="note">Ask about your roster, the cap, free agents or trade targets. The game looks up the teams and players you name, and checks every trade or signing suggested before it becomes a button. Your question and your team's facts go to Claude.</p>
	<div class="row"><input type="text" id="askq" maxlength="300" placeholder="Who could fix our defense under $10M?" value="${esc(UI.askQ || "")}" aria-label="Your question"><button class="btn go" style="width:auto" data-a="askgm">Ask</button></div>
	${conv ? `<p class="note">Follow-up questions include your last three exchanges. <button class="linkbtn" data-a="adgmnew">Start a new conversation</button></p>` : ""}
	${asks.map((a) => `<p class="note" style="margin-top:12px"><b>You asked:</b> ${esc(a.q)}</p>${aiBox(a.key, { btn: "Try again", about: "", wait: (AD_GM.look[a.key] || []).length ? `The game looked up ${AD_GM.look[a.key].join(", ")}. Thinking it over…` : "Thinking it over…", by: "Claude, from your league's facts and the game's lookups. Every button was checked by the game.", show: AD_gmShow(a.key) })}`).join("")}</section>`;
});

/* ---------- test hooks ---------- */
if (window.HG) window.HG.AD = { AD_cmpShow, AD_devText, AD_range, AD_ages, AD_evWords, AD_events, AD_EV, AD_jobWhen, AD_safeReviews, AD_tkUntil, AD_tkSpan, AD_PK, AD_TF, AD_TFC, AD_tfCands, AD_tfKey, AD_judge, AD_after, AD_withTrade, AD_PG, AD_next, AD_pgKey, AD_practice, AD_pgPlan, AD_TO, AD_toKey, AD_toCheck, AD_LK, AD_lkFlags, AD_lkKey, AD_lkT, AD_OW, AD_owEvent, AD_owKey, AD_ownerGoals,
	AD_DB, AD_dbOn, AD_dbOddsNow, AD_dbOrder, AD_dbKey, AD_dbPlan, AD_DL, AD_dlOn, AD_dlKey, AD_race, AD_rest, AD_dlMoves, AD_dlPrice,
	AD_FA, AD_faKey, AD_faOn, AD_faPool, AD_faPaper, AD_faPlan, AD_faOdds,
	AD_CT, AD_ctKey, AD_ctCands, AD_ctDeal, AD_tsig, AD_AT, AD_atFact, AD_TK, AD_tkRule, AD_tkFloor, AD_tkFrac, AD_tkOffer, AD_tkTalk, AD_tkDay, AD_tkMigrate, AD_tkCan,
	AD_SU, AD_suKey, AD_suPlan, AD_suRow, AD_suRoom, AD_suPrice, AD_suUp,
	AD_GM, AD_gmLook, AD_gmCheck, AD_gmHistory,
	AD_faWhyNot, AD_norm, AD_jobRule, AD_owTot, AD_ctValue, AD_dbSlots };

/* ---------- menu rows (addNav in app.js; notes/stage-26-navigation-and-verification.md lists every row) ---------- */
addNav({ id: "hc-locker", area: "home", ord: 62, label: "Locker room", hint: "Players who want a word with you", words: "locker room players unhappy minutes talk message", when: () => navCard("locker") || "Nobody is asking for a word right now.", to: { hc: "locker" } });
addNav({ id: "hc-deadline", area: "home", ord: 63, label: "Trade deadline: buy, sell or hold?", hint: "Your front office weighs in before the deadline", words: "deadline buy sell hold advice trade", when: () => navCard("deadline") || "Shows in the weeks before the trade deadline.", to: { hc: "deadline" } });
addNav({ id: "hc-tonight", area: "home", ord: 65, label: "Your next game", hint: "A scouting report on the opponent, and a game plan", words: "tonight next game opponent scouting report plan pregame", when: () => navCard("tonight") || "Shows while you have a game coming up.", to: { hc: "tonight" } });
addNav({ id: "fashop", area: "moves", ord: 12, label: "Spend my cap room", hint: "A shopping list of free agents that fits your cap", words: "shopping list free agents cap room who to sign advice", when: () => AD_faOn() || "Offered in free agency and during the season, while free agents are asking a price.", to: { moves: "fa", sec: "h:Spend my cap room" } });
addNav({ id: "findtrade", area: "moves", ord: 24, label: "Find me a trade", hint: "Say what you are after; see offers other teams would accept", words: "find trade ideas suggestions targets advice", when: () => !tradeShut() || "Trading reopens after the playoffs.", to: { moves: "trade", sec: "h:Find me a trade" }, go: () => { AD_TF.open = true; } });
addNav({ id: "draftboard", area: "moves", ord: 32, label: "Your draft board", hint: "Who to take with each of your picks", words: "draft board big board who to pick advice prospects", when: () => AD_dbOn() || "Offered when there is a draft class and you hold a pick.", to: { moves: "draft", sec: "h:Your draft board" } });
addNav({ id: "summer", area: "moves", ord: 45, label: "Summer plan", hint: "A to-do list for the draft, re-signing and free agency", words: "summer plan offseason to do checklist advice", when: () => (AD_suOff() && !(G.draft && G.draft.fantasy && G.phase === "draft")) || "Offered in the offseason.", to: { tab: "moves", sec: ".adsuwrap" }, go: () => { UI.moves = G.phase === "draft" ? "draft" : G.phase === "resign" ? "resign" : "fa"; } });
addNav({ id: "meetowner", area: "more", ord: 6, label: "Meet the owner", hint: "Hear what the owner thinks, in his own words", words: "owner meeting talk review expectations", when: () => !!G.owner || false, to: { more: "owner", sec: "h:Meet the owner" } });
