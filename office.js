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
function OF_sideLine(x) {
	const nm = x.me ? "You" : `The ${esc(team(x.tid).name)}`;
	return `${nm} send ${money(x.out)} and get ${money(x.in)}. ${x.me ? "Your" : "Their"} payroll after: <b>${money(x.after)}</b> (${OF_capWords(x.after)}). Roster after: <b class="${x.n > RMAX ? "bad" : ""}">${x.n} of ${RMAX}</b>.`;
}
function OF_meter(c, small) {
	const t = OF_tone(c); if (!t) return "";
	return `<div class="of-meter ${t}${small ? " sm" : ""}" role="img" aria-label="${OF_pct(c)}% of what they need"><i style="width:${Math.min(100, OF_pct(c))}%"></i></div>`;
}
addSlot("trade-verdict", (tid, c) => {
	if (!c || c.why === "deadline") return "";
	let h = "";
	if (c.ratio != null) h += `${OF_meter(c)}<p class="note">They value what you're offering at ${OF_pct(c) > 200 ? `<b class="of-tone-${OF_tone(c)}">more than twice</b>` : `<b class="of-tone-${OF_tone(c)}">${OF_pct(c)}%</b> of`} what they need.</p>`;
	if (OF_any()) h += c.sides.map((x) => `<p class="note">${OF_sideLine(x)}</p>`).join("");
	if (c.why === "cap" && c.rule) { const x = c.rule; h += `<p class="note bad">Over the cap, ${x.me ? "you" : "they"} can take back up to <b>${money(x.lim)}</b> in salary for the ${money(x.out)} ${x.me ? "you send" : "they send"}.</p>`; }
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
	return `<section class="of-dd"><p class="note"><b>Picks can be traded until they are made.</b> A pick's price goes by its exact slot: No. 3 is worth far more than No. 14. <button class="linkbtn" data-a="of_dd">${UI.ofDD ? "Hide picks" : "Trade a pick"}</button></p>${UI.ofDD ? `<div class="list">${rows.join("") || '<div class="mute">No picks left to trade.</div>'}</div>` : ""}</section>`;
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
	return `<section class="of-sell"><h2 class="d">Who's selling <small>veterans on teams building for later</small></h2><div class="chips">${POSF.map(([k, l]) => `<button class="chip" aria-pressed="${pos === k}" data-a="of_sellpos" data-k="${k}">${l}</button>`).join("")}</div><div class="list">${ps.slice(0, 12).map((p) => `<div><span class="of-who"><b>${esc(p.n)}</b><span class="sub">${esc(p.pos)} · ${age(p) + (off() ? 1 : 0)} · ${esc(team(p.tid).ab)} · ${money(p.sal)} to ${p.exp}</span></span><span class="ovr">${p.ovr}</span><button class="btn alt" data-a="of_ask" data-id="${p.id}">Ask about him</button></div>`).join("") || '<div class="mute">Nobody at that position.</div>'}</div><p class="note">Teams building for later ask less for players 27 and older and pay more for young players and picks. <button class="linkbtn" data-a="of_sell">Hide the list</button></p></section>`;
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
