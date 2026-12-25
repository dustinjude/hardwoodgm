// The League pages (Stage 31): every season of the league, kept and shown. Standings, Scores, Playoffs, Awards,
// Seasons and one page per season, Award history, Draft history, Transactions, News, Head-to-head, Power rankings and
// League money. notes/stage-31-league-pages.md has the design, where every number comes from, and the functions other
// files may call. Loaded right after pg-players.js. Private names start with LP_. Nothing here is saved in the league:
// picker values live in the shell's PG_Q, table state in its kit, and what is worked out (and which cards are open) in LP.
"use strict";

/* ---------- shared: the archive, seasons, teams as they were ----------
   Every reader follows the archive's pattern: the value, undefined while it is being read (the archive draws the
   screen again when it arrives: say "Loading…"), or null when nothing is kept. */
const LP = { open: Object.create(null), ser: Object.create(null), wm: new WeakMap(), c: new Map() };
on("load", () => { LP.open = Object.create(null); LP.ser = Object.create(null); LP.wm = new WeakMap(); LP.c.clear(); LP.h2hI = null; });
const LP_A = () => (typeof ARCH !== "undefined" && ARCH ? ARCH : null);
// A call into the archive or another file: a throw is logged (tests count it) and the page goes on without that piece.
function LP_try(where, f, dflt) { try { return f(); } catch (e) { featureFailed("league " + where, e); return dflt === undefined ? null : dflt; } }
// Worked out once per object the archive handed out (its records never change; the season under way gets a new
// object whenever it moves on), so a sort or a page turn costs nothing more.
function LP_memo(obj, k, fn) { if (!obj || typeof obj !== "object") return fn(); let m = LP.wm.get(obj); if (!m) LP.wm.set(obj, (m = {})); if (!(k in m)) m[k] = fn(); return m[k]; }
// The season under way: its numbers come from the league itself (in an offseason the season just played is stored).
const LP_live = (S) => !!G && S === G.season && !(G.ar && G.ar.last === S);
const LP_rec = (S) => { const A = LP_A(); return A ? LP_try("season " + S, () => A.season(S)) : null; };
const LP_ab = (S, tid) => { if (!(tid >= 0)) return ""; const A = LP_A(), now = G.teams[tid] ? G.teams[tid].ab : ""; return (A && LP_try("ab", () => A.ab(S, tid), "")) || now; };
const LP_name = (id) => { const A = LP_A(); return A ? LP_try("name", () => A.name(id), "") || "" : ""; };
const LP_who = (id) => { const A = LP_A(); return A ? LP_try("who", () => A.who(id)) : null; };
const LP_kept = () => { const A = LP_A(); return A ? LP_try("kept line", () => A.keptLine(), "") || "" : ""; };
const LP_on = () => { const A = LP_A(); const s = A ? LP_try("since", () => A.since(), null) : null; return s && s.on != null ? s.on : -1; };
// A team as it was in season S: its row of that season's record when there is one (name, colours), else the real
// league's team of that season where the game follows it (teamThen), else the team as it is now.
function LP_team(S, tid, rec) {
	const t = G.teams[tid]; if (!t) return null;
	const r = rec && rec.T ? rec.T.find((x) => x[0] === tid) : null;
	if (r) return { tid, ab: r[1], region: r[2], name: r[3], c1: r[6] || t.c1, c2: r[7] || t.c2 };
	const ab = LP_ab(S, tid); let th = null; try { th = S !== G.season && typeof teamThen === "function" ? teamThen(S, tid, ab) : null; } catch (e) { th = null; }
	return Object.assign({ tid, ab, region: t.region, name: t.name, c1: t.c1, c2: t.c2 }, th || {}, { ab });
}
const LP_full = (o) => (o ? `${o.region} ${o.name}` : "");
// A team's short name as a link to that team in that season.
const LP_tl = (tid, S, ab) => (tid >= 0 && G.teams[tid] ? tlink(tid, ab || LP_ab(S, tid), S) : esc(ab || ""));
const LP_pl = (id, n) => plink(id, n || LP_name(id) || "Player " + id);
// The team a short name stood for in season S (a team that has moved since, too).
const LP_tidOf = (S, ab) => (ab == null ? null : typeof HI_tidOf === "function" ? LP_try("team of", () => HI_tidOf(S, ab)) : PG_tid(ab));
const LP_hist = (S) => (G.history || []).find((h) => h.s === S) || null;
const LP_poHist = () => (G.poHist && Array.isArray(G.poHist.l) ? G.poHist.l : []);
const LP_say = (text, cls) => `<section><p class="${cls || "mute"}">${text}</p></section>`;
const LP_wait = () => LP_say("Loading…", "note");
const LP_q = (id) => PG_Q[id] || {};
// The season a page's picker holds now (pickers that depend on it are made before the page knows P).
function LP_sOf(id, extra) { const v = LP_q(id).s; if (extra && extra.some((x) => String(x) === String(v))) return v; const n = +v; return v != null && v !== "" && Number.isInteger(n) && PG_seasons().includes(n) ? n : G.season; }
const LP_sPick = (extra, def) => ({ pick: "season", opts: () => [...PG_seasons().map((s) => [s, seasonName(s)]), ...(extra || [])], def: def == null ? G.season : def });
// How far a team went (0 to 5, as t.hist and the archive count it).
const LP_RES = ["Missed the playoffs", "Lost in the first round", "Lost in the second round", "Lost in the conference finals", "Lost in the Finals", "Champions"];
const LP_ROUND = ["Play-in", "First round", "Conference semifinals", "Conference finals", "Finals"];
const LP_rec2 = (w, l) => `${w}–${l}`;
const LP_pct = (w, l) => (w + l ? w / (w + l) : null);
const LP_pctTxt = (v) => (v == null ? "–" : v >= 1 ? "1.000" : v.toFixed(3).slice(1));
const LP_sign = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + f1(Math.abs(v));
// The user's team in season S (it may have changed: a GM fired and hired elsewhere).
function LP_user(S, rec) { if (S === G.season) return G.userTid; if (rec && rec.user) return rec.user[0]; const H = LP_hist(S); return H && H.ut != null ? H.ut : G.userTid; }
// A game's box score: this season's from the league (gbox), any other from the archive (spbox, Stage 29).
const LP_boxAttr = (S, dk, i) => (S === G.season && G.sc && G.sc[dk] && G.sc[dk][i] ? `data-a="gbox" data-d="${dk}" data-i="${i}"` : `data-a="spbox" data-s="${S}" data-d="${dk}" data-i="${i}"`);
const LP_boxTap = (S, dk, i) => (S === G.season && G.sc && G.sc[dk] && G.sc[dk][i] ? { a: "gbox", d: dk, i } : { a: "spbox", s: S, d: dk, i });
// Whether a game's box score is kept: every game of this season and the last; for good, the user's games, every Finals
// game and every big game (the archive's rule, notes/stage-28-records-data.md), worked out without reading a box score.
function LP_hasBox(S, g, rec, nbSet) {
	if (S >= G.season - 1) return true;
	if (!rec) return false;
	const u = rec.user ? rec.user[0] : -1, f = rec.finals;
	return g.h === u || g.a === u || (g.dk >= 1000 && !!f && ((g.h === f[0] && g.a === f[1]) || (g.h === f[1] && g.a === f[0]))) || (!!nbSet && nbSet.has(g.dk + ":" + g.i));
}
// The season's results as rows [{ dk, i, h, a, hs, as, ot }], from the archive (the season under way included), or this
// season's scores when there is no archive.
function LP_games(S) {
	const A = LP_A();
	if (A) return LP_try("games " + S, () => A.gameRows(S));
	if (S !== G.season) return null;
	const out = []; for (const dk of Object.keys(G.sc || {}).map(Number).sort((a, b) => a - b)) G.sc[dk].forEach((x, i) => out.push({ dk, i, h: x[0], a: x[1], hs: x[2], as: x[3], ot: x[4] || 0 }));
	return out;
}
// The big games of a season as a set of "day:index", for the box score marks.
function LP_nbSet(S) { const A = LP_A(); if (!A) return null; const nb = LP_try("notable " + S, () => A.notable(S)); return Array.isArray(nb) ? LP_memo(nb, "set", () => new Set(nb.map((x) => x.dk + ":" + x.i))) : nb; }
const LP_day = (dk) => (LP_A() ? LP_A().dayName(dk) : dayName(dk));
// A link to a season's page (plain words until that page exists). Other files may call it: LP_seasonLink(2031).
const LP_seasonLink = (S, words) => pglink("league/seasons", words || seasonName(S), { s: S });
// A link to the head-to-head of two teams over all seasons: LP_h2hLink(3, 7, "Against Boston").
const LP_h2hLink = (t, o, words) => pglink("league/h2h", words || "Head-to-head", { t, o: o == null ? "" : o, s: "all" });
// Cards that open (the season page): the Home cards' look; which are open is remembered while the game is open, card by
// card, so flipping through seasons keeps the same cards open. In a pop-up every card is a plain open section.
function LP_card(k, title, sum, body, pop) {
	if (pop) return `<section class="lp-pop" data-lpc="${k}"><h2 class="d">${esc(title)}</h2>${LP_try("card " + k, body, '<p class="note">This part could not be shown.</p>')}</section>`;
	const open = !!LP.open[k];
	return `<div class="hc-item lp-card${open ? " open" : ""}" data-lpc="${k}"><button class="hc-row" data-a="lpcard" data-k="${k}" aria-expanded="${open}"><span><b class="hc-t">${esc(title)}</b>${sum ? `<span class="sub">${esc(sum)}</span>` : ""}</span><span class="hc-chev" aria-hidden="true">›</span></button>${open ? `<div class="hc-body">${LP_try("card " + k, body, '<p class="note">This part could not be shown.</p>')}</div>` : ""}</div>`;
}
ACTS.lpcard = (d) => { LP.open[d.k] = !LP.open[d.k]; UI.keepScroll = true; };

/* ---------- League > Standings, any season ----------
   The season under way (and the one just played, until the next starts) from the league's own teams and this season's
   scores (PG_splits, PG_divs in pages.js), as before. Any other season from its record (ARCH.season(S).T): wins,
   losses, points, its stored conference place and split records; last ten and streak from its results. */
