// League history and stats (builder 4). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS; season facts come from KEEP kind "season".
"use strict";
/* League history and stats (builder 4).
   F3  Real life next to your league: REAL_SEASONS (real-seasons.js) on the season sheet, the player page ("What
       really happened"), and the team page (the real roster of this season and where they are now).
   Private names start with HI_. NOTES-pending/history.md has the details. */

const HI = {
	realOn: false, rosterOn: false, gone: null,                 // F3: player-page toggle, team-page toggle, retirements read from KEEP
};
const HI_dash = (r) => String(r == null ? "" : r).replace(/-/g, "–");

/* ---------- F3: real results (window.REAL_SEASONS from real-seasons.js) ---------- */
function HI_realRow(S) { if (!G || G.fake) return null; const R = window.REAL_SEASONS; return (R && R[S]) || null; }
function HI_realHtml(S) {
	const r = HI_realRow(S); if (!r) return "";
	return `<section class="hi-real"><h2 class="d hi-h3">In real life</h2><p>The real ${seasonName(S)} Finals: the <b>${esc(r.champ)}</b> beat the ${esc(r.runnerUp)} ${esc(HI_dash(r.result))}.</p><div class="list"><div><span class="mute">MVP</span><b class="hi-r">${esc(r.mvp)}</b></div><div><span class="mute">Finals MVP</span><b class="hi-r">${esc(r.finalsMvp)}</b></div></div><p class="note">What happened in the real league that season. Your league plays out on its own.</p></section>`;
}
addSlot("history-season", (s) => HI_realHtml(s));

/* ---------- F3: the player page (What really happened) ---------- */
function HI_realPlayer(p) {
	if (!G || G.fake || p.gen || !HIST || !PIDX) return "";
	const i = PIDX[p.n + "|" + p.born]; if (i == null) return "";
	const all = HIST[i] || [], end = Math.min(G.season, 2026), real = new Map(all.filter((x) => x[0] >= G.start && x[0] <= end).map((x) => [x[0], x]));
	const here = new Map((p.h || []).filter((x) => x[0] >= G.start && x[0] <= end).map((x) => [x[0], x]));
	const live = (G.phase === "regular" || G.phase === "playoffs") && p.s[0] > 0 && G.season <= 2026 && p.tid >= 0 && !here.has(G.season);
	if (!here.size && !live) return "";
	const lastReal = all.reduce((m, x) => Math.max(m, x[0]), 0), seasons = [...new Set([...here.keys(), ...real.keys(), ...(live ? [G.season] : [])])].filter((s) => s <= end).sort((a, b) => b - a);
	const head = `<h2 class="d">Real life <small>next to this league</small></h2><div class="chips"><button class="chip" aria-pressed="${HI.realOn}" data-a="hireal">What really happened</button></div>`;
	if (!HI.realOn) return `${head}<p class="note">Tap to see his real seasons next to the ones he has played in this league.</p>`;
	const pg = (v, g) => (g ? f1(v / g) : "–"), line = (x) => [x[1], x[3], pg(x[5], x[3]), pg(x[6], x[3]), pg(x[7], x[3]), x[2] || "–"];
	const tr = (lab, cells, cls) => `<tr class="${cls || ""}"><td>${lab}</td>${cells.map((c, k) => `<td>${k === 2 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join("")}</tr>`;
	const gap = (lab, why, cls) => `<tr class="${cls || ""}"><td>${lab}</td><td colspan="6" class="hi-gap"><span class="mute">${why}</span></td></tr>`;
	const body = seasons.map((s) => {
		const h = here.get(s), r = real.get(s), now = live && s === G.season, lab = `${seasonName(s)}<span class="sub">${now ? "here, so far" : "here"}</span>`;
		const hRow = now ? tr(lab, [team(p.tid).ab, p.s[0], pg(p.s[2], p.s[0]), pg(p.s[3], p.s[0]), pg(p.s[4], p.s[0]), p.ovr]) : h ? tr(lab, line(h)) : gap(lab, "Did not play in this league");
		return hRow + (r ? tr('<span class="sub">Real</span>', line(r), "hi-rl") : gap('<span class="sub">Real</span>', s > lastReal ? "Retired in real life" : "Did not play", "hi-rl"));
	}).join("");
	return `${head}${HI_realChart(p, here, real, live)}<div class="scroll"><table class="hi-rt"><tr><th>Season</th><th>Tm</th><th>GP</th><th>Pts</th><th>Reb</th><th>Ast</th><th>Ovr</th></tr>${body}</table></div><p class="note">"Here" is this league and "Real" is what he really did that season, per game.${lastReal && lastReal < end ? ` His last real season was ${seasonName(lastReal)}.` : ""} Real seasons go up to ${seasonName(2026)}.</p>`;
}
// Overall rating by season: this league (solid) and real life (faint, dashed).
function HI_realChart(p, here, real, live) {
	const a = [...here.values()].map((x) => [x[0], x[2]]); if (live) a.push([G.season, p.ovr]);
	const b = [...real.values()].filter((x) => x[2]).map((x) => [x[0], x[2]]); a.sort((x, y) => x[0] - y[0]); b.sort((x, y) => x[0] - y[0]);
	if (a.length + b.length < 3 || !a.length) return "";
	const all = [...a, ...b], s0 = Math.min(...all.map((x) => x[0])), s1 = Math.max(...all.map((x) => x[0])), lo = Math.min(...all.map((x) => x[1])) - 3, hi = Math.max(...all.map((x) => x[1])) + 3;
	const W = 320, H = 92, X = (s) => (s1 === s0 ? W / 2 : 14 + (s - s0) * (W - 28) / (s1 - s0)), Y = (v) => 10 + (hi - v) * (H - 32) / (hi - lo), pts = (l) => l.map((x) => X(x[0]).toFixed(1) + "," + Y(x[1]).toFixed(1)).join(" ");
	const dot = (l, c) => l.map((x) => `<circle cx="${X(x[0]).toFixed(1)}" cy="${Y(x[1]).toFixed(1)}" r="${l.length === 1 ? 3.5 : 2.4}" fill="${c}"/>`).join(""), la = a[a.length - 1], lb = b[b.length - 1];
	return `<svg class="hi-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Overall rating by season: ${la[1]} in this league in ${seasonName(la[0])}${lb ? `, ${lb[1]} in real life in ${seasonName(lb[0])}` : ""}">${b.length > 1 ? `<polyline fill="none" stroke="var(--mute)" stroke-width="2" stroke-dasharray="5 4" opacity=".6" points="${pts(b)}"/>` : ""}${dot(b, "var(--mute)")}${a.length > 1 ? `<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" points="${pts(a)}"/>` : ""}${dot(a, "var(--accent)")}<text x="14" y="${H - 4}" font-size="11" fill="var(--mute)">${seasonName(s0)}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end" font-size="11" fill="var(--mute)">${seasonName(s1)}</text></svg><p class="note hi-key"><span class="hi-k1"></span>Overall in this league <span class="hi-k2"></span>Real life</p>`;
}
addSlot("player-bottom", (p) => HI_realPlayer(p));
ACTS.hireal = () => { HI.realOn = !HI.realOn; };

