// Stage 30: the Players pages (notes/stage-30-player-pages.md). The player's own page, for anyone who ever played in
// the league (on a team, a free agent, a draft prospect, retired, out of the league, never drafted), in sections; All
// players; the Hall of Fame; the watch list; Compare; the trade screen's choice of the other team; the free-agent list.
// Built on the archive (ARCH, archive.js) and the shell's kit (pages.js). Loaded after archive.js. Private names start
// with PP_. Nothing here is saved in the league: the page's state is the pop-up's own fields and the shell's pickers.
"use strict";

/* ---------- small helpers ---------- */
const PP = { adv: new Map(), all: null, allKey: "", hof: null, hofKey: "", nb: new Map(), tw: null };
on("load", () => { PP.adv.clear(); PP.all = null; PP.allKey = ""; PP.hof = null; PP.hofKey = ""; PP.nb.clear(); PP.tw = null; });
const PP_A = () => (typeof ARCH !== "undefined" && ARCH ? ARCH : null);
// An archive call that may not be there or may throw: undefined (being read) is passed on; a failure reads as null.
function PP_ar(f) { const A = PP_A(); if (!A) return null; try { return f(A); } catch (e) { featureFailed("player pages", e); return null; } }
const PP_who = (id) => PP_ar((A) => A.who(id));
const PP_ab = (S, tid) => (tid == null || tid < 0 ? "" : PP_ar((A) => A.ab(S, tid)) || (G.teams[tid] ? G.teams[tid].ab : ""));
const PP_ht = (h) => (h ? `${Math.floor(h / 12)}'${h % 12}"` : "");
const PP_n = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many || one + "s"}`;
const PP_times = (n) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);
// A season's name as a link to that season's page once League > Seasons exists (plain words until then).
const PP_sea = (S) => pglink("league/seasons", seasonName(S), { s: S });
// The stat columns of Stats > Player stats (pages.js, or pg-stats.js after Stage 29), without its name column, so a
// number reads the same here as there.
function PP_statCols(v, A) {
	const f = typeof SP_statCols === "function" ? SP_statCols : typeof PG_statCols === "function" ? PG_statCols : null;
	return f ? f(v, A).filter((c) => c.k !== "name") : [];
}
const PP_VIEWS = [["pg", "Per game"], ["tot", "Totals"], ["p36", "Per 36 minutes"], ["adv", "Advanced"]];
const PP_SECS = [["ov", "Overview"], ["st", "Stats"], ["rt", "Ratings"], ["gm", "Games"], ["mm", "Moves"]];
const PP_secOf = (s) => (s && PP_SECS.some((x) => x[0] === s.sec) ? s.sec : "ov");
// Every rating the game has a name for: [key, short heading, index in the ratings, words].
const PP_RAT = [["cre", "Cre", 0, "Shot creation"], ["ins", "Ins", 7, "Inside scoring"], ["tp", "3pt", 8, "Three-point shot"], ["tpv", "3vol", 1, "Three-point volume"], ["ft", "FT", 9, "Free throws"], ["pas", "Pas", 2, "Passing"], ["hnd", "Hnd", 10, "Ball security"], ["orb", "OReb", 11, "Offensive rebounding"], ["drb", "DReb", 12, "Defensive rebounding"], ["def", "Def", 4, "Defense"], ["rim", "Rim", 13, "Rim protection"], ["stl", "Stl", 14, "Steals"], ["sta", "Sta", 5, "Stamina"], ["vol", "Vol", 16, "Shot volume"], ["line", "Line", 15, "Getting to the line"]];
const PP_BARS = PP_RAT.slice(0, 13); // the bars at the top of the page (shot volume and getting to the line sit with How he plays)
const PP_bar = (l, v) => `<div class="rt"><span>${l}</span><div class="bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div><b>${v}</b></div>`;
// Award labels in the order they matter, and in words a reader knows.
const PP_AWO = ["MVP", "Finals MVP", "Defensive Player of the Year", "Rookie of the Year", "Sixth Man", "Most Improved", "All-League", "All-League 2nd team", "All-League 3rd team", "All-Defensive", "All-Rookie", "All-Star", "All-Star MVP", "Three-Point Contest winner", "Slam Dunk Contest winner", "Front Office of the Year"];
const PP_awName = (l) => (l === "All-League" ? "All-League first team" : l);
// Awards grouped, each with how many times and the seasons ("All-Star, 7 times"), each season a link when its page exists.
function PP_awards(aws) {
	const by = new Map(); for (const [s, l] of aws || []) { if (!by.has(l)) by.set(l, []); by.get(l).push(s); }
	if (!by.size) return "";
	const ord = (l) => { const i = PP_AWO.indexOf(l); return i < 0 ? 99 : i; };
	return `<div class="list pp-aw">${[...by.entries()].sort((a, b) => ord(a[0]) - ord(b[0])).map(([l, ss]) => `<div><span><b>${esc(PP_awName(l))}</b><span class="sub">${ss.slice().sort((a, b) => a - b).map((s) => `<span class="lk-w">${PP_sea(s)}</span>`).join(", ")}</span></span><span class="pp-n">${PP_times(ss.length)}</span></div>`).join("")}</div>`;
}
// What a player is now, in a word or two (All players, the Hall of Fame).
function PP_status(e) {
	if (!e) return "";
	if (e.on) { const p = byId(e.id); return !p ? "" : p.tid >= 0 ? "Playing" : p.tid === -1 ? "Free agent" : "Draft prospect"; }
	if (e.hof) return "Hall of Fame";
	return e.why === 1 ? "Retired" : e.why === 3 ? "Not drafted" : e.why === 4 ? "Not picked" : "Out of the league";
}
// A link that opens a player's page on one section: PP_secLink(412, "st", "his seasons").
function PP_secLink(id, sec, words) { return PG_can(id) ? `<button class="lk" data-a="ppopen" data-id="${+id}" data-k="${esc(sec || "ov")}">${esc(words == null ? "" : words)}</button>` : esc(words == null ? "" : words); }
ACTS.ppopen = (d) => { const id = +d.id; if (!Number.isFinite(id)) return false; UI.sheet = Object.assign({ k: "player", id }, d.k && d.k !== "ov" && PP_SECS.some((x) => x[0] === d.k) ? { sec: d.k } : {}); };

/* ---------- the player's page ----------
   One pop-up for anyone: { k: "player", id, sec }. The top (always shown), one row of section chips, the section. */