const LP_DIVN = [["Atlantic", "Central", "Midwest", "Pacific"], ["Atlantic", "Central", "Southeast", "Northwest", "Pacific", "Southwest"]];
// { rows: [{ tid, t (the team then, for the badge), w, l, pf, pa, rank (conference place), cid, dv (division code),
// sp: [home W, L, road W, L, conference W, L, division W, L] | null, seq: [1 a win, 0 a loss, ...] | null, po, reached }],
// divs: division names | null, live, pin (a play-in that season) } or { wait } or { none }.
function LP_stand(S) {
	if (S === G.season) {
		// (made once per day of the league: the page's pickers and its drawing both ask)
		const P = PG_splits(), key = [G.id, G.season, G.phase, G.day, G.teams.reduce((a, t) => a + t.w + t.l, 0), opt("timeline") ? 1 : 0, G.teams.map((t) => t.ab + t.cid).join()].join("|");
		if (LP.c.has("stand") && LP.c.get("stand").key === key && LP.c.get("stand").P === P) return LP.c.get("stand").v;
		const div = PG_divs(), rk = {}; for (const cid of [0, 1]) standings(cid).forEach((t, i) => { rk[t.tid] = i + 1; });
		const v = { rows: G.teams.map((t) => { const x = P && P[t.tid]; return { tid: t.tid, t, w: t.w, l: t.l, pf: t.pf, pa: t.pa, rank: rk[t.tid], cid: t.cid, dv: div ? div.of[t.tid] : -1, sp: x ? [...x.h, ...x.a, ...x.c, ...x.d] : null, seq: x ? x.seq : null }; }), divs: div ? div.names : null, live: true };
		LP.c.set("stand", { key, P, v }); return v;
	}
	const rec = LP_rec(S); if (rec === undefined) return { wait: true }; if (!rec || !rec.T) return { none: true };
	const g = LP_games(S);
	return LP_memo(rec, "stand" + (g ? 1 : 0), () => {
		const seq = new Map(); for (const x of g || []) { if (x.dk >= 999) continue; for (const [tid, won] of [[x.h, x.hs > x.as], [x.a, x.as > x.hs]]) { if (!seq.has(tid)) seq.set(tid, []); seq.get(tid).push(won ? 1 : 0); } }
		const rows = rec.T.filter((r) => G.teams[r[0]]).map((r) => ({ tid: r[0], t: { tid: r[0], ab: r[1], region: r[2], name: r[3], c1: r[6], c2: r[7] }, w: r[8], l: r[9], pf: r[10] >= 0 ? r[10] : null, pa: r[11] >= 0 ? r[11] : null, rank: r[12] > 0 ? r[12] : 0, cid: r[4], dv: r[5], sp: r.length >= 24 && r[16] >= 0 ? r.slice(16, 24) : null, seq: seq.get(r[0]) || null, po: r[13], reached: r[14] }));
		for (const cid of [0, 1]) { const c = rows.filter((r) => r.cid === cid); if (c.some((r) => !r.rank)) c.slice().sort((a, b) => LP_pct(b.w, b.l) - LP_pct(a.w, a.l) || ((b.pf || 0) - (b.pa || 0)) - ((a.pf || 0) - (a.pa || 0))).forEach((r, i) => { r.rank = i + 1; }); }
		const codes = new Set(rows.map((r) => r.dv)), ok = rows.length > 0 && rows.every((r) => r.dv >= 0) && codes.size > 1;
		return { rows, divs: ok ? LP_DIVN[codes.size <= 4 ? 0 : 1] : null, pin: (g || []).some((x) => x.dk === 999), rec };
	});
}
function LP_standCols(D, div) {
	const has = D.rows.some((r) => r.sp), hasSeq = D.rows.some((r) => r.seq && r.seq.length), hasPts = D.rows.every((r) => r.pf != null);
	const rec = (i) => ({ v: (r) => (r.sp ? LP_pct(r.sp[i], r.sp[i + 1]) : null), fmt: (v, r) => LP_rec2(r.sp[i], r.sp[i + 1]) });
	return [{ k: "team", t: "Team", dir: 1, sv: (r) => r.n, html: (r) => `<span class="team"><span class="tb-rk">${r.n}</span>${badge(r.t, 22)}<span>${esc(r.t.ab)}</span></span>` }, { k: "w", t: "W", v: (r) => r.w }, { k: "l", t: "L", v: (r) => r.l }, { k: "pct", t: "Pct", v: (r) => LP_pct(r.w, r.l), fmt: LP_pctTxt }, { k: "gb", t: "GB", v: (r) => r.gb, fmt: (v) => (v ? f1(v) : "–"), tip: "Games behind the leader" },
		...(has ? [Object.assign({ k: "home", t: "Home", tip: "Record at home" }, rec(0)), Object.assign({ k: "road", t: "Road", tip: "Record away" }, rec(2)), Object.assign({ k: "conf", t: "Conf", tip: "Record against its own conference" }, rec(4)), ...(div ? [Object.assign({ k: "div", t: "Div", tip: "Record against its own division" }, rec(6))] : [])] : []),
		...(hasPts ? [{ k: "pf", t: "Pts", v: (r) => (r.w + r.l ? r.pf / (r.w + r.l) : null), dp: 1, tip: "Points scored a game" }, { k: "pa", t: "Opp", v: (r) => (r.w + r.l ? r.pa / (r.w + r.l) : null), dp: 1, tip: "Points allowed a game" }, { k: "diff", t: "Diff", v: (r) => (r.w + r.l ? (r.pf - r.pa) / (r.w + r.l) : null), fmt: (v) => (v >= 0 ? "+" : "") + f1(v), tip: "Average margin" }] : []),
		...(hasSeq ? [{ k: "l10", t: "L10", v: (r) => { const q = (r.seq || []).slice(-10); return q.length ? q.reduce((a, b) => a + b, 0) / q.length : null; }, fmt: (v, r) => { const q = r.seq.slice(-10), w = q.reduce((a, b) => a + b, 0); return `${w}–${q.length - w}`; }, tip: "Last ten games" },
			{ k: "strk", t: "Strk", v: (r) => { const q = r.seq || []; if (!q.length) return null; let n = 0; for (let i = q.length - 1; i >= 0 && q[i] === q[q.length - 1]; i--) n++; return q[q.length - 1] ? n : -n; }, fmt: (v) => (v > 0 ? "W" + v : "L" + -v), tip: "Wins or losses in a row" }] : [])];
}
function LP_standTable(S, D, P) {
	const g = P.g === "div" && D.divs ? "div" : P.g === "all" ? "all" : "conf", byRank = (a, b) => a.rank - b.rank;
	const sortT = (a, b) => LP_pct(b.w, b.l) - LP_pct(a.w, a.l) || ((b.pf || 0) - (b.pa || 0)) - ((a.pf || 0) - (a.pa || 0));
	const groups = g === "all" ? [["", D.rows.slice().sort(sortT)]] : g === "div" ? D.divs.map((nm, i) => [nm + " division", D.rows.filter((r) => r.dv === i).sort(byRank)]) : [0, 1].map((cid) => [cid ? "Western conference" : "Eastern conference", D.rows.filter((r) => r.cid === cid).sort(byRank)]);
	const cols = LP_standCols(D, g === "div"), utid = LP_user(S, D.rec);
	// The playoff and play-in lines, by that season's rules: this season's settings; for an earlier season, the teams that
	// made its playoffs and whether it had a play-in.
	const cutOf = (st) => (D.live ? poCut(st.length) : D.pin ? { top: 6, pi: 10 } : { top: st.filter((r) => r.po).length, pi: 0 });
	const tables = groups.map(([title, st], gi) => {
		if (!st.length) return ""; const lead = st[0], cut = g === "conf" ? cutOf(st) : null, id = "stand-" + g + "-" + gi, rows = st.map((r, i) => Object.assign({}, r, { n: i + 1, gb: ((lead.w - r.w) + (r.l - lead.l)) / 2 }));
		const cfg = { id, cols, rows, sort: "team", dir: 1, pager: false, find: false, tap: (r) => ({ a: "viewteam", tid: r.tid, s: S }), tint: (r) => (r.tid === utid ? "me" : ""),
			rowCls: (r) => { const s = tblState(id); return cut && cut.top && s && s.k === "team" && s.dir === 1 && r.n < st.length ? (r.n === cut.top ? "cut" : r.n === cut.pi ? "picut" : "") : ""; } };
		return `<section>${title ? `<h2 class="d">${title}</h2>` : ""}${tbl(cfg)}</section>`;
	}).join("");
	const c = cutOf(D.rows.filter((r) => r.cid === 0)), was = !D.live, has = D.rows.some((r) => r.sp), hasSeq = D.rows.some((r) => r.seq && r.seq.length);
	const line = !c.top ? "" : c.pi ? `The top ${c.top} in each conference ${was ? "went" : "go"} to the playoffs. <span class="ph-k2"></span> 7th to 10th ${was ? "played" : "play"} in for the last two places.` : `The top ${c.top} in each conference ${was ? "went" : "go"} to the playoffs.`;
	const kept = was && S < LP_on() ? LP_kept() : "";
	return `${tables}${line ? `<p class="note ph-key"><span class="ph-k1"></span> ${line}${g === "conf" ? "" : " The lines show in the view by conference."}</p>` : ""}<p class="note">GB is games behind the leader. ${has ? `Home and Road are the records at home and away, Conf ${g === "div" ? "and Div the records against the team's own conference and division" : "the record against the team's own conference"}. ` : was ? "Records at home, away and in the conference were not kept for this season. " : ""}${D.rows.every((r) => r.pf != null) ? "Pts and Opp are points scored and allowed a game, Diff the gap between them." : ""}${hasSeq ? " L10 is the last ten games, Strk the wins or losses in a row." : ""} Tap a column to sort by it; tap Team to put the standings back in order.${kept ? " " + esc(kept) : ""}</p>`;
}
addPage({ id: "league/standings", nav: "standings", name: "Standings", ord: 0, hint: "Every team's record in any season, and who made the playoffs", words: "table ranking east west conference division seeds past",
	pickers: () => { const D = LP_stand(LP_sOf("league/standings")); return [LP_sPick(), { pick: "group", opts: [["conf", "By conference"], ...(D.divs ? [["div", "By division"]] : []), ["all", "Whole league"]], def: "conf" }]; },
	also: (P) => [["league/playoffs", "Playoffs", { s: P.s }], ["league/scores", "Scores", { s: P.s }], ["league/power", "Power rankings", { s: P.s }], ["league/seasons", "The season", { s: P.s }], ["stats/players", "Player stats", { s: P.s }], ["stats/teams", "Team stats", { s: P.s }]],
	draw: (P) => {
		const S = +P.s, D = LP_stand(S);
		if (D.wait) return LP_wait(); if (D.none) return LP_say(`Nothing is kept for ${esc(seasonName(S))}.`);
		const none = D.live && !G.teams.some((t) => t.w + t.l) ? LP_say(G.phase === "regular" ? "No games have been played yet this season. The table fills in with the first game." : "No games have been played this season.") : "";
		return none + LP_standTable(S, D, P) + slot("standings-bottom") + slot("league-bottom", "standings");
	} });

/* ---------- League > Seasons: every season, and one page per season ----------
   s = "all" (the default): one row a season, newest first. s = a season: that season's page, in cards that open.
   Rows come from G.history (in the save, complete since the league began, names only) and every season's record
   (ARCH.all("ar-s"), read once a visit) for the champion, runner-up and MVP as ids. */
