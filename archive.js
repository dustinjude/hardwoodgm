// The archive (records, the data half; notes/stage-28-records-data.md): nothing the league does is forgotten.
// Private names start with AR_; pages read everything through the one object ARCH (at the end of this file).
//
// The save keeps only the working data of the season under way (G.ar and a few fields on each player). Everything
// kept for good is written to the KEEP store as kinds starting "ar-", one record per season per table, written once:
//   ar-p  player stats: R (regular season) and O (playoffs), rows [pid, tid, gs, ...17 stats], one row per team he played for
//   ar-q  ratings and highs: P rows [pid, tid at season's end, age, ovr, pot, salary x 10, contract end, ...17 ratings],
//         H and HO rows [pid, tid, ...15 highs]
//   ar-s  the season: teams as they were, records at home / on the road / in conference / in division, team stats,
//         bracket, awards with ids, league totals, head-to-head, leaders, best single games
//   ar-g  every result, flat (six numbers a game), and the notable games with their stat lines
//   ar-b  the box scores kept for good (the user's games, the Finals, every notable game)
//   ar-d  the draft: lottery, every pick with the player's id, the prospects nobody picked
//   ar-t  transactions and injuries of the cycle (opening day to the eve of the next opening day)
//   ar-x  everyone who left the league in that cycle: one index entry each
// These kinds are "cold" in KEEP (app.js): a stored record leaves memory, and ARCH keeps a small cache of what pages read.
"use strict";

/* ---------- tables ---------- */
const AR_ST = ["gp", "min", "pts", "reb", "ast", "stl", "blk", "tpm", "fgm", "fga", "tpa", "ftm", "fta", "orb", "tov", "pf", "pm"]; // as p.s
const AR_HI = ["min", "pts", "reb", "ast", "stl", "blk", "tpm", "fgm", "fga", "tpa", "ftm", "fta", "orb", "tov", "pm"];             // best single game per stat
// Awards are stored as numbers; a label this table does not know is stored as it is.
const AR_AW = ["", "MVP", "Finals MVP", "Defensive Player of the Year", "Rookie of the Year", "Sixth Man", "Most Improved", "All-League", "All-League 2nd team", "All-League 3rd team", "All-Defensive", "All-Rookie", "All-Star", "All-Star MVP", "Three-Point Contest winner", "Slam Dunk Contest winner"];
const AR_awCode = (l) => { const i = AR_AW.indexOf(l); return i > 0 ? i : l; }, AR_awLabel = (c) => (typeof c === "number" ? AR_AW[c] || "" : String(c));
// Transaction kinds: [id, day, kind, pid, tid, tid2, a, b, group].
//   tid: the team it is about (the old team in a trade); tid2: the new team in a trade or move, else -1
//   a, b: salary x 10 and years for 2, 3, 4; the pick number for 1 and 12; for 11 (a pick traded) a = year x 10 + round
//   and b = the team whose pick it was, pid 0; group: the id of the first row of the same trade, else 0
const AR_TX = ["", "drafted", "signed", "re-signed", "extended", "traded", "released", "retired", "contract ran out", "left the league unsigned", "taken in the expansion draft", "pick traded", "picked in the fantasy draft", "moved by the commissioner"];
// Notable games, one plain rule. A game is notable when one player has any of these (bits of the stored flag):
//   1: 50+ points   2: a triple-double (10+ in three of points, rebounds, assists, steals, blocks)   4: 20+ rebounds
//   8: 20+ assists   16: 8+ steals   32: 8+ blocks   64: 10+ threes
const AR_NB = { pts: 50, reb: 20, ast: 20, stl: 8, blk: 8, tpm: 10 };
const AR_NBW = [[1, "50 or more points"], [2, "a triple-double"], [4, "20 or more rebounds"], [8, "20 or more assists"], [16, "8 or more steals"], [32, "8 or more blocks"], [64, "10 or more threes"]];
// Why a player left: 1 retired, 2 nobody signed him, 3 never drafted, 4 left over after a fantasy draft.
const AR_WHY = ["", "retired", "left the league unsigned", "was not drafted", "was not picked in the fantasy draft"];
const AR_INJ = [...INJ, "broken foot", "torn knee ligament", "broken hand"];
const AR_KINDS = ["ar-p", "ar-q", "ar-s", "ar-g", "ar-b", "ar-d", "ar-t", "ar-x"];
const AR_Z = (n) => new Array(n).fill(0);

/* ---------- the working data in the save ---------- */
const AR_new = (on) => ({ v: 1, on, first: null, last: null, back: 0, n: 1, tx: [], inj: [], nb: [], x: [], ab: [], b: 0 });
// An older save gets its G.ar here. on: the first season recorded from its first game (set when that season starts, unless
// no game of this one has been played yet); mid: the season during which the archive arrived (its records are marked
// part 2); back / bk: past seasons up to bk still wait for the backfill (AR_backfill, after the league has loaded);
// bx: the season the archive arrived in (or, in an offseason, the one just ended) can still be completed from the box
// scores this device has (AR_boxSeason, tried once the league has loaded).
MIGRATIONS.push((g) => {
	if (g.ar && g.ar.v === 1) return;
	if (!Array.isArray(g.players) || !g.season) return;
	const offs = ["draft", "resign", "fa"].includes(g.phase) && !(g.draft && g.draft.fantasy), fresh = g.phase === "regular" && !(g.day > 0) && !Object.keys(g.sc || {}).length;
	const a = g.ar = AR_new(fresh || (g.draft && g.draft.fantasy) ? g.season : null);
	for (const p of g.players) { if ((p.h || []).length) p.cgs = -1; if ((p.hp || []).length) p.cgp = -1; } // games started in seasons before the archive are not known
	if (!fresh && !offs && !(g.draft && g.draft.fantasy)) a.mid = g.season;
	if (!fresh && !(g.draft && g.draft.fantasy)) a.bx = 1;
	a.bk = offs ? g.season : g.season - 1;
	if (a.bk >= (g.start || g.season)) a.back = 1; else delete a.bk;
});
// A new league has no G.ar when it is built (newGame does not migrate): it is recorded from its first game.
on("load", (g) => { if (!g.ar) g.ar = AR_new(g.season); AR_reset(); AR_abNote(); if (g.ar.back || g.ar.bx) AR_backSoon(); });
on("leagueDelete", (id) => { if (AR.id === id) AR_reset(); });
on("keepOpen", () => { for (const [k, v] of [...AR.c]) if (v === null) AR.c.delete(k); AR.gone = null; AR.goneP = null; AR.all.clear(); });

// The day code of "now": 0.. a regular-season day, 999 the play-in, 1000+ a playoff day, 2001 the draft, 2002
// re-signing, 2100+ a day of free agency, -1 before the first season (a fantasy draft). 2000 is "after the season".
function AR_day() {
	const ph = G.phase;
	if (ph === "regular") return G.day;
	if (ph === "playoffs") return G.po && G.po.pin ? 999 : 1000 + ((G.po && G.po.pd) || 0);
	if (ph === "draft") return G.draft && G.draft.fantasy ? -1 : 2001;
	return ph === "resign" ? 2002 : 2100 + (G.faDay || 0);
}
const AR_dayName = (d) => (d < 0 ? "Before the first season" : d < 999 ? `Day ${d + 1}` : d === 999 ? "Play-in" : d < 2000 ? `Playoffs, day ${d - 1000}` : d === 2000 ? "After the season" : d === 2001 ? "Draft" : d === 2002 ? "Re-signing" : `Free agency, day ${d - 2100}`);
// Team abbreviations by tid, noted whenever they change (teams move, are renamed, join), so any page can name a team as
// it was in a season without a read: G.ar.ab = [[first season they hold from, "ATL,BOS,..."], ...], oldest first.
function AR_abNote(S) {
	const A = G && G.ar; if (!A) return; A.ab = A.ab || [];
	const now = G.teams.map((t) => t.ab).join(","), last = A.ab[A.ab.length - 1], s = S == null ? G.season : S;
	if (!last) A.ab.push([Math.min(s, G.start || s), now]); else if (last[1] !== now) { if (last[0] >= s) last[1] = now; else A.ab.push([s, now]); }
}
function AR_ab(S, tid) {
	const A = G && G.ar; let row = null; for (const x of (A && A.ab) || []) if (x[0] <= S) row = x; else break;
	const ab = row ? row[1].split(",")[tid] : null; return ab || (G.teams[tid] ? G.teams[tid].ab : "");
}
// A team's division this season (data.json's code 0..5), or -1: as history.js reads it.
function AR_div(t) { const y = G.fake || !opt("timeline") ? G.start : Math.min(G.season, 2026), s = DATA["s" + y], d = s && t && s.teams.find((x) => x[8] === t.fr); return d && d[5] === t.cid && d[6] != null ? d[6] : -1; }

/* ---------- during games ---------- */
const AR_flags = (r) => {
	const pts = r[2], reb = r[3], ast = r[4], stl = r[5], blk = r[6], N = AR_NB;
	if (pts < N.pts && reb < 10 && ast < 10 && stl < N.stl && blk < N.blk && r[7] < N.tpm) return 0;
	let f = 0, d = 0; if (pts >= 10) d++; if (reb >= 10) d++; if (ast >= 10) d++; if (stl >= 10) d++; if (blk >= 10) d++;
	if (pts >= N.pts) f |= 1; if (d >= 3) f |= 2; if (reb >= N.reb) f |= 4; if (ast >= N.ast) f |= 8; if (stl >= N.stl) f |= 16; if (blk >= N.blk) f |= 32; if (r[7] >= N.tpm) f |= 64;
	return f;
};
// r is a box line [name, min, ...15, id]. Highs: min, the first 13 box columns, then plus-minus.
const AR_hiNew = (r) => [r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[16]];
function AR_hiUp(w, o, r) { if (r[1] > w[o]) w[o] = r[1]; for (let k = 0; k < 13; k++) if (r[2 + k] > w[o + 1 + k]) w[o + 1 + k] = r[2 + k]; if (r[16] > w[o + 14]) w[o + 14] = r[16]; }
// Every game: games started (the first five of the rotation who played), each player's best game per stat, a new stint
// when he plays for another team than last time, and the notable games. Play-in games count for notable games only.
on("gameBox", (h, a, g, kind, ctx, dk, gi) => {
	const A = G && G.ar; if (!A || !ctx || !ctx.rots) return;
	const po = kind === "playoffs", reg = kind === "regular";
	for (const [tid, ln, opp, us, them, home] of [[h, g.bh, a, g.hs, g.as, 1], [a, g.ba, h, g.as, g.hs, 0]]) {
		const rt = ctx.rots[tid] || [];
		for (let i = 0; i < ln.length; i++) {
			const r = ln[i], min = r[1]; if (!(min > 0)) continue;
			const p = rt[i] && rt[i].p;
			if (p && p.id === r[17]) {
				if (reg) {
					let w = p.g;
					if (w && w[0] !== tid) {
						// His totals before this game, less the stints already closed, belong to the team he has left.
						const s = p.s, st = [w[0], w[1], s[0] - 1, s[1] - min]; for (let k = 2; k < 17; k++) st.push(Math.round(s[k]) - r[k]);
						for (const x of p.sp || []) for (let k = 0; k < 17; k++) st[2 + k] -= x[2 + k];
						if (st[2] > 0) (p.sp = p.sp || []).push(st.concat(w.slice(2)));
						w = null;
					}
					if (!w) w = p.g = [tid, 0, ...AR_hiNew(r)]; else AR_hiUp(w, 2, r);
					if (i < 5) w[1]++;
				} else if (po) {
					let w = p.gp; if (!w) w = p.gp = [0, ...AR_hiNew(r)]; else AR_hiUp(w, 1, r);
					if (i < 5) w[0]++;
				}
			}
			const f = AR_flags(r); if (f) A.nb.push([dk, gi, r[17], tid, opp, home, us > them ? 1 : 0, us, them, f, min, r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16]]);
		}
	}
});
on("injury", (p, tid, n, what) => { const A = G && G.ar; if (!A || !p) return; const c = AR_INJ.indexOf(what); A.inj.push([p.id, AR_day(), tid, n, c >= 0 ? c : String(what || "")]); });