SHEETS.player = (s) => PP_page(s);
SHEETS.player.keep = ["sec"]; // the section comes back with a reload and with Back (pages.js PG_shDec)
function PP_page(s) {
	const id = +s.id, p = byId(id), e = PP_who(id);
	if (!p && e === undefined) return '<div class="pp"><h2 class="d">Player</h2><p class="note">Loading…</p></div>';
	if (!p && !e) { const k = PP_ar((A) => A.keptLine()) || ""; return `<div class="pp"><h2 class="d">Player</h2><p class="note">This player is not in the league's records.${k ? " " + esc(k) : ""}</p></div>`; }
	const sec = PP_secOf(s), c = sec === "ov" && p ? null : PP_ar((A) => A.career(id)), body = { ov: PP_ov, st: PP_st, rt: PP_rt, gm: PP_gm, mm: PP_mm }[sec];
	let h = ""; try { h = body(p, e, id, c); } catch (x) { featureFailed("player page " + sec, x); h = '<p class="note">This part of his page could not be shown. Choose another part, or close the page and carry on.</p>'; }
	return `<div class="pp">${p ? PP_cmp(p) : ""}${PP_top(p, e, id, c)}<i class="pp-mark" aria-hidden="true"></i><div class="pp-secs"><div class="chips sw" role="tablist" aria-label="Parts of his page">${PP_SECS.map(([k, l]) => `<button class="chip" role="tab" aria-pressed="${k === sec}" aria-selected="${k === sec}" data-a="ppsec" data-k="${k}">${l}</button>`).join("")}</div></div><div class="pp-body" data-sec="${sec}">${h}</div></div>`;
}
// Another part of his page: the chip row stays under the finger; scrolled past the top, the new part starts at its top.
ACTS.ppsec = (d) => {
	const s = UI.sheet; if (!s || s.k !== "player") return false;
	const k = PP_SECS.some((x) => x[0] === d.k) ? d.k : "ov"; if (PP_secOf(s) === k) return false;
	const n = Object.assign({}, s); if (k === "ov") delete n.sec; else n.sec = k;
	UI.sheet = n; render();
	const sh = $(".sheet"), m = sh && sh.querySelector(".pp-mark"), bar = sh && sh.querySelector(".shbar");
	if (m) { const t0 = sh.getBoundingClientRect().top, at = m.getBoundingClientRect().top - t0 + sh.scrollTop, under = bar ? bar.getBoundingClientRect().bottom - t0 : 0; if (sh.scrollTop > at - under) sh.scrollTop = Math.max(0, at - under); }
	return false;
};

// The top: name and team (or why he left), one line of facts, the buttons that apply now.
function PP_top(p, e, id, c) {
	if (p) {
		const plus = off() ? 1 : 0, t = p.tid >= 0 ? team(p.tid) : null, nS = new Set([...(p.h || []).map((x) => x[0]), ...(p.s && p.s[0] > 0 && !off() ? [G.season] : [])]).size;
		const facts = [esc(p.pos), `age ${age(p) + plus}`, PP_ht(p.hgt), PP_draft(e || {}, p), nS ? `${PP_n(nS, "season")} here` : "",
			t ? `${money(p.sal)} a year through ${seasonName(p.exp)}${p.ext ? `, then ${money(p.ext.sal)} through ${seasonName(p.ext.exp)}` : ""}` : "",
			p.aw ? `${p.aw}× MVP` : "", p.tid >= -1 ? (p.inj ? `out ${p.inj} games${p.injN ? " (" + esc(p.injN) + ")" : ""}` : "healthy") : ""].filter(Boolean);
		const mine = p.tid === G.userTid, b = [`<button class="btn alt" data-a="watch" data-id="${p.id}">${p.w ? "Stop watching" : "Add to watch list"}</button>`, `<button class="btn alt" data-a="cmp" data-id="${p.id}">${UI.cmp === p.id ? "Stop comparing" : "Compare with…"}</button>`];
		if (t && !mine && !tradeShut()) b.push(`<button class="btn alt" data-a="pptrade" data-id="${p.id}">Trade for him</button>`);
		return `<h2 class="d">${esc(p.n)} <small>${t ? tlink(p.tid, t.region) : p.tid === -1 ? "Free agent" : "Draft prospect"}</small></h2><p class="note pp-facts">${facts.join(" · ")}</p><div class="pp-btns">${b.join("")}</div>${mine && G.phase !== "playoffs" ? releaseBtn(p) : ""}`;
	}
	const yrs = e.first && e.last ? (e.first === e.last ? seasonName(e.first) : `${seasonName(e.first)} to ${seasonName(e.last)}`) : "", nS = c ? new Set(c.rs.map((r) => r.s)).size : 0;
	const facts = [esc(e.pos || ""), e.born ? `born ${e.born}` : "", PP_ht(e.hgt), PP_draft(e, null), yrs ? `played ${yrs}${nS ? ` (${PP_n(nS, "season")})` : ""}` : "",
		e.tid >= 0 && e.ab ? `last team ${tlink(e.tid, e.ab, e.last || e.left)}` : "", e.why === 1 && e.born && e.left ? `retired at ${e.left - e.born}` : "", e.hof ? `Hall of Fame, class of ${e.hof}` : "", e.mvp ? `${e.mvp}× MVP` : ""].filter(Boolean);
	return `<h2 class="d">${esc(e.n)} <small>${esc((typeof AR_leftWords === "function" && AR_leftWords(e)) || "No longer in the league")}</small></h2><p class="note pp-facts">${facts.join(" · ")}</p><div class="pp-btns"><button class="btn alt" data-a="pg" data-p="players/compare" data-q="a=${e.id}">Compare with another player</button></div>`;
}
// The draft in words: in this league when he was drafted here, else his real-life pick, else the year he came in.
function PP_draft(e, p) {
	const dp = e.dp || (p && p.dp) || null, slot = p ? (p.slot && p.slot < 61 && !p.gen ? p.slot : 0) : e.slot, dy = p ? p.dy : e.dy;
	if (dp) return `drafted ${ORD(dp[1])} by ${tlink(dp[2], PP_ab(dp[0], dp[2]), dp[0])} in ${dp[0]}`;
	if (slot) return dy ? `drafted in ${dy}, pick ${slot} in real life` : `pick ${slot} in real life`;
	return dy ? `entered ${dy}` : "";
}
// Side by side with the player chosen with Compare with… (UI.cmp), as before: the table, then the Claude button.
function PP_cmp(p) {
	const o = UI.cmp != null && UI.cmp !== p.id ? byId(UI.cmp) : null; if (!o) return "";
	return `<h2 class="d">Side by side</h2>${PP_cmpTable(o, p)}${slot("compare-bottom", o, p)}<p class="note">${pglink("players/compare", "Open both in Compare", { a: o.id, b: p.id })} to choose a season or anyone who ever played.</p>`;
}
// Today's side-by-side table: overall, potential, age, this season's points, rebounds and assists, every rating; the
// better of each pair in bold.
function PP_cmpTable(o, p) {
	const st = (x) => (off() && x.ls ? x.ls : x.s), pgv = (x, k) => (st(x)[0] ? st(x)[k] / st(x)[0] : 0);
	const rows = [["Overall", o.ovr, p.ovr], ["Potential", o.pot, p.pot], ["Age", age(o), age(p), 1], ["Points", pgv(o, 2), pgv(p, 2), 0, 1], ["Rebounds", pgv(o, 3), pgv(p, 3), 0, 1], ["Assists", pgv(o, 4), pgv(p, 4), 0, 1], ...RLAB.map(([l, k]) => [l, o.r[k], p.r[k]])];
	return `<div class="scroll"><table><tr><th></th><th>${esc(o.n)}</th><th>${esc(p.n)}</th></tr>${rows.map(([l, a, b, low, dec]) => { const wa = low ? a < b : a > b, wb = low ? b < a : b > a, f = (v) => (dec ? f1(v) : v); return `<tr><td>${l}</td><td>${wa ? "<b>" : ""}${f(a)}${wa ? "</b>" : ""}</td><td>${wb ? "<b>" : ""}${f(b)}${wb ? "</b>" : ""}</td></tr>`; }).join("")}</table></div>`;
}
// Trade for him: the trade screen with this team chosen and him ticked.
ACTS.pptrade = (d) => {
	const p = byId(+d.id); if (!p || p.tid < 0 || p.tid === G.userTid || tradeShut()) return false;
	UI.tradeTid = p.tid; UI.tradeA = []; UI.tradePA = []; UI.tradeB = [p.id]; UI.tradePB = []; UI.block = null;
	go("players/trade", null, { quiet: true }); toast(`${p.n} is ticked. Add what you would send, or tap What would it take?`); return false;
};