const LP_AWS = [[1, "MVP", "mvp"], [2, "Finals MVP", "fmvp"], [3, "Defensive Player of the Year", "dpoy"], [4, "Rookie of the Year", "roy"], [5, "Sixth Man", "six"], [6, "Most Improved", "mip"], [7, "All-League first team", "all"], [8, "All-League second team", "all2"], [9, "All-League third team", "all3"], [10, "All-Defensive", "alld"], [11, "All-Rookie", "allr"]];
const LP_LD = [[2, "Points"], [3, "Rebounds"], [4, "Assists"], [5, "Steals"], [6, "Blocks"], [7, "Threes"]];
// Every season's record, by season: a Map, undefined while it is read, null without an archive.
function LP_recs() { const A = LP_A(); if (!A) return null; const all = LP_try("every season", () => A.all("ar-s")); if (!all) return all; return LP_memo(all, "by", () => { const m = new Map(); for (const x of all) if (x && x.s) m.set(x.s, x); return m; }); }
// The awards of a season: [[code, label, [{ id, tid, n }]]], from its record (ids) or, for a season without one, G.history (names).
function LP_awards(S, rec, H) {
	const by = new Map(); for (const a of (rec && rec.aw) || []) { const c = typeof a[0] === "number" ? a[0] : LP_A() && LP_A().AW.indexOf(a[0]); if (!(c > 0)) continue; if (!by.has(c)) by.set(c, []); by.get(c).push({ id: a[1], tid: a[2] }); }
	return LP_AWS.map(([c, l, f]) => { let ws = by.get(c); if (!ws && H && H[f]) ws = (Array.isArray(H[f]) ? H[f] : [H[f]]).map((n) => ({ n, tid: null })); return [c, l, ws || []]; }).filter((x) => x[2].length);
}
const LP_who1 = (w, S, utid) => `${w.id ? LP_pl(w.id) : pname(w.n)}${w.tid >= 0 && w.tid != null ? ` <span class="mute">${LP_tl(w.tid, S)}</span>` : ""}${w.tid != null && w.tid === utid ? ' <span class="tag ok">yours</span>' : ""}`;
// The champion and the Finals of a season: { tid, t, lose, lt, ww, lw, fm: { id, tid } | { n } } or null.
function LP_champ(S, rec, H) {
	let tid = rec && rec.champ >= 0 ? rec.champ : null, lose = null, ww = 0, lw = 0;
	if (rec && rec.finals) [tid, lose, ww, lw] = [rec.finals[0], rec.finals[1], rec.finals[2], rec.finals[3]];
	if (tid == null && H) tid = LP_tidOf(S, H.champ);
	if (lose == null) { const f = LP_poHist().find((r) => r[0] === S && r[1] === 4); if (f) { if (tid == null) tid = f[2]; lose = f[3]; ww = f[4]; lw = f[5]; } }
	if (tid == null) return null;
	const fa = rec && (rec.aw || []).find((a) => a[0] === 2), fm = fa ? { id: fa[1], tid: fa[2] } : H && H.fmvp ? { n: H.fmvp } : null;
	return { tid, t: LP_team(S, tid, rec), lose, lt: lose != null ? LP_team(S, lose, rec) : null, ww, lw, fm, ab: H ? H.champ : "" };
}
// One row of the list.
function LP_sRow(S, rec, H) {
	const live = LP_live(S), c = live ? null : LP_champ(S, rec, H), mv = rec && (rec.aw || []).find((a) => a[0] === 1);
	const u = live ? team(G.userTid) : null;
	return { s: S, live, c, mvp: mv ? { id: mv[1], tid: mv[2] } : H && H.mvp ? { n: H.mvp } : null, you: live ? { ab: u.ab, rec: LP_rec2(u.w, u.l), res: "Under way" } : H ? { ab: H.uab || "", rec: H.rec || "", res: H.res || "", tid: H.ut != null ? H.ut : rec && rec.user ? rec.user[0] : null } : rec && rec.user ? { ab: LP_ab(S, rec.user[0]), rec: LP_rec2(rec.user[1], rec.user[2]), res: rec.res || "", tid: rec.user[0] } : null };
}
function LP_seasonList() {
	const by = LP_recs(), ss = new Set((G.history || []).map((h) => h.s)); for (const s of (by && by.keys()) || []) ss.add(s);
	if (LP_live(G.season) && (G.phase !== "regular" || G.teams.some((t) => t.w + t.l))) ss.add(G.season);
	const rows = [...ss].sort((a, b) => b - a).map((S) => LP_sRow(S, (by && by.get(S)) || (LP_live(S) ? LP_rec(S) : null), LP_hist(S)));
	const nm = (p) => (p ? (p.id ? LP_name(p.id) : p.n) || null : null);
	const cols = [{ k: "s", t: "Season", dir: -1, sv: (r) => r.s, html: (r) => `${seasonName(r.s)}${r.live ? ' <span class="sub">under way</span>' : ""}` },
		{ k: "ch", t: "Champion", text: true, sv: (r) => (r.c ? r.c.t.ab : null), html: (r) => (r.live ? '<span class="mute">–</span>' : r.c ? LP_tl(r.c.tid, r.s, r.c.t.ab) : esc((LP_hist(r.s) || {}).champ || "–")), tip: "The team that won the title" },
		{ k: "ru", t: "Runner-up", text: true, sv: (r) => (r.c && r.c.lt ? r.c.lt.ab : null), html: (r) => (r.c && r.c.lt ? LP_tl(r.c.lose, r.s, r.c.lt.ab) : "–"), tip: "The team it beat in the Finals" },
		{ k: "fi", t: "Finals", sort: false, html: (r) => (r.c && r.c.lt ? `${r.c.ww}–${r.c.lw}` : "–"), tip: "The Finals in games" },
		{ k: "mvp", t: "MVP", text: true, cls: "sp-l", sv: (r) => nm(r.mvp), html: (r) => (r.mvp ? `<span class="nm">${r.mvp.id ? LP_pl(r.mvp.id) : pname(r.mvp.n)}</span>` : "–") },
		{ k: "you", t: "You", text: true, cls: "sp-l", sv: (r) => (r.you && r.you.ab ? r.you.ab : null), html: (r) => (r.you ? `<b>${esc(r.you.ab)}</b> ${esc(r.you.rec)}<span class="sub">${esc(r.you.res)}</span>` : "–"), tip: "Your team, its record and how its season ended" }];
	const champs = new Map(); for (const r of rows) if (r.c) champs.set(r.c.tid, (champs.get(r.c.tid) || 0) + 1);
	const most = [...champs].sort((a, b) => b[1] - a[1])[0];
	const head = rows.length ? `<p class="note">${rows.filter((r) => !r.live).length} season${rows.filter((r) => !r.live).length === 1 ? "" : "s"} played in this league${most && most[1] > 1 ? `; the most titles: ${esc(LP_full(LP_team(G.season, most[0])))}, ${most[1]}` : ""}. Tap a season for its page.</p>` : "";
	return `<section>${head}${tbl({ id: "lp-seasons", cols, rows, sort: "s", dir: -1, find: (r) => [seasonName(r.s), r.c ? r.c.t.ab + " " + LP_full(r.c.t) : "", r.c && r.c.lt ? r.c.lt.ab : "", nm(r.mvp)].join(" "), findWord: "Find a season, team or player", tap: (r) => ({ a: "pg", p: "league/seasons", q: "s=" + r.s, push: 1 }), tint: (r) => (r.c && r.you && r.c.tid === r.you.tid ? "me" : ""), empty: "Finish a season and it shows up here." })}${by === undefined ? '<p class="note">Loading the names of every season…</p>' : ""}</section>`;
}
// The cards of one season: [{ k, title, sum, body }]. pop: drawn open (the season pop-up).
function LP_seasonCards(S, rec, H) {
	const out = [], live = LP_live(S), utid = LP_user(S, rec), A = LP_A();
	// Standings: the top five of each conference.
	const st = LP_stand(S);
	if (!st.wait && !st.none && st.rows.some((r) => r.w + r.l)) {
		const top = (cid) => st.rows.filter((r) => r.cid === cid).sort((a, b) => a.rank - b.rank);
		const best = [0, 1].map((cid) => top(cid)[0]).filter(Boolean);
		out.push({ k: "st", title: live ? "Standings so far" : "Standings", sum: best.map((r) => `${r.t.ab} ${LP_rec2(r.w, r.l)}`).join(" · "), body: () => `${[0, 1].map((cid) => `<h3 class="lp-h3">${cid ? "West" : "East"}</h3><div class="list">${top(cid).slice(0, 5).map((r) => `<div class="${r.tid === utid ? "me" : ""}"><span>${r.rank}. ${LP_tl(r.tid, S, r.t.ab)} <span class="mute">${esc(LP_full(r.t))}</span></span><span class="lp-r">${LP_rec2(r.w, r.l)}${!live && r.reached != null ? `<span class="sub">${esc(LP_RES[r.reached] || "")}</span>` : ""}</span></div>`).join("")}</div>`).join("")}<p class="lp-more">${pglink("league/standings", `Full standings of ${seasonName(S)}`, { s: S })}</p>` });
	}
	// Awards.
	const aw = live ? [] : LP_awards(S, rec, H);
	if (aw.length) { const m = aw[0]; out.push({ k: "aw", title: "Awards", sum: m[0] === 1 && m[2][0] ? `MVP: ${m[2][0].id ? LP_name(m[2][0].id) : m[2][0].n}${m[2][0].tid >= 0 && m[2][0].tid != null ? ` (${LP_ab(S, m[2][0].tid)})` : ""}` : "", body: () => `<div class="list lp-aw">${aw.map(([c, l, ws]) => `<div><span class="mute">${esc(l)}</span><span class="lp-r">${ws.map((w) => `<span class="lk-w">${LP_who1(w, S, utid)}</span>`).join(", ")}${c === 1 && H && H.line ? `<span class="sub">${esc(H.line)}</span>` : ""}</span></div>`).join("")}</div><p class="lp-more">${pglink("league/awardlist", "Award history", { v: "award" })}</p>` }); }
	// The All-Star Game.
	const as = rec && rec.aw ? rec.aw.filter((a) => a[0] >= 12 && a[0] <= 15) : [], has = H && H.as;
	if (!live && (as.length || has)) {
		const sc = (rec && rec.as) || (has && H.as.sc), mv = as.find((a) => a[0] === 13), cid = (tid) => { const r = rec && rec.T && rec.T.find((x) => x[0] === tid); return r ? r[4] : team(tid) ? team(tid).cid : 0; };
		const side = (c) => (as.length ? as.filter((a) => a[0] === 12 && cid(a[2]) === c).map((a) => `<span class="lk-w">${LP_pl(a[1])}</span>`).join(", ") : pnames(c ? H.as.west : H.as.east));
		const con = as.length ? as.filter((a) => a[0] === 14 || a[0] === 15).map((a) => `${a[0] === 14 ? "Three-point contest" : "Dunk contest"}: ${LP_pl(a[1])}`) : [has && H.as.three ? "Three-point contest: " + pname(H.as.three) : "", has && H.as.dunk ? "Dunk contest: " + pname(H.as.dunk) : ""].filter(Boolean);
		out.push({ k: "as", title: "All-Star Game", sum: [sc ? `East ${sc[0]}, West ${sc[1]}` : "", mv ? "MVP " + LP_name(mv[1]) : has && H.as.mvp ? "MVP " + H.as.mvp : ""].filter(Boolean).join(" · "), body: () => `${sc ? `<p>East ${sc[0]}, West ${sc[1]}. MVP: ${mv ? LP_pl(mv[1]) : has ? pname(H.as.mvp) : "–"}.</p>` : ""}<p><b>East:</b> ${side(0)}</p><p><b>West:</b> ${side(1)}</p>${con.length ? `<p class="note">${con.join(" · ")}</p>` : ""}` });
	}
	// Leaders.
	const ld = rec && rec.ld ? rec.ld : null;
	if (ld && ld.some((r) => r[0] === 2)) {
		const top = (c) => ld.filter((r) => r[0] === c).slice(0, 3), p1 = top(2)[0];
		out.push({ k: "ld", title: live ? "Leaders so far" : "Leaders", sum: p1 ? `Points: ${LP_name(p1[1])} ${f1(p1[4] / p1[3])} a game` : "", body: () => `<div class="list lp-ld">${LP_LD.map(([c, l]) => `<div><span class="mute">${l}</span><span class="lp-r">${top(c).map((r) => `<span class="lk-w">${LP_pl(r[1])} <span class="mute">${LP_tl(r[2], S)}</span> <b>${f1(r[4] / r[3])}</b></span>`).join("<br>")}</span></div>`).join("")}</div><p class="note">A game, among players in 60% of the games.</p><p class="lp-more">${pglink("stats/leaders", `Leaders of ${seasonName(S)}`, { s: S })}</p>` });
	}
	// Your season.
	if (!live && (H || (rec && rec.user))) {
		const u = rec && rec.user, ur = rec && rec.T ? rec.T.find((x) => x[0] === utid) : null, recTxt = H ? H.rec : u ? LP_rec2(u[1], u[2]) : "", res = (rec && rec.res) || (H && H.res) || "";
		const own = rec && rec.own, ol = own && typeof HI_ownerLine === "function" ? LP_try("owner line", () => HI_ownerLine({ total: own[0] }, ""), "") : "", fin = rec && rec.fin;
		out.push({ k: "you", title: "Your season", sum: `${LP_ab(S, utid)} ${recTxt}${res ? " · " + res : ""}`, body: () => `<div class="list"><div><span class="mute">Team</span><b class="lp-r">${LP_tl(utid, S)} ${esc(LP_full(LP_team(S, utid, rec)))}</b></div><div><span class="mute">Record</span><b class="lp-r">${esc(recTxt)}${ur && ur[12] > 0 ? `, ${ORD(ur[12])} in the ${ur[4] ? "West" : "East"}` : ""}</b></div><div><span class="mute">How far you went</span><b class="lp-r">${esc(res || "–")}</b></div>${fin ? `<div><span class="mute">Money</span><span class="lp-r">${money(fin[0])} in, ${money(fin[1])} out${fin[2] > 0 ? `, ${money(fin[2])} in luxury tax` : ""}<span class="sub">Cash at the end: ${money(fin[3])}</span></span></div>` : ""}</div>${ol ? `<p><b>${esc(ol)}</b></p>` : ""}${own && own[1] ? '<p class="bad"><b>The owner fired you after this season.</b></p>' : ""}${H && H.foy ? `<p class="note">Front office of the year: ${LP_tl(H.foy.tid, S, H.foy.ab)}.</p>` : ""}${H ? `<button class="btn alt" data-a="hirev" data-s="${S}">Season in review</button>` : ""}` });
	}
	// Retired, and the Hall of Fame class.
	if (!live) {
		const ret = rec && Array.isArray(rec.ret) ? rec.ret : null, old = (G.hof || []).filter((h) => h.y === S);
		if (ret && ret.length) {
			const es = ret.map((id) => LP_who(id)), wait = es.some((e) => e === undefined), ok = es.filter(Boolean), hof = ok.filter((e) => e.hof === S);
			out.push({ k: "rt", title: "Retired and Hall of Fame", sum: wait ? `${ret.length} retired` : `${ret.length} retired${hof.length ? ` · ${hof.length} into the Hall of Fame` : ""}`, body: () => (wait ? '<p class="note">Loading…</p>' : `<div class="list">${ok.slice().sort((a, b) => (b.hof === S) - (a.hof === S) || ((b.c || [])[1] || 0) - ((a.c || [])[1] || 0)).map((e) => `<div><span><b>${LP_pl(e.id, e.n)}</b>${e.hof === S ? ' <span class="tag ok">Hall of Fame</span>' : ""}<span class="sub">age ${S - e.born}${e.ab ? " · last with " + esc(e.ab) : ""} · ${((e.c || [])[1] || 0).toLocaleString()} career points${e.mvp ? ` · ${e.mvp}× MVP` : ""}</span></span></div>`).join("")}</div><p class="note">Career points count real seasons before this league. ${pglink("players/hof", "The Hall of Fame")}</p>`) });
		} else if (old.length) out.push({ k: "rt", title: "Hall of Fame class", sum: `${old.length} into the Hall of Fame`, body: () => `<div class="list">${old.map((h) => `<div><span><b>${h.id != null ? LP_pl(h.id, h.n) : pname(h.n)}</b><span class="sub">${(h.pts || 0).toLocaleString()} career points${h.mvp ? ` · ${h.mvp}× MVP` : ""}</span></span></div>`).join("")}</div><p class="note">Who else retired was not kept for this season.</p>` });
	}
	// The draft that followed.
	const dr = !live && A ? LP_try("draft " + S, () => A.draft(S)) : null, od = !dr ? (G.drafts || []).find((x) => x.s === S) : null;
	if ((dr && dr.picks && dr.picks.length) || (od && od.p && od.p.length)) {
		const picks = dr && dr.picks && dr.picks.length ? dr.picks.map((k) => ({ n: k[0], tid: k[1], from: k[2], id: k[3], name: k[7], age: k[6] })) : od.p.map((k) => ({ n: k[0], tid: LP_tidOf(S, k[1]), ab: k[1], name: k[2] }));
		const p1 = picks[0];
		out.push({ k: "dr", title: `The ${S} draft`, sum: p1 ? `No. 1: ${p1.name} (${p1.ab || LP_ab(S, p1.tid)})` : "", body: () => `<div class="list">${picks.slice(0, 10).map((k) => `<div class="${k.tid === utid ? "me" : ""}"><span>${k.n}. <b>${k.id ? LP_pl(k.id, k.name) : pname(k.name)}</b><span class="sub">${k.age > 0 ? "age " + k.age + " · " : ""}${k.from != null && k.from !== k.tid ? `${esc(LP_ab(S, k.from))}'s pick` : ""}</span></span><span>${LP_tl(k.tid, S, k.ab)}</span></div>`).join("")}</div><p class="lp-more">${pglink("league/drafts", `Every pick of the ${S} draft`, { s: S })}</p>` });
	}
	// Records set and big games.
	if (rec && (rec.hi || []).length) {
		const nb = A ? LP_try("notable " + S, () => A.notable(S)) : null;
		out.push({ k: "rc", title: "Records and big games", sum: Array.isArray(nb) ? `${nb.length} big game${nb.length === 1 ? "" : "s"}` : "", body: () => LP_recordsBody(S, rec, nb) });
	}
	// The stories and the rest that hang on a season (Season in review, Yearbook, preseason preview, the draft looked
	// back on, What really happened): slot history-season, as on the pop-up before.
	if (H && !live) out.push({ k: "sy", title: "Stories and more", sum: "Yearbook, real life, season in review", body: () => slot("history-season", S, H) });
	return out;
}
// The league records a season set (single games that beat every earlier season kept, and season marks of G.rec that
// still stand), its best single games, and its big games.
const LP_HIN = [[1, "Points"], [2, "Rebounds"], [3, "Assists"], [4, "Steals"], [5, "Blocks"], [6, "Threes"]];
function LP_recordsBody(S, rec, nb) {
	const A = LP_A(), all = A ? LP_try("every season", () => A.all("ar-s")) : null, best = (x, i) => (x && x.hi ? x.hi.filter((r) => r[0] === i)[0] || null : null);
	const lines = [];
	if (all === undefined) lines.push('<p class="note">Loading…</p>');
	else if (all) {
		const recs = all.filter((x) => x && x.hi && x.hi.length), live = LP_live(G.season) ? LP_rec(G.season) : null; if (live && live.hi) recs.push(live);
		for (const [i, l] of LP_HIN) {
			const b = best(rec, i); if (!b) continue; const before = recs.filter((x) => x.s < S).map((x) => (best(x, i) || [0, 0])[1]); if (!before.length) continue;
			if (b[1] > Math.max(...before)) { const stands = recs.every((x) => (best(x, i) || [0, 0])[1] <= b[1]); lines.push(`<div><span class="mute">${l} in a game</span><span class="lp-r"><b>${b[1]}</b>, ${LP_pl(b[2])} <span class="mute">${LP_tl(b[3], S)}</span><span class="sub">${stands ? "Still the league record" : "A league record then, broken since"}</span></span></div>`); }
		}
	}
	for (const [k, l] of [[0, "Points a game in a season"], [1, "Rebounds a game in a season"], [2, "Assists a game in a season"]]) { const m = G.rec && G.rec.s && G.rec.s[k]; if (m && m[3] === S) lines.push(`<div><span class="mute">${l}</span><span class="lp-r"><b>${esc(f1(m[0]))}</b>, ${pname(m[1])} <span class="mute">${esc(m[2] || "")}</span><span class="sub">Still the league record</span></span></div>`); }
	const recLines = lines.filter((x) => x.startsWith("<div>"));
	const bests = LP_HIN.map(([i, l]) => [l, best(rec, i)]).filter((x) => x[1]);
	return `${all === undefined ? lines[0] : recLines.length ? `<h3 class="lp-h3">League records set</h3><div class="list">${recLines.join("")}</div>` : '<p class="note">No league record for a single game was set this season.</p>'}
	<h3 class="lp-h3">Best single games</h3><div class="list">${bests.map(([l, b]) => `<div><span class="mute">${l}</span><span class="lp-r"><b>${b[1]}</b>, ${LP_pl(b[2])} <span class="mute">${LP_tl(b[3], S)}</span></span></div>`).join("")}</div>
	<p class="note">${Array.isArray(nb) ? `${nb.length} big game${nb.length === 1 ? "" : "s"} this season: 50 points, a triple-double, 20 rebounds or assists, 8 steals or blocks, or 10 threes. ` : ""}${pglink("stats/games", "Every big game of " + seasonName(S), { s: S })} · ${pglink("stats/records", "The league's records")}</p>`;
}
// The top of a season's page: the champion, or the season under way.
function LP_seasonTop(S, rec, H) {
	if (LP_live(S)) {
		const lead = [0, 1].map((cid) => standings(cid)[0]).filter((t) => t && t.w + t.l), what = G.phase === "regular" ? (G.teams.some((t) => t.w + t.l) ? `Day ${Math.min(G.day + 1, G.sched.length)} of ${G.sched.length} of the regular season.` : "The season has not started: no games have been played yet.") : G.phase === "playoffs" ? `The playoffs: ${esc((G.po && G.po.pin ? "the play-in" : LP_ROUND[G.po.round] || "").toLowerCase())}.` : "";
		return `<section class="lp-champ"><span class="lp-kick">Under way</span><p>${what}</p>${lead.length ? `<p>${lead.map((t) => `Leading the ${t.cid ? "West" : "East"}: ${LP_tl(t.tid, S)} ${LP_rec2(t.w, t.l)}`).join(". ")}.</p>` : ""}<p class="lp-more">${pglink("league/standings", "Standings", { s: S })} · ${pglink(G.phase === "playoffs" ? "league/playoffs" : "league/scores", G.phase === "playoffs" ? "The bracket" : "Scores", { s: S })}</p></section>`;
	}
	const c = LP_champ(S, rec, H);
	if (!c) return `<section class="lp-champ"><p class="mute">${H ? `The champion of ${esc(seasonName(S))} was ${esc(H.champ || "not kept")}.` : `Nothing is kept for ${esc(seasonName(S))}.`}</p></section>`;
	return `<section class="lp-champ"><div class="lp-ch-top">${badge(c.t, 52)}<div><span class="lp-kick">Champions</span><b class="d">${esc(LP_full(c.t))}</b></div></div>${c.lt ? `<p>They beat the ${LP_tl(c.lose, S, c.lt.ab)} ${esc(LP_full(c.lt))} ${c.ww}–${c.lw} in the Finals.</p>` : ""}${c.fm ? `<p>Finals MVP: <b>${c.fm.id ? LP_pl(c.fm.id) : pname(c.fm.n)}</b>${c.fm.tid >= 0 ? ` <span class="mute">${LP_tl(c.fm.tid, S)}</span>` : ""}</p>` : ""}<p class="lp-more">${pglink("league/playoffs", `The ${seasonName(S)} playoffs`, { s: S })}</p></section>`;
}
// A season's page (pop: the season pop-up, every card open).
function LP_seasonBody(S, pop) {
	const rec = LP_rec(S), H = LP_hist(S);
	if (rec === undefined && !H) return LP_wait();
	const cards = LP_seasonCards(S, rec || null, H);
	return `${LP_seasonTop(S, rec || null, H)}${cards.length ? (pop ? cards.map((c) => LP_card(c.k, c.title, c.sum, c.body, true)).join("") : `<section class="lp-cards">${cards.map((c) => LP_card(c.k, c.title, c.sum, c.body, false)).join("")}</section>`) : ""}${rec === undefined ? '<p class="note">Loading…</p>' : ""}${S < LP_on() && LP_kept() ? `<p class="note">${esc(LP_kept())}</p>` : ""}`;
}
const LP_SEASON_ALSO = (S) => [["league/standings", "Standings", { s: S }], ["league/playoffs", "Playoffs", { s: S }], ["league/scores", "Scores", { s: S }], ["stats/players", "Player stats", { s: S }], ["stats/teams", "Team stats", { s: S }], ["stats/leaders", "Leaders", { s: S }], ["league/drafts", "Draft", { s: S }], ["league/moves", "Transactions", { s: S }], ["league/news", "News", { s: S }]];
addPage({ id: "league/seasons", nav: "seasons", name: "Seasons", ord: 60, hint: "Every season of this league: champions, awards, your results, and a page for each", words: "past seasons champions winners history archive year by year finals mvp",
	pickers: () => [LP_sPick([["all", "Every season"]], "all")],
	also: (P) => (P.s === "all" ? [["league/awardlist", "Award history"], ["league/drafts", "Draft history"], ["players/hof", "Hall of Fame"], ["stats/records", "Records"], ["league/history", "History"]] : LP_SEASON_ALSO(+P.s)),
	draw: (P) => (P.s === "all" ? LP_seasonList() : LP_seasonBody(+P.s, false)) });