/* ---------- transactions ---------- */
function AR_tx(kind, pid, tid, tid2, a, b, grp, day) {
	const A = G && G.ar; if (!A) return 0; const id = A.n++;
	A.tx.push([id, day == null ? AR_day() : day, kind, pid, tid, tid2 == null ? -1 : tid2, a || 0, b || 0, grp || 0]); return id;
}
// (a draft pick's sign() comes with prev -2: the draftPick event that follows records it. Computer teams re-sign and let
// contracts run out while the draft is being closed: those count as re-signing day.)
on("sign", (p, tid, sal, years, prev) => { if (!p || prev === -2) return; const re = prev === tid; AR_tx(re ? 3 : 2, p.id, tid, -1, Math.round(sal * 10), years, 0, re && G.phase === "draft" ? 2002 : null); });
on("release", (p, tid) => { if (p) AR_tx(6, p.id, tid); });
on("waive", (p, tid) => { if (p) AR_tx(6, p.id, tid); });
on("expire", (p, tid) => { if (p) AR_tx(8, p.id, tid, -1, 0, 0, 0, G.phase === "draft" ? 2002 : null); });
on("extend", (p, sal, years) => { if (p) AR_tx(4, p.id, p.tid, -1, Math.round(sal * 10), years); });
on("expand", (p, from, to) => { if (p) AR_tx(10, p.id, from, to); });
on("godMove", (p, from, to) => { if (p) AR_tx(13, p.id, from, to); });
on("trade", (x) => {
	if (!x || !G || !G.ar) return; let grp = 0; const add = (kind, pid, from, to, a, b) => { const id = AR_tx(kind, pid, from, to, a, b, grp); if (!grp) { grp = id; const row = G.ar.tx[G.ar.tx.length - 1]; if (row) row[8] = id; } };
	for (const id of x.toA || []) add(5, id, x.b, x.a); for (const id of x.toB || []) add(5, id, x.a, x.b);
	for (const k of x.picksToA || []) add(11, 0, x.b, x.a, k.y * 10 + k.r, k.o); for (const k of x.picksToB || []) add(11, 0, x.a, x.b, k.y * 10 + k.r, k.o);
});
on("draftPick", (p, tid, n) => {
	if (!p || !G || !G.ar) return; const fan = !!(G.draft && G.draft.fantasy);
	if (!fan) p.dp = [G.season, n, tid];
	AR_tx(fan ? 12 : 1, p.id, tid, -1, n);
});

/* ---------- a player's index entry ----------
   [0 id, 1 name, 2 born, 3 pos, 4 height, 5 entry year, 6 real-life pick (0 none), 7 why he left (AR_WHY; 0 still here),
    8 Hall of Fame season (0 no), 9 MVPs, 10 best overall, 11 first season, 12 last season played here (0: never played),
    13 last team (tid, -1 none), 14 its abbreviation then, 15 made-up player (1), 16 his draft here [season, pick, tid] or 0,
    17 awards [[season, code]] or 0, 18 regular-season totals here [gs, ...17 stats] or 0, 19 playoff totals or 0,
    20 career totals [games, points, rebounds, assists] counting real seasons before the league, 21 the season he left] */
function AR_sum(rows, from) { const t = AR_Z(17); for (const x of rows) for (let k = 0; k < 17; k++) t[k] += x[from + k] || 0; return t; }
function AR_entry(p, why, S) {
	const h = p.h || [], hp = p.hp || [], lastRow = h[h.length - 1], aws = (p.aws || []).map((x) => [x[0], AR_awCode(x[1])]);
	let tid = p.tid >= 0 ? p.tid : -1, ab = tid >= 0 ? team(tid).ab : "";
	if (tid < 0 && lastRow) { ab = lastRow[1]; const t = G.teams.find((x) => AR_ab(lastRow[0], x.tid) === ab) || G.teams.find((x) => x.ab === ab); tid = t ? t.tid : -1; }
	const hof = (G.hof || []).find((x) => (x.id != null ? x.id === p.id : x.n === p.n && x.y === S));
	return [p.id, p.n, p.born, p.pos, p.hgt, p.dy || 0, p.slot && p.slot < 61 && !p.gen ? p.slot : 0, why, hof ? hof.y : 0, p.aw || 0,
		Math.max(p.ovr || 0, ...h.map((x) => x[2] || 0)), h.length ? h[0][0] : 0, lastRow ? lastRow[0] : 0, tid, ab, p.gen ? 1 : 0, p.dp || 0,
		aws.length ? aws : 0, h.length ? [p.cgs || 0, ...AR_sum(h, 3)] : 0, hp.length ? [p.cgp || 0, ...AR_sum(hp, 2)] : 0, (p.c || [0, 0, 0, 0]).slice(0, 4), S];
}
// The entry as pages get it.
const AR_obj = (e) => ({ id: e[0], n: e[1], born: e[2], pos: e[3], hgt: e[4], dy: e[5], slot: e[6], why: e[7], hof: e[8], mvp: e[9], peak: e[10], first: e[11], last: e[12], tid: e[13], ab: e[14], gen: !!e[15], dp: e[16] || null,
	aws: (e[17] || []).map((x) => [x[0], AR_awLabel(x[1])]), t: e[18] || null, o: e[19] || null, c: e[20] || [0, 0, 0, 0], left: e[21] || 0, on: false, part: e[22] || 0 });
// The same for a player who is in the league now: totals count the season under way.
function AR_liveObj(p) {
	const h = p.h || [], hp = p.hp || [], cur = p.s && p.s[0] > 0, t = h.length || cur ? [p.cgs === -1 ? -1 : (p.cgs || 0) + ((p.g && p.g[1]) || 0) + (p.sp || []).reduce((a, x) => a + x[1], 0), ...AR_sum(cur ? [...h.map((x) => x.slice(3)), p.s] : h.map((x) => x.slice(3)), 0)] : null;
	const pc = p.ps && p.ps[0] > 0, o = hp.length || pc ? [p.cgp === -1 ? -1 : (p.cgp || 0) + ((p.gp && p.gp[0]) || 0), ...AR_sum(pc ? [...hp.map((x) => x.slice(2)), p.ps] : hp.map((x) => x.slice(2)), 0)] : null, lastRow = h[h.length - 1];
	if (t) for (let k = 1; k < 18; k++) t[k] = Math.round(t[k]); if (o) for (let k = 1; k < 18; k++) o[k] = Math.round(o[k]);
	const hof = 0, c = (p.c || [0, 0, 0, 0]).slice(0, 4); if (cur) { c[0] += p.s[0]; c[1] += p.s[2]; c[2] += p.s[3]; c[3] += p.s[4]; }
	return { id: p.id, n: p.n, born: p.born, pos: p.pos, hgt: p.hgt, dy: p.dy || 0, slot: p.slot && p.slot < 61 && !p.gen ? p.slot : 0, why: 0, hof, mvp: p.aw || 0, peak: Math.max(p.ovr || 0, ...h.map((x) => x[2] || 0)),
		first: h.length ? h[0][0] : cur ? G.season : 0, last: cur ? G.season : lastRow ? lastRow[0] : 0, tid: p.tid, ab: p.tid >= 0 ? team(p.tid).ab : "", gen: !!p.gen, dp: p.dp || null, aws: (p.aws || []).map((x) => [x[0], x[1]]), t, o, c, left: 0, on: true, part: 0 };
}

