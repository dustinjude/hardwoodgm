// Front office: trades, draft picks, contracts and the owner (builder 3). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS.
"use strict";

/* ---------- trade screen: how close you are, the cap after, and a bar that keeps the verdict in view (F2, H11) ----------
   tradeCheck() (app.js, trades) returns the numbers; these slots only draw them. */
// How their side sees the value alone (cap and roster rules aside): "ok" they would say yes, "near" they want more,
// "no" not interested. The same thresholds as tradeCheck's messages.
const OF_tone = (c) => (c.ratio == null ? "" : c.get >= c.need ? "ok" : c.get < c.give * .6 ? "no" : "near");
const OF_pct = (c) => Math.round(clamp(c.ratio, 0, 9.99) * 100);
const OF_any = () => UI.tradeA.length + UI.tradeB.length + UI.tradePA.length + UI.tradePB.length > 0;
// "($11.5M over the cap, $8.5M under the tax line)": where a payroll sits against the cap and, once over it, the tax line.
function OF_capWords(after) {
	if (capFree()) return "no salary cap in this league";
	const cap = opt("cap"), tax = TAXL();
	if (after <= cap + 1e-9) return `${money(cap - after)} under the cap`;
	return `${money(after - cap)} over the cap` + (tax < 1e8 ? `, ${after > tax + 1e-9 ? money(after - tax) + " over" : money(tax - after) + " under"} the tax line` : "");
}
// "Roster after: 14 of 15": red when the limit stops the deal. In the re-sign phase your players whose contracts are up
// are not counted (as for the payroll); a side left over 15 by a swap after the draft is told it gets cut to 15.
function OF_rosterWords(x) {
	const stop = rosterOver(x.now, x.n), up = x.up ? `, not counting ${x.up} whose contract${x.up === 1 ? " is" : "s are"} up` : "";
	const cut = x.n > RMAX && !stop ? (x.me ? `. You will need to get down to ${RMAX} before the season starts` : `. They will cut down to ${RMAX} before the season starts`) : "";
	return `Roster after: <b class="${stop ? "bad" : ""}">${x.n} of ${RMAX}</b>${up}${cut}.`;
}
// "You send $18M and get $24.5M." A side with no salary going one way says so in words ("no salary", not "$0M").
function OF_sideLine(x) {
	const nm = x.me ? "You" : `The ${esc(team(x.tid).name)}`, o = x.out > 1e-9, i = x.in > 1e-9;
	const flow = o && i ? `send ${money(x.out)} and get ${money(x.in)}` : o ? `send ${money(x.out)} and get no salary back` : i ? `send no salary and get ${money(x.in)}` : "send no salary and get none";
	return `${nm} ${flow}. ${x.me ? "Your" : "Their"} payroll after: <b>${money(x.after)}</b> (${OF_capWords(x.after)}). ${OF_rosterWords(x)}`;
}
// The most salary a side may take back, as an amount that really fits: rounded down to $0.1M (money() rounds to the
// nearest, so a hard cap's $1.05M showed as $1.1M, which the rule refuses).
const OF_limMoney = (lim) => money(Math.floor(lim * 10 + 1e-6) / 10);
function OF_meter(c, small) {
	const t = OF_tone(c); if (!t) return "";
	return `<div class="of-meter ${t}${small ? " sm" : ""}" role="img" aria-label="${OF_pct(c)}% of what they need"><i style="width:${Math.min(100, OF_pct(c))}%"></i></div>`;
}
addSlot("trade-verdict", (tid, c) => {
	if (!c || c.why === "deadline") return "";
	let h = "";
	if (c.ratio != null) h += `${OF_meter(c)}<p class="note">They value what you're offering at ${OF_pct(c) > 200 ? `<b class="of-tone-${OF_tone(c)}">more than twice</b>` : `<b class="of-tone-${OF_tone(c)}">${OF_pct(c)}%</b> of`} what they need.</p>`;
	if (OF_any()) h += c.sides.map((x) => `<p class="note">${OF_sideLine(x)}</p>`).join("");
	if (c.why === "cap" && c.rule) { const x = c.rule; h += `<p class="note bad">Over the cap, ${x.me ? "you" : "they"} can take back up to <b>${OF_limMoney(x.lim)}</b> in salary for the ${money(x.out)} ${x.me ? "you send" : "they send"}.</p>`; }
	const n = UI.tradeNote; if (n && n.sig === tradeSig() && n.add && n.add.length) h += `<p class="note">"What would it take?" added <b>${esc(n.add.join(", "))}</b>. It tries the pieces you would miss least first and stops as soon as they would say yes.</p>`;
	return h ? `<div class="of-verdict">${h}</div>` : "";
});
// Short names for the bar: players by name, picks as "2026 1st".
const OF_short = (side) => {
	const ps = (side === "A" ? UI.tradeA : UI.tradeB).map(byId).filter(Boolean).map((p) => esc(p.n)), ks = (side === "A" ? UI.tradePA : UI.tradePB).map(pkFind).filter(Boolean).map((k) => esc(pkShort(k)));
	return [...ps, ...ks].join(" + ") || '<span class="mute">nothing yet</span>';
};
function OF_barWords(c) {
	if (c.ok) return "They would accept";
	const x = c.rule, who = x && x.me ? "You" : "They";
	if (c.why === "cap" && x) return x.me ? "Too much salary coming to you" : "Too much salary going to them";
	if (c.why === "roster" && x) return `${who}'d have ${x.n} players`;
	if (c.why === "value") return `${OF_pct(c)}% of what they need`;
	if (c.why === "challenge") return "Over the tax line: Shoestring";
	return c.msg.replace(/\.$/, "");
}
// H11: stays at the bottom of the screen, just above the tabs, while you scroll the two lists, and settles at the end of
// the trade section once you reach it (position: sticky), so it never covers the last rows.
addSlot("trade-bar", (tid, c) => {
	if (!c || !OF_any()) return "";
	const tone = c.ok ? "ok" : c.why === "value" ? OF_tone(c) : "no";
	return `<div class="of-bar" id="of-bar"><p class="of-deal"><span class="mute">You send</span> ${OF_short("A")} <span class="mute">· you get</span> ${OF_short("B")}</p><div class="of-bar-row"><div class="of-bar-v">${OF_meter(c, true)}<b class="of-tone-${tone}">${esc(OF_barWords(c))}</b></div><button class="btn go" data-a="trade" ${c.ok ? "" : "disabled"}>Make this trade</button></div></div>`;
});

