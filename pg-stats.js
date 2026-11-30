// The Stats pages (Stage 29): Player stats, Player ratings and the pages built on them. notes/stage-29-stats-pages.md
// has the design and every function other files may call. Loaded right after archive.js.
"use strict";

/* ---------- Stats > Player stats and Player ratings ----------
   The current season comes straight from the league (p.s, or p.ls in the offseason; p.ps for the playoffs). Other
   seasons come from the archive when it is there (PG_archSeason); until then the season picker lists only this one. */
const PG_VIEWS = [["pg", "Per game"], ["tot", "Totals"], ["p36", "Per 36 minutes"], ["adv", "Advanced"]];
// Are there playoff numbers for the season the page is on (this season: from the league; another: from the archive)?
function PG_hasPO() {
	const s = +((PG_Q["stats/players"] || {}).s || G.season);
	if (s === G.season || !PG_seasons().includes(s)) return G.players.some((p) => p.ps && p.ps[0] > 0);
	try { const A = PG_arch(), T = A && typeof A.players === "function" ? A.players(s) : null; return !!(T && T.O && T.O.length); } catch (e) { return false; }
}
function PG_statCols(v, A) {
	const per = (i) => (s) => s[i] / s[0], q8 = (s, x) => (s[1] >= 8 * s[0] ? x : null), c = (k, t, f, dp, tip) => ({ k, t, v: (r) => f(r.s), dp, tip });
	const name = { k: "name", t: "Player", text: true, sv: (r) => r.n, html: (r, n) => `<span class="nm">${plink(r.id, n + ". " + r.n)}</span><span class="sub">${r.tid >= 0 ? tlink(r.tid, r.ab, r.sea) : esc(r.ab)}${r.pos ? " · " + esc(r.pos) : ""}</span>` };
	const gp = c("gp", "GP", (s) => s[0], 0, "Games played"), min = c("min", "Min", per(1), 1, "Minutes a game");
	if (v === "tot") return [name, gp, c("tmin", "Min", (s) => Math.round(s[1]), 0, "Minutes"), c("tpts", "Pts", (s) => s[2], 0, "Points"), c("treb", "Reb", (s) => s[3], 0, "Rebounds"), c("torb", "OReb", (s) => s[13], 0, "Offensive rebounds"), c("tast", "Ast", (s) => s[4], 0, "Assists"), c("tstl", "Stl", (s) => s[5], 0, "Steals"), c("tblk", "Blk", (s) => s[6], 0, "Blocks"),
		c("tfgm", "FGM", (s) => s[8], 0, "Shots made"), c("tfga", "FGA", (s) => s[9], 0, "Shots taken"), c("ttpm", "3PM", (s) => s[7], 0, "Threes made"), c("ttpa", "3PA", (s) => s[10], 0, "Threes taken"), c("tftm", "FTM", (s) => s[11], 0, "Free throws made"), c("tfta", "FTA", (s) => s[12], 0, "Free throws taken"), c("ttov", "TO", (s) => s[14], 0, "Turnovers"), c("tpf", "PF", (s) => s[15], 0, "Fouls"), c("tpm", "+/−", (s) => s[16], 0, "Team's points margin while he played")];
	if (v === "p36") return [name, gp, min, ...[["pts", "Pts", 2, "Points"], ["reb", "Reb", 3, "Rebounds"], ["ast", "Ast", 4, "Assists"], ["stl", "Stl", 5, "Steals"], ["blk", "Blk", 6, "Blocks"], ["tpm", "3PM", 7, "Threes made"], ["tov", "TO", 14, "Turnovers"], ["pf", "PF", 15, "Fouls"]].map(([k, t, i, tip]) => c(k, t, (s) => q8(s, 36 * s[i] / s[1]), 1, tip + " per 36 minutes"))];
	if (v === "adv") return [name, gp, min, c("per", "PER", (s) => q8(s, ADV.per(s, A)), 1, "All-round production per minute; 15 is the league average"), c("ewa", "EWA", (s) => ADV.ewa(s, A), 1, "Wins added over a bench-level player"), c("ts", "TS%", (s) => q8(s, ADV.ts(s)), 1, "True shooting"), c("efg", "eFG%", (s) => q8(s, ADV.efg(s)), 1, "Shooting with threes counted one and a half times"), c("usg", "USG%", (s) => q8(s, ADV.usg(s, A)), 1, "Share of the team's plays he uses"),
		c("astp", "AST%", (s) => q8(s, ADV.ast(s, A)), 1, "Share of teammates' baskets he assists"), c("rebp", "REB%", (s) => q8(s, ADV.reb(s, A)), 1, "Share of rebounds he takes"), c("stlp", "STL%", (s) => q8(s, ADV.stl(s, A)), 1, "Share of opponents' plays he ends with a steal"), c("blkp", "BLK%", (s) => q8(s, ADV.blk(s, A)), 1, "Share of opponents' two-point shots he blocks"), c("tovp", "TOV%", (s) => q8(s, ADV.tov(s)), 1, "Turnovers per 100 plays")];
	return [name, gp, min, c("pts", "Pts", per(2), 1, "Points a game"), c("reb", "Reb", per(3), 1, "Rebounds"), c("ast", "Ast", per(4), 1, "Assists"), c("stl", "Stl", per(5), 1, "Steals"), c("blk", "Blk", per(6), 1, "Blocks"), c("tpm", "3PM", per(7), 1, "Threes made"), c("tov", "TO", per(14), 1, "Turnovers"), c("pm", "+/−", per(16), 1, "Team's points margin while he played"),
		c("fgp", "FG%", (s) => (s[9] >= 3 * s[0] ? 100 * s[8] / s[9] : null), 1, "Shots made, of shots taken"), c("tpp", "3P%", (s) => (s[10] >= s[0] ? 100 * s[7] / s[10] : null), 1, "Threes made, of threes taken"), c("ftp", "FT%", (s) => (s[12] >= 1.5 * s[0] ? 100 * s[11] / s[12] : null), 1, "Free throws made"), c("ts", "TS%", (s) => (s[9] >= 3 * s[0] ? 100 * s[2] / (2 * (s[9] + .44 * s[12])) : null), 1, "True shooting"), c("eff", "Eff", (s) => (s[2] + s[3] + s[4] + s[5] + s[6] - (s[9] - s[8]) - (s[12] - s[11]) - s[14]) / s[0], 1, "The box score added up, minus misses and turnovers")];
}
// This season's rows: everyone with a game, [{ id, n, pos, tid, ab, s, p }].
function PG_statRows(po) {
	const st = (p) => (po ? p.ps : off() && p.ls ? p.ls : p.s), out = [];
	for (const p of G.players) { const s = st(p); if (p.tid < -1 || !s || !(s[0] > 0)) continue; out.push({ id: p.id, n: p.n, pos: p.pos, tid: p.tid, ab: p.tid >= 0 ? team(p.tid).ab : "FA", s, p, rook: p.dy === G.season - 1 }); }
	return out;
}
addPage({ id: "stats/players", nav: "leaders", name: "Player stats", ord: 0, hint: "Every player's numbers: tap a column to sort", words: "stats leaders points rebounds assists scoring per game totals",
	pickers: () => ["season", { pick: "team", all: "All teams", arrows: false }, { pick: "phase", opts: PG_hasPO() ? [["r", "Regular season"], ["p", "Playoffs"]] : [["r", "Regular season"]] }, { pick: "view", opts: PG_VIEWS, def: "pg" },
		{ k: "w", label: "Which players", opts: [["q", "Regulars"], ["all", "Everyone"], ["rook", "Rookies"], ["watch", "Watch list"]], def: "q" }],
	also: [["stats/ratings", "Player ratings"], ["league/standings", "Standings"], ["league/teams", "Team stats"], ["league/awards"]],
	draw: (P) => {
		const past = +P.s !== G.season, po = P.ph === "p", old = past ? PG_archRows(+P.s, po, P.t) : null;
		if (past && !old.rows) return `<section><p class="${old.wait ? "note" : "mute"}">${old.wait ? "Loading…" : `Nothing is kept for ${esc(seasonName(+P.s))}.`}</p></section>`;
		const all = past ? old.rows : PG_statRows(po), A = P.v === "adv" ? advCtx(past ? old.all : G.players.map((p) => (po ? p.ps || Z() : off() && p.ls ? p.ls : p.s))) : null;
		const games = (r) => (past ? old.games : off() || r.tid < 0 ? NG() : team(r.tid).w + team(r.tid).l), reg = P.w === "q" && P.t === "all" && !po;
		const rows = all.filter((r) => (past || P.t === "all" || r.tid === +P.t) && (P.w === "rook" ? r.rook : P.w === "watch" ? !!(r.p && r.p.w) : !reg || r.s[0] >= Math.max(1, .6 * games(r))));
		const note = (reg ? "Regulars have played in 60% of their team's games. " : "") + (P.v === "adv" ? "PER rates all-round production per minute, with 15 as the league average. EWA estimates wins added over a bench-level player. USG% is the share of team plays a player uses. Rates need 8 minutes a game." : P.v === "p36" ? "What each player produces per 36 minutes on the floor. Needs 8 minutes a game." : P.v === "tot" ? "Season totals." : "TS% is true shooting; Eff adds up the box score, minus misses and turnovers.");
		return `<section>${tbl({ id: "pstats-" + P.v, qid: "pstats", cols: PG_statCols(P.v, A), rows, sort: P.v === "adv" ? "per" : P.v === "tot" ? "tpts" : "pts", findWord: "Find a player", tap: (r) => (PG_can(r.id) ? { a: "player", id: r.id } : null), tint: (r) => (r.hof ? "hof" : r.tid === G.userTid ? "me" : ""), empty: past ? "Nobody here that season." : po ? "No playoff games have been played yet." : P.w === "watch" ? "Nobody on your watch list has played yet. Open a player and tap Watch to add him." : "No games played yet." })}<p class="note">Tap a column to sort; tap it again to turn the order round. ${note}${past && old.note ? " " + esc(old.note) : ""}</p></section>`;
	} });