/* ---------- writing ---------- */
// One archive record. It is written once; memory keeps it for the pages (ARCH's cache) and its size is counted.
function AR_put(kind, S, rec, quiet) {
	const A = G.ar; let n = 0; try { n = JSON.stringify(rec).length; } catch (e) { n = 0; }
	const k = kind + "|" + S, was = AR.size.get(k) || 0; if (!quiet) { AR.size.set(k, n); A.b = Math.max(0, (A.b || 0) + n - was); }
	AR_set(k, rec); AR.all.delete(kind); AR.allP.delete(kind); AR.careers.clear(); if (kind === "ar-p") { AR.fr = null; AR.frP = null; }
	KEEP.put(kind, S, rec, G.id);
	return n;
}
// This season's rows for every player, from the league as it stands. live: the season is still being played (totals
// from p.s and p.ps); otherwise it has just ended (endSeason moved the totals to p.ls and the playoff row to p.hp).
// part: gs is stored as -1 (not recorded) when the archive did not see the whole season.
function AR_rows(S, live, part) {
	const R = [], O = [], P = [], H = [], HO = [];
	for (const p of G.players) {
		if (p.tid === -2) continue;
		const tot = live ? p.s : p.ls, played = !!(tot && tot[0] > 0), w = p.g;
		if (!played && p.tid < 0) continue;
		P.push([p.id, p.tid, S - p.born, p.ovr, p.pot, Math.round((p.sal || 0) * 10), p.exp || 0, ...p.r]);
		if (played) {
			// One row per team, the team he played for last coming last: a player who comes back to a team he left earlier
			// in the season (traded away and back) has his two spells there added up, in that team's place at the end.
			const rest = tot.map(Math.round), mine = [], mh = [];
			const add = (tid, gs, st, hi) => {
				const i = mine.findIndex((x) => x[1] === tid);
				if (i < 0) mine.push([p.id, tid, gs, ...st]); else { const r = mine.splice(i, 1)[0]; r[2] = r[2] < 0 || gs < 0 ? -1 : r[2] + gs; for (let k = 0; k < 17; k++) r[3 + k] += st[k]; mine.push(r); }
				if (!hi) return; const j = mh.findIndex((x) => x[1] === tid);
				if (j < 0) mh.push([p.id, tid, ...hi]); else { const h = mh.splice(j, 1)[0]; for (let k = 0; k < 15; k++) if (hi[k] > h[2 + k]) h[2 + k] = hi[k]; mh.push(h); }
			};
			for (const st of p.sp || []) { add(st[0], part ? -1 : st[1], st.slice(2, 19), st.slice(19, 34)); for (let k = 0; k < 17; k++) rest[k] -= st[2 + k]; }
			if (rest[0] > 0) {
				let tid = w ? w[0] : p.tid;
				if (tid < 0) { const x = (p.h || []).find((y) => y[0] === S), t = x && G.teams.find((y) => y.ab === x[1]); tid = t ? t.tid : -1; }
				add(tid, part || !w ? -1 : w[1], rest, w ? w.slice(2) : null);
			}
			for (const r of mine) R.push(r); for (const h of mh) H.push(h);
		}
		const px = live ? (p.ps && p.ps[0] > 0 ? p.ps.map(Math.round) : null) : (() => { const x = (p.hp || [])[(p.hp || []).length - 1]; return x && x[0] === S ? x.slice(2, 19) : null; })();
		if (px && p.tid >= 0) { O.push([p.id, p.tid, part || !p.gp ? -1 : p.gp[0], ...px]); if (p.gp) HO.push([p.id, p.tid, ...p.gp.slice(1)]); }
	}
	return { R, O, P, H, HO };
}
// Records at home, on the road, in the conference and in the division, and who beat whom, from this season's scores.
function AR_splits() {
	const n = G.teams.length, sp = G.teams.map(() => AR_Z(8)), hh = AR_Z(n * n), hp = new Map(), cid = G.teams.map((t) => t.cid), dv = G.teams.map((t) => AR_div(t)), g = [];
	const days = Object.keys(G.sc || {}).map(Number).sort((a, b) => a - b);
	for (const dk of days) for (const x of G.sc[dk]) {
		const h = x[0], a = x[1], hw = x[2] > x[3]; g.push(dk, h, a, x[2], x[3], x[4] || 0);
		if (!sp[h] || !sp[a]) continue;
		if (dk < 999) {
			sp[h][hw ? 0 : 1]++; sp[a][hw ? 3 : 2]++; hh[(hw ? h : a) * n + (hw ? a : h)]++;
			if (cid[h] === cid[a]) { sp[h][hw ? 4 : 5]++; sp[a][hw ? 5 : 4]++; if (dv[h] >= 0 && dv[h] === dv[a]) { sp[h][hw ? 6 : 7]++; sp[a][hw ? 7 : 6]++; } }
		} else if (dk >= 1000) { const lo = Math.min(h, a), hi = Math.max(h, a), k = lo * n + hi, r = hp.get(k) || [lo, hi, 0, 0]; r[(hw ? h : a) === lo ? 2 : 3]++; hp.set(k, r); }
	}
	return { sp, hh: [n, ...hh], hp: [...hp.values()], g, dv };
}
// Season leaders and best single games, so the records and leaders pages need one small record per season.
//   ld: [code, pid, tid, gp, total]: code = stat index (per game, 60% of the games played), 100 / 101 / 102 = FG% / 3P% /
//       FT% as [code, pid, tid, made, tried], 200 + stat index = totals, 300 + stat index = playoff totals
//   hi: [high index, value, pid, tid] best ten single games per stat (one per player and team); 100 + index = playoffs, best five
//   tb: per team [tid, ...(value, pid) per high]; tl: per team [tid, ...(pid, gp, total) for pts reb ast stl blk tpm, per game, 60% of the team's games]
function AR_leaders(x, ng, tgOf) {
	const sums = (rows) => { const m = new Map(); for (const r of rows) { let t = m.get(r[0]); if (!t) m.set(r[0], t = [r[0], r[1], ...AR_Z(17)]); t[1] = r[1]; for (let k = 0; k < 17; k++) t[2 + k] += r[3 + k]; } return [...m.values()]; };
	const T = sums(x.R), TO = sums(x.O), ld = [], hi = [], top = (a, f, n) => a.slice().sort((p, q) => f(q) - f(p)).slice(0, n), q = T.filter((t) => t[2] >= .6 * ng), sc = ng / 82;
	for (const k of [2, 3, 4, 5, 6, 7, 1]) for (const t of top(q, (t) => t[2 + k] / t[2], 10)) ld.push([k, t[0], t[1], t[2], t[2 + k]]);
	for (const [c, m, a, need] of [[100, 8, 9, 300], [101, 7, 10, 82], [102, 11, 12, 125]]) for (const t of top(T.filter((t) => t[2 + m] >= need * sc && t[2 + a] > 0), (t) => t[2 + m] / t[2 + a], 10)) ld.push([c, t[0], t[1], t[2 + m], t[2 + a]]);
	for (const k of [2, 3, 4, 5, 6, 7]) { for (const t of top(T, (t) => t[2 + k], 10)) ld.push([200 + k, t[0], t[1], t[2], t[2 + k]]); for (const t of top(TO, (t) => t[2 + k], 5)) ld.push([300 + k, t[0], t[1], t[2], t[2 + k]]); }
	for (let i = 0; i < 15; i++) { for (const r of top(x.H, (r) => r[2 + i], 10)) hi.push([i, r[2 + i], r[0], r[1]]); for (const r of top(x.HO, (r) => r[2 + i], 5)) hi.push([100 + i, r[2 + i], r[0], r[1]]); }
	const tb = new Map(), tl = [];
	for (const r of x.H) { let b = tb.get(r[1]); if (!b) tb.set(r[1], b = [r[1], ...AR_Z(30)]); for (let i = 0; i < 15; i++) if (r[2 + i] > b[1 + 2 * i] || !b[2 + 2 * i]) { b[1 + 2 * i] = r[2 + i]; b[2 + 2 * i] = r[0]; } }
	const byT = new Map(); for (const r of x.R) (byT.get(r[1]) || byT.set(r[1], []).get(r[1])).push(r);
	for (const [tid, rows] of byT) { if (tid < 0) continue; const tg = tgOf ? tgOf(tid) : G.teams[tid] ? G.teams[tid].w + G.teams[tid].l : ng, qq = rows.filter((r) => r[3] >= .6 * (tg || ng)), out = [tid]; for (const k of [2, 3, 4, 5, 6, 7]) { const b = top(qq, (r) => r[3 + k] / r[3], 1)[0]; out.push(b ? b[0] : 0, b ? b[3] : 0, b ? b[3 + k] : 0); } tl.push(out); }
	return { ld, hi, tb: [...tb.values()].filter((b) => b[0] >= 0), tl };
}
// The season's summary record (ar-s). live: built while the season is being played, for pages only.
function AR_seasonRec(S, x, sp, part, live) {
	const po = G.po || {}, seeds = new Set(po.seeds || []), rank = {}; for (const cid of [0, 1]) standings(cid).forEach((t, i) => { rank[t.tid] = i + 1; });
	const reached = (t) => { const r = (t.hist || [])[(t.hist || []).length - 1]; return r && r[0] === S ? r[3] : 0; };
	const T = G.teams.map((t) => [t.tid, t.ab, t.region, t.name, t.cid, sp.dv[t.tid], t.c1, t.c2, t.w, t.l, t.pf, t.pa, rank[t.tid] || 0, seeds.has(t.tid) ? 1 : 0, live ? 0 : reached(t), t.titles || 0, ...(sp.sp[t.tid] || AR_Z(8))]);
	const series = [...(po.done || []), ...(live ? (po.series || []).map((s) => ({ ...s, r: po.round })) : [])].map((s) => [s.r, s.a, s.b, s.wa, s.wb, s.n || 4]);
	const H = G.history[0] && G.history[0].s === S ? G.history[0] : null, ORDER = { "All-League": "all", "All-League 2nd team": "all2", "All-League 3rd team": "all3", "All-Defensive": "alld", "All-Rookie": "allr" }, by = new Map();
	for (const p of G.players) for (const a of p.aws || []) if (a[0] === S) (by.get(a[1]) || by.set(a[1], []).get(a[1])).push(p);
	const aw = []; for (const [l, ps] of by) { const f = ORDER[l]; if (f && H && H[f]) ps.sort((a, b) => H[f].indexOf(a.n) - H[f].indexOf(b.n)); for (const p of ps) aw.push([AR_awCode(l), p.id, p.tid]); }
	const lg = [G.teams.reduce((a, t) => a + t.w + t.l, 0), ...AR_Z(16)]; for (const r of x.R) for (let k = 1; k < 17; k++) lg[k] += r[3 + k];
	const champ = live ? -1 : (T.find((t) => t[14] === 5) || [-1])[0], fs = live ? null : series.filter((s) => s[0] === 4).pop(), u = team(G.userTid), ts = G.tstat && G.tstat.s === S ? { r: G.tstat.r, p: G.tstat.p, part: G.tstat.part || 0 } : null;
	const fin = !live && G.fin && G.fin.hist && G.fin.hist[0] && G.fin.hist[0].s === S ? G.fin.hist[0] : null, o = G.owner || { w: 0, p: 0, m: 0, yrs: 0 };
	return { v: 1, s: S, part, ...(live ? { live: true } : {}), start: G.start, fake: G.fake ? 1 : 0, ng: NG(), champ, finals: fs ? (fs[3] > fs[4] ? [fs[1], fs[2], fs[3], fs[4]] : [fs[2], fs[1], fs[4], fs[3]]) : null,
		T, ts, po: series, aw, as: H && H.as && H.as.sc ? H.as.sc.slice(0, 2) : null, lg, hh: sp.hh, hp: sp.hp, ...AR_leaders(x, live ? Math.max(1, ...G.teams.map((t) => t.w + t.l)) : NG()), user: [G.userTid, u.w, u.l], res: live ? "" : G.ures || "", fin: fin ? [fin.rev, fin.exp, fin.tax, fin.cash] : null, own: live ? null : [Math.round((ownerTot(o) + (chalOn("thrift") ? o.m : 0)) * 100) / 100, G.fired ? 1 : 0, o.yrs || 0], ret: [] };
}
// A season has ended (awards given, season rows written, retirees still in the league): its tables are written.
on("seasonEnd", (S, champ, gone) => {
	const A = G && G.ar; if (!A) return;
	const part = A.on != null && A.on <= S ? 0 : 2, x = AR_rows(S, false, part), sp = AR_splits();
	AR_abNote(S);
	AR_put("ar-p", S, { v: 1, s: S, part, R: x.R, O: x.O });
	AR_put("ar-q", S, { v: 1, s: S, part, P: x.P, H: x.H, HO: x.HO });
	const rec = AR_seasonRec(S, x, sp, part, false); rec.ret = [...(gone || [])];
	AR_put("ar-s", S, rec);
	AR_put("ar-g", S, { v: 1, s: S, part, g: sp.g, nb: A.nb });
	AR_boxKeep(S, A.nb, rec.finals);
	// Everyone's working lines are closed; career games started go on.
	// (p.cgs / p.cgp: career games started, regular season and playoffs; -1 once a season of his went by unrecorded)
	for (const p of G.players) {
		if (p.g || p.sp) p.cgs = part || p.cgs === -1 ? -1 : (p.cgs || 0) + ((p.g && p.g[1]) || 0) + (p.sp || []).reduce((a, s) => a + s[1], 0);
		if (p.gp) p.cgp = part || p.cgp === -1 ? -1 : (p.cgp || 0) + p.gp[0];
		delete p.g; delete p.gp; delete p.sp;
	}
	for (const id of gone || []) { const p = byId(id); if (!p) continue; AR_tx(7, p.id, p.tid, -1, 0, 0, 0, 2000); A.x.push(AR_entry(p, 1, S)); }
	A.nb = []; A.last = S; if (A.first == null) A.first = S; AR.live = null; AR.act = null;
	if (A.mid === S) delete A.bx; // (too late to complete this season from its box scores: its working lines are closed)
});
// Players about to be deleted (startSeason's unsigned free agents, endDraft's undrafted prospects, a fantasy draft's
// leftovers) get their index entry first.
on("drop", (ps, why) => {
	const A = G && G.ar; if (!A || !Array.isArray(ps)) return;
	const un = why === "unsigned", S = un ? G.season - 1 : G.season;
	for (const p of ps) { if (un) AR_tx(9, p.id, -1); A.x.push(AR_entry(p, un ? 2 : why === "undrafted" ? 3 : 4, S)); }
	AR.act = null;
});
// The draft is over: every pick with the player's id, and the prospects nobody picked (they are still in the league here).
on("draftEnd", (d) => {
	const A = G && G.ar; if (!A || !d || d.fantasy) return; const S = G.season;
	const picks = (d.log || []).slice().reverse().map((r) => { const p = r.id != null ? byId(r.id) : G.players.find((q) => q.n === r.name && q.tid === r.tid); return [r.n, r.tid, (d.orig || [])[r.n - 1] != null ? d.orig[r.n - 1] : r.tid, p ? p.id : r.id || 0, r.ovr, r.pot, p ? S - p.born : -1, r.name]; });
	AR_put("ar-d", S, { v: 1, s: S, part: 0, lot: (d.lot || []).map((r) => r.slice(0, 5)), picks, und: prospects().map((p) => [p.id, p.n, p.ovr, p.pot]) });
	A.d = S;
});
// A new season starts: the cycle that ended (season S, its playoffs and its summer) hands over its transactions,
// injuries and departures.
on("seasonStart", (season, first) => {
	const A = G && G.ar; if (!A) return;
	if (first) { AR_abNote(season); return; }
	// (the season the archive arrived in may count as whole, AR_boxSeason, but its moves are known only from the arrival on)
	const S = season - 1, part = A.on != null && A.on <= S ? 0 : 2;
	AR_put("ar-t", S, { v: 1, s: S, part: A.mid === S ? 2 : part, tx: A.tx, inj: A.inj });
	AR_put("ar-x", S, { v: 1, s: S, part, x: A.x });
	if (AR.gone) for (const e of A.x) AR.gone.set(e[0], AR_obj(e));
	A.tx = []; A.inj = []; A.x = []; A.nb = A.nb || []; if (A.on == null) A.on = season; delete A.mid; delete A.bx; if (A.first == null) A.first = S;
	AR_abNote(season); AR.live = null; AR.act = null; AR.careers.clear();
});

/* ---------- box scores kept for good ----------
   Every game of the season under way and of the one before stays in the box database (BX, app.js). When a season ends,
   the games worth keeping for good are copied into ar-b: the user's team's games (bit 1), the Finals (2) and every
   notable game (4). A kept game: [day, index, home, away, home score, away score, [home quarters], [away quarters],
   home lines, away lines, why]; a line is [pid, min, ...15 box columns], only players who played. */
const AR_bxKey = (S, dk) => `${G.id}|${S}|${String(dk).padStart(4, "0")}`;
// Which games of the season in G.sc are kept for good: a Map "day:index" -> why (bits).
function AR_boxWant(nb, finals) {
	const want = new Map(), add = (dk, gi, bit) => { const k = dk + ":" + gi; want.set(k, (want.get(k) || 0) | bit); };
	for (const g of G.log || []) if (g.d != null && g.gi != null) add(g.d, g.gi, 1);
	if (finals) for (const dk of Object.keys(G.sc || {}).map(Number)) if (dk >= 1000) G.sc[dk].forEach((x, gi) => { if ((x[0] === finals[0] && x[1] === finals[1]) || (x[0] === finals[1] && x[1] === finals[0])) add(dk, gi, 2); });
	for (const n of nb || []) add(n[0], n[1], 4);
	return want;
}
// Those games, from the box scores in memory: { b: the kept games, miss: how many were not there }.
function AR_boxBuild(id, S, want) {
	const line = (r) => [r[17], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16]], b = []; let miss = 0;
	for (const [k, why] of [...want].sort((x, y) => { const p = x[0].split(":"), q = y[0].split(":"); return p[0] - q[0] || p[1] - q[1]; })) {
		const [dk, gi] = k.split(":").map(Number), day = BX.mem.get(`${id}|${S}|${String(dk).padStart(4, "0")}`), gm = day && day[gi];
		if (!gm || !gm.b) { miss++; continue; }
		b.push([dk, gi, gm.h, gm.a, gm.hs, gm.as, (gm.q && gm.q[0]) || [], (gm.q && gm.q[1]) || [], gm.b[0].filter((r) => r[1] > 0).map(line), gm.b[1].filter((r) => r[1] > 0).map(line), why]);
	}
	return { b, miss };
}
function AR_boxKeep(S, nb, finals) {
	const id = G.id, want = AR_boxWant(nb, finals), r = AR_boxBuild(id, S, want);
	AR_put("ar-b", S, { v: 1, s: S, part: r.miss ? 2 : 0, n: want.size, b: r.b });
	// Games played in an earlier visit are in the box database, not in memory: read them, then write the record again.
	if (r.miss && BX.full !== BX.pre(id, S)) BX.loadSeason().then(() => { if (!G || G.id !== id) return; const r2 = AR_boxBuild(id, S, want); if (r2.b.length > r.b.length) AR_put("ar-b", S, { v: 1, s: S, part: r2.miss ? 2 : 0, n: want.size, b: r2.b }); });
}