// The season pop-up of before ({ k: "season", s }: old addresses, a story that opens it once written) draws the same
// season, every card open. A tap on a season anywhere (data-a="hist") now goes to its page, with its stories open.
SHEETS.season = (s) => { const S = +s.s; if (!Number.isInteger(S) || (!LP_hist(S) && !PG_seasons().includes(S))) return ""; return `<h2 class="d">${esc(seasonName(S))}</h2>${LP_seasonBody(S, true)}<p class="lp-more">${LP_seasonLink(S, "Open this season as a page")}</p>`; };
ACTS.hist = (d) => { const S = +d.s; if (!Number.isInteger(S)) return false; LP.open.sy = true; if (go("league/seasons", { s: S }, { quiet: true })) UI.navTo = { sec: '[data-lpc="sy"]', until: Date.now() + 1500 }; };

/* ---------- League > Playoffs, any season ----------
   The bracket by round from the season's record (ARCH.season(S).po: every series in order, the season under way live),
   each series' games from its results (ARCH.gameRows), seeds from the conference places, the Finals MVP, the play-in
   games. A season rebuilt from an older save without a bracket: its series from G.poHist (results only). */
// { list: [{ r, a, b, wa, wb, need, games: [{ dk, i, h, a, hs, as, ot }] }], pin: [games of the play-in], rec, old } or { wait } / { none }.
function LP_series(S) {
	const rec = LP_rec(S); if (rec === undefined) return { wait: true };
	const g = LP_games(S);
	return LP_memo(rec || LP, "ser" + S + "|" + (g ? g.length : -1) + "|" + LP_poHist().length, () => {
		let list = rec && Array.isArray(rec.po) && rec.po.length ? rec.po.map((x) => ({ r: x[0], a: x[1], b: x[2], wa: x[3], wb: x[4], need: x[5] })) : null, old = false;
		if (!list) { const L = LP_poHist().filter((x) => x[0] === S); if (L.length) { list = L.map((x) => ({ r: x[1], a: x[2], b: x[3], wa: x[4], wb: x[5], need: x[4] })); old = true; } }
		const pg = (g || []).filter((x) => x.dk >= 1000);
		for (const s of list || []) s.games = pg.filter((x) => (x.h === s.a && x.a === s.b) || (x.h === s.b && x.a === s.a)).sort((p, q) => p.dk - q.dk);
		return { list: list || [], pin: (g || []).filter((x) => x.dk === 999), rec: rec || null, old, gw: g === undefined };
	});
}
// Every series of a season with its games (other files may call it): LP_series(2031).list.
const LP_seed = (S, tid, rec) => { const r = rec && rec.T ? rec.T.find((x) => x[0] === tid) : null; return r && r[12] > 0 ? r[12] : ""; };
// A team's badge (its colours then) and short name as one link to that team in that season.
const LP_tchip = (S, tid, rec) => { const t = LP_team(S, tid, rec); return t ? `<button class="lk team lp-tm" data-a="viewteam" data-tid="${tid}" data-s="${S}">${badge(t, 20)}<span>${esc(t.ab)}</span></button>` : ""; };
function LP_gameLine(S, x, rec, nbSet, us) {
	const box = LP_hasBox(S, x, rec, nbSet), ah = LP_ab(S, x.h), aa = LP_ab(S, x.a), hw = x.hs > x.as;
	const score = `${hw ? "" : "<b>"}${esc(aa)} ${x.as}${hw ? "" : "</b>"}, ${hw ? "<b>" : ""}${esc(ah)} ${x.hs}${hw ? "</b>" : ""}${x.ot ? ` <span class="tag q">${x.ot > 1 ? x.ot + "OT" : "OT"}</span>` : ""}`;
	return `<div ${box ? LP_boxAttr(S, x.dk, x.i) + ' style="cursor:pointer"' : ""}><span>${us ? `<b>${esc(us)}</b> · ` : ""}${score}<span class="sub">${esc(LP_day(x.dk))} · at ${esc(ah)}</span></span><span class="mute">${box ? "Box score ›" : ""}</span></div>`;
}
function LP_poBody(S) {
	const live = LP_live(S);
	if (live && G.phase === "playoffs" && G.po && G.po.pin) return pinTab() + slot("league-bottom", "playoffs");
	if (live && (G.phase !== "playoffs" || !G.po)) {
		const last = PG_seasons().filter((s) => s < S).pop();
		return `<section><p class="mute">The top ${opt("pot")} teams in each conference qualify once the regular season ends.${opt("pot") === 8 && opt("playin") !== "off" ? (opt("playin") === "on" ? " Seeds seven to ten play in first." : " From 2020-21 on, seeds seven to ten play in first.") : ""} You can change the format in Office › Settings, under League settings.</p>${last ? `<p class="lp-more">${pglink("league/playoffs", `The ${seasonName(last)} playoffs`, { s: last })}</p>` : ""}</section>`;
	}
	const D = LP_series(S); if (D.wait) return LP_wait();
	if (!D.list.length && !D.pin.length) return LP_say(`No playoffs are kept for ${esc(seasonName(S))}.`);
	const rec = D.rec, utid = LP_user(S, rec), nbSet = LP_nbSet(S), rounds = [...new Set(D.list.map((x) => x.r))].sort((a, b) => b - a);
	const fm = rec && (rec.aw || []).find((a) => a[0] === 2), H = LP_hist(S);
	const row = (x) => {
		const k = `${S}:${x.r}:${x.a}:${x.b}`, open = !!LP.ser[k], done = x.wa === x.need || x.wb === x.need, aw = x.wa > x.wb, bw = x.wb > x.wa;
		const side = (tid, w) => `<span class="lp-side${w && done ? " lp-won" : ""}"><span class="lp-sd">${LP_seed(S, tid, rec)}</span>${LP_tchip(S, tid, rec)}</span>`;
		const games = open ? (x.games.length ? `<div class="list lp-games">${x.games.map((y, n) => LP_gameLine(S, y, rec, nbSet, "Game " + (n + 1))).join("")}</div>` : `<p class="note">${D.gw ? "Loading…" : "The games of this series were not kept."}</p>`) : "";
		return `<div class="lp-ser${x.a === utid || x.b === utid ? " me" : ""}"><div class="lp-sr"><span class="lp-st">${side(x.a, aw)} <b class="lp-sc">${x.wa}–${x.wb}</b> ${side(x.b, bw)}</span><button class="lk lp-gb" data-a="lpser" data-k="${k}" aria-expanded="${open}">${open ? "Hide games" : `Games${done ? "" : `, best of ${2 * x.need - 1}`}`}</button></div>${games}</div>`;
	};
	const out = rounds.map((r) => `<section><h2 class="d">${esc(LP_ROUND[r] || "Round " + r)}</h2><div class="lp-sers">${D.list.filter((x) => x.r === r).map(row).join("")}</div>${r === 4 && (fm || (H && H.fmvp)) ? `<p>Finals MVP: <b>${fm ? LP_pl(fm[1]) : pname(H.fmvp)}</b>${fm && fm[2] >= 0 ? ` <span class="mute">${LP_tl(fm[2], S)}</span>` : ""}</p>` : ""}</section>`).join("");
	const pin = D.pin.length ? `<section><h2 class="d">Play-in</h2><div class="list">${D.pin.map((y) => LP_gameLine(S, y, rec, nbSet)).join("")}</div></section>` : "";
	return `${out}${pin}<p class="note">Seeds are the places in each conference. Tap Games for every game of a series, then a game for its box score.${D.old ? " The games of this season's series were not kept: only how each series ended." : ""}${S < LP_on() && LP_kept() ? " " + esc(LP_kept()) : ""}</p>${S === G.season ? slot("league-bottom", "playoffs") : ""}`;
}
ACTS.lpser = (d) => { LP.ser[d.k] = !LP.ser[d.k]; UI.keepScroll = true; };
addPage({ id: "league/playoffs", nav: "playoffs", name: "Playoffs", ord: 20, hint: "The bracket of any season, every series and its games", words: "bracket series finals play-in postseason past",
	pickers: () => [LP_sPick()],
	also: (P) => [["league/standings", "Standings", { s: P.s }], ["league/seasons", "The season", { s: P.s }], ["league/h2h", "Head-to-head", { s: P.s }], ["stats/players", "Playoff stats", { s: P.s, ph: "p" }]],
	draw: (P) => LP_poBody(+P.s) });

/* ---------- League > Scores, any day of any season ----------
   Season s and day d (only days that had games; the arrows step a day). Results from ARCH.gameRows (the season under
   way too); the box score when it is kept. The top scorer of each side: from this season's box scores (as before), and
   last season's while they are on the device. */
