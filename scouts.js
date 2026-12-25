"use strict";
/* Hardwood GM: the scouts of a league with hidden ratings (Stage 35, notes/stage-35-hidden-ratings.md).
   The opinions themselves are app.js's (section "hidden ratings"); this file shows them: the Scouts part of a player's
   page (SC_player), the page Players › Scouts (whose word to use, and how often each has been right), and the switch in
   Office › Settings that shows the ratings for good. Nothing here runs in an ordinary league. Private names: SC_. */

const SC_UP = (k, a) => (a <= 25 && lvl(k[1] - 4) < lvl(k[0]) && lvl(k[1] - 4) < 5 ? "could be " + LVW[lvl(k[1] - 4)][2] : "");
const SC_word = (k, a) => { const u = SC_UP(k, a); return `<b class="hr-w">${sayW(k[0], a)}</b>${u ? `<span class="sub">${u}</span>` : ""}`; };
// Each scout's right calls over every finished season: [right, of]; i 4 is the four together.
const SC_hits = (i) => (G.hr.acc || []).reduce((t, x) => [t[0] + (x[2][i] || 0), t[1] + x[1]], [0, 0]);
const SC_pct = (i) => { const [h, n] = SC_hits(i); return n ? Math.round(100 * h / n) : null; };

/* ---------- a player's page: Scouts ---------- */
function SC_player(p, e, id) {
	if (!p) return `<p class="note">He has left the league, and nobody scouts him any more. ${PP_secLink(id, "st", "What he did is in his stats.")}</p>`;
	const x = opin(p), a = hrAge(p), pro = hrPro(p), w = hrWho(p), avg = [0, 1].map((i) => Math.round(x.k.reduce((t, y) => t + y[i], 0) / 4));
	const row = (n, sub, k, on) => `<div${on ? ' class="sc-on"' : ""}><span><b>${esc(n)}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ""}</span><span class="hr-tag">${SC_word(k, a)}</span></div>`;
	const rec = (i) => { const q = pro ? SC_pct(i) : null; return q == null ? "" : `right about ${q}% of players so far`; };
	const rows = [hrMine(p) ? row("Your coaches", "with him every day", x.c, true) : "", row("The four together", rec(4), avg, !hrMine(p) && !w), ...hrScouts().map((s) => row(s.n, rec(s.k), x.k[s.k], !hrMine(p) && w === s.k + 1))].join("");
	const sk = PP_BARS.filter((b) => p.r[b[2]] != null).map((b) => [p.r[b[2]], b[3].toLowerCase()]).sort((m, n) => n[0] - m[0]), pay = fair(ovrM(p), a);
	return `<h2 class="d pg-name">What they say about him</h2><div class="list">${rows}</div><p class="note">${hrMine(p) ? "Your coaches see him daily, so they are close." : pro ? "Scouts can be wrong, and they are surer of a player who has played a lot." : "Nobody has seen him play against pros, so these are guesses: good ones about now, rough ones about later."} The marked line is the one the game's lists use. ${pglink("players/scouts", "Your scouts")}</p>
	${sk.length > 4 ? `<p><b>Best at:</b> ${esc(sk.slice(0, 3).map((s) => s[1]).join(", "))}.<br><b>Weakest at:</b> ${esc(sk.slice(-2).map((s) => s[1]).join(", "))}.</p>` : ""}${p.tid === -2 ? "" : `<p class="note">On the open market teams would pay him about ${money(pay)} a year. That is what the league thinks of him, and the league can be wrong too.</p>`}`;
}