/* ---------- Overview: now ---------- */
function PP_ov(p, e, id) {
	const parts = [];
	if (p) {
		const st = off() && p.ls ? p.ls : p.s, mine = p.tid === G.userTid, idx = G.order.indexOf(p.id);
		const r = progRow(p); if (r) parts.push(`<p class="note"><b>Before ${seasonName(G.prog.s)}:</b> overall ${r[1]} → ${r[2]} (${r[2] >= r[1] ? "+" : "−"}${Math.abs(r[2] - r[1])}${progSplit(r) ? ": " + progSplit(r) : ""}), potential ${r[3]} → ${r[4]}.${(r[8] || []).length ? " " + esc(r[8].join(", ").replace(/^./, (ch) => ch.toUpperCase())) + "." : ""}${progBits(r) ? " Biggest changes: " + esc(progBits(r)) + "." : ""}</p>`);
		parts.push(slot("player-top", p));
		if (p.tid === -2) parts.push(prospectBox(p));
		parts.push(p.tid === -1 ? dealBox(p, false) : mine && G.phase === "resign" && p.ask != null ? dealBox(p, true) : mine ? extBox(p) : "");
		if (mine) parts.push(`<p class="note">Playing time</p><div class="chips">${[[-1, "Fewer minutes"], [0, "Coach decides"], [1, "More minutes"]].map(([k, l]) => `<button class="chip" aria-pressed="${(p.pt || 0) === k}" data-a="pt" data-id="${p.id}" data-k="${k}">${l}</button>`).join("")}</div>`);
		if (mine && !G.auto) parts.push(`<div class="row"><button class="btn alt" style="flex:1" data-a="move" data-id="${p.id}" data-k="-1" ${idx <= 0 ? "disabled" : ""}>Move up</button><button class="btn alt" style="flex:1" data-a="move" data-id="${p.id}" data-k="1" ${idx < 0 || idx >= G.order.length - 1 ? "disabled" : ""}>Move down</button></div>`);
		if (G.god) parts.push(`<p class="note">Commissioner edits</p>${[["Overall", "ovr", p.ovr], ["Potential", "pot", p.pot], ["Age", "age", age(p) + (off() ? 1 : 0)], ["Salary", "sal", money(p.sal)], ["Contract ends", "exp", p.exp || "–"]].map(([l, k, v]) => `<div class="row"><span style="flex:1">${l}: <b>${v}</b></span><button class="btn alt" style="width:auto" data-a="god" data-id="${p.id}" data-k="${k}" data-v="-1" aria-label="Lower ${l}">−</button><button class="btn alt" style="width:auto" data-a="god" data-id="${p.id}" data-k="${k}" data-v="1" aria-label="Raise ${l}">+</button></div>`).join("")}<div class="row">${p.inj ? `<button class="btn alt" style="flex:1" data-a="god" data-id="${p.id}" data-k="heal" data-v="0">Heal him</button>` : ""}${p.tid !== G.userTid ? `<button class="btn alt" style="flex:1" data-a="god" data-id="${p.id}" data-k="take" data-v="0">Move to my team</button>` : ""}</div>`);
		parts.push(`<div class="kv"><div><b>${p.ovr}</b><span>Overall</span></div><div><b>${p.pot}</b><span>Potential</span></div><div><b>${st[0] ? f1(st[2] / st[0]) : "–"}</b><span>Points</span></div><div><b>${st[0] ? f1(st[3] / st[0]) : "–"}</b><span>Rebounds</span></div><div><b>${st[0] ? f1(st[4] / st[0]) : "–"}</b><span>Assists</span></div><div><b>${st[0] ? f1(st[1] / st[0]) : "–"}</b><span>Minutes</span></div></div>`);
		parts.push(PP_BARS.filter((x) => p.r[x[2]] != null).map(([, , k, l]) => PP_bar(l, p.r[k])).join(""));
		if (p.r.length >= 17) { const sy = styleOf(p); parts.push(`<h2 class="d" style="font-size:22px">How he plays</h2>${sy.length ? sy.map(([l, w]) => `<p class="note"><b>${esc(l)}:</b> ${esc(w)}.</p>`).join("") : '<p class="note">A role player with no strong tendencies: takes the shots that come to him.</p>'}${PP_RAT.slice(13).map(([, , k, l]) => PP_bar(l, p.r[k])).join("")}<p class="note">Shot volume is how many of his team's plays he uses (shots, trips to the line and turnovers); getting to the line is how often he draws fouls. ${p.gen || p.est ? "Both are estimates, not real stats," : "Both come from his real stats"} and decide what he does in games.</p>`); }
		if (st[9]) parts.push(`<p class="note">Shooting: ${pc(st[8], st[9])} from the field, ${pc(st[7], st[10])} on threes, ${pc(st[11], st[12])} at the line.</p>`);
		if (st[1] >= 8 * st[0] && st[0] >= 5) { const A = advCtx(G.players.map((x) => (off() && x.ls ? x.ls : x.s))); if (A.ok) parts.push(`<p class="note">Advanced: PER ${f1(ADV.per(st, A))}, true shooting ${f1(ADV.ts(st))}%, usage ${f1(ADV.usg(st, A))}%, ${f1(ADV.ewa(st, A))} wins added. Per 36 minutes: ${f1(36 * st[2] / st[1])} points, ${f1(36 * st[3] / st[1])} rebounds, ${f1(36 * st[4] / st[1])} assists.</p>`); }
	} else {
		// A player who has left: his ratings at the end of his last stored season, when the archive has them.
		const c = PP_ar((A) => A.career(id));
		if (c === undefined) parts.push('<p class="note">Loading his ratings…</p>');
		else if (c) { const y = c.yr.slice().reverse().find((x) => x.r); if (y) parts.push(`<div class="kv"><div><b>${y.ovr}</b><span>Overall</span></div><div><b>${y.pot != null ? y.pot : "–"}</b><span>Potential</span></div><div><b>${e.peak || y.ovr}</b><span>Best overall</span></div></div><p class="note">His ratings at the end of ${seasonName(y.s)}, his last season on record.</p>${PP_RAT.map(([, , k, l]) => PP_bar(l, y.r[k])).join("")}`); }
	}
	const w = p ? e || PP_who(id) : e, aws = p ? (p.aws || []).map((x) => [x[0], x[1]]) : (w && w.aws) || [];
	if (aws.length) parts.push(`<h2 class="d" style="font-size:22px">Awards</h2>${PP_awards(aws)}`);
	parts.push(PP_career(p, w, id));
	if (p) parts.push(slot("player-stats", p, off() && p.ls ? p.ls : p.s));
	else parts.push(slot("player-gone-bottom", id));
	return parts.join("");
}
// The career in a line (real seasons before the league included, as before), a small table of his numbers in this
// league, and his best games.
function PP_career(p, w, id) {
	const cc = p ? p.c : w && w.c, out = [];
	if (cc && cc[0]) out.push(`<p class="note">Career: ${cc[0].toLocaleString()} games, ${cc[1].toLocaleString()} points (${f1(cc[1] / cc[0])} a game), ${f1(cc[2] / cc[0])} rebounds, ${f1(cc[3] / cc[0])} assists.${w && w.t && w.t[1] && w.t[1] < cc[0] ? ` In this league: ${w.t[1].toLocaleString()} games, ${w.t[3].toLocaleString()} points.` : ""}</p>`);
	if (w && !w.last && w.part !== 1 && (w.why === 1 || w.why === 2)) out.push('<p class="note">He never played a game in this league.</p>');
	const rows = [w && w.t && w.t[1] ? { k: "Regular season", s: w.t.slice(1) } : null, w && w.o && w.o[1] ? { k: "Playoffs", s: w.o.slice(1) } : null].filter(Boolean);
	if (rows.length) {
		const pgc = (i) => (r) => r.s[i] / r.s[0], pct = (m, a) => (r) => (r.s[a] ? 100 * r.s[m] / r.s[a] : null);
		const cols = [{ k: "k", t: "In this league", sort: false, html: (r) => esc(r.k) }, { k: "gp", t: "GP", sort: false, v: (r) => r.s[0], tip: "Games played" }, { k: "min", t: "Min", sort: false, v: pgc(1), dp: 1, tip: "Minutes a game" }, { k: "pts", t: "Pts", sort: false, v: pgc(2), dp: 1, tip: "Points a game" }, { k: "reb", t: "Reb", sort: false, v: pgc(3), dp: 1 }, { k: "ast", t: "Ast", sort: false, v: pgc(4), dp: 1 }, { k: "stl", t: "Stl", sort: false, v: pgc(5), dp: 1 }, { k: "blk", t: "Blk", sort: false, v: pgc(6), dp: 1 }, { k: "fg", t: "FG%", sort: false, v: pct(8, 9), dp: 1 }, { k: "tp", t: "3P%", sort: false, v: pct(7, 10), dp: 1 }, { k: "ft", t: "FT%", sort: false, v: pct(11, 12), dp: 1 }];
		out.push(tbl({ id: "pp-car", cols, rows, pager: false, find: false }));
	}
	const c = PP_ar((A) => A.career(id));
	if (c === undefined) out.push('<p class="note">Loading his best games…</p>');
	else if (c && c.hi) { const hb = [[1, "point"], [2, "rebound"], [3, "assist"], [4, "steal"], [5, "block"], [6, "three"]].filter(([i]) => c.hi[i] && c.hi[i][0] > 0).map(([i, l]) => `${PP_n(c.hi[i][0], l)} (${seasonName(c.hi[i][1])})`); if (hb.length) out.push(`<p class="note">Best games: ${hb.join(", ")}. ${PP_secLink(id, "gm", "His games")}</p>`); }
	return out.join("");
}