function LP_days(S) { const g = LP_games(S); if (!Array.isArray(g)) return []; return LP_memo(g, "days", () => { const ds = []; let last = null; for (const x of g) if (x.dk !== last) { ds.push(x.dk); last = x.dk; } return ds.sort((a, b) => a - b); }); }
function LP_scoreBody(S, dk) {
	const g = LP_games(S);
	if (g === undefined) return LP_wait();
	if (!g || !g.length) return LP_say(S === G.season ? "No games have been played yet this season." : `No results are kept for ${esc(seasonName(S))}. The game keeps every result from the season its records start.`);
	const day = g.filter((x) => x.dk === dk); if (!day.length) return LP_say("No games that day.");
	const rec = S === G.season ? null : LP_rec(S) || null, nbSet = S < G.season - 1 ? LP_nbSet(S) : null, utid = LP_user(S, rec);
	let full = null; if (S === G.season) { bxNeed(); full = BX.day(dk) || []; }
	const lead = (lines) => lines.map((ln) => (ln && ln.length ? ln.reduce((m, r) => (r[2] > m[2] ? r : m), ln[0]) : null)).filter(Boolean).map((r) => `${esc(r[0])} ${r[2]}`).join(" · ");
	const rows = day.map((x) => {
		let b = null;
		if (full) { const f = full[x.i]; b = f && f.h === x.h && f.a === x.a ? f : null; }
		else if (S === G.season - 1 && LP_A()) { const f = LP_try("box", () => LP_A().box(S, x.dk, x.i)); b = f && f.h === x.h && f.a === x.a ? f : null; }
		const has = LP_hasBox(S, x, rec, nbSet), th = S === G.season ? team(x.h) : LP_team(S, x.h, rec), ta = S === G.season ? team(x.a) : LP_team(S, x.a, rec);
		return `<div ${has ? LP_boxAttr(S, x.dk, x.i) + ' style="cursor:pointer"' : ""} class="${x.h === utid || x.a === utid ? "me" : ""}"><span style="flex:1;display:block"><span class="sg"><span>${tname(ta)}</span><span class="${x.as > x.hs ? "w" : ""}">${x.as}</span><span>${tname(th)} <span class="sub" style="display:inline">home</span></span><span class="${x.hs > x.as ? "w" : ""}">${x.hs}</span></span>${x.ot ? `<span class="sub">${x.ot > 1 ? x.ot + " overtimes" : "Overtime"}</span>` : ""}${b && b.b ? `<span class="sub">${lead([b.b[1], b.b[0]])}</span>` : ""}</span><span class="mute" style="padding-left:14px">${has ? "›" : ""}</span></div>`;
	}).join("");
	const kept = S >= G.season - 1 ? "Tap a game for its box score." : "Box scores kept for good: your team's games, the Finals and every big game; tap one of those for its box score.";
	return `<section><h2 class="d">${esc(LP_day(dk))} <small>${day.length} game${day.length === 1 ? "" : "s"}${S !== G.season ? " · " + esc(seasonName(S)) : ""}</small></h2><div class="list lp-day">${rows}</div><p class="note">${kept}</p></section>`;
}
addPage({ id: "league/scores", nav: "scores", name: "Scores", ord: 10, hint: "Every game in the league, day by day, any season", words: "results box scores games other teams past days",
	pickers: () => { const S = LP_sOf("league/scores"), ds = LP_days(S); return [LP_sPick(), { k: "d", label: "Day", arrows: true, opts: ds.map((d) => [d, LP_day(d)]), def: ds.length ? ds[ds.length - 1] : "" }]; },
	also: (P) => [["league/standings", "Standings", { s: P.s }], ["league/playoffs", "Playoffs", { s: P.s }], ["stats/games", "Big games", { s: P.s }]],
	draw: (P) => LP_scoreBody(+P.s, +P.d) + (+P.s === G.season ? slot("league-bottom", "scores") : "") });
// The Earlier / Later of before (data-a="scday" data-k=<day>): the same day picker.
ACTS.scday = (d) => { if (d.k !== "" && d.k != null) { PG_set("league/scores", "s", G.season); PG_set("league/scores", "d", +d.k); UI.scDay = +d.k; } UI.keepScroll = true; };

/* ---------- League > Awards: this season's races; after the season, its winners ---------- */
function LP_awardsBody() {
	if (off()) {
		const S = G.season, rec = LP_rec(S), H = LP_hist(S); if (rec === undefined && !H) return LP_wait();
		const aw = LP_awards(S, rec || null, H), utid = LP_user(S, rec);
		return `<section><h2 class="d">${esc(seasonName(S))} awards</h2>${aw.length ? `<div class="list lp-aw">${aw.map(([c, l, ws]) => `<div><span class="mute">${esc(l)}</span><span class="lp-r">${ws.map((w) => `<span class="lk-w">${LP_who1(w, S, utid)}</span>`).join(", ")}${c === 1 && H && H.line ? `<span class="sub">${esc(H.line)}</span>` : ""}</span></div>`).join("")}</div>` : '<p class="mute">No awards are kept for this season.</p>'}<p class="note">The races start again with the new season.</p><p class="lp-more">${LP_seasonLink(S, `The ${seasonName(S)} season`)} · ${pglink("league/awardlist", "Award history")}</p></section>${slot("awards-bottom")}`;
	}
	const el = (f) => G.players.filter((p) => p.tid >= 0 && p.s[0] > 0 && p.s[0] >= f * (team(p.tid).w + team(p.tid).l)), race = (t, ps, f, n) => `<section><h2 class="d">${t}</h2><div class="list">${ps.sort((a, b) => f(b) - f(a)).slice(0, n).map((p, i) => `<div data-a="player" data-id="${p.id}" style="cursor:pointer"><span>${i + 1}. <b>${esc(p.n)}</b> <span class="sub">${esc(team(p.tid).ab)} · ${pg(p, 2)} pts, ${pg(p, 3)} reb, ${pg(p, 4)} ast</span></span>${hid() ? "" : `<span class="ovr">${p.ovr}</span>`}</div>`).join("") || '<div class="mute">Too early to say.</div>'}</div></section>`;
	return race("MVP race", el(.6), MVS, 8) + race("Defensive Player", el(.6), DPS, 5) + race("Rookie of the Year", el(.4).filter((p) => p.dy === G.season - 1), VAL, 5) + (G.as ? `<section><h2 class="d">All-Stars</h2><p class="note">East ${G.as.sc[0]}, West ${G.as.sc[1]}. MVP: ${pname(G.as.mvp)}.</p><p><b>East:</b> ${pnames(G.as.east)}</p><p><b>West:</b> ${pnames(G.as.west)}</p>${G.as.three || G.as.dunk ? `<p class="note">${[G.as.three ? "Three-point contest: " + pname(G.as.three) : "", G.as.dunk ? "Dunk contest: " + pname(G.as.dunk) : ""].filter(Boolean).join(" · ")}</p>` : ""}</section>` : "") + slot("awards-bottom");
}
addPage({ id: "league/awards", nav: "awards", name: "Awards", ord: 30, hint: "The races for MVP and the other awards; after the season, its winners", words: "mvp defensive rookie sixth man most improved race all-stars",
	also: [["league/awardlist", "Award history"], ["league/seasons", "Every season", { s: "all" }], ["stats/leaders", "Leaders"]],
	draw: () => LP_awardsBody() + slot("league-bottom", "awards") });

/* ---------- League > History: the league's past at a glance ----------
   The season table moved to Seasons, the Hall of Fame list to Players › Hall of Fame, the records to Stats; this page
   is a short list of the ways in, then the stories' sections (slot league-bottom "history": yearbooks, plaques,
   scrapbook) as before. */
function LP_histBody() {
	const H0 = (G.history || [])[0], hof = (() => { const A = LP_A(), idx = A ? LP_try("index", () => A.index()) : null; return idx ? [...idx.values()].filter((e) => e.hof).length : (G.hof || []).length; })();
	const row = (id, title, sub, q) => (PG_page(id) && PG_when(PG_page(id)) !== false ? `<button class="hc-row lp-go" data-a="pg" data-p="${esc(id)}"${q ? ` data-q="${esc(PG_qEnc(q))}"` : ""}><span><b>${esc(title)}</b><span class="sub">${sub}</span></span><span class="hc-chev" aria-hidden="true">›</span></button>` : "");
	const champ = H0 ? `${esc(seasonName(H0.s))}: ${esc(H0.champ)} won the title` : "Finish a season and it shows up here";
	return `<section><p class="note">${(G.history || []).length ? `${G.history.length} season${G.history.length === 1 ? "" : "s"} of this league so far.` : "Nothing has been played to the end yet: the league's history starts when its first season ends."}</p><div class="lp-gos">${[
		row("league/seasons", "Every season", champ, { s: "all" }), row("league/awardlist", "Award history", "Every winner of every award, and who has won the most"), row("league/drafts", "Draft history", "Every pick and what became of him"),
		row("players/hof", "Hall of Fame", `${hof} member${hof === 1 ? "" : "s"}`), row("stats/records", "Records", "The best games, seasons and careers"), row("stats/alltime", "All-time leaders", "Career leaders in every stat"), row("stats/games", "Big games", "50-point nights, triple-doubles and the like", { s: "all" }),
		row("league/moves", "Transactions", "Trades, signings and every other move"), row("league/h2h", "Head-to-head", "Every team against every other, by season or all time")].join("")}</div></section>${slot("league-bottom", "history")}`;
}
addPage({ id: "league/history", nav: "history", name: "History", ord: 70, hint: "The league's past: every season, award and draft, the Hall of Fame and records", words: "past seasons champions winners archive yearbooks plaques scrapbook",
	also: [["league/seasons", "Seasons", { s: "all" }], ["players/hof", "Hall of Fame"], ["stats/records", "Records"]],
	draw: () => LP_histBody() });

/* ---------- League > Power rankings, any season ----------
   The season under way: the order of before (point difference a game over ten games or more, and the team rating),
   with rating, record, margin, last ten, payroll and age. A finished season: the final order by point difference a
   game, with record, conference place and how far each went. */
function LP_powerRows(S) {
	if (S === G.season) {
		const rt = allRatings(), P = PG_splits();
		return { live: true, rows: G.teams.map((t) => { const g = t.w + t.l, ps = roster(t.tid), d = g ? (t.pf - t.pa) / g : 0, q = P && P[t.tid] ? P[t.tid].seq.slice(-10) : null; return { tid: t.tid, t, w: t.w, l: t.l, g, d, pf: g ? t.pf / g : null, pa: g ? t.pa / g : null, r: rt[t.tid], pay: payroll(t.tid), age: ps.reduce((a, p) => a + age(p), 0) / (ps.length || 1), l10: q, pw: hid() ? (g ? d : 0) : (g >= 10 ? d * 2.5 : 0) + rt[t.tid] * .3 }; }).sort((a, b) => b.pw - a.pw).map((r, i) => Object.assign(r, { n: i + 1 })) };
	}
	const D = LP_stand(S); if (D.wait || D.none) return D;
	return { rows: D.rows.map((r) => { const g = r.w + r.l; return Object.assign({}, r, { g, d: g && r.pf != null ? (r.pf - r.pa) / g : null, pf: g && r.pf != null ? r.pf / g : null, pa: g && r.pa != null ? r.pa / g : null }); }).sort((a, b) => (b.d == null ? -99 : b.d) - (a.d == null ? -99 : a.d) || LP_pct(b.w, b.l) - LP_pct(a.w, a.l)).map((r, i) => Object.assign(r, { n: i + 1, l10: r.seq ? r.seq.slice(-10) : null })) };
}
function LP_powerBody(S) {
	const D = LP_powerRows(S); if (D.wait) return LP_wait(); if (D.none) return LP_say(`Nothing is kept for ${esc(seasonName(S))}.`);
	const utid = LP_user(S, D.rec), team1 = { k: "rk", t: "Team", dir: 1, sv: (r) => r.n, html: (r) => `<span class="team"><span class="tb-rk">${r.n}</span>${badge(r.t, 22)}<span>${esc(r.t.ab)}</span></span>` };
	const l10 = { k: "l10", t: "L10", v: (r) => (r.l10 && r.l10.length ? r.l10.reduce((a, b) => a + b, 0) / r.l10.length : null), fmt: (v, r) => { const w = r.l10.reduce((a, b) => a + b, 0); return `${w}–${r.l10.length - w}`; }, tip: "Last ten games" };
	const diff = { k: "d", t: "Diff", v: (r) => (r.g ? r.d : null), fmt: (v) => (v >= 0 ? "+" : "") + f1(v), tip: "Average margin" }, pf = { k: "pf", t: "Pts", v: (r) => r.pf, dp: 1, tip: "Points scored a game" }, pa = { k: "pa", t: "Opp", v: (r) => r.pa, dp: 1, tip: "Points allowed a game" };
	const cols = D.live ? [team1, { k: "w", t: "W", v: (r) => r.w }, { k: "l", t: "L", v: (r) => r.l }, ...(hid() ? [] : [{ k: "r", t: "Rating", v: (r) => r.r, fmt: (v) => `<b>${v}</b>`, tip: "Team rating: the roster's strength today, 50 an average team" }]), diff, l10, pf, pa, { k: "pay", t: "Payroll", v: (r) => r.pay, fmt: (v) => money(v) }, { k: "age", t: "Age", v: (r) => r.age, dp: 1, tip: "Average age of the roster" }]
		: [team1, { k: "w", t: "W", v: (r) => r.w }, { k: "l", t: "L", v: (r) => r.l }, diff, pf, pa, ...(D.rows.some((r) => r.l10) ? [l10] : []), { k: "pl", t: "Place", dir: 1, v: (r) => r.rank || null, fmt: (v, r) => `${ORD(v)} ${r.cid ? "W" : "E"}`, tip: "Place in its conference" }, { k: "re", t: "Went", text: true, cls: "sp-l", v: (r) => (r.reached != null ? LP_RES[r.reached] : null), tip: "How far it went" }];
	const note = D.live && hid() ? "Ranked on point difference a game. Diff is the average margin, L10 the last ten games, Pts and Opp points scored and allowed a game, Age the roster's average age." : D.live ? "Ranked on point difference a game (once a team has played ten games) and the strength of its roster today. Rating is that strength, 50 for an average team; Diff the average margin, L10 the last ten games, Pts and Opp points scored and allowed a game, Age the roster's average age." : `The final order, by point difference a game. Diff is the average margin, Pts and Opp points scored and allowed a game${D.rows.some((r) => r.l10) ? ", L10 the last ten games" : ""}, Place the place in its conference, Went how far it went in the playoffs.`;
	return `<section>${tbl({ id: D.live ? "lp-power" : "lp-power-past", cols, rows: D.rows, sort: "rk", dir: 1, find: false, tap: (r) => ({ a: "viewteam", tid: r.tid, s: S }), tint: (r) => (r.tid === utid ? "me" : "") })}<p class="note">${note} Tap a team to see its roster.</p></section>${slot("league-teams")}`;
}
const LP_powerPage = { name: "Power rankings", hint: "Every team ranked on how it plays, any season", words: "power rankings other teams rosters payroll best worst",
	pickers: () => [LP_sPick()],
	also: (P) => [["league/standings", "Standings", { s: P.s }], ["league/money", "League money"], ["league/h2h", "Head-to-head", { s: P.s }], ["stats/teams", "Team stats", { s: P.s }], ["stats/injuries", "Injuries", { s: P.s }]], // (Injuries: Stage 33a re-check, one line of links under the table, not two)
	draw: (P) => LP_powerBody(+P.s) + slot("league-bottom", "power") };
// League › Teams of before is the same page under its old address (no menu row), so old links, addresses and
// UI.league = "teams" keep working; while it is the page on screen its chip stands in the place of Rankings.
addPage(Object.assign({ id: "league/power", nav: "teams", chip: "Rankings", ord: 40, chipWhen: () => UI.league !== "teams" }, LP_powerPage));
addPage(Object.assign({ id: "league/teams", nav: false, chip: "Rankings", ord: 40, chipWhen: () => UI.league === "teams" }, LP_powerPage));

/* ---------- League > Award history ----------
   v "award": one award (k), one row a season: the winner, his team, his points, rebounds and assists a game that
   season (his rows in that season's player record, summed: SP_over reads every season once and keeps only these sums).
   v "player": everyone who has won something, a count per award (from the index's award lists, players in the league
   and those who left). v "teams": All-League first, second, third, All-Defensive, All-Rookie (k): five names a season. */