/* ---------- draft-day trades (F6) ----------
   Picks not yet made can be traded during the draft (pickOpen, app.js); the trade screen values them by their exact
   slot and the draft order follows the trade (syncDraft). This box on the Draft screen opens the trade screen with a
   pick already ticked: one of yours to trade away, or another team's to trade up for. */
function OF_tradePick(key) {
	const k = pkFind(key); if (!k || !pickOpen(k)) return;
	UI.block = null; UI.tradeA = []; UI.tradeB = []; UI.tradePA = []; UI.tradePB = [];
	if (k.t === G.userTid) UI.tradePA = [key]; else { UI.tradeTid = k.t; UI.tradePB = [key]; }
	UI.tab = "moves"; UI.moves = "trade"; UI.keepScroll = false;
}
ACTS.of_dd = () => { UI.ofDD = !UI.ofDD; };
ACTS.of_trpick = (d) => { OF_tradePick(d.k); };
addSlot("draft-top", (live) => {
	if (!live || !draftOn()) return "";
	const d = G.draft, rows = []; let others = 0;
	for (let i = d.i; i < d.order.length && rows.length < 12; i++) {
		const k = G.picks.find((x) => x.y === G.season && x.r === (i < d.n ? 1 : 2) && x.o === d.orig[i]); if (!k) continue;
		const mine = k.t === G.userTid; if (!mine && (others >= 6 || i >= d.n)) continue; if (!mine) others++;
		rows.push(`<div class="${mine ? "of-mine" : ""}"><span><b>No. ${i + 1}</b> ${mine ? "Your pick" : esc(team(k.t).region + " " + team(k.t).name)}${k.o !== k.t ? ` <span class="sub" style="display:inline">via ${esc(team(k.o).ab)}</span>` : ""}<span class="sub">${i === d.i ? "on the clock" : `${i - d.i} pick${i - d.i === 1 ? "" : "s"} away`}${i < d.n ? "" : " · round 2"}</span></span><button class="btn ${mine ? "go" : "alt"}" data-a="of_trpick" data-k="${pkKey(k)}">${mine ? "Trade this pick" : "Ask about it"}</button></div>`);
	}
	return `<section class="of-dd"><p class="note"><b>Picks can be traded until they are made.</b> A pick's price goes by its exact slot: No. 3 is worth far more than No. 14.</p><button class="btn alt of-dd-btn" data-a="of_dd" aria-expanded="${!!UI.ofDD}">${UI.ofDD ? "Hide the picks" : "Trade a pick"}</button>${UI.ofDD ? `<div class="list">${rows.join("") || '<div class="mute">No picks left to trade.</div>'}</div>` : ""}</section>`;
});

