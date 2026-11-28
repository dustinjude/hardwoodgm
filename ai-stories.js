// Claude story features (builder 5). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS; kept pieces go in KEEP.
"use strict";
/* Claude story features: the scrapbook (Keep under every finished Claude reply), the season yearbook, the preseason
   preview, playoff series previews with the game's odds, series stories, the draft-night column and its look-back, and
   the award race column. Everything here only writes or explains: the game decides every result, rank, grade, pick and
   odds figure before Claude is asked, and Claude is asked only on a tap. Kept pieces live in KEEP (their own IndexedDB
   database), never in the save, so the save shape does not change and old saves need no migration.

   KEEP kinds used here (key in brackets):
     scrap [reply key]       a kept Claude piece: { v, key, kind, s, title, about, text, data, head, by, kept }
     yearbook [season]       the season's yearbook: { v, s, ed, text, thin, made }
     preseason [season]      the preseason preview with the game's tiers
     summer [season]         the offseason's news lines before that season (the news list keeps only 150 lines)
     draftrank [season]      the scouts' ranks when the draft started and who went at each pick
     draftdesk [season]      the draft-night column with the game's grades, for the look-back years later
     awardrace [season]      the award ladders at the last race columns, so a column can say who moved
   Private names start with st / ST_. */

/* ---------- shared ---------- */
const ST = { cache: new Map(), pend: new Set(), scrap: null, unknown: [], odds: Object.create(null), ed: Object.create(null), soon: 0, del: "" };
const ST_SEASONED = new Set(["recap", "news", "scout", "yearbook", "preseason", "series", "seriesstory", "draftdesk", "draftlookback", "awardrace"]);
const ST_LABEL = { recap: "Game recap", news: "Newsletter", scout: "Scouting report", agent: "Agent", trade: "Trade talk", ask: "Assistant GM", yearbook: "Yearbook", preseason: "Season preview", series: "Series preview", seriesstory: "Series story", draftdesk: "Draft night", draftlookback: "Draft look-back", awardrace: "Award race" };
const ST_SHOW = Object.create(null);   // kind -> (piece) => html: how a kept piece of that kind is drawn again
const ST_INFO = Object.create(null);   // kind -> (key, r, text) => { title?, about? } for the scrapbook
const ST_FACTS_MAX = 15000;            // the function refuses bodies over 16 000 characters
const stLabel = (kind) => ST_LABEL[kind] || kind.charAt(0).toUpperCase() + kind.slice(1);
const stErr = (where, e) => featureFailed("stories " + where, e);
const stFull = (tid) => { const t = team(tid); return t ? t.region + " " + t.name : ""; };
// A full render a moment later (after KEEP answers), keeping the scroll and anything half typed in the question box.
function stRender() {
	if (ST.soon) return;
	ST.soon = setTimeout(() => {
		ST.soon = 0; if (!G) return;
		const s = UI.sheet; if (s && (s.k === "live" || (s.k === "coach" && UI.coach && !UI.coach.done))) return;
		const q = $("#askq"), focused = q && document.activeElement === q, at = q ? [q.selectionStart, q.selectionEnd] : null;
		if (q) UI.askQ = q.value;
		UI.keepScroll = true; render();
		const q2 = $("#askq"); if (q2 && focused) { q2.focus(); try { q2.setSelectionRange(at[0], at[1]); } catch (e) { /* not a text field */ } }
	}, 0);
}
// One kept value: undefined while it is read (the screen redraws when it arrives), null when there is none.
function stKept(kind, key) {
	if (!G) return null;
	const id = G.id, k = id + "|" + kind + "|" + key;
	if (ST.cache.has(k)) return ST.cache.get(k);
	if (!ST.pend.has(k)) {
		ST.pend.add(k);
		KEEP.get(kind, key, id).then((v) => { ST.pend.delete(k); ST.cache.set(k, v === undefined ? null : v); if (G && G.id === id) stRender(); }, (e) => { ST.pend.delete(k); ST.cache.set(k, null); stErr("read " + kind, e); });
	}
	return undefined;
}
function stPut(kind, key, v) { if (!G) return Promise.resolve(false); ST.cache.set(G.id + "|" + kind + "|" + key, v); return KEEP.put(kind, key, v); }
function stDel(kind, key) { if (!G) return Promise.resolve(false); ST.cache.set(G.id + "|" + kind + "|" + key, null); return KEEP.del(kind, key); }
function stForget(id) { const pre = id == null ? "" : id + "|"; for (const k of [...ST.cache.keys()]) if (k.startsWith(pre)) ST.cache.delete(k); if (id == null || (ST.scrap && ST.scrap.id === id)) ST.scrap = null; }
on("load", () => { stForget(null); ST.odds = Object.create(null); ST.ed = Object.create(null); });
on("leagueDelete", (id) => stForget(id));
// A new league can reuse the id of a deleted one ("1"); KEEP forgets it, so must this.
on("seasonStart", (season, first) => { if (first) stForget(G.id); });
on("draftStart", (d) => { if (d && d.fantasy) stForget(G.id); });