/* ---------- Stats: one row per season ----------
   Rows come from ARCH.career(id) (rs / po: one row per season, a traded season as a total then a row per team), his
   real seasons before the league (hist.json, regular season only) and a career row. Columns after Season and Team are
   Stats > Player stats' own. Advanced numbers use each season's own league (advCtx over that season's rows). */
// A season's league context for the advanced numbers, from that season's player rows (cached per record).
const PP_ADVC = new WeakMap();
function PP_advOf(S, po) {
	const T = PP_ar((A) => A.players(S)); if (T === undefined) return undefined; if (!T) return null;
	let x = PP_ADVC.get(T); if (!x) PP_ADVC.set(T, (x = {}));
	const k = po ? "p" : "r"; if (x[k]) return x[k];
	const by = new Map(); for (const r of (po ? T.O : T.R) || []) { let t = by.get(r[0]); if (!t) by.set(r[0], (t = Z())); for (let i = 0; i < 17; i++) t[i] += r[3 + i] || 0; }
	return (x[k] = advCtx([...by.values()]));
}
// His real seasons from before this league (the same rows the old page showed), as stat rows; unknown numbers are NaN.
function PP_real(p, e, c) {
	let real = []; try { real = realRows(p || { n: e.n, born: e.born, gen: e.gen, h: (c ? c.rs : []).map((r) => [r.s]) }); } catch (x) { real = []; }
	return real.map((x) => ({ S: x[0], real: true, ab: realAb(x[0], x[1]), ovr: x[2] || null, s: [x[3], x[4], x[5], x[6], x[7], NaN, NaN, x[8], x[9], x[10], x[11], NaN, NaN, NaN, NaN, NaN, NaN] }));
}
const PP_AK = new Set(["per", "ewa", "usg", "astp", "rebp", "stlp", "blkp"]); // advanced numbers measured against the league
function PP_st(p, e, id, c) {
	if (c === undefined) return '<p class="note">Loading his seasons…</p>';
	if (!c) return '<p class="note">Nothing is kept about his seasons.</p>';
	const me = { id: "pp/stats", name: "Seasons", pickers: [{ pick: "view", opts: PP_VIEWS, def: "pg" }, { k: "ph", label: "Regular season or playoffs", opts: c.po.length ? [["r", "Regular season"], ["p", "Playoffs"]] : [["r", "Regular season"]], def: "r" }] };
	const P = PG_params(me), po = P.ph === "p", v = P.v, adv = v === "adv", src = po ? c.po : c.rs, rows = [];
	let grp = null, wait = false;
	for (const r of src) {
		const row = { S: r.s, tid: r.tid, ab: r.ab || PP_ab(r.s, r.tid), s: r.st, tot: r.tot, gs: r.gs };
		if (r.tot === 1) grp = row; else if (r.tot === 0) grp = null; else row.grp = grp; // a team's part sorts with its season's total
		if (adv && r.tot !== 2) { const A = PP_advOf(r.s, po); if (A === undefined) wait = true; row.A = A && A.ok ? A : null; } else if (adv && grp) row.A = grp.A;
		rows.push(row);
	}
	if (wait) return pickRow(me, P) + '<p class="note">Loading each season\'s league numbers…</p>';
	const real = po ? [] : PP_real(p, e, c); rows.push(...real);
	const tot = (po ? c.totp : c.tot) || [], here = src.filter((r) => r.tot !== 2), car = tot[1] > 0 ? { car: true, s: tot.slice(1), n: new Set(here.map((r) => r.s)).size } : null;
	const dummy = { ok: false }, base = PP_statCols(v, dummy), ctx = new Map(), colsOf = (A) => { if (!A) return base; let x = ctx.get(A); if (!x) ctx.set(A, (x = PP_statCols("adv", A))); return x; };
	const val = (j, k, r) => {
		if (r.fixed && Object.prototype.hasOwnProperty.call(r.fixed, k)) return r.fixed[k];
		if (adv && PP_AK.has(k) && !r.A) return null;
		try { return (adv && r.A ? colsOf(r.A) : base)[j].v(r); } catch (x) { return null; }
	};
	if (car && adv) { // the career row: shares and PER as his seasons' minutes-weighted average, wins added summed
		car.fixed = {}; const seas = rows.filter((r) => !r.real && r.tot !== 2 && r.A);
		base.forEach((col, j) => { if (!PP_AK.has(col.k)) return; let w = 0, sum = 0; for (const r of seas) { const x = val(j, col.k, r); if (x == null || !Number.isFinite(x)) continue; if (col.k === "ewa") { sum += x; w = 1; } else { sum += x * r.s[1]; w += r.s[1]; } } car.fixed[col.k] = w ? (col.k === "ewa" ? sum : sum / w) : null; });
	}
	if (car) rows.push(car);
	const cols = [
		{ k: "sea", t: "Season", sv: (r) => (r.car ? null : (r.grp || r).S), html: (r) => (r.car ? "<b>Career</b>" : r.tot === 2 ? "" : `<span class="nm">${PP_sea(r.S)}</span>${r.real ? '<span class="sub">real life</span>' : ""}`) },
		{ k: "tm", t: "Team", text: true, sv: (r) => (r.car ? null : (r.grp || r).ab || ""), html: (r) => (r.car ? `${PP_n(r.n, "season")}` : r.tot === 1 ? "Total" : r.real ? esc(r.ab) : tlink(r.tid, r.ab, r.S)) },
		...base.map((col, j) => ({ k: col.k, t: col.t, tip: col.tip, dp: col.dp, fmt: col.fmt, v: (r) => val(j, col.k, r), sv: (r) => (r.car ? null : val(j, col.k, r.grp || r)) }))];
	const keys = { pg: "Per game. FG%, 3P% and FT% need 3 shots, 1 three and 1.5 free throws a game; TS% is true shooting; Eff adds up the box score, minus misses and turnovers.", tot: "Season totals.", p36: "What he produced per 36 minutes on the floor (8 minutes a game or more).", adv: "PER rates all-round play per minute against that season's league (15 is average); EWA is wins added over a bench player; USG% the share of his team's plays he used. The career row's PER and shares are his seasons' average, weighted by minutes, and EWA their sum." }[v] || "";
	const notes = [keys, real.length ? `Seasons marked real life are his real ones from before ${seasonName(G.start)}, when this league began: only games, minutes, points, rebounds, assists and shooting are known for them.` : "", src.some((r) => r.tot === 1) ? "A season with two teams or more shows its total, then each team." : "",
		c.miss.length || (e && e.part === 1) ? `${src.length ? "Some of his seasons in this league" : "His seasons in this league"} were played before it kept every player's records, so they are not shown here.${PP_ar((A) => A.keptLine()) ? " " + esc(PP_ar((A) => A.keptLine())) : ""}` : ""].filter(Boolean);
	const table = rows.length ? tbl({ id: `pp-st-${v}-${po ? "p" : "r"}`, cols, rows, sort: "sea", dir: -1, pager: false, find: false, rowCls: (r) => (r.tot === 2 ? "pp-part" : r.real ? "pp-real" : r.car ? "pp-car" : "") }) : `<p class="mute">${po ? "He has not played in the playoffs." : "He has not played a game in this league yet."}</p>`;
	return `${pickRow(me, P)}${table}<p class="note">Tap a column to sort; tap it again to turn the order round. ${notes.join(" ")}</p>${p ? slot("player-bottom", p) : ""}`;
}