/* ---------- Players › Scouts ---------- */
ACTS.scwho = (d) => { if (!hid()) return false; G.hr.who = G.hr.who || [0, 0]; G.hr.who[+d.i ? 1 : 0] = clamp(Math.round(+d.k) || 0, 0, 4); UI.keepScroll = true; save(); };
function SC_class(c) {
	const line = (id, n) => { const p = byId(id), e = p ? null : PP_who(id), t = e && e.t, g = p ? (p.c && p.c[0]) || 0 : t ? t[1] : 0, pts = p ? (p.c && p.c[1]) || 0 : t ? t[3] : 0;
		return `${plink(id, n)} <span class="mute">${g ? `${f1(pts / g)} pts in ${g} games` : "no games"}</span>`; };
	return `<details class="sc-cl"><summary>${c[0]} draft</summary><div class="list">${hrScouts().map((s) => `<div><span><b>${esc(s.n)}'s top five</b>${(c[1][s.k] || []).map(([id, n], i) => `<span class="sc-l">${i + 1}. ${line(id, n)}</span>`).join("")}</span></div>`).join("")}</div></details>`;
}
addPage({ id: "players/scouts", name: "Scouts", ord: 15, hint: "Your four scouts, whose word to use, and how often each has been right", words: "scouts opinions hidden ratings trust track record", when: () => hid(),
	also: [["players/draft"], ["players/fa", "Free agents"], ["stats/players", "Player stats"]],
	draw: () => {
		const who = G.hr.who || [0, 0], ss = hrScouts(), acc = G.hr.acc || [], dr = G.hr.dr || [];
		const pick = (i, t) => `<p class="note sc-q">${t}</p><div class="chips">${[["All four", 0], ...ss.map((s) => [s.n, s.k + 1])].map(([n, k]) => `<button class="chip" aria-pressed="${(who[i] || 0) === k}" data-a="scwho" data-i="${i}" data-k="${k}">${esc(n)}</button>`).join("")}</div>`;
		const cols = [{ k: "s", t: "Season", v: (r) => r[0], fmt: (v) => seasonName(v) }, ...ss.map((s) => ({ k: "k" + s.k, t: s.n.split(" ").pop(), v: (r) => Math.round(100 * r[2][s.k] / r[1]), fmt: (v) => v + "%", tip: s.n })), { k: "all", t: "All four", v: (r) => Math.round(100 * r[2][4] / r[1]), fmt: (v) => v + "%" }];
		return `<section><h2 class="d">Whose word to use</h2><p class="note">Every list in the game shows what this scout says. One of them knows players better than the four together do; their record below shows, over the seasons, who. Your own players are judged by your coaches.</p>${pick(0, "About players in the league")}${pick(1, "About draft prospects")}</section>
		<section><h2 class="d">Your scouts</h2><div class="list">${ss.map((s) => { const q = SC_pct(s.k); return `<div><span><b>${esc(s.n)}</b><span class="sub">People say this one ${esc(s.lean[0])}.</span></span><span class="hr-tag"><b class="hr-w">${q == null ? "–" : q + "%"}</b><span class="sub">right so far</span></span></div>`; }).join("")}</div><p class="note">${acc.length ? "Right means that before the season he put a player at the level he really was. Only players with 1,000 minutes or more count." : "Their record starts when your first season ends: how often each put a player at the right level before the season."}</p></section>
		${acc.length ? `<section><h2 class="d">Season by season</h2>${tbl({ id: "sc-acc", cols, rows: acc.slice(), sort: "s", dir: -1, find: false })}</section>` : ""}
		${dr.length ? `<section><h2 class="d">Their draft picks</h2><p class="note">The five each liked best before the draft, and what those players have done since.</p>${dr.slice().reverse().map(SC_class).join("")}</section>` : ""}`;
	} });
on("seasonEnd", () => {
	if (!hid()) return; const S = G.season; if ((G.hr.acc || []).some((x) => x[0] === S)) return;
	const hits = [0, 0, 0, 0, 0]; let n = 0;
	for (const p of G.players) { const s = p.ls && !(p.s && p.s[0]) ? p.ls : p.s; if (!s || s[1] < 1000 || p.tid < -1) continue; const k = opin(p, true).k, t = lvl(ovrT(p)); n++; k.forEach((x, i) => { if (lvl(x[0]) === t) hits[i]++; }); if (lvl(Math.round(k.reduce((a, x) => a + x[0], 0) / 4)) === t) hits[4]++; }
	if (n) (G.hr.acc = G.hr.acc || []).push([S, n, hits]);
});
on("draftStart", () => {
	if (!hid() || !G.draft || G.draft.fantasy) return; const Y = G.season, dr = (G.hr.dr = G.hr.dr || []); if (dr.some((x) => x[0] === Y)) return;
	const ps = G.players.filter((p) => p.tid === -2).map((p) => [p, opin(p).k]); if (!ps.length) return;
	dr.push([Y, [0, 1, 2, 3].map((i) => ps.slice().sort((a, b) => .45 * b[1][i][0] + .55 * b[1][i][1] - .45 * a[1][i][0] - .55 * a[1][i][1]).slice(0, 5).map(([p]) => [p.id, p.n]))]);
	if (dr.length > 15) dr.shift();
});

/* ---------- Office › Settings: show the ratings for good ---------- */
ACTS.scshow = () => {
	if (!hid()) return false; UI.keepScroll = true;
	if (!UI.scAsk) { UI.scAsk = true; return; }
	UI.scAsk = false; delete G.hr; aiForget(); save(); toast("Every player's ratings show from now on.");
};
addSlot("office-settings", () => (hid() ? `<section><h2 class="d">Player ratings</h2><p class="note">Hidden in this league: you judge players by their stats and by what your scouts say. You can show the numbers, but then they stay: this league cannot hide them again.</p><button class="btn ${UI.scAsk ? "go" : "alt"}" data-a="scshow">${UI.scAsk ? "Yes, show them for good" : "Show the ratings"}</button>${UI.scAsk ? '<p class="note">Tap again to show them. This cannot be undone.</p>' : ""}</section>` : ""));
