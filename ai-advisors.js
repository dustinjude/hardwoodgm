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

/* ---------- test hooks ---------- */
if (window.HG) window.HG.AD = { AD_cmpShow, AD_devText, AD_range, AD_PK };