const LP_AWK = [[1, "MVP"], [2, "Finals MVP"], [3, "Defensive Player of the Year"], [4, "Rookie of the Year"], [5, "Sixth Man"], [6, "Most Improved"], [13, "All-Star MVP"]];
const LP_TMK = [[7, "All-League first team"], [8, "All-League second team"], [9, "All-League third team"], [10, "All-Defensive"], [11, "All-Rookie"]];
const LP_HF = { 1: "mvp", 2: "fmvp", 3: "dpoy", 4: "roy", 5: "six", 6: "mip", 7: "all", 8: "all2", 9: "all3", 10: "alld", 11: "allr" };
// Every finished season's winners of award code c, newest first: [{ s, ws: [{ id, tid, n }] }]. undefined while read.
function LP_winners(c) {
	const by = LP_recs(); if (by === undefined) return undefined;
	const ss = new Set((G.history || []).map((h) => h.s)); for (const s of (by && by.keys()) || []) ss.add(s);
	return [...ss].sort((a, b) => b - a).map((s) => {
		const rec = by && by.get(s), H = LP_hist(s), ws = rec && rec.aw && rec.aw.length ? rec.aw.filter((a) => a[0] === c).map((a) => ({ id: a[1], tid: a[2] })) : [];
		if (!ws.length && H) { const f = LP_HF[c], v = f ? H[f] : c === 13 && H.as ? H.as.mvp : null; for (const n of Array.isArray(v) ? v : v ? [v] : []) ws.push({ n, tid: null }); }
		return { s, ws };
	}).filter((x) => x.ws.length);
}
// pid's points, rebounds and assists a game in season S ([gp, pts, reb, ast]); undefined while every season is read.
function LP_lines() {
	if (typeof SP_over !== "function") return null;
	return LP_try("award lines", () => SP_over("lp-awlines", ["ar-p"], (by) => { const m = new Map(); for (const r of by["ar-p"] || []) { const x = new Map(); for (const q of r.R || []) { const t = x.get(q[0]) || [0, 0, 0, 0]; t[0] += q[3]; t[1] += q[5]; t[2] += q[6]; t[3] += q[7]; x.set(q[0], t); } m.set(r.s, x); } return m; }));
}
function LP_awardList(P) {
	const v = P.v, k = +P.k;
	if (v === "player") {
		const A = LP_A(), idx = A ? LP_try("index", () => A.index()) : null; if (idx === undefined) return LP_wait(); if (!idx) return LP_say("Nothing is kept yet.");
		const K = [["MVP", "MVP", "mvp"], ["Finals MVP", "FMVP", "fm"], ["Defensive Player of the Year", "DPOY", "dp"], ["Rookie of the Year", "ROY", "roy"], ["Sixth Man", "6MOY", "six"], ["Most Improved", "MIP", "mip"], ["All-League", "1st", "a1"], ["All-League 2nd team", "2nd", "a2"], ["All-League 3rd team", "3rd", "a3"], ["All-Defensive", "Def", "ad"], ["All-Star", "AS", "as"]];
		const rows = LP_memo(idx, "awp", () => [...idx.values()].filter((e) => e.aws && e.aws.length).map((e) => { const o = { e, tot: 0 }; for (const [l, , f] of K) { o[f] = e.aws.filter((a) => a[1] === l).length; } o.tot = e.aws.filter((a) => a[1] !== "All-Star" && a[1] !== "Three-Point Contest winner" && a[1] !== "Slam Dunk Contest winner" && a[1] !== "All-Star MVP").length; return o; }).sort((a, b) => b.tot - a.tot || b.mvp - a.mvp));
		const cols = [{ k: "n", t: "Player", text: true, sv: (r) => r.e.n, html: (r) => `<span class="nm">${LP_pl(r.e.id, r.e.n)}</span><span class="sub">${r.e.on ? "In the league" : r.e.hof ? "Hall of Fame" : "Left the league"}</span>` }, { k: "tot", t: "All", v: (r) => r.tot, tip: "Every award and team named here, All-Star games and contests not counted" },
			...K.map(([l, t, f]) => ({ k: f, t, v: (r) => r[f] || null, fmt: (x) => String(x), tip: l === "All-League" ? "All-League first team" : l === "All-League 2nd team" ? "All-League second team" : l === "All-League 3rd team" ? "All-League third team" : l === "All-Star" ? "All-Star games" : l }))];
		return `<section>${tbl({ id: "lp-awp", cols, rows, sort: "tot", dir: -1, findWord: "Find a player", tap: (r) => ({ a: "player", id: r.e.id }), tint: (r) => (r.e.hof ? "hof" : ""), empty: "Nobody has won an award yet. The first are given when the regular season ends." })}<p class="note">All counts every award and All-League, All-Defensive and All-Rookie team; FMVP is Finals MVP, DPOY Defensive Player of the Year, ROY Rookie of the Year, 6MOY Sixth Man, MIP Most Improved, 1st to 3rd the All-League teams, Def All-Defensive, AS All-Star games. Tap a column to sort by it.${LP_kept() ? " " + esc(LP_kept()) : ""}</p></section>`;
	}
	const teams = v === "teams", W = LP_winners(k); if (W === undefined) return LP_wait();
	const label = (teams ? LP_TMK : LP_AWK).find((x) => x[0] === k)[1];
	if (!W.length) return LP_say(`Nobody has been named ${esc(label)} yet. ${teams || k <= 6 ? "Awards are given when the regular season ends." : ""}`);
	if (teams) {
		const n = Math.max(5, ...W.map((x) => x.ws.length)), cols = [{ k: "s", t: "Season", dir: -1, sv: (r) => r.s, html: (r) => LP_seasonLink(r.s) }, ...Array.from({ length: n }, (_, i) => ({ k: "p" + i, t: String(i + 1), sort: false, cls: "sp-l", html: (r) => { const w = r.ws[i]; return w ? `<span class="nm">${w.id ? LP_pl(w.id) : pname(w.n)}</span>${w.tid >= 0 && w.tid != null ? `<span class="sub">${esc(LP_ab(r.s, w.tid))}</span>` : ""}` : "–"; } }))];
		return `<section><h2 class="d">${esc(label)}</h2>${tbl({ id: "lp-awt", cols, rows: W, sort: "s", dir: -1, find: (r) => r.ws.map((w) => (w.id ? LP_name(w.id) : w.n)).join(" "), findWord: "Find a player" })}<p class="note">In the order of the vote.${LP_kept() ? " " + esc(LP_kept()) : ""}</p></section>`;
	}
	const L = LP_lines(), rows = W.flatMap((x) => x.ws.map((w) => ({ s: x.s, w })));
	const num = (i) => (r) => { const m = L && L.get && L.get(r.s), t = m && r.w.id ? m.get(r.w.id) : null; return t && t[0] ? t[i] / t[0] : null; };
	const cols = [{ k: "s", t: "Season", dir: -1, sv: (r) => r.s, html: (r) => LP_seasonLink(r.s) }, { k: "n", t: "Player", text: true, cls: "sp-l", sv: (r) => (r.w.id ? LP_name(r.w.id) : r.w.n), html: (r) => `<span class="nm">${r.w.id ? LP_pl(r.w.id) : pname(r.w.n)}</span>` }, { k: "t", t: "Team", text: true, sv: (r) => (r.w.tid >= 0 && r.w.tid != null ? LP_ab(r.s, r.w.tid) : null), html: (r) => (r.w.tid >= 0 && r.w.tid != null ? LP_tl(r.w.tid, r.s) : "–") },
		{ k: "pts", t: "Pts", v: num(1), dp: 1, tip: "Points a game that season" }, { k: "reb", t: "Reb", v: num(2), dp: 1, tip: "Rebounds a game that season" }, { k: "ast", t: "Ast", v: num(3), dp: 1, tip: "Assists a game that season" }];
	return `<section><h2 class="d">${esc(label)}</h2>${tbl({ id: "lp-awa", cols, rows, sort: "s", dir: -1, find: (r) => (r.w.id ? LP_name(r.w.id) : r.w.n) + " " + (r.w.tid >= 0 ? LP_ab(r.s, r.w.tid) : ""), findWord: "Find a player or team", tint: (r) => (r.w.tid != null && r.w.tid === LP_user(r.s, LP_recs() && LP_recs().get(r.s)) ? "me" : "") })}<p class="note">Pts, Reb and Ast are his numbers a game that season${L === undefined ? " (being worked out)" : ""}.${LP_kept() ? " " + esc(LP_kept()) : ""}</p></section>`;
}
addPage({ id: "league/awardlist", nav: "awardlist", name: "Award history", ord: 80, chipWhen: () => false, hint: "Every winner of every award, season by season, and who has won the most", words: "award history winners mvp list all league teams past most",
	pickers: () => { const v = LP_q("league/awardlist").v === "player" ? "player" : LP_q("league/awardlist").v === "teams" ? "teams" : "award"; return [{ pick: "view", label: "Which list", opts: [["award", "By award"], ["player", "By player"], ["teams", "All-League teams"]], def: "award" }, ...(v === "player" ? [] : [{ k: "k", label: v === "teams" ? "Which team" : "Which award", opts: v === "teams" ? LP_TMK.map(([c, l]) => [c, l]) : LP_AWK.map(([c, l]) => [c, l]), def: v === "teams" ? 7 : 1 }])]; },
	also: [["league/awards", "This season's races"], ["league/seasons", "Every season", { s: "all" }], ["players/hof", "Hall of Fame"]],
	draw: (P) => LP_awardList(P) });

/* ---------- League > Draft history ----------
   Year s (every draft kept), view v: the picks, or the lottery. Picks from ARCH.draft(S) (each with the player's id),
   what he became from the index (ARCH.index(): seasons here, games, points a game, best overall, awards, now). A draft
   rebuilt from an older save has its first fourteen picks by name (G.drafts). The draft under way is on Players › Draft. */