/* ---------- Ratings: one row per season, and the chart ---------- */
function PP_rt(p, e, id, c) {
	if (c === undefined) return '<p class="note">Loading his ratings…</p>';
	if (!c) return '<p class="note">Nothing is kept about his ratings.</p>';
	const rows = c.yr.map((y) => ({ S: y.s, tid: y.tid, ab: y.tid >= 0 ? PP_ab(y.s, y.tid) : "", age: y.age, ovr: y.ovr, pot: y.pot, r: y.r }));
	if (p && !rows.some((r) => r.S === G.season) && !off()) rows.push({ S: G.season, tid: p.tid, ab: p.tid >= 0 ? team(p.tid).ab : "", age: age(p), ovr: p.ovr, pot: p.pot, r: p.r, now: true });
	const real = PP_real(p, e, c).filter((x) => x.ovr != null).map((x) => ({ S: x.S, real: true, ab: x.ab, age: (p || e).born ? x.S - (p || e).born : null, ovr: x.ovr, pot: null, r: null }));
	const all = [...rows, ...real];
	if (!all.length) return '<p class="note">No ratings are kept for him yet: they are written at the end of each season he plays.</p>';
	const cols = [{ k: "sea", t: "Season", sv: (r) => r.S, html: (r) => `<span class="nm">${PP_sea(r.S)}</span>${r.real ? '<span class="sub">real life</span>' : r.now ? '<span class="sub">now</span>' : ""}` },
		{ k: "tm", t: "Team", text: true, sv: (r) => r.ab || "", html: (r) => (r.real ? esc(r.ab) : r.tid >= 0 ? tlink(r.tid, r.ab, r.S) : r.tid === -1 ? "FA" : "–") },
		{ k: "age", t: "Age", v: (r) => r.age, dir: 1 }, { k: "ovr", t: "Ovr", v: (r) => r.ovr, tip: "Overall" }, { k: "pot", t: "Pot", v: (r) => r.pot, tip: "Potential" },
		...PP_RAT.map(([k, t, i, tip]) => ({ k, t, tip, v: (r) => (r.r && r.r[i] != null ? r.r[i] : null) }))];
	const missing = rows.some((r) => !r.r);
	return `<h2 class="d pg-name">Ratings by season</h2>${PP_chart(all)}${tbl({ id: "pp-rt", cols, rows: all, sort: "sea", dir: -1, pager: false, find: false, rowCls: (r) => (r.real ? "pp-real" : "") })}<p class="note">Each season's ratings are as they stood at its end (the season under way: today's). ${PP_RAT.map((x) => `${x[1]} ${x[3].toLowerCase()}`).join(", ")}.${missing ? " A season with dashes was played before the league kept every rating; only its overall is known." : ""}${real.length ? " Real-life seasons show the overall the game gives his real season." : ""}</p>`;
}
// Overall by season (solid) and potential (dashed, where it is kept), with the first, last and best overall named.
function PP_chart(all) {
	const pts = all.filter((r) => r.ovr != null).map((r) => [r.S, r.ovr]).sort((a, b) => a[0] - b[0]), pot = all.filter((r) => r.pot != null).map((r) => [r.S, r.pot]).sort((a, b) => a[0] - b[0]);
	if (pts.length < 2) return "";
	const vs = [...pts, ...pot].map((x) => x[1]), s0 = pts[0][0], s1 = pts[pts.length - 1][0], lo = Math.min(...vs) - 3, hi = Math.max(...vs) + 3;
	const W = 340, H = 110, X = (s) => (s1 === s0 ? W / 2 : 14 + (s - s0) * (W - 28) / (s1 - s0)), Y = (v) => 14 + (hi - v) * (H - 38) / (hi - lo), line = (l) => l.map((x) => X(x[0]).toFixed(1) + "," + Y(x[1]).toFixed(1)).join(" ");
	const pk = pts.reduce((a, x) => (x[1] > a[1] ? x : a)), mark = (x, i) => `<circle cx="${X(x[0]).toFixed(1)}" cy="${Y(x[1]).toFixed(1)}" r="3.5" fill="var(--accent-text)"/><text x="${X(x[0]).toFixed(1)}" y="${(Y(x[1]) - 7).toFixed(1)}" text-anchor="${i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"}" font-size="12" font-weight="700" fill="var(--ink)">${x[1]}</text>`;
	const label = `Overall by season, from ${pts[0][1]} in ${seasonName(s0)} to ${pts[pts.length - 1][1]} in ${seasonName(s1)}, best ${pk[1]} in ${seasonName(pk[0])}${pot.length > 1 ? "; the dashed line is his potential" : ""}`;
	return `<svg class="pp-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${pot.length > 1 ? `<polyline fill="none" stroke="var(--mute)" stroke-width="2" stroke-dasharray="5 4" opacity=".7" points="${line(pot)}"/>` : ""}<polyline fill="none" stroke="var(--accent-text)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${line(pts)}"/>${pts.map((x, i) => (i === 0 || i === pts.length - 1 || x === pk ? mark(x, i) : "")).join("")}<text x="14" y="${H - 4}" font-size="11" fill="var(--mute)">${seasonName(s0)}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end" font-size="11" fill="var(--mute)">${seasonName(s1)}</text></svg><p class="note pp-key"><span class="pp-k1"></span> Overall${pot.length > 1 ? ' <span class="pp-k2"></span> Potential' : ""}</p>`;
}