/* ---------- reading ----------
   Page code draws at once and the database answers later. Every getter returns the value when it has it, undefined
   while it is being read (ARCH then draws the screen again, once, when everything asked for has arrived) and null when
   nothing is stored. AR.c caches what was read (the newest AR_MAX records); AR.n counts reads on their way. */
const AR = { id: null, c: new Map(), q: new Map(), size: new Map(), max: 96, n: 0, asked: false, timer: 0, gone: null, goneP: null, act: null, actKey: "", live: null, careers: new Map(), all: new Map(), allP: new Map(), fr: null, frP: null, bx: new Map(), bxS: null };
const AR_MAX = 96;
function AR_reset() { AR.id = G ? G.id : null; AR.max = AR_MAX; AR.c.clear(); AR.q.clear(); AR.size.clear(); AR.asked = false; AR.gone = null; AR.goneP = null; AR.act = null; AR.live = null; AR.careers.clear(); AR.all.clear(); AR.allP.clear(); AR.fr = null; AR.frP = null; AR.bx.clear(); AR.bxS = null; }
function AR_set(k, v) { AR.c.delete(k); AR.c.set(k, v); while (AR.c.size > AR.max) AR.c.delete(AR.c.keys().next().value); }
// The screen is drawn again once, when a draw asked for something that was not there and every read has answered.
function AR_soon() { if (!AR.asked || AR.n > 0) return; AR.asked = false; clearTimeout(AR.timer); const id = AR.id; AR.timer = setTimeout(() => { if (G && G.id === id) keepRedraw(); }, 0); }
// A record from a future the save does not know (the browser refused a save, the game was reloaded, and the league is
// back at an earlier day): it is ignored, and written again when the league gets there.
const AR_stale = (kind, s) => { const A = G && G.ar; if (!A || typeof s !== "number" || !(s > 0)) return false; return kind === "ar-t" || kind === "ar-x" ? s >= G.season : kind === "ar-d" ? s > G.season : kind.startsWith("ar-") ? A.last == null || s > A.last : false; };
// A read that answers later: resolves with the record, or null when nothing is stored.
function AR_load(kind, S) {
	const k = kind + "|" + S; if (AR.c.has(k)) return Promise.resolve(AR.c.get(k));
	let p = AR.q.get(k); if (p) return p;
	const id = G.id; AR.n++;
	p = KEEP.get(kind, S, id).catch(() => undefined).then((v) => { AR.n--; if (AR.id !== id) return null; AR.q.delete(k); if (!AR.c.has(k)) AR_set(k, v === undefined || AR_stale(kind, +S) ? null : v); AR_soon(); return AR.c.get(k); });
	AR.q.set(k, p); return p;
}
function AR_get(kind, S) {
	const k = kind + "|" + S; if (AR.c.has(k)) { const v = AR.c.get(k); AR.c.delete(k); AR.c.set(k, v); return v; }
	if (!G || !G.ar) return null;
	AR.asked = true; AR_load(kind, S); return undefined;
}
// Every stored record of one kind, oldest season first ([{ s, ...}]); undefined while they are being read.
function AR_all(kind) {
	if (AR.all.has(kind)) return AR.all.get(kind);
	AR.asked = true; AR_allLoad(kind); return undefined;
}
function AR_allLoad(kind) {
	if (AR.all.has(kind)) return Promise.resolve(AR.all.get(kind));
	let p = AR.allP.get(kind); if (p) return p;
	const id = G.id; AR.n++;
	p = KEEP.list(kind, id).catch(() => []).then((rows) => { AR.n--; if (AR.id !== id) return []; AR.allP.delete(kind); const a = rows.map((r) => r.value).filter((v) => v && typeof v === "object" && !AR_stale(kind, v.s)); AR.all.set(kind, a); AR_soon(); return a; });
	AR.allP.set(kind, p); return p;
}
// The season under way, in the shape of the stored records (built from the league, once per day played).
const AR_isLive = (S) => !!(G && G.ar && S === G.season && G.ar.last !== S);
const AR_partOf = (S) => { const A = G.ar; return A.on != null && S >= A.on ? 0 : A.bk != null && S <= A.bk ? 1 : 2; };
function AR_liveNow() {
	const S = G.season, key = [G.id, S, G.phase, G.day, (G.po && G.po.pd) || 0, G.players.length, (G.ar.nb || []).length].join("|");
	if (AR.live && AR.live.key === key) return AR.live;
	const part = AR_partOf(S), x = AR_rows(S, true, part), sp = AR_splits();
	return (AR.live = { key, p: { v: 1, s: S, part, live: true, R: x.R, O: x.O }, q: { v: 1, s: S, part, live: true, P: x.P, H: x.H, HO: x.HO }, s: AR_seasonRec(S, x, sp, part, true), g: { v: 1, s: S, part, live: true, g: sp.g, nb: G.ar.nb || [] } });
}
const AR_season = (kind, f) => (S) => (AR_isLive(S) ? AR_liveNow()[f] : AR_get(kind, S));
// The seasons the archive can show, newest first: [{ s, part, live }].
function AR_seasons() {
	const A = G && G.ar, out = []; if (!A) return out;
	if (AR_isLive(G.season)) out.push({ s: G.season, part: AR_partOf(G.season), live: true });
	if (A.first != null && A.last != null) for (let S = A.last; S >= A.first; S--) out.push({ s: S, part: AR_partOf(S), live: false });
	return out;
}
// From which season on the records are whole, and the sentence pages show when they are not whole from the start.
function AR_since() { const A = (G && G.ar) || {}; return { start: G ? G.start : null, first: A.first == null ? null : A.first, last: A.last == null ? null : A.last, on: A.on == null ? (G ? G.season + 1 : null) : A.on, back: !!A.back }; }
function AR_keptLine() {
	const s = AR_since(); if (!G || s.on == null || s.on <= s.start) return "";
	return `Kept from ${seasonName(s.on)} on. Earlier seasons show only the players who were still in the league then${s.back ? " (still being gathered)" : ""}.`;
}

/* ---------- the index of every player ever ---------- */
function AR_goneLoad() {
	if (AR.gone) return Promise.resolve(AR.gone); if (AR.goneP) return AR.goneP;
	const id = G.id; AR.n++;
	return (AR.goneP = KEEP.list("ar-x", id).catch(() => []).then((rows) => {
		AR.n--; if (AR.id !== id) return new Map();
		const m = new Map(); for (const r of rows.slice().sort((a, b) => (/^\d+$/.test(a.key) ? 1 : 0) - (/^\d+$/.test(b.key) ? 1 : 0))) if (r.value && !AR_stale("ar-x", r.value.s)) for (const e of r.value.x || []) m.set(e[0], AR_obj(e));
		AR.gone = m; AR.goneP = null; AR.act = null; AR_soon(); return m;
	}));
}
// Everyone who has left, as a Map id -> entry; undefined while it is being read.
function AR_goneMap() { if (AR.gone) return AR.gone; AR.asked = true; AR_goneLoad(); return undefined; }
// Everyone ever: those who left and those in the league now (their totals count the season under way).
function AR_index() {
	const gone = AR_goneMap(); if (!gone) return undefined;
	const key = [G.id, G.season, G.phase, G.day, (G.po && G.po.pd) || 0, G.players.length, G.ar.x.length, gone.size].join("|");
	if (AR.act && AR.actKey === key) return AR.act;
	const m = new Map(gone); for (const e of G.ar.x) m.set(e[0], AR_obj(e)); for (const p of G.players) m.set(p.id, AR_liveObj(p));
	AR.act = m; AR.actKey = key; return m;
}
// One player: his entry, null when the league never had him, undefined while the index is being read.
function AR_who(id) {
	id = +id; const p = byId(id); if (p) return AR_liveObj(p);
	const e = ((G.ar && G.ar.x) || []).find((x) => x[0] === id); if (e) return AR_obj(e);
	const gone = AR_goneMap(); return gone ? gone.get(id) || null : undefined;
}
// His name, at once: "" when it is not known yet (the index is then being read; ask again on the next draw).
function AR_name(id) { const p = byId(+id); if (p) return p.n; const e = AR_who(id); return e ? e.n : ""; }

/* ---------- one player's whole career ----------
   { id, e (his entry), on (still in the league),
     rs: regular season rows, oldest first: { s, tid, ab, age, ovr, gs, st: [17 stats], tot } where tot is 0 for a season
         with one team, 1 for the total of a season with several teams, 2 for one team's part of it,
     po: playoff rows, same shape,
     yr: one per season he was on a roster or played: { s, tid, age, ovr, pot, sal, exp, r: [17 ratings] | null, hi: [15 highs] | null, hip },
     hi / hip: career highs per stat as [value, season] (null where nothing was recorded),
     aws: [[season, label]], tx: [[season, id, day, kind, pid, tid, tid2, a, b, group]], inj: [[season, pid, day, tid, games, what]],
     tot / totp: [gs, ...17 stats] over rs / po (gs -1 when a season's starts were not recorded),
     miss: seasons he played whose records are not stored }                                                   */