// The drafts a person can pick: every one held, and the one being held now (which says where to watch it).
const LP_dYears = () => PG_seasons().filter((s) => s < G.season || (s === G.season && (G.phase === "resign" || G.phase === "fa" || (G.phase === "draft" && G.draft && !G.draft.fantasy))));
function LP_draftBody(S, v) {
	if (G.phase === "draft" && G.draft && !G.draft.fantasy && S === G.season) return LP_say(`The ${S} draft is under way: ${pglink("players/draft", "Players › Draft")} has the board and every pick so far.`);
	const A = LP_A(), d = A ? LP_try("draft " + S, () => A.draft(S)) : null; if (d === undefined) return LP_wait();
	const od = (G.drafts || []).find((x) => x.s === S), utid = LP_user(S, LP_recs() && LP_recs().get(S));
	if (!d && !od) return LP_say(`No draft is kept for ${S}${G.fake || (G.draft && G.draft.fantasy) ? "" : ""}. The game keeps every draft from the season its records start.`);
	if (v === "lot") {
		if (!d || !d.lot || !d.lot.length) return LP_say(`No lottery is kept for the ${S} draft.`);
		const rows = d.lot.map((r) => ({ tid: r[0], seed: r[1], pick: r[2], w: r[3], l: r[4] }));
		const cols = [{ k: "pick", t: "Pick", dir: 1, v: (r) => r.pick + 1, tip: "The pick it won" }, { k: "t", t: "Team", text: true, sv: (r) => LP_ab(S, r.tid), html: (r) => LP_tchip(S, r.tid, null) }, { k: "rec", t: "Record", v: (r) => LP_pct(r.w, r.l), fmt: (x, r) => LP_rec2(r.w, r.l) }, { k: "seed", t: "Before", dir: 1, v: (r) => r.seed + 1, fmt: (x) => ORD(x), tip: "Its place by record before the draw (1st: the worst)" }, { k: "mv", t: "Moved", v: (r) => r.seed - r.pick, fmt: (x) => (x > 0 ? `<b class="good">up ${x}</b>` : x < 0 ? `<span class="bad">down ${-x}</span>` : "–"), tip: "Places gained or lost in the draw" }];
		// Stage 33a: the chances before the draw, for drafts kept since the archive stores them (d.odds); older drafts say so.
		const od2 = d.odds && Array.isArray(d.odds.p1) ? d.odds : null, pc = (x) => (x == null ? null : x / 10), pf = (x) => (x >= 10 || x === 0 ? Math.round(x) : x.toFixed(1)) + "%";
		if (od2 && od2.how !== "none") cols.splice(3, 0, { k: "p1", t: "1st pick", v: (r) => pc(od2.p1[r.seed]), fmt: pf, tip: "Its chance of the first pick before the draw" }, { k: "p3", t: "Top 3", v: (r) => pc(od2.p3[r.seed]), fmt: pf, tip: "Its chance of one of the first three picks" });
		const oddsNote = !od2 ? " The chances each team had were not kept for this draft: the game keeps them from the drafts after this update." : od2.how === "none" ? " There was no lottery that year: the worst record picked first." : ` 1st pick and Top 3 are the chances each team had before the draw (${od2.how === "flat" ? "even chances for every team" : "worse records had better chances"}).`;
		return `<section>${tbl({ id: "lp-lot", cols, rows, sort: "pick", dir: 1, find: false, pager: false, tap: (r) => ({ a: "viewteam", tid: r.tid, s: S }), tint: (r) => (r.tid === utid ? "me" : "") })}<p class="note">The teams that missed the playoffs, by the pick each won. Before is its place by record before the draw, worst first; the lottery draws the top picks from these teams (how many, and with what chances, is set in Office › Settings › Draft).${oddsNote}</p></section>`;
	}
	const idx = A ? LP_try("index", () => A.index()) : null; if (idx === undefined) return LP_wait();
	const picks = d && d.picks && d.picks.length ? d.picks.map((k) => ({ n: k[0], tid: k[1], from: k[2], id: k[3], ovr: k[4], pot: k[5], age: k[6], name: k[7], e: k[3] && idx ? idx.get(k[3]) || null : null })) : od.p.map((k) => ({ n: k[0], tid: LP_tidOf(S, k[1]), ab: k[1], name: k[2], e: null }));
	const best = hid() ? null : picks.reduce((m, r) => (r.e && r.e.peak > (m ? m.e.peak : -1) ? r : m), null);
	const gp = (r) => (r.e && r.e.t ? r.e.t[1] : null), aws = (r) => (r.e ? r.e.aws.filter((a) => a[1] !== "All-Star" && !/Contest/.test(a[1])) : []), as = (r) => (r.e ? r.e.aws.filter((a) => a[1] === "All-Star").length : 0);
	const now = (r) => { const e = r.e; if (!e) return ""; if (e.on) { const p = byId(e.id); return p && p.tid >= 0 ? "Plays for " + team(p.tid).ab : p && p.tid === -1 ? "Free agent" : "Prospect"; } return typeof PP_status === "function" ? LP_try("status", () => PP_status(e), "") : e.hof ? "Hall of Fame" : "Left"; };
	const cols = [{ k: "n", t: "Pick", dir: 1, sv: (r) => r.n, html: (r) => `<span class="nm">${r.id ? LP_pl(r.id, r.name) : pname(r.name)}</span><span class="sub">No. ${r.n}${r.e ? " · " + esc(r.e.pos) : ""}${r.age > 0 ? " · age " + r.age : ""}</span>` },
		{ k: "t", t: "Team", text: true, sv: (r) => r.ab || LP_ab(S, r.tid), html: (r) => `${LP_tl(r.tid, S, r.ab)}${r.from != null && r.from !== r.tid ? `<span class="sub">${esc(LP_ab(S, r.from))}'s pick</span>` : ""}` },
		...(hid() ? [] : [{ k: "ovr", t: "Ovr", v: (r) => (r.ovr > 0 ? r.ovr : null), tip: "Overall when drafted" }, { k: "pot", t: "Pot", v: (r) => (r.pot > 0 ? r.pot : null), tip: "Potential when drafted" }]),
		{ k: "yrs", t: "Seasons", v: (r) => (r.e && r.e.first && r.e.last >= r.e.first && gp(r) ? r.e.last - r.e.first + 1 : null), fmt: (x, r) => `${x}<span class="sub">${r.e.first === r.e.last ? r.e.first : `${r.e.first}–${String(r.e.last).slice(2)}`}</span>`, tip: "Seasons from his first to his last in this league" },
		{ k: "gp", t: "GP", v: gp, tip: "Games played in this league" }, { k: "ppg", t: "Pts", v: (r) => (gp(r) ? r.e.t[3] / r.e.t[1] : null), dp: 1, tip: "Points a game in this league" },
		...(hid() ? [] : [{ k: "best", t: "Best", v: (r) => (r.e && r.e.peak > 0 ? r.e.peak : null), tip: "His best overall in a season" }]),
		{ k: "aw", t: "Awards", v: (r) => (r.e ? aws(r).length + as(r) / 100 : null), fmt: (x, r) => { const a = aws(r), s = as(r); return a.length || s ? `${a.length}${s ? `<span class="sub">${s}× All-Star</span>` : ""}` : "–"; }, tip: "Awards and All-League teams, and All-Star games" },
		{ k: "now", t: "Now", text: true, cls: "sp-l", v: (r) => now(r) || null }];
	return `<section>${tbl({ id: "lp-draft", cols, rows: picks, sort: "n", dir: 1, findWord: "Find a player or team", find: (r) => `${r.name} ${r.ab || LP_ab(S, r.tid)}`, tap: (r) => (r.id ? { a: "player", id: r.id } : null), tint: (r) => (r.tid === utid ? "me" : ""), rowCls: (r) => (best && r === best ? "lp-best" : "") })}
	<p class="note">${best ? '<span class="lp-bkey"></span> The best of the class (the highest overall any of them reached). ' : ""}${hid() ? "Seasons, GP and Pts (a game) count this league only." : "Ovr and Pot are his ratings when drafted; Seasons, GP, Pts (a game) and Best count this league only."}${!d ? " This draft was kept by name only, so what became of each pick is not known." : ""}</p></section>`;
}
addPage({ id: "league/drafts", nav: "drafts", name: "Draft history", ord: 82, chipWhen: () => false, hint: "Every draft: each pick, the team that made it, and what became of him", words: "draft history picks lottery class busts steals past",
	pickers: () => { const ys = LP_dYears(); return [{ pick: "season", label: "Draft", opts: () => ys.map((s) => [s, `${s} draft`]), def: ys.length ? ys[ys.length - 1] : G.season }, { pick: "view", label: "Which list", opts: [["picks", "Every pick"], ["lot", "The lottery"]], def: "picks" }]; },
	also: (P) => [["players/draft", G.phase === "draft" ? "The draft now" : "Scouting"], ["league/seasons", "The season", { s: P.s }], ["league/moves", "Transactions", { s: P.s, k: "draft" }]],
	draw: (P) => (LP_dYears().length || (G.phase === "draft" && G.draft && !G.draft.fantasy) ? LP_draftBody(+P.s, P.v) : LP_say("No draft has been held in this league yet. The first comes after the first season.")) });

/* ---------- League > Transactions ----------
   A season's moves, from opening day to the eve of the next (its draft and summer included): ARCH.moves(S).tx (the
   season under way from the save). Team t and kind k. A trade is one row with both sides. Injuries from .inj. */
const LP_TXK = [["all", "Every move"], ["trade", "Trades"], ["sign", "Signings"], ["resign", "Re-signings and extensions"], ["rel", "Releases and contracts ended"], ["draft", "The draft"], ["ret", "Retirements"], ["inj", "Injuries"], ["other", "Other moves"]];
const LP_TXOF = { 5: "trade", 11: "trade", 2: "sign", 3: "resign", 4: "resign", 6: "rel", 8: "rel", 9: "rel", 1: "draft", 12: "draft", 7: "ret", 10: "other", 13: "other" };
function LP_moveItems(S, mv) {
	// (the names are in the rows: they are made again once the index of players who left has been read)
	const A0 = LP_A(), ready = A0 && LP_try("index", () => A0.index()) !== undefined ? 1 : 0;
	return LP_memo(mv, "items" + S + "|" + ready, () => {
		const out = [], seen = new Set();
		for (const r of mv.tx || []) {
			const kind = LP_TXOF[r[2]] || "other";
			if (kind === "trade") {
				const g = r[8] || r[0]; if (seen.has(g)) continue; seen.add(g);
				const rows = mv.tx.filter((x) => (x[8] || x[0]) === g && (x[2] === 5 || x[2] === 11)), sides = new Map();
				for (const x of rows) { const to = x[5]; if (!sides.has(to)) sides.set(to, []); sides.get(to).push(x); }
				const tids = [...new Set(rows.flatMap((x) => [x[4], x[5]]))];
				const what = (x) => (x[2] === 5 ? LP_pl(x[3]) : `the ${Math.floor(x[6] / 10)} ${x[6] % 10 === 1 ? "first" : "second"}-round pick${x[7] !== x[5] ? ` (${esc(LP_ab(S, x[7]))}'s)` : ""}`);
				const names = rows.filter((x) => x[2] === 5).map((x) => LP_name(x[3]));
				out.push({ id: r[0], day: r[1], kind, tids, html: `<b>Trade:</b> ${[...sides].map(([to, xs]) => `${LP_tl(to, S)} get ${xs.map(what).join(", ").replace(/, ([^,]*)$/, " and $1")}`).join("; ")}`, text: names.join(" ") + " " + tids.map((t) => LP_ab(S, t)).join(" ") });
				continue;
			}
			const A = LP_A(), words = A ? LP_try("move words", () => A.txWords(r, S), "") : "";
			out.push({ id: r[0], day: r[1], kind, tids: [r[4], r[5]].filter((t) => t >= 0), pid: r[3], html: `${r[3] ? `<b>${LP_pl(r[3])}</b>: ` : ""}${esc(words)}`, text: (r[3] ? LP_name(r[3]) + " " : "") + words });
		}
		for (const [n, x] of (mv.inj || []).entries()) { const what = typeof x[4] === "number" ? (LP_A() ? LP_A().INJ[x[4]] : "") : x[4]; out.push({ id: 1e7 + n, day: x[1], kind: "inj", tids: [x[2]].filter((t) => t >= 0), pid: x[0], html: `<b>${LP_pl(x[0])}</b>: hurt (${esc(what || "injury")}), expected to miss about ${x[3]} game${x[3] === 1 ? "" : "s"}`, text: LP_name(x[0]) + " " + (what || "") }); }
		return out;
	});
}
function LP_movesBody(S, t, k) {
	const A = LP_A(), mv = A ? LP_try("moves " + S, () => A.moves(S)) : null; if (mv === undefined) return LP_wait();
	if (!mv) return LP_say(`No moves are kept for ${esc(seasonName(S))}. The game keeps every move from the season its records start.`);
	const all = LP_moveItems(S, mv), rows = all.filter((x) => (k === "all" ? x.kind !== "inj" : x.kind === k) && (t === "all" || x.tids.includes(+t)));
	const cols = [{ k: "when", t: "Newest first", dir: -1, cls: "lp-wrap", sv: (r) => r.day * 1e8 + r.id, html: (r) => `${r.html}<span class="sub">${esc(LP_day(r.day))}</span>` }, { k: "t", t: "Team", sort: false, cls: "lp-tms", html: (r) => r.tids.map((x) => LP_tl(x, S)).join("<br>") }];
	const part = mv.part ? `Moves and injuries of ${esc(seasonName(S))} are kept only from the day the game started keeping them.` : "";
	return `<section>${tbl({ id: "lp-moves", cols, rows, sort: "when", dir: -1, find: (r) => r.text, findWord: "Find a player or team", empty: k === "inj" ? "No injuries are kept for this choice." : "No moves for this choice." })}<p class="note">${esc(seasonName(S))} from its first day to the eve of the next season: the draft and the summer after it count in it. Newest first.${part ? " " + part : ""}</p></section>`;
}
addPage({ id: "league/moves", nav: "moves", name: "Transactions", chip: "Moves", ord: 50, hint: "Every trade, signing, release, re-signing, draft pick and retirement, any season", words: "transactions moves trades signings releases waived re-signed extensions retirements log",
	pickers: () => { const S = LP_sOf("league/moves"); return [LP_sPick(), { pick: "team", all: "All teams", arrows: false, opts: () => [["all", "All teams"], ...G.teams.map((t) => [t.tid, LP_full(LP_team(S, t.tid)), LP_ab(S, t.tid)]).sort((a, b) => (a[1] < b[1] ? -1 : 1))] }, { k: "k", label: "Which moves", opts: LP_TXK, def: "all" }]; },
	also: (P) => [["league/news", "News", { s: P.s }], ["league/drafts", "Draft history", { s: P.s }], ["stats/injuries", "Injuries", { s: P.s }]],
	draw: (P) => LP_movesBody(+P.s, P.t, P.k) });

/* ---------- League > News, any season ----------
   The season's kept news (ARCH.news(S): the snapshot's lines, this season's as they come), newest first, names linked,
   with Home's filter chips (k, a hidden picker so it rides in the address). Injury lines are not kept with the news;
   Injuries lists the season's injuries from its moves (ARCH.moves(S).inj). */
const LP_NF = [["", "All"], ["trade", "Trades"], ["sign", "Signings"], ["inj", "Injuries"], ["big", "Big games"]];
const LP_NRX = { trade: /^Trade|offer for/, sign: /sign|draft|Expansion/i, big: /scores \d|triple-double|All-Star|Achievement|title|retires|lottery|deadline/ };
function LP_newsBody(S, k) {
	const A = LP_A(); let rows;
	if (k === "inj") {
		const mv = A ? LP_try("moves " + S, () => A.moves(S)) : null; if (mv === undefined) return LP_wait();
		rows = mv ? LP_moveItems(S, mv).filter((x) => x.kind === "inj").map((x, i) => ({ i: x.day * 1e4 + i, html: `${x.tids.map((t) => LP_tl(t, S)).join(" ")} ${x.html} <span class="mute">· ${esc(LP_day(x.day))}</span>`, text: x.text })) : [];
	} else {
		const lines = A ? LP_try("news " + S, () => A.news(S)) : S === G.season ? G.news.filter((n) => n.s === S).map((n) => n.t).reverse() : null; if (lines === undefined) return LP_wait();
		if (!lines) return LP_say(`No news is kept for ${esc(seasonName(S))}.`);
		rows = lines.map((t, i) => ({ i, t })).filter((x) => !k || (LP_NRX[k] && LP_NRX[k].test(x.t))).map((x) => ({ i: x.i, html: PG_linkText(x.t), text: x.t }));
	}
	const chips = `<div class="chips sw">${LP_NF.map(([v, l]) => `<button class="chip" aria-pressed="${(k || "") === v}" data-a="lpnews" data-k="${v}">${l}</button>`).join("")}</div>`;
	return `<section>${chips}${tbl({ id: "lp-news", cols: [{ k: "i", t: "Newest first", dir: -1, sv: (r) => r.i, cls: "lp-wrap", html: (r) => r.html }], rows, sort: "i", dir: -1, find: (r) => r.text, findWord: "Find words in the news", empty: S === G.season ? "Nothing yet." : "Nothing of this kind was kept." })}<p class="note">${k === "inj" ? "Every injury of the season, from its moves." : "The season's news as it was kept, newest first (up to 400 lines a season; injuries are under Injuries)."}</p></section>`;
}
ACTS.lpnews = (d) => { PG_set("league/news", "k", d.k || ""); UI.keepScroll = true; };
addPage({ id: "league/news", nav: "news", name: "News", ord: 84, chipWhen: () => false, hint: "The league's news of any season, by kind", words: "news headlines stories past season feed",
	pickers: () => [LP_sPick(), { k: "k", hide: true, opts: LP_NF.map(([v, l]) => [v, l]), def: "" }],
	also: (P) => [["league/moves", "Transactions", { s: P.s }], ["league/seasons", "The season", { s: P.s }], ["stats/games", "Big games", { s: P.s }]],
	draw: (P) => LP_newsBody(+P.s, P.k) });

/* ---------- League > Head-to-head ----------
   Team t, season s ("all" or one), opponent o (hidden: chosen by tapping a row). All seasons: the regular season from
   G.h2h (kept since the league began, the same count as the team's results pop-up), playoff games from the archive
   (ARCH.h2h, from the season its records start), series from G.poHist (as the rivals card and the results pop-up).
   One season: that season's record from ARCH.h2h(t).vs[o].by (the season under way included). */
function LP_pair(a, b) { const lo = Math.min(a, b), r = (G.h2h || {})[lo + "_" + Math.max(a, b)] || [0, 0]; return lo === a ? r.slice() : [r[1], r[0]]; }
function LP_seriesOf(t, o, S) { const out = [0, 0]; for (const r of LP_poHist()) { if (S != null && r[0] !== S) continue; if (r[2] === t && r[3] === o) out[0]++; else if (r[2] === o && r[3] === t) out[1]++; } return out; }
function LP_h2hAll(t) { const A = LP_A(); if (!A) return null; const h = LP_try("head-to-head", () => A.h2h(t)); return h; }
function LP_h2hBody(P) {
	const t = +P.t, S = P.s === "all" ? null : +P.s, o = P.o === "" || P.o == null ? null : +P.o, H = LP_h2hAll(t);
	if (H === undefined) return LP_wait();
	const by = (x) => (H && H.vs && H.vs[x] ? H.vs[x] : { r: [0, 0], p: [0, 0], by: [] }), inS = (x) => by(x).by.find((y) => y[0] === S) || [S, 0, 0, 0, 0];
	const back = `<p class="lp-more"><button class="lk" data-a="lph2h" data-o="">‹ Every opponent</button></p>`, utid = G.userTid;
	if (o != null && G.teams[o] && o !== t) {
		const nameO = LP_full(LP_team(S || G.season, o)), nameT = LP_team(S || G.season, t).ab;
		if (S == null) {
			const rows = by(o).by.map((y) => ({ s: y[0], w: y[1], l: y[2], pw: y[3], pl: y[4], ser: LP_seriesOf(t, o, y[0]) })).reverse();
			const reg = LP_pair(t, o), pg = by(o).p, ser = LP_seriesOf(t, o);
			const cols = [{ k: "s", t: "Season", dir: -1, sv: (r) => r.s, html: (r) => seasonName(r.s) }, { k: "w", t: "Regular", v: (r) => LP_pct(r.w, r.l), fmt: (x, r) => (r.w + r.l ? LP_rec2(r.w, r.l) : "–"), tip: "Regular-season games" }, { k: "p", t: "Playoffs", v: (r) => (r.pw + r.pl ? LP_pct(r.pw, r.pl) : null), fmt: (x, r) => LP_rec2(r.pw, r.pl), tip: "Playoff games" }, { k: "ser", t: "Series", v: (r) => (r.ser[0] + r.ser[1] ? r.ser[0] : null), fmt: (x, r) => (r.ser[0] ? "Won" : "Lost"), tip: "Their playoff series that season" }];
			return `<section>${back}<h2 class="d">${esc(nameT)} against the ${esc(nameO)}</h2><div class="kv"><div><b>${LP_rec2(reg[0], reg[1])}</b><span>Regular season</span></div><div><b>${LP_rec2(pg[0], pg[1])}</b><span>Playoff games</span></div><div><b>${LP_rec2(ser[0], ser[1])}</b><span>Series</span></div></div>${tbl({ id: "lp-h2h-pair", cols, rows, sort: "s", dir: -1, find: false, tap: (r) => ({ a: "lph2h", s: r.s, o }), empty: "No games between them are kept yet." })}<p class="note">Tap a season for its games. The regular season counts every game since the league began${G.poHist && G.poHist.since ? ", series from " + seasonName(G.poHist.since) : ""}; playoff games and each season's record count from the season the game's full records start.</p></section>`;
		}
		const g = LP_games(S); if (g === undefined) return LP_wait();
		const rec = S === G.season ? null : LP_rec(S) || null, nbSet = S < G.season - 1 ? LP_nbSet(S) : null;
		const games = (g || []).filter((x) => (x.h === t && x.a === o) || (x.h === o && x.a === t));
		const y = inS(o), ser = LP_seriesOf(t, o, S);
		return `<section>${back}<h2 class="d">${esc(nameT)} against the ${esc(nameO)} <small>${esc(seasonName(S))}</small></h2><p class="note">Regular season ${LP_rec2(y[1], y[2])}${y[3] + y[4] ? `, playoff games ${LP_rec2(y[3], y[4])} (${ser[0] ? "won" : "lost"} the series)` : ""}.</p>${games.length ? `<div class="list">${games.map((x) => { const us = x.h === t ? x.hs : x.as, them = x.h === t ? x.as : x.hs; return LP_gameLine(S, x, rec, nbSet, `${us > them ? "Won" : "Lost"}, ${x.h === t ? "home" : "away"}`); }).join("")}</div>` : `<p class="mute">${g ? "They did not meet that season." : "The games of that season were not kept."}</p>`}</section>`;
	}
	const rows = G.teams.filter((x) => x.tid !== t).map((x) => { const b = by(x.tid), y = S == null ? null : inS(x.tid), reg = S == null ? LP_pair(t, x.tid) : [y[1], y[2]], pg = S == null ? b.p : [y[3], y[4]], ser = LP_seriesOf(t, x.tid, S); return { o: x.tid, reg, pg, ser }; });
	const cols = [{ k: "o", t: "Opponent", text: true, sv: (r) => LP_ab(S || G.season, r.o), html: (r) => LP_tchip(S || G.season, r.o, null) }, { k: "reg", t: "Regular", v: (r) => (r.reg[0] + r.reg[1] ? LP_pct(r.reg[0], r.reg[1]) : null), fmt: (x, r) => LP_rec2(r.reg[0], r.reg[1]), tip: "Regular-season games: wins and losses" }, { k: "pg", t: "Playoffs", v: (r) => (r.pg[0] + r.pg[1] ? LP_pct(r.pg[0], r.pg[1]) : null), fmt: (x, r) => LP_rec2(r.pg[0], r.pg[1]), tip: "Playoff games: wins and losses" }, { k: "ser", t: "Series", v: (r) => (r.ser[0] + r.ser[1] ? r.ser[0] - r.ser[1] / 100 : null), fmt: (x, r) => LP_rec2(r.ser[0], r.ser[1]), tip: "Playoff series won and lost" }];
	const tot = rows.reduce((a, r) => [a[0] + r.reg[0], a[1] + r.reg[1], a[2] + r.pg[0], a[3] + r.pg[1], a[4] + r.ser[0], a[5] + r.ser[1]], [0, 0, 0, 0, 0, 0]);
	return `<section><p class="note">${esc(LP_full(LP_team(S || G.season, t)))}${S == null ? ", every season" : ", " + esc(seasonName(S))}: ${LP_rec2(tot[0], tot[1])} in the regular season, ${LP_rec2(tot[2], tot[3])} in playoff games, ${LP_rec2(tot[4], tot[5])} in series.</p>${tbl({ id: "lp-h2h", cols, rows, sort: "o", dir: 1, find: false, pager: false, tap: (r) => ({ a: "lph2h", o: r.o }), tint: (r) => (r.o === utid ? "me" : "") })}<p class="note">Tap an opponent for ${S == null ? "each season against them" : "the games between them"}. ${S == null ? `The regular season counts every game since the league began; playoff games count from the season the game's full records start${G.poHist && G.poHist.since ? ", series from " + seasonName(G.poHist.since) : ""}.` : ""}</p></section>`;
}
// An opponent (or a season against him) opens as a step of its own, so Back returns to where the tap was made. "Every
// opponent" steps back when the list is the entry right under this one (history.state.i, the router's serial, one more
// than the list's), else it shows the list in place.
ACTS.lph2h = (d) => {
	const hasS = d.s != null && d.s !== "", o = d.o == null ? "" : d.o, st = typeof history !== "undefined" ? history.state : null;
	if (o === "" && !hasS) { if (st && st.hg === 1 && !st.o && LP.h2hI != null && st.i === LP.h2hI + 1) { LP.h2hI = null; history.back(); return false; } PG_set("league/h2h", "o", ""); UI.keepScroll = false; return; }
	const cur = LP_q("league/h2h").o; if (cur == null || cur === "") LP.h2hI = st && st.hg === 1 ? st.i : null;
	go("league/h2h", hasS ? { o, s: +d.s } : { o }, { quiet: true, push: true });
};
addPage({ id: "league/h2h", nav: "h2h", name: "Head-to-head", ord: 86, chipWhen: () => false, hint: "Any team against every other: games and playoff series, by season or all time", words: "head to head versus against rivals series record matchup",
	pickers: () => [{ pick: "team", def: G.userTid }, { pick: "season", opts: () => [["all", "Every season"], ...PG_seasons().map((s) => [s, seasonName(s)])], def: "all" }, { k: "o", hide: true, opts: () => [["", "Every opponent"], ...G.teams.map((t) => [t.tid, t.ab])], def: "" }],
	also: (P) => [["league/standings", "Standings", P.s === "all" ? {} : { s: P.s }], ["league/playoffs", "Playoffs", P.s === "all" ? {} : { s: P.s }], ["league/power", "Power rankings"]],
	draw: (P) => LP_h2hBody(P) });

/* ---------- League > League money ----------
   This season: every team's payroll (payroll(): contracts and dead money), cap room or how far over, the distance to
   the tax line, players under contract, money already committed to next season, the biggest contract. Computer teams
   keep no revenue, attendance or profit, so none is shown for them (your own is on Office › Money). A past season: the
   salaries on each team at its end (ARCH.ratings(S).P), and your own money that season (ar-s fin). */
function LP_moneyBody(S) {
	const utid = LP_user(S, null), cap = opt("cap"), tax = TAXL(), noCap = typeof capFree === "function" && capFree();
	if (S === G.season) {
		const ny = capYear() + 1, rows = G.teams.map((t) => { const ps = roster(t.tid), top = ps.slice().sort((a, b) => b.sal - a.sal)[0]; return { tid: t.tid, t, pay: payroll(t.tid), n: ps.length, next: committed(ny, t.tid), top }; });
		const cols = [{ k: "t", t: "Team", text: true, sv: (r) => r.t.ab, html: (r) => `<span class="team">${badge(r.t, 22)}<span>${esc(r.t.ab)}</span></span>` }, { k: "pay", t: "Payroll", v: (r) => r.pay, fmt: (v) => money(v) },
			...(noCap ? [] : [{ k: "room", t: "Room", v: (r) => cap - r.pay, fmt: (v) => (v >= 0 ? money(v) : `<span class="bad">${money(v)}</span>`), tip: "Cap room; below zero, how far over the cap" }]),
			...(tax < 1e8 ? [{ k: "tax", t: "To tax", v: (r) => tax - r.pay, fmt: (v) => (v >= 0 ? money(v) : `<span class="bad">over by ${money(-v)}</span>`), tip: "How far below the luxury tax line" }] : []),
			{ k: "n", t: "Players", v: (r) => r.n }, { k: "next", t: seasonName(ny), v: (r) => r.next, fmt: (v) => money(v), tip: "Already committed to next season" },
			{ k: "top", t: "Biggest contract", sort: false, cls: "sp-l", html: (r) => (r.top ? `<span class="nm">${LP_pl(r.top.id, r.top.n)}</span><span class="sub">${money(r.top.sal)} a year to ${r.top.exp}</span>` : "–") }];
		const f = G.fin && G.fin.cur ? G.fin : null;
		return `<section><p class="note">${noCap ? "This league has no salary cap" : `The cap is ${money(cap)}${opt("capType") === "hard" ? " (a hard cap)" : ""}`}${tax < 1e8 ? `; the luxury tax starts at ${money(tax)}` : "; there is no luxury tax"}. Payroll counts every contract and money still owed to released players, for ${seasonName(capYear())}.${noCap ? "" : " Room is what is left under the cap (in red, how far over it)."}${tax < 1e8 ? " To tax is how far below the tax line." : ""} The last two columns are money already promised for next season and each team's biggest contract.</p>${tbl({ id: "lp-money", cols, rows, sort: "pay", dir: -1, find: false, tap: (r) => ({ a: "viewteam", tid: r.tid }), tint: (r) => (r.tid === utid ? "me" : "") })}<p class="note">Computer teams keep no books the game shows: revenue, crowds and profit are kept for your team only${f ? `, on ${pglink("office/money", "Office › Money")}` : ""}.</p></section>`;
	}
	const A = LP_A(), q = A ? LP_try("ratings " + S, () => A.ratings(S)) : null, rec = LP_rec(S); if (q === undefined || rec === undefined) return LP_wait();
	if (!q || !q.P) return LP_say(`No salaries are kept for ${esc(seasonName(S))}.`);
	const sums = LP_memo(q, "pay", () => { const m = new Map(); for (const r of q.P) { if (r[1] < 0 || r.length < 7 || r[5] < 0) continue; const x = m.get(r[1]) || { pay: 0, n: 0, top: null }; x.pay += r[5] / 10; x.n++; if (!x.top || r[5] > x.top[5]) x.top = r; m.set(r[1], x); } return m; });
	if (!sums.size) return LP_say(`Salaries were not kept for ${esc(seasonName(S))}: this season was rebuilt from an older save.`);
	const rows = G.teams.filter((t) => sums.has(t.tid)).map((t) => Object.assign({ tid: t.tid, t: LP_team(S, t.tid, rec) }, sums.get(t.tid)));
	const cols = [{ k: "t", t: "Team", text: true, sv: (r) => r.t.ab, html: (r) => `<span class="team">${badge(r.t, 22)}<span>${esc(r.t.ab)}</span></span>` }, { k: "pay", t: "Payroll", v: (r) => r.pay, fmt: (v) => money(v), tip: "The salaries of its players at the season's end" }, { k: "n", t: "Players", v: (r) => r.n }, { k: "top", t: "Biggest contract", sort: false, cls: "sp-l", html: (r) => `<span class="nm">${LP_pl(r.top[0])}</span><span class="sub">${money(r.top[5] / 10)} a year to ${r.top[6]}</span>` }];
	const u = rec && rec.fin, ut = rec && rec.user ? rec.user[0] : utid;
	return `<section>${u ? `<p class="note">Your team that season (${esc(LP_ab(S, ut))}): ${money(u[0])} in, ${money(u[1])} out${u[2] > 0 ? `, ${money(u[2])} of it luxury tax` : ""}; cash at the end ${money(u[3])}.</p>` : ""}${tbl({ id: "lp-money-past", cols, rows, sort: "pay", dir: -1, find: false, tap: (r) => ({ a: "viewteam", tid: r.tid, s: S }), tint: (r) => (r.tid === ut ? "me" : "") })}<p class="note">Payrolls of ${esc(seasonName(S))} as they stood at its end: the salaries of the players on each team then. Money owed to released players and the cap of that season were not kept.</p></section>`;
}
addPage({ id: "league/money", nav: "leaguemoney", name: "League money", ord: 88, chipWhen: () => false, hint: "Every team's payroll, cap room and the luxury tax line", words: "payroll salary salaries cap room luxury tax spending contracts money teams",
	pickers: () => [LP_sPick()],
	also: [["office/money", "Your money"], ["league/power", "Power rankings"], ["players/fa", "Free agents"]],
	draw: (P) => LP_moneyBody(+P.s) });

Object.assign(window.HG, { LP, LP_seasonLink, LP_h2hLink, LP_series, LP_games, LP_stand, LP_awards });