addNav({ id: "stats-tot", area: "stats", ord: 1, label: "Season totals", hint: "Total points, rebounds and the rest, instead of per game", words: "totals sum whole season", to: { page: "stats/players", q: { v: "tot" } } });
addNav({ id: "stats-p36", area: "stats", ord: 2, label: "Stats per 36 minutes", words: "per 36 rate", to: { page: "stats/players", q: { v: "p36" } } });
addNav({ id: "stats-adv", area: "stats", ord: 3, label: "Advanced stats", hint: "PER, true shooting, usage and more", words: "per ewa ts efg usg advanced efficiency", to: { page: "stats/players", q: { v: "adv" } } });
const PG_RAT = [["cre", "Cre", 0, "Shot creation"], ["ins", "Ins", 7, "Inside scoring"], ["tp", "3pt", 8, "Three-point shot"], ["ft", "FT", 9, "Free throws"], ["pas", "Pas", 2, "Passing"], ["hnd", "Hnd", 10, "Ball security"], ["orb", "OReb", 11, "Offensive rebounding"], ["drb", "DReb", 12, "Defensive rebounding"], ["def", "Def", 4, "Defense"], ["rim", "Rim", 13, "Rim protection"], ["stl", "Stl", 14, "Steals"], ["sta", "Sta", 5, "Stamina"]];
addPage({ id: "stats/ratings", nav: "stats-rat", name: "Player ratings", ord: 10, hint: "Every player's ratings; type a name to find him", words: "overall potential ovr pot ratings skills find player search",
	pickers: () => [{ pick: "team", all: "All teams", arrows: false }, { k: "w", label: "Which players", opts: [["any", "Everyone"], ["team", "On a team"], ["fa", "Free agents"], ["pro", "Draft prospects"], ["rook", "Rookies"], ["watch", "Watch list"]], def: "any" }],
	also: [["stats/players", "Player stats"], ["players/fa", "Free agents"], ["players/draft"]],
	draw: (P) => {
		const plus = off() ? 1 : 0, rows = G.players.filter((p) => p.tid >= -2 && (P.t === "all" || p.tid === +P.t) && (P.w === "fa" ? p.tid === -1 : P.w === "pro" ? p.tid === -2 : P.w === "rook" ? p.tid >= 0 && p.dy === G.season - 1 : P.w === "watch" ? !!p.w : P.w === "any" ? true : p.tid >= 0));
		const cols = [{ k: "name", t: "Player", text: true, sv: (p) => p.n, html: (p, n) => `<span class="nm">${plink(p.id, n + ". " + p.n)}</span><span class="sub">${p.tid >= 0 ? tlink(p.tid) : p.tid === -1 ? "Free agent" : "Prospect"} · ${esc(p.pos)}</span>` },
			{ k: "ovr", t: "Ovr", v: (p) => p.ovr, tip: "Overall" }, { k: "pot", t: "Pot", v: (p) => p.pot, tip: "Potential" }, { k: "age", t: "Age", v: (p) => age(p) + plus }, ...PG_RAT.map(([k, t, i, tip]) => ({ k, t, v: (p) => p.r[i], tip }))];
		return `<section>${tbl({ id: "pratings", cols, rows, sort: "ovr", findWord: "Find a player by name", tap: (p) => ({ a: "player", id: p.id }), tint: (p) => (p.tid === G.userTid ? "me" : ""), empty: P.w === "watch" ? "Your watch list is empty. Open a player and tap Watch to add him." : "Nobody here." })}<p class="note">Tap a column to sort. ${PG_RAT.map((x) => x[3].toLowerCase()).join(", ")}.</p></section>`;
	} });