function AR_career(id) {
	id = +id; const e = AR_who(id); if (!e) return e;
	const A = G.ar, p = e.on ? byId(id) : null, lo = e.first || 0, hi = e.on ? G.season : e.last || 0, liveS = AR_isLive(G.season) ? G.season : 0;
	const ck = [G.season, G.phase, G.day, (G.po && G.po.pd) || 0, A.x.length, A.tx.length].join("|"), hit = AR.careers.get(id); if (hit && hit.k === ck) return hit.v;
	const has = (S) => A.first != null && S >= A.first && S <= A.last, need = [];
	if (lo) for (let S = lo; S <= hi; S++) if (has(S)) need.push(["ar-p", S], ["ar-q", S]);
	const t0 = Math.min(e.dp ? e.dp[0] : 9999, lo ? lo - 1 : 9999, e.left || G.season), t1 = e.on ? G.season - 1 : e.left || e.last || 0;
	for (let S = Math.max(t0, A.first == null ? 9999 : A.first); S <= Math.min(t1, G.season - 1); S++) need.push(["ar-t", S]);
	if (need.length + 8 > AR.max) AR.max = need.length + 8; // (a very long career: the cache must hold all of it at once)
	let ok = true; for (const [k, S] of need) if (AR_get(k, S) === undefined) ok = false;
	if (!ok) return undefined;
	const rs = [], po = [], yr = [], tx = [], inj = [], miss = [], hiC = AR_HI.map(() => null), hipC = AR_HI.map(() => null);
	const rowsOf = (rows, S, q, out) => {
		const mine = rows.filter((r) => r[0] === id); if (!mine.length) return;
		const mk = (r, tot) => ({ s: S, tid: r[1], ab: AR_ab(S, r[1]), age: S - e.born, ovr: q ? q[3] : null, gs: r[2], st: r.slice(3, 20), tot });
		if (mine.length === 1) return out.push(mk(mine[0], 0));
		const t = [id, mine[mine.length - 1][1], 0, ...AR_Z(17)]; for (const r of mine) { t[2] = t[2] < 0 || r[2] < 0 ? -1 : t[2] + r[2]; for (let k = 0; k < 17; k++) t[3 + k] += r[3 + k]; }
		out.push(mk(t, 1)); for (const r of mine) out.push(mk(r, 2));
	};
	const best = (rows, into, S) => { let h = null; for (const r of rows) if (r[0] === id) { if (!h) h = r.slice(2, 17); else for (let i = 0; i < 15; i++) if (r[2 + i] > h[i]) h[i] = r[2 + i]; } if (h) for (let i = 0; i < 15; i++) if (!into[i] || h[i] > into[i][0]) into[i] = [h[i], S]; return h; };
	if (lo) for (let S = lo; S <= hi; S++) {
		const P = S === liveS ? AR_liveNow().p : has(S) ? AR.c.get("ar-p|" + S) : null, Q = S === liveS ? AR_liveNow().q : has(S) ? AR.c.get("ar-q|" + S) : null, q = Q ? Q.P.find((r) => r[0] === id) : null;
		if (P) { rowsOf(P.R, S, q, rs); rowsOf(P.O, S, q, po); }
		else if (p) {
			// a season from before the archive, for a player still here: his own season rows
			const x = (p.h || []).find((y) => y[0] === S), xp = (p.hp || []).find((y) => y[0] === S), t = x && (G.teams.find((y) => AR_ab(S, y.tid) === x[1]) || { tid: -1 });
			if (x) rs.push({ s: S, tid: t.tid, ab: x[1], age: S - e.born, ovr: x[2], gs: -1, st: x.slice(3, 20), tot: 0 });
			if (xp) po.push({ s: S, tid: t ? t.tid : -1, ab: xp[1], age: S - e.born, ovr: x ? x[2] : null, gs: -1, st: xp.slice(2, 19), tot: 0 });
			if (!x && !xp) continue;
		} else { if (S <= (e.last || 0)) miss.push(S); continue; }
		if (q) yr.push({ s: S, tid: q[1], age: q[2], ovr: q[3], pot: q[4] < 0 ? null : q[4], sal: q[5] < 0 ? null : q[5] / 10, exp: q[6] > 0 ? q[6] : null, r: q.length > 7 ? q.slice(7) : null, hi: best(Q.H, hiC, S), hip: best(Q.HO, hipC, S) });
	}
	const totOf = (rows) => { const t = [0, ...AR_Z(17)]; for (const r of rows) if (r.tot !== 2) { t[0] = t[0] < 0 || r.gs < 0 ? -1 : t[0] + r.gs; for (let k = 0; k < 17; k++) t[1 + k] += r.st[k]; } return t; };
	const addT = (S, T) => { if (!T) return; for (const r of T.tx || []) if (r[3] === id) tx.push([S, ...r]); for (const r of T.inj || []) if (r[0] === id) inj.push([S, r[0], r[1], r[2], r[3], typeof r[4] === "number" ? AR_INJ[r[4]] || "" : r[4]]); };
	for (const [k, S] of need) if (k === "ar-t") addT(S, AR.c.get("ar-t|" + S));
	addT(G.season, { tx: A.tx, inj: A.inj });
	const v = { id, e, on: !!e.on, rs, po, yr, hi: hiC, hip: hipC, aws: e.aws, tx, inj, tot: totOf(rs), totp: totOf(po), miss };
	AR.careers.set(id, { k: ck, v }); if (AR.careers.size > 40) AR.careers.delete(AR.careers.keys().next().value);
	return v;
}

/* ---------- a franchise's players, all-time ----------
   Everyone who ever played for the team (a tid: it survives moves and renames), from every stored season and the one
   under way: [{ id, from, to, n (seasons), gs, st: [17 stats], o: playoff [17 stats] | null }]. */
function AR_frLoad() {
	if (AR.fr) return Promise.resolve(AR.fr); if (AR.frP) return AR.frP;
	const id = G.id; AR.n++;
	return (AR.frP = KEEP.list("ar-p", id).catch(() => []).then((rows) => {
		AR.n--; if (AR.id !== id) return new Map();
		const M = new Map(); for (const r of rows) if (r.value && !AR_stale("ar-p", r.value.s)) AR_frAdd(M, r.value);
		AR.fr = M; AR.frP = null; AR_soon(); return M;
	}));
}
function AR_frAdd(M, rec) {
	const S = rec.s, one = (r, po) => {
		if (r[1] < 0) return; let T = M.get(r[1]); if (!T) M.set(r[1], T = new Map());
		let x = T.get(r[0]); if (!x) T.set(r[0], x = { id: r[0], from: S, to: S, ss: new Set(), gs: 0, st: AR_Z(17), o: null });
		x.from = Math.min(x.from, S); x.to = Math.max(x.to, S); x.ss.add(S);
		if (po) { x.o = x.o || AR_Z(17); for (let k = 0; k < 17; k++) x.o[k] += r[3 + k]; } else { x.gs = x.gs < 0 || r[2] < 0 ? -1 : x.gs + r[2]; for (let k = 0; k < 17; k++) x.st[k] += r[3 + k]; }
	};
	for (const r of rec.R || []) one(r, false); for (const r of rec.O || []) one(r, true);
}
function AR_franchise(tid) {
	if (!AR.fr) { AR.asked = true; AR_frLoad(); return undefined; }
	const M = new Map(); for (const [id, x] of AR.fr.get(tid) || []) M.set(id, { ...x, ss: new Set(x.ss), st: x.st.slice(), o: x.o ? x.o.slice() : null });
	if (AR_isLive(G.season)) { const W = new Map([[tid, M]]), L = AR_liveNow().p; AR_frAdd(W, { s: G.season, R: L.R.filter((r) => r[1] === tid), O: L.O.filter((r) => r[1] === tid) }); }
	return [...M.values()].map((x) => ({ id: x.id, from: x.from, to: x.to, n: x.ss.size, gs: x.gs, st: x.st, o: x.o }));
}

/* ---------- head-to-head ----------
   AR_h2h(a): team a against every other team, all-time and by season; AR_h2h(a, b): the two teams only.
   { r: [wins, losses] regular season, p: [wins, losses] playoff games, by: [[season, w, l, pw, pl]] } (per opponent tid
   under .vs when b is not given). Seasons before the archive count only in G.h2h (regular season, all-time). */
function AR_h2h(a, b) {
	const all = AR_all("ar-s"); if (!all) return undefined;
	const recs = all.slice(); if (AR_isLive(G.season)) recs.push(AR_liveNow().s);
	const one = (o) => {
		const out = { r: [0, 0], p: [0, 0], by: [] };
		for (const x of recs) {
			if (!x || !x.hh) continue; const n = x.hh[0]; if (a >= n || o >= n) continue;
			const w = x.hh[1 + a * n + o] || 0, l = x.hh[1 + o * n + a] || 0, lo = Math.min(a, o), hi = Math.max(a, o), pr = (x.hp || []).find((r) => r[0] === lo && r[1] === hi), pw = pr ? pr[a === lo ? 2 : 3] : 0, pl = pr ? pr[a === lo ? 3 : 2] : 0;
			if (w + l + pw + pl) out.by.push([x.s, w, l, pw, pl]); out.r[0] += w; out.r[1] += l; out.p[0] += pw; out.p[1] += pl;
		}
		return out;
	};
	if (b != null) return one(b);
	const vs = {}; for (const t of G.teams) if (t.tid !== a) vs[t.tid] = one(t.tid);
	return { vs };
}

/* ---------- records: the best single games and the season leaders, over every stored season ----------
   AR_bests(i, { tid, po, n }): the best single games for high i (ARCH.HI), league-wide or for one team:
     [{ v, id, tid, s }], best first (one per player, team and season, so a player can appear once per season).
   AR_leaders2(code, { n }): the season leaders of every season for a leaders code (see AR_leaders):
     [{ s, rows: [[code, pid, tid, gp or made, total or tried]] }], oldest first. */
function AR_bests(i, o) {
	const all = AR_all("ar-s"); if (!all) return undefined; o = o || {};
	const recs = all.slice(); if (AR_isLive(G.season)) recs.push(AR_liveNow().s);
	const out = [], code = (o.po ? 100 : 0) + i;
	for (const x of recs) {
		if (!x) continue;
		if (o.tid != null && !o.po) { const b = (x.tb || []).find((r) => r[0] === o.tid); if (b && b[2 + 2 * i]) out.push({ v: b[1 + 2 * i], id: b[2 + 2 * i], tid: o.tid, s: x.s }); }
		else for (const r of x.hi || []) if (r[0] === code && (o.tid == null || r[3] === o.tid)) out.push({ v: r[1], id: r[2], tid: r[3], s: x.s });
	}
	return out.sort((p, q) => q.v - p.v || p.s - q.s).slice(0, o.n || 10);
}
function AR_leaders2(code, o) {
	const all = AR_all("ar-s"); if (!all) return undefined; o = o || {};
	const recs = all.slice(); if (AR_isLive(G.season)) recs.push(AR_liveNow().s);
	return recs.filter(Boolean).map((x) => ({ s: x.s, part: x.part || 0, rows: (x.ld || []).filter((r) => r[0] === code).slice(0, o.n || 10) }));
}

/* ---------- box scores of any season ----------
   AR_box(S, day, index): the box score in the game's own shape ({ h, a, hs, as, q: [home, away], b: [home lines, away
   lines] }, a line being [name, min, ...15, id]); null when it was not kept; undefined while it is being read. */
function AR_bxDay(S, dk) {
	const key = AR_bxKey(S, dk); if (BX.mem.has(key)) return BX.mem.get(key); if (AR.bx.has(key)) return AR.bx.get(key);
	const id = G.id; AR.asked = true; AR.n++;
	BX.open().then((ok) => new Promise((res) => { if (!ok || !BX.db) return res(null); try { const rq = BX.db.transaction("box").objectStore("box").get(key); rq.onsuccess = () => res(rq.result || null); rq.onerror = () => res(null); } catch (e) { res(null); } }))
		.then((v) => { AR.n--; if (AR.id !== id) return; AR.bx.set(key, v); if (AR.bx.size > 40) AR.bx.delete(AR.bx.keys().next().value); AR_soon(); });
	return undefined;
}
function AR_box(S, dk, gi) {
	const day = AR_bxDay(S, dk); if (day === undefined) return undefined;
	if (day && day[gi] && day[gi].b) return day[gi];
	if (S === G.season && G.ar.last !== S) return null;
	const B = AR_get("ar-b", S); if (B === undefined) return undefined;
	const g = B && (B.b || []).find((x) => x[0] === dk && x[1] === gi); if (!g) return null;
	let wait = false; const line = (r) => { const n = AR_name(r[0]); if (!n && !AR.gone) wait = true; return [n || "Player " + r[0], r[1], ...r.slice(2, 17), r[0]]; };
	const out = { h: g[2], a: g[3], hs: g[4], as: g[5], q: [g[6], g[7]], b: [g[8].map(line), g[9].map(line)], why: g[10] };
	return wait ? undefined : out;
}
// A player's games in a season, newest first, from the box scores that are kept: [{ dk, i, gm, side, r }] as gameLog().
function AR_gameLog(pid, S) {
	pid = +pid; if (S === G.season && G.ar.last !== S) return bxNeed() ? gameLog(pid) : undefined;
	const out = [], seen = new Set(), add = (dk, i, gm) => { if (seen.has(dk + ":" + i)) return; for (const side of [0, 1]) { const r = gm.b[side].find((x) => x[17] === pid); if (r && r[1] > 0) { seen.add(dk + ":" + i); out.push({ dk, i, gm, side, r }); } } };
	const full = AR_bxSeason(S); if (full === undefined) return undefined;
	if (full) for (const [dk, day] of full) day.forEach((gm, i) => { if (gm && gm.b) add(dk, i, gm); });
	const B = AR_get("ar-b", S); if (B === undefined) return undefined;
	const nm = AR_name(pid) || "";
	for (const g of (B && B.b) || []) { const line = (r) => [r[0] === pid ? nm : "", r[1], ...r.slice(2, 17), r[0]]; add(g[0], g[1], { h: g[2], a: g[3], hs: g[4], as: g[5], q: [g[6], g[7]], b: [g[8].map(line), g[9].map(line)] }); }
	return out.sort((x, y) => y.dk - x.dk || y.i - x.i);
}
// Every box score of a past season that is still in the box database (the season before this one), as a Map day -> games;
// null when the database holds none (older seasons: only the kept games are left, in ar-b).
function AR_bxSeason(S) {
	if (AR.bxS && AR.bxS.s === S) return AR.bxS.m;
	if (S < G.season - 1) return null;
	const id = G.id, pre = BX.pre(id, S); AR.asked = true; AR.n++;
	BX.open().then((ok) => new Promise((res) => {
		const m = new Map(), put = (k, v) => m.set(+String(k).slice(pre.length), v);
		for (const [k, v] of BX.mem) if (String(k).startsWith(pre)) put(k, v);
		if (!ok || !BX.db) return res(m);
		try { const st = BX.db.transaction("box").objectStore("box"), rg = IDBKeyRange.bound(pre, pre + "￿"), ks = st.getAllKeys(rg), vs = st.getAll(rg); vs.onsuccess = () => { (ks.result || []).forEach((k, i) => { if (!m.has(+String(k).slice(pre.length))) put(k, vs.result[i]); }); res(m); }; vs.onerror = () => res(m); } catch (e) { res(m); }
	})).then((m) => { AR.n--; if (AR.id !== id) return; AR.bxS = { s: S, m: m.size ? m : null }; AR_soon(); });
	return undefined;
}