/* ---------- where each computer team is headed (F4) ----------
   teamDirs() / teamDir(tid) / DIRTXT / assetFor / pickFor live in app.js (trades): the trade rules use them. Here: the
   label on a team's page and on the trade screen, the "Who's selling" list, and deadline week. */
const OF_dirLine = (tid) => { if (tid == null || tid === G.userTid) return ""; const d = teamDir(tid), [h, t] = DIRTXT[d]; return `<p class="note of-dir of-dir-${d}"><b>${h}:</b> ${t}.</p>`; };
addSlot("trade-team", (tid) => OF_dirLine(tid));
addSlot("roster-team", (tid) => { const l = OF_dirLine(tid); return l ? `<section><h2 class="d">Front office</h2>${l}</section>` : ""; });
// Veterans on teams building for later: the players most likely to be had. "Ask about him" opens the trade screen with him ticked.
const OF_sellers = (pos) => { const m = teamDirs(), plus = off() ? 1 : 0; return G.players.filter((p) => p.tid >= 0 && p.tid !== G.userTid && m[p.tid] && m[p.tid].d === "build" && age(p) + plus >= 27 && p.ovr >= 70 && (!pos || p.pos.includes(pos))).sort((a, b) => b.ovr - a.ovr); };
ACTS.of_sell = () => { UI.ofSell = !UI.ofSell; };
ACTS.of_sellpos = (d) => { UI.ofSellPos = d.k || ""; };
ACTS.of_ask = (d) => { const p = byId(+d.id); if (!p || p.tid < 0 || p.tid === G.userTid) return; UI.tradeTid = p.tid; UI.tradeA = []; UI.tradePA = []; UI.tradeB = [p.id]; UI.tradePB = []; UI.block = null; UI.ofSell = false; UI.tab = "moves"; UI.moves = "trade"; UI.keepScroll = false; };
addSlot("trade-top", () => {
	if (tradeShut()) return "";
	const pos = UI.ofSellPos || "", all = OF_sellers(""), ps = pos ? all.filter((p) => p.pos.includes(pos)) : all;
	if (!UI.ofSell) return `<section class="of-sell"><button class="btn alt" data-a="of_sell">Who's selling? ${all.length} veteran${all.length === 1 ? "" : "s"}</button></section>`;
	return `<section class="of-sell"><h2 class="d">Who's selling <small>veterans on teams building for later</small></h2><div class="chips">${POSF.map(([k, l]) => `<button class="chip" aria-pressed="${pos === k}" data-a="of_sellpos" data-k="${k}">${l}</button>`).join("")}</div><div class="list">${ps.slice(0, 12).map((p) => `<div><span class="of-who"><b>${plink(p.id, p.n)}</b><span class="sub">${esc(p.pos)} · ${age(p) + (off() ? 1 : 0)} · ${tlink(p.tid)} · ${money(p.sal)} to ${p.exp}</span></span><span class="ovr">${p.ovr}</span><button class="btn alt" data-a="of_ask" data-id="${p.id}">Ask about him</button></div>`).join("") || '<div class="mute">Nobody at that position.</div>'}</div><p class="note">Teams building for later ask less for players 27 and older and pay more for young players and picks. <button class="linkbtn" data-a="of_sell">Hide the list</button></p></section>`;
});
// Deadline week: a news line naming the buyers and sellers, and a few extra deals between them.
const OF_and = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
on("dayEnd", (day, kind) => {
	if (kind !== "regular" || !opt("deadline") || G.god) return; const D = DEADLINE();
	if (G.day === D - 6) {
		const m = teamDirs(), pickN = (d) => G.teams.filter((t) => t.tid !== G.userTid && m[t.tid] && m[t.tid].d === d).sort((a, b) => m[a.tid].rank - m[b.tid].rank), buy = pickN("win").slice(0, 3), sell = pickN("build").slice(-3);
		if (buy.length && sell.length) news(`Deadline week: the ${OF_and(buy.map((t) => t.name))} are buying, and the ${OF_and(sell.map((t) => t.name))} are listening to offers for their veterans.`);
	}
	if (G.day >= D - 6 && G.day < D && Math.random() < .3) aiTrade();
});