// A season that is not the one being played: its rows from the archive, in the shape of PG_statRows. A player traded
// that season has one row for each team in the archive: with every team shown he is one row, his season's total, under
// the last team he played for; with one team chosen, his row for that team. { rows, all (every line, for the advanced
// numbers), games, note } or { wait } while it is read, { } when nothing is kept.
function PG_archRows(S, po, t) {
	const A = PG_arch(); if (!A || typeof A.players !== "function") return {};
	let T; try { T = A.players(S); } catch (e) { featureFailed("archive players " + S, e); return {}; }
	if (T === undefined) return { wait: true }; if (!T) return {};
	const src = (po ? T.O : T.R) || [], who = (id) => { try { return (typeof A.who === "function" && A.who(id)) || null; } catch (e) { return null; } }, ab = (tid) => { try { return tid >= 0 && typeof A.ab === "function" ? A.ab(S, tid) : ""; } catch (e) { return ""; } };
	const by = new Map(); for (const r of src) { if (!by.has(r[0])) by.set(r[0], []); by.get(r[0]).push(r); }
	const rows = [], all = []; let games = 0;
	for (const [pid, rs] of by) {
		const tot = Array(17).fill(0); for (const r of rs) for (let k = 0; k < 17; k++) tot[k] += r[3 + k] || 0;
		all.push(tot); if (tot[0] > games) games = tot[0];
		const mine = t === "all" ? rs[rs.length - 1] : rs.find((r) => r[1] === +t); if (!mine) continue;
		const s = t === "all" ? tot : mine.slice(3, 20); if (!(s[0] > 0)) continue;
		const w = who(pid), tid = mine[1];
		rows.push({ id: pid, n: w ? w.n : "Player " + pid, pos: w ? w.pos || "" : "", tid, sea: S, ab: ab(tid) || "–", s, p: byId(pid) || null, hof: !!(w && w.hof), rook: !!(w && w.first === S && w.dy === S - 1) });
	}
	let note = ""; try { if (T.part && typeof A.keptLine === "function") note = A.keptLine() || ""; } catch (e) { note = ""; }
	return { rows, all, games: Math.min(games, NG()), note };
}