/* ---------- the plain sheet for a player who has left ----------
   A tap on any player's name opens { k: "player", id }. When the id is no longer in the league, app.js asks this slot:
   who he was, why he left, his awards and his seasons per game. The full player page is a later stage's. */
const AR_ht = (h) => (h ? `${Math.floor(h / 12)}'${h % 12}"` : "");
function AR_leftWords(e) {
	if (e.why === 1) return `Retired after ${seasonName(e.left)}`;
	if (e.why === 2) return `Out of the league since ${e.left}`;
	if (e.why === 3) return `Not drafted in ${e.left}`;
	if (e.why === 4) return "Not picked in the fantasy draft";
	return "No longer in the league";
}
function AR_sheet(id) {
	const e = AR_who(id);
	if (e === undefined) return '<h2 class="d">Player</h2><p class="note">Loading…</p>';
	if (!e) { const k = AR_keptLine(); return `<h2 class="d">Player</h2><p class="note">This player is not in the league's records.${k ? " " + esc(k) : ""}</p>`; }
	const c = AR_career(id), pg = (st, i) => (st[0] ? f1(st[i] / st[0]) : "–"), pct = (m, a) => (a ? (100 * m / a).toFixed(1) : "–");
	const bits = [esc(e.pos || ""), e.born ? `born ${e.born}` : "", AR_ht(e.hgt), e.dy ? `entered ${e.dy}` : "",
		e.dp ? `drafted ${ORD(e.dp[1])} by ${esc(AR_ab(e.dp[0], e.dp[2]))} in ${e.dp[0]}` : e.slot ? `pick ${e.slot} in real life` : "",
		e.why === 1 && e.born ? `retired at ${e.left - e.born}` : "", e.ab ? `last team ${esc(e.ab)}` : "", e.mvp ? `${e.mvp}× MVP` : ""].filter(Boolean);
	let h = `<h2 class="d">${esc(e.n)} <small>${esc(AR_leftWords(e))}</small></h2><p class="note">${bits.join(" · ")}</p>`;
	if (e.hof) h += `<p class="note"><b>Hall of Fame</b>, class of ${e.hof}.</p>`;
	if (e.c && e.c[0]) h += `<p class="note">Career: ${e.c[0].toLocaleString()} games, ${e.c[1].toLocaleString()} points (${f1(e.c[1] / e.c[0])} a game), ${f1(e.c[2] / e.c[0])} rebounds, ${f1(e.c[3] / e.c[0])} assists.${e.t && e.t[1] && e.t[1] < e.c[0] ? ` In this league: ${e.t[1].toLocaleString()} games, ${e.t[3].toLocaleString()} points.` : ""}</p>`;
	if (!e.last && e.part !== 1 && e.why !== 3 && e.why !== 4) h += '<p class="note">He never played a game in this league.</p>';
	if (e.aws && e.aws.length) h += `<p class="note">Awards: ${esc(Object.entries(e.aws.reduce((m, x) => { (m[x[1]] = m[x[1]] || []).push(x[0]); return m; }, {})).map(([l, ys]) => `${l} (${ys.join(", ")})`).join("; "))}</p>`;
	if (c === undefined) return h + '<p class="note">Loading his seasons…</p>';
	if (c) {
		const hi = c.hi || [], hb = [[1, "points"], [2, "rebounds"], [3, "assists"], [4, "steals"], [5, "blocks"], [6, "threes"]].filter(([i]) => hi[i] && hi[i][0] > 0).map(([i, l]) => `${hi[i][0]} ${hi[i][0] === 1 ? l.slice(0, -1) : l} (${seasonName(hi[i][1])})`);
		if (hb.length) h += `<p class="note">Best games: ${hb.join(", ")}.</p>`;
		let real = []; try { real = realRows({ n: e.n, born: e.born, gen: e.gen, h: c.rs.map((r) => [r.s]) }); } catch (x) { real = []; }
		const row = (r, po) => `<tr${r.tot === 2 ? ' class="mute"' : ""}><td>${r.tot === 2 ? "" : seasonName(r.s)}</td><td>${r.tot === 1 ? "Total" : esc(r.ab)}</td>${po ? "" : `<td>${r.tot === 2 || r.ovr == null ? "" : r.ovr}</td>`}<td>${r.st[0]}</td><td>${pg(r.st, 1)}</td><td><b>${pg(r.st, 2)}</b></td><td>${pg(r.st, 3)}</td><td>${pg(r.st, 4)}</td><td>${pct(r.st[8], r.st[9])}</td><td>${pct(r.st[7], r.st[10])}</td></tr>`;
		// newest season first; a season with several teams keeps its total first, then each team
		const groups = (rows) => { const g = []; for (const r of rows) { if (r.tot === 2 && g.length) g[g.length - 1].push(r); else g.push([r]); } return g.reverse().flat(); };
		if (c.rs.length || real.length) h += `<div class="scroll"><table><tr><th>Season</th><th>Tm</th><th>Ovr</th><th>GP</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>FG%</th><th>3P%</th></tr>${groups(c.rs).map((r) => row(r, false)).join("")}${real.slice().reverse().map((x) => `<tr><td class="mute">${seasonName(x[0])}</td><td>${esc(realAb(x[0], x[1]))}</td><td>${x[2] || "–"}</td><td>${x[3]}</td><td>${f1(x[4] / x[3])}</td><td><b>${f1(x[5] / x[3])}</b></td><td>${f1(x[6] / x[3])}</td><td>${f1(x[7] / x[3])}</td><td>${pct(x[9], x[10])}</td><td>${pct(x[8], x[11])}</td></tr>`).join("")}</table></div>${real.length ? `<p class="note">Seasons before ${seasonName(G.start)} are his real ones.</p>` : ""}`;
		if (c.po.length) h += `<h2 class="d">Playoffs</h2><div class="scroll"><table><tr><th>Season</th><th>Tm</th><th>GP</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>FG%</th><th>3P%</th></tr>${groups(c.po).map((r) => row(r, true)).join("")}</table></div>`;
		if (c.miss.length || (e.part === 1 && (c.rs.length || (e.c && e.c[0] > 0)))) h += `<p class="note">${c.rs.length ? "Some of his seasons in this league" : "His seasons in this league"} were played before it kept every player's records, so they are not shown here.${AR_keptLine() ? " " + esc(AR_keptLine()) : ""}</p>`;
	}
	return h + slot("player-gone-bottom", id);
}
addSlot("player-gone", (id) => AR_sheet(+id));
// Office > Leagues: how much the open league's records weigh and since when they are whole.
addSlot("office-leagues", () => {
	const A = G && G.ar; if (!A || !(A.b > 0)) return "";
	const k = AR_keptLine();
	return `<section class="ar-size"><h2 class="d">This league's records</h2><p class="note">Every season's players, results, drafts and moves are kept in this browser, outside the save: <b>${mb(A.b)}</b> so far${A.first != null ? `, from ${seasonName(A.first)}` : ""}. A backup file carries them.${k ? " " + esc(k) : ""}</p></section>`;
});

/* ---------- existing leagues: the backfill ---------- */
/* A league from before the archive: whatever can still be recovered for its past seasons (g.start to G.ar.bk) is built
   once, after the league has loaded, from what the save and the keep store still hold:
     season rows of players still in the league (p.h, p.hp) and of the notable retirees stories kept (KEEP "career"),
     the season from its snapshot (KEEP "season"), else from t.hist, G.history and G.poHist; team stats from KEEP "tstats",
     the draft from the snapshot, else G.drafts (the first 14 picks, by name),
     the players who left: KEEP "career", the snapshots' retirement lists, G.legends.ret, G.hof.
   Every record it writes carries part: 1. It writes fixed keys from what it finds, so it can be interrupted and run
   again; G.ar.back turns 0 only when everything is written. The players who left go into one record, ar-x "old". */
/* The season the archive arrived in, completed from the box scores this device still has. Every game of the season
   under way (in an offseason: of the season just ended) is in the box database with each player's line, in the order of
   his team's rotation. From them come, exactly as the gameBox listener would have counted them: games started, best
   games, a traded player's spell with each team, the notable games, and how many overtimes a game had.
   Nothing is used unless every game in G.sc has its box score and each player's games add up to his season line.
   - During a season: the working lines (p.g, p.sp, p.gp) and G.ar.nb are rebuilt, and the season counts as recorded
     from its first game (G.ar.on). Only its transactions and injuries stay partial: G.ar.mid marks that for ar-t.
   - In an offseason: returns what the backfill needs for that season ({ s, R, O, H, HO, nb, names, last, sp, want, kb }).
   Returns null when there is nothing to hand over. G.ar.bx stays 1 only while another visit could still do better
   (the box database did not open this time). */