/* ---------- contracts that ran out (B9) ----------
   expiring(p) (app.js, trades) greys out your players whose contracts just ended in the re-sign phase, and takeJob()
   frees them when you change teams then. Saves from before this fix can hold a player who was traded in the re-sign
   phase and stayed on a computer team with a contract that had already ended (often still with his asking price):
   give him a one-year deal at his current salary. Runs on every load; a fixed player no longer matches. */
MIGRATIONS.push((g) => {
	if (!g || !Array.isArray(g.players) || typeof g.season !== "number") return;
	const after = g.phase === "resign" || g.phase === "fa";
	for (const p of g.players) {
		if (!p || typeof p.tid !== "number" || p.tid < 0 || p.tid === g.userTid || typeof p.exp !== "number") continue;
		if (after ? p.exp <= g.season : p.exp < g.season) { p.exp = g.season + (after ? 1 : 0); delete p.ask; delete p.askY; }
	}
});

/* ---------- contracts with consequences (F10, R8) ----------
   app.js (contracts): release() and the two-tap Release button, G.dead and deadFor() inside payroll() / committed(), the
   cap sheet's "Released players" list, in-season extensions (extOpen, extAsk, extend, extBox, p.ext). Here: the league
   rule in League settings > Money. Off unless chosen, so older leagues keep their balance. */
SDEF.dead = 0;
{ const g = SOPT.find((x) => x[0] === "Money"); if (g) g[1].push(["dead", "Released players are still paid", [[0, "Off"], [1, "On"]], "When on, releasing one of your players does not free his salary: it stays on your payroll, against the cap and in the luxury tax, until his contract would have ended. Off: his contract comes off your books at once."]); }
// Saves from before this change have no G.dead and no p.ext (nothing owed, no extensions): keep it that way, and tidy a
// malformed list or extension so payroll() never reads one. Idempotent.
MIGRATIONS.push((g) => {
	if (!g || !Array.isArray(g.players)) return;
	if (g.dead != null) g.dead = Array.isArray(g.dead) ? g.dead.filter((d) => d && typeof d.tid === "number" && typeof d.sal === "number" && typeof d.y0 === "number" && typeof d.y1 === "number") : [];
	for (const p of g.players) if (p && p.ext != null && !(typeof p.ext === "object" && typeof p.ext.sal === "number" && typeof p.ext.exp === "number")) delete p.ext;
});

/* ---------- the owner's goals and your GM career (F5) ----------
   app.js (owner): GOALS, setGoals() on seasonStart, the review in ownerReview() (o.g, history rows ut / uab / un / goals /
   gd / fired / foy), foyAward(), ownerHtml() on the Office tab with the slots used here. Here: progress lines, the Home
   card, the career section and the reasons on the fired sheet. */