/* ---------- Games: the game log of a season, best games, notable games ---------- */
// His notable games over his whole career (ARCH.notable of each season he played), newest first; undefined while read.
function PP_notable(id, c) {
	const A = PP_A(); if (!A) return [];
	const seas = [...new Set([...c.rs, ...c.po].map((r) => r.s))].filter((S) => A.isLive(S) || (G.ar && G.ar.first != null && S >= G.ar.first && S <= G.ar.last));
	const key = [G.id, id, G.ar ? G.ar.last : "", G.season, G.phase, G.day, (G.ar && G.ar.nb) ? G.ar.nb.length : 0, seas.join(",")].join("|"), hit = PP.nb.get(id);
	if (hit && hit.key === key) return hit.v;
	const out = []; let wait = false;
	for (const S of seas) { const l = PP_ar((A) => A.notable(S)); if (l === undefined) { wait = true; continue; } for (const x of l || []) if (x.id === id) out.push(Object.assign({ S }, x)); }
	if (wait) return undefined;
	out.sort((a, b) => b.S - a.S || b.dk - a.dk || b.i - a.i); PP.nb.set(id, { key, v: out }); if (PP.nb.size > 40) PP.nb.delete(PP.nb.keys().next().value);
	return out;
}
// The seasons whose kept box scores can hold his games, newest first: this season and the one before keep every game;
// older seasons keep your team's games, the Finals and the notable games.
function PP_gmSeasons(c, nb) {
	const seas = [...new Set([...c.rs, ...c.po].map((r) => r.s))].sort((a, b) => b - a), out = [];
	for (const S of seas) {
		if (S >= G.season - 1) { out.push(S); continue; }
		const tids = new Set([...c.rs, ...c.po].filter((r) => r.s === S && r.tot !== 1).map((r) => r.tid)), h = (G.history || []).find((x) => x.s === S), ut = h && h.ut != null ? h.ut : null;
		const ser = ((G.poHist && G.poHist.l) || []).filter((r) => r[0] === S), top = ser.reduce((m, r) => Math.max(m, r[1]), -1), fin = ser.filter((r) => r[1] === top);
		if ((ut != null && tids.has(ut)) || fin.some((r) => tids.has(r[2]) || tids.has(r[3])) || (nb || []).some((x) => x.S === S)) out.push(S);
	}
	return out;
}
// A game's day in the log, after a dot: "day 30", "play-in", "playoffs, day 3".
const PP_day = (dk) => (dk === 999 ? "play-in" : dk >= 1000 ? `playoffs, day ${dk - 1000}` : `day ${dk + 1}`);
const PP_boxTap = (S, dk, i) => (S === G.season && ((G.sc || {})[dk] || [])[i] ? { a: "gbox", d: dk, i } : { a: "ppbox", s: S, d: dk, i });
function PP_gm(p, e, id, c) {
	if (c === undefined) return '<p class="note">Loading his games…</p>';
	if (!c) return '<p class="note">Nothing is kept about his games.</p>';
	const nb = PP_notable(id, c), seas = PP_gmSeasons(c, nb), out = [];
	if (!seas.length) out.push(`<h2 class="d pg-name">Game log</h2><p class="mute">${c.rs.length || c.po.length ? "None of his games have a box score kept: for seasons before last, the league keeps your team's games, the Finals and the big games." : "He has not played a game in this league yet."}</p>`);
	else {
		const me = { id: "pp/games", name: "Game log", pickers: [{ k: "s", label: "Season", arrows: true, opts: seas.map((S) => [S, seasonName(S)]), def: seas[0] }] }, P = PG_params(me), S = +P.s;
		const log = PP_ar((A) => A.gameLog(id, S)), ab = (tid) => PP_ab(S, tid);
		let body;
		if (log === undefined) body = '<p class="note">Loading the box scores…</p>';
		else if (!log || !log.length) body = `<p class="mute">None of his games in ${seasonName(S)} has a box score kept.${S < G.season - 1 ? " For seasons before last, the league keeps your team's games, the Finals and the big games." : ""}</p>`;
		else {
			const res = (g) => { const us = g.side ? g.gm.as : g.gm.hs, them = g.side ? g.gm.hs : g.gm.as; return [us, them]; }, ln = (k) => (g) => g.r[k];
			const cols = [{ k: "g", t: "Game", sv: (g) => g.dk * 100 + g.i, html: (g) => { const [us, them] = res(g); return `<span class="nm"><b class="${us > them ? "good" : "bad"}">${us > them ? "W" : "L"}</b> ${g.side ? "at" : "vs"} ${esc(ab(g.side ? g.gm.h : g.gm.a))}</span><span class="sub">${us}–${them} · ${PP_day(g.dk)}</span>`; } },
				{ k: "min", t: "Min", v: ln(1) }, { k: "pts", t: "Pts", v: ln(2) }, { k: "reb", t: "Reb", v: ln(3) }, { k: "ast", t: "Ast", v: ln(4) }, { k: "stl", t: "Stl", v: ln(5) }, { k: "blk", t: "Blk", v: ln(6) },
				{ k: "fg", t: "FG", sv: ln(8), html: (g) => `${g.r[8]}-${g.r[9]}`, tip: "Shots made and taken" }, { k: "tp", t: "3P", sv: ln(7), html: (g) => `${g.r[7]}-${g.r[10]}`, tip: "Threes made and taken" }, { k: "ft", t: "FT", sv: ln(11), html: (g) => `${g.r[11]}-${g.r[12]}`, tip: "Free throws made and taken" },
				{ k: "to", t: "TO", v: ln(14), tip: "Turnovers" }, { k: "pm", t: "+/−", v: ln(16), fmt: (x) => (x > 0 ? "+" : "") + x, tip: "His team's points margin while he played" }];
			body = `${tbl({ id: "pp-gl", cols, rows: log, sort: "g", dir: -1, find: false, tap: (g) => PP_boxTap(S, g.dk, g.i) })}<p class="note">${PP_n(log.length, "game")}${S < G.season - 1 ? " with a box score kept" : ""}. Tap a game for its box score.</p>`;
		}
		out.push(pickRow(me, P) + body);
		const y = c.yr.find((x) => x.s === S), HI = [[1, "Points"], [2, "Rebounds"], [3, "Assists"], [4, "Steals"], [5, "Blocks"], [6, "Threes made"], [0, "Minutes"]];
		const best = HI.map(([i, l]) => ({ l, a: y && y.hi ? y.hi[i] : null, b: y && y.hip ? y.hip[i] : null, c: c.hi && c.hi[i] ? c.hi[i] : null, d: c.hip && c.hip[i] ? c.hip[i] : null })).filter((r) => r.a != null || r.c);
		if (best.length) out.push(`<h2 class="d" style="font-size:22px">Best games</h2>${tbl({ id: "pp-best", pager: false, find: false, rows: best, cols: [{ k: "l", t: "Most", sort: false, html: (r) => r.l }, { k: "a", t: seasonName(S), sort: false, v: (r) => r.a }, { k: "b", t: "Its playoffs", sort: false, v: (r) => r.b }, { k: "c", t: "Career", sort: false, html: (r) => (r.c ? `<b>${r.c[0]}</b><span class="sub">${seasonName(r.c[1])}</span>` : "–") }, { k: "d", t: "Playoffs", sort: false, html: (r) => (r.d ? `${r.d[0]}<span class="sub">${seasonName(r.d[1])}</span>` : "–") }] })}<p class="note">His most in one game: in ${seasonName(S)} (regular season and playoffs), and over his career here.${c.miss.length ? " Seasons from before the records are not counted." : ""}</p>`);
	}
	if (nb === undefined) out.push('<h2 class="d" style="font-size:22px">Big games</h2><p class="note">Loading…</p>');
	else if (nb.length) {
		const cols = [{ k: "g", t: "Game", sv: (x) => x.S * 1e5 + x.dk * 100 + x.i, html: (x) => `<span class="nm">${seasonName(x.S)} ${x.home ? "vs" : "at"} ${esc(PP_ab(x.S, x.opp))}</span><span class="sub"><b class="${x.won ? "good" : "bad"}">${x.won ? "W" : "L"}</b> ${x.us}–${x.them} · ${esc(PP_ar((A) => A.dayName(x.dk)) || "")}</span>` },
			{ k: "pts", t: "Pts", v: (x) => x.st[0] }, { k: "reb", t: "Reb", v: (x) => x.st[1] }, { k: "ast", t: "Ast", v: (x) => x.st[2] }, { k: "stl", t: "Stl", v: (x) => x.st[3] }, { k: "blk", t: "Blk", v: (x) => x.st[4] }, { k: "tpm", t: "3PM", v: (x) => x.st[5], tip: "Threes made" },
			{ k: "why", t: "Why it is here", text: true, sv: (x) => x.why, html: (x) => esc((PP_ar((A) => A.whyWords(x.why)) || []).join(", ")) }];
		out.push(`<h2 class="d" style="font-size:22px">Big games <small>${nb.length}</small></h2>${tbl({ id: "pp-nb", cols, rows: nb, sort: "g", dir: -1, find: false, tap: (x) => PP_boxTap(x.S, x.dk, x.i) })}<p class="note">Games of 50 points, a triple-double, 20 rebounds or assists, 8 steals or blocks, or 10 threes. Every one keeps its box score.</p>`);
	}
	return out.join("");
}