// The facts object made small enough to send: each trim function takes something out until it fits.
function stFit(kind, facts, trims) {
	const size = () => JSON.stringify({ kind, facts }).length;
	for (const f of trims || []) { if (size() <= ST_FACTS_MAX) break; try { f(facts); } catch (e) { stErr("trim " + kind, e); } }
	return size() <= ST_FACTS_MAX ? facts : null;
}
// Ask for a reply now (our own button starts it, not the box's).
function stAsk(key) { try { aiFetch(key); } catch (e) { stErr("ask " + key, e); } }

// A reply's text as headline, sections (short lines with no end stop are headings) and paragraphs.
function stParse(text) {
	const ls = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean), out = { head: ls[0] || "", secs: [] };
	for (const x of ls.slice(1)) { if (x.length < 48 && !/[.!?:,;)"”]$/.test(x)) out.secs.push({ h: x, ps: [] }); else { if (!out.secs.length) out.secs.push({ h: "", ps: [] }); out.secs[out.secs.length - 1].ps.push(x); } }
	return out;
}
// Headline and the first section open, the rest folded: each section under its heading, or (more) everything after the
// first paragraph under "Read more".
function stFolded(text, link, more) {
	const P = stParse(text), L = link || esc, para = (x) => `<p>${L(x)}</p>`, head = (s) => (s.h ? `<b class="st-h">${L(s.h)}</b>` : "");
	if (!P.secs.length) return P.head ? `<b>${L(P.head)}</b>` : "";
	const first = P.secs[0], rest = P.secs.slice(1);
	let h = `<b>${L(P.head)}</b>${head(first)}${first.ps.slice(0, more ? 1 : 99).map(para).join("")}`;
	if (more) { const left = [...first.ps.slice(1).map(para), ...rest.map((s) => head(s) + s.ps.map(para).join(""))].join(""); return left ? h + `<details class="st-fold"><summary>Read more</summary>${left}</details>` : h; }
	return h + rest.map((s) => `<details class="st-fold"><summary>${L(s.h || "More")}</summary>${s.ps.map(para).join("")}</details>`).join("");
}

// Names in a finished reply: the ones the game knows become links; capitalised full names it does not know are logged
// (ST.unknown and console.info), which the tests check to catch invented people.
const ST_STOP = new Set("The A An And Of In On At To For With From By After Before His Her Their Your Our Its This That These Those It He She They We You I But Or So Yet As Is Was Were Be Been All East West Eastern Western Conference Conferences Finals Final MVP Most Valuable Player Players Rookie Rookies Year Defensive Defense Improved Sixth Man Men League Leagues First Second Third Team Teams Game Games Season Seasons Round Rounds Draft Night Champions Champion Championship Title Playoffs Playoff Semifinals Series Star Stars Hall Fame Award Awards Race Look Back Week Weeks Day Days Rise Fall Goodbyes Contenders Mix Long Shots Steal Reach Winners Losers Pick Picks Lottery One Two Three Four Five Six Seven Eight Nine Ten Saturday Sunday Monday Tuesday Wednesday Thursday Friday January February March April May June July August September October November December Opening Preview Yearbook Story Edition Front Office Coach Coaches General Manager Owner Free Agency Agent Agents Inside Outside Point Guard Forward Center Bench Starter Starters Box Score Home Road Court Up Down No Not Still Then When Where What Who Why How Just Only Even Now Once Twice Over Under Around Between Against Across Behind Beyond While Despite Through Without Within New Old Big Little Late Early Best Worst Last Next Top Bottom Record Records Points Rebounds Assists Steals Blocks Threes Minutes Odds Turning Goodbye".split(" "));
const ST_NAME_RX = /(?<![\p{L}])\p{Lu}[\p{L}'’.-]+(?:\s+(?:\p{Lu}[\p{L}'’.-]+|\p{Lu}\.|III|II|IV)){1,2}(?![\p{L}])/gu;
function stNames(extra) {
	const known = new Map();   // lower-case name -> { id } (a player page), { tid } (a team page) or {} (known, no page)
	for (const t of G.teams) { known.set((t.region + " " + t.name).toLowerCase(), { tid: t.tid }); known.set(t.name.toLowerCase(), { tid: t.tid }); if (!known.has(t.region.toLowerCase())) known.set(t.region.toLowerCase(), {}); }
	for (const p of G.players) if (!known.has(p.n.toLowerCase())) known.set(p.n.toLowerCase(), { id: p.id });
	for (const h of G.hof || []) if (!known.has(h.n.toLowerCase())) known.set(h.n.toLowerCase(), {});
	for (const n of extra || []) if (n && !known.has(String(n).toLowerCase())) known.set(String(n).toLowerCase(), {});
	return known;
}
// A function that escapes one line of a reply and links the names in it. key labels the unknown-name log.
function stLinker(key, extra) {
	let known; try { known = stNames(extra); } catch (e) { stErr("names", e); return esc; }
	const full = [...known.keys()].filter((n) => n.includes(" "));
	const linkable = [...known.entries()].filter(([n, v]) => (v.id != null || v.tid != null) && n.includes(" ")).map(([n]) => n).sort((a, b) => b.length - a.length).slice(0, 800);
	const rx = linkable.length ? new RegExp("(^|[^\\p{L}])(" + linkable.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\p{L}])", "giu") : null;
	return (line) => {
		const s = String(line || "");
		try {
			for (const m of s.matchAll(ST_NAME_RX)) {
				const w = m[0].replace(/['’]s$/, "").replace(/\.+$/, ""), parts = w.split(/\s+/);
				if (parts.length < 2 || parts.some((x) => ST_STOP.has(x) || !/\p{Ll}/u.test(x))) continue;
				const lw = w.toLowerCase(); if (known.has(lw) || full.some((n) => n.startsWith(lw + " ") || n.endsWith(" " + lw))) continue;
				if (!ST.unknown.some((u) => u.key === key && u.name === w)) { ST.unknown.push({ key, name: w }); if (ST.unknown.length > 200) ST.unknown.shift(); try { console.info("Hardwood GM stories: a name the game doesn't know in " + key + ": " + w); } catch (e) { /* ignore */ } }
			}
		} catch (e) { stErr("name check", e); }
		if (!rx) return esc(s);
		let out = "", last = 0; rx.lastIndex = 0;
		for (let m = rx.exec(s); m; m = rx.exec(s)) {
			const at = m.index + m[1].length, name = m[2], v = known.get(name.toLowerCase()) || {};
			out += esc(s.slice(last, at)) + (v.id != null ? `<button class="linkbtn" data-a="player" data-id="${v.id}">${esc(name)}</button>` : `<button class="linkbtn" data-a="stteam" data-tid="${v.tid}">${esc(name)}</button>`);
			last = at + name.length;
		}
		return out + esc(s.slice(last));
	};
}
ACTS.stteam = (d) => { UI.sheet = null; UI.viewTid = +d.tid === G.userTid ? null : +d.tid; UI.tab = "roster"; UI.keepScroll = false; };

// Watch a reply until it ends and call done(r) once if it finished. (A reply restarted with the box's own Try again is
// covered by the ai-actions slot, which also calls done when a finished reply is drawn.)
function stWatch(key, done) {
	let n = 0; const t = setInterval(() => {
		const r = AI[key]; n++;
		if (!r || n > 240) return clearInterval(t);
		if (r.st === "wait" || r.st === "writing") return;
		clearInterval(t); if (r.st === "done") { try { done(r); } catch (e) { stErr("done " + key, e); } }
	}, 500);
}

/* ---------- scrapbook (C3) ----------
   A Keep button under every finished Claude reply (slot "ai-actions"). Kept pieces go in KEEP kind "scrap" (key = the
   reply key), with the text, a title and a line saying what it was about (a recap keeps its final score, since box
   scores are pruned when the next season starts). League > History lists them by season; tapping one opens it again.
   Deleting a league drops them with it (KEEP.dropLeague). Nothing is sent anywhere. */
const ST_AUTO = Object.create(null);   // kind -> (key, r) => html shown instead of Keep (pieces kept on their own)
// The current league's kept pieces as a Map (key -> piece); undefined while they are read.
function stScraps() {
	if (!G) return null;
	if (ST.scrap && ST.scrap.id === G.id) return ST.scrap.ready ? ST.scrap.rows : undefined;
	const id = G.id, box = ST.scrap = { id, rows: new Map(), ready: false };
	KEEP.list("scrap", id).then((rows) => { if (ST.scrap !== box) return; for (const r of rows) if (r.value && !box.rows.has(r.key)) box.rows.set(r.key, r.value); box.ready = true; stRender(); }, (e) => { box.ready = true; stErr("scrapbook list", e); });
	return undefined;
}
// The text of a reply drawn from data (a kind this file doesn't draw itself): its box's lines, without the last note.
function stDomText(key) {
	const el = aiBoxes(key)[0], rc = el && el.querySelector(".recap"); if (!rc) return "";
	const c = rc.cloneNode(true), last = c.lastElementChild; if (last && last.matches("p.note")) last.remove();
	const ls = [...c.querySelectorAll("b,p,li,h3,summary,td")].filter((n) => !n.parentElement.closest("b,p,li,h3,summary,td")).map((n) => n.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
	return ls.length ? ls.join("\n") : c.textContent.replace(/\s+/g, " ").trim();
}
ST_INFO.recap = (key) => { const g = G.log[+key.split(":")[2]]; return g ? { about: `${team(G.userTid).ab} ${g.us}, ${team(g.o).ab} ${g.them} · ${g.home ? "home" : "away"}${g.d != null ? " · " + dayName(g.d) : ""}` } : {}; };
ST_INFO.news = (key) => { const p = key.split(":"); return { about: p[2] === "regular" ? `Week ${+p[3] + 1}` : p[2] === "playoffs" ? ROUND[+p[3]] || "Playoffs" : "Offseason" }; };
ST_INFO.scout = (key) => { const p = byId(+key.split(":")[2]); return p ? { title: "Scouting report: " + p.n, about: p.pos + ", age " + (age(p) + (off() ? 1 : 0)) } : {}; };
ST_INFO.agent = (key) => { const p = byId(+key.split(":")[1]); return p ? { title: "His agent on " + p.n, about: key.split(":")[3] === "1" ? "Re-signing" : "Free agency" } : {}; };
ST_INFO.trade = (key) => { const t = team(+String(key.split(":")[1]).split("|")[0]); return t ? { title: "Their GM: " + stFull(t.tid) } : {}; };
ST_INFO.ask = (key) => { const a = (UI.asks || []).find((x) => x.key === key); return a ? { title: "You asked: " + a.q } : {}; };
function stPiece(key, r) {
	const kind = key.split(":")[0], o = AIO[key] || {}, parts = key.split(":");
	const s = ST_SEASONED.has(kind) && /^\d{4}$/.test(parts[1] || "") ? +parts[1] : G.season;
	let text = String(r.text || "").trim(); if (!text) { try { text = stDomText(key); } catch (e) { text = ""; } }
	let info = {}; try { info = (ST_INFO[kind] ? ST_INFO[kind](key, r, text) : {}) || {}; } catch (e) { stErr("scrap info " + kind, e); }
	const first = text.split("\n")[0].trim(), title = info.title || (o.head && first ? first : stLabel(kind));
	return { v: 1, key, kind, s, title: title.slice(0, 120), about: String(info.about || "").slice(0, 160), text: text.slice(0, 12000), data: info.data !== undefined ? info.data : r.data == null ? null : r.data, head: !!o.head, by: String(o.by || ""), kept: Date.now() };
}
function stKeepNow(key) {
	const r = AI[key]; if (!G || !r || r.st !== "done") return false;
	const piece = stPiece(key, r); stScraps(); if (ST.scrap && ST.scrap.id === G.id) ST.scrap.rows.set(key, piece);
	KEEP.put("scrap", key, piece); return true;
}
addSlot("ai-actions", (key, r) => {
	const kind = key.split(":")[0];
	if (ST_AUTO[kind]) return ST_AUTO[kind](key, r);
	const rows = stScraps(), kept = rows && rows.has(key);
	return `<div class="st-keep">${kept ? `<span class="note">Kept in your scrapbook (League › History).</span><button class="btn alt st-small" data-a="stunkeep" data-k="${esc(key)}">Undo</button>` : `<button class="btn alt st-small" data-a="stkeep" data-k="${esc(key)}" aria-label="Keep this in your scrapbook">Keep</button><span class="note">Saves it to your scrapbook on this phone.</span>`}</div>`;
});
ACTS.stkeep = (d) => { if (!stKeepNow(d.k)) return; toast("Kept in your scrapbook. Find it under League › History."); return false; };
ACTS.stunkeep = (d) => { const rows = stScraps(); if (rows) rows.delete(d.k); KEEP.del("scrap", d.k); };
ACTS.stscrap = (d) => { ST.del = ""; UI.sheet = { k: "stscrap", key: d.k, id: d.k }; };
ACTS.stunscrap = (d) => {
	if (ST.del !== d.k) { ST.del = d.k; return; }
	ST.del = ""; const rows = stScraps(); if (rows) rows.delete(d.k); KEEP.del("scrap", d.k); UI.sheet = null; toast("Removed from your scrapbook."); return false;
};
function stScrapBody(piece) {
	let body = "";
	try { body = ST_SHOW[piece.kind] ? ST_SHOW[piece.kind](piece) : ""; } catch (e) { stErr("scrap show " + piece.kind, e); body = ""; }
	return body || aiText(piece.text, piece.head);
}
SHEETS.stscrap = (s) => {
	const rows = stScraps(); if (rows === undefined) return '<p class="note">Opening your scrapbook…</p>';
	const piece = rows && rows.get(s.key); if (!piece) return '<h2 class="d">Scrapbook</h2><p class="note">This piece is no longer in your scrapbook.</p>';
	const when = new Date(piece.kept);
	return `<h2 class="d">${esc(stLabel(piece.kind))} <small>${seasonName(piece.s)}</small></h2>${piece.about ? `<p class="note">${esc(piece.about)}</p>` : ""}
	<div class="recap">${stScrapBody(piece)}${piece.by ? `<p class="note">${esc(piece.by)}</p>` : ""}</div>
	<p class="note">Kept on ${esc(when.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }))}, on this phone only.</p>
	<button class="btn alt" data-a="stunscrap" data-k="${esc(piece.key)}">${ST.del === piece.key ? "Tap again to remove it for good" : "Remove from scrapbook"}</button>`;
};
function stScrapSection() {
	const rows = stScraps();
	if (rows === undefined) return '<section><h2 class="d">Scrapbook</h2><p class="note">Opening your scrapbook…</p></section>';
	const all = [...(rows || new Map()).values()].sort((a, b) => b.s - a.s || b.kept - a.kept), by = new Map();
	for (const p of all) { if (!by.has(p.s)) by.set(p.s, []); by.get(p.s).push(p); }
	if (!all.length) return '<section><h2 class="d">Scrapbook</h2><p class="note">Nothing kept yet. Tap Keep under any Claude piece (a game recap, the newsletter, a scouting report) and it is saved here, season by season, on this phone.</p></section>';
	const row = (p) => `<button class="st-row" data-a="stscrap" data-k="${esc(p.key)}"><span><b>${esc(p.title)}</b><span class="sub">${esc(stLabel(p.kind))}${p.about ? " · " + esc(p.about) : ""}</span></span><span class="mute">›</span></button>`;
	return `<section><h2 class="d">Scrapbook <small>${all.length} piece${all.length === 1 ? "" : "s"}</small></h2><p class="note">Claude pieces you kept with the Keep button, newest season first. They are saved on this phone, in this browser.</p>
	${[...by.entries()].map(([s, ps], i) => `<details class="st-fold st-season"${i === 0 ? " open" : ""}><summary>${seasonName(s)} · ${ps.length} piece${ps.length === 1 ? "" : "s"}</summary><div class="list">${ps.map(row).join("")}</div></details>`).join("")}</section>`;
}
addSlot("league-bottom", (tab) => (tab === "history" ? stScrapSection() : ""));

window.STORIES = { ST, stKept, stScraps, stParse, stLinker, stPiece, stFolded };