// Where a goal stands: [words, "ok" | "no" | ""] — "ok" on track (or met), "no" behind (or missed).
const PACE_MIN = 10; // Stage 33a: no "on pace for N wins" before ten games (one game made it 0 or 82)
function OF_goalProg(g) {
	const t = team(G.userTid), done = G.phase !== "regular" && G.phase !== "playoffs", games = t.w + t.l;
	if (g.k === "conf" || g.k === "finals" || g.k === "po") {
		const need = g.k === "po" ? 1 : g.k === "conf" ? 3 : 4;
		if (G.phase === "playoffs") { const out = !!G.ures, rd = G.po ? G.po.round : 0; if (out) return [G.ures, G.ures === "Champions" || (G.po.out && G.po.out[t.tid] >= need) ? "ok" : "no"]; if (G.ures === "" && rd >= need) return [`Met: playing in the ${ROUND[rd].toLowerCase()}`, "ok"]; return [rd === 0 ? "In the play-in" : `In the playoffs: ${ROUND[rd].toLowerCase()}`, ""]; }
		if (done) return ["", ""];
		const st = standings(t.cid), r = st.indexOf(t) + 1, cut = g.k === "po" ? opt("pot") : g.k === "conf" ? Math.max(1, opt("pot") / 4) : 1, pace = games ? Math.round(t.w / games * NG()) : 0;
		return [`${ORD(r)} in the ${t.cid ? "West" : "East"}${games >= PACE_MIN ? `, on pace for ${pace} wins` : ""}`, games < 5 ? "" : r <= cut ? "ok" : "no"];
	}
	if (g.k === "wins") { if (t.w >= g.n) return [`Met: ${t.w}–${t.l}`, "ok"]; const pace = games ? Math.round(t.w / games * NG()) : 0; return [games >= PACE_MIN ? `${t.w}–${t.l}, on pace for ${pace} wins` : games ? `${t.w}–${t.l}` : "No games yet", games < 5 ? "" : pace >= g.n ? "ok" : "no"]; }
	if (g.k === "young") { const sh = Math.round(youngShare(G.userTid) * 100); return [games ? `${sh}% so far` : "No games yet", games < 3 ? "" : sh >= g.n ? "ok" : "no"]; }
	if (g.k === "profit") { const c = G.fin.cur, net = c.gate + c.merch + c.tv - c.sal - c.bud, tax = taxDue(), fl = floorDue(), end = net - tax - fl; return [`So far ${money(Math.abs(net))} ${net >= 0 ? "ahead" : "behind"}${tax ? `, with ${money(tax)} of luxury tax still to pay` : fl >= .05 ? `, with ${money(fl)} still to pay for a payroll under the league minimum` : ""}`, games < 3 ? "" : end > 0 ? "ok" : "no"]; }
	if (g.k === "tax") { const pay = payroll(G.userTid), tl = TAXL(), d = tl - pay; return [`Payroll ${money(pay)}: ${money(Math.abs(d))} ${d >= 0 ? "under" : "over"} the tax line`, d >= 0 ? "ok" : "no"]; }
	return ["", ""];
}
const OF_stateWord = (st) => (st === "ok" ? "On track" : st === "no" ? "Behind" : "");
addSlot("goal-progress", (g) => { if (G.phase !== "regular" && G.phase !== "playoffs") return ""; const [w, st] = OF_goalProg(g); return w ? `<span class="sub">${esc(w)}${st ? ` · <b class="of-tone-${st}">${OF_stateWord(st)}</b>` : ""}</span>` : ""; });
// Home: this season's goals with progress, from opening day to the end of the playoffs.
addSlot("home-top", () => {
	const o = G.owner, gl = o && o.goals && o.goals.s === G.season && o.goals.tid === G.userTid ? o.goals.list : null;
	if (!gl || (G.phase !== "regular" && G.phase !== "playoffs")) return "";
	return `<section class="of-goals"><h2 class="d">The owner's goals <small>${seasonName(G.season)}</small></h2><div class="list">${gl.map((g) => { const [w, st] = OF_goalProg(g); return `<div><span><b>${esc(goalLabel(g))}</b>${w ? `<span class="sub">${esc(w)}</span>` : ""}</span>${st ? `<b class="of-tone-${st} of-st">${OF_stateWord(st)}</b>` : ""}</div>`; }).join("")}</div><p class="note">Meeting them keeps the owner happy; missing them counts against you. Details in Office.</p></section>`;
});
// Office › Career: every season you have run a team, newest first.
const OF_rec = (r) => { const m = /^(\d+)\D+(\d+)$/.exec(String(r || "")); return m ? [+m[1], +m[2]] : [0, 0]; };
ACTS.of_career = () => { UI.ofCareer = !UI.ofCareer; };
addSlot("office-career", () => {
	const rows = G.history || []; if (!rows.length) return `<section><h2 class="d">Your career</h2><p class="note">Each season you finish shows up here: the team you ran, the record, the playoffs and the owner's goals.</p></section>`;
	let w = 0, l = 0, titles = 0, trips = 0, gm = 0, gn = 0, foy = 0, fired = 0; const teams = new Set();
	for (const x of rows) { const [a, b] = OF_rec(x.rec); w += a; l += b; if (x.res === "Champions") titles++; if (x.res && x.res !== "Missed the playoffs") trips++; if (x.goals) { gn += x.goals.length; gm += x.goals.filter((g) => g[2]).length; } if (x.foy && x.ut != null && x.foy.tid === x.ut) foy++; if (x.fired) fired++; if (x.uab) teams.add(x.uab); }
	const show = UI.ofCareer ? rows : rows.slice(0, 5);
	const line = (x) => { const bits = [x.rec, x.res || "–"]; if (x.goals) bits.push(`goals ${x.goals.filter((g) => g[2]).length} of ${x.goals.length}`); if (x.foy && x.ut != null && x.foy.tid === x.ut) bits.push("Front Office of the Year"); if (x.fired) bits.push("fired"); return `<div class="${x.res === "Champions" ? "of-title" : ""}"><span><b>${seasonName(x.s)} · ${esc(x.uab || "–")}</b><span class="sub">${esc(bits.join(" · "))}</span></span></div>`; };
	return `<section class="of-career"><h2 class="d">Your career <small>${rows.length} season${rows.length === 1 ? "" : "s"}</small></h2><div class="kv"><div><b>${w}–${l}</b><span>record</span></div><div><b>${titles}</b><span>title${titles === 1 ? "" : "s"}</span></div><div><b>${gn ? `${gm}/${gn}` : "–"}</b><span>goals met</span></div></div><p class="note">${trips} playoff trip${trips === 1 ? "" : "s"}${foy ? ` · Front Office of the Year ${foy === 1 ? "once" : foy + " times"}` : ""}${fired ? ` · fired ${fired === 1 ? "once" : fired + " times"}` : ""}${teams.size > 1 ? ` · ${teams.size} teams` : ""}</p><div class="list">${show.map(line).join("")}</div>${rows.length > 5 ? `<button class="btn alt" data-a="of_career">${UI.ofCareer ? "Show the last five" : `Show all ${rows.length} seasons`}</button>` : ""}${rows.some((x) => !x.uab) ? '<p class="note">"–": seasons from before this league kept track of your team.</p>' : ""}</section>`;
});
// The fired sheet: why. This season's history row keeps the mood the owner judged (row.mood: money counted twice under
// Shoestring) and why he fired you (row.fired "now": a Win now job and the team missed the playoffs).
addSlot("fired", () => {
	const o = G.owner, x = (G.history || [])[0], row = x && x.s === G.season ? x : null, word = (v) => (v > .5 ? "good" : v < -.5 ? "poor" : "so-so"), parts = [["winning", o.w], ["playoffs", o.p], ["money", o.m], ["goals", o.g || 0]];
	const tot = row && typeof row.mood === "number" ? row.mood : ownerTot(o), mood = `${tot >= 0 ? "+" : "−"}${Math.abs(Math.round(tot * 10) / 10)}`, how = parts.map(([k, v]) => `${k} ${word(v)}`).join(", ");
	const miss = row && row.goals ? row.goals.filter((g) => !g[2]).map((g) => g[1].toLowerCase()) : [];
	const why = row && row.fired === "now" ? `This was a Win now job, and the ${team(G.userTid).name} missed the playoffs: the owner fires you the first season that happens. His mood: ${mood} (${how}).` : `The owner's mood ended at ${mood}, below the −2.5 he accepts: ${how}.`;
	return `<p class="note">${esc(why)}${miss.length ? ` Goals missed last season: ${esc(miss.join("; "))}.` : ""}</p>`;
});