/* ---------- Moves: contract, salary by season, every move, injuries ---------- */
function PP_mm(p, e, id, c) {
	const out = [];
	let now = "";
	if (p) now = p.tid >= 0 ? `${money(p.sal)} a year with ${tlink(p.tid, team(p.tid).ab)} through ${seasonName(p.exp)}${p.ext ? `, then ${money(p.ext.sal)} a year through ${seasonName(p.ext.exp)} (an extension he has signed)` : ""}.` : p.tid === -1 ? `A free agent${p.ask != null ? `, asking about ${money(p.ask)} a year` : ""}.` : "A draft prospect: no contract until a team drafts him.";
	else now = `${esc((typeof AR_leftWords === "function" && AR_leftWords(e)) || "No longer in the league")}.`;
	out.push(`<h2 class="d pg-name">Contract</h2><p class="pp-now">${now}</p>`);
	if (c === undefined) return out.join("") + '<p class="note">Loading his contracts and moves…</p>';
	if (!c) return out.join("") + '<p class="note">Nothing more is kept about him.</p>';
	const sal = c.yr.filter((y) => y.sal != null && y.sal > 0).map((y) => ({ S: y.s, tid: y.tid, sal: y.sal, exp: y.exp }));
	if (p && p.tid >= 0 && !sal.some((x) => x.S === G.season) && !off()) sal.push({ S: G.season, tid: p.tid, sal: p.sal, exp: p.exp, now: true });
	if (sal.length) out.push(`<h2 class="d" style="font-size:22px">Salary by season</h2>${tbl({ id: "pp-sal", rows: sal, sort: "sea", dir: -1, find: false, cols: [{ k: "sea", t: "Season", sv: (x) => x.S, html: (x) => `<span class="nm">${PP_sea(x.S)}</span>${x.now ? '<span class="sub">now</span>' : ""}` }, { k: "tm", t: "Team", text: true, sv: (x) => PP_ab(x.S, x.tid), html: (x) => (x.tid >= 0 ? tlink(x.tid, PP_ab(x.S, x.tid), x.S) : "Unsigned") }, { k: "sal", t: "Salary", v: (x) => x.sal, fmt: (v) => money(v), tip: "A year" }, { k: "exp", t: "Through", v: (x) => x.exp, fmt: (v) => seasonName(v), tip: "The last season of that contract" }] })}<p class="note">What he was paid each season, as it stood at the season's end${sal.some((x) => x.now) ? " (this season: today)" : ""}.</p>`);
	const tx = c.tx.map((r) => ({ S: r[0], day: r[2], kind: r[3], w: PP_ar((A) => A.txWords(r.slice(1), r[0])) || "" }));
	if (!tx.some((x) => x.kind === 1) && e && e.dp && !(c.tx || []).length) tx.push({ S: e.dp[0], day: 2001, kind: 1, w: `Drafted ${ORD(e.dp[1])} by ${PP_ab(e.dp[0], e.dp[2])}` });
	out.push(`<h2 class="d" style="font-size:22px">Moves</h2>${tx.length ? tbl({ id: "pp-tx", rows: tx, sort: "when", dir: -1, find: false, cols: [{ k: "when", t: "When", sv: (x) => x.S * 1e4 + x.day + 2, html: (x) => `<span class="nm">${seasonName(x.S)}</span><span class="sub">${esc(PP_ar((A) => A.dayName(x.day)) || "")}</span>` }, { k: "w", t: "What happened", text: true, sv: (x) => x.w, html: (x) => esc(x.w) }] }) : '<p class="mute">No moves are on record for him.</p>'}`);
	const inj = c.inj.map((r) => ({ S: r[0], day: r[2], tid: r[3], g: r[4], what: r[5] }));
	out.push(`<h2 class="d" style="font-size:22px">Injuries</h2>${inj.length ? tbl({ id: "pp-inj", rows: inj, sort: "when", dir: -1, find: false, cols: [{ k: "when", t: "When", sv: (x) => x.S * 1e4 + x.day + 2, html: (x) => `<span class="nm">${seasonName(x.S)}</span><span class="sub">${esc(PP_ar((A) => A.dayName(x.day)) || "")}</span>` }, { k: "what", t: "What", text: true, sv: (x) => String(x.what || ""), html: (x) => esc(x.what || "Injury") }, { k: "g", t: "Games out", v: (x) => x.g, tip: "Games he was due to miss" }, { k: "tm", t: "Team", text: true, sv: (x) => PP_ab(x.S, x.tid), html: (x) => (x.tid >= 0 ? tlink(x.tid, PP_ab(x.S, x.tid), x.S) : "–") }] }) : '<p class="mute">No injuries are on record for him.</p>'}`);
	const since = PP_ar((A) => A.since()), on = since && since.on, first = Math.min(...[...c.rs, ...c.po].map((r) => r.s), e && e.dp ? e.dp[0] : 9999, (p || e || {}).dy || 9999);
	if (on && first < on && on > G.start) out.push(`<p class="note">Moves and injuries are kept from ${seasonName(on)} on; earlier ones are not known.</p>`);
	return out.join("");
}