/* ---------- F3: the team page (the real roster of this season, and where they are now) ---------- */
// Players who retired in this league, name|born -> season, read once per league from KEEP kind "gone" (written below).
on("load", () => { HI.gone = null; });
function HI_goneMap() {
	if (HI.gone && HI.gone.id === G.id) return HI.gone.m;
	const st = { id: G.id, m: null }; HI.gone = st;
	KEEP.list("gone").then((rows) => { if (HI.gone !== st) return; const m = new Map(); for (const r of rows) for (const k of r.value || []) m.set(k, +r.key); st.m = m; if (G && G.id === st.id && UI.tab === "roster" && HI.rosterOn) { UI.keepScroll = true; render(); } });
	return null;
}
on("seasonEnd", (S, champ, gone) => {
	const ks = [...(gone || [])].map(byId).filter(Boolean).map((p) => p.n + "|" + p.born); KEEP.put("gone", S, ks);
	if (HI.gone && HI.gone.id === G.id && HI.gone.m) for (const k of ks) HI.gone.m.set(k, S);
});
function HI_realRoster(tid) {
	if (!G || G.fake || G.season > 2026) return "";
	const t = team(tid), snap = DATA["s" + G.season]; if (!t || !snap) return "";
	const ti = snap.teams.findIndex((d) => d[8] === t.fr); if (ti < 0) return "";
	const d = snap.teams[ti], rows = snap.rows.filter((r) => r[1] === ti).sort((a, b) => b[2] - a[2]); if (!rows.length) return "";
	const byKey = new Map(G.players.map((p) => [p.n + "|" + p.born, p])), gm = HI.rosterOn ? HI_goneMap() : null, hof = new Map((G.hof || []).map((h) => [h.n, h.y]));
	const where = (b) => {
		const p = byKey.get(b[0] + "|" + b[1]);
		if (p) return [p, p.tid === tid ? (tid === G.userTid ? "With you" : "With them here too") : p.tid === G.userTid ? "On your team" : p.tid >= 0 ? "With " + team(p.tid).ab : p.tid === -1 ? "Free agent" : "Draft prospect", p.tid === tid ? "same" : "else"];
		const y = (gm && gm.get(b[0] + "|" + b[1])) || hof.get(b[0]);
		return [null, y ? `Retired in ${seasonName(y)}` : "Out of the league", "out"];
	};
	const list = rows.map((r) => { const b = DATA.players[r[0]], hs = HIST && HIST[r[0]] ? HIST[r[0]].find((x) => x[0] === G.season) : null; return { r, b, w: where(b), hs }; });
	const n = (k) => list.filter((x) => x.w[2] === k).length;
	const head = `<section class="hi-rr"><h2 class="d">The real ${seasonName(G.season)} ${esc(d[2])} <small>${rows.length} players</small></h2><p class="note">In your league, ${n("same")} of them ${n("same") === 1 ? "plays" : "play"} for the ${esc(t.name)}, ${n("else")} ${n("else") === 1 ? "is" : "are"} on other teams or free agents, and ${n("out")} ${n("out") === 1 ? "is" : "are"} out of the league.</p><div class="chips"><button class="chip" aria-pressed="${HI.rosterOn}" data-a="hiroster">${HI.rosterOn ? "Hide the real roster" : "Show the real roster"}</button></div>`;
	if (!HI.rosterOn) return head + "</section>";
	return `${head}<div class="list">${list.map(({ r, b, w, hs }) => `<div ${w[0] ? `data-a="player" data-id="${w[0].id}" style="cursor:pointer"` : ""}><span><b>${esc(b[0])}</b><span class="sub">${esc(b[2])} · real overall ${r[2]}${hs && hs[3] ? ` · ${f1(hs[5] / hs[3])} pts a game` : ""}</span></span><span class="hi-r ${w[2] === "same" ? "good" : "mute"}">${esc(w[1])}${w[0] ? " ›" : ""}</span></div>`).join("")}</div><p class="note">That season's real roster, best first, and where each player is in your league now.</p></section>`;
}
ACTS.hiroster = () => { HI.rosterOn = !HI.rosterOn; };
addSlot("roster-mine", (tid) => HI_realRoster(tid));
addSlot("roster-team", (tid) => HI_realRoster(tid));
