// Stage 30: the Players pages (notes/stage-30-player-pages.md). The player's own page, for anyone who ever played in
// the league (on a team, a free agent, a draft prospect, retired, out of the league, never drafted), in sections; All
// players; the Hall of Fame; the watch list; Compare; the trade screen's choice of the other team; the free-agent list.
// Built on the archive (ARCH, archive.js) and the shell's kit (pages.js). Loaded after archive.js. Private names start
// with PP_. Nothing here is saved in the league: the page's state is the pop-up's own fields and the shell's pickers.
"use strict";

/* ---------- small helpers ---------- */
const PP = { all: null, allKey: "", hof: null, hofKey: "", nb: new Map(), tw: null, pick: {}, pickFor: {} }; // memory only: rows built per index, notable games per player, the trade picker's last value, choices made on a player's page (PP_mine)
on("load", () => { PP.all = null; PP.allKey = ""; PP.hof = null; PP.hofKey = ""; PP.nb.clear(); PP.tw = null; PP.pick = {}; PP.pickFor = {}; });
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
const PP_secName = (k, l) => (k === "rt" && hid() ? "Scouts" : l);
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
	return `<div class="pp">${p ? PP_cmp(p) : ""}${PP_top(p, e, id, c)}<i class="pp-mark" aria-hidden="true"></i><div class="pp-secs"><div class="chips sw" role="tablist" aria-label="Parts of his page">${PP_SECS.map(([k, l]) => `<button class="chip" role="tab" aria-pressed="${k === sec}" aria-selected="${k === sec}" data-a="ppsec" data-k="${k}">${PP_secName(k, l)}</button>`).join("")}</div></div><div class="pp-body" data-sec="${sec}">${h}</div></div>`;
}
// Another part of his page: the chip row stays under the finger; scrolled past the top, the new part starts at its top.
ACTS.ppsec = (d) => {
	const s = UI.sheet; if (!s || s.k !== "player") return false;
	const k = PP_SECS.some((x) => x[0] === d.k) ? d.k : "ov"; if (PP_secOf(s) === k) return false;
	const n = Object.assign({}, s); if (k === "ov") delete n.sec; else n.sec = k;
	UI.sheet = n;
	// Only the page inside the pop-up is drawn again (not the screen behind it, as a full render would): the part
	// changes in about half the time. The address follows (PG_sync); a full render later finds the same pop-up.
	const sh0 = $(".sheet"), old = sh0 && sh0.querySelector(":scope > .pp");
	if (old) { const y = sh0.scrollTop; let h = ""; try { h = look("u", () => PP_page(n)); } catch (e) { featureFailed("player page", e); h = ""; } if (h) { old.outerHTML = h; sh0.scrollTop = y; UI.shPrev = n; if (typeof swipeRows === "function") swipeRows(); PG_sync(); } else render(); } // (shPrev: what a full render's sheetNav would note, so Back from a box score opened next still finds this page)
	else render();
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
		return `<h2 class="d">${esc(p.n)} <small>${t ? tlink(p.tid, t.region) : p.tid === -1 ? "Free agent" : "Draft prospect"}</small></h2><p class="note pp-facts">${facts.join(" · ")}</p><div class="pp-btns">${b.join("")}</div>`; // (Release is on the Moves part, under his contract: Stage 33a)
	}
	const yrs = e.first && e.last ? (e.first === e.last ? seasonName(e.first) : `${seasonName(e.first)} to ${seasonName(e.last)}`) : "", nS = c ? new Set(c.rs.map((r) => r.s)).size : 0;
	const facts = [esc(e.pos || ""), e.born ? `born ${e.born}` : "", PP_ht(e.hgt), PP_draft(e, null), yrs ? `played ${yrs}${nS ? ` (${PP_n(nS, "season")})` : ""}` : "",
		e.tid >= 0 && e.ab ? `last team ${tlink(e.tid, e.ab, e.last || e.left)}` : "", e.why === 1 && e.born && e.left ? `retired at ${e.left - e.born}` : "", e.hof ? `Hall of Fame, class of ${e.hof}` : "", e.mvp ? `${e.mvp}× MVP` : ""].filter(Boolean);
	return `<h2 class="d">${esc(e.n)} <small>${esc((typeof AR_leftWords === "function" && AR_leftWords(e)) || "No longer in the league")}</small></h2><p class="note pp-facts">${facts.join(" · ")}</p><div class="pp-btns"><button class="btn alt" data-a="pg" data-p="players/compare" data-q="a=${e.id}">Compare with another player</button></div>`;
}
// The draft in words: in this league when he was drafted here, else his real-life pick, else the year he came in.
function PP_draft(e, p) {
	const dp = e.dp || (p && p.dp) || null, slot = p ? realNo(p) : e.slot, dy = p ? p.dy : e.dy;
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
	const H = hid(), rows = [...(H ? [] : [["Overall", o.ovr, p.ovr], ["Potential", o.pot, p.pot]]), ["Age", age(o), age(p), 1], ["Points", pgv(o, 2), pgv(p, 2), 0, 1], ["Rebounds", pgv(o, 3), pgv(p, 3), 0, 1], ["Assists", pgv(o, 4), pgv(p, 4), 0, 1], ...(H ? [] : RLAB.map(([l, k]) => [l, o.r[k], p.r[k]]))];
	return `<div class="scroll"><table><tr><th></th><th>${esc(o.n)}</th><th>${esc(p.n)}</th></tr>${H ? `<tr><td>Scouts</td><td>${sayCell(o)}</td><td>${sayCell(p)}</td></tr>` : ""}${rows.map(([l, a, b, low, dec]) => { const wa = low ? a < b : a > b, wb = low ? b < a : b > a, f = (v) => (dec ? f1(v) : v); return `<tr><td>${l}</td><td>${wa ? "<b>" : ""}${f(a)}${wa ? "</b>" : ""}</td><td>${wb ? "<b>" : ""}${f(b)}${wb ? "</b>" : ""}</td></tr>`; }).join("")}</table></div>`;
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
		const r = progRow(p); if (r && hid()) { if (hrMine(p)) parts.push(`<p class="note"><b>Before ${seasonName(G.prog.s)}:</b> your coaches saw him come back ${{ "Much better": "much better", Better: "better", "About the same": "about the same", "A step back": "a step back from where he was", "Much worse": "much worse" }[hrDv(r[2] - r[1])]}.${progBits(r) ? " Most of it: " + esc(progBits(r)) + "." : ""}</p>`); }
		else if (r) parts.push(`<p class="note"><b>Before ${seasonName(G.prog.s)}:</b> overall ${r[1]} → ${r[2]} (${r[2] >= r[1] ? "+" : "−"}${Math.abs(r[2] - r[1])}${progSplit(r) ? ": " + progSplit(r) : ""}), potential ${r[3]} → ${r[4]}.${(r[8] || []).length ? " " + esc(r[8].join(", ").replace(/^./, (ch) => ch.toUpperCase())) + "." : ""}${progBits(r) ? " Biggest changes: " + esc(progBits(r)) + "." : ""}</p>`);
		parts.push(slot("player-top", p));
		if (p.tid === -2) parts.push(prospectBox(p));
		parts.push(p.tid === -1 ? dealBox(p, false) : mine && G.phase === "resign" && p.ask != null ? dealBox(p, true) : mine ? extBox(p) : "");
		if (mine) parts.push(`<p class="note">Playing time</p><div class="chips">${[[-1, "Fewer minutes"], [0, "Coach decides"], [1, "More minutes"]].map(([k, l]) => `<button class="chip" aria-pressed="${(p.pt || 0) === k}" data-a="pt" data-id="${p.id}" data-k="${k}">${l}</button>`).join("")}</div>`);
		if (mine && !G.auto) parts.push(`<div class="row"><button class="btn alt" style="flex:1" data-a="move" data-id="${p.id}" data-k="-1" ${idx <= 0 ? "disabled" : ""}>Move up</button><button class="btn alt" style="flex:1" data-a="move" data-id="${p.id}" data-k="1" ${idx < 0 || idx >= G.order.length - 1 ? "disabled" : ""}>Move down</button></div>`);
		if (G.god) parts.push(`<p class="note">Commissioner edits</p>${[...(hid() ? [] : [["Overall", "ovr", p.ovr], ["Potential", "pot", p.pot]]), ["Age", "age", age(p) + (off() ? 1 : 0)], ["Salary", "sal", money(p.sal)], ["Contract ends", "exp", p.exp || "–"]].map(([l, k, v]) => `<div class="row"><span style="flex:1">${l}: <b>${v}</b></span><button class="btn alt" style="width:auto" data-a="god" data-id="${p.id}" data-k="${k}" data-v="-1" aria-label="Lower ${l}">−</button><button class="btn alt" style="width:auto" data-a="god" data-id="${p.id}" data-k="${k}" data-v="1" aria-label="Raise ${l}">+</button></div>`).join("")}<div class="row">${p.inj ? `<button class="btn alt" style="flex:1" data-a="god" data-id="${p.id}" data-k="heal" data-v="0">Heal him</button>` : ""}${p.tid !== G.userTid ? `<button class="btn alt" style="flex:1" data-a="god" data-id="${p.id}" data-k="take" data-v="0">Move to my team</button>` : ""}</div>`);
		if (hid()) parts.push(`<div class="hr-say"><b>${esc(say2(p))}</b><span class="sub">${hrMine(p) ? "What your coaches say, day after day with him" : hrWho(p) ? `What ${esc(hrBy(p))} says` : "What your scouts say together"}. ${PP_secLink(id, "rt", "All the opinions")}</span></div>`);
		parts.push(`<div class="kv${hid() ? " hr-4" : ""}">${hid() ? "" : `<div><b>${p.ovr}</b><span>Overall</span></div><div><b>${p.pot}</b><span>Potential</span></div>`}<div><b>${st[0] ? f1(st[2] / st[0]) : "–"}</b><span>Points</span></div><div><b>${st[0] ? f1(st[3] / st[0]) : "–"}</b><span>Rebounds</span></div><div><b>${st[0] ? f1(st[4] / st[0]) : "–"}</b><span>Assists</span></div><div><b>${st[0] ? f1(st[1] / st[0]) : "–"}</b><span>Minutes</span></div></div>`);
		if (!hid()) parts.push(PP_BARS.filter((x) => p.r[x[2]] != null).map(([, , k, l]) => PP_bar(l, p.r[k])).join(""));
		if (p.r.length >= 17) { const sy = styleOf(p); parts.push(`<h2 class="d" style="font-size:22px">How he plays</h2>${sy.length ? sy.map(([l, w]) => `<p class="note"><b>${esc(l)}:</b> ${esc(w)}.</p>`).join("") : '<p class="note">A role player with no strong tendencies: takes the shots that come to him.</p>'}${hid() ? "" : `${PP_RAT.slice(13).map(([, , k, l]) => PP_bar(l, p.r[k])).join("")}<p class="note">Shot volume is how many of his team's plays he uses (shots, trips to the line and turnovers); getting to the line is how often he draws fouls. ${p.gen || p.est ? "Both are estimates, not real stats," : "Both come from his real stats"} and decide what he does in games.</p>`}`); }
		if (st[9]) parts.push(`<p class="note">Shooting: ${pc(st[8], st[9])} from the field, ${pc(st[7], st[10])} on threes, ${pc(st[11], st[12])} at the line.</p>`);
		if (st[1] >= 8 * st[0] && st[0] >= 5) { const A = advCtx(G.players.map((x) => (off() && x.ls ? x.ls : x.s))); if (A.ok) parts.push(`<p class="note">Advanced: PER ${f1(ADV.per(st, A))}, true shooting ${f1(ADV.ts(st))}%, usage ${f1(ADV.usg(st, A))}%, ${f1(ADV.ewa(st, A))} wins added. Per 36 minutes: ${f1(36 * st[2] / st[1])} points, ${f1(36 * st[3] / st[1])} rebounds, ${f1(36 * st[4] / st[1])} assists.</p>`); }
	} else {
		// A player who has left: his ratings at the end of his last stored season, when the archive has them.
		const c = PP_ar((A) => A.career(id));
		if (c === undefined) parts.push(hid() ? "" : '<p class="note">Loading his ratings…</p>');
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
	// (for a player in the league, the index's line counts the season under way, as "In this league" does; p.c only
	// counts finished seasons, so a rookie would have no career line until the season ends)
	const cc = p ? (w && w.on && w.c ? w.c : p.c) : w && w.c, out = [];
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
	return real.map((x) => ({ S: x[0], real: true, ab: realAb(x[0], x[1]), ovr: hid() ? null : x[2] || null, s: [x[3], x[4], x[5], x[6], x[7], NaN, NaN, x[8], x[9], x[10], x[11], NaN, NaN, NaN, NaN, NaN, NaN] }));
}
const PP_AK = new Set(["per", "ewa", "usg", "astp", "rebp", "stlp", "blkp"]); // advanced numbers measured against the league
const PP_NEG = new Set(["ts", "efg", "tovp"]); // shooting and turnover rates: -1 is the game's "no attempts" (or, for a real season, not known)
// A choice made on one player's page (the playoffs on Stats, a season on Games) stays with that player: another player's
// page opens on his own regular season and his newest season, and Back to the first finds his choice again. (The view,
// per game or totals, is a way of reading and stays for everyone.)
function PP_mine(pid, id, k, P) {
	const m = PP.pick[pid] || (PP.pick[pid] = new Map()), q = PG_Q[pid] || (PG_Q[pid] = {});
	if (PP.pickFor[pid] !== id) { PP.pickFor[pid] = id; if (m.has(id)) q[k] = m.get(id); else delete q[k]; }
	return (v) => { m.delete(id); m.set(id, v); if (m.size > 40) m.delete(m.keys().next().value); };
}
function PP_st(p, e, id, c) {
	if (c === undefined) return '<p class="note">Loading his seasons…</p>';
	if (!c) return '<p class="note">Nothing is kept about his seasons.</p>';
	const me = { id: "pp/stats", name: "Seasons", pickers: [{ pick: "view", opts: PP_VIEWS, def: "pg" }, { k: "ph", label: "Regular season or playoffs", opts: c.po.length ? [["r", "Regular season"], ["p", "Playoffs"]] : [["r", "Regular season"]], def: "r" }] };
	const keep = PP_mine(me.id, id, "ph"), P = PG_params(me), po = P.ph === "p", v = P.v, adv = v === "adv", src = po ? c.po : c.rs, rows = [];
	keep(P.ph);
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
		let x; try { x = (adv && r.A ? colsOf(r.A) : base)[j].v(r); } catch (err) { return null; }
		return PP_NEG.has(k) && x != null && !(x >= 0) ? null : x;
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
	if (hid()) return typeof SC_player === "function" ? SC_player(p, e, id) : "";
	if (c === undefined) return '<p class="note">Loading his ratings…</p>';
	if (!c) return '<p class="note">Nothing is kept about his ratings.</p>';
	const rows = c.yr.map((y) => ({ S: y.s, tid: y.tid, ab: y.tid >= 0 ? PP_ab(y.s, y.tid) : "", age: y.age, ovr: y.ovr, pot: y.pot, r: y.r }));
	// today's ratings: in the season under way, or (in the offseason) for a player with no season on record yet, a draft prospect or a rookie
	if (p && ((!off() && !rows.some((r) => r.S === G.season)) || (off() && !rows.length))) rows.push({ S: G.season + (off() ? 1 : 0), tid: p.tid, ab: p.tid >= 0 ? team(p.tid).ab : "", age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, r: p.r, now: true });
	const real = PP_real(p, e, c).filter((x) => x.ovr != null).map((x) => ({ S: x.S, real: true, ab: x.ab, age: (p || e).born ? x.S - (p || e).born : null, ovr: x.ovr, pot: null, r: null }));
	const all = [...rows, ...real];
	if (!all.length) return '<p class="note">No ratings are kept for him yet: they are written at the end of each season he plays.</p>';
	const cols = [{ k: "sea", t: "Season", sv: (r) => r.S, html: (r) => `<span class="nm">${PP_sea(r.S)}</span>${r.real ? '<span class="sub">real life</span>' : r.now ? '<span class="sub">now</span>' : ""}` },
		{ k: "tm", t: "Team", text: true, sv: (r) => r.ab || (r.tid === -1 ? "FA" : null), html: (r) => (r.real ? esc(r.ab) : r.tid >= 0 ? tlink(r.tid, r.ab, r.S) : r.tid === -1 ? "FA" : "–") },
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
		// (oldest first, as every season picker of the game: ‹ goes back in time, › forward; it opens on his newest)
		const me = { id: "pp/games", name: "Game log", pickers: [{ k: "s", label: "Season", arrows: true, opts: seas.slice().reverse().map((S) => [S, seasonName(S)]), def: seas[0] }] }, keep = PP_mine(me.id, id, "s"), P = PG_params(me), S = +P.s;
		keep(S);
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
			body = `${tbl({ id: "pp-gl", cols, rows: log, sort: "g", dir: -1, find: false, tap: (g) => PP_boxTap(S, g.dk, g.i) })}<p class="note">${PP_n(log.length, "game")}${S < G.season - 1 ? " with a box score kept" : ""}${log.some((g) => g.dk === 999) ? ", the play-in game included" : ""}. Tap a game for its box score.</p>`;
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
	out.push(`<h2 class="d pg-name">Contract</h2><p class="pp-now">${now}</p>${p && p.tid === G.userTid && G.phase !== "playoffs" ? `<div class="pp-rel">${releaseBtn(p)}</div>` : ""}`); // Release: here, not at the top of every part
	if (c === undefined) return out.join("") + '<p class="note">Loading his contracts and moves…</p>';
	if (!c) return out.join("") + '<p class="note">Nothing more is kept about him.</p>';
	const sal = c.yr.filter((y) => y.sal != null && y.sal > 0).map((y) => ({ S: y.s, tid: y.tid, sal: y.sal, exp: y.exp }));
	if (p && p.tid >= 0 && !sal.some((x) => x.S === G.season) && !off()) sal.push({ S: G.season, tid: p.tid, sal: p.sal, exp: p.exp, now: true });
	if (sal.length) out.push(`<h2 class="d" style="font-size:22px">Salary by season</h2>${tbl({ id: "pp-sal", rows: sal, sort: "sea", dir: -1, find: false, cols: [{ k: "sea", t: "Season", sv: (x) => x.S, html: (x) => `<span class="nm">${PP_sea(x.S)}</span>${x.now ? '<span class="sub">now</span>' : ""}` }, { k: "tm", t: "Team", text: true, sv: (x) => PP_ab(x.S, x.tid) || null, html: (x) => (x.tid >= 0 ? tlink(x.tid, PP_ab(x.S, x.tid), x.S) : "Unsigned") }, { k: "sal", t: "Salary", v: (x) => x.sal, fmt: (v) => money(v), tip: "A year" }, { k: "exp", t: "Through", v: (x) => x.exp, fmt: (v) => seasonName(v), tip: "The last season of that contract" }] })}<p class="note">What he was paid each season, as it stood at the season's end${sal.some((x) => x.now) ? " (this season: today)" : ""}.</p>`);
	const tx = c.tx.map((r) => ({ S: r[0], day: r[2], kind: r[3], w: PP_ar((A) => A.txWords(r.slice(1), r[0])) || "" }));
	if (!tx.some((x) => x.kind === 1) && e && e.dp && !(c.tx || []).length) tx.push({ S: e.dp[0], day: 2001, kind: 1, w: `Drafted ${ORD(e.dp[1])} by ${PP_ab(e.dp[0], e.dp[2])}` });
	out.push(`<h2 class="d" style="font-size:22px">Moves</h2>${tx.length ? tbl({ id: "pp-tx", rows: tx, sort: "when", dir: -1, find: false, cols: [{ k: "when", t: "When", sv: (x) => x.S * 1e4 + x.day + 2, html: (x) => `<span class="nm">${seasonName(x.S)}</span><span class="sub">${esc(PP_ar((A) => A.dayName(x.day)) || "")}</span>` }, { k: "w", t: "What happened", text: true, sv: (x) => x.w, html: (x) => esc(x.w) }] }) : '<p class="mute">No moves are on record for him.</p>'}`);
	const inj = c.inj.map((r) => ({ S: r[0], day: r[2], tid: r[3], g: r[4], what: r[5] }));
	out.push(`<h2 class="d" style="font-size:22px">Injuries</h2>${inj.length ? tbl({ id: "pp-inj", rows: inj, sort: "when", dir: -1, find: false, cols: [{ k: "when", t: "When", sv: (x) => x.S * 1e4 + x.day + 2, html: (x) => `<span class="nm">${seasonName(x.S)}</span><span class="sub">${esc(PP_ar((A) => A.dayName(x.day)) || "")}</span>` }, { k: "what", t: "What", text: true, sv: (x) => String(x.what || ""), html: (x) => esc(x.what || "Injury") }, { k: "g", t: "Games out", v: (x) => x.g, tip: "Games he was due to miss" }, { k: "tm", t: "Team", text: true, sv: (x) => PP_ab(x.S, x.tid) || null, html: (x) => (x.tid >= 0 ? tlink(x.tid, PP_ab(x.S, x.tid), x.S) : "–") }] }) : '<p class="mute">No injuries are on record for him.</p>'}`);
	const since = PP_ar((A) => A.since()), on = since && since.on, first = Math.min(...[...c.rs, ...c.po].map((r) => r.s), e && e.dp ? e.dp[0] : 9999, (p || e || {}).dy || 9999);
	if (on && first < on && on > G.start && !(p && p.tid === -2)) out.push(`<p class="note">Moves and injuries are kept from ${seasonName(on)} on; earlier ones are not known.</p>`); // (not for a draft prospect: he has had no moves yet)
	return out.join("");
}

/* ---------- a box score of any season ----------
   The season under way: gbox. Any other season: Stage 29's spbox (pg-stats.js), the one pop-up for a kept game of a past
   season. This file drew its own copy (ppbox) while the two stages were built apart; at their merge spbox was kept and
   ppbox only forwards to it, so an address or a tap written as ppbox still opens the same box score. */
SHEETS.ppbox = (s) => (SHEETS.spbox ? SHEETS.spbox(s) : "");
SHEETS.ppbox.addr = true;
ACTS.ppbox = (d) => { const S = +d.s, dk = +d.d, i = +d.i; if (![S, dk, i].every(Number.isInteger)) return false; const t = PP_boxTap(S, dk, i); UI.sheet = t.a === "gbox" ? { k: "gbox", d: dk, i, id: dk + "-" + i } : { k: "spbox", s: S, d: dk, i }; };
// Opens the box score of any kept game from code: PP_box(2031, 40, 2).
function PP_box(S, d, i) { return act("ppbox", { s: S, d, i }); }

/* ---------- Players > All players: everyone who ever played in this league ----------
   From the archive's index of everyone ever (ARCH.index()): numbers are this league's (regular season), best overall
   is his best season's. Rows are built once per index (the index is a new Map whenever the league moves on). */
const PP_yrs = (e) => (e.first && e.last ? (e.first === e.last ? seasonName(e.first) : `${e.first - 1}–${e.last}`) : "");
function PP_allRows() {
	const m = PP_ar((A) => A.index()); if (m === undefined) return undefined; if (!m) return null;
	if (PP.all && PP.allKey === m) return PP.all;
	const rows = [];
	for (const e of m.values()) {
		const t = e.t, gp = t && t[1] > 0 ? t[1] : 0;
		if (!gp && !(e.on && e.tid >= -1)) continue; // prospects and players who never got a game are not "players who played"
		rows.push({ id: e.id, n: e.n, pos: e.pos || "", yrs: PP_yrs(e), first: e.first || 0, tid: e.tid, ab: e.ab || "", last: e.last || e.left || G.season, gp, t, peak: e.peak || 0, hof: !!e.hof, on: !!e.on,
			now: e.on ? (e.tid >= 0 ? "Playing" : "Free agent") : PP_status(e) });
	}
	PP.all = rows; PP.allKey = m; return rows;
}
addPage({ id: "players/all", name: "All players", ord: 40, hint: "Everyone who has ever played in this league, the ones who left too", words: "every player ever all time retired former gone career find search list",
	pickers: [{ pick: "view", opts: [["pg", "Per game"], ["tot", "Totals"]], def: "pg" }, { k: "w", label: "Which players", opts: [["all", "Everyone"], ["now", "In the league now"], ["gone", "Gone"], ["hof", "Hall of Fame"]], def: "all" }],
	also: [["players/hof", "Hall of Fame"], ["players/compare", "Compare"], ["stats/alltime"], ["stats/players", "Player stats"]],
	draw: (P) => {
		const all = PP_allRows();
		if (all === undefined) return '<section><p class="note">Loading everyone who ever played…</p></section>';
		if (!all) return '<section><p class="mute">The league\'s records cannot be read on this device right now.</p></section>';
		const rows = all.filter((r) => (P.w === "now" ? r.on : P.w === "gone" ? !r.on : P.w === "hof" ? r.hof : true)), tot = P.v === "tot", v = (i) => (r) => (r.t && r.gp ? (tot ? r.t[i] : r.t[i] / r.gp) : null);
		const cols = [{ k: "n", t: "Player", text: true, sv: (r) => r.n, html: (r, n) => `<span class="nm">${plink(r.id, n + ". " + r.n)}</span><span class="sub">${esc(r.pos)}${r.yrs ? " · " + esc(r.yrs) : ""}</span>` },
			{ k: "tm", t: "Team", text: true, sv: (r) => r.ab || null, html: (r) => (r.tid >= 0 && r.ab ? tlink(r.tid, r.ab, r.last) : r.ab ? esc(r.ab) : "–"), tip: "His team now, or the last he played for" }, // (no team to show, a free agent now for one: after every team, both ways)
			{ k: "gp", t: "GP", v: (r) => r.gp || null, tip: "Games played in this league" }, { k: "pts", t: "Pts", v: v(3), dp: tot ? 0 : 1, tip: "Points" }, { k: "reb", t: "Reb", v: v(4), dp: tot ? 0 : 1, tip: "Rebounds" }, { k: "ast", t: "Ast", v: v(5), dp: tot ? 0 : 1, tip: "Assists" },
			...(hid() ? [] : [{ k: "peak", t: "Best", v: (r) => r.peak || null, tip: "His best overall rating in a season he played" }]), { k: "now", t: "Now", text: true, v: (r) => r.now }];
		const k = PP_ar((A) => A.keptLine()) || "";
		return `<section>${tbl({ id: "pp-all-" + P.v, qid: "pp-all", cols, rows, sort: tot ? "pts" : "gp", findWord: "Find a player by name", findOpen: true, tap: (r) => ({ a: "player", id: r.id }), tint: (r) => (r.hof ? "hof" : r.on && r.tid === G.userTid ? "me" : ""), empty: P.w === "hof" ? ((G.hof || []).length ? "Its members all played before the league kept every player's records: the Hall of Fame page lists them." : "Nobody is in the Hall of Fame yet.") : P.w === "gone" ? (k ? "Nobody who has left is on record yet. " + k : "Nobody has left the league yet.") : "Nobody has played a game yet." })}<p class="note">Everyone who has played a game in this league, and everyone in it now, with his numbers here (regular season)${tot ? ", added up" : ", per game"}. ${hid() ? "" : "Best is his best overall rating in a season he played; "}Now says where he is. Tap a column to sort, or a player for his page.${k ? " " + esc(k) : ""}</p></section>`;
	} });

/* ---------- Players > Hall of Fame ----------
   Everyone voted in (index entries with a class, and older saves' name-only rows), with the game's own rule. */
function PP_hofRows() {
	const m = PP_ar((A) => A.index()); if (m === undefined) return undefined;
	const key = (m || "") && m, n = (G.hof || []).length; if (PP.hof && PP.hofKey === key && PP.hof.n === n) return PP.hof.rows;
	const rows = [], seen = new Set();
	for (const e of m ? m.values() : []) if (e.hof) { seen.add(e.id); rows.push({ id: e.id, n: e.n, pos: e.pos || "", yrs: PP_yrs(e), cls: e.hof, c: e.c || [0, 0, 0, 0], mvp: e.mvp || 0, peak: e.peak || null, mine: false }); }
	for (const h of G.hof || []) if (!(h.id != null && seen.has(h.id)) && !rows.some((r) => r.n === h.n && r.cls === h.y)) rows.push({ id: h.id != null ? h.id : null, n: h.n, pos: "", yrs: "", cls: h.y, c: [h.gp || 0, h.pts || 0, null, null], mvp: h.mvp || 0, peak: null, old: true });
	PP.hof = { rows, n }; PP.hofKey = key; return rows;
}
const PP_HOFRULE = "A player goes in when he retires with 17,000 career points (his real seasons before this league count), or after winning an MVP or four All-League first teams in this league.";
addPage({ id: "players/hof", nav: "hof", name: "Hall of Fame", ord: 50, hint: "The retired greats of this league, and how a player gets in", words: "hall fame retired legends greats inducted class",
	also: [["players/all", "All players"], ["league/history", "History"], ["stats/alltime"]],
	draw: () => {
		const all = PP_hofRows();
		if (all === undefined) return '<section><p class="note">Loading…</p></section>';
		const pg = (i) => (r) => (r.c[0] && r.c[i] != null ? r.c[i] / r.c[0] : null);
		const cols = [{ k: "n", t: "Player", text: true, sv: (r) => r.n, html: (r) => `<span class="nm">${r.id != null ? plink(r.id, r.n) : pname(r.n)}</span><span class="sub">${esc(r.pos)}${r.yrs ? (r.pos ? " · " : "") + esc(r.yrs) : ""}</span>` },
			{ k: "cls", t: "Class", v: (r) => r.cls, tip: "The season after which he went in" }, { k: "gp", t: "GP", v: (r) => r.c[0] || null, tip: "Career games" }, { k: "ppg", t: "Pts", v: pg(1), dp: 1, tip: "Points a game" }, { k: "rpg", t: "Reb", v: pg(2), dp: 1, tip: "Rebounds a game" }, { k: "apg", t: "Ast", v: pg(3), dp: 1, tip: "Assists a game" },
			{ k: "pts", t: "Points", v: (r) => r.c[1] || null, tip: "Career points", fmt: (x) => x.toLocaleString() }, { k: "mvp", t: "MVP", v: (r) => r.mvp, tip: "MVP awards in this league" }, ...(hid() ? [] : [{ k: "peak", t: "Best", v: (r) => r.peak, tip: "His best overall rating in a season he played" }])];
		return `<section><p class="note pp-rule"><b>How a player gets in.</b> ${PP_HOFRULE}</p>${tbl({ id: "pp-hof", cols, rows: all, sort: "cls", findWord: "Find a member", tap: (r) => (r.id != null && PG_can(r.id) ? { a: "player", id: r.id } : null), empty: "Nobody is in the Hall of Fame yet. The first class comes in when a great player retires." })}<p class="note">Pts, Reb and Ast are a game, Points his career total; career numbers count his real seasons before this league, as the rule does.${all.some((r) => r.old) ? " Members who retired before the league kept every player's records show what it kept then: name, class, games, points and MVPs." : ""} Tap a column to sort, or a member for his page.</p></section>`;
	} });

/* ---------- Players > Watch list ---------- */
ACTS.ppunwatch = (d) => { const p = byId(+d.id); if (!p) return false; p.w = 0; save(); };
addPage({ id: "players/watch", name: "Watch list", ord: 60, hint: "The players you starred, with their numbers and contracts", words: "watch list starred follow favourites favorites",
	also: [["players/all", "All players"], ["players/compare", "Compare"], ["stats/players", "Player stats", { w: "watch" }]],
	draw: () => {
		const plus = off() ? 1 : 0, rows = G.players.filter((p) => p.w && p.tid >= -2), st = (p) => (off() && p.ls ? p.ls : p.s), pgv = (i) => (p) => (st(p)[0] ? st(p)[i] / st(p)[0] : null);
		if (!rows.length) return '<section><p class="mute">Nobody is on your watch list yet.</p><p class="note">Open any player\'s page (tap his name anywhere) and tap <b>Add to watch list</b>. He shows up here with his team, this season\'s numbers and his contract.</p></section>';
		const cols = [{ k: "n", t: "Player", text: true, sv: (p) => p.n, html: (p) => `<span class="nm">${plink(p.id, p.n)}</span><span class="sub">${p.tid >= 0 ? tlink(p.tid) : p.tid === -1 ? "Free agent" : "Prospect"} · ${esc(p.pos)}</span>` },
			{ k: "age", t: "Age", v: (p) => age(p) + plus, dir: 1 }, ...(hid() ? [hrCol()] : [{ k: "ovr", t: "Ovr", v: (p) => p.ovr, tip: "Overall" }, { k: "pot", t: "Pot", v: (p) => p.pot, tip: "Potential" }]),
			{ k: "gp", t: "GP", v: (p) => st(p)[0] || null }, { k: "pts", t: "Pts", v: pgv(2), dp: 1 }, { k: "reb", t: "Reb", v: pgv(3), dp: 1 }, { k: "ast", t: "Ast", v: pgv(4), dp: 1 },
			{ k: "sal", t: "Contract", v: (p) => (p.tid >= 0 ? p.sal : null), html: (p) => (p.tid >= 0 ? `${money(p.sal)}<span class="sub">to ${seasonName(p.exp)}</span>` : p.tid === -1 ? '<span class="sub">free agent</span>' : '<span class="sub">prospect</span>') },
			{ k: "x", t: "", sort: false, html: (p) => `<button class="btn alt pp-rm" data-a="ppunwatch" data-id="${p.id}" aria-label="Take ${esc(p.n)} off the watch list">Remove</button>` }];
		return `<section>${tbl({ id: "pp-watch", cols, rows, sort: "ovr", find: rows.length > 10 ? undefined : false, findWord: "Find a player", tap: (p) => ({ a: "player", id: p.id }), tint: (p) => (p.tid === G.userTid ? "me" : "") })}<p class="note">${PP_n(rows.length, "player")} you starred. Numbers are ${off() ? "last season's" : "this season's"}, per game. Remove takes him off the list; a player who retires leaves it.</p></section>`;
	} });

/* ---------- Players > Compare: two players, anyone who ever played ----------
   a and b are the page's hidden pickers (they ride in the address); each is chosen by typing a name. With both in the
   league, today's side-by-side table and its Claude button (slot compare-bottom) come first, exactly as on a player's
   page. Then numbers for his career or one season, from the archive, the better of each pair in bold. */
const PP_CMPID = "players/compare";
const PP_okId = (v) => v !== "" && v != null && Number.isFinite(+v) && (!!byId(+v) || !!PP_who(+v));
function PP_cmpPick(k) {
	const q = PG_Q[PP_CMPID] || {}, v = q[k] != null ? q[k] : k === "a" && UI.cmp != null ? UI.cmp : null;
	return [["", "Nobody"], ...(v != null && PP_okId(v) ? [[+v, "Player " + v]] : [])];
}
const PP_CQ = { a: "", b: "" }; // what is typed in each search box (memory)
function PP_find(text, max) {
	const ws = navNorm(text).trim().split(/[\s\-.']+/).filter(Boolean); if (!ws.length) return [];
	const hit = (n) => { const parts = navNorm(n).split(/[\s\-.']+/); return ws.every((w) => parts.some((x) => x.startsWith(w))); };
	const now = G.players.filter((p) => p.tid >= -2 && hit(p.n)).sort((a, b) => b.ovr - a.ovr).slice(0, max).map((p) => ({ id: p.id, n: p.n, sub: `${p.tid >= 0 ? team(p.tid).ab : p.tid === -1 ? "Free agent" : "Prospect"} · ${p.pos} · ${hid() ? say(p) : p.ovr + " overall"}` }));
	const gone = (PP_ar((A) => A.find(text, max)) || []).map((e) => ({ id: e.id, n: e.n, sub: [PP_yrs(e), PP_status(e), e.ab ? "last " + e.ab : ""].filter(Boolean).join(" · ") }));
	return [...now, ...gone].slice(0, max);
}
function PP_findList(k) { const q = PP_CQ[k] || ""; if (!q.trim()) return ""; const l = PP_find(q, 8); return l.length ? `<div class="list pp-hits">${l.map((x) => `<button class="pp-hit" data-a="ppcmpset" data-k="${k}" data-id="${x.id}"><b>${esc(x.n)}</b><span class="sub">${esc(x.sub)}</span></button>`).join("")}</div>` : `<p class="mute">Nobody by that name${PP_A() && PP_ar((A) => A.gone()) === undefined ? " yet (still reading the records)" : ""}.</p>`; }
if (typeof document !== "undefined" && typeof document.addEventListener === "function") document.addEventListener("input", (e) => { const i = e.target, k = i && i.dataset ? i.dataset.ppq : null; if (k !== "a" && k !== "b") return; PP_CQ[k] = String(i.value || "").slice(0, 30); const box = document.querySelector(`[data-pphits="${k}"]`); if (box) box.innerHTML = look("u", () => PP_findList(k)); });
ACTS.ppcmpset = (d) => { const k = d.k === "b" ? "b" : "a"; PG_set(PP_CMPID, k, d.id == null ? "" : String(d.id)); PP_CQ[k] = ""; UI.keepScroll = true; };
function PP_cmpSlot(k, v) {
	const id = v === "" || v == null ? null : +v, w = id != null ? byId(id) || PP_who(id) : null, label = k === "a" ? "First player" : "Second player";
	if (w) return `<div class="pp-who"><span><span class="sub">${label}</span><b>${plink(id, w.n)}</b><span class="sub">${w.tid >= 0 && (byId(id) || w.on) ? esc(team(w.tid).ab) : esc(PP_status(w.on ? PP_who(id) || w : w) || "")}</span></span><button class="btn alt" data-a="ppcmpset" data-k="${k}" data-id="">Change</button></div>`;
	return `<div class="pp-who pp-q"><label class="sub" for="ppq-${k}">${label}</label><input type="text" id="ppq-${k}" data-ppq="${k}" inputmode="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="30" placeholder="Type a name" value="${esc(PP_CQ[k] || "")}"><div data-pphits="${k}">${PP_findList(k)}</div></div>`;
}
// One player's numbers for the table: his career here (index totals) or one season (his career rows); ratings at the end
// of that season (or now, for his career while he is in the league).
function PP_cmpLine(id, y) {
	const p = byId(id), e = PP_who(id); if (!e) return e;
	const aw = (lab) => (e.aws || []).filter((x) => x[1] === lab && (y === "c" || x[0] === +y)).length;
	let s = null, r = null, ovr = null, pot = null;
	if (y === "c") { s = e.t ? e.t.slice(1) : null; if (p) { r = p.r; ovr = p.ovr; pot = p.pot; } else { const c = PP_ar((A) => A.career(id)); if (c === undefined) return undefined; const q = c && c.yr.slice().reverse().find((x) => x.r); if (q) { r = q.r; ovr = q.ovr; pot = q.pot; } } }
	else { const c = PP_ar((A) => A.career(id)); if (c === undefined) return undefined; const row = c && c.rs.find((x) => x.s === +y && x.tot !== 2); s = row ? row.st : null; const q = c && c.yr.find((x) => x.s === +y); if (q) { r = q.r; ovr = q.ovr; pot = q.pot; } }
	return { n: e.n, s, r, ovr, pot, peak: e.peak || null, mvp: aw("MVP"), all: aw("All-League") + aw("All-League 2nd team") + aw("All-League 3rd team"), star: aw("All-Star"), age: y === "c" ? (p ? age(p) + (off() ? 1 : 0) : null) : e.born ? +y - e.born : null };
}
addPage({ id: PP_CMPID, name: "Compare", ord: 70, hint: "Two players side by side: anyone who ever played", words: "compare side by side versus vs two players head",
	pickers: () => {
		const q = PG_Q[PP_CMPID] || {}, a = q.a != null && q.a !== "" ? +q.a : UI.cmp, b = q.b != null && q.b !== "" ? +q.b : null, seas = new Set();
		for (const id of [a, b]) { if (id == null || !Number.isFinite(id)) continue; const c = PP_ar((A) => A.career(id)); for (const r of (c && c.rs) || []) seas.add(r.s); }
		return [{ k: "a", hide: true, opts: () => PP_cmpPick("a"), def: "" }, { k: "b", hide: true, opts: () => PP_cmpPick("b"), def: "" }, { k: "y", label: "Which numbers", opts: [["c", "Career"], ...[...seas].sort((x, y2) => y2 - x).map((S) => [S, seasonName(S)])], def: "c" }];
	},
	also: [["players/all", "All players"], ["players/watch", "Watch list"], ["players/hof", "Hall of Fame"]],
	draw: (P) => {
		const a = P.a === "" ? (UI.cmp != null && PP_okId(UI.cmp) ? UI.cmp : "") : P.a, b = P.b;
		const top = `<section class="pp-cmp">${PP_cmpSlot("a", a)}${PP_cmpSlot("b", b)}</section>`;
		if (a === "" || b === "") return `${top}<section><p class="note">Choose two players: type part of a name, then tap him. Anyone who ever played in this league can be found, the ones who left too. On a player's page, Compare with… picks him as the first.</p></section>`;
		if (+a === +b) return `${top}<section><p class="mute">That is the same player twice. Change one of them.</p></section>`;
		const A0 = byId(+a), B0 = byId(+b), out = [];
		if (A0 && B0) out.push(`<section><h2 class="d" style="font-size:22px">Today</h2>${PP_cmpTable(A0, B0)}${slot("compare-bottom", A0, B0)}</section>`);
		const x = PP_cmpLine(+a, String(P.y)), y = PP_cmpLine(+b, String(P.y));
		if (x === undefined || y === undefined) return top + out.join("") + '<section><p class="note">Loading…</p></section>';
		if (!x || !y) return top + out.join("") + '<section><p class="mute">One of them is not in the league\'s records.</p></section>';
		const g = (o, i) => (o.s && o.s[0] ? o.s[i] / o.s[0] : null), pc = (o, m, t) => (o.s && o.s[t] ? 100 * o.s[m] / o.s[t] : null);
		const lines = [["Games", (o) => (o.s ? o.s[0] : null), 0], ["Minutes", (o) => g(o, 1), 1], ["Points", (o) => g(o, 2), 1], ["Rebounds", (o) => g(o, 3), 1], ["Assists", (o) => g(o, 4), 1], ["Steals", (o) => g(o, 5), 1], ["Blocks", (o) => g(o, 6), 1], ["Threes made", (o) => g(o, 7), 1], ["Turnovers", (o) => g(o, 14), 1, true],
			["Field goals", (o) => pc(o, 8, 9), 1, false, "%"], ["Threes", (o) => pc(o, 7, 10), 1, false, "%"], ["Free throws", (o) => pc(o, 11, 12), 1, false, "%"],
			...(hid() ? [] : [["Overall", (o) => o.ovr, 0], ["Potential", (o) => o.pot, 0]]), ...(P.y === "c" ? [...(hid() ? [] : [["Best overall", (o) => o.peak, 0]]), ["MVP", (o) => o.mvp, 0], ["All-League teams", (o) => o.all, 0], ["All-Star", (o) => o.star, 0]] : []), ["Age", (o) => o.age, 0, true],
			...(hid() ? [] : PP_RAT).map(([, , i, l]) => [l, (o) => (o.r && o.r[i] != null ? o.r[i] : null), 0])];
		const rows = lines.map(([l, f, dp, low, unit]) => ({ l, a: f(x), b: f(y), dp, low, unit })).filter((r) => r.a != null || r.b != null);
		const cell = (r, me, them) => { const v = r[me], o = r[them]; if (v == null) return "–"; const best = o != null && (r.low ? v < o : v > o) && !["Age", "Games", "Minutes"].includes(r.l); const t = (r.dp ? v.toFixed(1) : String(v)) + (r.unit || ""); return best ? `<b>${t}</b>` : t; };
		const cols = [{ k: "l", t: P.y === "c" ? "Career" : seasonName(+P.y), sort: false, html: (r) => esc(r.l) }, { k: "a", t: x.n, sort: false, html: (r) => cell(r, "a", "b") }, { k: "b", t: y.n, sort: false, html: (r) => cell(r, "b", "a") }];
		out.push(`<section>${tbl({ id: "pp-cmp", cols, rows, pager: false, find: false })}<p class="note">${P.y === "c" ? "His numbers in this league, per game (regular season)" + (hid() ? "." : ", and his ratings now or at the end of his last season.") : `${seasonName(+P.y)}, per game (regular season)${hid() ? "" : ", and ratings at that season's end"}.`} The better of each pair is in bold. Choose a season above to compare one year.</p></section>`);
		return top + out.join("");
	} });

/* ---------- Players > Trade: the other team ----------
   The kit's team picker (every team but yours, with arrows that go round) in the trade screen's title row, and under it
   that team's record, its place in its conference and its last ten games; office.js's direction line follows (slot
   trade-team). The picker's value and UI.tradeTid follow each other: a choice on the picker becomes the other team (and
   clears what you had asked for from the old one, as the old list did); a team chosen elsewhere (Trade for him, Ask
   about him, a deal loaded by an advisor) becomes the picker's value. app.js's tradeView calls the two functions. */
const PP_TW = "players/tradewith";
function PP_tradeSync() {
	const q = PG_Q[PP_TW], v = q && q.t != null && q.t !== "" ? +q.t : null;
	if (v != null && v !== PP.tw && G.teams[v] && v !== G.userTid) { UI.tradeTid = v; UI.tradeB = []; UI.tradePB = []; UI.block = null; }
}
function PP_tradeHead(o) {
	PG_set(PP_TW, "t", o.tid); PP.tw = o.tid;
	const me = { id: PP_TW, name: "Trade", pickers: [{ pick: "team", label: "Trade with", opts: () => G.teams.filter((t) => t.tid !== G.userTid).sort((a, b) => (a.region + a.name < b.region + b.name ? -1 : 1)).map((t) => [t.tid, `${t.region} ${t.name}`, t.ab]), def: o.tid }] };
	const conf = standings(o.cid), place = conf.indexOf(o) + 1, games = o.w + o.l;
	const l10 = [], sc = G.sc || {}; for (const dk of Object.keys(sc).map(Number).filter((d) => d < 999).sort((a, b) => b - a)) { for (const g of sc[dk]) if (g[0] === o.tid || g[1] === o.tid) l10.push((g[0] === o.tid ? g[2] > g[3] : g[3] > g[2]) ? 1 : 0); if (l10.length >= 10) break; }
	const ten = l10.slice(0, 10), w10 = ten.reduce((a, x) => a + x, 0);
	const rec = games ? `${o.w}–${o.l}${off() ? " last season" : ""}, ${ORD(place)} in the ${o.cid ? "West" : "East"}${ten.length >= 5 && !off() ? `, ${w10}–${ten.length - w10} in the last ${ten.length}` : ""}` : "no games yet this season";
	return `${pickRow(me)}<p class="note pp-trec"><b>${esc(o.region)} ${esc(o.name)}</b>: ${rec}. ${tlink(o.tid, "Their roster")}</p>`;
}

/* ---------- the draft class, on the kit (Stage 33a) ----------
   The prospects of the Draft and Scouting screens were one table of every prospect (the draft page was nine screens
   long). Now they are a kit table: ten a page to start (25, 50 or all), search by name; the headings sort as the Sort
   chips did (Rank: your scouts' order, Age: youngest first, Ovr, Pot; a second tap turns the order round); the Show
   chips filter by position as before. Each row reads as before and a tap opens the prospect (and Draft, on your pick).
   l is "draft" or "scout": each keeps its own sort, page and position. */
function PP_prospects(l, ps) {
	try {
		const P = poolInfo(), plus = off() ? 1 : 0, st = listOpts(l, ["rank", "ovr", "pot", "young"], "rank"), pos = st.pos || "", rows = ps.filter((p) => !pos || p.pos.includes(pos)), rk = (p) => P.rank.get(p.id);
		const show = `<div class="sortbar"><span>Show</span>${POSF.map(([k, t]) => `<button class="chip" aria-pressed="${pos === k}" data-a="lpos" data-l="${l}" data-k="${k}">${t}</button>`).join("")}</div>`;
		const cols = [{ k: "n", t: "Prospect", text: true, sv: (p) => p.n, html: (p) => { const s = P.str(p); return `<span class="nm">${esc(p.n)}</span><span class="sub">${esc(p.pos)} · ${ht(p)}${s.length ? " · " + esc(s.join(", ")) : ""}</span><span class="sub">${projLabel(rk(p))}${realNo(p) ? ` · really went #${p.slot}` : ""}</span>`; } },
			{ k: "rank", t: "Rank", v: rk, dir: 1, tip: "Your scouts' rank: it mixes how good he is now and how good he could become" }, ...(hid() ? [hrCol()] : [{ k: "ovr", t: "Ovr", v: (p) => p.ovr, fmt: (v) => `<b class="pp-ovr">${v}</b>`, tip: "How good he is now" }, { k: "pot", t: "Pot", v: (p) => p.pot, tip: "How good he could become" }]), { k: "age", t: "Age", v: (p) => age(p) + plus, dir: 1, tip: "Youngest first" }];
		return `${show}${tbl({ id: "pp-pr-" + l, cols, rows, sort: "rank", dir: 1, findWord: "Find a prospect", tap: (p) => ({ a: "player", id: p.id }), rowCls: () => "fit", empty: "Nobody here." })}<p class="note">${hid() ? "Scouts is what they think he is now, and what he could become; they can be wrong." : "Ovr is how good he is now; Pot is how good he could become."} Rank is your scouts' order, which mixes the two. Tap a heading to sort; tap a prospect to see him.</p>`;
	} catch (e) { featureFailed("prospects", e); return '<p class="note">The list could not be shown. Close and open this page again.</p>'; }
}

/* ---------- Players > Free agents: everyone, on the kit ----------
   The list used to stop at the first 80. Now every free agent is in one kit table (ten a page to start, 25, 50 or all;
   search by name); its headings sort as the Sort chips did (Overall, Potential, Age: youngest first, Ask: cheapest
   first, Points, Rebounds, Assists, and Minutes); the Show chips (positions, Only ones I can sign) filter it as before.
   Each row reads as before: name, injury, MVP star, position, age, style, his price to you, and whether you can sign
   him or how much room you lack. app.js's free-agent screen calls this with its own rules for can and shortBy. */
function PP_faList(ps, can, shortBy) {
	try {
		const plus = off() ? 1 : 0, l = (UI.ls = UI.ls || {}), st = (l.fa = l.fa || { k: "ovr", pos: "", rev: false }), last = hid() && !off(), pos = st.pos || "";
		const rows = ps.filter((p) => !pos || p.pos.includes(pos)), s = (p) => (off() && p.ls ? p.ls : last && !(p.s && p.s[0] >= 10) ? hrLast(p) : p.s), pgv = (k) => (p) => (s(p)[0] ? s(p)[k] / s(p)[0] : null);
		const show = `<div class="sortbar"><span>Show</span><button class="chip" aria-pressed="${!!UI.faOnly}" data-a="faonly" data-k="${UI.faOnly ? "" : "1"}">Only ones I can sign</button>${POSF.map(([k, t]) => `<button class="chip" aria-pressed="${pos === k}" data-a="lpos" data-l="fa" data-k="${k}">${t}</button>`).join("")}</div>`;
		const cols = [{ k: "n", t: "Player", text: true, sv: (p) => p.n, html: (p) => { const sb = shortBy ? shortBy(p) : 0; return `<span class="nm">${plink(p.id, p.n)}${p.inj ? `<span class="tag">OUT ${p.inj}</span>` : ""}${p.aw ? ' <span class="mute">★</span>' : ""}</span><span class="sub">${esc(p.pos)} · ${age(p) + plus}${tags(p) ? " · " + tags(p) : ""} · <b style="color:var(--ink)">${money(userAsk(p))}</b> a year, ${p.askY} yr${p.askY > 1 ? "s" : ""}</span>${can(p) ? '<span class="sub good">✓ You can sign him</span>' : sb > .05 ? `<span class="sub">Needs ${money(sb)} more cap room</span>` : ""}`; } },
			...(hid() ? [hrCol()] : [{ k: "ovr", t: "Ovr", v: (p) => p.ovr, fmt: (v) => `<b class="pp-ovr">${v}</b>`, tip: "Overall" }, { k: "pot", t: "Pot", v: (p) => p.pot, tip: "Potential" }]), { k: "pts", t: "Pts", v: pgv(2), dp: 1, tip: "Points a game" }, { k: "reb", t: "Reb", v: pgv(3), dp: 1, tip: "Rebounds a game" }, { k: "ast", t: "Ast", v: pgv(4), dp: 1, tip: "Assists a game" },
			// (price and age are in each row's second line too; their columns, after the numbers, are there to sort by)
			{ k: "ask", t: "Ask", v: (p) => userAsk(p), fmt: (v) => money(v), dir: 1, tip: "His price to you, a year" }, { k: "age", t: "Age", v: (p) => age(p) + plus, dir: 1, tip: "Youngest first" }, { k: "min", t: "Min", v: pgv(1), dp: 1, tip: "Minutes a game" }];
		return `${show}${tbl({ id: "pp-fa", cols, rows, sort: "ovr", findWord: "Find a free agent", tap: (p) => ({ a: "player", id: p.id }), rowCls: () => "fit", empty: UI.faOnly ? "Nobody you can sign right now." : "Nobody here." })}<p class="note">Every free agent${pos ? ` at that position` : ""}${UI.faOnly ? " you can sign" : ""}: ${PP_n(rows.length, "player")}.${last ? " Numbers are a game: this season's once he has played ten games, else last season's." : ""} Tap a column to sort (Ask: cheapest first; Age: youngest first); tap it again to turn the order round. Tap a player to see his price and sign him.</p>`;
	} catch (e) { featureFailed("free agents", e); return '<p class="note">The list could not be shown. Close and open this page again.</p>'; }
}