/* ---------- a box score of any season ----------
   { k: "ppbox", s, d, i }: a game of another season than the one under way, from the archive (ARCH.box). gbox draws the
   games of the season under way. ACTS.ppbox picks the right one (or Stage 29's spbox when it is there). */
SHEETS.ppbox = (s) => {
	const S = +s.s, d = +s.d, i = +s.i; if (![S, d, i].every(Number.isInteger)) return "";
	const b = PP_ar((A) => A.box(S, d, i));
	if (b === undefined) return '<h2 class="d">Box score</h2><p class="note">Loading the box score…</p>';
	if (!b) return `<h2 class="d">Box score</h2><p class="note">The box score of this ${seasonName(S)} game is not kept. For seasons before last, the league keeps your team's games, every Finals game and the big games.</p>`;
	const th = teamThen(S, b.h, PP_ab(S, b.h)) || { ab: PP_ab(S, b.h), name: "", region: "" }, ta = teamThen(S, b.a, PP_ab(S, b.a)) || { ab: PP_ab(S, b.a), name: "", region: "" };
	const qs = b.q && b.q[0] ? `<div class="scroll"><table><tr><th>Team</th>${b.q[0].map((_, k) => `<th>${k < 4 ? "Q" + (k + 1) : "OT" + (k > 4 ? k - 3 : "")}</th>`).join("")}<th>Final</th></tr>${[[ta, b.q[1], b.as], [th, b.q[0], b.hs]].map(([t, q, f]) => `<tr><td>${esc(t.ab)}</td>${(q || []).map((v) => `<td>${v}</td>`).join("")}<td><b>${f}</b></td></tr>`).join("")}</table></div>` : "";
	const tb = (rows) => boxTable((rows || []).filter((r) => r[1] > 0));
	return `<h2 class="d">${esc(ta.ab)} ${b.as}, ${esc(th.ab)} ${b.hs}</h2><p class="note">${esc(PP_ar((A) => A.dayName(d)) || "")} · ${seasonName(S)} · at ${esc(th.region || th.ab)}</p>${qs}<h2 class="d">${esc(ta.name || ta.ab)} ${b.as}</h2>${tb(b.b[1])}<h2 class="d">${esc(th.name || th.ab)} ${b.hs}</h2>${tb(b.b[0])}<p class="note">Tap a player to open his page.</p>`;
};
SHEETS.ppbox.addr = true;
ACTS.ppbox = (d) => { const S = +d.s, dk = +d.d, i = +d.i; if (![S, dk, i].every(Number.isInteger)) return false; const t = PP_boxTap(S, dk, i); UI.sheet = t.a === "gbox" ? { k: "gbox", d: dk, i, id: dk + "-" + i } : { k: SHEETS.spbox ? "spbox" : "ppbox", s: S, d: dk, i }; };
// Opens the box score of any kept game from code: PP_box(2031, 40, 2).
function PP_box(S, d, i) { return act("ppbox", { s: S, d, i }); }