/* ---------- challenges (F11) ----------
   app.js (owner): CHAL, chalOn, chalStop (the rules at each signing, re-signing, extension and trade), chalRebuild,
   chalInit (fixes UI.ofChal into G.chal when the first season starts), chalReview (end of season, from ownerReview),
   ownerGrace. Here: the optional step on the new-league screen and the Challenge section in Office. */
const OF_CHTXT = {
	rebuild: ["Your three best players are traded away for draft picks before the first game.", "The owner gives you five seasons before he can fire you."],
	now: ["The owner fires you the first season you miss the playoffs, even in your first three."],
	draft: ["You can sign free agents only to minimum deals ($1.5M or less). Re-signing your own players and trades are fine."],
	thrift: ["Your payroll may not go over the luxury tax line: signings, re-signings, extensions and trades that would take it over are refused (minimum deals to fill a roster to 13 are fine).", "Paying any luxury tax ends the challenge, and the owner counts money twice."] };
const OF_goalTxt = (k) => `Win a title within ${CHAL[k].yrs} seasons.`;
ACTS.of_chal = (d) => { UI.ofChal = d.k && CHAL[d.k] ? d.k : null; };
// New league: an optional step after Difficulty. Nothing here reads G (there is no league yet).
addSlot("start-setup", (n) => {
	const k = UI.ofChal && CHAL[UI.ofChal] ? UI.ofChal : "";
	return `<section class="of-chal-pick"><h2 class="d"><span><span class="stepn">${n}</span>Challenge <small>optional</small></span></h2><div class="chips"><button class="chip" aria-pressed="${!k}" data-a="of_chal" data-k="">No challenge</button>${Object.keys(CHAL).map((c) => `<button class="chip" aria-pressed="${k === c}" data-a="of_chal" data-k="${c}">${esc(CHAL[c].n)}</button>`).join("")}</div><p class="note">${k ? `<b>${esc(CHAL[k].n)}.</b> ${esc(OF_goalTxt(k))} ${esc(OF_CHTXT[k].join(" "))} Win it for its own achievement.` : "Play the league your way. Or pick a scenario with a goal and a deadline: it is shown in Office as you go."}</p></section>`;
});
// Office: the challenge, its deadline and how it is going (or how it ended).
addSlot("owner-top", () => {
	const c = G.chal; if (!c || !CHAL[c.k]) return "";
	const d = CHAL[c.k], last = c.s0 + d.yrs - 1, left = last - G.season + (G.phase === "regular" || G.phase === "playoffs" ? 1 : 0);
	let st;
	if (c.end && c.end.ok) st = `<p class="good"><b>Complete: won the title in ${seasonName(c.end.s)}.</b>${G.ach && G.ach["chal_" + c.k] ? ` Achievement: ${esc(d.ach[0])}.` : " Commissioner mode was used, so it does not count as an achievement."}</p>`;
	else if (c.end) st = `<p class="bad"><b>Over in ${seasonName(c.end.s)}: ${c.end.why === "fired" ? "you were fired" : c.end.why === "tax" ? "you paid luxury tax" : `no title by ${seasonName(last)}`}.</b> Its rules no longer apply.</p>`;
	else { const pay = payroll(G.userTid), tl = TAXL(); st = `<p class="note"><b>${left > 0 ? `${left} season${left === 1 ? "" : "s"} left` : "Last chance"}</b>, ${seasonName(last)} the last.${c.k === "thrift" && tl < 1e8 ? ` Payroll ${money(pay)}: ${pay <= tl ? `${money(tl - pay)} under` : `<b class="bad">${money(pay - tl)} over</b>`} the tax line${pay > tl ? "; get under it before the season ends" : ""}.` : ""}</p>`; }
	return `<section class="of-chal"><h2 class="d">Challenge <small>${esc(d.n)}</small></h2><p><b>${esc(OF_goalTxt(c.k))}</b> Started ${seasonName(c.s0)}.</p>${st}<ul class="of-rules">${OF_CHTXT[c.k].map((t) => `<li>${esc(t)}</li>`).join("")}</ul></section>`;
});

/* ---------- menu rows (addNav in app.js; notes/stage-26-navigation-and-verification.md lists every row) ---------- */
addNav({ id: "sellers", area: "moves", ord: 22, label: "Who's selling?", hint: "Veterans on teams that are building for later", words: "sellers available veterans targets rebuilding block ask", when: () => !tradeShut() || "Trading reopens after the playoffs.", to: { moves: "trade", sec: ".of-sell" }, go: () => { UI.ofSell = true; } });
addNav({ id: "trade-pick", area: "moves", ord: 34, label: "Trade a pick during the draft", hint: "Move up, or deal one of your picks before it is made", words: "draft day trade up down pick swap", when: () => draftOn() || "Only while the draft is on.", to: { moves: "draft", sec: ".of-dd" }, go: () => { UI.ofDD = true; } });
addNav({ id: "chal", area: "more", ord: 4, label: "Challenge", hint: () => (G.chal && CHAL[G.chal.k] ? CHAL[G.chal.k].n + ": its goal, deadline and rules" : ""), words: "challenge scenario rebuild win now draft and develop shoestring deadline", when: () => !!(G.chal && CHAL[G.chal.k]) || "Picked when you start a league. This league has none.", to: { more: "owner", sec: ".of-chal" } });