async function AR_boxSeason() {
	const A = G.ar, id = G.id, S = G.season, inSeason = () => G.phase === "regular" || G.phase === "playoffs", live = inSeason();
	const give = (again) => { if (!again) delete A.bx; return null; };
	if (live ? A.mid !== S : A.bk !== S) return give(false);
	try { await BX.loadSeason(); } catch (e) { return null; }
	if (!G || G.id !== id || G.ar !== A || G.season !== S || !A.bx || live !== inSeason()) return null;
	const pre = BX.pre(id, S), days = Object.keys(G.sc || {}).map(Number).sort((a, b) => a - b), reg = new Map(), po = new Map(), nb = [], names = new Map(), ots = [];
	let ok = days.length > 0;
	for (const dk of days) {
		const sc = G.sc[dk], day = BX.mem.get(pre + String(dk).padStart(4, "0"));
		if (!day || day.length !== sc.length) { ok = false; break; }
		for (let gi = 0; gi < sc.length && ok; gi++) {
			const gm = day[gi], x = sc[gi];
			if (!gm || !gm.b || gm.h !== x[0] || gm.a !== x[1] || gm.hs !== x[2] || gm.as !== x[3]) { ok = false; break; }
			const ot = Math.max(((gm.q && gm.q[0]) || []).length, ((gm.q && gm.q[1]) || []).length) - 4; if (ot > 0 && x.length < 5) ots.push([x, ot]);
			for (const [tid, ln, opp, us, them, home] of [[gm.h, gm.b[0], gm.a, gm.hs, gm.as, 1], [gm.a, gm.b[1], gm.h, gm.as, gm.hs, 0]]) for (let i = 0; i < ln.length; i++) {
				const r = ln[i], min = r[1]; if (!(min > 0)) continue;
				const pid = r[17]; if (pid == null) { ok = false; break; }
				names.set(pid, r[0]);
				if (dk !== 999) {
					// a spell: [tid, gs, ...17 totals, ...15 highs], as a closed stint in p.sp
					const M = dk < 999 ? reg : po; let a = M.get(pid); if (!a) M.set(pid, a = []);
					let c = a[a.length - 1]; if (!c || c[0] !== tid) a.push(c = [tid, 0, ...AR_Z(17), ...AR_hiNew(r)]); else AR_hiUp(c, 19, r);
					if (i < 5) c[1]++; c[2]++; c[3] += min; for (let k = 2; k < 17; k++) c[2 + k] += r[k];
				}
				const f = AR_flags(r); if (f) nb.push([dk, gi, pid, tid, opp, home, us > them ? 1 : 0, us, them, f, min, r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16]]);
			}
		}
		if (!ok) break;
	}
	if (!ok) return give(!BX.db);
	const gpOf = (a) => (a || []).reduce((m, c) => m + c[2], 0);
	if (live) {
		for (const p of G.players) if (gpOf(reg.get(p.id)) !== Math.round((p.s && p.s[0]) || 0) || gpOf(po.get(p.id)) !== Math.round((p.ps && p.ps[0]) || 0)) return give(false);
		for (const p of G.players) {
			delete p.g; delete p.sp; delete p.gp; const a = reg.get(p.id), b = po.get(p.id);
			if (a) { const c = a[a.length - 1]; p.g = [c[0], c[1], ...c.slice(19)]; if (a.length > 1) p.sp = a.slice(0, -1); }
			if (b) { const c = b[b.length - 1]; p.gp = [c[1], ...c.slice(19)]; }
		}
		for (const [x, ot] of ots) x[4] = ot;
		A.nb = nb; A.on = S; delete A.bx; AR.live = null; AR.act = null; AR.careers.clear();
		return null;
	}
	// an offseason: the season is over, and its retirees have left; those still here must add up to last season's line
	for (const p of G.players) { const h = (p.h || []).find((x) => x[0] === S), want = p.ls ? p.ls[0] : h ? h[3] : 0; if (gpOf(reg.get(p.id)) !== Math.round(want || 0)) return give(false); }
	const R = [], H = [], O = [], HO = [], last = new Map();
	for (const [pid, a] of reg) {
		const m = []; last.set(pid, a[a.length - 1][0]);
		for (const c of a) { const j = m.findIndex((y) => y[0][1] === c[0]); if (j < 0) m.push([[pid, c[0], c[1], ...c.slice(2, 19)], [pid, c[0], ...c.slice(19)]]); else { const x = m.splice(j, 1)[0]; x[0][2] += c[1]; for (let k = 0; k < 17; k++) x[0][3 + k] += c[2 + k]; for (let i = 0; i < 15; i++) if (c[19 + i] > x[1][2 + i]) x[1][2 + i] = c[19 + i]; m.push(x); } } // (one row per team, the last team last, as AR_rows)
		for (const x of m) { R.push(x[0]); H.push(x[1]); }
	}
	for (const [pid, a] of po) { const c = a[a.length - 1]; O.push([pid, c[0], c[1], ...c.slice(2, 19)]); HO.push([pid, c[0], ...c.slice(19)]); }
	for (const [x, ot] of ots) x[4] = ot;
	// (the kept box scores are picked now, while the season's games are still in G.sc, G.log and memory)
	const f = ((G.po && G.po.done) || []).filter((x) => x.r === 4).pop(), want = AR_boxWant(nb, f ? [f.a, f.b] : null);
	delete A.bx;
	return { s: S, R, O, H, HO, nb, names, last, sp: AR_splits(), want: want.size, kb: AR_boxBuild(id, S, want) };
}
function AR_backSoon() { const id = G.id; setTimeout(() => { if (G && G.id === id && G.ar && (G.ar.back || G.ar.bx) && !AR.backing) { AR.backing = id; AR_backfill().catch((e) => featureFailed("archive backfill", e)).then(() => { AR.backing = null; if (G && G.id !== id && G.ar && (G.ar.back || G.ar.bx)) AR_backSoon(); }); } }, 60); } // (another league was opened meanwhile: its turn)
async function AR_backfill() {
	const id = G.id, A = G.ar;
	// first the season the archive arrived in, from the box scores this device still has
	const BS = A.bx ? await AR_boxSeason() : null;
	if (!G || G.id !== id || G.ar !== A) return false;
	if (!A.back) { save(); emit("archiveBack", id); keepRedraw(); return true; }
	const [snaps, tst, careers] = await Promise.all([KEEP.list("season", id), KEEP.list("tstats", id), KEEP.list("career", id)]);
	if (!G || G.id !== id || G.ar !== A || !A.back) return false;
	const s0 = G.start, bk = A.bk; if (bk == null || bk < s0) { A.back = 0; return true; }
	const snap = new Map(snaps.map((r) => [+r.key, r.value])), ts = new Map(tst.map((r) => [+r.key, r.value])), leg = G.legends || {}, real = !G.fake;
	// team abbreviations by season, from the best source each season has
	const abs = new Map();
	for (let S = s0; S <= bk; S++) {
		const x = snap.get(S), d = real && opt("timeline") ? DATA["s" + Math.min(S, 2026)] : null;
		let a = null;
		if (x && Array.isArray(x.teams)) { a = G.teams.map((t) => t.ab); for (const t of x.teams) if (t && a[t.tid] != null) a[t.tid] = t.ab; }
		else if (leg.ab && Array.isArray(leg.ab[S])) a = G.teams.map((t, i) => leg.ab[S][i] || t.ab);
		else if (d) a = G.teams.map((t) => { const r = d.teams.find((y) => y[8] === t.fr); return r && !t.custom ? r[0] : t.ab; });
		abs.set(S, a || G.teams.map((t) => t.ab));
	}
	const tidOf = (S, ab) => { const a = abs.get(S) || [], i = a.indexOf(ab); if (i >= 0) return i; const t = G.teams.find((y) => y.ab === ab); return t ? t.tid : -1; };
	const pad = (a) => { const o = a.slice(0, 17).map((v) => Math.round(v) || 0); while (o.length < 17) o.push(0); return o; };
	const by = new Map(), at = (S) => by.get(S) || by.set(S, { R: [], O: [], P: [] }).get(S), seen = new Set();
	const addRows = (pid, born, h, hp) => {
		for (const x of h || []) { if (!(x[0] >= s0 && x[0] <= bk) || seen.has(pid + "r" + x[0])) continue; seen.add(pid + "r" + x[0]); const tid = tidOf(x[0], x[1]), B = at(x[0]); B.R.push([pid, tid, -1, ...pad(x.slice(3))]); B.P.push([pid, tid, born ? x[0] - born : -1, x[2] || 0, -1, -1, 0]); }
		for (const x of hp || []) { if (!(x[0] >= s0 && x[0] <= bk) || seen.has(pid + "o" + x[0])) continue; seen.add(pid + "o" + x[0]); at(x[0]).O.push([pid, tidOf(x[0], x[1]), -1, ...pad(x.slice(2))]); }
	};
	for (const p of G.players) addRows(p.id, p.born, p.h, p.hp);
	// the players who left, as far as anything still remembers them
	const gone = new Map(), here = new Set(G.players.map((p) => p.id)), codes = (aws) => (aws || []).map((x) => [x[0], AR_awCode(x[1])]);
	for (const r of careers) {
		const c = r.value; if (!c || c.id == null || here.has(c.id)) continue; addRows(c.id, c.born, c.h, c.hp);
		const h = c.h || [], hp = c.hp || [], aws = codes(c.aws);
		gone.set(c.id, [c.id, c.n, c.born || 0, c.pos || "", 0, c.dy || 0, c.slot || 0, 1, c.hof ? c.y : 0, c.aw || 0, Math.max(0, ...h.map((x) => x[2] || 0)), h.length ? h[0][0] : 0, h.length ? h[h.length - 1][0] : 0, c.tid >= 0 ? c.tid : -1, c.ab || "", c.gen ? 1 : 0, 0,
			aws.length ? aws : 0, h.length ? [-1, ...AR_sum(h.map((x) => pad(x.slice(3))), 0)] : 0, hp.length ? [-1, ...AR_sum(hp.map((x) => pad(x.slice(2))), 0)] : 0, (c.c || [0, 0, 0, 0]).slice(0, 4), c.y || 0, 2]);
	}
	for (const [S, x] of snap) for (const r of (x && x.retired) || []) {
		if (r.id == null || here.has(r.id) || S > bk) continue;
		if (!gone.has(r.id)) gone.set(r.id, [r.id, r.n, r.age ? S - r.age : 0, "", 0, 0, 0, 1, r.hof ? S : 0, r.mvp || 0, 0, 0, 0, r.tid >= 0 ? r.tid : -1, r.ab || "", 0, 0, 0, 0, 0, [r.gp || 0, r.pts || 0, r.reb || 0, r.ast || 0], S, 1]);
	}
	for (const tid of Object.keys(leg.ret || {})) for (const r of leg.ret[tid] || []) {
		if (r[0] == null || here.has(r[0])) continue; let e = gone.get(r[0]);
		if (!e) gone.set(r[0], e = [r[0], r[1], 0, "", 0, 0, 0, 0, 0, 0, 0, r[6] || 0, r[7] || 0, +tid, (abs.get(r[7]) || [])[+tid] || "", 0, 0, 0, 0, 0, [0, 0, 0, 0], r[7] || 0, 1, 1]);
		if (r[6] && (!e[11] || r[6] < e[11])) e[11] = r[6]; if (r[7] && r[7] > e[12]) { e[12] = r[7]; if (e[23]) { e[13] = +tid; e[14] = (abs.get(r[7]) || [])[+tid] || ""; } }
		if (e[23]) { e[20][0] += (r[2] || 0) + (r[8] || 0); e[20][1] += r[3] || 0; e[20][2] += r[4] || 0; e[20][3] += r[5] || 0; } // (known only through his franchises' lists: totals are what those hold)
	}
	// (the season just ended, from its box scores: everyone who played and is gone retired after it; his rows are kept)
	if (BS) for (const [pid, tid] of BS.last) { if (here.has(pid)) continue; let e = gone.get(pid); if (!e) gone.set(pid, e = [pid, BS.names.get(pid) || "", 0, "", 0, 0, 0, 1, 0, 0, 0, 0, 0, tid, (abs.get(BS.s) || [])[tid] || "", 0, 0, 0, 0, 0, [0, 0, 0, 0], BS.s, 1]); if (!e[11]) e[11] = BS.s; if (!(e[12] >= BS.s)) e[12] = BS.s; }
	for (const e of gone.values()) { if (e.length > 23) e.length = 23; if (!e[8]) { const hf = (G.hof || []).find((x) => (x.id != null ? x.id === e[0] : x.n === e[1] && (!e[21] || x.y === e[21]))); if (hf) e[8] = hf.y; } }
	const nameId = new Map(); for (const p of G.players) nameId.set(p.n, p.id); for (const e of gone.values()) if (!nameId.has(e[1])) nameId.set(e[1], e[0]);
	let bytes = 0; const put = (kind, S, rec) => { bytes += AR_put(kind, S, rec, true); };
	for (let S = s0; S <= bk; S++) {
		if (!G || G.id !== id) return false;
		const x = snap.get(S), B = at(S), a = abs.get(S), H = (G.history || []).find((r) => r.s === S), T0 = ts.get(S);
		B.R.sort((p, q) => p[0] - q[0]); B.O.sort((p, q) => p[0] - q[0]); B.P.sort((p, q) => p[0] - q[0]);
		// W: the season just ended, whole from its box scores (everyone's rows per team, games started, highs, results)
		const W = BS && BS.s === S ? BS : null, R = W ? W.R : B.R, O = W ? W.O : B.O, Hh = W ? W.H : [], HOh = W ? W.HO : [];
		put("ar-p", S, { v: 1, s: S, part: W ? 0 : 1, R, O });
		put("ar-q", S, { v: 1, s: S, part: 1, P: B.P, H: Hh, HO: HOh });
		// the season itself
		const U = AR_Z(8).map(() => -1), T = [], hist = (t) => (t.hist || []).find((r) => r[0] === S);
		if (x && Array.isArray(x.teams)) for (const t of x.teams) { const now = G.teams[t.tid] || {}; T.push([t.tid, t.ab, t.region, t.name, t.cid, -1, now.c1 || "", now.c2 || "", t.w, t.l, t.pf, t.pa, t.rank || 0, t.playoffs ? 1 : 0, t.reached || 0, t.titles || 0, ...U]); }
		else for (const t of G.teams) { const r = hist(t); if (!r) continue; let th = t; try { th = teamThen(S, t.tid, a[t.tid]) || t; } catch (e) { th = t; } T.push([t.tid, a[t.tid], th.region, th.name, t.cid, -1, th.c1 || t.c1, th.c2 || t.c2, r[1], r[2], -1, -1, 0, r[3] > 0 ? 1 : 0, r[3], -1, ...U]); }
		if (!(x && x.teams)) for (const cid of [0, 1]) T.filter((t) => t[4] === cid).sort((p, q) => q[8] / Math.max(1, q[8] + q[9]) - p[8] / Math.max(1, p[8] + p[9])).forEach((t, i) => { t[12] = i + 1; });
		const po = x && Array.isArray(x.series) ? x.series.map((r) => [r.r, r.a, r.b, r.wa, r.wb, r.n || 4]) : ((G.poHist && G.poHist.l) || []).filter((r) => r[0] === S).map((r) => [r[1], r[2], r[3], r[4], r[5], Math.max(r[4], r[5])]);
		const aw = [];
		if (x && x.awards) for (const l of Object.keys(x.awards)) for (const w of x.awards[l] || []) aw.push([AR_awCode(l), w.id, w.tid == null ? -1 : w.tid]);
		else for (const p of G.players) for (const w of p.aws || []) if (w[0] === S) aw.push([AR_awCode(w[1]), p.id, -1]);
		if (x && x.awards) for (const p of G.players) for (const w of p.aws || []) if (w[0] === S && !x.awards[w[1]]) aw.push([AR_awCode(w[1]), p.id, -1]); // (All-Star and contest winners are not in the snapshot)
		const ng = Math.max(0, ...T.map((t) => t[8] + t[9])) || 82, tg = new Map(T.map((t) => [t[0], t[8] + t[9]]));
		let lg = null; if (T0 && Array.isArray(T0.r)) { lg = AR_Z(17); for (const r of T0.r) if (r) for (let k = 0; k < 16; k++) lg[k] += r[k] || 0; }
		if (W) { for (const t of T) { const k = W.sp.sp[t[0]]; if (k) for (let i = 0; i < 8; i++) t[16 + i] = k[i]; if (W.sp.dv[t[0]] != null) t[5] = W.sp.dv[t[0]]; } lg = [T.reduce((m, t) => m + t[8] + t[9], 0), ...AR_Z(16)]; for (const r of R) for (let k = 1; k < 17; k++) lg[k] += r[3 + k]; }
		const fin = po.filter((r) => r[0] === 4).pop(), champ = x && x.champ ? x.champ.tid : (T.find((t) => t[14] === 5) || [-1])[0];
		const hp = new Map(); for (const r of po) { const lo = Math.min(r[1], r[2]), hi = Math.max(r[1], r[2]), k = lo + "_" + hi, v = hp.get(k) || [lo, hi, 0, 0]; v[2] += r[1] === lo ? r[3] : r[4]; v[3] += r[1] === lo ? r[4] : r[3]; hp.set(k, v); }
		const u = x && x.user ? [x.user.tid, x.user.w, x.user.l] : H ? [H.ut == null ? -1 : H.ut, ...String(H.rec || "").split("–").map((v) => +v || 0).slice(0, 2)] : [-1, 0, 0];
		if (T.length) put("ar-s", S, { v: 1, s: S, part: 1, start: G.start, fake: G.fake ? 1 : 0, ng, champ, finals: fin ? (fin[3] > fin[4] ? [fin[1], fin[2], fin[3], fin[4]] : [fin[2], fin[1], fin[4], fin[3]]) : null, T, ts: T0 && T0.r ? { r: T0.r, p: T0.p || [], part: T0.part || 0 } : null, po, aw, as: H && H.as && H.as.sc ? H.as.sc.slice(0, 2) : null, lg, hh: W ? W.sp.hh : null, hp: W ? W.sp.hp : [...hp.values()],
			...AR_leaders({ R, O, H: Hh, HO: HOh }, ng, (tid) => tg.get(tid) || ng), user: u, res: (x && x.user && x.user.res) || (H && H.res) || "", fin: (() => { const f = (x && x.user && x.user.fin) || ((G.fin && G.fin.hist) || []).find((r) => r.s === S); return f ? [f.rev, f.exp, f.tax, f.cash] : null; })(), own: x && x.owner ? [x.owner.total || 0, x.owner.fired ? 1 : 0, x.owner.yrs || 0] : null, ret: ((x && x.retired) || []).map((r) => r.id).filter((v) => v != null) });
		if (W) { put("ar-g", S, { v: 1, s: S, part: 0, g: W.sp.g, nb: W.nb }); put("ar-b", S, { v: 1, s: S, part: W.kb.miss ? 2 : 0, n: W.want, b: W.kb.b }); }
		// the draft
		const dr = x && x.draft && Array.isArray(x.draft.picks) ? x.draft : null, old = (G.drafts || []).find((r) => r.s === S);
		if (A.d === S) { /* this draft finished after the update: its own record is whole */ }
		else if (dr) put("ar-d", S, { v: 1, s: S, part: 1, lot: (dr.lot || []).map((r) => [r.tid, (r.seed || 1) - 1, (r.pick || 1) - 1, r.w, r.l]), picks: dr.picks.map((r) => [r.n, r.tid, r.tid, r.id != null ? r.id : nameId.get(r.name) || 0, r.ovr == null ? -1 : r.ovr, r.pot == null ? -1 : r.pot, -1, r.name]), und: [] });
		else if (old && Array.isArray(old.p)) put("ar-d", S, { v: 1, s: S, part: 1, lot: [], picks: old.p.map((r) => { const tid = tidOf(S + 1, r[1]) >= 0 ? tidOf(S + 1, r[1]) : tidOf(S, r[1]); return [r[0], tid, tid, nameId.get(r[2]) || 0, -1, -1, -1, r[2]]; }), und: [] });
		await new Promise((r) => setTimeout(r, 0)); // (a breath between seasons, so a long league does not hold the screen)
	}
	if (!G || G.id !== id || G.ar !== A) return false;
	put("ar-x", "old", { v: 1, s: 0, part: 1, x: [...gone.values()] });
	// team abbreviations by season, joined with what has been noted since
	{ const rows = []; let last = null; for (let S = s0; S <= bk; S++) { const v = abs.get(S).join(","); if (v !== last) { rows.push([S, v]); last = v; } } for (const r of A.ab || []) if (r[0] > bk && r[1] !== last) { rows.push(r); last = r[1]; } A.ab = rows; AR_abNote(); }
	A.b = Math.max(0, (A.b || 0) - (A.bb || 0)) + bytes; A.bb = bytes; A.back = 0; A.first = A.first == null ? s0 : Math.min(A.first, s0); A.last = A.last == null ? bk : Math.max(A.last, bk);
	for (const [k, v] of [...AR.c]) if (v === null) AR.c.delete(k);
	AR.gone = null; AR.goneP = null; AR.act = null; AR.all.clear(); AR.allP.clear(); AR.fr = null; AR.frP = null; AR.careers.clear();
	save(); emit("archiveBack", id); keepRedraw();
	return true;
}

