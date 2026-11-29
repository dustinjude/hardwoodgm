// Claude story features (builder 5). Plugs into app.js through ACTS, SHEETS, slot(), on() and MIGRATIONS; kept pieces go in KEEP.
"use strict";
/* Claude story features: the scrapbook (Keep under every finished Claude reply), the season yearbook, the preseason
   preview, playoff series previews with the game's odds, series stories, the draft-night column and its look-back, the
   award race column, career stories and Hall of Fame plaques, what really happened (a season next to the real one),
   the franchise story by era, the radio call of the finish, press conferences at big moments, the film room, the fan
   mailbag and "in his words". Everything here only writes or explains: the game decides every result, rank, grade, pick and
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
     career [season:id]      a notable retiree's career, kept before he leaves the league
     plaque [season:slug]    a Hall of Famer's plaque
     realline [season]       every real player's league line that season (real-player leagues, up to 2026)
     franchise [franchise]   a franchise's story, chapter by chapter
     pressmo [season]        your trades big enough for a press conference
   Private names start with st / ST_. */

/* ---------- shared ---------- */
const ST = { cache: new Map(), pend: new Set(), lists: new Map(), unknown: [], odds: Object.create(null), ed: Object.create(null), pv: Object.create(null), soon: 0, del: "" };
const ST_SEASONED = new Set(["recap", "news", "scout", "yearbook", "preseason", "series", "seriesstory", "draftdesk", "draftlookback", "awardrace", "career", "plaque", "realseason", "radio", "radiofast", "pressq", "press", "film", "mailbag", "voice"]);
const ST_LABEL = { recap: "Game recap", news: "Newsletter", scout: "Scouting report", agent: "Agent", trade: "Trade talk", ask: "Assistant GM", yearbook: "Yearbook", preseason: "Season preview", series: "Series preview", seriesstory: "Series story", draftdesk: "Draft night", draftlookback: "Draft look-back", awardrace: "Award race", career: "Career story", plaque: "Hall of Fame plaque", realseason: "What really happened", franchise: "Franchise story", radio: "Radio call", radiofast: "Radio call", pressq: "Press conference", press: "Press conference", film: "Film room", mailbag: "Fan mailbag", voice: "In his words" };
const ST_SHOW = Object.create(null);   // kind -> (piece) => html: how a kept piece of that kind is drawn again
const ST_INFO = Object.create(null);   // kind -> (key, r, text) => { title?, about? } for the scrapbook
const ST_FACTS_MAX = 15000;            // the function refuses bodies over 16 000 characters
const stLabel = (kind) => ST_LABEL[kind] || kind.charAt(0).toUpperCase() + kind.slice(1);
const stErr = (where, e) => featureFailed("stories " + where, e);
const stFull = (tid) => { const t = team(tid); return t ? t.region + " " + t.name : ""; };
// A full render a moment later (after KEEP answers), keeping the scroll and anything half typed (renderKeepTyping).
function stRender() {
	if (ST.soon) return;
	ST.soon = setTimeout(() => {
		ST.soon = 0; if (!G) return;
		const s = UI.sheet; if (s && (s.k === "live" || (s.k === "coach" && UI.coach && !UI.coach.done))) return;
		renderKeepTyping();
	}, 0);
}
// One kept value: undefined while it is read (the screen redraws when it arrives), null when there is none.
function stKept(kind, key) {
	if (!G) return null;
	const id = G.id, k = id + "|" + kind + "|" + key;
	if (ST.cache.has(k)) return ST.cache.get(k);
	if (!ST.pend.has(k)) {
		ST.pend.add(k);
		// (a value put while the read was on its way is newer: keep it)
		KEEP.get(kind, key, id).then((v) => { ST.pend.delete(k); if (!ST.cache.has(k)) ST.cache.set(k, v === undefined ? null : v); if (G && G.id === id) stRender(); }, (e) => { ST.pend.delete(k); if (!ST.cache.has(k)) ST.cache.set(k, null); stErr("read " + kind, e); if (G && G.id === id) stRender(); });
	}
	return undefined;
}
// Every kept value of one kind for the current league, as a Map (key -> value); undefined while they are read.
function stList(kind) {
	if (!G) return null;
	const L = ST.lists.get(kind); if (L && L.id === G.id) return L.ready ? L.rows : undefined;
	const id = G.id, box = { id, rows: new Map(), ready: false }; ST.lists.set(kind, box);
	KEEP.list(kind, id).then((rows) => { if (ST.lists.get(kind) !== box) return; for (const r of rows) if (r.value && !box.rows.has(r.key)) box.rows.set(r.key, r.value); box.ready = true; stRender(); }, (e) => { box.ready = true; stErr("list " + kind, e); stRender(); });
	return undefined;
}
// Resolves once every [kind, key] is read into the cache (for actions that need them before they can start).
function stNeed(pairs) {
	if (!G) return Promise.resolve();
	const id = G.id;
	return Promise.all(pairs.map(([kind, key]) => { const k = id + "|" + kind + "|" + key; return ST.cache.has(k) ? null : KEEP.get(kind, key, id).then((v) => { if (!ST.cache.has(k)) ST.cache.set(k, v === undefined ? null : v); }, () => { ST.cache.set(k, null); }); })).then(() => undefined);
}
function stPut(kind, key, v) { if (!G) return Promise.resolve(false); ST.cache.set(G.id + "|" + kind + "|" + key, v); const L = ST.lists.get(kind); if (L && L.id === G.id) L.rows.set(String(key), v); return KEEP.put(kind, key, v); }
function stDel(kind, key) { if (!G) return Promise.resolve(false); ST.cache.set(G.id + "|" + kind + "|" + key, null); const L = ST.lists.get(kind); if (L && L.id === G.id) L.rows.delete(String(key)); return KEEP.del(kind, key); }
function stForget(id) { const pre = id == null ? "" : id + "|"; for (const k of [...ST.cache.keys()]) if (k.startsWith(pre)) ST.cache.delete(k); for (const [k, L] of [...ST.lists]) if (id == null || L.id === id) ST.lists.delete(k); }
// Replies (AI) are dropped for every kind by the Claude plumbing whenever another league comes in (aiForget, app.js);
// this file's own state about them (press picks, the franchise run) goes at the same moments.
function stDropReplies() { ST.press = Object.create(null); ST.fr = null; }
on("load", () => { stForget(null); stDropReplies(); ST.odds = Object.create(null); ST.ed = Object.create(null); ST.pv = Object.create(null); ST.desk = null; });
on("leagueDelete", (id) => stForget(id));
// A new league can reuse the id of a deleted one ("1"); KEEP forgets it, so must this.
on("seasonStart", (season, first) => { if (first) { stForget(G.id); stDropReplies(); } });
on("draftStart", (d) => { if (d && d.fantasy) { stForget(G.id); stDropReplies(); } });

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
// Runs of capitalised words (initials such as "A.J.", and "Jr." / "Sr." allowed); a run is split at headline words, and
// each part of two or more words is checked as a name. Names are compared without their full stops, so "Gary Trent Jr."
// and "Gary Trent Jr" (or "A.J. Green" and "AJ Green") are the same player.
const ST_TOK = String.raw`(?:[JS]r\.|(?:\p{Lu}\.){2,}|\p{Lu}[\p{L}'’-]+|\p{Lu}\.)`;
const ST_NAME_RX = new RegExp(String.raw`(?<![\p{L}.])${ST_TOK}(?:\s+${ST_TOK})*(?![\p{L}])`, "gu");
const stNk = (n) => String(n || "").toLowerCase().replace(/\./g, "").replace(/’/g, "'").replace(/\s+/g, " ").trim();
const ST_NKS = new WeakMap();   // a known-names map -> its names without full stops (and those with a space)
function stNkOf(known) { let x = ST_NKS.get(known); if (!x) { const keys = new Set([...known.keys()].map(stNk)); x = { keys, full: [...keys].filter((n) => n.includes(" ")) }; ST_NKS.set(known, x); } return x; }
function stNames(extra) {
	const known = new Map();   // lower-case name -> { id } (a player page), { tid } (a team page) or {} (known, no page)
	for (const t of G.teams) { known.set((t.region + " " + t.name).toLowerCase(), { tid: t.tid }); known.set(t.name.toLowerCase(), { tid: t.tid }); if (!known.has(t.region.toLowerCase())) known.set(t.region.toLowerCase(), {}); }
	for (const p of G.players) if (!known.has(p.n.toLowerCase())) known.set(p.n.toLowerCase(), { id: p.id });
	for (const h of G.hof || []) if (!known.has(h.n.toLowerCase())) known.set(h.n.toLowerCase(), {});
	for (const n of extra || []) if (n && !known.has(String(n).toLowerCase())) known.set(String(n).toLowerCase(), {});
	return known;
}
// The capitalised full names in a line that the game does not know (known: stNames(), a Map keyed by lower-case name).
function stScan(s, known) {
	const out = [], K = stNkOf(known);
	for (const m of String(s || "").matchAll(ST_NAME_RX)) {
		const runs = [[]];
		for (const x of m[0].split(/\s+/)) { const y = x.replace(/['’]s$/, ""); if (ST_STOP.has(y) || (!/\p{Ll}/u.test(y) && !/^(?:\p{Lu}\.)+$/u.test(y))) runs.push([]); else runs[runs.length - 1].push(y); }
		for (const parts of runs) {
			if (parts.length < 2) continue;
			const w = parts.join(" "), lw = stNk(w); if (K.keys.has(lw) || K.full.some((n) => n.startsWith(lw + " ") || n.endsWith(" " + lw))) continue;
			if (!out.includes(w)) out.push(w);
		}
	}
	return out;
}
// A checker for replies the game shows piece by piece: (text) => the full names in it that the game does not know.
// With only, just the names passed (the ones a feature sent) and the teams count, so any other person is caught.
function stChecker(extra, only) {
	let known; try { known = only ? new Map() : stNames(extra); } catch (e) { stErr("names", e); known = new Map(); }
	if (only) for (const n of [...(extra || []), ...G.teams.flatMap((t) => [t.region + " " + t.name, t.name, t.region])]) if (n) known.set(String(n).toLowerCase(), {});
	return (text) => { try { return stScan(text, known); } catch (e) { stErr("name check", e); return []; } };
}
// A function that escapes one line of a reply and links the names in it. key labels the unknown-name log.
function stLinker(key, extra) {
	let known; try { known = stNames(extra); } catch (e) { stErr("names", e); return esc; }
	const linkable = [...known.entries()].filter(([n, v]) => (v.id != null || v.tid != null) && n.includes(" ")).map(([n]) => n).sort((a, b) => b.length - a.length).slice(0, 800);
	// (full stops optional, so "Gary Trent Jr" links like "Gary Trent Jr."; a match is looked up without them)
	const rx = linkable.length ? new RegExp("(^|[^\\p{L}])(" + linkable.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\./g, "\\.?")).join("|") + ")(?![\\p{L}])", "giu") : null;
	const byNk = new Map(); for (const [n, v] of known) if ((v.id != null || v.tid != null) && !byNk.has(stNk(n))) byNk.set(stNk(n), v);
	return (line) => {
		const s = String(line || "");
		try {
			for (const w of stScan(s, known)) if (!ST.unknown.some((u) => u.key === key && u.name === w)) { ST.unknown.push({ key, name: w }); if (ST.unknown.length > 200) ST.unknown.shift(); try { console.info("Hardwood GM stories: a name the game doesn't know in " + key + ": " + w); } catch (e) { /* ignore */ } }
		} catch (e) { stErr("name check", e); }
		if (!rx) return esc(s);
		let out = "", last = 0; rx.lastIndex = 0;
		for (let m = rx.exec(s); m; m = rx.exec(s)) {
			const at = m.index + m[1].length, name = m[2], v = known.get(name.toLowerCase()) || byNk.get(stNk(name)) || {};
			out += esc(s.slice(last, at)) + (v.id != null ? `<button class="linkbtn" data-a="player" data-id="${v.id}">${esc(name)}</button>` : v.tid != null ? `<button class="linkbtn" data-a="stteam" data-tid="${v.tid}">${esc(name)}</button>` : esc(name));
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
const ST_DONE = Object.create(null);   // kind -> (key, r) => called when a finished reply of that kind is drawn
// The current league's kept pieces as a Map (key -> piece); undefined while they are read.
const stScraps = () => stList("scrap");
// The text of a reply drawn from data (a kind this file doesn't draw itself): its box's lines, without the last note.
function stDomText(key) {
	const el = aiBoxes(key)[0], rc = el && el.querySelector(".recap"); if (!rc) return "";
	const c = rc.cloneNode(true), last = c.lastElementChild; if (last && last.matches("p.note")) last.remove();
	for (const n of c.querySelectorAll("button,[aria-hidden=true]")) n.remove();
	const sel = "b,p,li,h3,summary,td,span", ls = [...c.querySelectorAll(sel)].filter((n) => !n.parentElement.closest(sel)).map((n) => n.textContent.replace(/\s+/g, " ").trim()).filter((t) => /[A-Za-z0-9]/.test(t));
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
	stScraps(); stPut("scrap", key, stPiece(key, r)); return true;
}
addSlot("ai-actions", (key, r) => {
	const kind = key.split(":")[0];
	if (ST_DONE[kind]) { try { ST_DONE[kind](key, r); } catch (e) { stErr("done " + key, e); } }
	if (ST_AUTO[kind]) return ST_AUTO[kind](key, r);
	const rows = stScraps(), kept = rows && rows.has(key);
	return `<div class="st-keep">${kept ? `<span class="note">Kept in your scrapbook (League › History).</span><button class="btn alt st-small" data-a="stunkeep" data-k="${esc(key)}">Undo</button>` : `<button class="btn alt st-small" data-a="stkeep" data-k="${esc(key)}" aria-label="Keep this in your scrapbook">Keep</button><span class="note">Saves it to your scrapbook on this phone.</span>`}</div>`;
});
ACTS.stkeep = (d) => { if (!stKeepNow(d.k)) return; toast("Kept in your scrapbook. Find it under League › History."); return false; };
ACTS.stunkeep = (d) => { stDel("scrap", d.k); };
ACTS.stscrap = (d) => { ST.del = ""; UI.sheet = { k: "stscrap", key: d.k, id: d.k }; };
ACTS.stunscrap = (d) => {
	if (ST.del !== d.k) { ST.del = d.k; return; }
	ST.del = ""; stDel("scrap", d.k); UI.sheet = null; toast("Removed from your scrapbook."); return false;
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
addSlot("league-bottom", (tab) => (tab === "history" ? stYearList() + stHofSection() + stScrapSection() : ""));

/* ---------- season yearbook (C1) ----------
   One tap on a season's sheet (League > History > a season), or on the Home card after the Finals, and Claude writes
   that season's yearbook from the KEEP season snapshot (seasonSnap): the champion's run, the awards, rise and fall, the
   draft and retirements, and the user's season. When it is finished it is kept on its own (KEEP "yearbook", key = the
   season) and the season sheet shows it from then on, with "Write a new edition". Seasons played before snapshots were
   kept get a thinner yearbook from G.history and the teams' t.hist rows, and the button says so. */
const ST_RES = ["missed the playoffs", "lost in the first round", "lost in the conference semifinals", "lost in the conference finals", "lost in the Finals", "won the title"];
const ST_NOTABLE = /^Trade|title|scores \d|triple-double|retires|lottery|All-Star|signs with|You draft|Expansion|Achievement|fired|general manager|beat you|You beat|are in the playoffs|Play-in|thrilled|losing patience/;
const stOwnerWord = (o) => (!o ? "" : o.fired ? "fired you after this season" : o.total > 2.5 ? "thrilled with the job you are doing" : o.total > .5 ? "pleased" : o.total > -1.5 ? "mixed" : "losing patience");
// The names a season's facts mention (retired players are gone from G.players), so the name check knows them.
function stYearNames(S) {
	const snap = stKept("season", S) || null, H = (snap && snap.history) || G.history.find((h) => h.s === S) || {}, out = [];
	for (const k of ["mvp", "fmvp", "dpoy", "roy", "six", "mip"]) if (H[k]) out.push(H[k]);
	for (const k of ["all", "all2", "all3", "alld", "allr"]) out.push(...(H[k] || []));
	if (H.as) out.push(H.as.mvp, H.as.three, H.as.dunk);
	if (snap) { for (const r of snap.retired || []) out.push(r.n); for (const c of Object.values(snap.leaders || {})) for (const r of c) out.push(r.n); for (const r of snap.records || []) out.push(r.n); for (const t of snap.teams || []) out.push(t.region + " " + t.name, t.name); for (const p of (snap.draft && snap.draft.picks) || []) out.push(p.name); }
	for (const d of (G.drafts || []).find((x) => x.s === S) ? G.drafts.find((x) => x.s === S).p : []) out.push(d[2]);
	return out.filter(Boolean);
}
function stYearFacts(S) {
	const snap = stKept("season", S); if (snap === undefined) return null;
	const H = (snap && snap.history) || G.history.find((h) => h.s === S); if (!H && !snap) return null;
	const T = snap ? new Map(snap.teams.map((t) => [t.tid, t])) : null, name = (tid) => { const t = T && T.get(tid); return t ? t.region + " " + t.name : stFull(tid); };
	const row = (tid, s) => ((team(tid) && team(tid).hist) || []).find((x) => x[0] === s), rec = (x) => (x ? x[1] + "-" + x[2] : "");
	const f = { season: seasonName(S), nteams: snap ? snap.teams.length : G.teams.length, thin: !snap };
	if (snap) {
		f.champ = name(snap.champ.tid);
		if (snap.finals) f.finals = { w: name(snap.finals.w), l: name(snap.finals.l), score: snap.finals.wins.join("-") };
		f.series = snap.series.slice().sort((a, b) => a.r - b.r).map((x) => ({ r: ROUND[x.r] || "Playoffs", w: name(x.w), l: name(x.l), score: Math.max(x.wa, x.wb) + "-" + Math.min(x.wa, x.wb) }));
		f.teams = snap.teams.slice().sort((a, b) => b.w - a.w || a.l - b.l).map((t) => ({ n: t.region + " " + t.name, me: t.tid === snap.user.tid, w: t.w, l: t.l, rank: t.rank, conf: t.cid ? "West" : "East", res: ST_RES[t.reached] || "", prev: rec(row(t.tid, S - 1)) }));
		const A = snap.awards || {}, one = (k, l, line) => { const w = (A[k] || [])[0]; return w ? { a: l, n: w.n, t: w.ab, ...(line ? { line } : {}) } : null; };
		f.awards = [one("MVP", "MVP", H && H.line), one("Finals MVP", "Finals MVP"), one("Defensive Player of the Year", "Defensive Player of the Year"), one("Rookie of the Year", "Rookie of the Year"), one("Sixth Man", "Sixth Man"), one("Most Improved", "Most Improved")].filter(Boolean);
		f.all1 = (A["All-League"] || []).map((w) => w.n); f.all2 = (A["All-League 2nd team"] || []).map((w) => w.n); f.alld = (A["All-Defensive"] || []).map((w) => w.n); f.allr = (A["All-Rookie"] || []).map((w) => w.n);
		const L = snap.leaders || {}; f.leaders = [["pts", "Points"], ["reb", "Rebounds"], ["ast", "Assists"], ["stl", "Steals"], ["blk", "Blocks"], ["tp", "Threes"]].filter(([k]) => L[k] && L[k].length).map(([k, l]) => ({ cat: l, rows: L[k].slice(0, 3).map((r) => ({ n: r.n, t: r.ab, v: r.v })) }));
		const SL = { pts: "points", reb: "rebounds", ast: "assists", stl: "steals", blk: "blocks", tp: "threes" };
		f.records = (snap.records || []).map((r) => (r.kind === "game" ? `Single-game record for ${SL[r.stat]}: ${r.v} by ${r.n} (${r.ab})` : `Season record for ${SL[r.stat]} per game: ${r.v} by ${r.n} (${r.ab})`));
		f.retired = (snap.retired || []).filter((r) => r.gp >= 300 || r.hof || r.mvp || r.mine).sort((a, b) => b.pts - a.pts).slice(0, 10).map((r) => ({ n: r.n, t: r.ab, age: r.age, gp: r.gp, pts: r.pts, reb: r.reb, ast: r.ast, mvp: r.mvp, hof: r.hof }));
		f.news = (snap.news || []).filter((t) => ST_NOTABLE.test(t) && !/^The books for|^Player development|Draft order set/.test(t)).slice(-40);
		const u = snap.user || {}, fin = u.fin;
		f.you = { team: name(u.tid), w: u.w, l: u.l, res: u.res || (H && H.res) || "", money: fin ? `${money(fin.rev)} in, ${money(fin.exp)} out, ${fin.rev - fin.exp >= 0 ? "a profit of " + money(fin.rev - fin.exp) : "a loss of " + money(fin.exp - fin.rev)}` : "", owner: stOwnerWord(snap.owner) };
		const dp = snap.draft && snap.draft.picks;
		if (dp && dp.length) f.draft = dp.slice(0, 5).map((p) => ({ n: p.n, t: p.ab, name: p.name, ovr: p.ovr, pot: p.pot }));
	} else {
		const ct = G.teams.find((t) => row(t.tid, S) && row(t.tid, S)[3] === 5);
		f.champ = ct ? stFull(ct.tid) : H.champ;
		f.teams = G.teams.filter((t) => row(t.tid, S)).map((t) => { const x = row(t.tid, S); return { n: stFull(t.tid), me: t.tid === G.userTid, w: x[1], l: x[2], rank: 0, conf: t.cid ? "West" : "East", res: ST_RES[x[3]] || "", prev: rec(row(t.tid, S - 1)) }; }).sort((a, b) => b.w - a.w);
		f.awards = [["mvp", "MVP", H.line], ["fmvp", "Finals MVP"], ["dpoy", "Defensive Player of the Year"], ["roy", "Rookie of the Year"], ["six", "Sixth Man"], ["mip", "Most Improved"]].filter(([k]) => H[k]).map(([k, l, line]) => ({ a: l, n: H[k], ...(line ? { line } : {}) }));
		f.all1 = H.all || []; f.all2 = H.all2 || []; f.alld = H.alld || []; f.allr = H.allr || [];
		f.you = { team: stFull(G.userTid), w: +String(H.rec || "0").split(/[–-]/)[0] || 0, l: +String(H.rec || "0").split(/[–-]/)[1] || 0, res: H.res || "" };
	}
	if (H && H.as) f.allStar = `East ${H.as.sc[0]}, West ${H.as.sc[1]}. MVP: ${H.as.mvp}${H.as.three ? `. Three-point contest: ${H.as.three}` : ""}${H.as.dunk ? `. Dunk contest: ${H.as.dunk}` : ""}`;
	if (!f.draft) { const d = (G.drafts || []).find((x) => x.s === S); if (d) f.draft = d.p.slice(0, 5).map((y) => ({ n: y[0], t: y[1], name: y[2] })); else if (G.season === S && ["regular", "playoffs", "draft"].includes(G.phase)) f.draftLater = true; }
	const pv = stKept("preseason", S); if (pv && pv.tiers) f.preview = pv.tiers.flatMap((t) => t.tids.map((tid) => ({ n: name(tid), tier: t.name })));
	const race = stKept("awardrace", S), last = race && race.cols && race.cols[race.cols.length - 1];
	if (last) { f.race = Object.entries(last.top).map(([a, top]) => ({ a, top })); f.raceWhen = "week " + (Math.floor(last.day / 7) + 1); }
	return stFit("yearbook", f, [(x) => { x.news = x.news && x.news.slice(-20); }, (x) => { delete x.preview; }, (x) => { x.series = x.series && x.series.filter((s) => s.r !== ROUND[1]); }, (x) => { x.news = []; }, (x) => { x.teams = x.teams.slice(0, 16); }]);
}
AIF.yearbook = (key) => stYearFacts(+key.split(":")[1]);
const stYearKey = (S, kept) => `yearbook:${S}:${ST.ed[S] || (kept ? kept.ed : 1)}`;
function stYearKeep(key, r) {
	const [, s, ed] = key.split(":"), S = +s, kept = stKept("yearbook", S);
	if (!r || r.st !== "done" || !r.text || (kept && kept.ed === +ed && kept.text === r.text)) return;
	stPut("yearbook", S, { v: 1, s: S, ed: +ed, text: r.text, thin: !stKept("season", S), made: Date.now() });
}
ST_AUTO.yearbook = (key, r) => { stYearKeep(key, r); return '<p class="note">Kept in your yearbooks on this phone. League › History lists every season that has one.</p>'; };
ST_SHOW.yearbook = (piece) => stFolded(piece.text, stLinker(piece.key));
const stYearOpts = (S, thin) => ({ btn: "Write the yearbook", about: "", wait: "Writing the yearbook. It takes about half a minute…", by: "Written by Claude from this season's results, awards, playoffs, draft and news.", head: true, show: (r) => stFolded(r.text, stLinker(stYearKey(S), stYearNames(S))) });
function stYearBox(S) {
	const snap = stKept("season", S), kept = stKept("yearbook", S); stKept("preseason", S); stKept("awardrace", S);
	if (snap === undefined || kept === undefined) return '<section class="st-yb"><h2 class="d">Yearbook</h2><p class="note">Looking for this season’s yearbook…</p></section>';
	const key = stYearKey(S, kept), thin = !snap, H = G.history.find((h) => h.s === S);
	if (!snap && !H) return "";
	let body;
	if (AI[key]) body = aiBox(key, stYearOpts(S, thin)) + (AI[key].st === "done" ? `<button class="btn alt" data-a="styb" data-s="${S}" data-new="1">Write a new edition</button>` : "");
	else if (kept && kept.ed === +key.split(":")[2]) body = `<div class="recap">${stFolded(kept.text, stLinker(key, stYearNames(S)))}<p class="note">Written by Claude from this season's facts. Kept in your yearbooks on this phone.</p></div><button class="btn alt" data-a="styb" data-s="${S}" data-new="1">Write a new edition</button><p class="note">A new edition replaces this one once it is finished.</p>`;
	else body = `<button class="btn" data-a="styb" data-s="${S}">Write the yearbook</button><p class="note">${thin ? "This season was played before the game kept full season records, so this yearbook is thinner: the champion, the awards and every team's record, but no playoff bracket, news or retirements." : "Sends this season's results, awards, playoff series, draft, retirements and news to Claude, which writes a yearbook of the season. It is kept on this phone."}</p>`;
	return `<section class="st-yb"><h2 class="d">Yearbook</h2>${body}</section>`;
}
ACTS.styb = (d) => {
	const S = +d.s, id = G.id;
	if (d.open) UI.sheet = { k: "season", s: S };
	stNeed([["yearbook", S], ["season", S], ["preseason", S], ["awardrace", S]]).then(() => {
		if (!G || G.id !== id) return;
		const kept = stKept("yearbook", S);
		if (d.new) ST.ed[S] = (kept ? kept.ed : 1) + 1; else if (!ST.ed[S]) ST.ed[S] = kept ? kept.ed : 1;
		const key = stYearKey(S, kept);
		if (!(kept && !d.new && !AI[key])) { stAsk(key); stWatch(key, (r) => stYearKeep(key, r)); }   // (already written: just show it)
		stRender();
	});
};
addSlot("history-season", (s) => stYearBox(s));
// Home, after the Finals until the next season starts: the season that just ended.
addHomeCard("yearbook", 60, () => {
	if (!off() || !G.history[0] || G.history[0].s !== G.season) return null;
	const S = G.season, kept = stKept("yearbook", S), key = stYearKey(S, kept), busy = AI[key] && aiBusy(AI[key]);
	if (kept === undefined) return null;
	return { title: `The ${seasonName(S)} yearbook`, line: kept ? "Kept in your yearbooks" : busy ? "Claude is writing it now" : "The champions, the awards, the draft, who retired and your season",
		body: kept ? `<p class="note">Kept in your yearbooks.</p><button class="btn alt" data-a="hist" data-s="${S}">Read the yearbook</button>` : busy ? `<p class="note">Claude is writing it now.</p><button class="btn alt" data-a="hist" data-s="${S}">Read it as it is written</button>` : `<p class="note">The season is over. Claude can write its yearbook: the champions, the awards, the draft, who retired and your season. It is kept on this phone.</p><button class="btn" data-a="styb" data-s="${S}" data-open="1">Write the yearbook</button>` };
});
function stYearList() {
	const rows = stList("yearbook"); if (!rows || !rows.size) return "";
	const all = [...rows.values()].sort((a, b) => b.s - a.s);
	return `<section><h2 class="d">Yearbooks <small>${all.length}</small></h2><p class="note">Every season with a yearbook, kept on this phone. Tap one to read it.</p><div class="list">${all.map((y) => `<button class="st-row" data-a="hist" data-s="${y.s}"><span><b>${esc(String(y.text || "").split("\n")[0].slice(0, 90))}</b><span class="sub">${seasonName(y.s)}${y.ed > 1 ? " · edition " + y.ed : ""}</span></span><span class="mute">›</span></button>`).join("")}</div></section>`;
}

/* ---------- preseason preview (C5) ----------
   Home, during the first two weeks of the regular season: a preview of every team. The game ranks the teams by its
   own team ratings (allRatings) and splits them into tiers; Claude writes a note per team in that order and a block on
   the user's team. The game reads the notes back by team name, puts each under its own tier (a team Claude skipped
   shows "No note"), and never takes an order from Claude. The summer's moves are the news lines after the last title
   line, collected as they happen (KEEP "summer"), because news() stamps the old season during the offseason and the
   news list keeps only 150 lines. The finished preview is kept (KEEP "preseason") for the yearbook's "how right was
   it", and the season's sheet in History can open it again next to the final records. */
const ST_TITLE = / win the \d{4}–\d{2} title\./;
let STSUM = null;   // { id, s (the season the summer leads into), a: [lines], dirty, ready }
on("news", (t) => {
	if (!G || /will miss about|^The books for|^Player development/.test(t)) return;
	if (ST_TITLE.test(t)) { STSUM = { id: G.id, s: G.season + 1, a: [], dirty: false, ready: true }; }
	if (!STSUM || STSUM.id !== G.id || STSUM.s !== G.season + 1) return;
	STSUM.a.push(t); if (STSUM.a.length > 200) STSUM.a.shift(); STSUM.dirty = true;
});
on("save", (g) => { if (STSUM && STSUM.dirty && STSUM.ready && STSUM.id === g.id) { STSUM.dirty = false; stPut("summer", STSUM.s, STSUM.a.slice()); } });
on("load", (g) => {
	STSUM = null; if (!["draft", "resign", "fa"].includes(g.phase)) return;
	const box = STSUM = { id: g.id, s: g.season + 1, a: [], dirty: false, ready: false };
	KEEP.get("summer", box.s, g.id).then((a) => { if (STSUM !== box) return; if (Array.isArray(a)) box.a = [...a, ...box.a].slice(-200); box.ready = true; if (box.dirty) { box.dirty = false; stPut("summer", box.s, box.a.slice()); } }, () => { box.ready = true; });
});
// The summer's lines collected while the keep store was shut join the ones an earlier visit kept (keepLines, app.js).
KEEP.merge.summer = (stored, mine, k) => { if (STSUM && k === KEEP.k(STSUM.id, "summer", STSUM.s)) STSUM.a = keepLines(stored, STSUM.a, 200); return keepLines(stored, mine, 200); };
on("seasonStart", (season, first) => {
	if (first) return;
	if (STSUM && STSUM.id === G.id && STSUM.s === season) { stPut("summer", season, STSUM.a.slice()); STSUM = null; }
	stDel("summer", season - 1);
});
const ST_TIERS = ["Contenders", "In the mix", "Long shots"];
function stProjection() {
	const rt = allRatings(), last = (t) => { const x = (t.hist || [])[(t.hist || []).length - 1]; return x && x[0] === G.season - 1 ? x : null; };
	const order = G.teams.slice().sort((a, b) => rt[b.tid] - rt[a.tid] || ((last(b) || [0, 0])[1] - (last(a) || [0, 0])[1])).map((t) => t.tid);
	const n = order.length, c = Math.max(4, Math.round(n * .2)), m = Math.round(n * .4);
	return { s: G.season, ratings: Object.fromEntries(order.map((tid) => [tid, rt[tid]])), tiers: [order.slice(0, c), order.slice(c, c + m), order.slice(c + m)].map((tids, i) => ({ name: ST_TIERS[i], tids })),
		last: Object.fromEntries(G.teams.map((t) => { const x = last(t); return [t.tid, x ? `${x[1]}-${x[2]}, ${ST_RES[x[3]] || ""}` : ""]; })) };
}
function stSummer(S) {
	const kept = stKept("summer", S); let a = Array.isArray(kept) ? kept : null;
	if (!a) { const i = G.news.findIndex((n) => ST_TITLE.test(n.t)); a = (i >= 0 ? G.news.slice(0, i + 1) : []).map((n) => n.t).reverse(); }
	return a.filter((t) => /^Trade|signs with|You sign|You re-sign|You draft|retires|lottery|Expansion|free agent|new general manager/.test(t) && !/^The .* season begins/.test(t));
}
AIF.preseason = (key) => {
	const S = +key.split(":")[1]; if (S !== G.season || stKept("summer", S) === undefined) return null;
	const P = ST.pv[S] = stProjection(), rows = G.prog && G.prog.s === S ? G.prog.rows : null;
	const dev = (tid) => { if (!rows) return ""; const rs = rows.map((r) => [r, byId(r[0])]).filter(([, p]) => p && p.tid === tid); if (!rs.length) return ""; const d = rs.reduce((a, [r]) => a + r[2] - r[1], 0) / rs.length; return (d >= 0 ? "+" : "") + f1(d) + " a player"; };
	const best = (tid) => roster(tid).sort((a, b) => b.ovr - a.ovr).slice(0, 3).map((p) => `${p.n} (${p.pos}, ${age(p)}, overall ${p.ovr})`);
	let plan = ""; try { plan = stratSummary(); } catch (e) { plan = ""; }
	const order = P.tiers.flatMap((t) => t.tids), u = G.userTid;
	const f = { season: seasonName(S), nteams: order.length, tiers: P.tiers.map((t) => ({ name: t.name, teams: t.tids.map((tid) => ({ n: stFull(tid), me: tid === u, r: P.ratings[tid], last: P.last[tid], dev: dev(tid), top: best(tid) })) })), moves: stSummer(S).slice(-40),
		you: { team: stFull(u), rank: order.indexOf(u) + 1, r: P.ratings[u], plan, pay: payroll(u), cap: opt("cap"), roster: sortRoster(u).slice(0, 9).map((p) => { const i = pInfo(p); return `${i.n}, ${i.pos}, age ${i.age}, overall ${i.ovr}, potential ${i.pot}`; }) } };
	return stFit("preseason", f, [(x) => { x.moves = x.moves.slice(-20); }, (x) => { x.tiers.forEach((t) => t.teams.forEach((y) => { y.top = y.top.slice(0, 2); })); }, (x) => { x.moves = []; }, (x) => { x.you.roster = x.you.roster.slice(0, 5); }]);
};
// Claude's notes read back by team: "Team name: note" lines, in any order; the game keeps its own order and tiers.
function stPvNotes(text) {
	const names = new Map(); for (const t of G.teams) for (const n of [t.region + " " + t.name, t.name, t.ab]) names.set(n.toLowerCase(), t.tid);
	for (const t of G.teams) if (G.teams.filter((x) => x.region === t.region).length === 1) names.set(t.region.toLowerCase(), t.tid);
	const out = { title: "", intro: [], notes: {}, yours: "" }, ls = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean);
	out.title = ls.shift() || ""; let cur = null;
	for (const l of ls) {
		const m = l.match(/^(?:the\s+)?([^:]{2,40}):\s*(.*)$/i), who = m ? m[1].trim().toLowerCase() : "";
		if (m && /^your team$/.test(who)) { cur = "yours"; out.yours = m[2]; continue; }
		if (m && names.has(who)) { const tid = names.get(who); if (out.notes[tid] == null) { out.notes[tid] = m[2]; cur = tid; } else cur = "drop"; continue; }
		if (m && /^(?:\p{Lu}[\p{L}.'’-]*\s*){1,4}$/u.test(m[1].trim())) { cur = "drop"; continue; }   // a name that is not a team: left out
		if (cur === "drop") continue;
		if (cur === "yours") out.yours += " " + l; else if (cur != null) out.notes[cur] += " " + l; else out.intro.push(l);
	}
	return out;
}
function stPvHtml(P, N, finals) {
	const L = stLinker("preseason:" + P.s), u = G.userTid, row = (tid, rank) => {
		const fin = finals && finals[tid];
		return `<div class="st-team${tid === u ? " me" : ""}"><div><span><span class="mute">${rank}.</span> <button class="linkbtn" data-a="stteam" data-tid="${tid}">${esc(stFull(tid))}</button></span><span class="mute" style="white-space:nowrap">${fin ? `finished ${esc(fin)}` : `rating ${P.ratings[tid]}`}</span></div>${P.last[tid] ? `<span class="sub">Last season ${esc(P.last[tid])}</span>` : ""}<p>${N.notes[tid] != null ? L(N.notes[tid]) : '<span class="mute">No note for this team.</span>'}</p></div>`;
	};
	let rank = 0; const tiers = P.tiers.map((t, i) => { const rows = t.tids.map((tid) => row(tid, ++rank)).join(""); return i === 0 ? `<div class="st-tier"><b class="st-h">${esc(t.name)}</b>${rows}</div>` : `<details class="st-fold"><summary>${esc(t.name)} (${t.tids.length})</summary><div class="st-tier">${rows}</div></details>`; }).join("");
	const ur = P.tiers.flatMap((t) => t.tids).indexOf(u) + 1;
	return `${N.title ? `<b>${L(N.title)}</b>` : ""}${N.intro.map((x) => `<p>${L(x)}</p>`).join("")}<p class="note">The order and tiers are the game's projection from its team ratings. Claude wrote the notes.</p>${N.yours ? `<div class="st-team me"><div><b class="st-h">Your team</b><span class="mute">projected ${ur}${ord(ur)} of ${rank || G.teams.length}</span></div><p>${L(N.yours)}</p></div>` : ""}${tiers}`;
}
const stPvKey = (S) => `preseason:${S}`;
function stPvKeep(key, r) {
	const S = +key.split(":")[1], P = ST.pv[S], kept = stKept("preseason", S);
	if (!P || !r || r.st !== "done" || (kept && kept.text === r.text)) return;
	const N = stPvNotes(r.text); stPut("preseason", S, { v: 1, s: S, tiers: P.tiers, ratings: P.ratings, last: P.last, notes: N.notes, yours: N.yours, title: N.title, intro: N.intro, text: r.text, made: Date.now() });
}
ST_DONE.preseason = stPvKeep;
ST_INFO.preseason = (key, r) => { const S = +key.split(":")[1], P = ST.pv[S]; return P ? { data: { tiers: P.tiers, ratings: P.ratings, last: P.last, s: S } } : {}; };
ST_SHOW.preseason = (piece) => (piece.data && piece.data.tiers ? stPvHtml(piece.data, stPvNotes(piece.text)) : "");
const stPvOpts = (S) => ({ btn: "Read the preview", wait: `Writing the preview of all ${G.teams.length} teams. It takes about half a minute…`, by: "Written by Claude from the game's ratings, last season and the summer's moves.", head: true, show: (r) => (ST.pv[S] ? stPvHtml(ST.pv[S], stPvNotes(r.text)) : aiText(r.text, true)) });
addHomeCard("preview", 60, () => {
	if (G.phase !== "regular" || G.day >= 14) return null;
	const S = G.season, key = stPvKey(S), kept = stKept("preseason", S); stKept("summer", S);
	let body;
	if (AI[key]) body = aiBox(key, stPvOpts(S));
	else if (kept === undefined) body = '<p class="note">Looking for the preview…</p>';
	else if (kept) body = `<div class="recap">${stPvHtml(kept, kept)}<p class="note">Written by Claude. Kept on this phone; the season's page in History opens it again.</p></div>`;
	else body = `<button class="btn" data-a="stpv">Read the season preview</button><p class="note">Sends every team's rating, last season, best players and the summer's moves to Claude, which writes a preview of each team. The order and tiers come from the game's team ratings.</p>`;
	return { title: "Season preview", small: seasonName(S), body, line: AI[key] && aiBusy(AI[key]) ? "Claude is writing it now" : kept || (AI[key] && AI[key].st === "done") ? `Every team's outlook for ${seasonName(S)}, kept on this phone` : `Claude previews all ${G.teams.length} teams for ${seasonName(S)}` };
});
ACTS.stpv = () => { const S = G.season, key = stPvKey(S), id = G.id; stNeed([["summer", S], ["preseason", S]]).then(() => { if (!G || G.id !== id || G.season !== S) return; stAsk(key); stWatch(key, (r) => stPvKeep(key, r)); stRender(); }); };
// The season's page in History: the preview again, with how each team finished.
addSlot("history-season", (s) => { const kept = stKept("preseason", s); return kept ? `<button class="btn alt" data-a="stpvopen" data-s="${s}">Read the preseason preview again</button>` : ""; });
ACTS.stpvopen = (d) => { UI.sheet = { k: "stpv", s: +d.s, id: "pv" + d.s }; };
SHEETS.stpv = (sh) => {
	const kept = stKept("preseason", sh.s); if (kept === undefined) return '<p class="note">Opening the preview…</p>'; if (!kept) return "";
	const fin = {}; for (const t of G.teams) { const x = (t.hist || []).find((y) => y[0] === sh.s); if (x) fin[t.tid] = `${x[1]}-${x[2]}`; }
	return `<h2 class="d">Season preview <small>${seasonName(sh.s)}</small></h2><p class="note">How the game saw the season before it started, with how each team finished.</p><div class="recap">${stPvHtml(kept, kept, fin)}<p class="note">Written by Claude; the order was the game's.</p></div><button class="btn alt" data-a="hist" data-s="${sh.s}">Back to the season</button>`;
};

/* ---------- playoff series preview with the game's odds (C6) ----------
   Any live playoff series can be previewed (League > Playoffs; your own also from Home). The game first plays 400
   practice games between the two teams (makeGame without finish(), so nothing is recorded), 200 in each arena, in
   chunks of 25 so the phone stays responsive. From each team's chance of winning at home and away it works out the
   exact chance of every way the series can end from the current score, with playoffDay's home-court order (the better
   record hosts games 1, 2, 5 and 7; 1 and 3 in a best of three). The odds (rounded) and the most likely result are
   the game's; Claude writes the preview around them and is told not to change them. */
const ST_PRACTICE = 400, ST_CHUNK = 25;
const stHomeOf = (x, hi, g) => ((x.n || 4) === 2 ? [0, 2] : [0, 1, 4, 6]).includes(g) ? hi : (hi === x.a ? x.b : x.a);
const stOddsKey = (x) => `${G.season}:${G.po ? G.po.round : 0}:${x.a}:${x.b}:${x.wa}-${x.wb}`;
const stLive = (a, b) => (G.phase === "playoffs" && G.po ? G.po.series.find((x) => x.a === a && x.b === b && x.wa < (x.n || 4) && x.wb < (x.n || 4)) : null);
// The chance of every result from the current score: { pa (team a wins), dist: { "tid:games": p }, fav, likely }.
function stSeriesOdds(x, hi, pH, pA) {
	const need = x.n || 4, out = {};
	const go = (wa, wb, p) => {
		if (wa === need || wb === need) { const k = (wa === need ? x.a : x.b) + ":" + (wa + wb); out[k] = (out[k] || 0) + p; return; }
		const home = stHomeOf(x, hi, wa + wb), pHi = home === hi ? pH : pA, pa = x.a === hi ? pHi : 1 - pHi;
		go(wa + 1, wb, p * pa); go(wa, wb + 1, p * (1 - pa));
	};
	go(x.wa, x.wb, 1);
	const pa = Object.entries(out).filter(([k]) => +k.split(":")[0] === x.a).reduce((t, [, v]) => t + v, 0), fav = pa >= .5 ? x.a : x.b;
	const best = Object.entries(out).filter(([k]) => +k.split(":")[0] === fav).sort((a, b) => b[1] - a[1])[0];
	return { hi, pH, pA, pa, dist: out, fav, likely: { w: fav, g: +best[0].split(":")[1], p: best[1] } };
}
function stOdds(x) {
	const k = stOddsKey(x); if (ST.odds[k]) return ST.odds[k];
	const o = ST.odds[k] = { st: "run", n: 0, total: ST_PRACTICE, hiHome: 0, hiAway: 0, a: x.a, b: x.b };
	const id = G.id, ctx = dayCtx(), hi = pct(team(x.a)) >= pct(team(x.b)) ? x.a : x.b, lo = hi === x.a ? x.b : x.a;
	const step = () => {
		if (!G || G.id !== id || ST.odds[k] !== o) return;
		try {
			for (const end = Math.min(o.total, o.n + ST_CHUNK); o.n < end; o.n++) {
				const home = o.n % 2 ? lo : hi, g = makeGame(home, home === hi ? lo : hi, ctx, -1, {});
				while (!g.done()) g.step();
				if ((g.T[0].pts > g.T[1].pts) === (home === hi)) { if (home === hi) o.hiHome++; else o.hiAway++; }
			}
		} catch (e) { o.st = "err"; stErr("practice games", e); stRender(); return; }
		if (o.n < o.total) { for (const el of document.querySelectorAll(`[data-stodds="${k}"]`)) el.textContent = `Playing the series out: ${o.n} of ${o.total} practice games…`; setTimeout(step, 0); return; }
		const half = o.total / 2; Object.assign(o, stSeriesOdds(x, hi, (o.hiHome + 1) / (half + 2), (o.hiAway + 1) / (half + 2)), { st: "done" }); stRender();
	};
	setTimeout(step, 0); return o;
}
const stPctTxt = (p) => Math.min(99, Math.max(1, Math.round(p * 100))) + "%";
function stOddsWords(x, o) { const fp = o.fav === x.a ? o.pa : 1 - o.pa; return { odds: `${team(o.fav).region} ${stPctTxt(fp)}, ${team(o.fav === x.a ? x.b : x.a).region} ${stPctTxt(1 - fp)}`, pick: `${team(o.fav).region} in ${o.likely.g}`, fp }; }
function stOddsHtml(x, o) {
	if (!o || o.st === "run") return `<div class="st-facts"><span class="note" data-stodds="${stOddsKey(x)}">Playing the series out: ${o ? o.n : 0} of ${ST_PRACTICE} practice games…</span></div>`;
	if (o.st !== "done") return '<p class="note">The practice games could not be played just now.</p>';
	const w = stOddsWords(x, o), pa = Math.round(o.pa * 100);
	return `<div class="st-facts"><span class="st-odds">The game's odds: ${esc(w.odds)}</span><div class="st-bar" role="img" aria-label="${esc(team(x.a).ab)} ${pa}%"><span style="width:${pa}%"></span></div><span class="sub">${esc(team(x.a).ab)} ${stPctTxt(o.pa)} · ${esc(team(x.b).ab)} ${stPctTxt(1 - o.pa)}</span><span class="note">Most likely: ${esc(w.pick)}. From ${ST_PRACTICE} practice games between them, half in each arena, with the playoff home-court order. Estimates: they can be a few points off.</span></div>`;
}
AIF.series = (key) => {
	const [, s, r, a, b, sc] = key.split(":"), x = stLive(+a, +b); if (!x || +s !== G.season || +r !== G.po.round || `${x.wa}-${x.wb}` !== sc) return null;
	const o = ST.odds[stOddsKey(x)]; if (!o || o.st !== "done") return null;
	const ctx = dayCtx(), w = stOddsWords(x, o), seed = (tid) => standings(team(tid).cid).indexOf(team(tid)) + 1, h2h = [0, 0];
	for (const dk of Object.keys(G.sc || {}).map(Number)) if (dk < 999) for (const g of G.sc[dk]) if ((g[0] === x.a && g[1] === x.b) || (g[0] === x.b && g[1] === x.a)) h2h[(g[2] > g[3] ? g[0] : g[1]) === x.a ? 0 : 1]++;
	const RK = [["three", "three-point shooting"], ["ins", "inside scoring"], ["rim", "rim protection"], ["sec", "ball security"], ["drive", "getting to the line"], ["stl", "steals"]];
	const real = (p) => { let rows = []; try { rows = realRows(p); } catch (e) { rows = []; } if (!rows.length) return ""; const b = rows.reduce((m, y) => (y[5] / y[3] > m[5] / m[3] ? y : m), rows[0]); return `${rows.length} real season${rows.length > 1 ? "s" : ""} before ${seasonName(G.start)}, best ${f1(b[5] / b[3])} points a game in ${seasonName(b[0])}`; };
	const side = (tid, opp) => {
		const t = team(tid), rk = ctx.rk(tid), pl = planFor(tid, opp, ctx), star = pl.star != null ? byId(pl.star) : null, rot = ctx.rots[tid] || [], inRot = new Set(rot.map((y) => y.p.id));
		return { n: stFull(tid), me: tid === G.userTid, w: t.w, l: t.l, seed: seed(tid), rating: teamRating(tid), style: identity(tid, ctx), ranks: RK.map(([k, l]) => `${l} ${ORD(rk[k])}`).join(", "), plan: planText({ ...pl, sn: star ? star.n : "" }),
			players: rot.slice(0, 9).map((y, i) => { const p = y.p, g = p.s[0] || 1, sy = styleOf(p); return { n: p.n, pos: p.pos, age: age(p), ovr: p.ovr, min: Math.round(y.m), ppg: p.s[2] / g, rpg: p.s[3] / g, apg: p.s[4] / g, style: sy.slice(0, 2).map((z) => z[0]), inj: p.inj || 0, real: i < 4 ? real(p) : "" }; }),
			out: roster(tid).filter((p) => p.inj > 0 && !inRot.has(p.id)).sort((p, q) => q.ovr - p.ovr).slice(0, 4).map((p) => `${p.n}, out about ${p.inj} games`) };
	};
	const hi = o.hi;
	return stFit("series", { season: seasonName(G.season), round: ROUND[G.po.round], best: 2 * (x.n || 4) - 1, score: x.wa + x.wb ? `${team(x.a).region} ${x.wa}, ${team(x.b).region} ${x.wb}` : "not started", home: stFull(hi), odds: w.odds, pick: w.pick, h2h: h2h[0] + h2h[1] ? `${team(x.a).region} won ${h2h[0]}, ${team(x.b).region} won ${h2h[1]}` : "", teams: [side(x.a, x.b), side(x.b, x.a)] },
		[(f) => f.teams.forEach((t) => { t.players = t.players.slice(0, 7); })]);
};
ST_INFO.series = (key) => { const [, , r, a, b, sc] = key.split(":"), o = ST.odds[key.slice(key.indexOf(":") + 1)], x = { a: +a, b: +b }; return { title: `${team(+a).ab} vs ${team(+b).ab}: ${ROUND[+r] || "Playoffs"} preview`, about: `Series ${sc.replace("-", "–")}${o && o.st === "done" ? " · the game's odds: " + stOddsWords(x, o).odds + ", most likely " + stOddsWords(x, o).pick : ""}` }; };
function stSeriesSheet(sh) {
	const x = stLive(sh.a, sh.b);
	if (!x) { const d = stMine().find((y) => y.a === sh.a && y.b === sh.b); return `<h2 class="d">Series preview</h2><p class="note">This series is over.</p>${d ? `<button class="btn alt" data-a="ststory" data-r="${d.r}" data-ta="${d.a}" data-tb="${d.b}">Read the story of the series</button>` : ""}`; }
	const o = stOdds(x), k = stOddsKey(x), key = "series:" + k, mine = x.a === G.userTid || x.b === G.userTid;
	const box = o.st === "done" ? aiBox(key, { btn: "Write the series preview", about: "Sends both rotations, styles, game plans and the game's odds to Claude, which writes a preview. The odds and the pick stay the game's.", wait: "Writing the preview…", by: "Written by Claude around the game's odds.", head: true, show: (r) => stFolded(r.text, stLinker(key), true) }) : "";
	return `<h2 class="d">${esc(team(x.a).ab)} vs ${esc(team(x.b).ab)} <small>${esc(ROUND[G.po.round])}</small></h2><p class="note">${x.wa + x.wb ? `${esc(team(x.a).region)} ${x.wa}, ${esc(team(x.b).region)} ${x.wb}` : "The series has not started"}. Best of ${2 * (x.n || 4) - 1}; the ${esc(team(o.hi != null ? o.hi : pct(team(x.a)) >= pct(team(x.b)) ? x.a : x.b).name)} have home court.${mine ? "" : " You are not in this series."}</p>${stOddsHtml(x, o)}${box}`;
}
SHEETS.stser = stSeriesSheet;
ACTS.stser = (d) => { const a = +d.ta, b = +d.tb, x = stLive(a, b); if (x) stOdds(x); UI.sheet = { k: "stser", a, b, id: "ser" + a + "-" + b }; };

/* ---------- series story (C8) ----------
   When one of your playoff series ends, its story: the game finds the player of the series (endSeason's Finals MVP
   value, from the series' box scores: (pts + .7 reb + 1.1 ast + 1.5 (stl + blk)) a game, for the winner's players with
   at least half the games) and the turning point (the game after which the winner led the series for good, a comeback
   from two games down, or the closest game of a sweep, plus the biggest comeback by quarter), and Claude writes around
   them. Box scores can be missing (IndexedDB failed and the page was reloaded): then the story uses the scores only.
   Stories have the Keep button, so they stay in the scrapbook after the next season wipes the bracket. */
function stMine() {
	if (!G || !G.po) return [];
	const live = G.phase === "playoffs" ? (G.po.series || []).filter((x) => x.wa === (x.n || 4) || x.wb === (x.n || 4)).map((x) => ({ ...x, r: G.po.round })) : [];
	return [...(G.po.done || []), ...live].filter((x) => x.a === G.userTid || x.b === G.userTid);
}
// Every game of a finished series in order, with its box score when this device has it.
function stGames(x) {
	const out = [];
	for (const dk of Object.keys(G.sc || {}).map(Number).filter((d) => d >= 1000).sort((p, q) => p - q)) (G.sc[dk] || []).forEach((g, gi) => {
		if (!((g[0] === x.a && g[1] === x.b) || (g[0] === x.b && g[1] === x.a))) return;
		const bx = (BX.day(dk) || [])[gi], box = bx && bx.h === g[0] && bx.a === g[1] && bx.hs === g[2] && bx.as === g[3] ? bx : null;
		const lg = G.log.find((l) => l.d === dk && l.gi === gi);
		out.push({ dk, gi, h: g[0], a: g[1], hs: g[2], as: g[3], w: g[2] > g[3] ? g[0] : g[1], box, pl: lg && lg.pl });
	});
	return out;
}
function stStoryFacts(x) {
	const gs = stGames(x), W = x.wa > x.wb ? x.a : x.b, L = W === x.a ? x.b : x.a, all = gs.length && gs.every((g) => g.box), ab = (tid) => team(tid).ab;
	// player of the series
	const tot = new Map();
	if (all) for (const g of gs) [[g.h, g.box.b[0]], [g.a, g.box.b[1]]].forEach(([tid, rows]) => { for (const r of rows) { if (!(r[1] > 0)) continue; const t = tot.get(r[17]) || { id: r[17], n: r[0], tid, gp: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0 }; t.gp++; t.pts += r[2]; t.reb += r[3]; t.ast += r[4]; t.stl += r[5]; t.blk += r[6]; tot.set(r[17], t); } });
	const val = (t) => (t.pts + .7 * t.reb + 1.1 * t.ast + 1.5 * (t.stl + t.blk)) / t.gp, line = (t) => `${f1(t.pts / t.gp)} pts, ${f1(t.reb / t.gp)} reb, ${f1(t.ast / t.gp)} ast a game over ${t.gp} game${t.gp > 1 ? "s" : ""}`;
	const pos = all ? [...tot.values()].filter((t) => t.tid === W && t.gp >= Math.ceil(gs.length / 2)).sort((p, q) => val(q) - val(p))[0] : null;
	// the turning point
	let sw = 0, sl = 0, k = -1, worst = 0, at = "", tie = 0; const after = [];
	gs.forEach((g, i) => { const before = sw - sl; if (g.w === W) sw++; else sl++; after.push([sw, sl]); if (before <= 0 && sw - sl > 0) { k = i; tie = before === 0 ? sw - 1 : 0; } if (sl - sw > worst) { worst = sl - sw; at = `${sw}-${sl}`; } });
	const nm = (tid) => team(tid).name, sc = (g) => (g.w === g.h ? `${g.hs}-${g.as}` : `${g.as}-${g.hs}`);
	let turning = "";
	if (worst >= 2) turning = `The ${nm(W)} came back from ${at} down in the series.`;
	if (k > 0) turning += `${turning ? " " : ""}Game ${k + 1}: with the series tied ${tie}-${tie}, the ${nm(W)} won ${sc(gs[k])} and never gave the lead back.`;
	else if (gs.length) { const g = gs.filter((y) => y.w === W).sort((p, q) => Math.abs(p.hs - p.as) - Math.abs(q.hs - q.as))[0]; if (g) turning += `${turning ? " " : ""}The ${nm(W)} led from Game 1; the ${nm(L)} came closest in Game ${gs.indexOf(g) + 1}, losing ${sc(g)}.`; }
	if (all) {
		let big = null;
		for (const [i, g] of gs.entries()) { if (g.w !== W) continue; const me = g.w === g.h ? g.box.q[0] : g.box.q[1], th = g.w === g.h ? g.box.q[1] : g.box.q[0]; let cm = 0, ct = 0; for (let q = 0; q < Math.min(3, me.length); q++) { cm += me[q]; ct += th[q]; if (ct - cm > (big ? big.d : 9)) big = { g: i + 1, d: ct - cm, q: q + 1 }; } }
		if (big) turning += ` In Game ${big.g} they were ${big.d} points down after ${["one quarter", "two quarters", "three quarters"][big.q - 1]} and still won.`;
	}
	const top = (rows, tid) => `${ab(tid)}: ${rows.filter((r) => r[1] > 0).sort((p, q) => q[2] - p[2]).slice(0, 3).map((r) => `${r[0]} ${r[2]}`).join(", ")}`;
	const plan = (g) => (g.pl ? `you ${planText(g.pl[0], 1).replace("played their", "played your")}; they ${planText(g.pl[1], 1)}` : "");
	const o = ST.odds[`${G.season}:${x.r}:${x.a}:${x.b}:0-0`], oo = o && o.st === "done" ? o : null;
	const tops = (tid) => [...tot.values()].filter((t) => t.tid === tid).sort((p, q) => q.pts - p.pts).slice(0, 3).map((t) => `${t.n} (${ab(tid)}): ${line(t)}`);
	return {
		facts: { season: seasonName(G.season), round: ROUND[x.r] || "Playoffs", best: 2 * (x.n || 4) - 1, winner: stFull(W), loser: stFull(L), score: `${Math.max(x.wa, x.wb)}-${Math.min(x.wa, x.wb)}`, yours: W === G.userTid ? "won" : "lost", boxes: !!all,
			games: gs.map((g, i) => ({ g: i + 1, home: stFull(g.h), score: `${ab(g.h)} ${g.hs}, ${ab(g.a)} ${g.as}`, ot: g.box ? g.box.q[0].length > 4 : false, top: g.box ? [top(g.box.b[0], g.h), top(g.box.b[1], g.a)] : [], plan: plan(g) })),
			totals: all ? [...tops(W), ...tops(L)] : [], pos: pos ? { n: pos.n, t: ab(W), line: line(pos) } : null, turning, odds: oo ? `the game gave ${stOddsWords(x, oo).odds}, most likely ${stOddsWords(x, oo).pick}` : "" },
		gs, pos, posLine: pos ? `${pos.n} (${ab(W)}), ${line(pos)}` : "", turning, all };
}
const stStoryKey = (x) => `seriesstory:${G.season}:${x.r}:${x.a}:${x.b}`;
AIF.seriesstory = (key) => { const [, s, r, a, b] = key.split(":"), x = stMine().find((y) => y.r === +r && y.a === +a && y.b === +b); if (!x || +s !== G.season) return null; return stFit("seriesstory", stStoryFacts(x).facts, [(f) => f.games.forEach((g) => { g.plan = ""; }), (f) => { f.totals = []; }]); };
function stStoryFactsHtml(posLine, turning) { return `<div class="st-facts">${posLine ? `<span><b>Player of the series</b> (the game's pick): ${esc(posLine)}</span>` : '<span class="note">No player of the series: the box scores of these games are not on this device.</span>'}${turning ? `<span><b>Turning point</b> (the game's): ${esc(turning)}</span>` : ""}</div>`; }
ST_INFO.seriesstory = (key) => { const [, , r, a, b] = key.split(":"), x = stMine().find((y) => y.r === +r && y.a === +a && y.b === +b); if (!x) return {}; const W = x.wa > x.wb ? x.a : x.b, L = W === x.a ? x.b : x.a, F = stStoryFacts(x); return { about: `${team(W).ab} beat ${team(L).ab} ${Math.max(x.wa, x.wb)}–${Math.min(x.wa, x.wb)} · ${ROUND[x.r] || "Playoffs"}`, data: { pos: F.posLine, turning: F.turning } }; };
ST_SHOW.seriesstory = (piece) => (piece.data ? stStoryFactsHtml(piece.data.pos, piece.data.turning) : "") + aiText(piece.text, true);
SHEETS.ststory = (sh) => {
	const x = stMine().find((y) => y.r === sh.r && y.a === sh.a && y.b === sh.b); if (!x) return '<h2 class="d">Series story</h2><p class="note">This series is no longer in this season\'s playoffs.</p>';
	if (!bxNeed()) return '<h2 class="d">Series story</h2><p class="note">Loading the box scores…</p>';
	const F = stStoryFacts(x), W = x.wa > x.wb ? x.a : x.b, L = W === x.a ? x.b : x.a, key = stStoryKey(x);
	return `<h2 class="d">${esc(team(W).ab)} beat ${esc(team(L).ab)} ${Math.max(x.wa, x.wb)}–${Math.min(x.wa, x.wb)} <small>${esc(ROUND[x.r] || "Playoffs")}</small></h2>
	<div class="list">${F.gs.map((g, i) => `<div data-a="gbox" data-d="${g.dk}" data-i="${g.gi}" style="cursor:pointer"><span>Game ${i + 1} <span class="sub" style="display:inline">at ${esc(team(g.h).ab)}</span></span><b>${esc(team(g.a).ab)} ${g.as}, ${esc(team(g.h).ab)} ${g.hs} ›</b></div>`).join("")}</div>
	${stStoryFactsHtml(F.posLine, F.turning)}${F.all ? "" : '<p class="note">Some box scores of this series are not on this device, so the story uses the scores only.</p>'}
	${aiBox(key, { btn: "Write the story of the series", about: "Sends every game's score, the top scorers, your game plans, the player of the series and the turning point to Claude, which writes the story. Keep it to save it in your scrapbook.", wait: "Writing the series story…", by: "Written by Claude from the series' scores and box scores. The player of the series and the turning point are the game's.", head: true })}`;
};
ACTS.ststory = (d) => { UI.sheet = { k: "ststory", r: +d.r, a: +d.ta, b: +d.tb, id: `sy${d.r}-${d.ta}-${d.tb}` }; };

// League > Playoffs: previews of the live series (yours first) and the stories of your finished ones.
addSlot("league-bottom", (tab) => {
	if (tab !== "playoffs" || !G.po) return "";
	const live = G.phase === "playoffs" ? G.po.series.filter((x) => x.wa < (x.n || 4) && x.wb < (x.n || 4)).sort((p, q) => (q.a === G.userTid || q.b === G.userTid) - (p.a === G.userTid || p.b === G.userTid)) : [], mine = stMine().slice().reverse();
	const row = (x) => `<button class="st-row${x.a === G.userTid || x.b === G.userTid ? " me" : ""}" data-a="stser" data-ta="${x.a}" data-tb="${x.b}"><span><b>${esc(team(x.a).ab)} ${x.wa}–${x.wb} ${esc(team(x.b).ab)}</b><span class="sub">${ST.odds[stOddsKey(x)] && ST.odds[stOddsKey(x)].st === "done" ? "The game's odds: " + esc(stOddsWords(x, ST.odds[stOddsKey(x)]).odds) : "Preview with the game's odds"}</span></span><span class="mute">›</span></button>`;
	const srow = (x) => { const W = x.wa > x.wb ? x.a : x.b, L = W === x.a ? x.b : x.a; return `<button class="st-row" data-a="ststory" data-r="${x.r}" data-ta="${x.a}" data-tb="${x.b}"><span><b>${esc(team(W).ab)} beat ${esc(team(L).ab)} ${Math.max(x.wa, x.wb)}–${Math.min(x.wa, x.wb)}</b><span class="sub">${esc(ROUND[x.r] || "Playoffs")} · ${AI[stStoryKey(x)] && AI[stStoryKey(x)].st === "done" ? "Story written" : "Read the story of the series"}</span></span><span class="mute">›</span></button>`; };
	return (live.length ? `<section><h2 class="d">Series previews</h2><p class="note">Tap a series for the game's odds (it plays the series out 400 times) and a preview written around them.</p><div class="list">${live.map(row).join("")}</div></section>` : "") +
		(mine.length ? `<section><h2 class="d">Your series stories</h2><div class="list">${mine.map(srow).join("")}</div></section>` : "");
});
// Home: your live series (preview), and the story of the one that just ended.
addHomeCard("series", 35, () => {
	if (!G.po || !["playoffs", "draft"].includes(G.phase)) return null;
	const x = G.phase === "playoffs" ? G.po.series.find((y) => (y.a === G.userTid || y.b === G.userTid) && y.wa < (y.n || 4) && y.wb < (y.n || 4)) : null;
	if (x) {
		const o = ST.odds[stOddsKey(x)], score = `${esc(team(x.a).region)} ${x.wa}, ${esc(team(x.b).region)} ${x.wb}`;
		// Until the new series' first game, the one you just won keeps its story here too: when yours was the last series
		// of its round to end, the next round starts that same day and this card would otherwise skip straight past it.
		const d = x.wa + x.wb === 0 ? stMine().slice(-1)[0] : null, just = d && d.r === G.po.round - 1 ? d : null;
		return { title: "Your series", small: esc(ROUND[G.po.round]), line: score,
			body: `<p class="note">${score}.${o && o.st === "done" ? " The game's odds: " + esc(stOddsWords(x, o).odds) + "." : ""}</p><button class="btn alt" data-a="stser" data-ta="${x.a}" data-tb="${x.b}">Series preview with the game's odds</button>${just ? `<button class="btn alt" data-a="ststory" data-r="${just.r}" data-ta="${just.a}" data-tb="${just.b}">Read the story of the series you just won</button>` : ""}` };
	}
	const d = stMine().slice(-1)[0]; if (!d) return null;
	const W = d.wa > d.wb ? d.a : d.b, L = W === d.a ? d.b : d.a, said = `The ${esc(team(W).name)} beat the ${esc(team(L).name)} ${Math.max(d.wa, d.wb)}–${Math.min(d.wa, d.wb)} in the ${esc((ROUND[d.r] || "playoffs").toLowerCase())}`;
	return { title: "Your series is over", line: said, body: `<p class="note">${said}.</p><button class="btn alt" data-a="ststory" data-r="${d.r}" data-ta="${d.a}" data-tb="${d.b}">Read the story of the series</button>` };
});

/* ---------- draft-night column and the look-back (C7) ----------
   When the draft starts the scouts' rank of every prospect is kept (KEEP "draftrank"), because prospects() shrinks as
   players are picked; each pick's player id is added as it is made. Once the first round is done, Moves > Draft shows
   the game's grade for every first-round pick: A- for the best player left on the board by the scouts' rank (A when he
   had fallen three or more places past his rank), B+ for one of the best three left, B for the best six, C+ ten, C
   sixteen, D beyond. The steal is the player who went furthest past his rank (3+), the reach the one taken furthest
   ahead of it (5+), the winners and losers the teams with the best and worst average grade. Claude writes a note per
   pick around those (one JSON reply, which the game checks: known pick numbers only, one note each, 140 characters).
   The column is kept (KEEP "draftdesk") so that, five seasons later, the season's page in History can look back at the
   draft: what each top pick became, the game's redo of the top of the draft by career value, and the old grades.
   Fantasy drafts have no class ranks and get no column. */
const ST_LOOKBACK = { years: 5 };
let STDR = null;   // { id, s, rank: { pid: rank }, ids: { pick: pid }, dirty }
on("draftStart", (d) => {
	if (!d || d.fantasy) { STDR = null; return; }
	const P = poolInfo(), rank = {}; for (const [id, r] of P.rank) rank[id] = r;
	STDR = { id: G.id, s: G.season, rank, ids: {}, dirty: false }; stPut("draftrank", G.season, { v: 1, s: G.season, rank, ids: {}, made: Date.now() });
});
on("draftPick", (p, tid, n) => { if (STDR && STDR.id === G.id && STDR.s === G.season && G.draft && !G.draft.fantasy) { STDR.ids[n] = p.id; STDR.dirty = true; } });
const stDrSave = () => { if (STDR && STDR.dirty && G && STDR.id === G.id) { STDR.dirty = false; stPut("draftrank", STDR.s, { v: 1, s: STDR.s, rank: STDR.rank, ids: STDR.ids, made: Date.now() }); } };
on("save", stDrSave);
on("draftEnd", () => stDrSave());
function stDrLoad(g) {
	if (!g || !g.draft || g.draft.fantasy || !["draft", "resign", "fa"].includes(g.phase)) return;
	const id = g.id, s = g.season; KEEP.get("draftrank", s, id).then((x) => { if (!x || !G || G.id !== id || STDR) return; STDR = { id, s, rank: x.rank || {}, ids: x.ids || {}, dirty: false }; stRender(); });
}
on("load", (g) => { STDR = null; stDrLoad(g); });
// The keep store opened late (see KEEP in app.js): what was read as missing is read again.
on("keepOpen", () => { if (!G) return; stForget(null); if (!STDR) stDrLoad(G); stRender(); });
const ST_GP = { A: 4, "A-": 3.7, "B+": 3.3, B: 3, "C+": 2.3, C: 2, D: 1 };
const stGrade = (n, rk, av) => (av == null ? "" : av === 1 ? (n - rk >= 3 ? "A" : "A-") : av <= 3 ? "B+" : av <= 6 ? "B" : av <= 10 ? "C+" : av <= 16 ? "C" : "D");
const stRankLabel = (rk, n1) => (rk <= 3 ? "projected top 3" : rk <= 10 ? "projected top 10" : rk <= n1 ? "projected first round" : rk <= 2 * n1 ? "projected second round" : "projected to go undrafted");
// The game's grades for this season's first round: { picks, steal, reach, winners, losers, ranks }, or null.
function stDesk() {
	const d = G.draft; if (!d || d.fantasy || !d.log || d.log.length < d.n) return null;
	const R = STDR && STDR.id === G.id && STDR.s === G.season ? STDR : null, log = d.log.slice().reverse(), picked = new Set(), out = [];
	const idOf = (e) => { const id = R && R.ids[e.n]; if (id != null) return id; const p = G.players.find((q) => q.n === e.name && q.tid === e.tid && q.dy === G.season) || G.players.find((q) => q.n === e.name && q.dy === G.season); return p ? p.id : null; };
	for (const e of log) {
		const id = idOf(e), p = id != null ? byId(id) : null, rk = R && id != null ? R.rank[id] : null;
		if (e.n <= d.n) {
			const av = rk ? 1 + Object.entries(R.rank).filter(([pid, r]) => r < rk && !picked.has(+pid)).length : null;
			const top8 = roster(e.tid).filter((q) => q.id !== id).sort((a, b) => b.ovr - a.ovr).slice(0, 8), cnt = { guards: 0, forwards: 0, centers: 0 };
			for (const q of top8) { if (/G/.test(q.pos)) cnt.guards++; if (/F/.test(q.pos)) cnt.forwards++; if (/C/.test(q.pos)) cnt.centers++; }
			const need = Object.entries(cnt).sort((a, b) => a[1] - b[1])[0];
			out.push({ n: e.n, tid: e.tid, t: stFull(e.tid), ab: team(e.tid).ab, id, name: e.name, pos: p ? p.pos : "", age: p ? age(p) + (off() ? 1 : 0) : 0, ovr: e.ovr, pot: e.pot, rk: rk || 0, av, proj: rk ? stRankLabel(rk, d.n) : "", grade: stGrade(e.n, rk, av), need: need[1] <= 1 ? `is thin at ${need[0]} (${need[1]} in its top eight)` : "", real: p && p.slot && p.slot < 61 && !p.gen ? `#${p.slot}` : "", mine: e.tid === G.userTid });
		}
		if (id != null) picked.add(id);
	}
	if (!out.length) return null;
	const withRk = out.filter((x) => x.rk), steal = withRk.filter((x) => x.n - x.rk >= 3).sort((a, b) => (b.n - b.rk) - (a.n - a.rk))[0] || null, reach = withRk.filter((x) => x.rk - x.n >= 5).sort((a, b) => (b.rk - b.n) - (a.rk - a.n))[0] || null;
	const avg = new Map(); for (const x of out) if (x.grade) { const a = avg.get(x.tid) || [0, 0]; a[0] += ST_GP[x.grade]; a[1]++; avg.set(x.tid, a); }
	const teams = [...avg.entries()].map(([tid, [t, k]]) => ({ tid, v: t / k })).sort((a, b) => b.v - a.v);
	const winners = teams.filter((x) => x.v >= 3.3).slice(0, 2).map((x) => x.tid), losers = teams.slice().reverse().filter((x) => x.v <= 2.3 && !winners.includes(x.tid)).slice(0, 2).map((x) => x.tid);
	const lot = (d.lot || []).filter((x) => x[2] < 3 && x[1] > x[2]).map((x) => `the ${team(x[0]).name} jumped from ${ORD(x[1] + 1)} to ${ORD(x[2] + 1)}`).join("; ");
	return { s: G.season, n: d.n, picks: out, steal, reach, winners, losers, ranks: !!R, lottery: lot };
}
AIF.draftdesk = (key) => {
	const D = stDesk(); if (!D || +key.split(":")[1] !== G.season) return null; ST.desk = D;
	const one = (x) => (x ? { n: x.n, name: x.name, t: x.t, rk: x.rk } : null);
	return stFit("draftdesk", { year: String(D.s), n: D.n, ranks: D.ranks, lottery: D.lottery, picks: D.picks.map((x) => ({ n: x.n, t: x.t, name: x.name, pos: x.pos, age: x.age, ovr: x.ovr, pot: x.pot, rk: x.rk, proj: x.proj, grade: x.grade, need: x.need, real: x.real, mine: x.mine })), steal: one(D.steal), reach: one(D.reach), winners: D.winners.map(stFull), losers: D.losers.map(stFull) },
		[(f) => f.picks.forEach((x) => { x.need = ""; })]);
};
const stClip = (t, n) => { t = String(t == null ? "" : t).replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const c = t.slice(0, n - 1), sp = c.lastIndexOf(" "); return (sp > n * .6 ? c.slice(0, sp) : c).replace(/[,;:\s]+$/, "") + "…"; };
// The reply checked with the game's rules: notes only for pick numbers in this first round, one each, 140 characters.
function stDeskCheck(data, D) {
	if (!data || typeof data !== "object" || !D) return null;
	const ok = new Set(D.picks.map((x) => x.n)), notes = {};
	for (const x of Array.isArray(data.picks) ? data.picks : []) { const n = Number(x && x.n); if (Number.isInteger(n) && ok.has(n) && notes[n] == null && typeof x.note === "string" && x.note.trim()) notes[n] = stClip(x.note, 140); }
	return { title: stClip(data.title, 100), lede: stClip(data.lede, 600), notes, steal: stClip(data.steal, 300), reach: stClip(data.reach, 300), winners: stClip(data.winners, 300) };
}
const stChip = (g) => (g ? `<span class="st-grade ${g[0] === "A" ? "g-a" : g === "D" ? "g-d" : ""}" title="The game's grade">${esc(g)}</span>` : "");
function stDeskHtml(D, C) {
	const L = stLinker("draftdesk:" + D.s), pick = (x) => `<div class="st-pick${x.mine ? " me" : ""}"><div><span><span class="mute">#${x.n}</span> ${esc(x.ab)} · ${x.id != null && byId(x.id) ? `<button class="linkbtn" data-a="player" data-id="${x.id}">${esc(x.name)}</button>` : `<b>${esc(x.name)}</b>`} <span class="sub" style="display:inline">${x.ovr}/${x.pot}${x.rk ? ` · scouts' #${x.rk}` : ""}</span></span>${stChip(x.grade)}</div>${C && C.notes[x.n] ? `<p>${L(C.notes[x.n])}</p>` : ""}</div>`;
	const who = (x) => (x ? `#${x.n} ${esc(x.name)} to the ${esc(team(x.tid).name)} (scouts' #${x.rk})` : "");
	const first = D.picks.slice(0, 10).map(pick).join(""), rest = D.picks.slice(10).map(pick).join("");
	return `${C && C.title ? `<b>${L(C.title)}</b>` : ""}${C && C.lede ? `<p>${L(C.lede)}</p>` : ""}<p class="note">${D.ranks ? "Grades are the game's: where each player went against his scouts' rank among the players still on the board." : "The scouts' ranks from before this draft were not kept, so there are no grades."}</p>
	<div class="st-facts">${D.steal ? `<span><b>Steal of the night</b>: ${who(D.steal)}</span>${C && C.steal ? `<span>${L(C.steal)}</span>` : ""}` : '<span class="note">No clear steal.</span>'}${D.reach ? `<span><b>Biggest reach</b>: ${who(D.reach)}</span>${C && C.reach ? `<span>${L(C.reach)}</span>` : ""}` : '<span class="note">No big reach.</span>'}${D.winners.length || D.losers.length ? `<span><b>Winners</b>: ${D.winners.map((t) => esc(team(t).name)).join(", ") || "none"} · <b>Losers</b>: ${D.losers.map((t) => esc(team(t).name)).join(", ") || "none"}</span>${C && C.winners ? `<span>${L(C.winners)}</span>` : ""}` : ""}</div>
	<div class="st-picks">${first}</div>${rest ? `<details class="st-fold"><summary>Picks 11–${D.picks[D.picks.length - 1].n}</summary>${rest}</details>` : ""}`;
}
function stDeskKeep(key, r) {
	const S = +key.split(":")[1], D = ST.desk && ST.desk.s === S ? ST.desk : stDesk(), C = stDeskCheck(r && r.data, D); if (!D || !C) return;
	const kept = stKept("draftdesk", S); if (kept && kept.made && kept.key === key) return;
	stPut("draftdesk", S, { v: 1, s: S, key, desk: D, col: C, made: Date.now() });
}
ST_DONE.draftdesk = stDeskKeep;
ST_INFO.draftdesk = (key, r) => { const D = ST.desk || stDesk(), C = stDeskCheck(r.data, D); return { title: (C && C.title) || `The ${key.split(":")[1]} draft`, about: `First round, ${D ? D.picks.length : 0} picks`, data: { desk: D, col: C } }; };
ST_SHOW.draftdesk = (piece) => (piece.data && piece.data.desk ? stDeskHtml(piece.data.desk, piece.data.col) : "");
function stDeskSection() {
	if (!G.draft || G.draft.fantasy) return "";
	const D = stDesk(); if (!D) return "";
	const key = `draftdesk:${G.season}`, r = AI[key];
	return `<section><h2 class="d">Draft-night column <small>${G.season}</small></h2>${r && r.st === "done" ? "" : stDeskHtml(D, null)}${aiBox(key, { btn: "Read the draft-night column", about: "Sends the first round, the scouts' ranks and the game's grades to Claude, which writes a note on every pick. The grades stay the game's.", wait: "Writing the column. It takes about half a minute…", by: "Notes by Claude; the grades, the steal, the reach and the winners are the game's.", show: (rr) => { const C = stDeskCheck(rr.data, D); return C ? stDeskHtml(D, C) : '<p class="note">The column came back in a shape the game could not read.</p>'; } })}</section>`;
}
// During the draft the column goes under the board (the clock stays on top); afterwards, at the top of Scouting.
addSlot("draft-top", (live) => (!live ? stDeskSection() : G.draft && !G.draft.fantasy && stDesk() ? '<p class="note">The first round is done: the game\'s grades and the draft-night column are at the bottom of this page.</p>' : ""));
addSlot("draft-bottom", (live) => (live ? stDeskSection() : ""));

// The look-back, on a season's page in History once five more seasons have been played.
function stLookFacts(S) {
	const dr = (G.drafts || []).find((x) => x.s === S); if (!dr) return null;
	const kept = stKept("draftdesk", S); if (kept === undefined) return null;
	const last = G.history[0] ? G.history[0].s : G.season - 1, after = last - S, CL = stList("career");
	if (CL === undefined) return null;   // (read first: retirees' careers are kept there)
	const now = (n, ab, name) => {
		const p = G.players.find((q) => q.n === name && q.dy === S) || null, h = !p && (G.hof || []).find((x) => x.n === name);
		if (p) { const aw = {}; for (const a of p.aws || []) aw[a[1]] = (aw[a[1]] || 0) + 1; const big = ["MVP", "Finals MVP", "All-League", "All-League 2nd team", "All-League 3rd team", "Defensive Player of the Year", "Rookie of the Year", "All-Defensive"].filter((k) => aw[k]).map((k) => (aw[k] > 1 ? `${aw[k]}× ` : "") + k);
			return { p, v: p.c[1] + .7 * p.c[2] + 1.1 * p.c[3] + 300 * (aw.MVP || 0) + 150 * ((aw["All-League"] || 0) + (aw["All-League 2nd team"] || 0) + (aw["All-League 3rd team"] || 0)), now: `${p.tid >= 0 ? "now with " + team(p.tid).ab : "a free agent"}, overall ${p.ovr}; career ${p.c[0]} games, ${p.c[1]} points, ${p.c[2]} rebounds, ${p.c[3]} assists${big.length ? "; " + big.join(", ") : ""}` }; }
		if (h) return { v: h.pts + 300 * (h.mvp || 0), now: `retired in ${h.y} after ${h.gp} games and ${h.pts} points${h.mvp ? `, ${h.mvp}× MVP` : ""}; Hall of Fame` };
		// a notable retiree whose career the game kept when he left (C12)
		const r = CL ? [...CL.values()].find((x) => x.n === name && x.dy === S) : null;
		if (r) { const aw = {}; for (const a of r.aws || []) aw[a[1]] = (aw[a[1]] || 0) + 1; const al = (aw["All-League"] || 0) + (aw["All-League 2nd team"] || 0) + (aw["All-League 3rd team"] || 0);
			return { v: r.c[1] + .7 * r.c[2] + 1.1 * r.c[3] + 300 * (aw.MVP || 0) + 150 * al, now: `retired after the ${seasonName(r.y)} season; career ${r.c[0]} games, ${r.c[1]} points, ${r.c[2]} rebounds, ${r.c[3]} assists${aw.MVP ? `, ${aw.MVP}× MVP` : ""}${al ? `, ${al}× All-League` : ""}` }; }
		return { v: 0, now: "out of the league; the game kept no record of his career" };
	};
	const D = kept && kept.desk, C = kept && kept.col, rows = dr.p.map(([n, ab, name]) => { const x = now(n, ab, name), g = D && D.picks.find((y) => y.n === n); return { n, t: ab, name, now: x.now, v: x.v, id: x.p ? x.p.id : null, grade: g ? g.grade : "", note: g && C ? C.notes[n] || "" : "", mine: !!(G.teams.find((t) => t.ab === ab) && G.teams.find((t) => t.ab === ab).tid === G.userTid) }; });
	const redo = rows.slice().sort((a, b) => b.v - a.v).slice(0, 5);
	return { rows, redo, facts: { year: String(S), after, picks: rows.map(({ n, t, name, now: nw, grade, note, mine }) => ({ n, t, name, now: nw, grade, note, mine })), redo: redo.map((r) => ({ name: r.name, n: r.n, t: r.t })) } };
}
AIF.draftlookback = (key) => { const L = stLookFacts(+key.split(":")[1]); return L ? stFit("draftlookback", L.facts, [(f) => f.picks.forEach((x) => { x.note = ""; })]) : null; };
addSlot("history-season", (S) => {
	const last = G.history[0] ? G.history[0].s : G.season - 1;
	if (last - S < ST_LOOKBACK.years || !(G.drafts || []).some((x) => x.s === S)) return "";
	const L = stLookFacts(S); if (!L) return '<section><h2 class="d">The draft, looked back on</h2><p class="note">Opening…</p></section>';
	const key = `draftlookback:${S}`;
	return `<section><h2 class="d">The ${S} draft, looked back on</h2><p class="note">The game's redo of the top of the draft, by what each player has done since:</p><div class="list">${L.redo.map((r, i) => `<div><span>${i + 1}. ${r.id != null ? `<button class="linkbtn" data-a="player" data-id="${r.id}">${esc(r.name)}</button>` : `<b>${esc(r.name)}</b>`} <span class="sub" style="display:inline">went #${r.n} to ${esc(r.t)}${r.grade ? ", graded " + esc(r.grade) : ""}</span></span></div>`).join("")}</div>${aiBox(key, { btn: "Look back at this draft", about: "Sends the top picks, what each became in this league and the game's redo to Claude, which writes the look-back.", wait: "Writing the look-back…", by: "Written by Claude; the redo is the game's.", head: true })}</section>`;
});

/* ---------- the award race column (C9) ----------
   League > Awards gains the Sixth Man and Most Improved ladders, and from week 3 a column every two weeks (key
   awardrace:<season>:<two-week period>). The ladders (stLadders) copy endSeason's award formulas exactly: eligibility
   (60% of team games; rookies 40%; sixth men 50% and outside their team's top five in minutes a game; most improved
   27 or younger with 30+ games last season and not the MVP leader), the same scores and the same stable sort, so the
   column's leader is the player who would win today. The test checks every leader against the real winners at the end
   of two seasons. endSeason keeps its own copy (builder 1's code): if its formulas change, change these with them.
   Each column's top three per award is kept (KEEP "awardrace") so the next column can say who moved, and the yearbook
   can say how the race looked late in the season. */
const ST_AWARDS = ["MVP", "Defensive Player of the Year", "Rookie of the Year", "Sixth Man", "Most Improved"];
function stLadders(n) {
	n = n || 5;
	const S = G.season, el = (f) => G.players.filter((p) => p.tid >= 0 && p.s[0] > 0 && p.s[0] >= f * (team(p.tid).w + team(p.tid).l));
	const val = (p) => (p.s[2] + .7 * p.s[3] + 1.1 * p.s[4] + 1.5 * (p.s[5] + p.s[6])) / p.s[0], mv = (p) => val(p) * (.6 + pct(team(p.tid))) * (p.ovr / 90);
	const top = (ps, f) => ps.slice().sort((a, b) => f(b) - f(a)), rank = top(el(.6), mv), mvp = rank[0];
	const dS = (p) => (p.s[5] + 1.3 * p.s[6]) / p.s[0] * (p.r[4] / 70) * (.8 + .4 * pct(team(p.tid)));
	const bench = new Set(G.teams.flatMap((t) => roster(t.tid).sort((a, b) => b.s[1] / (b.s[0] || 1) - a.s[1] / (a.s[0] || 1)).slice(5).map((p) => p.id)));
	const lastRow = (p) => (p.h && p.h.length ? p.h[p.h.length - 1] : null), mip = (p) => { const x = lastRow(p); return p.s[2] / p.s[0] - x[5] / x[3] + (p.ovr - x[2]) * .5; };
	return { MVP: rank.slice(0, n), "Defensive Player of the Year": top(el(.6), dS).slice(0, n), "Rookie of the Year": top(el(.4).filter((p) => p.dy === S - 1), val).slice(0, n),
		"Sixth Man": top(el(.5).filter((p) => bench.has(p.id)), val).slice(0, n), "Most Improved": top(el(.6).filter((p) => { const x = lastRow(p); return age(p) <= 27 && x && x[3] >= 30 && p !== mvp; }), mip).slice(0, n) };
}
const stPg = (p, k) => f1(p.s[k] / (p.s[0] || 1));
function stLine(a, p) {
	const base = `${stPg(p, 2)} pts, ${stPg(p, 3)} reb, ${stPg(p, 4)} ast`, x = p.h && p.h.length ? p.h[p.h.length - 1] : null;
	if (a === "Defensive Player of the Year") return `${stPg(p, 5)} stl, ${stPg(p, 6)} blk, defense rating ${p.r[4]}`;
	if (a === "Sixth Man") return `${base} off the bench, ${f1(p.s[1] / (p.s[0] || 1))} minutes`;
	if (a === "Most Improved" && x) return `${base}; last season ${f1(x[5] / x[3])} pts, overall ${x[2]} then and ${p.ovr} now`;
	return base;
}
const stRacePeriod = () => Math.floor(G.day / 14);
function stRaceFacts(S, period) {
	const L = stLadders(5), race = stKept("awardrace", S) || { cols: [] }, prev = (race.cols || []).filter((c) => c.period < period).pop();
	const cols = (race.cols || []).filter((c) => c.period !== period); cols.push({ period, day: G.day, top: Object.fromEntries(ST_AWARDS.map((a) => [a, L[a].slice(0, 3).map((p) => p.n)])) });
	stPut("awardrace", S, { v: 1, s: S, cols: cols.slice(-6) });
	return { season: seasonName(S), when: `week ${Math.floor(G.day / 7) + 1} of the regular season`, awards: ST_AWARDS.map((a) => ({ a, rows: L[a].map((p) => ({ n: p.n, t: stFull(p.tid), me: p.tid === G.userTid, rec: `${team(p.tid).w}-${team(p.tid).l}`, line: stLine(a, p) })) })),
		prev: prev ? { when: `week ${Math.floor(prev.day / 7) + 1}`, top: Object.entries(prev.top).map(([a, top]) => ({ a, top })) } : null };
}
AIF.awardrace = (key) => { const [, s, per] = key.split(":"); if (+s !== G.season || G.phase !== "regular" || +per !== stRacePeriod() || G.day < 14) return null; return stFit("awardrace", stRaceFacts(+s, +per)); };
ST_INFO.awardrace = (key) => ({ about: `Week ${+key.split(":")[2] * 2 + 1}` });
ST_SHOW.awardrace = (piece) => stFolded(piece.text, stLinker(piece.key));
const stRaceList = (a, ps) => `<section><h2 class="d">${a === "Sixth Man" ? "Sixth Man race" : "Most Improved race"}</h2><div class="list">${ps.map((p, i) => `<div data-a="player" data-id="${p.id}" style="cursor:pointer"><span>${i + 1}. <b>${esc(p.n)}</b> <span class="sub">${esc(team(p.tid).ab)} · ${esc(stLine(a, p))}</span></span><span class="ovr">${p.ovr}</span></div>`).join("") || `<div class="mute">${a === "Most Improved" && G.season === G.start ? "Nobody yet: Most Improved compares players with their last season in this league, so it starts in your second season." : "Too early to say."}</div>`}</div></section>`;
addSlot("awards-bottom", () => {
	if (off() || G.phase !== "regular") return "";
	const L = stLadders(5), S = G.season, per = stRacePeriod(), key = `awardrace:${S}:${per}`; stKept("awardrace", S);
	const col = G.day < 14 ? '<p class="note">The race column starts in week 3, once the races have had time to settle. A new one comes every two weeks.</p>'
		: aiBox(key, { btn: "Read the race column", about: "Sends the game's five award ladders (and the last column's, to say who moved) to Claude, which writes a column on the races. The order is the game's own award scoring.", wait: "Writing the column…", by: "Written by Claude around the game's own award ladders.", head: true, show: (r) => stFolded(r.text, stLinker(key)) });
	return stRaceList("Sixth Man", L["Sixth Man"]) + stRaceList("Most Improved", L["Most Improved"]) + `<section><h2 class="d">The race column <small>week ${Math.floor(G.day / 7) + 1}</small></h2><p class="note">The ladders on this page are the game's own award scoring, the same it uses to hand out the awards when the regular season ends.</p>${col}</section>`;
});

/* ---------- career stories and Hall of Fame plaques (C12) ----------
   Any player with three or more seasons (in this league, plus his real seasons before it) can have his career told on
   his page, in the third person. When a notable player retires, the game keeps a small record of his career before
   endSeason removes him (KEEP "career", key "<season>:<id>"): notable is the game's own test, the Hall of Fame's
   (17,000 points, an MVP or 4 All-League teams) or the retirement news line's (more than 12,000 points or an MVP).
   Home lists that offseason's retirees; League > History lists the Hall of Fame with a short plaque for each, kept on
   its own once written (KEEP "plaque"). Facts are his league rows and the real stats from hist.json: no real awards,
   titles or anything off the court. Players the game made up have no real seasons. */
const ST_HOF_PTS = 17000, ST_NEWS_PTS = 12000, ST_CAREER_MAX = 15;
const stAllLeague = (aws) => (aws || []).filter((x) => x[1] === "All-League").length;
const stNotable = (p) => p.c[1] > ST_NEWS_PTS || p.c[1] >= ST_HOF_PTS || (p.aw || 0) > 0 || stAllLeague(p.aws) >= 4;
const stSlug = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
// A career as the game knows it: from a player still in the league, or kept when he retired (y = that season).
function stCareerRec(p, y) {
	let real = []; try { real = realRows(p).map((x) => x.slice(0, 8)); } catch (e) { real = []; }
	return { v: 1, id: p.id, n: p.n, pos: p.pos, born: p.born, gen: !!p.gen, age: age(p) + (y == null && off() ? 1 : 0), y: y == null ? null : y, dy: p.dy || 0, slot: p.slot && p.slot < 61 && !p.gen ? p.slot : 0, mine: !!p.mine, aw: p.aw || 0, aws: (p.aws || []).map((x) => [x[0], x[1]]), c: (p.c || [0, 0, 0, 0]).slice(0, 4), h: (p.h || []).map((x) => x.slice(0, 14)), hp: (p.hp || []).map((x) => x.slice(0, 13)), tid: p.tid, ab: p.tid >= 0 ? team(p.tid).ab : "", hof: false, real, now: y == null ? stCareerNow(p) : null };
}
// The season being played, for a player still in the league: it is in neither his league rows (p.h) nor his career
// totals (p.c) until the season ends. Null in the offseason, or before his first game.
function stCareerNow(p) {
	if (off() || !p.s || !(p.s[0] > 0)) return null;
	return { s: G.season, ab: p.tid >= 0 ? team(p.tid).ab : "", gp: p.s[0], pts: p.s[2], reb: p.s[3], ast: p.s[4], po: G.phase === "playoffs" && p.ps && p.ps[0] > 0 ? [p.ps[0], p.ps[2], p.ps[3], p.ps[4]] : null };
}
// Real seasons for a kept record whose real rows could not be read when he retired (hist.json was still loading).
const stRealOf = (r) => { if (r.real && r.real.length) return r.real; try { return realRows({ n: r.n, born: r.born, gen: r.gen, h: r.h }).map((x) => x.slice(0, 8)); } catch (e) { return []; } };
const stSeasons = (r) => (r.h || []).length + stRealOf(r).length;
on("seasonEnd", (S, champ, gone) => {
	const ps = [...(gone || [])].map(byId).filter((p) => p && p.tid !== -2 && stNotable(p)).sort((a, b) => b.c[1] - a.c[1]).slice(0, ST_CAREER_MAX);
	for (const p of ps) { const r = stCareerRec(p, S); r.hof = (G.hof || []).some((h) => h.y === S && h.n === p.n); stPut("career", S + ":" + p.id, r); }
});
const stPg3 = (gp, pts, reb, ast) => `${f1(pts / (gp || 1))} pts, ${f1(reb / (gp || 1))} reb, ${f1(ast / (gp || 1))} ast`;
// The game's own summary of a career: teams by run of seasons, titles, awards, best season.
function stCareerSum(r) {
	const h = r.h || [], teams = [];
	for (const x of h) { const t = teams[teams.length - 1]; if (t && t.ab === x[1] && t.to === x[0] - 1) { t.to = x[0]; t.n++; } else teams.push({ ab: x[1], from: x[0], to: x[0], n: 1 }); }
	const champOf = (s) => { const hh = G.history.find((y) => y.s === s); return hh ? hh.champ : ""; };
	const titles = h.filter((x) => champOf(x[0]) === x[1]).map((x) => ({ s: x[0], ab: x[1] }));
	const by = {}; for (const [s, l] of r.aws || []) (by[l] = by[l] || []).push(s);
	const awards = Object.entries(by).map(([l, ys]) => `${l} (${ys.map((y) => seasonName(y)).join(", ")})`);
	const best = h.filter((x) => x[3] >= 20).sort((a, b) => b[5] / b[3] - a[5] / a[3])[0] || null;
	return { teams, titles, awards, best };
}
function stCareerFacts(r, plaque) {
	const real = stRealOf(r), S = stCareerSum(r), row = (x) => ({ s: seasonName(x[0]), t: x[1], ovr: x[2], gp: x[3], line: stPg3(x[3], x[5], x[6], x[7]) });
	const f = { n: r.n, pos: r.pos, age: r.age, gen: !!r.gen, status: r.y != null ? `retired after the ${seasonName(r.y)} season, at ${r.age}` : r.tid >= 0 ? `still playing, age ${r.age}, for the ${stFull(r.tid)}` : `still playing, age ${r.age}, a free agent`,
		entered: r.dy || 0, slot: r.slot || 0, mine: !!r.mine, real: real.slice(-12).map((x) => ({ s: seasonName(x[0]), t: realAb(x[0], x[1]), gp: x[3], line: stPg3(x[3], x[5], x[6], x[7]) })), realN: real.length,
		league: (r.h || []).slice(-22).map(row), playoffs: (r.hp || []).slice(-22).map((x) => ({ s: seasonName(x[0]), t: x[1], gp: x[2], line: stPg3(x[2], x[4], x[5], x[6]) })),
		teams: S.teams.map((t) => `${t.ab} ${t.from === t.to ? seasonName(t.from) : seasonName(t.from) + " to " + seasonName(t.to)} (${t.n} season${t.n > 1 ? "s" : ""})`),
		titles: S.titles.map((t) => `${seasonName(t.s)} with ${t.ab}`), awards: S.awards, mvp: r.aw || 0,
		best: S.best ? `${seasonName(S.best[0])} with ${S.best[1]}: ${stPg3(S.best[3], S.best[5], S.best[6], S.best[7])}, overall ${S.best[2]}` : "",
		career: { gp: r.c[0], pts: r.c[1], reb: r.c[2], ast: r.c[3], withReal: real.length > 0 }, hof: !!r.hof, plaque: !!plaque,
		now: r.now ? { s: seasonName(r.now.s), t: r.now.ab, gp: r.now.gp, line: stPg3(r.now.gp, r.now.pts, r.now.reb, r.now.ast), po: r.now.po ? { gp: r.now.po[0], line: stPg3(...r.now.po) } : null } : null };
	return stFit(plaque ? "plaque" : "career", f, [(x) => { x.playoffs = x.playoffs.slice(-8); }, (x) => { x.league = x.league.slice(-12); }, (x) => { x.real = x.real.slice(-5); }]);
}
const stCareerKept = (y, id) => stKept("career", y + ":" + id);
AIF.career = (key) => {
	const [, s, id, k] = key.split(":");
	if (k === "r") { const r = stCareerKept(+s, +id); return r ? stCareerFacts(r) : null; }
	const p = byId(+id); if (!p || +s !== G.season) return null; const r = stCareerRec(p, null); return stSeasons(r) >= 3 ? stCareerFacts(r) : null;
};
// The Hall of Fame entry behind a plaque key, and its kept career record when there is one.
function stHofOf(y, slug) { return (G.hof || []).find((h) => h.y === y && stSlug(h.n) === slug) || null; }
function stHofRec(h) { const L = stList("career"); if (!L) return L; for (const r of L.values()) if (r.y === h.y && r.n === h.n) return r; return null; }
AIF.plaque = (key) => {
	const [, y, slug] = key.split(":"), h = stHofOf(+y, slug); if (!h) return null;
	const r = stHofRec(h);
	if (r) return stCareerFacts({ ...r, hof: true }, true);
	return { n: h.n, thin: true, hofLine: `retired after the ${seasonName(h.y)} season with ${h.gp} games and ${h.pts} points${h.mvp ? ", " + h.mvp + " MVP award" + (h.mvp > 1 ? "s" : "") : ""}`, plaque: true };
};
const stCareerBy = (r) => (r.gen || !stRealOf(r).length ? "Written by Claude from his stats in this league." : "Written by Claude from his league and real stats. His real seasons are stats only: no real awards or titles.");
const stCareerOpts = (r, key) => ({ btn: "Tell his career story", about: `Sends his seasons${r.gen ? "" : " (real ones before this league too)"}, awards, titles and teams to Claude, which writes the story of his career.`, wait: "Writing his career story…", by: stCareerBy(r), head: true, show: (x) => stFolded(x.text, stLinker(key, [r.n]), true) });
ST_INFO.career = (key) => { const [, s, id, k] = key.split(":"), r = k === "r" ? stCareerKept(+s, +id) : byId(+id); return r ? { title: "Career story: " + r.n, about: k === "r" ? "Retired after " + seasonName(+s) : "Through " + seasonName(+s) } : {}; };
ST_SHOW.career = (piece) => stFolded(piece.text, stLinker(piece.key), true);
// The plaque: kept on its own as soon as it is finished.
const stPlaqueKey = (h) => `plaque:${h.y}:${stSlug(h.n)}`;
function stPlaqueKeep(key, r) {
	const [, y, slug] = key.split(":"), h = stHofOf(+y, slug), kept = stKept("plaque", y + ":" + slug);
	if (!h || !r || r.st !== "done" || !r.text || (kept && kept.text === r.text)) return;
	stPut("plaque", y + ":" + slug, { v: 1, y: +y, n: h.n, text: r.text, made: Date.now() });
}
ST_AUTO.plaque = (key, r) => { stPlaqueKeep(key, r); return '<p class="note">Kept with his Hall of Fame entry on this phone.</p>'; };
ST_INFO.plaque = (key) => { const [, y, slug] = key.split(":"), h = stHofOf(+y, slug); return h ? { title: "Plaque: " + h.n } : {}; };
const stHofLine = (h) => `Retired after ${seasonName(h.y)} · ${Number(h.gp).toLocaleString()} games · ${Number(h.pts).toLocaleString()} points${h.mvp ? ` · ${h.mvp} MVP${h.mvp > 1 ? "s" : ""}` : ""}`;
function stPlaqueBox(h) {
	const key = stPlaqueKey(h), kept = stKept("plaque", h.y + ":" + stSlug(h.n)), rec = stHofRec(h);
	if (kept === undefined || rec === undefined) return '<p class="note">Looking for his plaque…</p>';
	if (kept && !AI[key]) return `<div class="recap st-plaque">${aiText(kept.text, true)}<p class="note">Written by Claude from his ${rec && !rec.gen && stRealOf(rec).length ? "league and real stats" : "stats in this league"}. Kept on this phone.</p></div>`;
	return aiBox(key, { btn: "Write his plaque", about: rec ? "Sends his career to Claude, which writes a short Hall of Fame plaque. It is kept on this phone." : "He retired before the game kept career records, so the plaque is written from his Hall of Fame line only.", wait: "Writing the plaque…", by: rec ? stCareerBy(rec) : "Written by Claude from his Hall of Fame line.", head: true, show: (x) => `<div class="st-plaque">${aiText(x.text, true)}</div>` });
}
// The game's facts box for a career: seasons, teams, titles, awards, totals.
function stCareerBox(r) {
	const S = stCareerSum(r), real = stRealOf(r);
	return `<div class="st-facts"><span><b>Career:</b> ${Number(r.c[0]).toLocaleString()} games, ${Number(r.c[1]).toLocaleString()} points (${stPg3(r.c[0], r.c[1], r.c[2], r.c[3])})${real.length ? ", his real seasons before this league included" : ""}.</span>${S.teams.length ? `<span><b>Teams here:</b> ${esc(S.teams.map((t) => `${t.ab} ${seasonName(t.from)}${t.n > 1 ? " to " + seasonName(t.to) : ""}`).join(", "))}</span>` : ""}${S.titles.length ? `<span><b>Titles:</b> ${esc(S.titles.map((t) => seasonName(t.s) + " " + t.ab).join(", "))}</span>` : ""}${S.awards.length ? `<span><b>Awards:</b> ${esc(S.awards.filter((a) => !/^All-Star/.test(a)).join("; ") || "All-Star selections")}</span>` : ""}${real.length ? `<span class="note">${real.length} real season${real.length > 1 ? "s" : ""} before this league (stats from the game's real data).</span>` : r.gen ? '<span class="note">A player the game created: no real seasons.</span>' : ""}</div>`;
}
SHEETS.stcareer = (s) => {
	const r = stCareerKept(s.y, s.id); if (r === undefined) return '<p class="note">Opening his career…</p>';
	if (!r) return '<h2 class="d">Career story</h2><p class="note">This career is no longer kept on this phone.</p>';
	const key = `career:${s.y}:${s.id}:r`, h = r.hof ? (G.hof || []).find((x) => x.y === r.y && x.n === r.n) : null;
	return `<h2 class="d">${esc(r.n)} <small>${esc(r.pos)} · retired at ${r.age}</small></h2><p class="note">Retired after the ${seasonName(r.y)} season${r.ab ? `, last with ${esc(r.ab)}` : ""}${r.hof ? " · Hall of Fame" : ""}${r.mine ? " · drafted by you" : ""}.</p>${stCareerBox(r)}
	${aiBox(key, stCareerOpts(r, key))}${h ? `<h2 class="d" style="font-size:22px">Hall of Fame plaque</h2>${stPlaqueBox(h)}` : ""}`;
};
SHEETS.stplaque = (s) => {
	const h = stHofOf(s.y, s.slug); if (!h) return '<h2 class="d">Hall of Fame</h2><p class="note">This entry is no longer in the Hall of Fame.</p>';
	const rec = stHofRec(h);
	return `<h2 class="d">${esc(h.n)} <small>Hall of Fame</small></h2><p class="note">${esc(stHofLine(h))}</p>${rec ? stCareerBox(rec) : ""}${stPlaqueBox(h)}${rec ? `<button class="btn alt" data-a="stcareer" data-y="${rec.y}" data-id="${rec.id}">Read his career story</button>` : ""}`;
};
ACTS.stcareer = (d) => { UI.sheet = { k: "stcareer", y: +d.y, id: +d.id, i: "car" + d.y + "-" + d.id }; stNeed([["career", d.y + ":" + d.id]]).then(stRender); };
ACTS.stplaque = (d) => { UI.sheet = { k: "stplaque", y: +d.y, slug: d.slug, i: "hof" + d.y + d.slug }; stList("career"); stKept("plaque", d.y + ":" + d.slug); };
function stHofSection() {
	const hof = (G.hof || []).slice(0, 40); if (!hof.length) return "";
	const P = stList("plaque");
	return `<section><h2 class="d">Hall of Fame plaques</h2><p class="note">Tap a Hall of Famer for his plaque, written by Claude the first time and then kept on this phone.</p><div class="list">${hof.map((h) => `<button class="st-row" data-a="stplaque" data-y="${h.y}" data-slug="${esc(stSlug(h.n))}"><span><b>${esc(h.n)}</b><span class="sub">${esc(stHofLine(h))}</span></span><span class="mute">${P && P.has(h.y + ":" + stSlug(h.n)) ? "Plaque ›" : "›"}</span></button>`).join("")}</div></section>`;
}
// Home, in the offseason: this year's notable retirees.
addHomeCard("retiring", 70, () => {
	if (!off() || !G.history[0] || G.history[0].s !== G.season) return null;
	const L = stList("career"); if (!L) return null;
	const rs = [...L.values()].filter((r) => r.y === G.season).sort((a, b) => b.c[1] - a.c[1]); if (!rs.length) return null;
	const names = rs.slice(0, 2).map((r) => esc(r.n)).join(", ") + (rs.length > 2 ? ` and ${Math.min(rs.length, 6) - 2} more` : "");
	return { title: "Retiring this year", line: names, body: `<p class="note">The game's notable retirees: a Hall of Fame career, more than 12,000 points or an MVP. Tap one for the story of his career.</p><div class="list">${rs.slice(0, 6).map((r) => `<button class="st-row${r.mine ? " me" : ""}" data-a="stcareer" data-y="${r.y}" data-id="${r.id}"><span><b>${esc(r.n)}</b><span class="sub">${r.hof ? "Hall of Fame · " : ""}${Number(r.c[1]).toLocaleString()} points${r.aw ? ` · ${r.aw} MVP${r.aw > 1 ? "s" : ""}` : ""}${r.ab ? " · last with " + esc(r.ab) : ""}</span></span><span class="mute">›</span></button>`).join("")}</div>` };
});
// The player page: pieces from this file in one section (the career story here; "In his words" adds to it).
const ST_PLAYER = [];
ST_PLAYER.push((p) => {
	if (p.tid === -2) return "";
	const r = stCareerRec(p, null); if (stSeasons(r) < 3) return "";
	const key = `career:${G.season}:${p.id}:${(p.h || []).length}`;
	return `<p class="note"><b>His career story</b></p>${aiBox(key, stCareerOpts(r, key))}`;
});
addSlot("player-stats", (p) => {
	const parts = []; for (const f of ST_PLAYER) { try { const h = f(p); if (h) parts.push(h); } catch (e) { stErr("player page", e); } }
	return parts.length ? `<section class="st-player"><h2 class="d" style="font-size:22px">Stories</h2>${parts.join("")}</section>` : "";
});

/* ---------- what really happened (C13) ----------
   A finished season of a real-player league, up to 2026, next to the real season. The game lines up the items and
   prints both sides itself: the real season's results (window.REAL_SEASONS, a table written for this project; the
   feature is hidden for a season the table lacks), league scoring, the real top scorers, real stars who played for
   another team here, the biggest gaps between a player's real and league lines, and the real top picks against where
   they went here. Real lines come from hist.json, real teams from data.json; league lines from KEEP "realline" (every
   real player's line, kept when the season ends, so players who retire later are still there), else from the players'
   own rows. Claude writes a headline, an intro and one sentence per item (one JSON reply); the game keeps only
   sentences for items it sent and drops any that name someone it did not send. */
const ST_REAL_ITEMS = 8;
const stRealRow = (S) => { try { return (window.REAL_SEASONS && window.REAL_SEASONS[S]) || null; } catch (e) { return null; } };
on("seasonEnd", (S) => {
	if (G.fake || !DATA["s" + S]) return;
	const rows = []; for (const p of G.players) { if (p.gen || p.tid < 0) continue; const x = (p.h || []).find((y) => y[0] === S); if (x && x[3] > 0) rows.push([p.n, p.born, x[1], x[3], x[5], x[6], x[7]]); }   // name, born, team, games, points, rebounds, assists
	stPut("realline", S, { v: 1, s: S, rows });
});
// The real side of season S: per player (name|born) his real line and real team (data.json's team of that season).
function stRealSide(S) {
	const D = DATA["s" + S]; if (!HIST || !D) return null;
	if (ST.realSide && ST.realSide.S === S && ST.realSide.H === HIST) return ST.realSide.m;   // real data never changes: worked out once a season
	const byKey = new Map(), vote = new Map();
	// hist.json names teams by franchise; map its codes onto data.json's teams of that season by who played where
	for (const r of D.rows) { const b = DATA.players[r[0]], i = PIDX ? PIDX[b[0] + "|" + b[1]] : null, x = i != null && HIST[i] ? HIST[i].find((y) => y[0] === S) : null; if (!x) continue; const v = vote.get(x[1]) || new Map(); v.set(r[1], (v.get(r[1]) || 0) + 1); vote.set(x[1], v); }
	const teamOf = new Map([...vote].map(([ab, v]) => [ab, [...v].sort((a, b) => b[1] - a[1])[0][0]]));
	DATA.players.forEach((b, i) => { const x = HIST[i] && HIST[i].find((y) => y[0] === S); if (!x || !(x[3] > 0)) return; const ti = teamOf.get(x[1]), t = ti != null ? D.teams[ti] : null; byKey.set(b[0] + "|" + b[1], { n: b[0], born: b[1], gp: x[3], min: x[4], pts: x[5], reb: x[6], ast: x[7], team: t ? t[1] + " " + t[2] : x[1], fr: t ? t[8] : x[1] }); });
	ST.realSide = { S, H: HIST, m: byKey };
	return byKey;
}
// The league side: kept lines (every real player that season), else the rows of players still in the league.
function stLeagueSide(S) {
	const kept = stKept("realline", S); if (kept === undefined) return undefined;
	const snap = stKept("season", S) || null, T = snap ? new Map(snap.teams.map((t) => [t.ab, t])) : null, out = new Map();
	const teamName = (ab) => { const t = T && T.get(ab); if (t) return { n: t.region + " " + t.name, fr: (team(t.tid) || {}).fr || ab }; const g = G.teams.find((y) => y.ab === ab); if (g) return { n: stFull(g.tid), fr: g.fr }; const d = DATA["s" + S] && DATA["s" + S].teams.find((y) => y[0] === ab); return d ? { n: d[1] + " " + d[2], fr: d[8] } : { n: ab, fr: ab }; };
	const add = (n, born, ab, gp, pts, reb, ast) => { const tn = teamName(ab); out.set(n + "|" + born, { n, gp, pts, reb, ast, ab, team: tn.n, fr: tn.fr }); };
	if (kept) for (const r of kept.rows) add(...r);
	else for (const p of G.players) { if (p.gen) continue; const x = (p.h || []).find((y) => y[0] === S); if (x && x[3] > 0) add(p.n, p.born, x[1], x[3], x[5], x[6], x[7]); }
	return { rows: out, kept: !!kept };
}
const stPpg = (x) => f1(x.pts / (x.gp || 1));
function stRealItems(S) {
	const RS = stRealRow(S); if (!RS || G.fake || S > 2026 || !DATA["s" + S]) return null;
	const real = stRealSide(S), here = stLeagueSide(S); if (!real || here === undefined) return undefined;
	const snap = stKept("season", S); if (snap === undefined) return undefined;
	const H = (snap && snap.history) || G.history.find((h) => h.s === S) || {}, items = [], used = new Set(), key = (x) => x.n + "|" + x.born, names = [RS.champ, RS.runnerUp, RS.mvp, RS.finalsMvp, H.mvp, H.fmvp];
	const push = (o, ...ns) => { if (items.length < ST_REAL_ITEMS) { items.push({ k: "i" + (items.length + 1), ...o }); names.push(o.n, ...ns); } };
	// the season's results
	let champ = "", lose = "", score = "";
	if (snap && snap.finals) { const nm = (tid) => { const t = snap.teams.find((y) => y.tid === tid); return t ? t.region + " " + t.name : stFull(tid); }; champ = nm(snap.finals.w); lose = nm(snap.finals.l); score = snap.finals.wins.join("-"); }
	else { const row = (t, c) => (t.hist || []).find((x) => x[0] === S && x[3] === c); const c = G.teams.find((t) => row(t, 5)), l = G.teams.find((t) => row(t, 4)), nm = (t, ab) => { const r = teamThen(S, t.tid, ab); return r.region + " " + r.name; }; champ = c ? nm(c, H.champ) : H.champ || ""; lose = l ? nm(l) : ""; }   // no snapshot (an older save): each team as it was that season
	push({ kind: "season", n: "", why: "The season", real: `${RS.champ} beat ${RS.runnerUp} ${RS.result}. MVP ${RS.mvp}, Finals MVP ${RS.finalsMvp}.`, here: `${champ}${lose ? ` beat ${lose}${score ? " " + score : ""}` : " won the title"}.${H.mvp ? ` MVP ${H.mvp}` : ""}${H.fmvp ? `, Finals MVP ${H.fmvp}` : ""}.` }, champ, lose);
	// league scoring
	const lg = DATA.lg && DATA.lg[S], ts = snap ? snap.teams : null;
	if (lg && ts && ts.length) { const g = ts.reduce((a, t) => a + t.w + t.l, 0), pf = ts.reduce((a, t) => a + t.pf, 0); if (g) push({ kind: "league", n: "", why: "League scoring", real: `${f1(lg[0])} points a game per team, ${f1(lg[1])} threes`, here: `${f1(pf / g)} points a game per team` }); }
	const line = (x) => `${stPpg(x)} pts, ${f1(x.reb / (x.gp || 1))} reb, ${f1(x.ast / (x.gp || 1))} ast in ${x.gp} games`;
	const both = [...real.values()].filter((r) => here.rows.has(key(r)));
	// the real top scorers
	const most = Math.max(1, ...[...real.values()].map((r) => r.gp));
	for (const r of [...real.values()].filter((r) => r.gp >= .5 * most).sort((a, b) => b.pts / b.gp - a.pts / a.gp).slice(0, 2)) {
		const h = here.rows.get(key(r)); used.add(key(r));
		push({ kind: "scorer", n: r.n, why: "A real top scorer", real: `${line(r)} for the ${r.team}`, here: h ? `${line(h)} for the ${h.team}` : "did not play in this league that season" }, r.team, h && h.team);
	}
	// a real star who played somewhere else here (not the team he ended the real season with, nor the one he started it with)
	const D = DATA["s" + S], opening = new Map(D.rows.map((r) => { const b = DATA.players[r[0]]; return [b[0] + "|" + b[1], D.teams[r[1]] ? D.teams[r[1]][8] : ""]; }));
	const stars = [...real.values()].filter((r) => r.gp >= 20).sort((a, b) => b.pts / b.gp - a.pts / a.gp).slice(0, 60);
	for (const r of stars.filter((r) => !used.has(key(r)) && here.rows.has(key(r)) && here.rows.get(key(r)).fr !== r.fr && here.rows.get(key(r)).fr !== opening.get(key(r))).slice(0, 1)) {
		const h = here.rows.get(key(r)); used.add(key(r));
		push({ kind: "moved", n: r.n, why: "Played for another team here", real: `${line(r)} for the ${r.team}`, here: `${line(h)} for the ${h.team}` }, r.team, h.team);
	}
	// the biggest gaps between the two lines
	const gap = (r) => here.rows.get(key(r)).pts / here.rows.get(key(r)).gp - r.pts / r.gp, pool = both.filter((r) => !used.has(key(r)) && r.gp >= 30 && here.rows.get(key(r)).gp >= 30).sort((a, b) => Math.abs(gap(b)) - Math.abs(gap(a)));
	for (const r of pool.slice(0, 1)) if (Math.abs(gap(r)) >= 3) { const why = gap(r) > 0 ? "Scored far more here" : "Scored far less here"; used.add(key(r)); const h = here.rows.get(key(r)); push({ kind: "gap", n: r.n, why, real: `${line(r)} for the ${r.team}`, here: `${line(h)} for the ${h.team}` }, r.team, h.team); }
	// the real top picks against where they went here
	const cls = DATA["c" + S], dr = (G.drafts || []).find((x) => x.s === S);
	if (cls && dr) for (const c of cls.filter((c) => c[1] >= 1 && c[1] <= 2).sort((a, b) => a[1] - b[1])) { const n = DATA.players[c[0]][0], y = dr.p.find((z) => z[2] === n); push({ kind: "pick", n, why: "A real top pick", real: `drafted ${ORD(c[1])} in the ${S} draft`, here: y ? `drafted ${ORD(y[0])} by ${y[1]}` : "not drafted here" }); }
	return { S, items, real: RS, kept: here.kept, names: names.filter(Boolean) };
}
AIF.realseason = (key) => {
	const S = +key.split(":")[1], X = stRealItems(S); if (!X) return null;
	return stFit("realseason", { season: seasonName(S), year: S, results: X.real, items: X.items.map(({ k, why, n, real, here }) => ({ k, why, n, real, here })), partial: !X.kept });
};
// Claude's reply, checked: only items the game sent, one sentence each, no names it did not send.
function stRealCheck(data, X) {
	const d = data && typeof data === "object" ? data : {}, odd = stChecker(X.names || [], true), cut = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length <= n ? t : t.slice(0, t.lastIndexOf(" ", n - 1) > n / 2 ? t.lastIndexOf(" ", n - 1) : n - 1) + "…"; };
	const notes = {}, dropped = [];
	for (const it of Array.isArray(d.items) ? d.items : []) { const k = String(it && it.k || ""); if (!X.items.some((x) => x.k === k) || notes[k] != null) continue; const t = cut(it.text, 240); if (!t) continue; if (odd(t).length) { dropped.push(k); notes[k] = ""; } else notes[k] = t; }
	const head = cut(d.headline, 100), intro = cut(d.intro, 500);
	return { head: odd(head).length ? "" : head, intro: odd(intro).length ? "" : intro, notes, dropped };
}
function stRealHtml(X, C) {
	return `${C.head ? `<b>${esc(C.head)}</b>` : ""}${C.intro ? `<p>${esc(C.intro)}</p>` : ""}${X.items.map((it) => `<div class="st-cmp"><span class="sub">${esc(it.why)}${it.n ? " · " + esc(it.n) : ""}</span><span><b>Real:</b> ${esc(it.real)}</span><span><b>Here:</b> ${esc(it.here)}</span>${C.notes[it.k] ? `<p>${esc(C.notes[it.k])}</p>` : ""}</div>`).join("")}`;
}
ST_INFO.realseason = (key, r) => { const S = +key.split(":")[1], X = stRealItems(S); if (!X) return {}; const C = stRealCheck(r.data, X); return { title: C.head || "What really happened in " + seasonName(S), data: { X, C } }; };
ST_SHOW.realseason = (piece) => (piece.data && piece.data.X ? stRealHtml(piece.data.X, piece.data.C) : "");
addSlot("history-season", (S) => {
	if (G.fake || S > 2026 || !stRealRow(S) || !DATA["s" + S]) return "";
	if (!HIST) return '<section><h2 class="d">What really happened</h2><p class="note">Loading the real stats…</p></section>';
	const X = stRealItems(S); if (X === undefined) return '<section><h2 class="d">What really happened</h2><p class="note">Opening…</p></section>'; if (!X) return "";
	const key = `realseason:${S}`;
	return `<section><h2 class="d">What really happened</h2><p class="note">Your league next to the real ${seasonName(S)} season. The numbers are the game's, from its real data; Claude writes a line on each.${X.kept ? "" : " Players who have retired since are left out: this season was played before the game kept every player's line."}</p>
	${AI[key] && AI[key].st === "done" ? "" : `<div class="st-cmps">${X.items.map((it) => `<div class="st-cmp"><span class="sub">${esc(it.why)}${it.n ? " · " + esc(it.n) : ""}</span><span><b>Real:</b> ${esc(it.real)}</span><span><b>Here:</b> ${esc(it.here)}</span></div>`).join("")}</div>`}
	${aiBox(key, { btn: "Compare with real life", about: "Sends these lines to Claude, which writes a headline and a line on each. Real-life facts stay limited to the ones shown here.", wait: "Comparing with the real season…", by: "Written by Claude around the game's real and league numbers.", show: (r) => { const C = stRealCheck(r.data, X); return stRealHtml(X, C) + (C.dropped.length ? `<p class="note">${C.dropped.length} line${C.dropped.length > 1 ? "s" : ""} left out: ${C.dropped.length > 1 ? "they named" : "it named"} someone the game did not send.</p>` : ""); } })}</section>`;
});

/* ---------- franchise story by era (C18) ----------
   Any team's roster page, once it has three seasons in this league: the franchise's story, one chapter an era. The
   game cuts its seasons (t.hist) into eras where it goes from missing the playoffs to making them or back (runs shorter
   than two seasons join the one before, at most ST_ERA_MAX eras, none longer than ST_ERA_LONG seasons), and splits at
   the season you took over. A real-player league that started after 1990 gets a first chapter for the real years
   before it: real rosters and real stats only, since the game has no real standings or titles. Each chapter is its own
   call (so every reply is short, inside Netlify's 60 s and the 16 KB body limit), asked one after the other; each
   heading's seasons, record and titles are printed by the game from t.hist. The story is kept as it is written (KEEP
   "franchise", key = the franchise id), so it survives leaving the page; five seasons later "Add the latest chapter"
   writes the seasons since. */
const ST_ERA_MAX = 6, ST_ERA_LONG = 10, ST_FR = { fresh: 5 };   // fresh: seasons before "Add the latest chapter"
const ST_BEFORE_MAX = 3;   // the real years before the league: chapters of at most ten seasons, three at most (36 years: 12 each)
const stFrKey = (fr) => String(fr).replace(/[:|]/g, "_");
const stFrTeam = (fr) => G.teams.find((t) => stFrKey(t.fr) === fr) || null;
// Seasons the user ran this team (their current job).
function stTenure(t) { if (t.tid !== G.userTid) return null; const yrs = (G.owner && G.owner.yrs) || 0, rows = (t.hist || []).slice().sort((a, b) => a[0] - b[0]); return yrs ? rows.slice(-yrs).map((x) => x[0]) : []; }
// The game's eras over these t.hist rows: [{ from, to }].
function stEras(rows, splitAt) {
	rows = rows.slice().sort((a, b) => a[0] - b[0]); if (!rows.length) return [];
	let runs = [];
	for (const x of rows) { const up = x[3] >= 1, r = runs[runs.length - 1]; if (r && r.up === up && x[0] !== splitAt) { r.to = x[0]; r.n++; } else runs.push({ from: x[0], to: x[0], n: 1, up, cut: x[0] === splitAt }); }
	const join = (k) => { runs[k - 1].to = runs[k].to; runs[k - 1].n += runs[k].n; runs.splice(k, 1); };
	for (let k = 1; k < runs.length;) { if (runs[k].n < 2 && !runs[k].cut) join(k); else k++; }
	if (runs.length > 1 && runs[0].n < 2 && !runs[1].cut) { runs[1].from = runs[0].from; runs[1].n += runs[0].n; runs[1].up = runs[0].up; runs.shift(); }
	for (let k = 1; k < runs.length;) { if (runs[k].up === runs[k - 1].up && !runs[k].cut) join(k); else k++; }   // a blip absorbed: the runs around it are one era
	while (runs.length > ST_ERA_MAX) { let best = 1; for (let k = 2; k < runs.length; k++) if (runs[k - 1].n + runs[k].n < runs[best - 1].n + runs[best].n) best = k; runs[best - 1].to = runs[best].to; runs[best - 1].n += runs[best].n; runs.splice(best, 1); }
	const out = [];
	for (const r of runs) { const parts = Math.ceil(r.n / ST_ERA_LONG); for (let k = 0; k < parts; k++) { const a = r.from + Math.round(k * r.n / parts), b = r.from + Math.round((k + 1) * r.n / parts) - 1; out.push({ from: a, to: b }); } }
	return out;
}
// What the franchise was called and how its abbreviation read in season S (a season snapshot, else the real data).
function stFrSeason(t, S) {
	const snap = stKept("season", S), st = snap && snap.teams.find((x) => x.tid === t.tid), d = DATA["s" + S] && DATA["s" + S].teams.find((x) => x[8] === t.fr), d0 = DATA["s" + G.start] && DATA["s" + G.start].teams.find((x) => x[8] === t.fr);
	const name = st ? st.region + " " + st.name : opt("timeline") && d && S >= G.start ? d[1] + " " + d[2] : stFull(t.tid);
	return { name, abs: new Set([st && st.ab, t.ab, d && S >= G.start ? d[0] : null, d0 && d0[0]].filter(Boolean)) };
}
const stFrRes = (code) => ["missed the playoffs", "lost in the first round", "lost in the second round", "lost in the conference finals", "lost in the Finals", "won the title"][code] || "";
// The game's heading for one chapter: seasons, record, playoff trips and titles from t.hist.
function stFrHead(t, ch) {
	if (ch.before) return `${seasonName(ch.from)} to ${seasonName(ch.to)} · before this league`;
	const rows = (t.hist || []).filter((x) => x[0] >= ch.from && x[0] <= ch.to), w = rows.reduce((a, x) => a + x[1], 0), l = rows.reduce((a, x) => a + x[2], 0), ti = rows.filter((x) => x[3] === 5).length, po = rows.filter((x) => x[3] >= 1).length;
	return `${ch.from === ch.to ? seasonName(ch.from) : seasonName(ch.from) + " to " + seasonName(ch.to)} · ${w}–${l} · ${po ? po + " playoff trip" + (po > 1 ? "s" : "") : "no playoffs"}${ti ? " · " + ti + " title" + (ti > 1 ? "s" : "") : ""}`;
}
// The chapters still to write: every era after `upto` (and the real years before the league, first time only).
function stFrPlan(t, upto) {
	const rows = (t.hist || []).filter((x) => upto == null || x[0] > upto), ten = stTenure(t), out = [];
	if (upto == null && !G.fake) { let first = 0; for (let y = 1990; y < G.start; y++) if (DATA["s" + y] && DATA["s" + y].teams.some((x) => x[8] === t.fr)) { first = y; break; } if (first) { const n = G.start - first, parts = Math.min(ST_BEFORE_MAX, Math.ceil(n / ST_ERA_LONG)); for (let k = 0; k < parts; k++) out.push({ from: first + Math.round(k * n / parts), to: first + Math.round((k + 1) * n / parts) - 1, before: true }); } }
	for (const e of stEras(rows, ten && ten.length && ten[0] > G.start ? ten[0] : null)) out.push(e);
	return out.map((ch) => ({ ...ch, key: `franchise:${stFrKey(t.fr)}:${ch.before ? "b" : ""}${ch.from}-${ch.to}` }));
}
// The players who made an era: their rows for this team in those seasons (players still in the league, and the
// notable retirees the game kept), with the awards they won here.
function stFrStars(t, from, to) {
	const by = new Map(), seasons = [];
	for (let S = from; S <= to; S++) seasons.push([S, stFrSeason(t, S)]);
	const take = (id, n, h) => { for (const x of h || []) { const se = seasons.find((y) => y[0] === x[0]); if (!se || !se[1].abs.has(x[1])) continue; const o = by.get(id) || { id, n, seasons: [], gp: 0, pts: 0, reb: 0, ast: 0, aw: [] }; o.seasons.push(x[0]); o.gp += x[3]; o.pts += x[5]; o.reb += x[6]; o.ast += x[7]; by.set(id, o); } };
	for (const p of G.players) take(p.id, p.n, p.h);
	const L = stList("career"); if (L) for (const r of L.values()) if (!by.has(r.id)) take(r.id, r.n, r.h);
	const AW = [["mvp", "MVP"], ["fmvp", "Finals MVP"], ["dpoy", "Defensive Player of the Year"], ["roy", "Rookie of the Year"], ["six", "Sixth Man"], ["mip", "Most Improved"]];
	for (const o of by.values()) for (const S of o.seasons) { const H = G.history.find((h) => h.s === S) || {}; for (const [k, l] of AW) if (H[k] === o.n) o.aw.push(`${l} ${seasonName(S)}`); if ((H.all || []).includes(o.n)) o.aw.push(`All-League ${seasonName(S)}`); }
	return [...by.values()].sort((a, b) => b.pts - a.pts);
}
function stFrFacts(key) {
	const m = /^franchise:([^:]+):(b?)(\d{4})-(\d{4})$/.exec(key); if (!m) return null;
	const t = stFrTeam(m[1]); if (!t) return null;
	const before = !!m[2], from = +m[3], to = +m[4], plan = stFrRun(t) || { chapters: stFrPlan(t, null) }, idx = plan.chapters.findIndex((c) => c.key === key);
	const kept = stKept("franchise", stFrKey(t.fr)) || { chapters: [] };
	const earlier = [...(kept.chapters || []), ...plan.chapters.slice(0, Math.max(0, idx))].filter((c, i, a) => a.findIndex((y) => y.from === c.from && !!y.before === !!c.before) === i && (c.before ? !before || c.to < from : !before && c.to < from)).map((c) => stFrHead(t, c));
	const f = { team: stFull(t.tid), from: seasonName(from), to: seasonName(to), before, n: earlier.length + 1, earlier, yours: t.tid === G.userTid };
	if (before) {
		f.seasons = [];
		for (let y = from; y <= to; y++) {
			const D = DATA["s" + y]; if (!D) continue; const ti = D.teams.findIndex((x) => x[8] === t.fr); if (ti < 0) continue;
			const ps = D.rows.filter((r) => r[1] === ti).map((r) => { const b = DATA.players[r[0]], i = PIDX ? PIDX[b[0] + "|" + b[1]] : null, x = i != null && HIST && HIST[i] ? HIST[i].find((z) => z[0] === y) : null; return x && x[3] > 0 ? { n: b[0], gp: x[3], pts: x[5], reb: x[6], ast: x[7] } : null; }).filter(Boolean).sort((a, b) => b.pts / b.gp - a.pts / a.gp).slice(0, 3);
			f.seasons.push({ s: seasonName(y), name: D.teams[ti][1] + " " + D.teams[ti][2], players: ps.map((p) => `${p.n} ${stPg3(p.gp, p.pts, p.reb, p.ast)} in ${p.gp} games`) });
		}
		if (!HIST) f.noStats = true;
		return stFit("franchise", f, [(x) => x.seasons.forEach((y) => { y.players = y.players.slice(0, 2); }), (x) => { x.seasons = x.seasons.filter((y, i) => i % 2 === 0 || i === x.seasons.length - 1); }]);
	}
	const rows = (t.hist || []).filter((x) => x[0] >= from && x[0] <= to).sort((a, b) => a[0] - b[0]), ten = new Set(stTenure(t) || []);
	f.seasons = rows.map((x) => ({ s: seasonName(x[0]), name: stFrSeason(t, x[0]).name, w: x[1], l: x[2], res: stFrRes(x[3]), you: ten.has(x[0]) }));
	f.head = stFrHead(t, { from, to });
	f.stars = stFrStars(t, from, to).slice(0, 8).map((o) => ({ n: o.n, seasons: o.seasons.length, span: `${seasonName(Math.min(...o.seasons))} to ${seasonName(Math.max(...o.seasons))}`, line: stPg3(o.gp, o.pts, o.reb, o.ast), gp: o.gp, aw: o.aw.slice(0, 6) }));
	f.picks = (G.drafts || []).filter((d) => d.s >= from && d.s <= to).flatMap((d) => { const ab = stFrSeason(t, d.s).abs; return d.p.filter((y) => ab.has(y[1]) && y[0] <= 10).map((y) => `${d.s} draft, pick ${y[0]}: ${y[2]}`); }).slice(0, 6);
	return stFit("franchise", f, [(x) => { x.stars = x.stars.slice(0, 5); }, (x) => { x.picks = []; }]);
}
AIF.franchise = (key) => stFrFacts(key);
// A run of chapters being written: ST.fr[fr] = { chapters, i, done: Set of keys }.
const stFrRun = (t) => (ST.fr && ST.fr[stFrKey(t.fr)]) || null, stFrBusy = () => !!ST.fr && Object.keys(ST.fr).length > 0;
function stFrSave(t, ch, text, goal) {
	const fr = stFrKey(t.fr), kept = stKept("franchise", fr) || { v: 1, fr, chapters: [] };
	const chapters = (kept.chapters || []).filter((c) => !(c.from === ch.from && !!c.before === !!ch.before)).concat([{ from: ch.from, to: ch.to, before: !!ch.before, text }]).sort((a, b) => (a.before ? 0 : 1) - (b.before ? 0 : 1) || a.from - b.from);
	const upto = Math.max(kept.upto || 0, ...chapters.filter((c) => !c.before).map((c) => c.to));
	stPut("franchise", fr, { v: 1, fr, team: stFull(t.tid), chapters, upto: upto || null, goal: Math.max(goal || 0, kept.goal || 0) || null, made: Date.now() });
}
// A chapter finished (from the run's watch, or the box's own Try again): keep it and ask for the next one.
function stFrDone(key, r) {
	const m = /^franchise:([^:]+):/.exec(key), t = m && stFrTeam(m[1]), run = t && stFrRun(t); if (!t || !r || r.st !== "done" || !r.text) return;
	const ch = run ? run.chapters.find((c) => c.key === key) : null; if (!ch || run.done.has(key)) return;
	run.done.add(key); stFrSave(t, ch, r.text, run.goal);
	const next = run.chapters.find((c) => !run.done.has(c.key));
	if (next) { stAsk(next.key); stWatch(next.key, (x) => stFrDone(next.key, x)); } else { delete ST.fr[stFrKey(t.fr)]; toast("The franchise story is written and kept on this phone."); }
	stRender();
}
ST_DONE.franchise = (key, r) => stFrDone(key, r);
ST_AUTO.franchise = () => '<p class="note">Kept with the franchise story on this phone.</p>';
ACTS.stfr = (d) => {
	const t = team(+d.tid); if (!t) return; const fr = stFrKey(t.fr), id = G.id;
	stNeed([["franchise", fr]]).then(() => {
		if (!G || G.id !== id) return;
		const kept = stKept("franchise", fr), chapters = stFrPlan(t, kept ? kept.upto : null).filter((c) => !(kept && c.before && kept.chapters.some((y) => y.before && y.from === c.from)));
		if (!chapters.length) return;
		ST.fr = ST.fr || Object.create(null); ST.fr[fr] = { chapters, done: new Set(), goal: Math.max(0, ...chapters.filter((c) => !c.before).map((c) => c.to)) || null };
		stAsk(chapters[0].key); stWatch(chapters[0].key, (x) => stFrDone(chapters[0].key, x)); stRender();
	});
};
// A kept chapter: its first line (Claude's chapter title) is in the summary; the paragraphs below it.
function stChapHtml(text, link) { const ls = String(text || "").split(/\n+/).map((x) => x.trim()).filter(Boolean); return (ls.length > 1 ? ls.slice(1) : ls).map((x) => `<p>${link(x)}</p>`).join(""); }
on("load", () => { ST.fr = null; });
function stFrSection(tid) {
	const t = team(tid); if (!t || (t.hist || []).length < 3) return "";
	const fr = stFrKey(t.fr), kept = stKept("franchise", fr), run = stFrRun(t); stList("career");
	if (kept === undefined) return '<section><h2 class="d">Franchise story</h2><p class="note">Looking for its story…</p></section>';
	const last = Math.max(...t.hist.map((x) => x[0])), first = Math.min(...t.hist.map((x) => x[0]));
	const title = `<p class="note"><b>The ${esc(stFull(tid))}, ${seasonName(first)} to ${seasonName(last)}</b> · ${t.titles || 0} title${t.titles === 1 ? "" : "s"} in this league</p>`;
	const link = stLinker("franchise:" + fr), keptHtml = (kept ? kept.chapters : []).filter((c) => !run || !run.chapters.some((y) => y.from === c.from && !!y.before === !!c.before)).map((c, i) => `<details class="st-fold st-chap"${i === 0 && !run ? " open" : ""}><summary><span><span class="sub">${esc(stFrHead(t, c))}</span>${esc(String(c.text).split("\n")[0].slice(0, 80))}</span></summary><div class="recap">${stChapHtml(c.text, link)}</div></details>`).join("");
	let body = "";
	if (run) {
		body = run.chapters.map((c) => `<div class="st-chapw"><p class="sub">${esc(stFrHead(t, c))}</p>${AI[c.key] || run.done.has(c.key) ? aiBox(c.key, { btn: "Try this chapter again", about: "", wait: "Writing this chapter…", by: c.before ? "Written by Claude from the real rosters and real stats of those years (no real results)." : "Written by Claude from this league's seasons. The seasons, record and titles above are the game's.", head: true, show: (r) => stFolded(r.text, stLinker(c.key)) }) : '<p class="note">Next.</p>'}</div>`).join("");
		body = `<p class="note">Claude is writing it one chapter at a time (${run.done.size} of ${run.chapters.length} done). Each chapter is kept as soon as it is finished, even if you leave this page.</p>${keptHtml}${body}`;
	} else if (kept) {
		const more = kept.upto && last - kept.upto >= ST_FR.fresh, unfinished = (kept.goal && (kept.upto || 0) < kept.goal) || !kept.upto;
		body = `${keptHtml}${unfinished ? `<button class="btn alt" data-a="stfr" data-tid="${tid}">Finish the story</button><p class="note">The story stopped part way. This writes the chapters still missing.</p>` : more ? `<button class="btn alt" data-a="stfr" data-tid="${tid}">Add the latest chapter</button><p class="note">Writes the seasons since ${seasonName(kept.upto)} as new chapters.</p>` : `<p class="note">Written by Claude from this franchise's seasons; the headings are the game's. Kept on this phone. A new chapter can be added once ${ST_FR.fresh} more seasons are played${kept.upto ? ` (after ${seasonName(kept.upto + ST_FR.fresh)})` : ""}.</p>`}`;
	} else body = `<button class="btn" data-a="stfr" data-tid="${tid}">Tell the franchise story</button><p class="note">Sends this franchise's seasons, its best players, awards and draft picks to Claude, which writes its story era by era, one chapter at a time${!G.fake && G.start > 1990 ? ", starting with the real years before your league" : ""}. It is kept on this phone.</p>`;
	return `<section class="st-fr"><h2 class="d">Franchise story</h2>${title}${body}</section>`;
}
addSlot("roster-mine", (tid) => stFrSection(tid));
addSlot("roster-team", (tid) => stFrSection(tid));
ST_INFO.franchise = (key) => { const m = /^franchise:([^:]+):(b?)(\d{4})-(\d{4})$/.exec(key), t = m && stFrTeam(m[1]); return t ? { title: `${stFull(t.tid)}: ${stFrHead(t, { from: +m[3], to: +m[4], before: !!m[2] })}` } : {}; };

/* ---------- radio call of the finish (C16) ----------
   A game you watch live (or coached) is played in full before the replay starts, and the engine keeps every play
   (UI.lastEv). On a tap, the game picks the stretch to call: the last five minutes (and overtime) when the final margin
   is 10 or less, otherwise the biggest run, and sends those plays (number, clock, team, text, score). Claude returns
   lines tied to play numbers (one JSON reply); the game keeps only lines inside the stretch, in order, one a play, cut
   to 180 characters, and drops any naming someone who is not in the game. Each line appears in the play feed only
   once the replay reaches its play (slot "live-side" and the "liveTick" event, the two lines added to app.js for this),
   never before, in the box view too; after the final, "Read the whole call". The box score of that game shows the whole
   call. Games replayed from a box score alone (no recorded plays) get no call. */
const ST_RADIO_MAX = 60, ST_RADIO_RUN = 40, ST_RADIO_LEN = 180;
const stClock = (t) => { const ot = t >= 2880, q = ot ? "OT" + (Math.floor((t - 2880) / 300) > 0 ? Math.floor((t - 2880) / 300) + 1 : "") : "Q" + Math.min(4, 1 + Math.floor(t / 720)), left = ot ? 300 - ((t - 2880) % 300) : 720 - (t % 720); return `${q} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; };
// The stretch the game calls: { from, to (play indexes), kind: "finish" | "run", team (the run's) }.
function stRadioStretch(ev, g) {
	const n = ev.length; if (!n) return null;
	if (Math.abs(g.us - g.them) <= 10) { let a = ev.findIndex((e) => e.t >= 2880 - 300); if (a < 0) a = Math.max(0, n - ST_RADIO_RUN); a = Math.max(a, n - ST_RADIO_MAX); return { from: a, to: n - 1, kind: "finish" }; }
	const d = ev.map((e) => e.s[0] - e.s[1]); let best = { v: 0, from: 0, to: Math.min(n - 1, ST_RADIO_RUN - 1) };
	for (let i = 0; i < n; i++) { const base = i ? d[i - 1] : 0; for (let j = i; j < Math.min(n, i + ST_RADIO_RUN); j++) { const v = d[j] - base; if (Math.abs(v) > Math.abs(best.v) || (Math.abs(v) === Math.abs(best.v) && j - i < best.to - best.from)) best = { v, from: i, to: j }; } }
	return { from: best.from, to: best.to, kind: "run", side: best.v >= 0 ? 0 : 1 };
}
// A tap that comes late (less than ST_RADIO_SOON of replay before the stretch) or with the replay sped up asks the
// faster writer (kind "radiofast", same prompt and checks), so the call is ready when its plays come up.
const ST_RADIO_SOON = 20000, ST_RADIO_MS = [550, 110];   // ms; the replay's pace a play, normal and sped up (app.js livefast)
ST.radioK = Object.create(null);   // "<league>:<season>:<game>" -> the kind asked for that game's call ("radio" by default)
on("load", () => { ST.radioK = Object.create(null); });
const stRadioKey = (i) => `${ST.radioK[`${G.id}:${G.season}:${i}`] || "radio"}:${G.season}:${i}`;
function stRadioPick(i) {
	const L = UI.live; if (!L || L.i !== i || L.done) return "radio";
	const R = stRadioEv(i), g = G.log[i], st = R && g ? stRadioStretch(R.ev, g) : null; if (!st) return "radio";
	return L.fast || (st.from - L.pos) * ST_RADIO_MS[L.fast ? 1 : 0] < ST_RADIO_SOON ? "radiofast" : "radio";
}
// The recorded plays of game i, when this visit has them.
const stRadioEv = (i) => (UI.lastEv && UI.lastEv.i === i && UI.lastEv.names && UI.lastEv.ev && UI.lastEv.ev.length ? UI.lastEv : null);
function stRadioFacts(i) {
	const g = G.log[i], R = stRadioEv(i); if (!g || !R) return null;
	const st = stRadioStretch(R.ev, g); if (!st) return null;
	const me = team(G.userTid), op = team(g.o), abs = [me.ab, op.ab], sc = (s) => `${abs[0]} ${s[0]}, ${abs[1]} ${s[1]}`, pre = st.from ? R.ev[st.from - 1] : null;
	const top = pre && pre.bx ? pre.bx.map((rows, side) => rows.map((r, k) => [R.names[side][k], r[2]]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => `${x[0]} ${x[1]}`)) : [[], []];
	const quarters = []; for (let q = 1; q <= 4; q++) { const last = R.ev.filter((e, k) => k < st.from && e.t < q * 720).pop(); if (last && R.ev.slice(0, st.from).some((e) => e.t >= q * 720)) quarters.push(`after ${ORD(q)} quarter: ${sc(last.s)}`); }
	let series = g.d === 999 ? "play-in" : "";
	if (g.po && g.d !== 999 && G.po) { const x = [...(G.po.series || []), ...(G.po.done || [])].find((y) => (y.a === G.userTid && y.b === g.o) || (y.b === G.userTid && y.a === g.o)); if (x) { const later = G.log.slice(i + 1).filter((l) => l.po && l.o === g.o); let wa = x.wa, wb = x.wb; for (const l of [g, ...later]) { const won = l.us > l.them; if ((x.a === G.userTid) === won) wa--; else wb--; } series = `playoffs: before this game the series stood ${team(x.a).ab} ${wa}, ${team(x.b).ab} ${wb}`; } }
	const plays = R.ev.slice(st.from, st.to + 1).map((e, k) => ({ at: st.from + k, clock: stClock(e.t), team: e.ab || "", text: e.txt, score: sc(e.s) }));
	return { you: tFull(me), them: tFull(op), home: g.home ? tFull(me) : tFull(op), kind: st.kind, run: st.kind === "run" ? tFull(st.side ? op : me) : "", start: pre ? `${stClock(pre.t)}, ${sc(pre.s)}` : "tip-off", quarters, top: top.map((x, side) => `${abs[side]}: ${x.join(", ") || "nobody yet"}`), series, plays, from: st.from, to: st.to };
}
AIF.radiofast = (key) => AIF.radio(key);
AIF.radio = (key) => { const f = stRadioFacts(+key.split(":")[2]); if (!f) return null; const { from, to, ...facts } = f; return stFit("radio", facts, [(x) => { x.plays = x.plays.slice(-45); }]); };
// Claude's lines, checked: inside the stretch, in order, one a play, 180 characters, nobody who is not in the game.
function stRadioCheck(data, i) {
	const R = stRadioEv(i), g = G.log[i], st = R && g ? stRadioStretch(R.ev, g) : null; if (!st) return null;
	const odd = stChecker([...R.names.flat(), tFull(team(G.userTid)), tFull(team(g.o))], true), out = []; let last = st.from - 1, dropped = 0;
	for (const l of Array.isArray(data && data.lines) ? data.lines : []) {
		const at = Number(l && l.at); let say = String((l && l.say) || "").replace(/\s+/g, " ").trim();
		if (!Number.isInteger(at) || at < st.from || at > st.to || at <= last || !say) { dropped++; continue; }
		if (say.length > ST_RADIO_LEN) { const c = say.lastIndexOf(" ", ST_RADIO_LEN - 1); say = say.slice(0, c > ST_RADIO_LEN / 2 ? c : ST_RADIO_LEN - 1) + "…"; }
		if (odd(say).length) { dropped++; continue; }
		out.push({ at, say }); last = at; if (out.length >= 16) break;
	}
	return { lines: out, st, dropped };
}
// The live sheet: radio lines go into the play feed above their play, once the replay has reached it.
const stRadioLine = (l) => `<div class="st-radio"><span><b>On the radio:</b> ${esc(l.say)}</span></div>`;
function stRadioPaint() {
	const L = UI.live, feed = $("#lvfeed"); if (!L || !feed) return;
	for (const x of feed.querySelectorAll(".st-radio")) x.remove();
	const r = AI[stRadioKey(L.i)], C = r && r.st === "done" ? stRadioCheck(r.data, L.i) : null; if (!C) return;
	const rows = [...feed.children];
	rows.forEach((row, j) => { const at = L.pos - 1 - j; for (const l of C.lines) if (l.at === at) row.insertAdjacentHTML("beforebegin", stRadioLine(l)); });
	stRadioStatus();
}
on("liveTick", (L, e) => {
	const r = AI[stRadioKey(L.i)]; if (!r || r.st !== "done") return;
	const C = stRadioCheck(r.data, L.i), feed = $("#lvfeed"); if (!C || !feed) return;
	for (const l of C.lines) if (l.at === L.pos - 1) feed.insertAdjacentHTML("afterbegin", stRadioLine(l));
	if (L.pos - 1 === C.st.from || L.pos >= L.ev.length) stRadioStatus();
});
// Why a call did not come, in the live sheet's own words (the box score's call uses the usual reply box).
const ST_RADIO_WHY = { declined: "The announcer passed on this one. Nothing in your league changed.", budget: "Today's Claude budget is used up. It comes back tomorrow.", signin: "Your sign-in to the site has run out. Reload the page after the game to sign in again; your league is saved.", offline: "You're offline. The radio call needs a connection.", cut: "The radio call was cut short." };
function stRadioStatusText(L) {
	const key = stRadioKey(L.i), r = AI[key];
	if (!r) return "";
	if (aiBusy(r)) return "The announcer is getting ready…";
	if (r.st !== "done") return ST_RADIO_WHY[r.st] || "The radio call couldn't be put together just now.";
	const C = stRadioCheck(r.data, L.i); if (!C || !C.lines.length) return "The announcer had nothing to add to this one.";
	if (L.done || L.pos >= L.ev.length) return `The call is over: ${C.lines.length} lines.`;
	// (never say when the call starts or which stretch it is: a call that starts early would give away a blowout)
	return L.pos - 1 >= C.st.from ? "On the air: the announcer's lines appear with their plays." : "The announcer is ready. The call comes in with its plays.";
}
function stRadioStatus() { const L = UI.live, el = $("#st-radio-st"); if (L && el) el.textContent = stRadioStatusText(L); }
addSlot("live-side", (L) => {
	if (!L || !stRadioEv(L.i)) return "";
	setTimeout(stRadioPaint, 0);
	const key = stRadioKey(L.i), r = AI[key], done = L.done || L.pos >= L.ev.length;
	if (!r) return done ? "" : `<div class="st-radiobox"><button class="btn alt" data-a="stradio" data-i="${L.i}">Radio call of the finish</button><p class="note">An announcer calls the last five minutes (or the biggest run) as the plays come up. Nothing is shown before it happens.</p></div>`;
	const C = r.st === "done" ? stRadioCheck(r.data, L.i) : null;
	return `<div class="st-radiobox"><p class="note" id="st-radio-st" aria-live="polite">${esc(stRadioStatusText(L))}</p>${!aiBusy(r) && r.st !== "done" ? `<button class="btn alt" data-a="stradio" data-i="${L.i}">Try the radio call again</button>` : ""}${done && C && C.lines.length ? `<button class="btn alt" data-a="stradiocall" data-i="${L.i}">Read the whole call</button>` : ""}</div>`;
});
ACTS.stradio = (d) => {
	const i = +d.i, was = stRadioKey(i); if (AI[was] && (aiBusy(AI[was]) || AI[was].st === "done")) return false;
	delete AI[was]; ST.radioK[`${G.id}:${G.season}:${i}`] = stRadioPick(i); const key = stRadioKey(i); delete AI[key]; stAsk(key); stWatch(key, () => { stRadioPaint(); }); setTimeout(stRadioStatus, 0);
	const w = setInterval(() => { const r = AI[key]; if (!r || !aiBusy(r)) { clearInterval(w); stRadioStatus(); if (UI.sheet && UI.sheet.k === "live") { UI.keepScroll = true; render(); } } }, 400);
};
ACTS.stradiocall = (d) => { UI.sheet = { k: "box", i: +d.i }; UI.keepScroll = false; setTimeout(() => { const el = $(".st-radiocall"); if (el) el.scrollIntoView(); }, 50); };
// The whole call, once the game is over: on its box score.
// The call's lines with their plays, as kept: { c: the clock and score, txt: the play, say: the announcer's line }.
function stRadioRows(r, i) {
	const C = stRadioCheck(r.data, i), R = stRadioEv(i); if (!C || !R) return null;
	return C.lines.map((l) => { const e = R.ev[l.at]; return { c: `${stClock(e.t)} · ${e.ab || ""} ${e.s[0]}–${e.s[1]}`, txt: String(e.txt || ""), say: l.say }; });
}
const stRadioView = (rows) => `<div class="st-radiocall">${rows.map((x) => `<div class="st-cmp"><span class="sub">${esc(x.c)}</span><span>${esc(x.txt)}</span><p>${esc(x.say)}</p></div>`).join("")}</div>`;
function stRadioWhole(r, i) {
	const rows = stRadioRows(r, i); if (!rows) { r.unusable = true; return '<p class="note">The radio call is not on this device any more.</p>'; }
	if (!rows.length) { r.unusable = true; return '<p class="note">The announcer had nothing to add to this one.</p>'; }
	return stRadioView(rows);
}
addSlot("box-bottom", (i, g) => {
	if (!stRadioEv(i) || !g) return "";
	const key = stRadioKey(i), st = stRadioStretch(UI.lastEv.ev, g);
	return `<section><h2 class="d" style="font-size:22px">Radio call</h2>${aiBox(key, { btn: "Hear the call of the finish", about: `Sends the plays of ${st && st.kind === "run" ? "the biggest run of the game" : "the last five minutes"} to Claude, which calls them like a radio announcer.`, wait: "The announcer is getting ready…", by: "Claude as the radio announcer, calling the game's own plays.", show: (r) => stRadioWhole(r, i) })}</section>`;
});
ST_INFO.radiofast = (key, r) => ST_INFO.radio(key, r);
ST_INFO.radio = (key, r) => {
	const i = +key.split(":")[2], g = G.log[i]; if (!g) return {};
	let rows = null; try { rows = r && r.data ? stRadioRows(r, i) : null; } catch (e) { rows = null; }
	return { title: `Radio call: ${team(G.userTid).ab} ${g.us}, ${team(g.o).ab} ${g.them}`, about: `${g.home ? "home" : "away"}${g.d != null ? " · " + dayName(g.d) : ""}`, data: rows && rows.length ? { rows } : undefined };
};
ST_SHOW.radio = ST_SHOW.radiofast = (piece) => (piece.data && Array.isArray(piece.data.rows) && piece.data.rows.length ? stRadioView(piece.data.rows) : "");

/* ---------- press conference at big moments (C25) ----------
   Only after a real trigger, never after every game: one of your playoff series ends (or your season ends without
   the playoffs), a trade of yours involving an 80+ player, or the trade deadline passing. Home shows "Face the press"
   while the moment is fresh. The game picks the subjects (the result, a player, contracts ending, the owner's mood, the
   trade) and Claude writes three questions, each with three answers in fixed tones (one JSON reply, checked: subjects it
   sent, each tone once, lengths cut, no names it does not know). You tap one answer a question, one question at a time;
   then Claude writes tomorrow's story quoting only your answers. Nothing you say changes the league. Trades worth a
   press conference are kept for the season in KEEP "pressmo" so a reload doesn't lose them. */
const ST_TONES = ["confident", "honest", "deflect"], ST_TONE_L = { confident: "Confident", honest: "Honest", deflect: "Deflect" };
const ST_OUTLETS = ["The Morning Ledger", "Channel 6 Sports", "Courtside Radio"];
const ST_PRESS_DAYS = 7;
on("trade", (x) => {
	if (!x || !x.user) return;
	const ids = [...(x.toA || []), ...(x.toB || [])], big = ids.map(byId).filter((p) => p && p.ovr >= 80);
	if (!big.length) return;
	const S = G.season, id = G.id, line = (G.news[0] && /^Trade: you send/.test(G.news[0].t)) ? G.news[0].t : "";
	const tr = { day: G.phase === "regular" ? G.day : -1, phase: G.phase, line, got: (x.toA || []).map(byId).filter(Boolean).map((p) => p.n), sent: (x.toB || []).map(byId).filter(Boolean).map((p) => p.n), big: big.map((p) => p.n) };
	// (read what this season already kept first, so a trade right after a reload does not overwrite the earlier ones)
	stNeed([["pressmo", S]]).then(() => {
		if (!G || G.id !== id || G.season !== S) return;
		try {
			const cur = stKept("pressmo", S) || { v: 1, s: S, trades: [] }, all = cur.trades || [];
			stPut("pressmo", S, { ...cur, trades: [...all, { n: (all.length ? all[all.length - 1].n : 0) + 1, ...tr }].slice(-5) }); stRender();
		} catch (e) { stErr("press trade", e); }
	});
});
// The moment the press wants you for now, if any: { id, kind, line, ... }.
function stPressMoment() {
	if (!G || G.fired) return null;
	const S = G.season, mo = stKept("pressmo", S), mine = stMine(), last = mine[mine.length - 1];
	const live = G.phase === "playoffs" && G.po && G.po.series.some((y) => (y.a === G.userTid || y.b === G.userTid) && y.wa < (y.n || 4) && y.wb < (y.n || 4));
	if (last && !live && ["playoffs", "draft"].includes(G.phase)) { const W = last.wa > last.wb ? last.a : last.b, L = W === last.a ? last.b : last.a, won = W === G.userTid, title = won && last.r === 4; return { id: "series-" + last.r, kind: title ? "title" : won ? "won" : "lost", x: last, line: title ? `You won the ${seasonName(S)} title, beating the ${team(L).name} ${Math.max(last.wa, last.wb)}–${Math.min(last.wa, last.wb)}.` : won ? `You beat the ${team(L).name} ${Math.max(last.wa, last.wb)}–${Math.min(last.wa, last.wb)} in the ${(ROUND[last.r] || "playoffs").toLowerCase()}.` : `Season over: the ${team(W).name} beat you ${Math.max(last.wa, last.wb)}–${Math.min(last.wa, last.wb)} in the ${(ROUND[last.r] || "playoffs").toLowerCase()}.` }; }
	if (mo) { const tr = (mo.trades || []).slice().reverse().find((t) => (t.phase === "regular" && G.phase === "regular" && G.day - t.day < ST_PRESS_DAYS) || (t.phase !== "regular" && t.phase === G.phase)); if (tr) return { id: "trade-" + tr.n, kind: "trade", tr, line: tr.line || `You traded for ${tr.got.join(", ")}.` }; }
	if (G.phase === "regular" && opt("deadline")) { const dl = DEADLINE(); if (G.day >= dl && G.day < dl + ST_PRESS_DAYS) return { id: "deadline", kind: "deadline", line: `The trade deadline has passed. You are ${team(G.userTid).w}–${team(G.userTid).l}, ${confRank(team(G.userTid))}.` }; }
	// (during the play-in nothing is over yet, unless your team is already out: G.ures is set at once when it loses)
	if (G.po && ["playoffs", "draft"].includes(G.phase) && !mine.length && !live && (!G.po.pin || G.ures)) { const t = team(G.userTid), pin = (G.log || []).some((g) => g.d === 999); return { id: "season", kind: "season", line: `Season over: you finished ${t.w}–${t.l} and ${pin ? "lost in the play-in" : "missed the playoffs"}.` }; }
	return null;
}
// The subjects the game picks for this moment (up to three), each with an id the questions must use.
function stPressSubjects(m) {
	const t = team(G.userTid), out = [], add = (about, names) => { if (out.length < 3) out.push({ id: out.length + 1, about, names: names || [] }); };
	add(m.line);
	if (m.kind === "trade") { const got = (m.tr.got || []).map((n) => G.players.find((p) => p.n === n && p.tid === G.userTid)).filter(Boolean).sort((a, b) => b.ovr - a.ovr)[0]; if (got) add(`${got.n}, who came in the trade: overall ${got.ovr}, age ${age(got)}, ${money(got.sal)} a year through ${seasonName(got.exp)}.`, [got.n]); }
	if (m.x) { try { const F = stStoryFacts(m.x); if (F.pos && F.pos.tid === G.userTid) add(`${F.pos.n} was the player of the series: ${F.posLine}.`, [F.pos.n]); else { const top = (F.facts.totals || []).find((y) => y.includes(`(${t.ab})`)); if (top) add(`Your leading scorer in the series: ${top}.`, [top.split(" (")[0]]); } } catch (e) { stErr("press series", e); } }
	const ending = roster(G.userTid).filter((p) => p.exp <= G.season).sort((a, b) => b.ovr - a.ovr).slice(0, 2);
	if (ending.length) add(`Contracts ending this summer: ${ending.map((p) => `${p.n} (overall ${p.ovr}, age ${age(p)})`).join(" and ")}.`, ending.map((p) => p.n));
	const o = G.owner; if (o && o.yrs) { const tot = o.w + o.p + o.m; add(`The owner is ${tot > 2.5 ? "thrilled with the job you are doing" : tot > .5 ? "pleased with how things are going" : tot > -1.5 ? "neither happy nor unhappy" : "losing patience"} after ${o.yrs} season${o.yrs > 1 ? "s" : ""} together.`); }
	if (out.length < 3) add(`Your record: ${t.w}–${t.l}, ${confRank(t)}; payroll ${money(payroll(t.tid))} against a ${money(opt("cap"))} cap.`);
	if (out.length < 3) { const y = roster(G.userTid).filter((p) => age(p) <= 23).sort((a, b) => b.pot - a.pot)[0]; if (y) add(`Your best young player: ${y.n}, age ${age(y)}, overall ${y.ovr}, potential ${y.pot}.`, [y.n]); }
	return out;
}
const stPressKey = (m) => `pressq:${G.season}:${m.id}`;
function stPressBase(m) { const t = team(G.userTid); return { team: tFull(t), season: seasonName(G.season), when: nowText(), w: t.w, l: t.l, moment: m.line, kind: m.kind }; }
AIF.pressq = (key) => { const [, s, id] = key.split(":"), m = stPressMoment(); if (!m || m.id !== id || +s !== G.season) return null; return { ...stPressBase(m), subjects: stPressSubjects(m).map(({ id, about }) => ({ id, about })) }; };
// The questions, checked: a subject the game sent (each once), every tone once, lengths cut, no unknown names.
function stPressCheck(data, m) {
	const subj = stPressSubjects(m), odd = stChecker(subj.flatMap((x) => x.names)), cut = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const c = t.lastIndexOf(" ", n - 1); return t.slice(0, c > n / 2 ? c : n - 1) + "…"; }, used = new Set(), out = [];
	for (const q of Array.isArray(data && data.questions) ? data.questions : []) {
		const sid = Number(q && q.subject); if (!subj.some((x) => x.id === sid) || used.has(sid)) continue;
		const ans = Array.isArray(q.answers) ? q.answers : [], byTone = ST_TONES.map((tn) => ans.filter((a) => a && a.tone === tn));
		if (byTone.some((x) => x.length !== 1) || ans.length !== 3) continue;
		const qq = cut(q.q, 220), as = byTone.map((x, k) => ({ tone: ST_TONES[k], text: cut(x[0].text, 200) }));
		if (!qq || as.some((a) => !a.text) || [qq, ...as.map((a) => a.text)].some((x) => odd(x).length)) continue;
		used.add(sid); out.push({ subject: sid, q: qq, answers: as, outlet: ST_OUTLETS[out.length % ST_OUTLETS.length] }); if (out.length === 3) break;
	}
	return out;
}
ST.press = Object.create(null);   // moment key -> { picks: [answer index per question] }
on("load", () => { ST.press = Object.create(null); });
ST_AUTO.pressq = () => "";
// The assistant coach's word in a paused coached game is advice for that moment, not a piece to keep.
ST_AUTO.timeout = () => "";
const stPressStoryKey = (m, picks) => `press:${G.season}:${m.id}:${picks.join("")}`;
AIF.press = (key) => {
	const [, s, id, pk] = key.split(":"), m = stPressMoment(); if (!m || m.id !== id || +s !== G.season) return null;
	const r = AI[stPressKey(m)], Q = r && r.st === "done" ? stPressCheck(r.data, m) : null; if (!Q || !Q.length) return null;
	const picks = String(pk || "").split("").map(Number); if (picks.length !== Q.length) return null;
	return { ...stPressBase(m), subjects: stPressSubjects(m).map(({ id, about }) => ({ id, about })), qa: Q.map((q, k) => ({ outlet: q.outlet, q: q.q, tone: q.answers[picks[k]].tone, a: q.answers[picks[k]].text })) };
};
ST_INFO.press = (key) => { const m = stPressMoment(); return m ? { title: "Press conference: " + m.line.replace(/\.$/, "") } : {}; };
SHEETS.stpress = (sh) => {
	const m = stPressMoment(); if (!m || m.id !== sh.m) return '<h2 class="d">Press conference</h2><p class="note">The press has moved on: this moment has passed.</p>';
	const key = stPressKey(m), r = AI[key], st = ST.press[key] || (ST.press[key] = { picks: [] });
	let h = `<h2 class="d">Press conference</h2><p class="note">${esc(m.line)}</p>`;
	if (!r || aiBusy(r)) return h + aiBox(key, { btn: "Try again", about: "", wait: "The reporters are getting their questions ready…" });
	if (r.st !== "done") return h + aiBox(key, { btn: "Try again", about: "", wait: "The reporters are getting their questions ready…" });
	const Q = stPressCheck(r.data, m);
	if (!Q.length) return h + '<p class="note">The questions came back in a shape the game could not use. Nothing changed.</p><button class="btn alt" data-a="stpressagain">Ask for new questions</button>';
	h += Q.slice(0, st.picks.length).map((q, k) => `<div class="st-qa"><span class="sub">${esc(q.outlet)}</span><p><b>Q:</b> ${esc(q.q)}</p><p><b>You (${ST_TONE_L[q.answers[st.picks[k]].tone].toLowerCase()}):</b> “${esc(q.answers[st.picks[k]].text)}”</p></div>`).join("");
	if (st.picks.length < Q.length) {
		const q = Q[st.picks.length];
		return h + `<div class="st-qa now"><span class="sub">Question ${st.picks.length + 1} of ${Q.length} · ${esc(q.outlet)}</span><p><b>${esc(q.q)}</b></p></div><p class="note">Pick your answer. What you say changes nothing in your league.</p>${q.answers.map((a, k) => `<button class="btn alt st-answer" data-a="stpressans" data-q="${st.picks.length}" data-k="${k}"><b>${ST_TONE_L[a.tone]}:</b> ${esc(a.text)}</button>`).join("")}`;
	}
	const sk = stPressStoryKey(m, st.picks);
	return h + `<h2 class="d" style="font-size:22px">Tomorrow's story</h2>${aiBox(sk, { btn: "Read tomorrow's story", about: "Sends your answers to Claude, which writes the next day's story. Only your own words are quoted.", wait: "The reporters are filing their stories…", by: "Written by Claude from this press conference and your season.", head: true })}`;
};
SHEETS.stpress.full = true;
ACTS.stpress = () => { const m = stPressMoment(); if (!m) return; UI.sheet = { k: "stpress", m: m.id, id: "press" }; const key = stPressKey(m); if (!AI[key]) stAsk(key); };
// (data-q is the question the button answers: a quick second tap must not answer the next question too)
ACTS.stpressans = (d) => { const m = stPressMoment(); if (!m) return; const st = ST.press[stPressKey(m)]; if (st && st.picks.length === +d.q && [0, 1, 2].includes(+d.k)) st.picks.push(+d.k); UI.keepScroll = true; };
ACTS.stpressagain = () => { const m = stPressMoment(); if (!m) return; const key = stPressKey(m); delete AI[key]; ST.press[key] = { picks: [] }; stAsk(key); };
addHomeCard("press", 10, () => {
	const m = stPressMoment(); if (!m) return null;
	const key = stPressKey(m), st = ST.press[key], done = st && AI[stPressStoryKey(m, st.picks)] && AI[stPressStoryKey(m, st.picks)].st === "done";
	return { title: "Face the press", line: done ? "Tomorrow's story is written" : st && st.picks.length ? `${st.picks.length} of 3 questions answered` : esc(m.line),
		body: `<p class="note">${esc(m.line)} Reporters have three questions for you; you pick how to answer.</p><button class="btn alt" data-a="stpress">${done ? "Read tomorrow's story" : st && st.picks.length ? "Back to the press conference" : "Face the press"}</button>` };
});

/* ---------- film room: why you won or lost (C26) ----------
   The plain version: on your own box score (the last 12 games keep their full box rows), the game lines this game up
   against each team's season averages and picks what stood out (team stats far from the norm, players far above or
   below their own averages); Claude writes a one-line verdict, three reasons and, if it sees one, a change of plan in
   the game's own strategy terms (one JSON reply, checked: known values only, lengths cut, reasons naming someone not in
   the game dropped). The suggestion can be made your team strategy with one tap; the game says that one game is mostly
   luck. A game you coached in this visit can also be replayed in practice games (makeGame with coach on, never
   finished, so nothing is recorded): 200 with your calls at the minutes you made them and 200 with the coach's, from
   the rotations at tip-off. Your calls are logged from the coach sheet's own redraws (slot "coach-side": every change
   of tactics, lineup or timeout redraws it). The game's number, with its uncertainty, goes to Claude as a fact. */
const ST_FILM_COLS = [["fg", "field goals", 8, 9], ["tp", "threes", 7, 10], ["ft", "free throws", 11, 12]];
// Team totals from box rows: [min, pts, reb, ast, stl, blk, tpm, fgm, fga, tpa, ftm, fta, orb, tov, pf].
const stBoxTot = (rows) => { const t = Array(17).fill(0); for (const r of rows) for (let k = 1; k <= 16; k++) t[k] += +r[k] || 0; return t; };
// A player's line for the season the box scores belong to: in the offseason that is last season (p.ls), since
// endSeason has already cleared p.s.
const stSeasonLine = (p) => (off() ? p.ls : p.s) || null;
// A team's season per game, from its players' season lines (box-row order). Players traded or released during the
// season are missing and players traded in bring their games elsewhere, so the totals are scaled to the team's real
// points a game (t.pf, kept for the regular season like p.s): shooting percentages are unchanged, counts come out right.
function stTeamAvg(tid) {
	const t = team(tid), g = t.w + t.l || 1, a = Array(17).fill(0);
	for (const p of roster(tid)) { const s = stSeasonLine(p) || []; for (let k = 1; k <= 15; k++) a[k] += (+s[k] || 0) / g; }
	const f = t.w + t.l && a[2] > 0 ? (t.pf / g) / a[2] : 1;
	if (f > .5 && f < 2) for (let k = 2; k <= 15; k++) a[k] *= f;   // (a player traded in counts his games elsewhere too)
	return a;
}
const stPct1 = (m, a) => (a ? Math.round(100 * m / a) + "%" : "–");
function stFilmFacts(i, ranks) {
	const g = G.log[i]; if (!g || !g.b) return null;
	const sides = [[G.userTid, g.b[0], g.us], [g.o, g.b[1], g.them]].map(([tid, rows, pts]) => {
		const T = stBoxTot(rows), A = stTeamAvg(tid), line = (x) => `${Math.round(x[2])} pts, ${Math.round(x[8])}/${Math.round(x[9])} FG, ${Math.round(x[7])}/${Math.round(x[10])} threes, ${Math.round(x[11])}/${Math.round(x[12])} FT, ${Math.round(x[3])} reb (${Math.round(x[13])} offensive), ${Math.round(x[4])} ast, ${Math.round(x[14])} turnovers, ${Math.round(x[5])} stl, ${Math.round(x[6])} blk, ${Math.round(x[15])} fouls`;
		const players = rows.filter((r) => r[1] >= 12).sort((a, b) => b[1] - a[1]).slice(0, 8).map((r) => { const p = byId(r[17]), ln = p && stSeasonLine(p), s = ln && ln[0] ? ln : null; return { n: r[0], line: `${r[1]} min, ${r[2]} pts, ${r[8]}/${r[9]} FG, ${r[7]}/${r[10]} threes, ${r[3]} reb, ${r[4]} ast, ${r[14] || 0} turnovers, ${r[16] > 0 ? "+" : ""}${r[16] || 0}`, avg: s ? `${f1(s[2] / s[0])} pts on ${stPct1(s[8], s[9])} shooting in ${f1(s[1] / s[0])} min` : "", d: s ? r[2] - s[2] / s[0] : 0 }; });
		return { tid, n: tFull(team(tid)), pts, T, A, game: line(T), season: line(A), players };
	});
	// what stood out, by the game's own thresholds
	const out = [];
	for (const [k, side] of sides.entries()) {
		const T = side.T, A = side.A, who = k ? `The ${team(side.tid).name}` : "You";
		if (T[7] - A[7] >= 4) out.push(`${who} made ${T[7]} threes, ${f1(T[7] - A[7])} more than usual`); else if (A[7] - T[7] >= 4) out.push(`${who} made only ${T[7]} threes, ${f1(A[7] - T[7])} fewer than usual`);
		if (T[14] - A[14] >= 4) out.push(`${who} turned it over ${T[14]} times, ${f1(T[14] - A[14])} more than usual`);
		if (T[13] - A[13] >= 4) out.push(`${who} grabbed ${T[13]} offensive rebounds, ${f1(T[13] - A[13])} more than usual`);
		if (T[12] - A[12] >= 8) out.push(`${who} shot ${T[12]} free throws, ${f1(T[12] - A[12])} more than usual`);
		const fg = T[9] ? T[8] / T[9] : 0, fga = A[9] ? A[8] / A[9] : 0; if (fga && Math.abs(fg - fga) >= .06) out.push(`${who} shot ${stPct1(T[8], T[9])} from the field (${stPct1(A[8], A[9])} usually)`);
		for (const p of side.players) if (p.avg && Math.abs(p.d) >= 10) out.push(`${p.n} scored ${f1(Math.abs(p.d))} ${p.d > 0 ? "more" : "fewer"} points than his average`);
	}
	let rk = null; if (ranks) try { const r = dayCtx().rk(g.o); rk = `three-point shooting ${ORD(r.three)}, inside scoring ${ORD(r.ins)}, getting to the line ${ORD(r.drive)}, rim protection ${ORD(r.rim)}, ball security ${ORD(r.sec)}, steals ${ORD(r.stl)}`; } catch (e) { rk = null; }
	return { result: `${g.us > g.them ? "You won" : "You lost"} ${g.us}-${g.them} ${g.home ? "at home" : "on the road"} against the ${tFull(team(g.o))}${g.d === 999 ? " in the play-in" : g.po ? " in the playoffs" : ""}`, won: g.us > g.them, quarters: g.q ? [`You: ${g.q[0].join(", ")}`, `Them: ${g.q[1].join(", ")}`] : [], plans: g.pl ? `you ${planText(g.pl[0], 1).replace("played their", "played your")}; they ${planText(g.pl[1], 1)}` : "",
		sides: sides.map(({ n, pts, game, season, players }) => ({ n, pts, game, season, players: players.map(({ n, line, avg }) => ({ n, line, avg })) })), stood: out.slice(0, 8), ranks: rk, now: stratSummary(), names: sides.flatMap((x) => x.players.map((p) => p.n)) };
}
AIF.film = (key) => {
	const i = +key.split(":")[2], F = stFilmFacts(i, true); if (!F) return null;
	const { names, ...f } = F, R = stCoachRes(i); if (R && key.endsWith(":p")) f.practice = stCoachWords(R);
	return stFit("film", f, [(x) => x.sides.forEach((y) => { y.players = y.players.slice(0, 6); })]);
};
const stFilmKey = (i) => `film:${G.season}:${i}${stCoachRes(i) ? ":p" : ""}`;   // a new breakdown once the replays are in
const ST_FILM_PACE = Object.assign(Object.create(null), { slow: -1, normal: 0, fast: 1 });
// Claude's breakdown, checked: lengths cut, reasons naming someone not in the game dropped, a plan in known terms only.
function stFilmCheck(data, i) {
	const F = stFilmFacts(i); if (!F) return null;
	const d = data && typeof data === "object" ? data : {}, odd = stChecker(F.names, true), cut = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const c = t.lastIndexOf(" ", n - 1); return t.slice(0, c > n / 2 ? c : n - 1) + "…"; };
	const verdict = cut(d.verdict, 140), reasons = (Array.isArray(d.reasons) ? d.reasons : []).map((x) => cut(x, 220)).filter((x) => x && !odd(x).length).slice(0, 3), note = cut(d.note, 200);
	const n = d.next && typeof d.next === "object" ? d.next : {}, plan = {};
	if (n.pace in ST_FILM_PACE) plan.pace = ST_FILM_PACE[n.pace];
	if (["bal", "in", "three"].includes(n.off)) plan.off = n.off;
	if (["norm", "press", "pack"].includes(n.def)) plan.def = n.def;
	return { verdict: odd(verdict).length ? "" : verdict, reasons, note: odd(note).length ? "" : note, plan: Object.keys(plan).length ? plan : null, stood: F.stood };
}
const stPlanWords = (pl) => { const bits = []; if (pl.pace != null) bits.push(PACEL[pl.pace] + " pace"); if (pl.off) bits.push(OFFL[pl.off]); if (pl.def) bits.push(pl.def === "norm" ? "normal defense" : DEFL[pl.def]); return bits.join(", "); };
// The checked breakdown drawn: on the box score (i: the game, with the button to use the plan) and in the scrapbook
// (i null: the kept piece, drawn from the checked reply it keeps, since the box score is pruned later).
function stFilmView(C, i) {
	return `${C.verdict ? `<b>${esc(C.verdict)}</b>` : ""}${(C.reasons || []).map((x, k) => `<p><b class="st-n">${k + 1}</b> ${esc(x)}</p>`).join("")}${C.note ? `<p>${esc(C.note)}</p>` : ""}${C.plan ? `<div class="st-facts"><span><b>Next time:</b> ${esc(stPlanWords(C.plan))}.</span><span class="note">Claude's idea, in the game's strategy terms. It has not been tested in practice games.</span>${i != null ? `<button class="btn alt" data-a="stfilmuse" data-i="${i}">Make it your team strategy</button>` : ""}</div>` : ""}`;
}
function stFilmHtml(r, i) {
	const C = stFilmCheck(r.data, i); if (!C) { r.unusable = true; return '<p class="note">This game\'s box score is no longer kept.</p>'; }
	return stFilmView(C, i);
}
ACTS.stfilmuse = (d) => {
	const r = AI[stFilmKey(+d.i)], C = r && r.st === "done" ? stFilmCheck(r.data, +d.i) : null; if (!C || !C.plan) return;
	const t = team(G.userTid); t.st = Object.assign({}, STRAT0, t.st || {}, C.plan); save();
	toast("Team strategy: " + stratSummary() + ". Change it any time under Roster › Team strategy.");
};
addSlot("box-bottom", (i, g) => {
	if (!g || !g.b) return "";
	const F = stFilmFacts(i); if (!F) return "";
	const key = stFilmKey(i);
	return `<section><h2 class="d" style="font-size:22px">Film room</h2>${F.stood.length ? `<div class="st-facts"><span><b>What stood out</b> (the game's numbers against season averages):</span>${F.stood.map((x) => `<span>· ${esc(x)}</span>`).join("")}</div>` : ""}
	${stCoachBox(i)}${aiBox(key, { btn: "Why we won or lost", about: "Sends this box score, both teams' season averages and the game plans to Claude, which explains the result and suggests one thing to try next time.", wait: "Watching the tape…", by: "Written by Claude from this box score. One game is mostly luck: the same two teams can swing 10 or more points from one night to the next.", show: (r) => stFilmHtml(r, i) })}</section>`;
});
ST_INFO.film = (key, r) => {
	const i = +key.split(":")[2], g = G.log[i]; if (!g) return {};
	const C = r && r.data ? stFilmCheck(r.data, i) : null;
	return { title: `Film room: ${team(G.userTid).ab} ${g.us}, ${team(g.o).ab} ${g.them}`, about: `${g.home ? "home" : "away"}${g.d != null ? " · " + dayName(g.d) : ""}`, data: C ? { C } : undefined };
};
ST_SHOW.film = (piece) => (piece.data && piece.data.C ? stFilmView(piece.data.C, null) : "");

// The coached game of this visit: its tip-off rotations and every call, so it can be replayed both ways.
const ST_CO_N = 200, ST_CO_CHUNK = 10;   // practice games each way; games a chunk
let STCO = null;   // { game, id, s, h, a, side, ctx, start, log: [{ slice, c, lock, to }], i (its G.log index once played), res }
const stCoSnap = (us) => ({ c: { ...us.c }, lock: !us.c.auto && us.lock ? us.lock.map((x) => x.k) : null, to: us.to });
addSlot("coach-side", (C) => {
	if (!C || !C.game || !G) return "";
	const g = C.game, us = g.T[C.side];
	if (!STCO || STCO.game !== g) {
		// (only from tip-off: a log that starts late cannot be replayed)
		STCO = g.slice === 0 && !C.started && !C.done ? { game: g, id: G.id, s: G.season, h: C.h, a: C.a, side: C.side, ctx: dayCtx(), start: stCoSnap(us), log: [], i: null, res: null } : { game: g, bad: true };
	}
	if (STCO.bad) return "";
	const now = stCoSnap(us), last = STCO.log.length ? STCO.log[STCO.log.length - 1] : STCO.start;
	if (JSON.stringify([now.c, now.lock, now.to]) !== JSON.stringify([last.c, last.lock, last.to])) STCO.log.push({ slice: g.slice, ...now });
	return "";
});
// The coached game is played into the league by simGame (endCoach): tie the log to its place in G.log.
on("gameEnd", (h, a, hs, as) => {
	const X = STCO; if (!X || X.bad || X.i != null || X.h !== h || X.a !== a || !X.game.done() || X.game.T[0].pts !== hs || X.game.T[1].pts !== as) return;
	const i = G.log.length - 1, g = G.log[i]; if (g && g.o === (h === G.userTid ? a : h)) X.i = i;
});
on("load", () => { STCO = null; });
const stCoachOf = (i) => (STCO && !STCO.bad && STCO.i === i && STCO.id === G.id && STCO.s === G.season && G.log[i] ? STCO : null);
const stCoachRes = (i) => { const X = stCoachOf(i); return X && X.res && X.res.st === "done" ? X.res : null; };
// One practice game of the coached matchup: with the logged calls (mine) or the coach's own (the starting plan).
function stCoachGame(X, mine, peek) {
	const g = makeGame(X.h, X.a, X.ctx, X.side, { coach: true }), us = g.T[X.side];
	const put = (s) => { us.c = { ...us.c, ...s.c }; us.lock = s.lock ? s.lock.map((k) => us.pl[k]).filter(Boolean) : null; if (us.lock && us.lock.length < 5) us.lock = null; while (us.to > s.to && g.timeout(X.side)) { /* a timeout taken at this minute */ } };
	us.c.pace = paceStep(us.c.pace);   // as startCoach does
	if (mine) put(X.start);
	let k = 0;
	while (!g.done()) { if (mine) while (k < X.log.length && X.log[k].slice <= g.slice) put(X.log[k++]); g.step(); }
	if (peek) peek(us, g);   // (tests: the settings the replay ended with)
	return us.pts - g.T[1 - X.side].pts;
}
// Runs the replays in chunks (the screen stays responsive), painting the progress line.
function stCoachRun(i) {
	const X = stCoachOf(i); if (!X || (X.res && X.res.st !== "err")) return;
	const R = X.res = { st: "run", n: 0, mine: [], coach: [] }, id = G.id;
	const step = () => {
		if (!G || G.id !== id || X.res !== R) return;
		try { for (let k = 0; k < ST_CO_CHUNK && R.n < 2 * ST_CO_N; k++, R.n++) (R.n % 2 ? R.coach : R.mine).push(stCoachGame(X, R.n % 2 === 0)); }
		catch (e) { R.st = "err"; stErr("coached replays", e); stRender(); return; }
		if (R.n < 2 * ST_CO_N) { for (const el of document.querySelectorAll(`[data-stco="${i}"]`)) el.textContent = `Replaying the game: ${R.n} of ${2 * ST_CO_N} practice games…`; setTimeout(step, 0); return; }
		const avg = (a) => a.reduce((t, x) => t + x, 0) / a.length, sd = (a) => { const m = avg(a); return Math.sqrt(a.reduce((t, x) => t + (x - m) * (x - m), 0) / Math.max(1, a.length - 1)); };
		Object.assign(R, { st: "done", m: avg(R.mine), c: avg(R.coach), d: avg(R.mine) - avg(R.coach), se: Math.sqrt((sd(R.mine) ** 2 + sd(R.coach) ** 2) / ST_CO_N), calls: X.log.length });
		stRender();
	};
	setTimeout(step, 0);
}
ACTS.stcoach = (d) => { stCoachRun(+d.i); };
// The game's line on the replays, in plain words (also the fact Claude is given).
function stCoachWords(R) {
	const d = Math.round(R.d * 10) / 10, se = Math.max(.1, Math.round(R.se * 10) / 10), luck = Math.abs(R.d) < 2 * R.se;
	return `${R.calls ? `Your ${R.calls} call${R.calls > 1 ? "s" : ""}` : "With no changes, your game"}: ${d === 0 ? "level with" : `${Math.abs(d)} points a game ${d > 0 ? "better than" : "worse than"}`} the coach's own calls over ${2 * ST_CO_N} practice games (${ST_CO_N} each way; give or take ${se}${luck ? ", so it could be luck" : ""}).`;
}
function stCoachBox(i) {
	const X = stCoachOf(i); if (!X) return "";
	const R = X.res;
	if (!R || R.st === "err") return `<div class="st-facts"><span><b>Your calls</b>: you coached this game. The game can replay it ${2 * ST_CO_N} times from tip-off, half with your calls at the minutes you made them and half with the coach's, to see whether your changes helped.</span><button class="btn alt" data-a="stcoach" data-i="${i}">Check my calls in practice games</button>${R ? '<span class="note">The replays could not be run just now.</span>' : ""}</div>`;
	if (R.st === "run") return `<div class="st-facts"><span class="note" data-stco="${i}">Replaying the game: ${R.n} of ${2 * ST_CO_N} practice games…</span></div>`;
	const by = (m) => (Math.abs(m) < .05 ? "finished level" : m > 0 ? `won by ${f1(m)}` : `lost by ${f1(-m)}`);
	return `<div class="st-facts"><span><b>Practice replays</b> (the game's): ${esc(stCoachWords(R))}</span><span class="note">On average you ${by(R.m)} with your calls and ${by(R.c)} with the coach's. Practice games are not the real one: they show what your calls tend to do, not what happened.</span></div>`;
}

/* ---------- fan mailbag (C29) ----------
   Office › Money (slot office-money, under Finances, where the ticket price is set): a few letters from fans, new each week of the season, after
   the draft and in free agency. The game picks every letter's subject and its tone by its own fan numbers: the last six
   results (pleased, worried or angry by wins and fan interest, hype()), the ticket price against the fair price, your
   moves, injuries and big games in the news since the last mailbag. Fans get made-up first names the game picks.
   Claude writes one letter per subject (one JSON reply, checked: subjects it sent, one letter each, 450 characters, no
   names the game doesn't know). "Since the last mailbag" is remembered for this visit only. */
const ST_FANS = ["Marisol", "Dewey", "Priya", "Otis", "Bernadette", "Lionel", "Tamsin", "Hector", "Ingrid", "Rufus", "Calla", "Morty", "Yolanda", "Ezra", "Philippa", "Gus"];
const ST_FAN_WHO = ["a season-ticket holder", "a fan since the old arena", "watching from the upper deck", "a longtime listener", "who never misses a home game"];
const ST_MOVE_RX = /^Trade: you send|^You sign|^You re-sign|^You draft|^Your former player|will miss about|scores \d+ for the|has a triple-double/;
ST.mail = { id: "", seen: new Set() };
on("load", () => { ST.mail = { id: "", seen: new Set() }; });
const stMailKey = () => `mailbag:${G.season}:${G.phase === "regular" ? "w" + Math.floor(G.day / 7) : G.phase === "playoffs" ? "p" + (G.po ? G.po.round : 0) : G.phase === "fa" ? "f" + Math.floor((G.faDay || 0) / 10) : G.phase}`;
// A copy of list in an order fixed by seed (FNV-1a of the seed, then a small mixing generator).
function stShuffle(list, seed) {
	let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
	const rnd = () => { h = (h + 0x6D2B79F5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
	const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
	return a;
}
// The game's plan for this mailbag: up to four subjects, each with its tone and a fan.
function stMailPlan(key) {
	const t = team(G.userTid), hy = hype(), out = [], seen = ST.mail.id === G.id ? ST.mail.seen : new Set();
	// Each letter in a bag from a different made-up fan: the names and descriptions are shuffled by the bag's key
	// (the same bag always gets the same fans) and letter n takes the nth of each.
	const fans = stShuffle(ST_FANS, key), whos = stShuffle(ST_FAN_WHO, key + "|who"), fan = (n) => `${fans[n % fans.length]}, ${whos[n % whos.length]}`;
	const add = (label, about, tone, names) => { if (out.length < 4) out.push({ id: out.length + 1, label, about, tone, from: fan(out.length), names: names || [] }); };
	const log = G.log.filter((g) => !g.po || G.phase === "playoffs").slice(-6);
	if (log.length >= 3) { const w = log.filter((g) => g.us > g.them).length; add(`The last ${log.length} games`, `${w} wins and ${log.length - w} losses: ${log.map((g) => `${g.us > g.them ? "W" : "L"} ${g.us}-${g.them} ${g.home ? "vs" : "at"} ${team(g.o).ab}`).join(", ")}. Record ${t.w}-${t.l}, ${confRank(t)}.`, w >= 4 ? "pleased" : w <= 2 ? (hy < .45 ? "angry" : "worried") : "joking"); }
	const f = G.fin, fair = fairPrice(), crowdNow = crowd(false, false);
	if (f.price > fair * 1.15) add("Ticket prices", `A ticket costs $${f.price}; the game's fair price for this team is about $${fair}. Expected crowd ${crowdNow.toLocaleString()} of 20,500.`, "angry");
	else if (f.price < fair * .9) add("Ticket prices", `A ticket costs $${f.price}, below the game's fair price of about $${fair}. Expected crowd ${crowdNow.toLocaleString()} of 20,500.`, "pleased");
	const fresh = G.news.filter((n) => n.s === G.season && ST_MOVE_RX.test(n.t) && !seen.has(n.t) && (!/will miss about|scores \d+ for the|triple-double/.test(n.t) || roster(G.userTid).some((p) => n.t.startsWith(p.n)))).slice(0, 3);
	for (const n of fresh) { const names = G.players.filter((p) => n.t.includes(p.n)).map((p) => p.n); const lab = /^Trade/.test(n.t) ? "Your trade" : /^You draft/.test(n.t) ? "Your draft pick" : /^You (re-)?sign/.test(n.t) ? "Your signing" : /^Your former/.test(n.t) ? "A former player" : /will miss/.test(n.t) ? "An injury" : "A big night"; add(lab + (names[0] ? ": " + names[0] : ""), n.t, /will miss/.test(n.t) ? "worried" : /scores|triple-double/.test(n.t) ? "pleased" : hy >= .6 ? "pleased" : hy <= .35 ? "worried" : "joking", names); }
	if (out.length < 2) add("The team", `Record ${t.w}-${t.l}, ${confRank(t)}; fan interest is ${hy >= .6 ? "high" : hy <= .35 ? "low" : "middling"}.`, hy >= .6 ? "pleased" : hy <= .35 ? "worried" : "joking");
	return { items: out, fresh: fresh.map((n) => n.t) };
}
AIF.mailbag = (key) => { if (key !== stMailKey()) return null; const P = stMailPlan(key); ST.mailPlan = { key, P }; return { team: tFull(team(G.userTid)), season: seasonName(G.season), when: nowText(), items: P.items.map(({ id, label, about, tone }) => ({ id, label, about, tone })) }; };
function stMailCheck(data, key) {
	const P = ST.mailPlan && ST.mailPlan.key === key ? ST.mailPlan.P : stMailPlan(key), odd = stChecker(P.items.flatMap((x) => x.names)), seen = new Set(), out = [];
	for (const l of Array.isArray(data && data.letters) ? data.letters : []) {
		const it = P.items.find((x) => x.id === Number(l && l.item)); if (!it || seen.has(it.id)) continue;
		let t = String(l.text || "").replace(/\s+/g, " ").trim(); if (!t || odd(t).length) continue;
		if (t.length > 450) { const c = t.lastIndexOf(" ", 449); t = t.slice(0, c > 225 ? c : 449) + "…"; }
		seen.add(it.id); out.push({ ...it, text: t });
	}
	return out;
}
// The letters drawn: in the Office (live: with the pointer to the ticket price) and in the scrapbook (the kept letters).
const stMailView = (L, live) => L.map((l) => `<div class="st-letter"><span class="sub">${esc(l.label)}</span><p>${esc(l.text)}</p><p class="st-from">${esc(l.from)}</p>${live && l.label === "Ticket prices" ? '<p class="note">Ticket prices are set above, under Finances.</p>' : ""}</div>`).join("");
function stMailHtml(r, key) {
	const L = stMailCheck(r.data, key); if (!L.length) { r.unusable = true; return '<p class="note">No letters this time.</p>'; }
	return stMailView(L, true);
}
addSlot("office-money", () => {
	if (!G) return "";
	const key = stMailKey();
	return `<section><h2 class="d">Fan mailbag</h2>${aiBox(key, { btn: "Read this week's letters", about: "Fans write in about your results, your moves and your ticket prices. The game picks what each letter is about and how the fan feels, from its own fan numbers; Claude writes the letters. Fans' names are made up.", wait: "Opening the mail…", by: "Letters written by Claude. The subjects and the fans' moods are the game's.", show: (r) => stMailHtml(r, key) })}</section>`;
});
// Once a mailbag is written, its news lines are "read" for the next one (this visit).
ST_DONE.mailbag = (key) => { const P = ST.mailPlan && ST.mailPlan.key === key ? ST.mailPlan.P : null; if (!P) return; if (ST.mail.id !== G.id) ST.mail = { id: G.id, seen: new Set() }; for (const t of P.fresh) ST.mail.seen.add(t); };
// When a mailbag came, in words: "Week 3", "Conference finals", "Free agency, days 11 to 20", "Re-signing".
function stMailWhen(part) {
	const m = /^([wpf])(\d+)$/.exec(String(part || "")), n = m ? +m[2] : 0;
	if (m && m[1] === "w") return `Week ${n + 1}`;
	if (m && m[1] === "p") return ROUND[n] || "Playoffs";
	if (m && m[1] === "f") return `Free agency, days ${n * 10 + 1} to ${n * 10 + 10}`;
	return { draft: "Draft", resign: "Re-signing", fa: "Free agency", playoffs: "Playoffs", regular: "Regular season" }[part] || "";
}
ST_INFO.mailbag = (key, r) => { const L = r && r.data ? stMailCheck(r.data, key) : []; return { title: "Fan mailbag", about: stMailWhen(key.split(":")[2]), data: L.length ? { L } : undefined }; };
ST_SHOW.mailbag = (piece) => (piece.data && Array.isArray(piece.data.L) && piece.data.L.length ? stMailView(piece.data.L, false) : "");

/* ---------- in his words (C30) ----------
   A player's page: "Hear from him", two short paragraphs in his voice about his season, his role and his contract in
   this league, labelled as imagined. Facts are on-court league facts only: this season's line and role, his styles, his
   best and worst ratings, his development (the G.prog row; p.dvWhy is gone after develop), his awards and seasons in
   this league, injury, contract and, for your players and free agents, the game's mood reasons. No real seasons and
   nothing off the court. A new take every two weeks of the season (the key carries the phase and the block). */
const stVoiceKey = (p) => `voice:${G.season}:${p.id}:${G.phase}:${G.phase === "regular" ? Math.floor(G.day / 14) : G.phase === "fa" ? Math.floor((G.faDay || 0) / 10) : 0}`;
AIF.voice = (key) => {
	const [, s, id] = key.split(":"), p = byId(+id); if (!p || +s !== G.season || key !== stVoiceKey(p)) return null;
	const st = off() && p.ls ? p.ls : p.s, gp = st && st[0], role = p.tid >= 0 ? (() => { if (p.inj) return "out injured"; const i = sortRoster(p.tid).findIndex((x) => x.id === p.id); return i < 0 ? "" : i < 5 ? "a starter" : i < 9 ? "in the rotation off the bench" : "at the end of the bench"; })() : p.tid === -1 ? "a free agent" : "a draft prospect";   // (a hurt player is moved to the end of the lineup: that is not his role)
	const rs = RLAB.filter(([, k]) => p.r[k] != null).map(([l, k]) => [l, p.r[k]]).sort((a, b) => b[1] - a[1]), pr = progRow(p);
	let mo = []; try { if (p.tid === G.userTid || p.tid === -1) mo = mood(p).f.map(([w]) => w); } catch (e) { mo = []; }
	const by = {}; for (const [y, l] of p.aws || []) (by[l] = by[l] || []).push(y);
	return { n: p.n, pos: p.pos, age: age(p) + (off() ? 1 : 0), ovr: p.ovr, pot: p.pot, team: p.tid >= 0 ? tFull(team(p.tid)) : "", rec: p.tid >= 0 ? `${team(p.tid).w}-${team(p.tid).l}, ${confRank(team(p.tid))}` : "", role, mine: p.tid === G.userTid,
		line: gp ? `${f1(st[2] / gp)} pts, ${f1(st[3] / gp)} reb, ${f1(st[4] / gp)} ast in ${f1(st[1] / gp)} minutes over ${gp} games, ${stPct1(st[8], st[9])} shooting, ${st[7]} threes` : "", lineWhen: off() && p.ls ? "last season" : "this season",
		styles: styleOf(p).slice(0, 3).map(([l]) => l), best: rs.slice(0, 3).map(([l, v]) => `${l} ${v}`), worst: rs.slice(-3).map(([l, v]) => `${l} ${v}`),
		dev: pr ? `overall ${pr[1]} to ${pr[2]} before ${seasonName(G.prog.s)}${(pr[8] || []).length ? "; " + pr[8].join(", ") : ""}` : "", awards: Object.entries(by).map(([l, ys]) => `${l} (${ys.join(", ")})`),
		seasons: (p.h || []).slice(-6).map((x) => `${seasonName(x[0])} ${x[1]}: ${f1(x[5] / x[3])} pts in ${x[3]} games`), inj: p.inj ? `out about ${p.inj} more games${p.injN ? " (" + p.injN + ")" : ""}` : "",
		contract: p.tid >= 0 ? `${money(p.sal)} a year through ${seasonName(p.exp)}` : p.ask != null ? `asking about ${money(p.ask)} a year` : "", mood: mo.slice(0, 5) };
};
ST_PLAYER.push((p) => {
	if (p.tid === -2) return "";
	const key = stVoiceKey(p);
	return `<p class="note"><b>In his words</b></p>${aiBox(key, { btn: "Hear from him", about: "Claude imagines what he would say about his season, his role and his contract, from this league's facts only.", wait: "He's thinking it over…", by: "Claude imagining his words from this league's facts. Not a real interview." })}`;
});
ST_INFO.voice = (key) => { const p = byId(+key.split(":")[2]); return p ? { title: "In his words: " + p.n } : {}; };

window.STORIES = { ST, stMailPlan, stMailCheck, stMailKey, stVoiceKey, stFilmFacts, stFilmCheck, stTeamAvg, stPressMoment, stPressSubjects, stPressCheck, stRadioStretch, stCoachGame, stCoachWords, stCoachRes, get STCO() { return STCO; }, stRadioKey, stRadioPick, stNk, stLookFacts, stSeasonLine, stRadioFacts, stRadioCheck, stClock, ST_FR, stFrBusy, stEras, stFrPlan, stFrFacts, stFrHead, stRealItems, stRealCheck, stRealSide, stScan, stChecker, stCareerRec, stCareerFacts, stNotable, stSlug, stKept, stList, stScraps, stParse, stLinker, stPiece, stFolded, stYearFacts, stProjection, stPvNotes, get STSUM() { return STSUM; }, stOdds, stSeriesOdds, stMine, stGames, stStoryFacts, stDesk, stDeskCheck, stLookFacts, ST_LOOKBACK, get STDR() { return STDR; }, stLadders };

/* ---------- menu rows (addNav in app.js; NOTES-pending/nav.md lists every row) ---------- */
addNav({ id: "hc-press", area: "home", ord: 61, label: "Face the press", hint: "Three questions from reporters after a big moment", words: "press conference reporters questions media story", when: () => navCard("press") || "Reporters only come after a big moment.", to: { hc: "press" } });
addNav({ id: "hc-series", area: "home", ord: 64, label: "Your playoff series", hint: "The preview with the game's odds, and the story once it ends", words: "series playoffs preview odds story", when: () => navCard("series") || "Shows while you are in the playoffs.", to: { hc: "series" } });
addNav({ id: "hc-preview", area: "home", ord: 66, label: "Season preview", hint: "Claude previews every team before the season", words: "preseason preview outlook predictions", when: () => navCard("preview") || "Shows in the first two weeks of a season.", to: { hc: "preview" } });
addNav({ id: "hc-yearbook", area: "home", ord: 67, label: "This season's yearbook", hint: "The champions, the awards, the draft and your season, written up", words: "yearbook annual season story", when: () => navCard("yearbook") || "Offered when a season has ended.", to: { hc: "yearbook" } });
addNav({ id: "hc-retiring", area: "home", ord: 68, label: "Retiring this year", hint: "The notable players leaving the game, with their career stories", words: "retire retirement career story farewell", when: () => navCard("retiring") || "Shows after a season, when a notable player retires.", to: { hc: "retiring" } });
addNav({ id: "frstory", area: "roster", ord: 70, label: "Franchise story", hint: "Your team's history, era by era, written by Claude", words: "franchise story history eras chapters", when: () => !!stFrSection(G.userTid) || "Offered once your team has three seasons behind it.", to: { sec: ".st-fr" } });
addNav({ id: "racecol", area: "league", ord: 44, label: "The race column", hint: "A column on the award races, every two weeks", words: "award race column mvp ladder sixth man most improved", when: () => (!off() && G.phase === "regular") || "Written during the regular season.", to: { league: "awards", sec: "h:The race column" } });
addNav({ id: "serprev", area: "league", ord: 52, label: "Series previews", hint: "The game's odds for each playoff series, and a preview", words: "series preview odds playoffs", when: () => (G.phase === "playoffs" && !!G.po && G.po.series.some((x) => x.wa < (x.n || 4) && x.wb < (x.n || 4))) || "Shows while a playoff series is being played.", to: { league: "playoffs", sec: "h:Series previews" } });
addNav({ id: "serstory", area: "league", ord: 54, label: "Your series stories", hint: "The story of each playoff series you have finished", words: "series story playoffs recap", when: () => (!!G.po && stMine().length > 0) || "Shows after you finish a playoff series.", to: { league: "playoffs", sec: "h:Your series stories" } });
addNav({ id: "yearbooks", area: "league", ord: 66, label: "Yearbooks", hint: "Every season that has a yearbook", words: "yearbook annual past seasons", when: () => !!stYearList() || "None yet. One can be written when a season ends.", to: { league: "history", sec: "h:Yearbooks" } });
addNav({ id: "plaques", area: "league", ord: 67, label: "Hall of Fame plaques", hint: "A plaque for each Hall of Famer", words: "hall fame plaque legends retired", when: () => !!stHofSection() || "Nobody has been voted in yet.", to: { league: "history", sec: "h:Hall of Fame plaques" } });
addNav({ id: "scrapbook", area: "league", ord: 68, label: "Scrapbook", hint: "The stories you chose to keep", words: "scrapbook kept saved stories recaps clippings", to: { league: "history", sec: "h:Scrapbook" } });
addNav({ id: "draftcol", area: "moves", ord: 38, label: "Draft-night column", hint: "Grades for the first round, and a note on every pick", words: "draft grades column steal reach winners", when: () => !!stDeskSection() || "Written once the first round of a draft is done.", to: { moves: "draft", sec: "h:Draft-night column" } });
addNav({ id: "mailbag", area: "more", ord: 16, label: "Fan mailbag", hint: "Letters from fans about your results, moves and ticket prices", words: "fans letters mail mood", to: { more: "money", sec: "h:Fan mailbag" } });