/* ---------- small helpers for pages ---------- */
// A season's results as rows: [{ dk, i, h, a, hs, as, ot }]; i is the game's place in its day, as box scores count it.
const AR_grows = new WeakMap();
function AR_gameRows(S) {
	const g = ARCH.games(S); if (!g) return g; let rows = AR_grows.get(g); if (rows) return rows;
	rows = []; let last = null, i = 0; for (let k = 0; k < g.g.length; k += 6) { const dk = g.g[k]; i = dk === last ? i + 1 : 0; last = dk; rows.push({ dk, i, h: g.g[k + 1], a: g.g[k + 2], hs: g.g[k + 3], as: g.g[k + 4], ot: g.g[k + 5] }); }
	AR_grows.set(g, rows); return rows;
}
// A season's notable games: [{ dk, i, id, tid, opp, home, won, us, them, why (bits, ARCH.NBW), min, st: the 15 box columns }].
function AR_notable(S) { const g = ARCH.games(S); if (!g) return g; return (g.nb || []).map((x) => ({ dk: x[0], i: x[1], id: x[2], tid: x[3], opp: x[4], home: !!x[5], won: !!x[6], us: x[7], them: x[8], why: x[9], min: x[10], st: x.slice(11, 26) })); }
const AR_whyWords = (f) => AR_NBW.filter(([b]) => f & b).map((x) => x[1]);
// A move in plain words, without the player's name (S = the season of the list it came from, for team names then).
function AR_txWords(r, S) {
	const k = r[2], ab = (tid) => (tid >= 0 ? AR_ab(S, tid) : ""), a = r[6], b = r[7], yrs = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, pay = () => `${money(a / 10)} a year for ${yrs(b, "year")}`;
	if (k === 1) return `Drafted ${ORD(a)} by ${ab(r[4])}`;
	if (k === 2) return `Signed with ${ab(r[4])}: ${pay()}`;
	if (k === 3) return `Re-signed with ${ab(r[4])}: ${pay()}`;
	if (k === 4) return `Extended by ${ab(r[4])}: ${money(a / 10)} a year for ${yrs(b, "more season")}`;
	if (k === 5) return `Traded from ${ab(r[4])} to ${ab(r[5])}`;
	if (k === 6) return `Released by ${ab(r[4])}`;
	if (k === 7) return r[4] >= 0 ? `Retired, last with ${ab(r[4])}` : "Retired";
	if (k === 8) return `Contract with ${ab(r[4])} ran out`;
	if (k === 9) return "Left the league: nobody signed him";
	if (k === 10) return `Taken from ${ab(r[4])} by ${ab(r[5])} in the expansion draft`;
	if (k === 11) return `${ab(b)}'s ${Math.floor(a / 10)} ${a % 10 === 1 ? "first" : "second"}-round pick goes from ${ab(r[4])} to ${ab(r[5])}`;
	if (k === 12) return `Picked ${ORD(a)} by ${ab(r[4])} in the fantasy draft`;
	if (k === 13) return `Moved from ${ab(r[4]) || "free agency"} to ${ab(r[5])} by the commissioner`;
	return AR_TX[k] || "";
}
// Players who have left, by name: every word typed must start a word of the name. undefined while the index is read.
const AR_norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function AR_find(q, max) {
	const ws = AR_norm(q).split(/[\s\-.']+/).filter(Boolean); if (!ws.length) return [];
	const gone = ARCH.gone(); if (!gone) return undefined;
	return gone.filter((e) => { const parts = AR_norm(e.n).split(/[\s\-.']+/); return ws.every((w) => parts.some((p) => p.startsWith(w))); }).sort((a, b) => (b.c[1] || 0) - (a.c[1] || 0) || b.left - a.left).slice(0, max || 12);
}

/* ---------- ARCH: what pages call ----------
   Every getter answers at once: the value, undefined while it is being read (the screen is drawn again when it has
   arrived), or null when nothing is stored. Treat what you get as read-only. */
const ARCH = {
	ST: AR_ST, HI: AR_HI, AW: AR_AW, TX: AR_TX, NB: AR_NB, NBW: AR_NBW, WHY: AR_WHY, INJ: AR_INJ, KINDS: AR_KINDS,
	// the season's tables (S = 2016 for 2015-16; the season under way is answered from the league itself)
	players: AR_season("ar-p", "p"),      // { s, part, live?, R, O }: rows [pid, tid, gs, ...17 stats]
	ratings: AR_season("ar-q", "q"),      // { s, part, P: [pid, tid, age, ovr, pot, sal x 10, exp, ...17 ratings], H, HO: [pid, tid, ...15 highs] }
	season: AR_season("ar-s", "s"),       // teams, standings, splits, team stats, bracket, awards, leaders, bests
	games: AR_season("ar-g", "g"),        // { g: flat x 6 [day, home, away, hs, as, ot], nb: notable games }
	draft: (S) => AR_get("ar-d", S),      // { lot, picks: [n, tid, original tid, pid, ovr, pot, age, name], und }
	moves: (S) => (G && S === G.season ? { v: 1, s: S, part: G.ar.mid === S ? 2 : AR_partOf(S), live: true, tx: G.ar.tx, inj: G.ar.inj } : AR_get("ar-t", S)),  // { tx, inj }
	news: (S) => { if (G && typeof SNEWS !== "undefined" && SNEWS.id === G.id && SNEWS.s === S && S === G.season && AR_isLive(S)) return SNEWS.a.slice(); const x = AR_get("season", S); return x === undefined ? undefined : x && Array.isArray(x.news) ? x.news : null; },
	get: AR_get, load: AR_load, all: AR_all, allLoad: AR_allLoad,
	seasons: AR_seasons, since: AR_since, keptLine: AR_keptLine, isLive: AR_isLive,
	// players
	index: AR_index, gone: () => { const g = AR_goneMap(); if (!g) return undefined; const m = new Map(g); for (const e of G.ar.x) m.set(e[0], AR_obj(e)); return [...m.values()]; },
	indexLoad: () => AR_goneLoad().then(() => AR_index()),
	who: AR_who, name: AR_name, career: AR_career, franchise: AR_franchise, gameLog: AR_gameLog,
	// teams and games
	ab: AR_ab, h2h: AR_h2h, bests: AR_bests, leaders: AR_leaders2, box: AR_box, splits: () => AR_splits().sp,
	dayName: AR_dayName, awLabel: AR_awLabel, flagsOf: AR_flags, gameRows: AR_gameRows, notable: AR_notable, whyWords: AR_whyWords, txWords: AR_txWords, find: AR_find,
	// one stat row as an object, for code that prefers names: ARCH.row(r) -> { pid, tid, gs, gp, min, pts, ... }
	row: (r) => { const o = { pid: r[0], tid: r[1], gs: r[2] }; AR_ST.forEach((k, i) => { o[k] = r[3 + i]; }); return o; },
	// a player's rows of one season, with the total of a traded season first: [{ tid, gs, st, tot }]
	rowsOf: (rows, pid) => { const mine = (rows || []).filter((r) => r[0] === pid); if (mine.length < 2) return mine.map((r) => ({ tid: r[1], gs: r[2], st: r.slice(3, 20), tot: 0 })); const t = AR_Z(17); let gs = 0; for (const r of mine) { gs = gs < 0 || r[2] < 0 ? -1 : gs + r[2]; for (let k = 0; k < 17; k++) t[k] += r[3 + k]; } return [{ tid: mine[mine.length - 1][1], gs, st: t, tot: 1 }, ...mine.map((r) => ({ tid: r[1], gs: r[2], st: r.slice(3, 20), tot: 2 }))]; },
	_: AR
};
window.HG.ARCH = ARCH;
